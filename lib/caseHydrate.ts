import type {
  Bachelors,
  CaseDocument,
  CasePayload,
  DegreeLevel,
  ExperienceRow,
  FieldSource,
  RiskAssessmentResult,
  TranscriptDataSummary,
} from "./types";
import { emptyExperience, sortDegreeLevels } from "./types";
import { manualReviewReason, type WizardStepId } from "./wizard";

const DEGREE_LEVELS: readonly DegreeLevel[] = [
  "diploma",
  "advanced_diploma",
  "bachelor",
  "master",
  "phd",
];

export function isDegreeLevel(value: unknown): value is DegreeLevel {
  return typeof value === "string" && (DEGREE_LEVELS as readonly string[]).includes(value);
}

/**
 * Degree level to send with a draft.
 * An invalid or stale draft level (anything the API would reject) is replaced
 * by the level extracted from the document or qualification. Returns null when
 * there is nothing safe to send.
 */
export function resolveDraftDegreeLevel(input: {
  draftLevel: unknown;
  extractedLevel: unknown;
  selectedLevels?: readonly DegreeLevel[];
}): DegreeLevel | null {
  const extracted = isDegreeLevel(input.extractedLevel) ? input.extractedLevel : null;
  const draft = isDegreeLevel(input.draftLevel) ? input.draftLevel : null;
  const selected = input.selectedLevels ?? [];
  const allowed = (level: DegreeLevel) =>
    selected.length === 0 || selected.includes(level);
  if (draft && allowed(draft)) return draft;
  if (extracted) return extracted;
  return null;
}

export type HomeBootPlan =
  | { action: "load"; caseId: string; initialStep?: 7 }
  | { action: "create" };

/** `?case=<id>` reopens that case; `step=7` opens Approval from client history. */
export function planHomeBoot(search: string): HomeBootPlan {
  const raw = search.startsWith("?") ? search.slice(1) : search;
  const params = new URLSearchParams(raw);
  const id = params.get("case")?.trim() ?? "";
  if (id) {
    return {
      action: "load",
      caseId: id,
      ...(params.get("step") === "7" ? { initialStep: 7 as const } : {}),
    };
  }
  return { action: "create" };
}

export function missingCaseMessage(caseId: string): string {
  return `No saved case was found for "${caseId}". Check the link and open it again from Clients.`;
}

export function isMissingCaseError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return /not found/i.test(msg) || /\b404\b/.test(msg);
}

export type HomeBootDeps = {
  getCase: (caseId: string) => Promise<CasePayload>;
  createCase: () => Promise<{ id: string }>;
  getRisk?: (caseId: string) => Promise<RiskAssessmentResult | null>;
  getTranscript?: (caseId: string) => Promise<TranscriptDataSummary | null>;
};

export type HomeBootResult =
  | {
      kind: "ready";
      caseId: string;
      payload: CasePayload;
      risk: RiskAssessmentResult | null;
      transcript: TranscriptDataSummary | null;
      created: boolean;
    }
  | { kind: "missing"; message: string }
  | { kind: "failed"; message: string };

export async function runHomeBoot(
  plan: HomeBootPlan,
  deps: HomeBootDeps,
): Promise<HomeBootResult> {
  try {
    if (plan.action === "load") {
      const payload = await deps.getCase(plan.caseId);
      const risk =
        payload.assessment && deps.getRisk
          ? await deps.getRisk(payload.id).catch(() => null)
          : null;
      const transcript = deps.getTranscript
        ? await deps.getTranscript(payload.id).catch(() => null)
        : null;
      return {
        kind: "ready",
        caseId: payload.id,
        payload,
        risk,
        transcript,
        created: false,
      };
    }
    const created = await deps.createCase();
    const payload = await deps.getCase(created.id);
    return {
      kind: "ready",
      caseId: created.id,
      payload,
      risk: null,
      transcript: null,
      created: true,
    };
  } catch (err) {
    if (plan.action === "load" && isMissingCaseError(err)) {
      return { kind: "missing", message: missingCaseMessage(plan.caseId) };
    }
    return {
      kind: "failed",
      message: err instanceof Error ? err.message : String(err),
    };
  }
}

/** Second caller (React strict mode) reuses the in-flight boot. */
export function startHomeBoot(
  slot: { current: Promise<HomeBootResult> | null },
  plan: HomeBootPlan,
  deps: HomeBootDeps,
): Promise<HomeBootResult> {
  if (!slot.current) slot.current = runHomeBoot(plan, deps);
  return slot.current;
}

type DraftQualification = {
  degreeLevel?: unknown;
  degreeTitle?: string | null;
  institution?: string | null;
  country?: string | null;
};

type DraftField = {
  field?: string;
  degreeLevel?: unknown;
  finalValue?: string | null;
};

type DraftJson = {
  qualifications?: DraftQualification[];
  bachelors?: {
    degreeTitle?: string | null;
    institution?: string | null;
    country?: string | null;
  };
  experienceRows?: Array<Partial<ExperienceRow>>;
  engineeringTitledDegree?: boolean | null;
  fieldFinalEntries?: DraftField[];
  wizardStep?: unknown;
};

