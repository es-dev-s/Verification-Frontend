"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  checkAssessOccupation,
  getEngineeringManagerCheck,
  saveEngineeringManagerAnswers,
  createCase,
  deleteDocument,
  retryDocument,
  extractTranscriptData,
  getCase,
  getRiskAssessment,
  getTranscriptData,
  patchRiskCompetence,
  runAssessment,
  runRiskAssessment,
  saveDraft,
  saveTranscriptOverrides,
  setEngineeringTitledDegree,
  setOccupation,
  setSelectedDegreeLevels,
  setStoredCaseId,
  startRead,
  uploadDocument,
} from "@/lib/api";
import {
  finishSlotUpload,
  NO_SLOT_UPLOADS,
  partitionUploads,
  slotBusy,
  startSlotUpload,
  type SlotUploads,
} from "@/lib/uploadBatch";
import {
  hasFieldConflict,
  isMissingDegreeTitle,
  MISSING_DEGREE_TITLE_HINT,
  MISSING_QUALIFICATION_DETAILS_HINT,
  qualificationDetailsOk,
} from "@/lib/fieldConflict";
import {
  hideAnzscoForDurationUnknown,
  nonEngineeringTags,
  type NonEngineeringTag,
} from "@/lib/businessDegree";
import { educationParseSource } from "@/lib/readMeta";
import { fieldSourcesFromEducationRead } from "@/lib/educationReadFields";
import { BusinessDegreeTag } from "@/components/wizard/BusinessDegree";
import {
  AWARD_LEVEL_FIELD,
  AWARD_LEVEL_OPTIONS,
  DEGREE_LEVEL_LABELS,
  DEGREE_LEVEL_ORDER,
  FIELD_OF_STUDY_FIELD,
  FIELD_OF_STUDY_ID_FIELD,
  awardOptionLabel,
  UNCERTAIN_THRESHOLD,
  emptyExperience,
  emptyQualification,
  sortDegreeLevels,
  sourceLabel,
  type AssessmentResult,
  type AnzscoCandidate,
  type Bachelors,
  type CaseDocument,
  type CasePayload,
  type Competence,
  type DegreeLevel,
  type DocumentType,
  type ExperienceRow,
  type FieldSource,
  type RiskAssessmentResult,
  type TranscriptDataSummary,
  type TranscriptOverrides,
  type AwardLevel,
} from "@/lib/types";
import { CaseWizardLayout } from "@/components/wizard/CaseWizardLayout";
import { DURATION_UNCERTAIN_CONTINUE_HINT } from "@/lib/fieldConflict";
import { CareerEpisodesSection } from "@/components/wizard/CareerEpisodesSection";
import { FieldOfStudySelect } from "@/components/wizard/FieldOfStudySelect";
import { studyFieldById } from "@/lib/fieldOfStudy";
import {
  BTN_GHOST_DANGER,
  BTN_PRIMARY,
  BTN_SECONDARY,
  CARD,
  FOCUS_RING,
  FileChip,
  PlusIcon,
  SectionHeader,
  UploadTile,
} from "@/components/wizard/UploadTile";
import {
  Step2Confirmation,
  type DurationCorrection,
} from "@/components/wizard/Step2Confirmation";
import { Step2TranscriptData } from "@/components/wizard/Step2TranscriptData";
import { Step3Assessment } from "@/components/wizard/Step3Assessment";
import { Step4Risk } from "@/components/wizard/Step4Risk";
import { Step5FinalReview } from "@/components/wizard/Step5FinalReview";
import { Step6Approval } from "@/components/wizard/Step6Approval";
import {
  isEngineeringRelatedChecked,
  manualReviewReason,
  type WizardStepId,
} from "@/lib/wizard";
import {
  buildDraftBody,
  hydrateCase,
  planHomeBoot,
  startHomeBoot,
  type HomeBootResult,
} from "@/lib/caseHydrate";

const ACCEPT = ".pdf,.png,.jpg,.jpeg,.docx,application/pdf,image/png,image/jpeg,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const MAX_BYTES = 10 * 1024 * 1024;

/** Set (or add) a FieldSource final value for one level. */
function withFieldFinal(
  fieldSources: FieldSource[],
  degreeLevel: DegreeLevel,
  field: string,
  finalValue: string | null,
): FieldSource[] {
  const exists = fieldSources.some((f) => f.field === field && f.degreeLevel === degreeLevel);
  if (exists) {
    return fieldSources.map((f) =>
      f.field === field && f.degreeLevel === degreeLevel ? { ...f, finalValue } : f,
    );
  }
  return [
    ...fieldSources,
    {
      id: `${degreeLevel}:${field}`,
      field,
      degreeLevel,
      sourceDocumentId: null,
      extractedValue: null,
      finalValue,
      confidence: null,
      alternatives: [],
    },
  ];
}

