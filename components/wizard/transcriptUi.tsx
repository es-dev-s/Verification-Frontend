"use client";

import { useId, useState } from "react";
import {
  DEGREE_LEVEL_LABELS,
  type DegreeLevel,
  type DurationCheckStatus,
  type QualificationTranscriptSummary,
} from "@/lib/types";

const UNIT_PLURAL: Record<string, string> = {
  semester: "semesters",
  trimester: "trimesters",
  quarter: "quarters",
};

/** "4 years", "3.5 years", "1 year". */
export function formatYears(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const v = Math.round(n * 100) / 100;
  return `${v} ${v === 1 ? "year" : "years"}`;
}

/** "4 years · 8 semesters" when the transcript is semester-based. */
export function formatCountedDuration(q: QualificationTranscriptSummary): string {
  const years = q.effective.countedYears;
  if (years == null) return "Not counted";
  const manual = q.overrides.countedYears != null;
  const terms = !manual ? q.transcript.terms : null;
  const unit = q.transcript.unit ? UNIT_PLURAL[q.transcript.unit] : null;
  return terms && unit ? `${formatYears(years)} · ${terms} ${unit}` : formatYears(years);
}

const UNIT_NAME: Record<string, string> = {
  semester: "Semester",
  trimester: "Trimester",
  quarter: "Quarter",
  year: "Year",
};

/** "Semester 3 – Semester 8" / "Year 2 – Year 4"; null when the periods are unknown. */
export function formatPeriodRange(q: QualificationTranscriptSummary): string | null {
  const r = q.transcript.periodRange;
  if (!r) return null;
  const name = UNIT_NAME[r.unit] ?? r.unit;
  return r.first === r.last ? `${name} ${r.first}` : `${name} ${r.first} – ${name} ${r.last}`;
}

export function formatCredits(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${Math.round(n * 10) / 10} credits`;
}

export function formatShare(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  return `${Math.round(n * 100)}%`;
}

/** Prefer the transcript title, then a draft title, then the degree-level label. */
export function qualificationDisplayTitle(
  q: Pick<QualificationTranscriptSummary, "title" | "degreeLevel">,
  draftTitle?: string | null,
): string {
  const fromTranscript = q.title?.trim();
  if (fromTranscript) return fromTranscript;
  const fromDraft = draftTitle?.trim();
  if (fromDraft) return fromDraft;
  return DEGREE_LEVEL_LABELS[q.degreeLevel as DegreeLevel] ?? q.degreeLevel;
}

const NEUTRAL_PILL = "bg-surface-tint text-ink-muted ring-1 ring-line";

const STATUS_LABEL: Record<DurationCheckStatus, string> = {
  edited: "Edited by assessor (manual)",
  transcript: "From transcript",
  credits: "Converted from credits",
  default: "Default",
  missing: "Duration uncertain",
  conflict: "Duration conflict",
};

const CONFIDENCE_LABEL: Record<"high" | "medium" | "low", string> = {
  high: "High",
  medium: "Medium",
  low: "Low",
};

const CONFIDENCE_CLASS: Record<"high" | "medium" | "low", string> = {
  high: "bg-success-soft text-success",
  medium: "bg-[#fff7ed] text-[#b45309] ring-1 ring-[#fdba74]/60",
  low: "bg-[#fef2f2] text-[#b91c1c] ring-1 ring-[#fecaca]",
};

/** Small confidence pill: High = green, Medium = amber, Low = red. */
export function DurationConfidencePill({
  confidence,
}: {
  confidence: "high" | "medium" | "low" | null | undefined;
}) {
  if (!confidence) return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${CONFIDENCE_CLASS[confidence]}`}
    >
      {CONFIDENCE_LABEL[confidence]}
    </span>
  );
}

const STATUS_CLASS: Record<DurationCheckStatus, string> = {
  edited: NEUTRAL_PILL,
  transcript: "bg-success-soft text-success",
  credits: NEUTRAL_PILL,
  default: NEUTRAL_PILL,
  missing: "bg-[#fff7ed] text-[#b45309] ring-1 ring-[#fdba74]/60",
  conflict: "bg-[#fef2f2] text-[#b91c1c] ring-1 ring-[#fecaca]",
};

