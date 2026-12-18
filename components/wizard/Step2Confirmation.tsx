"use client";

import { useEffect, useRef, useState } from "react";
import {
  AWARD_LEVEL_OPTIONS,
  awardOptionLabel,
  type AwardLevel,
  type BusinessDegreeFlag,
  type ExperienceRow,
  type QualificationTranscriptSummary,
  type TranscriptDataSummary,
} from "@/lib/types";
import {
  buildConfirmationQualifications,
  isEngineeringRelatedChecked,
  type ConfirmationQualification,
} from "@/lib/wizard";
import type { DegreeLevel } from "@/lib/types";
import { BTN_PRIMARY, BTN_SECONDARY, FOCUS_RING, Spinner } from "./UploadTile";
import {
  DurationStatusPill,
  DurationSummary,
  formatYears,
  qualificationDisplayTitle,
} from "./transcriptUi";
import {
  LateralEntrySection,
  lateralEntryBlockingReason,
  lateralEntryNeedsAnswer,
} from "./LateralEntryCard";
import { engineeringCheckboxChecked } from "@/lib/engineeringTitle";
import {
  canSendDurationToManualReview,
  continueBlockReason,
  isMissingDegreeTitle,
  isMissingFieldOfStudy,
  MISSING_DEGREE_TITLE_HINT,
  qualificationDetailsOk,
} from "@/lib/fieldConflict";
import { isBusinessNonEngineeringField, nonEngineeringTags } from "@/lib/businessDegree";
import { readMetaFooter } from "@/lib/readMeta";
import { BusinessDegreeTag } from "./BusinessDegree";

/** Correction from the study duration row; undefined = unchanged, null = clear. */
export type DurationCorrection = {
  countedYears?: number | null;
  award?: AwardLevel | null;
};