export default function Home() {
  const [caseId, setCaseId] = useState<string | null>(null);
  const [payload, setPayload] = useState<CasePayload | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [bootErrorKind, setBootErrorKind] = useState<"missing" | "api">("api");
  const [wizardStep, setWizardStep] = useState<WizardStepId>(1);
  const [assessment, setAssessment] = useState<AssessmentResult | null>(null);
  const [assessLoading, setAssessLoading] = useState(false);
  const [assessError, setAssessError] = useState<string | null>(null);
  const [risk, setRisk] = useState<RiskAssessmentResult | null>(null);
  const [riskLoading, setRiskLoading] = useState(false);
  const [riskError, setRiskError] = useState<string | null>(null);
  const [competenceBusy, setCompetenceBusy] = useState(false);
  const [transcriptData, setTranscriptData] = useState<TranscriptDataSummary | null>(null);
  useEffect(() => {
    if (process.env.NODE_ENV === "production" || !transcriptData) return;
    for (const q of transcriptData.qualifications) {
      console.debug(
        `[duration-trace] step=step2-state level=${q.degreeLevel} detected=${q.transcript.countedYears ?? "none"} shown=${q.effective.countedYears ?? "none"} basis=${q.basis} status=${q.durationCheck.status} source=${JSON.stringify(q.transcript.method)}`,
      );
    }
  }, [transcriptData]);
  const [transcriptLoading, setTranscriptLoading] = useState(false);
  const [transcriptError, setTranscriptError] = useState<string | null>(null);
  const [selectedAnzsco, setSelectedAnzsco] = useState<{
    anzscoCode: string;
    title: string;
  } | null>(null);
  const [selectedLevels, setSelectedLevels] = useState<DegreeLevel[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [slotUploads, setSlotUploads] = useState<SlotUploads>(NO_SLOT_UPLOADS);
  const [qualifications, setQualifications] = useState<
    Partial<Record<DegreeLevel, Bachelors>>
  >({});
  const [experience, setExperience] = useState<ExperienceRow[]>([emptyExperience()]);
  const [engineeringTitledDegree, setEngineeringTitledDegreeState] = useState<
    boolean | null
  >(null);
  const [fieldSources, setFieldSources] = useState<FieldSource[]>([]);
  const [fromCvOnlyByLevel, setFromCvOnlyByLevel] = useState<
    Partial<Record<DegreeLevel, boolean>>
  >({});
  const [eduReadingLevel, setEduReadingLevel] = useState<DegreeLevel | null>(null);
  const [expReading, setExpReading] = useState(false);
  const [eduErrors, setEduErrors] = useState<Partial<Record<DegreeLevel, string>>>({});
  const [expError, setExpError] = useState<string | null>(null);
  const [eduParseSources, setEduParseSources] = useState<
    Partial<Record<DegreeLevel, "groq" | "heuristic" | null>>
  >({});
  const [eduLevelNotes, setEduLevelNotes] = useState<
    Partial<Record<DegreeLevel, string[]>>
  >({});
  const [expParseSource, setExpParseSource] = useState<"groq" | "heuristic" | null>(
    null,
  );
  const [dirty, setDirty] = useState(false);
  const [completionDateSaving, setCompletionDateSaving] = useState(false);
  const [editedLevels, setEditedLevels] = useState<Partial<Record<DegreeLevel, boolean>>>(
    {},
  );
  const [userEditedExp, setUserEditedExp] = useState(false);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [staleHint, setStaleHint] = useState(false);
  const pollRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirtyRef = useRef(false);
  const refreshSeq = useRef(0);
  const bootRef = useRef<Promise<HomeBootResult> | null>(null);
  const skipStepSave = useRef(true);
  dirtyRef.current = dirty;

  const documents = payload?.documents ?? [];

  const applyCase = useCallback((row: CasePayload, opts?: { hasRisk?: boolean; restoreStep?: boolean }) => {
    setPayload(row);
    const hydrated = hydrateCase(row, { hasRisk: opts?.hasRisk });
    setSelectedLevels(hydrated.selectedLevels);
    setQualifications(hydrated.qualifications);
    setEngineeringTitledDegreeState(hydrated.engineeringTitledDegree);
    setExperience(hydrated.experience);
    setFieldSources(hydrated.fieldSources);
    if (opts?.restoreStep) setWizardStep(hydrated.wizardStep);
    const stale = (row.readJobs ?? []).some((j) => j.stale && j.status === "DONE");
    setStaleHint(stale);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const plan = planHomeBoot(
      typeof window !== "undefined" ? window.location.search : "",
    );
    const boot = startHomeBoot(bootRef, plan, {
      getCase,
      createCase,
      getRisk: (id) => getRiskAssessment(id).catch(() => null),
      getTranscript: (id) => getTranscriptData(id).catch(() => null),
    });
    boot.then((result) => {
      if (cancelled) return;
      if (result.kind === "missing") {
        setBootErrorKind("missing");
        setBootError(result.message);
        return;
      }
      if (result.kind === "failed") {
        setBootErrorKind("api");
        setBootError(result.message);
        return;
      }
      setStoredCaseId(result.caseId);
      setCaseId(result.caseId);
      const manualReview = manualReviewReason(result.payload.assessment) != null;
      applyCase(result.payload, {
        hasRisk: !manualReview && Boolean(result.risk),
        restoreStep: true,
      });
      if (!manualReview && plan.action === "load" && plan.initialStep) {
        setWizardStep(plan.initialStep);
      }
      setAssessment(result.payload.assessment ?? null);
      setRisk(manualReview ? null : result.risk);
      if (result.transcript) setTranscriptData(result.transcript);
      const chosen = result.risk?.anzscoCode
        ? { anzscoCode: result.risk.anzscoCode, title: result.risk.title ?? "" }
        : result.payload.assessment?.anzscoCode
          ? {
              anzscoCode: result.payload.assessment.anzscoCode,
              title: result.payload.assessment.title ?? "",
            }
          : null;
      setSelectedAnzsco(manualReview ? null : chosen);
    });
    return () => {
      cancelled = true;
    };
  }, [applyCase]);

  useEffect(() => {
    if (!caseId) return;
    if (skipStepSave.current) {
      skipStepSave.current = false;
      return;
    }
    setDirty(true);
  }, [wizardStep, caseId]);

  const refreshCaseMeta = useCallback(async () => {
    if (!caseId) return;
    const seq = ++refreshSeq.current;
    const row = await getCase(caseId);
    if (seq !== refreshSeq.current) return row;
    setPayload((prev) =>
      prev
        ? {
            ...prev,
            documents: row.documents,
            readJobs: row.readJobs,
            status: row.status,
            selectedDegreeLevels:
              row.selectedDegreeLevels ?? prev.selectedDegreeLevels,
            engineeringTitledDegree:
              row.engineeringTitledDegree ?? prev.engineeringTitledDegree,
          }
        : row,
    );
    setStaleHint(
      (row.readJobs ?? []).some((j) => j.stale && j.status === "DONE"),
    );
    return row;
  }, [caseId]);

  const refreshCase = useCallback(async () => {
    if (!caseId) return;
    // While local form is dirty (e.g. right after Read), never clobber fields from GET.
    if (dirtyRef.current) {
      return refreshCaseMeta();
    }
    // Uploads in several slots refresh at once: only the newest response applies.
    const seq = ++refreshSeq.current;
    const row = await getCase(caseId);
    if (seq === refreshSeq.current) applyCase(row);
    return row;
  }, [applyCase, caseId, refreshCaseMeta]);

  useEffect(() => {
    if (!caseId) return;
    let delay = 3000;
    let alive = true;

    const tick = async () => {
      try {
        // Share the refresh sequence with upload refreshes so a slow poll
        // cannot overwrite a newer document list (badges stuck on Processing).
        const seq = ++refreshSeq.current;
        const row = await getCase(caseId);
        if (!alive || seq !== refreshSeq.current) {
          if (alive) pollRef.current = setTimeout(tick, delay);
          return;
        }
        const busy = row.documents.some((d) =>
          ["QUEUED", "EXTRACTING"].includes(d.status),
        );
        setPayload((prev) =>
          prev
            ? {
                ...prev,
                documents: row.documents,
                readJobs: row.readJobs,
                status: row.status,
                selectedDegreeLevels: row.selectedDegreeLevels ?? prev.selectedDegreeLevels,
              }
            : row,
        );
        setStaleHint(
          (row.readJobs ?? []).some((j) => j.stale && j.status === "DONE"),
        );
        // Keep a steady 3s poll while any document is Processing; back off when idle.
        delay = busy ? 3000 : Math.min(delay * 1.4, 8000);
      } catch {
        delay = Math.min(delay * 1.5, 10000);
      }
      if (alive) {
        pollRef.current = setTimeout(tick, delay);
      }
    };

    pollRef.current = setTimeout(tick, 3000);
    return () => {
      alive = false;
      if (pollRef.current) clearTimeout(pollRef.current);
    };
  }, [caseId]);

  const draftBody = useMemo(
    () =>
      buildDraftBody(
        selectedLevels,
        qualifications,
        experience,
        fieldSources,
        engineeringTitledDegree,
        { documents, wizardStep },
      ),
    [
      selectedLevels,
      qualifications,
      experience,
      fieldSources,
      engineeringTitledDegree,
      documents,
      wizardStep,
    ],
  );

  useEffect(() => {
    if (!caseId || !dirty) return;
    if (draftTimer.current) clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(async () => {
      try {
        await saveDraft(caseId, draftBody);
        setSaveMsg("Draft saved");
        setDirty(false);
      } catch (err) {
        setSaveMsg(err instanceof Error ? err.message : "Draft save failed");
      }
    }, 1200);
    return () => {
      if (draftTimer.current) clearTimeout(draftTimer.current);
    };
  }, [caseId, dirty, draftBody]);

  async function onUpload(
    fileList: File[] | null,
    type: DocumentType,
    degreeLevel?: DegreeLevel | null,
  ) {
    const selected = type === "CV" ? (fileList ?? []).slice(0, 1) : (fileList ?? []);
    if (!selected.length || !caseId) return;
    if (type !== "CV" && !degreeLevel) {
      setUploadError("Select a degree type before uploading transcript/certificate");
      return;
    }
    const { accepted, errors } = partitionUploads(selected, MAX_BYTES);
    const key = type === "CV" ? "CV" : `${type}:${degreeLevel}`;
    setSlotUploads((s) => startSlotUpload(s, key));
    try {
      for (const file of accepted) {
        try {
          const { document: uploaded } = await uploadDocument(
            caseId,
            type,
            file,
            type === "CV" ? null : degreeLevel,
          );
          // Show the acknowledged file immediately, even if the next poll is slow.
          if (!uploaded) continue;
          ++refreshSeq.current;
          setPayload((prev) => {
            if (!prev || prev.id !== uploaded.caseId) return prev;
            const docs = prev.documents.filter((d) =>
              type === "CV" ? d.type !== "CV" : d.id !== uploaded.id,
            );
            return { ...prev, documents: [...docs, uploaded] };
          });
        } catch (err) {
          errors.push(`${file.name}: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      // The regular poll also recovers if this refresh fails.
      void refreshCaseMeta().catch(() => undefined);
    } finally {
      const slotLabel =
        type === "CV" ? "CV" : `${DEGREE_LEVEL_LABELS[degreeLevel!]} ${type === "TRANSCRIPT" ? "transcript" : "certificate"}`;
      setSlotUploads((s) => finishSlotUpload(s, key, errors.map((e) => `${slotLabel}: ${e}`)));
    }
  }

  async function onToggleDegreeLevel(level: DegreeLevel) {
    if (!caseId) return;
    const selected = selectedLevels.includes(level);
    if (selected) {
      const hasDocs = documents.some((d) => d.degreeLevel === level);
      if (hasDocs) {
        const ok = window.confirm(
          `Hide ${DEGREE_LEVEL_LABELS[level]} uploads? Existing files for this level will be kept until you delete them.`,
        );
        if (!ok) return;
      }
    }
    const previous = selectedLevels;
    const next = sortDegreeLevels(
      selected
        ? selectedLevels.filter((l) => l !== level)
        : [...selectedLevels, level],
    );
    setSelectedLevels(next);
    setPayload((prev) =>
      prev ? { ...prev, selectedDegreeLevels: next } : prev,
    );
    try {
      await setSelectedDegreeLevels(caseId, next);
      setUploadError(null);
    } catch (err) {
      // Revert optimistic UI only — avoid full refreshCase which can race the poller
      setSelectedLevels(previous);
      setPayload((prev) =>
        prev ? { ...prev, selectedDegreeLevels: previous } : prev,
      );
      setUploadError(err instanceof Error ? err.message : String(err));
    }
  }

  async function onDeleteDoc(docId: string) {
    if (!caseId) return;
    await deleteDocument(caseId, docId);
    await refreshCase();
  }

  async function onRetryDoc(docId: string) {
    if (!caseId) return;
    try {
      await retryDocument(caseId, docId);
      setUploadError(null);
      await refreshCase();
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : String(err));
    }
  }

  const cvDocs = useMemo(
    () => documents.filter((d) => d.type === "CV"),
    [documents],
  );

  const visibleLevels = useMemo(
    () => sortDegreeLevels(selectedLevels),
    [selectedLevels],
  );
  // Non-engineering tag (named by its NON_ENGINEERING_DEGREE category) as soon as a title / field is read or typed.
  const businessTags = nonEngineeringTags(
    visibleLevels.map((level) => {
      const fieldRow = fieldSources.find(
        (f) => f.field === FIELD_OF_STUDY_FIELD && f.degreeLevel === level,
      );
      const idRow = fieldSources.find(
        (f) => f.field === FIELD_OF_STUDY_ID_FIELD && f.degreeLevel === level,
      );
      const fieldId = idRow?.finalValue ?? idRow?.extractedValue ?? null;
      const fieldText =
        fieldRow?.finalValue ??
        (fieldId === "business" ? studyFieldById("business")?.label : null) ??
        fieldRow?.extractedValue ??
        null;
      return {
        degreeLevel: level,
        title: qualifications[level]?.degreeTitle,
        field: fieldId === "business" ? fieldText || "Business" : fieldText,
      };
    }),
    engineeringTitledDegree,
    assessment?.gate1?.businessDegree ?? null,
  );

  function docsForLevel(level: DegreeLevel) {
    return documents.filter((d) => {
      if (d.type === "CV") return true;
      if (d.type !== "TRANSCRIPT" && d.type !== "CERTIFICATE") return false;
      if (d.degreeLevel === level) return true;
      return level === "bachelor" && d.degreeLevel == null;
    });
  }

  function levelEduReady(level: DegreeLevel) {
    const docs = docsForLevel(level);
    if (!docs.length) return false;
    return (
      docs.every((d) => d.status === "DONE" || d.status === "FAILED") &&
      docs.some((d) => d.status === "DONE")
    );
  }

  function levelEduBlocked(level: DegreeLevel) {
    return docsForLevel(level).some((d) =>
      ["QUEUED", "EXTRACTING"].includes(d.status),
    );
  }

  const cvReady = documents.some((d) => d.type === "CV" && d.status === "DONE");
  const cvBlocked = documents.some(
    (d) => d.type === "CV" && ["QUEUED", "EXTRACTING"].includes(d.status),
  );

  const [eduCachedNote, setEduCachedNote] = useState<Partial<Record<DegreeLevel, boolean>>>({});

  async function onReadEducation(degreeLevel: DegreeLevel) {
    if (!caseId) return;
    if (editedLevels[degreeLevel]) {
      const ok = window.confirm(
        `Read again will replace ${DEGREE_LEVEL_LABELS[degreeLevel]} fields you edited. Continue?`,
      );
      if (!ok) return;
    }
    setEduErrors((prev) => {
      const next = { ...prev };
      delete next[degreeLevel];
      return next;
    });
    setEduCachedNote((prev) => {
      const next = { ...prev };
      delete next[degreeLevel];
      return next;
    });
    setEduReadingLevel(degreeLevel);
    try {
      const started = await startRead(caseId, "education", degreeLevel);
      if (started.status === "FAILED" || !started.result) {
        throw new Error(started.error ?? "Read failed");
      }
      applyEducationResult(degreeLevel, started.result);
      setEduCachedNote((prev) => ({ ...prev, [degreeLevel]: Boolean(started.cached) }));
      await refreshCaseMeta();
      setEditedLevels((prev) => ({ ...prev, [degreeLevel]: false }));
    } catch (err) {
      setEduErrors((prev) => ({
        ...prev,
        [degreeLevel]: err instanceof Error ? err.message : String(err),
      }));
    } finally {
      setEduReadingLevel(null);
    }
  }

  function applyEducationResult(degreeLevel: DegreeLevel, result: unknown) {
    const r = result as {
      qualification?: Bachelors | null;
      bachelors?: Bachelors | null;
      fields?: Record<
        string,
        {
          value: string | null;
          confidence: number | null;
          sourceDocumentId: string | null;
          documentType?: DocumentType | null;
          alternatives?: FieldSource["alternatives"];
          conflict?: boolean;
        }
      >;
      fromCvOnly?: boolean;
      fallback?: boolean;
      flags?: string[];
      levelMismatches?: { documentType?: string | null; awardName?: string | null }[];
    };
    setEduLevelNotes((prev) => ({
      ...prev,
      [degreeLevel]: levelMismatchNotes(degreeLevel, r.levelMismatches),
    }));
    const parseSource = educationParseSource(result);
    setEduParseSources((prev) => ({ ...prev, [degreeLevel]: parseSource }));
    const block = r.qualification ?? r.bachelors;
    if (block) {
      const rawTitle = block.degreeTitle ?? "";
      setQualifications((prev) => ({
        ...prev,
        [degreeLevel]: {
          // Bare levels ("Bachelor's") count as unread — same as sanitizeDegreeTitle.
          degreeTitle: isMissingDegreeTitle(rawTitle) ? "" : rawTitle,
          institution: block.institution ?? "",
          country: block.country ?? "",
        },
      }));
    }
    setFromCvOnlyByLevel((prev) => ({
      ...prev,
      [degreeLevel]: Boolean(r.fromCvOnly),
    }));
    if (r.fields) {
      setFieldSources((prev) => {
        const others = prev.filter((f) => f.degreeLevel !== degreeLevel);
        const next = fieldSourcesFromEducationRead(degreeLevel, r.fields!).map((row) => ({
          ...row,
          id: `${degreeLevel}:${row.field}`,
        }));
        return [...others, ...next];
      });
    }
    setDirty(true);
  }

  async function onReadExperience() {
    if (!caseId) return;
    if (userEditedExp) {
      const ok = window.confirm(
        "Read again will replace experience rows you edited. Continue?",
      );
      if (!ok) return;
    }
    setExpError(null);
    setExpReading(true);
    try {
      const started = await startRead(caseId, "experience");
      if (started.status === "FAILED" || !started.result) {
        throw new Error(started.error ?? "Read failed");
      }
      applyExperienceResult(started.result);
      await refreshCaseMeta();
      setUserEditedExp(false);
    } catch (err) {
      setExpError(err instanceof Error ? err.message : String(err));
    } finally {
      setExpReading(false);
    }
  }

  function applyExperienceResult(result: unknown) {
    const r = result as {
      rows?: ExperienceRow[];
      fallback?: boolean;
      flags?: string[];
    };
    const usedHeuristic =
      Boolean(r.fallback) ||
      (Array.isArray(r.flags) && r.flags.includes("heuristics_fallback"));
    setExpParseSource(usedHeuristic ? "heuristic" : "groq");
    if (r.rows?.length) {
      setExperience(
        r.rows.map((row) => ({
          id: row.id,
          employer: row.employer ?? "",
          title: row.title ?? "",
          start: row.start ?? "",
          end: row.end ?? "",
          domainSuggested: row.domainSuggested,
          domainFinal: row.domainFinal ?? row.domainSuggested ?? null,
        })),
      );
    } else {
      setExperience([emptyExperience()]);
    }
    setDirty(true);
  }

  async function saveDraftNow() {
    if (!caseId) return;
    await saveDraft(caseId, draftBody);
    setDirty(false);
  }

  /** Step 2: read transcript data (subjects are reused when already read). */
  async function loadTranscriptData(mode: "extract" | "read", force = false) {
    if (!caseId) return;
    setTranscriptError(null);
    setTranscriptLoading(true);
    try {
      const data =
        mode === "extract"
          ? await extractTranscriptData(caseId, { force })
          : await getTranscriptData(caseId);
      setTranscriptData(data);
    } catch (err) {
      setTranscriptError(err instanceof Error ? err.message : String(err));
    } finally {
      setTranscriptLoading(false);
    }
  }

  function selectedQualificationDetailsOk(): boolean {
    return qualificationDetailsOk(
      selectedLevels.filter((level) => !transcriptData?.qualifications.find((q) => q.degreeLevel === level)?.notUsedForAssessment),
      (level) => qualifications[level as DegreeLevel]?.degreeTitle,
      (level) => {
        const id = fieldSources.find(
          (f) => f.field === FIELD_OF_STUDY_ID_FIELD && f.degreeLevel === level,
        );
        const label = fieldSources.find(
          (f) => f.field === FIELD_OF_STUDY_FIELD && f.degreeLevel === level,
        );
        return {
          id: id?.finalValue ?? id?.extractedValue,
          label: label?.finalValue ?? label?.extractedValue,
        };
      },
    );
  }

  async function goToTranscriptStep() {
    if (selectedLevels.length && !selectedQualificationDetailsOk()) {
      setSaveMsg(MISSING_QUALIFICATION_DETAILS_HINT);
      return;
    }
    try {
      await saveDraftNow();
    } catch {
      // Still allow navigation; autosave may retry.
    }
    setWizardStep(2);
    setSaveMsg(null);
    await loadTranscriptData("extract");
  }

  async function goToVerifyStep() {
    try {
      await saveDraftNow();
    } catch {
      // Still allow navigation; autosave may retry.
    }
    setWizardStep(3);
    setSaveMsg(null);
    await loadTranscriptData("read");
  }

  async function onSaveTranscriptOverrides(
    degreeLevel: DegreeLevel,
    patch: Partial<TranscriptOverrides>,
  ) {
    if (!caseId) return;
    const data = await saveTranscriptOverrides(caseId, { degreeLevel, ...patch });
    setTranscriptData(data);
  }

  async function onSaveCompletionDate(degreeLevel: DegreeLevel, completionDate: string | null) {
    setCompletionDateSaving(true);
    try {
      await onSaveTranscriptOverrides(degreeLevel, { completionDate });
    } finally {
      setCompletionDateSaving(false);
    }
  }

  /** Verify details: save the corrected values, then re-check the durations. */
  async function onCorrectDuration(
    degreeLevel: DegreeLevel,
    correction: DurationCorrection,
  ) {
    if (!caseId) return;
    if (correction.award !== undefined) {
      const nextSources = withFieldFinal(fieldSources, degreeLevel, AWARD_LEVEL_FIELD, correction.award);
      setFieldSources(nextSources);
      await saveDraft(
        caseId,
        buildDraftBody(
          selectedLevels,
          qualifications,
          experience,
          nextSources,
          engineeringTitledDegree,
          { documents, wizardStep },
        ),
      );
      setDirty(false);
    }
    if (correction.countedYears !== undefined) {
      await saveTranscriptOverrides(caseId, {
        degreeLevel,
        countedYears: correction.countedYears,
      });
    }
    setTranscriptData(await getTranscriptData(caseId));
  }

  /**
   * Assessment step. Scores the saved subjects only (no transcript re-read:
   * that is Step 2's "Re-read transcripts"). `rescore` skips the cached
   * result; `manualOccupation` saves the assessor-selected occupation for a
   * manual-review case (null clears it) and scores it.
   */
  async function goToAssessmentStep(
    opts: {
      rescore?: boolean;
      manualOccupation?: string | null;
      continueOccupation?: string | null;
      durationManualReview?: boolean;
    } = {},
  ) {
    if (!caseId) {
      setSaveMsg("Case not ready");
      return null;
    }
    // Uncertain duration with no assessor entry: stay on Verify details,
    // unless the assessor explicitly sends the case to manual review.
    if (assessmentDurationBlocked && !opts.durationManualReview) {
      setSaveMsg(DURATION_UNCERTAIN_CONTINUE_HINT);
      setWizardStep(3);
      return null;
    }
    if (!selectedQualificationDetailsOk()) {
      setSaveMsg(MISSING_QUALIFICATION_DETAILS_HINT);
      setWizardStep(3);
      return null;
    }
    if (!opts.durationManualReview) setWizardStep(4);
    setSaveMsg(null);
    setAssessError(null);
    setAssessLoading(true);
    try {
      await saveDraft(caseId, draftBody);
      setDirty(false);
      const result = await runAssessment(caseId, opts);
      setAssessment(result);
      if (manualReviewReason(result)) {
        setRisk(null);
        setSelectedAnzsco(null);
        goToReviewStep(7);
      }
      return result;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (opts.durationManualReview) setSaveMsg(message);
      else setAssessError(message);
      return null;
    } finally {
      setAssessLoading(false);
    }
  }

  async function goToRiskStep(candidate: AnzscoCandidate) {
    if (!caseId) {
      setSaveMsg("Case not ready");
      return;
    }
    const chosen = {
      anzscoCode: candidate.anzscoCode,
      title: candidate.title,
    };
    setSelectedAnzsco(chosen);
    setWizardStep(5);
    setSaveMsg(null);
    setRiskError(null);
    // The qualification blocks show the duration confirmed in Verify details.
    if (!transcriptData && !transcriptLoading) void loadTranscriptData("read");
    setRiskLoading(true);
    try {
      const label = `${candidate.title} (${candidate.anzscoCode})`;
      await setOccupation(caseId, label);
      setPayload((prev) =>
        prev ? { ...prev, targetOccupation: label } : prev,
      );
      const result = await runRiskAssessment(caseId, chosen);
      setRisk(result);
    } catch (err) {
      setRiskError(err instanceof Error ? err.message : String(err));
    } finally {
      setRiskLoading(false);
    }
  }

  async function retryRisk() {
    if (!caseId || !selectedAnzsco) return;
    setRiskError(null);
    setRiskLoading(true);
    try {
      const result = await runRiskAssessment(caseId, selectedAnzsco);
      setRisk(result);
    } catch (err) {
      setRiskError(err instanceof Error ? err.message : String(err));
    } finally {
      setRiskLoading(false);
    }
  }

  async function onCompetenceChange(competence: Competence) {
    if (!caseId) return;
    setCompetenceBusy(true);
    try {
      const result = await patchRiskCompetence(caseId, competence);
      setRisk(result);
    } catch (err) {
      setRiskError(err instanceof Error ? err.message : String(err));
    } finally {
      setCompetenceBusy(false);
    }
  }

  /** Steps 6–7: plain navigation (no API calls); scroll to top for long pages. */
  function goToReviewStep(step: 5 | 6 | 7) {
    setWizardStep(step);
    setSaveMsg(null);
    // Final review shows the duration confirmed in Verify details.
    if (step === 6 && !transcriptData && !transcriptLoading) {
      void loadTranscriptData("read");
    }
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  async function onEngineeringTitledChange(value: boolean) {
    setEngineeringTitledDegreeState(value);
    setDirty(true);
    if (!caseId) return;
    try {
      await setEngineeringTitledDegree(caseId, value);
      setPayload((prev) =>
        prev ? { ...prev, engineeringTitledDegree: value } : prev,
      );
      setSaveMsg("Draft saved");
    } catch (err) {
      setSaveMsg(err instanceof Error ? err.message : "Save failed");
    }
  }

  function fieldMeta(field: string, degreeLevel: DegreeLevel) {
    return fieldSources.find(
      (f) => f.field === field && f.degreeLevel === degreeLevel,
    );
  }

  function updateFieldFinal(
    degreeLevel: DegreeLevel,
    field: string,
    finalValue: string | null,
  ) {
    setFieldSources((prev) => withFieldFinal(prev, degreeLevel, field, finalValue));
    setDirty(true);
    setEditedLevels((prev) => ({ ...prev, [degreeLevel]: true }));
  }

  function updateQualification<K extends keyof Bachelors>(
    degreeLevel: DegreeLevel,
    key: K,
    value: Bachelors[K],
  ) {
    setQualifications((prev) => ({
      ...prev,
      [degreeLevel]: {
        ...(prev[degreeLevel] ?? emptyQualification()),
        [key]: value,
      },
    }));
    setDirty(true);
    setEditedLevels((prev) => ({ ...prev, [degreeLevel]: true }));
  }

  function updateExperience(
    index: number,
    key: keyof ExperienceRow,
    value: string | boolean | number | null,
  ) {
    setExperience((rows) =>
      rows.map((row, i) => (i === index ? { ...row, [key]: value } : row)),
    );
    setDirty(true);
    setUserEditedExp(true);
  }

  if (bootError) {
    return (
      <div className="min-h-full px-4 py-10">
        <main className="mx-auto max-w-2xl rounded-2xl border border-line bg-surface p-6">
          <h1 className="text-lg font-semibold text-ink">
            {bootErrorKind === "missing" ? "Case not found" : "Cannot reach API"}
          </h1>
          <p className="mt-2 text-sm text-ink-muted">{bootError}</p>
          {bootErrorKind === "api" ? (
            <p className="mt-2 text-sm text-ink-muted">
              Start the API on port 3001 (`npm run dev` in api/) and ensure Postgres/Redis are up.
            </p>
          ) : null}
        </main>
      </div>
    );
  }

  const assessmentDurationBlocked =
    Boolean(transcriptData?.qualifications?.length) &&
    !transcriptData!.qualifications
      .filter((q) => selectedLevels.includes(q.degreeLevel) && !q.notUsedForAssessment)
      .every((q) => q.durationCheck.ok);
  const durationSentToReview = hideAnzscoForDurationUnknown(assessment);
  const reviewReason = manualReviewReason(assessment);

  return (
    <CaseWizardLayout
      currentStep={wizardStep}
      disabledSteps={
        reviewReason ? (durationSentToReview ? [4, 5, 6] : [5, 6])
          : assessmentDurationBlocked ? [4] : undefined
      }
      disabledReason={
        reviewReason ? "Skipped for manual review."
          : assessmentDurationBlocked
          ? DURATION_UNCERTAIN_CONTINUE_HINT
          : null
      }
    >
      {wizardStep === 7 ? (
        <Step6Approval
          caseId={caseId}
          assessment={assessment}
          onBack={(manualReview) => {
            if (manualReview) {
              setWizardStep(3);
              setSaveMsg(null);
            } else {
              goToReviewStep(6);
            }
          }}
        />
      ) : wizardStep === 6 ? (
        <Step5FinalReview
          risk={risk}
          assessment={assessment}
          selectedAnzsco={selectedAnzsco}
          selectedLevels={selectedLevels}
          qualifications={qualifications}
          experience={experience}
          engineeringTitledDegree={engineeringTitledDegree}
          transcriptData={transcriptData}
          onBack={() => goToReviewStep(5)}
          onContinue={() => goToReviewStep(7)}
        />
      ) : wizardStep === 5 ? (
        <Step4Risk
          risk={risk}
          assessment={assessment}
          loading={riskLoading}
          error={riskError}
          competenceBusy={competenceBusy}
          selectedLevels={selectedLevels}
          qualifications={qualifications}
          onBack={() => {
            setWizardStep(4);
            setSaveMsg(null);
          }}
          onRetry={() => void retryRisk()}
          onCompetenceChange={(c) => void onCompetenceChange(c)}
          onContinue={() => goToReviewStep(6)}
          transcriptData={transcriptData}
        />
      ) : wizardStep === 4 ? (
        <Step3Assessment
          key={caseId ?? "no-case"}
          assessment={assessment}
          loading={assessLoading}
          error={assessError}
          onBack={() => {
            setWizardStep(3);
            setSaveMsg(null);
          }}
          onRetry={() => void goToAssessmentStep({ rescore: true })}
          onRunManualOccupation={(occupationId) =>
            void goToAssessmentStep({ manualOccupation: occupationId })
          }
          onContinueOccupation={(occupationId) =>
            void goToAssessmentStep({ continueOccupation: occupationId }).then((result) => {
              if (!result || manualReviewReason(result)) return;
              const selected = result.assessorSelected;
              const locked = selected
                ? result.candidates?.find(
                    (c) =>
                      c.anzscoCode.replace(/\s+/g, "") ===
                        selected.anzscoCode.replace(/\s+/g, "") &&
                      c.title === selected.title,
                  )
                : undefined;
              if (!locked) {
                setAssessError(
                  selected
                    ? `Could not continue with ${selected.title} (${selected.anzscoCode}): its score was not returned.`
                    : "Could not continue: the selected occupation was not saved.",
                );
                return;
              }
              if (result.workflowRouting?.allowRisk !== false) {
                void goToRiskStep(locked);
              }
            })
          }
          onCheckOccupation={
            caseId ? (occupationId) => checkAssessOccupation(caseId, occupationId) : undefined
          }
          onEngineeringManager={
            caseId
              ? (answers) =>
                  answers ? saveEngineeringManagerAnswers(caseId, answers) : getEngineeringManagerCheck(caseId)
              : undefined
          }
          onConfirmOccupation={(candidate: AnzscoCandidate) => {
            void goToAssessmentStep({ continueOccupation: candidate.anzscoCode }).then((result) => {
              if (!result || manualReviewReason(result) || result.workflowRouting?.allowRisk === false) return;
              const locked =
                result.candidates?.find((c) => c.anzscoCode === result.assessorSelected?.anzscoCode) ??
                result.candidates?.find((c) => c.anzscoCode === candidate.anzscoCode) ??
                candidate;
              void goToRiskStep(locked);
            });
          }}
        />
      ) : wizardStep === 3 ? (
        <Step2Confirmation
          caseId={caseId}
          selectedLevels={selectedLevels}
          qualifications={qualifications}
          experience={experience}
          engineeringTitledDegree={engineeringTitledDegree}
          saveMsg={saveMsg}
          transcriptData={transcriptData}
          transcriptLoading={transcriptLoading}
          transcriptError={transcriptError}
          onRetryTranscriptData={() => void loadTranscriptData("read")}
          onTranscriptDataChange={setTranscriptData}
          onCorrect={onCorrectDuration}
          onSaveCompletionDate={onSaveCompletionDate}
          completionDateSaving={completionDateSaving}
          onEngineeringTitledChange={(v) => void onEngineeringTitledChange(v)}
          onBack={() => {
            setWizardStep(2);
            setSaveMsg(null);
          }}
          onNext={() => void goToAssessmentStep()}
          onSendToManualReview={() => void goToAssessmentStep({ durationManualReview: true })}
          nextBusy={assessLoading || completionDateSaving}
          nonEngineeringFlag={assessment?.gate1?.businessDegree ?? null}
        />
      ) : wizardStep === 2 ? (
        <Step2TranscriptData
          data={transcriptData}
          loading={transcriptLoading}
          error={transcriptError}
          draftTitles={Object.fromEntries(
            selectedLevels.map((level) => [level, qualifications[level]?.degreeTitle ?? null]),
          )}
          onReRead={() => void loadTranscriptData("extract", true)}
          onSaveOverrides={onSaveTranscriptOverrides}
          onBack={() => {
            setWizardStep(1);
            setSaveMsg(null);
          }}
          onNext={() => void goToVerifyStep()}
        />
      ) : (
    <div>
        <header className="mb-7">
          <h1 className="text-[1.75rem] font-semibold tracking-tight text-ink">
            Upload &amp; details
          </h1>
          <p className="mt-2 max-w-xl text-[0.95rem] leading-relaxed text-ink-muted">
         
          </p>
          {saveMsg ? (
            <p className="mt-3 text-sm text-brand">{saveMsg}</p>
          ) : null}
          {staleHint ? (
            <p className="mt-3 inline-flex rounded-lg bg-[#fff7ed] px-3 py-1.5 text-sm text-[#b45309] ring-1 ring-[#fdba74]/60">
              Documents changed since the last Read — please Read again.
            </p>
          ) : null}
        </header>

        <section className={CARD}>
          <SectionHeader
            title="Documents"
            description="Choose every degree level you want to verify, then upload the files for each."
          />

          <fieldset>
            <legend className="mb-2 text-xs font-semibold uppercase tracking-[0.08em] text-ink-muted">
              Degree type(s)
            </legend>
            <div className="flex flex-wrap gap-2">
              {DEGREE_LEVEL_ORDER.map((level) => {
                const on = selectedLevels.includes(level);
                return (
                  <button
                    key={level}
                    type="button"
                    aria-pressed={on}
                    onClick={() => void onToggleDegreeLevel(level)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${FOCUS_RING} ${
                      on
                        ? "bg-brand text-white shadow-[0_2px_8px_rgba(146,86,169,0.25)]"
                        : "bg-surface text-ink-muted ring-1 ring-line hover:text-brand hover:ring-brand-muted"
                    }`}
                  >
                    {on ? (
                      <svg aria-hidden viewBox="0 0 20 20" className="h-3.5 w-3.5 fill-current">
                        <path d="M8.1 13.6L4.5 10l1.1-1.1 2.5 2.5 6.3-6.3 1.1 1.1-7.4 7.4z" />
                      </svg>
                    ) : null}
                    {DEGREE_LEVEL_LABELS[level]}
                  </button>
                );
              })}
            </div>
          </fieldset>

          <div className="mt-5 grid gap-3">
            <DocUploadBlock
              title="CV"
              hint="One CV for the whole case — used for work experience and education at every level."
              docs={cvDocs}
              uploading={slotBusy(slotUploads, "CV")}
              disabled={!caseId}
              onUpload={(files) => void onUpload(files, "CV")}
              onDelete={(id) => void onDeleteDoc(id)}
              onRetry={(id) => void onRetryDoc(id)}
            />
          </div>

          {visibleLevels.map((level) => (
            <LevelDocsSection
              key={level}
              degreeLevel={level}
              documents={documents}
              isUploading={(key) => slotBusy(slotUploads, key)}
              disabled={!caseId}
              onUpload={(type, files) => void onUpload(files, type, level)}
              onDelete={(id) => void onDeleteDoc(id)}
              onRetry={(id) => void onRetryDoc(id)}
            />
          ))}

          {!visibleLevels.length ? (
            <p className="mt-4 rounded-xl border border-dashed border-line px-4 py-3 text-center text-xs text-ink-muted">
              Select at least one degree type to upload transcripts and certificates.
            </p>
          ) : null}

          {[uploadError, ...Object.values(slotUploads.errors)].filter(Boolean).map((msg) => (
            <p
              key={msg}
              role="alert"
              className="mt-4 rounded-lg bg-[#fff7ed] px-3 py-2 text-sm text-[#b45309] ring-1 ring-[#fdba74]/60"
            >
              {msg}
            </p>
          ))}
        </section>

        {visibleLevels.length ? (
          visibleLevels.map((level) => {
            const q = qualifications[level] ?? emptyQualification();
            return (
              <EducationBlock
                key={level}
                degreeLevel={level}
                businessDegree={businessTags.get(level) ?? null}
                value={q}
                documents={documents}
                fieldMeta={(field) => fieldMeta(field, level)}
                fromCvOnly={Boolean(fromCvOnlyByLevel[level])}
                reading={eduReadingLevel === level}
                ready={levelEduReady(level)}
                blocked={levelEduBlocked(level)}
                error={eduErrors[level] ?? null}
                parseSource={eduParseSources[level] ?? null}
                levelNotes={eduLevelNotes[level] ?? []}
                usedSavedReading={Boolean(eduCachedNote[level])}
                onRead={() => void onReadEducation(level)}
                onChange={(key, value) => updateQualification(level, key, value)}
                onFieldFinal={(field, value) => updateFieldFinal(level, field, value)}
              />
            );
          })
        ) : (
          <section className={CARD}>
            <SectionHeader
              title="Education"
              description="Select at least one degree type to show education fields."
            />
          </section>
        )}

        <section className={CARD}>
          <SectionHeader
            title="Work experience"
            description={
              expParseSource
                ? `Parsed via ${parseSourceLabel(expParseSource)}`
                : "Read the CV to fill roles, or add them manually."
            }
            action={
              <button
                type="button"
                disabled={!cvReady || cvBlocked || expReading}
                onClick={() => void onReadExperience()}
                className={BTN_PRIMARY}
              >
                {expReading ? "Reading…" : "Read"}
              </button>
            }
          />
          {expError ? (
            <p role="alert" className="mb-3 text-sm text-[#b45309]">{expError}</p>
          ) : null}
          <div className="space-y-3">
            {experience.map((row, index) => (
              <div
                key={row.id ?? index}
                className="rounded-xl border border-line bg-surface-subtle p-4"
              >
                <div className="mb-3 flex items-center justify-between gap-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                    Role {index + 1}
                  </p>
                  {experience.length > 1 ? (
                    <button
                      type="button"
                      className={BTN_GHOST_DANGER}
                      aria-label={`Remove role ${index + 1}`}
                      onClick={() => {
                        setExperience((rows) => rows.filter((_, i) => i !== index));
                        setDirty(true);
                        setUserEditedExp(true);
                      }}
                    >
                      Remove
                    </button>
                  ) : null}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field
                    label="Employer"
                    value={row.employer || ""}
                    onChange={(v) => updateExperience(index, "employer", v)}
                  />
                  <Field
                    label="Title"
                    value={row.title || ""}
                    onChange={(v) => updateExperience(index, "title", v)}
                  />
                  <Field
                    label="Start"
                    value={row.start || ""}
                    onChange={(v) => updateExperience(index, "start", v)}
                  />
                  <Field
                    label="End"
                    value={row.end || ""}
                    onChange={(v) => updateExperience(index, "end", v)}
                  />
                </div>
                <label className="mt-3 inline-flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    className="h-4 w-4 accent-brand"
                    checked={isEngineeringRelatedChecked(row)}
                    onChange={(e) =>
                      updateExperience(index, "domainFinal", e.target.checked)
                    }
                  />
                  <span className="text-sm text-ink">
                    Engineering-related role
                    {row.domainSuggested != null ? (
                      <span className="ml-1.5 text-xs text-ink-muted">
                        (AI suggested: {row.domainSuggested ? "yes" : "no"})
                      </span>
                    ) : null}
                  </span>
                </label>
              </div>
            ))}
          </div>
          <button
            type="button"
            className={`mt-3 ${BTN_SECONDARY}`}
            onClick={() => {
              setExperience((rows) => [...rows, emptyExperience()]);
              setDirty(true);
              setUserEditedExp(true);
            }}
          >
            <PlusIcon />
            Add role
          </button>
        </section>

        <CareerEpisodesSection caseId={caseId} experience={experience} />

        <div className="flex flex-col items-end gap-1 border-t border-line pt-5">
          <button
            type="button"
            onClick={() => void goToTranscriptStep()}
            disabled={selectedLevels.length > 0 && !selectedQualificationDetailsOk()}
            className={`rounded-full bg-brand px-6 py-2.5 text-sm font-medium text-white shadow-[0_6px_16px_rgba(146,86,169,0.25)] hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-ink-faint disabled:shadow-none disabled:hover:bg-ink-faint ${FOCUS_RING}`}
          >
            Next
          </button>
          {selectedLevels.length > 0 && !selectedQualificationDetailsOk() ? (
            <p role="alert" className="max-w-sm text-right text-xs text-[#b45309]">
              {MISSING_QUALIFICATION_DETAILS_HINT}
            </p>
          ) : null}
        </div>
    </div>
      )}
    </CaseWizardLayout>
  );
}