function parseDraft(value: unknown): DraftJson | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as DraftJson;
}

function blankQualification(parts?: {
  degreeTitle?: string | null;
  institution?: string | null;
  country?: string | null;
}): Bachelors {
  return {
    degreeTitle: parts?.degreeTitle ?? "",
    institution: parts?.institution ?? "",
    country: parts?.country ?? "",
  };
}

function uniqueLevels(levels: Array<DegreeLevel | null | undefined>): DegreeLevel[] {
  const out: DegreeLevel[] = [];
  for (const level of levels) {
    if (level && !out.includes(level)) out.push(level);
  }
  return out;
}

function extractedLevels(row: CasePayload): DegreeLevel[] {
  const fromQuals = (row.qualifications ?? []).map((q) =>
    isDegreeLevel(q.degreeLevel) ? q.degreeLevel : null,
  );
  const fromDocs = (row.documents ?? []).map((d) =>
    isDegreeLevel(d.degreeLevel) ? d.degreeLevel : null,
  );
  const quals = uniqueLevels(fromQuals);
  return quals.length ? quals : uniqueLevels(fromDocs);
}

function extractedLevelFor(
  draftLevel: unknown,
  row: CasePayload,
  selected: DegreeLevel[],
  hint?: { degreeTitle?: string | null },
): DegreeLevel | null {
  const levels = extractedLevels(row);
  if (isDegreeLevel(draftLevel) && levels.includes(draftLevel)) return draftLevel;
  const title = (hint?.degreeTitle ?? "").trim().toLowerCase();
  if (title) {
    const match = (row.qualifications ?? []).find(
      (q) =>
        isDegreeLevel(q.degreeLevel) &&
        (q.degreeTitle ?? "").trim().toLowerCase() === title,
    );
    if (match && isDegreeLevel(match.degreeLevel)) return match.degreeLevel;
  }
  if (levels.length === 1) return levels[0]!;
  if (selected.length === 1) return selected[0]!;
  return null;
}

export function wizardStepFromCase(input: {
  draftStep?: unknown;
  hasDocuments?: boolean;
  hasQualifications?: boolean;
  hasAssessment?: boolean;
  hasRisk?: boolean;
  hasManualReview?: boolean;
}): WizardStepId {
  if (input.hasManualReview) return 7;
  const step = typeof input.draftStep === "number" ? input.draftStep : Number(input.draftStep);
  if (Number.isInteger(step) && step >= 1 && step <= 7) return step as WizardStepId;
  if (input.hasRisk) return 6;
  if (input.hasAssessment) return 4;
  if (input.hasQualifications) return 3;
  if (input.hasDocuments) return 1;
  return 1;
}

export type HydratedCase = {
  selectedLevels: DegreeLevel[];
  qualifications: Partial<Record<DegreeLevel, Bachelors>>;
  experience: ExperienceRow[];
  fieldSources: FieldSource[];
  engineeringTitledDegree: boolean | null;
  wizardStep: WizardStepId;
};

function documentLevel(
  documents: CaseDocument[],
  sourceDocumentId: string | null,
): DegreeLevel | null {
  if (!sourceDocumentId) return null;
  const doc = documents.find((d) => d.id === sourceDocumentId);
  return doc && isDegreeLevel(doc.degreeLevel) ? doc.degreeLevel : null;
}