export function Step2Confirmation({
  caseId,
  selectedLevels,
  qualifications,
  experience,
  engineeringTitledDegree,
  saveMsg,
  transcriptData,
  transcriptLoading,
  transcriptError,
  onRetryTranscriptData,
  onTranscriptDataChange,
  onCorrect,
  onSaveCompletionDate,
  completionDateSaving,
  onEngineeringTitledChange,
  onBack,
  onNext,
  /** Duration could not be read: same manual-review path as a business degree. */
  onSendToManualReview,
  nextBusy,
  nonEngineeringFlag,
}: {
  caseId: string | null;
  selectedLevels: DegreeLevel[];
  qualifications: Partial<
    Record<
      DegreeLevel,
      {
        degreeTitle: string | null;
        institution: string | null;
        country: string | null;
      }
    >
  >;
  experience: ExperienceRow[];
  engineeringTitledDegree: boolean | null;
  saveMsg: string | null;
  transcriptData: TranscriptDataSummary | null;
  transcriptLoading: boolean;
  transcriptError: string | null;
  onRetryTranscriptData: () => void;
  onTranscriptDataChange: (data: TranscriptDataSummary) => void;
  onCorrect: (degreeLevel: DegreeLevel, correction: DurationCorrection) => Promise<void>;
  onSaveCompletionDate: (degreeLevel: DegreeLevel, completionDate: string | null) => Promise<void>;
  completionDateSaving: boolean;
  onEngineeringTitledChange: (value: boolean) => void;
  onBack: () => void;
  onNext: () => void;
  onSendToManualReview?: () => void;
  nextBusy?: boolean;
  /** Gate 1's NON_ENGINEERING_DEGREE flag from the last assessment (names the discipline). */
  nonEngineeringFlag?: BusinessDegreeFlag | null;
}) {
  const blocks: ConfirmationQualification[] = buildConfirmationQualifications(
    selectedLevels,
    qualifications,
    undefined,
    { transcriptData },
  );
  const summaryFor = (level: DegreeLevel) =>
    transcriptData?.qualifications.find((q) => q.degreeLevel === level) ?? null;
  const businessField = selectedLevels.some((level) => {
    const q = summaryFor(level);
    return (
      q?.fieldOfStudyId === "business" ||
      isBusinessNonEngineeringField(q?.fieldOfStudy)
    );
  });
  const engineeringTitleSuggested = (transcriptData?.qualifications ?? []).some(
    (q) => q.titleNamesEngineering,
  );
  const engineeringTitled = engineeringCheckboxChecked(
    engineeringTitledDegree,
    engineeringTitleSuggested,
    { businessField },
  );
  const businessTags = nonEngineeringTags(
    blocks.map((b) => ({
      degreeLevel: b.degreeLevel,
      title: qualifications[b.degreeLevel]?.degreeTitle,
      field: summaryFor(b.degreeLevel)?.fieldOfStudy,
    })),
    engineeringTitledDegree,
    nonEngineeringFlag,
  );
  const lateral = transcriptData?.lateralEntry ?? null;
  const needsLateralAnswer = Boolean(caseId) &&
    !transcriptLoading &&
    selectedLevels.includes("bachelor") &&
    lateralEntryNeedsAnswer(lateral, { engineeringTitled });
  const [lateralDialog, setLateralDialog] = useState(false);
  // Uncertain duration (no assessor entry) blocks Continue until it is entered.
  const selectedDurationOk =
    !transcriptData?.qualifications?.length ||
    transcriptData.qualifications
      .filter((q) => selectedLevels.includes(q.degreeLevel) && !q.notUsedForAssessment)
      .every((q) => q.durationCheck.ok);
  const qualificationDetailsReady = qualificationDetailsOk(
    selectedLevels.filter((level) => !summaryFor(level)?.notUsedForAssessment),
    (level) => qualifications[level as DegreeLevel]?.degreeTitle,
    (level) => {
      const q = summaryFor(level as DegreeLevel);
      return { id: q?.fieldOfStudyId, label: q?.fieldOfStudy };
    },
  );
  const blockReason = continueBlockReason({
    hasTranscriptData: Boolean(transcriptData),
    loading: transcriptLoading,
    lateralOpen: needsLateralAnswer,
    lateralReason: lateralEntryBlockingReason(lateral, { engineeringTitled }),
    subjectCount: transcriptData?.subjectCount,
    qualificationDetailsOk: qualificationDetailsReady,
    durationOk: selectedDurationOk,
  });
  const canContinue = blockReason == null;
  const canSendDuration = canSendDurationToManualReview({
    durationOk: selectedDurationOk,
    hasTranscriptData: Boolean(transcriptData),
    loading: transcriptLoading,
    lateralOpen: needsLateralAnswer,
    subjectCount: transcriptData?.subjectCount,
    qualificationDetailsOk: qualificationDetailsReady,
  });

  return (
    <div>
      <header className="mb-6">
        <h2 className="text-[1.75rem] font-semibold tracking-tight text-ink">
          Verify details
        </h2>
        <p className="mt-2 max-w-lg text-[0.95rem] leading-relaxed text-ink-muted">
          Review the details captured in Steps 1 and 2. To change other values,
          go back — the study duration and the engineering-titled degree question
          can be answered here.
        </p>
        {saveMsg ? (
          <p className="mt-2 text-sm text-brand">{saveMsg}</p>
        ) : null}
      </header>

      <section className="mb-5 rounded-2xl border border-line bg-card p-5 shadow-[0_1px_0_rgba(36,31,42,0.04)]">
        <h3 className="mb-4 text-base font-semibold text-ink">
          Qualifications
        </h3>
        {!blocks.length ? (
          <p className="text-sm text-ink-muted">No degree levels selected.</p>
        ) : (
          <div className="space-y-4">
            {blocks.map((block) => (
              <div
                key={block.degreeLevel}
                className="rounded-xl border border-line bg-surface-subtle px-4 py-3"
              >
                <div className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    {block.label}
                  </p>
                  {businessTags.has(block.degreeLevel) ? (
                    <BusinessDegreeTag
                      kind={businessTags.get(block.degreeLevel)!.kind}
                      category={businessTags.get(block.degreeLevel)!.category}
                      withNote
                    />
                  ) : null}
                </div>
                {summaryFor(block.degreeLevel)?.notUsedForAssessment ? (
                  <p className="mb-2 text-xs text-ink-muted">Assessment uses the Bachelor’s degree.</p>
                ) : isMissingDegreeTitle(qualifications[block.degreeLevel]?.degreeTitle) ||
                isMissingFieldOfStudy(
                  summaryFor(block.degreeLevel)?.fieldOfStudyId,
                  summaryFor(block.degreeLevel)?.fieldOfStudy,
                ) ? (
                  <p
                    role="alert"
                    className="mb-2 rounded-lg bg-[#fff7ed] px-2.5 py-1.5 text-xs text-[#b45309] ring-1 ring-[#fdba74]/60"
                  >
                    {isMissingDegreeTitle(qualifications[block.degreeLevel]?.degreeTitle)
                      ? MISSING_DEGREE_TITLE_HINT
                      : "Please set the field of study (go back to Upload & details)."}
                  </p>
                ) : null}
                <dl className="grid gap-2 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="text-ink-muted">Degree title</dt>
                    <dd className="font-medium text-ink">
                      {block.degreeTitle}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Institution</dt>
                    <dd className="font-medium text-ink">
                      {block.institution}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Country</dt>
                    <dd className="font-medium text-ink">{block.country}</dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Duration (years)</dt>
                    <dd className="font-medium text-ink">
                      {block.durationYears}
                      {block.durationSource ? (
                        <span className="block text-[11px] font-normal text-ink-muted">
                          {block.durationSource}
                        </span>
                      ) : null}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Award level</dt>
                    <dd className="font-medium text-ink">
                      {summaryFor(block.degreeLevel)
                        ? awardOptionLabel(summaryFor(block.degreeLevel)!.award)
                        : "—"}
                      {summaryFor(block.degreeLevel)?.awardManual ? (
                        <span className="ml-1.5 text-xs font-normal text-ink-muted">(set manually)</span>
                      ) : null}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-ink-muted">Field of study</dt>
                    <dd className="font-medium text-ink">
                      {summaryFor(block.degreeLevel)?.fieldOfStudy?.trim() || "—"}
                    </dd>
                    {summaryFor(block.degreeLevel)?.fieldOfStudyId === "others" && !summaryFor(block.degreeLevel)?.notUsedForAssessment ? (
                      <p className="mt-1 rounded-lg bg-[#fff7ed] px-2.5 py-1 text-xs text-[#b45309] ring-1 ring-[#fdba74]/60">
                        Not on the standard list — manual review
                      </p>
                    ) : null}
                  </div>
                </dl>
                {summaryFor(block.degreeLevel) ? (
                  <CompletionDateControl
                    qualification={summaryFor(block.degreeLevel)!}
                    saving={completionDateSaving}
                    onSave={(date) => onSaveCompletionDate(block.degreeLevel, date)}
                  />
                ) : null}
              </div>
            ))}
          </div>
        )}
      </section>

      <DurationCheckSection
        selectedLevels={blocks.map((b) => b.degreeLevel)}
        data={transcriptData}
        loading={transcriptLoading}
        error={transcriptError}
        onRetry={onRetryTranscriptData}
        onCorrect={onCorrect}
        lateral={
          needsLateralAnswer && caseId && lateral
            ? {
                caseId,
                view: lateral,
                onChange: onTranscriptDataChange,
                open: lateralDialog,
                onOpenChange: setLateralDialog,
              }
            : null
        }
      />

      <section className="mb-5 rounded-2xl border border-line bg-card p-5 shadow-[0_1px_0_rgba(36,31,42,0.04)]">
        <h3 className="mb-4 text-base font-semibold text-ink">
          Work experience
        </h3>
        {transcriptData?.workExperienceEligibility ? (
          <p className="mb-4 text-sm text-ink-muted">
            {transcriptData.workExperienceEligibility.from
              ? `Eligible work experience from ${formatCompletionDate(transcriptData.workExperienceEligibility.from)} · ${transcriptData.workExperienceEligibility.months} calendar months`
              : "Confirm the degree completion date to calculate eligible work experience."}
          </p>
        ) : null}
        <div className="space-y-3">
          {experience.map((row, index) => (
            <div
              key={row.id ?? index}
              className="rounded-xl border border-line bg-surface-subtle px-4 py-3"
            >
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                Role {index + 1}
              </p>
              <dl className="grid gap-2 text-sm sm:grid-cols-2">
                <div>
                  <dt className="text-ink-muted">Employer</dt>
                  <dd className="font-medium text-ink">
                    {(row.employer || "").trim() || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Title</dt>
                  <dd className="font-medium text-ink">
                    {(row.title || "").trim() || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">Start</dt>
                  <dd className="font-medium text-ink">
                    {(row.start || "").trim() || "—"}
                  </dd>
                </div>
                <div>
                  <dt className="text-ink-muted">End</dt>
                  <dd className="font-medium text-ink">
                    {(row.end || "").trim() || "—"}
                  </dd>
                </div>
              </dl>
              <p className="mt-3 text-sm text-ink">
                Engineering-related role:{" "}
                <span className="font-medium">
                  {isEngineeringRelatedChecked(row) ? "Yes" : "No"}
                </span>
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mb-6 rounded-2xl border-2 border-brand/35 bg-brand-soft p-5 shadow-[0_1px_0_rgba(36,31,42,0.04)]">
        <h3 className="text-base font-semibold text-ink">
          Engineering-titled degree
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
          Separate from the per-role engineering checkboxes above. Pre-ticked when
          the qualification title names engineering. You can change it.
        </p>
        <label className="mt-4 flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 h-4 w-4 accent-brand"
            checked={engineeringTitled}
            onChange={(e) => onEngineeringTitledChange(e.target.checked)}
          />
          <span className="text-sm font-medium text-ink">
            Is this an engineering-titled degree?
          </span>
        </label>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-full border border-line bg-surface px-5 py-2.5 text-sm font-medium text-ink"
        >
          Back
        </button>
        <div className="flex flex-col items-end gap-1">
          <div className="flex flex-wrap items-center justify-end gap-2">
            {canSendDuration && onSendToManualReview ? (
              <button
                type="button"
                onClick={onSendToManualReview}
                disabled={nextBusy}
                className={`${BTN_SECONDARY} px-5 py-2.5 disabled:cursor-not-allowed disabled:opacity-60`}
              >
                {nextBusy ? "Sending…" : "Send to manual review"}
              </button>
            ) : null}
            <button
              type="button"
              onClick={onNext}
              disabled={nextBusy || !canContinue}
              title={blockReason ?? undefined}
              className={`${BTN_PRIMARY} px-5 py-2.5 disabled:cursor-not-allowed disabled:bg-ink-faint disabled:opacity-100 disabled:shadow-none disabled:hover:bg-ink-faint`}
            >
              {nextBusy ? "Assessing…" : "Continue to ANZSCO assessment"}
            </button>
          </div>
          {blockReason ? (
            <p role="alert" className="max-w-sm text-right text-xs text-[#b45309]">
              {blockReason}
            </p>
          ) : null}
        </div>
      </div>
      {readMetaFooter(transcriptData?.readMeta) ? (
        <p className="mt-6 text-[11px] text-ink-faint">{readMetaFooter(transcriptData?.readMeta)}</p>
      ) : null}
    </div>
  );
}

function DurationCheckSection({
  selectedLevels,
  data,
  loading,
  error,
  onRetry,
  onCorrect,
  lateral,
}: {
  selectedLevels: DegreeLevel[];
  data: TranscriptDataSummary | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onCorrect: (degreeLevel: DegreeLevel, correction: DurationCorrection) => Promise<void>;
  lateral: {
    caseId: string;
    view: NonNullable<TranscriptDataSummary["lateralEntry"]>;
    onChange: (data: TranscriptDataSummary) => void;
    open: boolean;
    onOpenChange: (open: boolean) => void;
  } | null;
}) {
  const rows = (data?.qualifications ?? []).filter((q) => selectedLevels.includes(q.degreeLevel) && !q.notUsedForAssessment);
  return (
    <section className="mb-5 rounded-2xl border border-line bg-card p-5 shadow-[0_1px_0_rgba(36,31,42,0.04)]">
      <h3 className="mb-1 text-base font-semibold text-ink">Study duration</h3>
      <p className="mb-4 text-xs leading-relaxed text-ink-muted">
        Taken from Transcript data: printed years or semesters, otherwise converted
        from credits. You can correct it here.
      </p>
      {loading ? (
        <p className="flex items-center gap-2.5 text-sm text-ink-muted">
          <Spinner />
          Reading durations…
        </p>
      ) : error ? (
        <div>
          <p role="alert" className="text-sm text-[#b45309]">{error}</p>
          <button type="button" className={`mt-3 ${BTN_SECONDARY}`} onClick={onRetry}>
            Try again
          </button>
        </div>
      ) : !rows.length ? (
        <p className="text-sm text-ink-muted">No qualifications to check.</p>
      ) : (
        <div className="space-y-3">
          {rows.map((q) => (
            <DurationCheckRow key={q.degreeLevel} q={q} onCorrect={(c) => onCorrect(q.degreeLevel, c)} />
          ))}
        </div>
      )}
      {lateral ? (
        <LateralEntrySection
          caseId={lateral.caseId}
          view={lateral.view}
          onChange={lateral.onChange}
          open={lateral.open}
          onOpenChange={lateral.onOpenChange}
        />
      ) : null}
    </section>
  );
}

const INPUT = `w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink transition focus:border-brand focus:ring-2 focus:ring-brand-ring/40 ${FOCUS_RING}`;

function formatCompletionDate(date: string): string {
  const [year, month, day] = date.split("-");
  if (!month) return year!;
  return new Intl.DateTimeFormat("en-AU", {
    year: "numeric",
    month: "short",
    ...(day ? { day: "numeric" } : {}),
    timeZone: "UTC",
  }).format(new Date(`${year}-${month}-${day ?? "01"}T00:00:00Z`));
}

function CompletionDateControl({ qualification, saving, onSave }: {
  qualification: QualificationTranscriptSummary;
  saving: boolean;
  onSave: (date: string | null) => Promise<void>;
}) {
  const detected = qualification.transcript.completionPeriod;
  const corrected = qualification.overrides.completionDate;
  const current = corrected ?? detected;
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  async function save(date: string | null) {
    setError(null);
    try {
      await onSave(date);
      setEditing(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  return (
    <div className="mt-3 border-t border-line pt-3 text-sm">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="text-ink-muted">Degree completion date</span>
        <span className="font-medium text-ink">{current ? formatCompletionDate(current) : "Not found"}</span>
        {corrected ? <span className="text-xs text-ink-muted">Edited by assessor</span> : null}
        {!editing ? (
          <button
            type="button"
            disabled={saving}
            className="text-xs font-medium text-brand hover:text-brand-dark disabled:opacity-50"
            onClick={() => {
              setValue(corrected ?? "");
              setEditing(true);
            }}
          >
            Edit completion date
          </button>
        ) : null}
      </div>
      {editing ? (
        <form className="mt-3 space-y-2" onSubmit={(event) => {
          event.preventDefault();
          void save(value);
        }}>
          <label className="block max-w-xs">
            <span className="mb-1 block font-medium text-ink">Corrected completion date</span>
            <input
              type="date"
              min="1950-01-01"
              max="2100-12-31"
              required
              value={value}
              disabled={saving}
              onChange={(event) => setValue(event.target.value)}
              className={INPUT}
            />
          </label>
          {detected ? <p className="text-xs text-ink-muted">Detected from records · {formatCompletionDate(detected)}</p> : null}
          <div className="flex flex-wrap gap-2">
            <button type="submit" disabled={saving || !value || value === corrected} className={`${BTN_PRIMARY} disabled:opacity-50`}>
              {saving ? "Saving…" : "Save completion date"}
            </button>
            {corrected ? (
              <button type="button" disabled={saving} className={BTN_SECONDARY} onClick={() => void save(null)}>
                Clear correction
              </button>
            ) : null}
            <button type="button" disabled={saving} className={BTN_SECONDARY} onClick={() => {
              setEditing(false);
              setError(null);
            }}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}
      {error ? <p role="alert" className="mt-2 text-xs text-[#b45309]">{error}</p> : null}
    </div>
  );
}

function DurationCheckRow({
  q,
  onCorrect,
}: {
  q: QualificationTranscriptSummary;
  onCorrect: (correction: DurationCorrection) => Promise<void>;
}) {
  const check = q.durationCheck;
  const needsReview = !check.ok;
  const [open, setOpen] = useState(false);
  const showForm = needsReview || open;
  return (
    <div
      className={`rounded-xl border px-4 py-3 ${
        needsReview ? "border-[#fdba74] bg-[#fffaf3]" : "border-line bg-surface-subtle"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-ink-muted">
          {qualificationDisplayTitle(q)}
        </p>
        <DurationStatusPill status={check.status} />
      </div>
      <div className="mt-2">
        <DurationSummary q={q} uncertain={needsReview} />
      </div>
      {showForm ? (
        <CorrectionForm
          q={q}
          autoFocusDuration={needsReview}
          onCancel={needsReview ? undefined : () => setOpen(false)}
          onSave={async (c) => {
            await onCorrect(c);
            setOpen(false);
          }}
        />
      ) : (
        <button
          type="button"
          className="mt-2 text-xs font-medium text-brand hover:text-brand-dark"
          onClick={() => setOpen(true)}
        >
          Edit
        </button>
      )}
    </div>
  );
}

function CorrectionForm({
  q,
  onCancel,
  onSave,
  autoFocusDuration = false,
}: {
  q: QualificationTranscriptSummary;
  onCancel?: () => void;
  onSave: (c: DurationCorrection) => Promise<void>;
  autoFocusDuration?: boolean;
}) {
  const text = (n: number | null) => (n == null ? "" : String(Math.round(n * 100) / 100));
  // A default duration is not an entry: start empty so saving keeps it a default.
  const [counted, setCounted] = useState(q.basis === "default" ? "" : text(q.effective.countedYears));
  const [award, setAward] = useState<string>(q.awardManual ? q.award : "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const durationRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!autoFocusDuration) return;
    const node = durationRef.current;
    if (!node) return;
    node.focus();
    node.select();
  }, [autoFocusDuration]);

  function years(value: string, label: string): number | null {
    const t = value.trim();
    if (!t) return null;
    const n = Number(t);
    if (!Number.isFinite(n) || n < 0.5 || n > 12) throw new Error(`${label} must be between 0.5 and 12 years.`);
    return Math.round(n * 100) / 100;
  }

  async function submit() {
    setError(null);
    const c: DurationCorrection = {};
    try {
      const n = years(counted, "Study duration");
      if (n !== q.effective.countedYears) {
        // Back to the transcript value clears the manual entry.
        c.countedYears = n != null && n === q.transcript.countedYears ? null : n;
      }
      const a = (award || null) as AwardLevel | null;
      if (a !== (q.awardManual ? q.award : null)) c.award = a;
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      return;
    }
    setBusy(true);
    try {
      await onSave(c);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  const durationInputClass = autoFocusDuration
    ? `${INPUT} border-[#fdba74] bg-white ring-2 ring-[#fdba74]/50 focus:border-[#f59e0b] focus:ring-[#f59e0b]/40`
    : INPUT;

  return (
    <form
      className="mt-3 border-t border-line pt-3"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink">Study duration (years)</span>
          <input
            ref={durationRef}
            className={durationInputClass}
            inputMode="decimal"
            value={counted}
            onChange={(e) => setCounted(e.target.value)}
            aria-invalid={autoFocusDuration || undefined}
          />
          <span className="mt-1 block text-xs text-ink-muted">
            From transcript: {formatYears(q.transcript.countedYears)}
          </span>
        </label>
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink">Award level</span>
          <select className={INPUT} value={award} onChange={(e) => setAward(e.target.value)}>
            <option value="">Detect from title ({awardOptionLabel(q.detectedAward)})</option>
            {AWARD_LEVEL_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error ? <p role="alert" className="mt-2 text-sm text-[#b45309]">{error}</p> : null}
      <div className="mt-3 flex items-center justify-end gap-2">
        {onCancel ? (
          <button type="button" className={BTN_SECONDARY} disabled={busy} onClick={onCancel}>
            Cancel
          </button>
        ) : null}
        <button type="submit" className={BTN_PRIMARY} disabled={busy}>
          {busy ? "Saving…" : "Save"}
        </button>
      </div>
    </form>
  );
}