function parseSourceLabel(source: "groq" | "heuristic"): string {
  return source === "heuristic" ? "Heuristic fallback" : "Groq";
}

/** "Transcript shows a National Diploma, not a Bachelor." One note per award. */
function levelMismatchNotes(
  degreeLevel: DegreeLevel,
  mismatches: { documentType?: string | null; awardName?: string | null }[] | undefined,
): string[] {
  if (!Array.isArray(mismatches)) return [];
  const target = DEGREE_LEVEL_LABELS[degreeLevel].replace(/'s$/, "");
  const notes = mismatches
    .map((m) => {
      const award = (m.awardName ?? "").trim();
      if (!award) return null;
      const doc = m.documentType === "CERTIFICATE" ? "Certificate" : "Transcript";
      const article = /^[aeiou]/i.test(award) ? "an" : "a";
      return `${doc} shows ${article} ${award}, not a ${target}.`;
    })
    .filter((n): n is string => Boolean(n));
  return [...new Set(notes)];
}

function EducationBlock({
  degreeLevel,
  businessDegree,
  value,
  documents,
  fieldMeta,
  fromCvOnly,
  reading,
  ready,
  blocked,
  error,
  parseSource,
  levelNotes,
  usedSavedReading,
  onRead,
  onChange,
  onFieldFinal,
}: {
  degreeLevel: DegreeLevel;
  /** Non-engineering Bachelor / Master / PhD: tagged with its category. */
  businessDegree: NonEngineeringTag | null;
  value: Bachelors;
  documents: CaseDocument[];
  fieldMeta: (field: string) => FieldSource | undefined;
  fromCvOnly: boolean;
  reading: boolean;
  ready: boolean;
  blocked: boolean;
  error: string | null;
  parseSource: "groq" | "heuristic" | null;
  levelNotes: string[];
  /** True when the last Read reused the cached parse for this file. */
  usedSavedReading?: boolean;
  onRead: () => void;
  onChange: <K extends keyof Bachelors>(key: K, value: Bachelors[K]) => void;
  onFieldFinal: (field: string, value: string | null) => void;
}) {
  const label = DEGREE_LEVEL_LABELS[degreeLevel];
  const meta = (field: string) => fieldMeta(field);
  const docTypeFor = (field: string) =>
    sourceLabel(
      documents.find((d) => d.id === meta(field)?.sourceDocumentId)?.type,
    );

  return (
    <section className={CARD}>
      <SectionHeader
        title={`${label} education`}
        description={
          fromCvOnly || parseSource ? (
            <>
              {fromCvOnly ? "from CV only" : null}
              {fromCvOnly && parseSource ? " · " : null}
              {parseSource ? `Parsed via ${parseSourceLabel(parseSource)}` : null}
            </>
          ) : (
            "Read the uploaded documents to fill these fields, or type them in."
          )
        }
        action={
          <div className="flex flex-col items-end gap-1">
            <button
              type="button"
              disabled={!ready || blocked || reading}
              onClick={onRead}
              className={BTN_PRIMARY}
            >
              {reading ? "Reading…" : "Read"}
            </button>
            {usedSavedReading ? (
              <p className="max-w-[11rem] text-right text-[10px] leading-snug text-ink-faint">
                Using saved transcript reading
              </p>
            ) : null}
          </div>
        }
      />
      {error ? <p role="alert" className="mb-3 text-sm text-[#b45309]">{error}</p> : null}
      {businessDegree ? (
        <div className="mb-3">
          <BusinessDegreeTag kind={businessDegree.kind} category={businessDegree.category} />
        </div>
      ) : null}
      {levelNotes.length ? (
        <div className="mb-3 flex flex-wrap gap-2">
          {levelNotes.map((note) => (
            <span
              key={note}
              className="rounded-full bg-surface-tint px-2.5 py-0.5 text-xs font-medium text-ink-muted ring-1 ring-line"
            >
              {note}
            </span>
          ))}
        </div>
      ) : null}
      {parseSource && isMissingDegreeTitle(value.degreeTitle) ? (
        <p
          role="alert"
          className="mb-3 rounded-lg bg-[#fff7ed] px-3 py-2 text-sm text-[#b45309] ring-1 ring-[#fdba74]/60"
        >
          {MISSING_DEGREE_TITLE_HINT}
        </p>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field
          className="sm:col-span-2"
          label="Degree title"
          value={value.degreeTitle || ""}
          confidence={meta("degreeTitle")?.confidence}
          source={docTypeFor("degreeTitle")}
          conflict={hasFieldConflict(meta("degreeTitle")?.alternatives)}
          alternatives={meta("degreeTitle")?.alternatives}
          onPickAlt={(v) => onChange("degreeTitle", v)}
          onChange={(v) => onChange("degreeTitle", v)}
        />
        <Field
          className="sm:col-span-2"
          label="Institution"
          value={value.institution || ""}
          confidence={meta("institution")?.confidence}
          source={docTypeFor("institution")}
          conflict={hasFieldConflict(meta("institution")?.alternatives)}
          alternatives={meta("institution")?.alternatives}
          onPickAlt={(v) => onChange("institution", v)}
          onChange={(v) => onChange("institution", v)}
        />
        <Field
          label="Country"
          value={value.country || ""}
          confidence={meta("country")?.confidence}
          source={docTypeFor("country")}
          conflict={hasFieldConflict(meta("country")?.alternatives)}
          alternatives={meta("country")?.alternatives}
          onPickAlt={(v) => onChange("country", v)}
          onChange={(v) => onChange("country", v)}
        />
        <label className="block">
          <span className="mb-1.5 flex items-center gap-2 text-sm font-medium text-ink">
            Award level
            {meta(AWARD_LEVEL_FIELD)?.extractedValue ? (
              <span className="text-xs font-normal text-ink-muted">
                Detected: {awardOptionLabel(meta(AWARD_LEVEL_FIELD)?.extractedValue as AwardLevel)}
              </span>
            ) : null}
          </span>
          <select
            value={meta(AWARD_LEVEL_FIELD)?.finalValue ?? ""}
            onChange={(e) => onFieldFinal(AWARD_LEVEL_FIELD, e.target.value || null)}
            className="w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring/40"
          >
            <option value="">Detect from degree title</option>
            {AWARD_LEVEL_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
        <div className="sm:col-span-2">
          <FieldOfStudySelect
            id={meta(FIELD_OF_STUDY_ID_FIELD)?.finalValue ?? null}
            label={meta(FIELD_OF_STUDY_FIELD)?.finalValue ?? null}
            extractedId={meta(FIELD_OF_STUDY_ID_FIELD)?.extractedValue ?? null}
            extractedLabel={meta(FIELD_OF_STUDY_FIELD)?.extractedValue ?? null}
            source={
              docTypeFor(FIELD_OF_STUDY_ID_FIELD) ||
              docTypeFor(FIELD_OF_STUDY_FIELD) ||
              undefined
            }
            confirmed={Boolean(
              meta(FIELD_OF_STUDY_ID_FIELD)?.finalValue ??
                meta(FIELD_OF_STUDY_FIELD)?.finalValue,
            )}
            onChange={(next) => {
              onFieldFinal(FIELD_OF_STUDY_ID_FIELD, next.id);
              onFieldFinal(FIELD_OF_STUDY_FIELD, next.label);
            }}
          />
        </div>
      </div>
    </section>
  );
}

function LevelDocsSection({
  degreeLevel,
  documents,
  isUploading,
  disabled,
  onUpload,
  onDelete,
  onRetry,
}: {
  degreeLevel: DegreeLevel;
  documents: CaseDocument[];
  isUploading: (slotKey: string) => boolean;
  disabled: boolean;
  onUpload: (type: "TRANSCRIPT" | "CERTIFICATE", files: File[]) => void;
  onDelete: (docId: string) => void;
  onRetry: (docId: string) => void;
}) {
  const label = DEGREE_LEVEL_LABELS[degreeLevel];
  const transcripts = documents.filter(
    (d) => d.type === "TRANSCRIPT" && d.degreeLevel === degreeLevel,
  );
  const certificates = documents.filter(
    (d) => d.type === "CERTIFICATE" && d.degreeLevel === degreeLevel,
  );

  return (
    <div className="mt-5">
      <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-ink">
        {label}
        <span className="text-xs font-normal text-ink-muted">
          Transcript &amp; certificate
        </span>
      </h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <DocUploadBlock
          title="Transcript"
          hint="Multiple files allowed (e.g. multi-page photos)."
          docs={transcripts}
          uploading={isUploading(`TRANSCRIPT:${degreeLevel}`)}
          disabled={disabled}
          onUpload={(files) => onUpload("TRANSCRIPT", files)}
          onDelete={onDelete}
          onRetry={onRetry}
        />
        <DocUploadBlock
          title="Certificate"
          hint="Multiple files allowed (e.g. multi-page photos)."
          docs={certificates}
          uploading={isUploading(`CERTIFICATE:${degreeLevel}`)}
          disabled={disabled}
          onUpload={(files) => onUpload("CERTIFICATE", files)}
          onDelete={onDelete}
          onRetry={onRetry}
        />
      </div>
    </div>
  );
}

/** One upload slot: title, hint, file chips, then a dashed upload tile. */
function DocUploadBlock({
  title,
  hint,
  docs,
  uploading,
  disabled,
  onUpload,
  onDelete,
  onRetry,
}: {
  title: string;
  hint?: string;
  docs: CaseDocument[];
  uploading: boolean;
  disabled: boolean;
  onUpload: (files: File[]) => void;
  onDelete: (docId: string) => void;
  onRetry: (docId: string) => void;
}) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-line bg-surface p-3.5">
      <div className="mb-2.5 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-medium text-ink">{title}</p>
          {hint ? (
            <p className="mt-0.5 text-[11px] leading-snug text-ink-muted">{hint}</p>
          ) : null}
        </div>
        {docs.length ? (
          <span className="shrink-0 rounded-full bg-surface-tint px-2 py-0.5 text-[11px] font-medium text-ink-muted ring-1 ring-line">
            {docs.length} file{docs.length === 1 ? "" : "s"}
          </span>
        ) : null}
      </div>
      {docs.length ? (
        <ul className="mb-2.5 space-y-2" aria-label={`${title} files`}>
          {docs.map((doc) => (
            <DocRow
              key={doc.id}
              doc={doc}
              onDelete={() => onDelete(doc.id)}
              onRetry={() => onRetry(doc.id)}
            />
          ))}
        </ul>
      ) : null}
      <div className="mt-auto">
        <UploadTile
          label={title}
          accept={ACCEPT}
          compact={docs.length > 0}
          busy={uploading}
          disabled={disabled}
          multiple={title !== "CV"}
          onFiles={onUpload}
        />
      </div>
    </div>
  );
}

function DocRow({
  doc,
  onDelete,
  onRetry,
}: {
  doc: CaseDocument;
  onDelete: () => void;
  onRetry: () => void;
}) {
  const status =
    doc.status === "DONE"
      ? "done"
      : doc.status === "FAILED"
        ? "failed"
        : "processing";
  const levelLabel =
    doc.degreeLevel && DEGREE_LEVEL_LABELS[doc.degreeLevel]
      ? DEGREE_LEVEL_LABELS[doc.degreeLevel]
      : null;

  return (
    <li>
      <FileChip
        name={doc.originalName}
        format={doc.format}
        status={status}
        error={doc.error}
        meta={
          <>
            {doc.type}
            {levelLabel ? ` · ${levelLabel}` : ""}
          </>
        }
        actions={
          <>
            {status === "failed" ? (
              <button
                type="button"
                onClick={onRetry}
                className={`rounded-full px-2.5 py-1 text-[11px] font-medium text-brand ring-1 ring-brand-muted hover:bg-brand-soft ${FOCUS_RING}`}
              >
                Retry
              </button>
            ) : null}
            <button
            type="button"
            onClick={onDelete}
            aria-label={`Delete ${doc.originalName}`}
            title="Delete"
            className={`flex h-7 w-7 items-center justify-center rounded-full text-ink-muted hover:bg-[#f8ecec] hover:text-[#8a3a3a] ${FOCUS_RING}`}
          >
            <svg aria-hidden viewBox="0 0 20 20" className="h-3.5 w-3.5 fill-current">
              <path d="M5.3 4.2L10 8.9l4.7-4.7 1.1 1.1-4.7 4.7 4.7 4.7-1.1 1.1-4.7-4.7-4.7 4.7-1.1-1.1 4.7-4.7-4.7-4.7z" />
            </svg>
          </button>
          </>
        }
      />
    </li>
  );
}

function Field({
  label,
  value,
  onChange,
  type = "text",
  confidence,
  source,
  conflict,
  alternatives,
  onPickAlt,
  className = "",
}: {
  className?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  confidence?: number | null;
  source?: string;
  conflict?: boolean;
  alternatives?: Array<{ value: string; documentType: string }> | null;
  onPickAlt?: (value: string) => void;
}) {
  const uncertain =
    confidence != null && Number(confidence) < UNCERTAIN_THRESHOLD;
  const confLabel =
    confidence != null ? `${Math.round(Number(confidence) * 100)}%` : null;
  const highlight = uncertain || conflict || (!value && confidence != null);

  return (
    <label className={`relative block ${className}`}>
      <span className="mb-1.5 flex items-center gap-2 text-sm font-medium text-ink">
        {label}
        {source ? (
          <span className="text-xs font-normal text-ink-muted">{source}</span>
        ) : null}
        {conflict ? (
          <span className="text-xs font-normal text-[#b45309]">conflict</span>
        ) : null}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`w-full rounded-xl border bg-surface px-3 py-2.5 text-sm text-ink outline-none transition focus:border-brand focus:ring-2 focus:ring-brand-ring/40 ${
          highlight
            ? "border-[#fdba74] bg-[#fff7ed]"
            : "border-line"
        }`}
      />
      {uncertain && confLabel ? (
        <span className="pointer-events-none absolute right-3 top-8 text-[11px] font-medium text-[#b45309]">
          {confLabel}
        </span>
      ) : null}
      {alternatives?.length ? (
        <div className="mt-1.5 space-y-1">
          {alternatives.map((alt) => (
            <button
              key={`${alt.documentType}-${alt.value}`}
              type="button"
              className="block text-left text-xs text-brand"
              onClick={() => onPickAlt?.(alt.value)}
            >
              Use “{alt.value}” ({sourceLabel(alt.documentType as DocumentType)})
            </button>
          ))}
        </div>
      ) : null}
    </label>
  );
}