export function DurationStatusPill({ status }: { status: DurationCheckStatus }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${STATUS_CLASS[status]}`}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

/** Flag shown when the counted duration was converted from the credit total. */
export function CreditConversionPill({ label }: { label: string | null | undefined }) {
  if (!label) return null;
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium ${NEUTRAL_PILL}`}
    >
      {label}
    </span>
  );
}

/** Short duration line plus optional expandable method text. */
export function DurationSummary({
  q,
  uncertain,
}: {
  q: QualificationTranscriptSummary;
  uncertain?: boolean;
}) {
  const conflict = q.basis !== "manual" ? q.transcript.conflict : null;
  if (process.env.NODE_ENV !== "production") {
    console.debug(
      `[duration-trace] step=badge level=${q.degreeLevel} shown=${q.effective.countedYears ?? "none"} status=${q.durationCheck.status} confidence=${q.transcript.confidence}${conflict ? " conflict" : ""}`,
    );
  }
  if (conflict) {
    return (
      <div>
        <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-[#b91c1c]">
          <span>{conflict.message}</span>
        </p>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
          Enter the programme length, or send the case to manual review.
        </p>
      </div>
    );
  }
  if (uncertain || !q.durationCheck.ok) {
    return (
      <div>
        <p className="text-sm font-semibold text-[#b45309]">
          Duration couldn&apos;t be determined – manual review
        </p>
        <p className="mt-1 text-xs leading-relaxed text-ink-muted">
          Enter the programme length to continue.
        </p>
      </div>
    );
  }
  if (q.effective.countedYears == null) {
    return <p className="text-sm font-semibold text-ink">Not available</p>;
  }
  return (
    <div>
      <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
        <span>{formatCountedDuration(q)}</span>
        <DurationConfidencePill confidence={q.transcript.confidence} />
        {q.basis === "default" ? (
          <span className="text-xs font-normal text-ink-muted">(default)</span>
        ) : null}
        {q.basis === "manual" ? (
          <span className="text-xs font-normal text-ink-muted">(manual)</span>
        ) : null}
      </p>
      {formatPeriodRange(q) ? (
        <p className="mt-0.5 text-xs text-ink-muted">{formatPeriodRange(q)}</p>
      ) : null}
      <DurationHowDetails method={q.transcript.method || q.durationCheck.message} />
    </div>
  );
}

/** Expandable signal / method text — keeps the main tile short. */
export function DurationHowDetails({ method }: { method: string | null | undefined }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const text = method?.trim();
  if (!text) return null;
  return (
    <div className="mt-1.5">
      <button
        type="button"
        className="text-xs font-medium text-brand hover:text-brand-dark"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((v) => !v)}
      >
        How was this worked out?
      </button>
      {open ? (
        <p id={id} className="mt-1 text-xs leading-relaxed text-ink-muted">
          {text}
        </p>
      ) : null}
    </div>
  );
}

/** Small label/value tile used by Transcript data and Verify details. */
export function DataTile({
  label,
  value,
  hint,
  tag,
  highlight,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  tag?: string | null;
  highlight?: boolean;
}) {
  return (
    <div
      className={`rounded-xl border px-4 py-3 ${
        highlight
          ? "border-[#fdba74] bg-[#fffaf3] ring-1 ring-[#fdba74]/40"
          : "border-line bg-surface-subtle"
      }`}
    >
      <p className="flex flex-wrap items-center gap-2 text-xs font-medium text-ink-muted">
        {label}
        {tag ? (
          <span className="rounded-full bg-brand-soft px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-brand">
            {tag}
          </span>
        ) : null}
      </p>
      <div className="mt-1 text-sm font-semibold text-ink">{value}</div>
      {hint ? <div className="mt-0.5 text-xs leading-snug text-ink-muted">{hint}</div> : null}
    </div>
  );
}

/** True when a lateral-entry reason is only repeating the duration warning. */
export function isDurationLateralReason(reason: string | null | undefined): boolean {
  if (!reason) return false;
  return /duration/i.test(reason);
}