export function hydrateCase(
  row: CasePayload,
  opts?: { hasRisk?: boolean },
): HydratedCase {
  const draft = parseDraft(row.draftJson);
  const selected = sortDegreeLevels(
    (row.selectedDegreeLevels ?? []).filter((level) => isDegreeLevel(level)),
  );
  const qualifications: Partial<Record<DegreeLevel, Bachelors>> = {};
  for (const q of row.qualifications ?? []) {
    if (!isDegreeLevel(q.degreeLevel)) continue;
    qualifications[q.degreeLevel] = blankQualification(q);
  }
  if (!Object.keys(qualifications).length && row.bachelors) {
    qualifications.bachelor = blankQualification(row.bachelors);
  }
  for (const q of draft?.qualifications ?? []) {
    const level = resolveDraftDegreeLevel({
      draftLevel: q.degreeLevel,
      extractedLevel: extractedLevelFor(q.degreeLevel, row, selected, q),
      selectedLevels: selected,
    });
    if (!level) continue;
    const prior = qualifications[level] ?? blankQualification();
    qualifications[level] = {
      degreeTitle: q.degreeTitle ?? prior.degreeTitle,
      institution: q.institution ?? prior.institution,
      country: q.country ?? prior.country,
    };
  }
  if (draft?.bachelors && !draft.qualifications?.some((q) => q.degreeLevel === "bachelor")) {
    const prior = qualifications.bachelor ?? blankQualification();
    qualifications.bachelor = {
      degreeTitle: draft.bachelors.degreeTitle ?? prior.degreeTitle,
      institution: draft.bachelors.institution ?? prior.institution,
      country: draft.bachelors.country ?? prior.country,
    };
  }

  let experience: ExperienceRow[];
  const draftRows = draft?.experienceRows;
  const sourceRows = draftRows?.length ? draftRows : row.experienceRows;
  if (sourceRows?.length) {
    experience = sourceRows.map((r) => ({
      id: r.id,
      employer: r.employer ?? "",
      title: r.title ?? "",
      start: r.start ?? "",
      end: r.end ?? "",
      domainSuggested: r.domainSuggested ?? null,
      domainFinal: r.domainFinal ?? r.domainSuggested ?? null,
    }));
  } else {
    experience = [emptyExperience()];
  }

  const fieldSources: FieldSource[] = (row.fieldSources ?? []).map((f) => ({ ...f }));
  for (const entry of draft?.fieldFinalEntries ?? []) {
    if (!entry.field) continue;
    const sameField = fieldSources.filter((f) => f.field === entry.field);
    const hinted =
      sameField.find((f) => f.degreeLevel === entry.degreeLevel) ??
      (sameField.length === 1 ? sameField[0] : undefined);
    const level = resolveDraftDegreeLevel({
      draftLevel: entry.degreeLevel,
      extractedLevel:
        documentLevel(row.documents ?? [], hinted?.sourceDocumentId ?? null) ??
        (isDegreeLevel(hinted?.degreeLevel) ? hinted.degreeLevel : null) ??
        extractedLevelFor(entry.degreeLevel, row, selected),
      selectedLevels: selected,
    });
    if (!level) continue;
    const idx = fieldSources.findIndex(
      (f) => f.field === entry.field && f.degreeLevel === level,
    );
    if (idx >= 0) {
      fieldSources[idx] = {
        ...fieldSources[idx]!,
        degreeLevel: level,
        finalValue: entry.finalValue ?? fieldSources[idx]!.finalValue,
      };
    } else {
      fieldSources.push({
        id: `${level}:${entry.field}`,
        field: entry.field,
        degreeLevel: level,
        sourceDocumentId: null,
        extractedValue: null,
        finalValue: entry.finalValue ?? null,
        confidence: null,
        alternatives: [],
      });
    }
  }

  const engineeringTitledDegree =
    draft && "engineeringTitledDegree" in draft
      ? draft.engineeringTitledDegree ?? null
      : row.engineeringTitledDegree ?? null;

  const wizardStep = wizardStepFromCase({
    draftStep: draft?.wizardStep,
    hasDocuments: (row.documents ?? []).length > 0,
    hasQualifications: Object.keys(qualifications).length > 0,
    hasAssessment: Boolean(row.assessment),
    hasRisk: Boolean(opts?.hasRisk),
    hasManualReview: manualReviewReason(row.assessment) != null,
  });

  return {
    selectedLevels: selected,
    qualifications,
    experience,
    fieldSources,
    engineeringTitledDegree,
    wizardStep,
  };
}

/** Body for PUT /cases/:id/draft. Invalid or stale degree levels are not sent. */
export function buildDraftBody(
  selectedLevels: DegreeLevel[],
  qualifications: Partial<Record<DegreeLevel, Bachelors>>,
  experience: ExperienceRow[],
  fieldSources: FieldSource[],
  engineeringTitledDegree: boolean | null,
  opts?: {
    documents?: CaseDocument[];
    wizardStep?: WizardStepId;
  },
) {
  const documents = opts?.documents ?? [];
  const levels = sortDegreeLevels(selectedLevels.filter((level) => isDegreeLevel(level)));
  const quals = levels.map((level) => {
    const q = qualifications[level];
    return {
      degreeLevel: level,
      degreeTitle: q?.degreeTitle || null,
      institution: q?.institution || null,
      country: q?.country || null,
    };
  });
  const bachelor = quals.find((q) => q.degreeLevel === "bachelor");
  const fieldFinalEntries = fieldSources.flatMap((f) => {
    if (!f.field) return [];
    const level = resolveDraftDegreeLevel({
      draftLevel: f.degreeLevel,
      extractedLevel:
        documentLevel(documents, f.sourceDocumentId) ??
        (levels.length === 1 ? levels[0] : null),
      selectedLevels: levels,
    });
    if (!level) return [];
    return [{ field: f.field, degreeLevel: level, finalValue: f.finalValue }];
  });
  return {
    qualifications: quals,
    bachelors: bachelor
      ? {
          degreeTitle: bachelor.degreeTitle,
          institution: bachelor.institution,
          country: bachelor.country,
        }
      : undefined,
    experienceRows: experience.map((r) => ({
      ...r,
      employer: r.employer || null,
      title: r.title || null,
      start: r.start || null,
      end: r.end || null,
      domainSuggested: r.domainSuggested ?? null,
      domainFinal: r.domainFinal ?? null,
    })),
    engineeringTitledDegree,
    fieldFinalEntries,
    ...(opts?.wizardStep ? { wizardStep: opts.wizardStep } : {}),
  };
}
