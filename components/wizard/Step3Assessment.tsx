"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type {
  AnzscoCandidate,
  AssessmentResult,
  CoreBand,
  EmAnswers,
  EngineeringManagerCheck as EngineeringManagerResult,
  EtTierDetail,
  OccupationCheck,
  RubricSubjectCatalogEntry,
  SubjectMatchRow,
  VocationalAssessmentDetail,
  VocationalUnitMatch,
} from "@/lib/types";
import { gateBlocksScoring } from "@/lib/types";
import { EngineeringManagerCheck } from "./EngineeringManagerCheck";
import { SpecialisationCard } from "./SpecialisationCard";
import { AssociateFallbackCard } from "./AssociateFallbackCard";
import { FOCUS_RING } from "./UploadTile";
import { Gate1Box } from "./Gate1Box";
import {
  hideAnzscoForBusinessDegree,
  hideAnzscoForDurationUnknown,
  hideAnzscoForFieldNotListed,
  nonEngineeringCategory,
} from "@/lib/businessDegree";
import {
  etDualScoreNote,
  familyPrimaryTitle,
  isAssessorSelectedOccupation,
  resolveDisplayOwnMatchPct,
} from "@/lib/occupationScoreDisplay";
import {
  buildOccupationCards,
  checkDisplayScore,
  familyRowFor,
  formatPts,
  formatScorePct,
  occupationCardTieNote,
  orderOccupationCards,
  preferredAssessmentViewingCode,
  trackPrioritiesFromGate1,
  type RankableOccupationCard,
} from "@/lib/occupationCardRank";
import {
  confidenceBand,
  confidenceBandLabel,
  determinationDisplayLabel,
  determinationFor,
} from "@/lib/scoreLabels";
import { EtDualScoreLine } from "./EtDualScoreLine";
import {
  BusinessDegreeBanner,
  DurationUnknownBanner,
  FieldNotListedBanner,
  NotUsedForAssessmentNote,
} from "./BusinessDegree";
import { LateralEntryLine } from "./LateralEntryCard";
import { ManualOccupationPicker } from "./ManualOccupationPicker";
import { QualificationEvidenceBox } from "./QualificationEvidenceBox";

const CORE_BAND_LABEL: Record<CoreBand, string> = {
  no_risk: "No Risk",
  low_risk: "Low Risk",
  medium_risk: "Medium Risk",
  high_risk: "High Risk",
};

const FOUNDATIONAL_BAND_LABEL: Record<"no_risk" | "low_risk" | "flag", string> = {
  no_risk: "No Risk",
  low_risk: "Low Risk",
  flag: "Flag",
};

function electiveStatusLabel(v: VocationalAssessmentDetail): string {
  if (v.electiveStatus === "not_assessed") return "Not assessed – minimum not set";
  return v.electiveStatus === "met" ? "Met" : "Not met";
}

function unitMatchLabel(m: VocationalUnitMatch): string {
  switch (m.matchType) {
    case "exact":
      return "Code";
    case "release":
      return `Release ${m.transcriptCode ?? ""}`.trim();
    case "equivalent":
      return `Via ${m.transcriptCode ?? "equivalent code"}`;
    case "typo":
      return `Typo ${m.transcriptCode ?? ""}`.trim();
    case "title":
      return "Title only";
  }
}

function coverageLabel(matched: number, expected: number, pct: number): string {
  const rounded = Number.isInteger(pct) ? String(pct) : pct.toFixed(1);
  return `${matched} / ${expected} — ${rounded}%`;
}

function suggestionBadge(c: AnzscoCandidate): { label: string; className: string } | null {
  switch (c.suggestionStatus) {
    case "recommended":
      return { label: "Recommended", className: "bg-success-soft text-success" };
    case "eligible":
      return { label: "Eligible", className: "bg-surface-tint text-ink" };
    case "rejected":
      return { label: "Rejected", className: "bg-[var(--warning-soft)] text-[var(--warning-ink)]" };
    case "review":
      return { label: "Review", className: "bg-[var(--warning-soft)] text-[var(--warning-ink)]" };
    default:
      return null;
  }
}

const DRAFTSPERSON_PATH_LABEL: Record<NonNullable<AnzscoCandidate["draftspersonPath"]>["path"], string> = {
  au_unit_codes: "AU unit codes",
  overseas_subjects: "Overseas subjects",
  both_best: "Both scored · best kept",
};

/** 312211 / 312311: which draftsperson path was scored, with the origin reason. */
function DraftspersonPathNote({ c }: { c: AnzscoCandidate }) {
  const p = c.draftspersonPath;
  if (!p) return null;
  return (
    <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
      <span
        className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
          p.path === "both_best"
            ? "bg-[var(--warning-soft)] text-[var(--warning-ink)]"
            : "bg-surface-tint text-ink"
        }`}
      >
        {DRAFTSPERSON_PATH_LABEL[p.path]}
      </span>
      <span className="min-w-0 break-words">
        Origin {p.origin}: {p.reason}
        {p.alsoScored
          ? ` Also scored ${DRAFTSPERSON_PATH_LABEL[p.alsoScored.path]}: ${p.alsoScored.confidenceScore}%.`
          : ""}
      </span>
    </p>
  );
}

function methodBadge(method: SubjectMatchRow["method"]): {
  label: string;
  className: string;
} {
  switch (method) {
    case "exact":
      return {
        label: "Exact match",
        className: "bg-brand-soft text-brand-deeper",
      };
    case "fuzzy":
      return {
        label: "Variant match",
        className: "bg-brand-soft text-brand-dark",
      };
    case "llm":
      return {
        label: "AI-matched",
        className: "bg-brand-soft text-brand ring-1 ring-brand-ring",
      };
    default:
      return {
        label: "Unclassified",
        className: "bg-surface-tint text-ink-muted",
      };
  }
}

/** Confidence badge from FINAL displayed score (Bug D — never use a stale stored band). */
function confidenceBadgeFromScore(scorePct: number | null | undefined): {
  label: string;
  className: string;
  band: "high" | "medium" | "low";
} | null {
  if (scorePct == null || !Number.isFinite(scorePct)) return null;
  const band = confidenceBand(scorePct);
  const label = confidenceBandLabel(band);
  if (!band || !label) return null;
  switch (band) {
    case "high":
      return { label, className: "bg-success-soft text-success", band };
    case "medium":
      return { label, className: "bg-brand-soft text-brand-dark", band };
    case "low":
      return {
        label,
        className: "bg-[var(--warning-soft)] text-[var(--warning-ink)]",
        band,
      };
  }
}

function confidenceBadge(confidence: AnzscoCandidate["confidence"] | AssessmentResult["confidence"]): {
  label: string;
  className: string;
} | null {
  // Legacy path — prefer confidenceBadgeFromScore with the card %.
  if (!confidence) return null;
  const fake =
    confidence === "high" ? 78 : confidence === "medium" ? 52 : confidence === "low" ? 35 : null;
  return confidenceBadgeFromScore(fake);
}

/** Fallback numeric score when API field is missing (cached legacy results). */
function resolveConfidenceScore(c: AnzscoCandidate): number {
  if (typeof c.confidenceScore === "number" && Number.isFinite(c.confidenceScore)) {
    return Math.max(0, Math.min(100, Math.round(c.confidenceScore * 10) / 10));
  }
  const coverage = c.corePct * 0.65 + c.foundationalPct * 0.35;
  if (c.confidence === "high") return Math.round((78 + coverage * 0.18) * 10) / 10;
  if (c.confidence === "medium") return Math.round((52 + coverage * 0.22) * 10) / 10;
  if (c.confidence === "low") return Math.round((35 + coverage * 0.15) * 10) / 10;
  return Math.round((8 + coverage * 0.34) * 10) / 10;
}

function formatConfidencePct(score: number): string {
  return formatScorePct(score);
}

/** Family-adjusted % — shared 1-decimal formatter. */
function formatAdjustedPct(score: number): string {
  return formatScorePct(score);
}

function selectedBadgeLabel(source: "assessor" | "user" | undefined) {
  return source === "user" ? "User-selected" : "Assessor-selected occupation";
}

/** Full-width line under the title when a related-field mismatch penalty was applied. */
function fieldMismatchLine(c: AnzscoCandidate) {
  const pts = c.fieldMismatchPenalty;
  const reason = c.fieldMismatchReason?.trim();
  if (pts == null || !reason) return null;
  const body = reason.charAt(0).toLowerCase() + reason.slice(1);
  return (
    <p className="mt-1 text-[10px] leading-snug text-[#b45309] [overflow-wrap:normal] [word-break:normal]">
      −{formatPts(pts)} pts: {body}
    </p>
  );
}

/** Tier / unit coverage lines for a candidate card. */
function CandidateMetrics({
  c,
  compact = false,
  className,
}: {
  c: AnzscoCandidate;
  compact?: boolean;
  className: string;
}) {
  const rows: Array<[string, string]> = c.suggestionStatus
    ? [
        ["Foundational", coverageLabel(c.foundationalMatched, c.foundationalExpected, c.foundationalPct)],
        ["Core units", coverageLabel(c.coreMatched, c.coreExpected, c.corePct)],
      ]
    : c.vocational
    ? [
        ...(c.vocational.foundationalTotal
          ? [
              [
                "Foundational",
                `${c.vocational.foundationalMatched ?? 0}/${c.vocational.foundationalTotal}${
                  c.vocational.foundationalBand ? ` · ${FOUNDATIONAL_BAND_LABEL[c.vocational.foundationalBand]}` : ""
                }`,
              ] as [string, string],
            ]
          : []),
        [
          "Core units",
          `${c.vocational.coreMatched}/${c.vocational.coreTotal} · ${CORE_BAND_LABEL[c.vocational.coreBand]}`,
        ],
        ["Electives", electiveStatusLabel(c.vocational)],
        ["Qualification", c.vocational.qualificationMet ? "Accepted" : "To confirm"],
      ]
    : [
        ["Tier 1", coverageLabel(c.foundationalMatched, c.foundationalExpected, c.foundationalPct)],
        ["Tier 2", coverageLabel(c.coreMatched, c.coreExpected, c.corePct)],
        ...((c.capstoneApplies ?? c.track !== "engineering_associate") === false
          ? []
          : [["Capstone", c.tier3GateMet ? "Capstone found" : "Capstone not found"] as [string, string]]),
      ];
  const shown = compact ? rows.slice(0, 2) : rows;
  return (
    <dl className={className}>
      {shown.map(([label, value]) => (
        <div key={label} className="flex min-w-0 justify-between gap-2">
          <dt className="shrink-0 text-ink-muted">{label}</dt>
          <dd className={`min-w-0 break-words text-right ${/\d/.test(value) ? "font-mono tabular-nums" : ""}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function determinationLabel(
  determination: AnzscoCandidate["determination"] | AssessmentResult["determination"] | undefined,
): string | null {
  return determinationDisplayLabel(determination ?? null);
}

function determinationLabelFromScore(scorePct: number | null | undefined): string | null {
  if (scorePct == null || !Number.isFinite(scorePct)) return null;
  return determinationDisplayLabel(determinationFor(scorePct));
}

function determinationDowngradeNote(c: AnzscoCandidate | null | undefined): string | null {
  const notes = c?.qualificationNotes ?? [];
  const hit = notes.find(
    (n) => /capstone/i.test(n) || /qualification check capped/i.test(n),
  );
  return hit ?? null;
}

function isScoringMatch(m: SubjectMatchRow): boolean {
  return Boolean(
    m.rubricSubject &&
      m.method !== "none" &&
      m.category !== "catchAll" &&
      m.rubricSubject !== "Others",
  );
}

function lightNormalize(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Gate 1 stops scoring (an assessor-selected occupation re-opens it). */
function isGateBlocked(assessment: AssessmentResult | null | undefined): boolean {
  // Business / Others never show ANZSCO cards, even if an older save locked one.
  if (assessment?.gate1?.businessDegree) return true;
  if (assessment?.gate1?.durationUnknown) return true;
  if (assessment?.gate1?.fieldNotListed) return true;
  return gateBlocksScoring(assessment);
}

const TRACK_SHORT: Record<NonNullable<AnzscoCandidate["track"]>, string> = {
  professional_engineer: "Professional Engineer track",
  engineering_technologist: "Engineering Technologist track",
  engineering_associate: "Engineering Associate track",
};

function candidatesFromAssessment(
  assessment: AssessmentResult,
): AnzscoCandidate[] {
  // Gate 1 blocked (not eligible / manual review): nothing was scored.
  if (isGateBlocked(assessment)) return [];
  // Up to 3 matched + ET (Maybe Suitable) when ET took a top-3 slot.
  if (assessment.candidates?.length) return assessment.candidates.slice(0, 4);

  // Legacy cached results without candidates[] — synthesize one card.
  if (!assessment.anzscoCode && !assessment.title) {
    return [
      {
        anzscoCode: "—",
        title: "No occupation match",
        foundationalMatched: assessment.foundationalMatched,
        foundationalExpected: assessment.foundationalExpected,
        foundationalPct: assessment.foundationalPct,
        coreMatched: assessment.coreMatched,
        coreExpected: assessment.coreExpected,
        corePct: assessment.corePct,
        tier3GateMet: assessment.tier3GateMet,
        confidence: assessment.confidence,
        confidenceScore: assessment.confidenceScore,
        determination: assessment.determination,
        recommended: assessment.recommended,
        matches: assessment.matches,
        missingSubjects: assessment.missingSubjects ?? { tier1: [], tier2: [] },
        unmatched: assessment.unmatched,
        subjectCatalog: [],
      },
    ];
  }

  return [
    {
      anzscoCode: assessment.anzscoCode ?? "—",
      title: assessment.title ?? "Occupation",
      foundationalMatched: assessment.foundationalMatched,
      foundationalExpected: assessment.foundationalExpected,
      foundationalPct: assessment.foundationalPct,
      coreMatched: assessment.coreMatched,
      coreExpected: assessment.coreExpected,
      corePct: assessment.corePct,
      tier3GateMet: assessment.tier3GateMet,
      confidence: assessment.confidence,
      confidenceScore: assessment.confidenceScore,
      determination: assessment.determination,
      recommended: assessment.recommended,
      matches: assessment.matches,
      missingSubjects: assessment.missingSubjects ?? { tier1: [], tier2: [] },
      unmatched: assessment.unmatched,
      subjectCatalog: [],
    },
  ];
}

function transcriptSourceLabel(assessment: AssessmentResult): string {
  if (assessment.transcriptSource?.label) return assessment.transcriptSource.label;
  if (assessment.mastersFallbackUsed) {
    return "Matched using: Master's transcript (fallback — Bachelor's core coverage was below threshold)";
  }
  const used = assessment.qualificationsUsed ?? [];
  if (used.includes("bachelor") && !used.includes("master")) {
    return "Matched using: Bachelor's transcript";
  }
  if (used.includes("master") && !used.includes("bachelor")) {
    return "Matched using: Master's transcript";
  }
  if (used.includes("bachelor") && used.includes("master")) {
    return "Matched using: Bachelor's and Master's transcript subjects";
  }
  return "Matched using: transcript subjects";
}

type GroupedRubricSubject = {
  rubricSubject: string;
  tier: "tier1" | "tier2";
  hits: SubjectMatchRow[];
  bestMethod: SubjectMatchRow["method"];
};

/** Prior-study subject name → the Foundational rubric subject it matched (one occupation). */
function priorStudyUse(matches: readonly SubjectMatchRow[]): Map<string, string> {
  const used = new Map<string, string>();
  for (const m of matches) {
    if (!m.priorStudy || !isScoringMatch(m) || m.tier !== "tier1") continue;
    const key = lightNormalize(m.transcriptName);
    if (!used.has(key)) used.set(key, m.rubricSubject!);
  }
  return used;
}

const PRIOR_STUDY_SECTION_ID = "prior-study-subjects";

/** Lateral entry: the earlier study's subjects, as their own section next to Extracted subjects. */
function PriorStudySubjects({
  names,
  source,
  matches,
  open,
  onToggle,
}: {
  names: string[];
  /** Prior study document name(s), when known. */
  source: string | null;
  /** Matches of the occupation in view; prior-study ones are marked as used. */
  matches: readonly SubjectMatchRow[];
  open: boolean;
  onToggle: () => void;
}) {
  const used = priorStudyUse(matches);
  const usedCount = names.filter((n) => used.has(lightNormalize(n))).length;
  const listId = `${PRIOR_STUDY_SECTION_ID}-list`;
  return (
    <section
      id={PRIOR_STUDY_SECTION_ID}
      aria-label="Prior study subjects"
      className="scroll-mt-6 overflow-hidden rounded-2xl border border-line bg-card"
    >
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={listId}
        className={`flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition hover:bg-surface-subtle sm:px-5 ${FOCUS_RING}`}
      >
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
              Prior study subjects
            </span>
            <span className="rounded-full bg-surface-subtle px-2 py-0.5 text-xs font-semibold tabular-nums text-ink ring-1 ring-line">
              {names.length}
            </span>
          </span>
  
        </span>
        <span className="flex shrink-0 items-center gap-2.5">
          {usedCount ? (
            <span className="rounded-full bg-brand/15 px-2.5 py-1 text-xs font-semibold text-[#8a4f12]">
              {usedCount} used in matching
            </span>
          ) : null}
          <svg
            aria-hidden="true"
            viewBox="0 0 20 20"
            fill="currentColor"
            className={`h-5 w-5 text-ink-muted transition-transform ${open ? "rotate-180" : ""}`}
          >
            <path
              fillRule="evenodd"
              d="M5.23 7.21a.75.75 0 0 1 1.06.02L10 11.17l3.71-3.94a.75.75 0 1 1 1.08 1.04l-4.25 4.5a.75.75 0 0 1-1.08 0l-4.25-4.5a.75.75 0 0 1 .02-1.06Z"
              clipRule="evenodd"
            />
          </svg>
        </span>
      </button>
      {open ? (
        <ul
          id={listId}
          className="grid max-h-72 gap-1.5 overflow-y-auto overscroll-contain border-t border-line px-4 py-3.5 sm:grid-cols-2 sm:px-5 [scrollbar-gutter:stable]"
        >
          {names.map((name, i) => {
            const rubric = used.get(lightNormalize(name));
            return (
              <li
                key={`prior-${name}-${i}`}
                className={`rounded-lg px-2.5 py-2 text-xs leading-snug text-ink ${
                  rubric
                    ? "border-l-[3px] border-brand bg-brand/10"
                    : "bg-surface-subtle"
                }`}
              >
                <span className="flex items-start gap-1.5">
                  <span className="min-w-0 flex-1 font-medium">{name}</span>
                  {rubric ? (
                    <svg
                      aria-label="Used in matching"
                      role="img"
                      viewBox="0 0 20 20"
                      fill="currentColor"
                      className="mt-px h-4 w-4 shrink-0 text-[#8a4f12]"
                    >
                      <path
                        fillRule="evenodd"
                        d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.58l7.3-7.3a1 1 0 0 1 1.4 0Z"
                        clipRule="evenodd"
                      />
                    </svg>
                  ) : null}
                </span>
                {rubric ? (
                  <span className="mt-1 block text-xs text-[#8a4f12]">
                    Counted as <span className="font-semibold">{rubric}</span>
                  </span>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}

function groupMatchedByRubric(
  matches: SubjectMatchRow[],
  tier: "tier1" | "tier2",
): GroupedRubricSubject[] {
  const map = new Map<string, SubjectMatchRow[]>();
  for (const m of matches) {
    if (!isScoringMatch(m) || m.tier !== tier || !m.rubricSubject) continue;
    const list = map.get(m.rubricSubject) ?? [];
    list.push(m);
    map.set(m.rubricSubject, list);
  }
  const methodRank: Record<SubjectMatchRow["method"], number> = {
    exact: 0,
    fuzzy: 1,
    llm: 2,
    none: 3,
  };
  return [...map.entries()].map(([rubricSubject, hits]) => {
    const bestMethod = hits.reduce(
      (best, h) =>
        methodRank[h.method] < methodRank[best] ? h.method : best,
      hits[0]!.method,
    );
    return { rubricSubject, tier, hits, bestMethod };
  });
}

function splitVariants(
  catalog: RubricSubjectCatalogEntry | undefined,
  hits: SubjectMatchRow[],
): { matchedVariants: string[]; unmatchedVariants: string[] } {
  const variants = catalog?.variants ?? [];
  const hitNorms = new Set(
    hits.map((h) => lightNormalize(h.transcriptName)).filter(Boolean),
  );
  // Also treat exact variant equality against transcript names
  const matchedVariants: string[] = [];
  const unmatchedVariants: string[] = [];

  for (const v of variants) {
    const vn = lightNormalize(v);
    const hit = [...hitNorms].some(
      (hn) => hn === vn || hn.includes(vn) || vn.includes(hn),
    );
    if (hit) matchedVariants.push(v);
    else unmatchedVariants.push(v);
  }

  // Transcript hits that don't line up with a listed variant still count as matched evidence
  const coveredNorms = new Set(matchedVariants.map(lightNormalize));
  for (const h of hits) {
    const n = lightNormalize(h.transcriptName);
    if (!n) continue;
    if (![...coveredNorms].some((c) => c === n || c.includes(n) || n.includes(c))) {
      if (!matchedVariants.includes(h.transcriptName)) {
        matchedVariants.unshift(h.transcriptName);
      }
    }
  }

  return { matchedVariants, unmatchedVariants };
}

function TierGroupHeader({
  title,
  coverage,
}: {
  title: string;
  coverage: string;
}) {
  return (
    <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
      <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
        {title}
      </h4>
      <span className="font-mono text-[11px] tabular-nums text-ink-muted">
        {coverage}
      </span>
    </div>
  );
}

function EmptyListNote({ text }: { text: string }) {
  return <p className="py-2 text-xs text-ink-faint">{text}</p>;
}

/** Matched rubric subjects of one tier for the ANZSCO check card. */
function CheckTierList({
  title,
  coverage,
  groups,
  onShowPriorStudy,
}: {
  title: string;
  coverage: string;
  groups: GroupedRubricSubject[];
  onShowPriorStudy?: () => void;
}) {
  return (
    <div className="min-w-0 rounded-xl border border-line bg-surface-subtle p-3.5">
      <TierGroupHeader title={title} coverage={coverage} />
      {groups.length ? (
        <ul className="max-h-60 space-y-1.5 overflow-y-auto overscroll-contain pr-1 [scrollbar-gutter:stable]">
          {groups.map((g) => {
            const prior = g.hits.filter((h) => h.priorStudy).map((h) => h.transcriptName);
            const own = g.hits.filter((h) => !h.priorStudy).map((h) => h.transcriptName);
            return (
              <li key={`chk-${g.rubricSubject}`} className="rounded-lg bg-surface px-2.5 py-2">
                <p className="text-sm font-medium leading-snug text-ink">{g.rubricSubject}</p>
                {own.length ? (
                  <p className="mt-0.5 text-xs text-ink-muted">from {own.join(", ")}</p>
                ) : null}
                {prior.length ? (
                  onShowPriorStudy ? (
                    <button
                      type="button"
                      onClick={onShowPriorStudy}
                      title="Show prior study subjects"
                      className={`mt-1.5 flex w-full items-center gap-2 rounded-lg border-l-[3px] border-brand bg-brand/10 px-2 py-1.5 text-left text-xs text-ink transition hover:bg-brand/20 ${FOCUS_RING}`}
                    >
                      <span className="shrink-0 rounded-full bg-brand/20 px-2 py-0.5 font-semibold text-[#8a4f12]">
                        Prior study
                      </span>
                      <span className="min-w-0 truncate font-medium">{prior.join(", ")}</span>
                    </button>
                  ) : (
                    <span className="mt-1.5 flex items-center gap-2 rounded-lg border-l-[3px] border-brand bg-brand/10 px-2 py-1.5 text-xs text-ink">
                      <span className="shrink-0 rounded-full bg-brand/20 px-2 py-0.5 font-semibold text-[#8a4f12]">
                        Prior study
                      </span>
                      <span className="min-w-0 truncate font-medium">{prior.join(", ")}</span>
                    </span>
                  )
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyListNote text="No matches" />
      )}
    </div>
  );
}

/** Result of an assessor ANZSCO check (read-only; same card style as the occupation cards). */
function CheckResultCard({
  check,
  displayedScore,
  onClose,
  onShowPriorStudy,
  onContinue,
  continueBusy,
}: {
  check: OccupationCheck;
  displayedScore: number;
  onClose: () => void;
  onShowPriorStudy?: () => void;
  onContinue?: (occupation: string) => void;
  continueBusy?: boolean;
}) {
  const c = check.candidate;
  const conf = confidenceBadgeFromScore(displayedScore);
  const tier1 = groupMatchedByRubric(c.matches, "tier1");
  const tier2 = groupMatchedByRubric(c.matches, "tier2");
  return (
    <div className="mt-4 rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <span
              className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                suggestionBadge(c)?.className ??
                (c.recommended ? "bg-success-soft text-success" : "bg-surface-tint text-ink-muted")
              }`}
            >
              {suggestionBadge(c)?.label ?? (c.recommended ? "Would be recommended" : "Not recommended")}
            </span>
            {conf ? (
              <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${conf.className}`}>
                {conf.label}
              </span>
            ) : null}
          </div>
          <p className="mt-2 text-base font-semibold leading-snug text-ink [overflow-wrap:normal] [word-break:normal]">
            {c.title}
            <span className="font-mono tabular-nums"> · {c.anzscoCode}</span>
          </p>
          {c.track ? <p className="mt-0.5 text-xs text-ink-muted">{TRACK_SHORT[c.track]}</p> : null}
          <DraftspersonPathNote c={c} />
        </div>
        <div className="flex shrink-0 items-start gap-2">
          <p className="font-mono text-2xl font-semibold tabular-nums text-brand-deeper">
            {formatAdjustedPct(displayedScore)}
          </p>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close check"
            className={`rounded-full p-1.5 text-ink-muted transition hover:bg-surface-subtle hover:text-ink ${FOCUS_RING}`}
          >
            <svg aria-hidden="true" viewBox="0 0 20 20" fill="currentColor" className="h-4 w-4">
              <path d="M6.28 5.22a.75.75 0 0 0-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 1 0 1.06 1.06L10 11.06l3.72 3.72a.75.75 0 1 0 1.06-1.06L11.06 10l3.72-3.72a.75.75 0 0 0-1.06-1.06L10 8.94 6.28 5.22Z" />
            </svg>
          </button>
        </div>
      </div>
      {!check.trackOpen ? (
        <p className="mt-3 rounded-lg bg-[var(--warning-soft)] px-3 py-2 text-sm text-[var(--warning-ink)]">
          Gate 1 didn&apos;t open the {check.trackLabel ?? "occupation's"} track for this case.
          {onContinue
            ? " Continue still locks this ANZSCO and sends the case to manual intervention."
            : ""}
        </p>
      ) : null}
      {check.continueRouting?.kind && check.continueRouting.kind !== "ok" && check.trackOpen ? (
        <p className="mt-3 rounded-lg bg-[var(--warning-soft)] px-3 py-2 text-sm text-[var(--warning-ink)]">
          {check.continueRouting.message}
        </p>
      ) : null}
      {onContinue ? (
        <div className="mt-3 flex justify-end">
          <button
            type="button"
            disabled={continueBusy}
            onClick={() => onContinue(check.occupationId)}
            className="rounded-full bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark disabled:opacity-60"
          >
            {continueBusy ? "Continuing…" : "Continue with this ANZSCO"}
          </button>
        </div>
      ) : null}
      <CandidateMetrics c={c} className="mt-3 grid gap-x-5 gap-y-1 text-xs text-ink-muted sm:grid-cols-3" />
      {c.vocational ? null : (
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <CheckTierList
            title="Tier 1 · Foundational"
            coverage={coverageLabel(c.foundationalMatched, c.foundationalExpected, c.foundationalPct)}
            groups={tier1}
            onShowPriorStudy={onShowPriorStudy}
          />
          <CheckTierList
            title="Tier 2 · Core"
            coverage={coverageLabel(c.coreMatched, c.coreExpected, c.corePct)}
            groups={tier2}
          />
        </div>
      )}
    </div>
  );
}

/** Picker id of Engineering Manager (133211): opens its own check, never a suggestion. */
const ENGINEERING_MANAGER_ID = "engineering-manager";

/** Always-on assessor check: score any ANZSCO on the saved subjects (nothing is saved). Opens in a popup. */
function AnzscoCheck({
  onCheck,
  cards,
  onEngineeringManager,
  onShowPriorStudy,
  onContinue,
  continueBusy,
}: {
  onCheck: (occupationId: string) => Promise<OccupationCheck>;
  cards: readonly RankableOccupationCard[];
  onEngineeringManager?: (answers?: EmAnswers) => Promise<EngineeringManagerResult>;
  onShowPriorStudy?: () => void;
  onContinue?: (occupation: string) => void;
  continueBusy?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<OccupationCheck | null>(null);
  const [emOpen, setEmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pickerKey, setPickerKey] = useState(0);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  function close() {
    setOpen(false);
    triggerRef.current?.focus();
  }

  useEffect(() => {
    if (!open) return;
    dialogRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      // Let the picker close its own suggestion list first.
      if ((e.target as HTMLElement | null)?.getAttribute?.("aria-expanded") === "true") return;
      setOpen(false);
      triggerRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  async function run(occupationId: string) {
    setError(null);
    if (occupationId === ENGINEERING_MANAGER_ID && onEngineeringManager) {
      // Engineering Manager has its own check (answers + five requirements).
      setResult(null);
      setEmOpen(true);
      return;
    }
    setEmOpen(false);
    setBusy(true);
    try {
      setResult(await onCheck(occupationId));
    } catch (err) {
      setResult(null);
      setError(err instanceof Error ? err.message : "Could not check this occupation.");
    } finally {
      setBusy(false);
    }
  }

  function clear() {
    setResult(null);
    setEmOpen(false);
    setError(null);
    setPickerKey((k) => k + 1);
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-surface px-3.5 py-1.5 text-xs font-medium text-ink transition hover:border-brand-muted hover:bg-brand-soft/50 ${FOCUS_RING}`}
      >
        Check an ANZSCO
      </button>
      {open ? (
        <div
          className="fixed inset-0 z-50 overflow-y-auto bg-[rgba(36,31,42,0.45)] p-4"
          onClick={close}
        >
          <div className="flex min-h-full items-start justify-center pt-[8vh]">
            <div
              ref={dialogRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="anzsco-check-title"
              tabIndex={-1}
              className="w-full max-w-2xl rounded-2xl border border-line bg-surface shadow-xl outline-none"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
                <h3 id="anzsco-check-title" className="text-base font-semibold text-ink">
                  Check an ANZSCO
                </h3>
                <button
                  type="button"
                  onClick={close}
                  className={`shrink-0 rounded-full border border-line px-3 py-1 text-xs font-medium text-ink-muted hover:bg-surface-tint ${FOCUS_RING}`}
                >
                  Close
                </button>
              </div>
              <div className="px-5 py-4">
                <ManualOccupationPicker
                  key={pickerKey}
                  compact
                  current={null}
                  busy={busy}
                  actionLabel="Check"
                  includeCheckOnly
                  onRun={(id) => void run(id)}
                />
                {error ? (
                  <p className="mt-3 text-sm leading-snug text-[var(--warning-ink)]">{error}</p>
                ) : null}
                {emOpen && onEngineeringManager ? (
                  <EngineeringManagerCheck load={onEngineeringManager} onClose={clear} />
                ) : null}
                {result ? (
                  <CheckResultCard
                    check={result}
                    displayedScore={checkDisplayScore(
                      cards,
                      result.candidate.anzscoCode,
                      result.candidate.title,
                      resolveConfidenceScore(result.candidate),
                    )}
                    onClose={clear}
                    onContinue={
                      onContinue
                        ? (occupation) => {
                            setOpen(false);
                            onContinue(occupation);
                          }
                        : undefined
                    }
                    continueBusy={continueBusy}
                    onShowPriorStudy={
                      onShowPriorStudy
                        ? () => {
                            setOpen(false);
                            onShowPriorStudy();
                          }
                        : undefined
                    }
                  />
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function SubjectVariantsModal({
  subjectName,
  tierLabel,
  catalog,
  hits,
  onClose,
}: {
  subjectName: string;
  tierLabel: string;
  catalog: RubricSubjectCatalogEntry | undefined;
  hits: SubjectMatchRow[];
  onClose: () => void;
}) {
  const { matchedVariants, unmatchedVariants } = splitVariants(catalog, hits);
  const covered = hits.length > 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-[rgba(36,31,42,0.45)] p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-labelledby="subject-variants-title"
      onClick={onClose}
    >
      <div
        className="max-h-[85vh] w-full max-w-lg overflow-hidden rounded-2xl border border-line bg-surface shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
              {tierLabel}
              {covered ? " · Covered" : " · Missing"}
            </p>
            <h3
              id="subject-variants-title"
              className="mt-1 text-base font-semibold text-ink"
            >
              {subjectName}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-full border border-line px-3 py-1 text-xs font-medium text-ink-muted hover:bg-surface-tint"
          >
            Close
          </button>
        </div>

        <div className="max-h-[calc(85vh-5.5rem)] space-y-5 overflow-y-auto px-5 py-4">
          {hits.length ? (
            <div>
              <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                Transcript matches ({hits.length})
              </h4>
              <ul className="mt-2 space-y-1.5">
                {hits.map((h, i) => {
                  const badge = methodBadge(h.method);
                  return (
                    <li
                      key={`hit-${h.transcriptName}-${i}`}
                      className="flex items-start justify-between gap-2 rounded-lg bg-surface-tint px-3 py-2"
                    >
                      <span className="text-xs font-medium text-ink">
                        {h.transcriptName}
                      </span>
                      <span
                        className={`shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-medium ${badge.className}`}
                      >
                        {badge.label}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          ) : null}

          <div>
            <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-success">
              Matched variants ({matchedVariants.length})
            </h4>
            {matchedVariants.length ? (
              <ul className="mt-2 space-y-1.5">
                {matchedVariants.map((v) => (
                  <li
                    key={`mv-${v}`}
                    className="rounded-lg border border-success-line bg-success-soft px-3 py-2 text-xs text-ink"
                  >
                    {v}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-ink-faint">
                No listed naming variants lined up with the transcript.
              </p>
            )}
          </div>

          <div>
            <h4 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
              Unmatched variants ({unmatchedVariants.length})
            </h4>
            {unmatchedVariants.length ? (
              <ul className="mt-2 space-y-1.5">
                {unmatchedVariants.map((v) => (
                  <li
                    key={`uv-${v}`}
                    className="rounded-lg bg-surface-tint px-3 py-2 text-xs text-ink-muted"
                  >
                    {v}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-xs text-ink-faint">
                {variantsEmptyMessage(catalog)}
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Step 3 breakdown for unit-code occupations (e.g. 312311). */
function VocationalBreakdown({ detail }: { detail: VocationalAssessmentDetail }) {
  const t = detail.thresholds;
  const pool = detail.coreMode === "pool";
  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-line bg-surface-subtle px-3.5 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
            {pool ? "Core units (pool)" : "Core units"}
          </p>
          <p className="mt-1 text-sm font-medium text-ink">
            {detail.coreMatched}/{detail.coreTotal} · {CORE_BAND_LABEL[detail.coreBand]}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-faint">
            No Risk {t.noRisk}–{detail.coreTotal} · Low {t.lowRisk}–{t.noRisk - 1} · Medium{" "}
            {t.mediumRisk}–{t.lowRisk - 1} · High 0–{t.mediumRisk - 1}
          </p>
        </div>
        <div className="rounded-xl border border-line bg-surface-subtle px-3.5 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
            Electives
          </p>
          <p className="mt-1 text-sm font-medium text-ink">{electiveStatusLabel(detail)}</p>
          <p className="mt-0.5 text-[11px] text-ink-faint">{detail.electiveNote}</p>
        </div>
        <div className="rounded-xl border border-line bg-surface-subtle px-3.5 py-3">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
            Qualification
          </p>
          <p className="mt-1 text-sm font-medium text-ink">
            {detail.qualificationMet ? "Accepted" : "To confirm"}
          </p>
          <p className="mt-0.5 text-[11px] text-ink-faint">{detail.qualificationNote}</p>
        </div>
      </div>

      {detail.flags.length ? (
        <ul className="space-y-1 rounded-xl border border-line bg-[var(--warning-soft)] px-3.5 py-3">
          {detail.flags.map((f, i) => (
            <li key={`vf-${i}`} className="text-[12px] leading-snug text-[var(--warning-ink)]">
              {f}
            </li>
          ))}
        </ul>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-3 lg:items-stretch">
        <div className="flex h-[26rem] flex-col rounded-xl border border-line bg-surface-subtle p-3.5">
          <h3 className="mb-3 shrink-0 text-sm font-semibold text-ink">
            Matched core units ({detail.matchedCore.length})
          </h3>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 [scrollbar-gutter:stable]">
            {detail.matchedCore.length ? (
              <ul className="space-y-2">
                {detail.matchedCore.map((m) => (
                  <li key={`vm-${m.unitId}`} className="rounded-lg bg-surface px-2.5 py-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-xs font-medium text-ink">
                        <span className="font-mono">{m.code}</span> — {m.title}
                      </p>
                      <span className="shrink-0 rounded-md bg-surface-tint px-1.5 py-0.5 text-[10px] font-medium text-ink-muted">
                        {unitMatchLabel(m)}
                      </span>
                    </div>
                    {m.matchType !== "exact" ? (
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        {m.note}
                        {m.source ? (
                          <>
                            {" "}
                            <a
                              href={m.source}
                              target="_blank"
                              rel="noreferrer"
                              className="underline underline-offset-2"
                            >
                              source
                            </a>
                          </>
                        ) : null}
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyListNote text="No core units matched" />
            )}
          </div>
        </div>

        <div className="flex h-[26rem] flex-col rounded-xl border border-line bg-surface-subtle p-3.5">
          <h3 className="mb-3 shrink-0 text-sm font-semibold text-ink">
            Missing core units ({detail.missingCore.length})
          </h3>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 [scrollbar-gutter:stable]">
            {detail.missingCore.length ? (
              <ul className="space-y-1.5">
                {detail.missingCore.map((u) => (
                  <li
                    key={`vx-${u.unitId}`}
                    className="rounded-lg bg-surface px-2.5 py-2 text-xs text-ink-muted"
                  >
                    <span className="font-mono">{u.code}</span> — {u.title}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyListNote
                text={pool ? "Core units are a pool: unmatched pool units are not listed" : "All core units found"}
              />
            )}
          </div>
        </div>

        <div className="flex h-[26rem] flex-col rounded-xl border border-line bg-surface-subtle p-3.5">
          <h3 className="mb-3 shrink-0 text-sm font-semibold text-ink">
            Electives found ({detail.electivesFound.length})
          </h3>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 [scrollbar-gutter:stable]">
            {detail.electivesFound.length ? (
              <ul className="space-y-1.5">
                {detail.electivesFound.map((e) => (
                  <li
                    key={`ve-${e.code}`}
                    className="rounded-lg bg-surface px-2.5 py-2 text-xs text-ink-muted"
                  >
                    <span className="font-mono">{e.code}</span>
                    {e.name ? ` — ${e.name}` : ""}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyListNote text="No other unit codes on the transcript" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function BelowFloorReview({
  routing,
  unclassifiedCount,
  canContinue,
}: {
  routing: NonNullable<AssessmentResult["workflowRouting"]>;
  unclassifiedCount: number;
  canContinue: boolean;
}) {
  const score = Math.round(routing.highestConfidence);
  const floor = routing.minConfidence;
  const chosen = routing.topScores?.[0];
  const others = (routing.topScores ?? []).slice(1);
  const extraFactors = (routing.factors ?? []).filter((f) => f !== "Weak subject matching");
  return (
    <section
      role="status"
      aria-label="Manual review"
      className="overflow-hidden rounded-2xl border border-line bg-card"
    >
      <div className="flex items-start justify-between gap-4 bg-[var(--warning-soft)] px-4 py-3.5 sm:px-5">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--warning-ink)]">
            Manual review
          </p>
          <h2 className="mt-1 text-base font-semibold leading-snug text-ink">
            {chosen ? chosen.title : "Below the recommendation floor"}
          </h2>
          {chosen ? (
            <p className="mt-0.5 font-mono text-xs tabular-nums text-[var(--warning-ink)]">
              {chosen.anzscoCode}
            </p>
          ) : null}
        </div>
        <div className="shrink-0 text-right">
          <p className="font-mono text-2xl font-semibold tabular-nums leading-none text-[var(--warning-ink)]">
            {score}%
          </p>
          <p className="mt-1 text-[11px] tabular-nums text-ink-muted">Floor {floor}%</p>
        </div>
      </div>
      <div className="space-y-2 px-4 py-3.5 text-sm leading-snug text-ink sm:px-5">
        <p>
          {score}% is below the {floor}% floor.
          {unclassifiedCount > 0
            ? ` ${unclassifiedCount} transcript subjects are not on this occupation's list, so they stay unclassified and do not raise the score.`
            : " Subject coverage is too thin to recommend this occupation automatically."}
        </p>
        {extraFactors.length ? (
          <p className="text-xs text-ink-muted">{extraFactors.join(" · ")}</p>
        ) : null}
        {others.length ? (
          <ul className="space-y-0.5 text-xs text-ink-muted">
            {others.map((s) => (
              <li key={s.anzscoCode} className="font-mono tabular-nums">
                {s.title} · {s.anzscoCode} · {s.confidenceScore}%
              </li>
            ))}
          </ul>
        ) : null}
        <p className="text-ink-muted">
          {routing.allowRisk
            ? "This choice stays flagged for manual review. Risk can still run."
            : canContinue
              ? "Continue with the occupation below to open Risk. The case remains in manual review."
              : "Risk stays blocked for this occupation."}
        </p>
      </div>
    </section>
  );
}

function variantsEmptyMessage(catalog: RubricSubjectCatalogEntry | undefined): string {
  if (!catalog) return "Variant list not available for this subject.";
  if (!catalog.variants.length) return "No naming variants listed for this subject.";
  return "All listed variants appear covered.";
}

export function Step3Assessment({
  assessment,
  loading,
  error,
  onBack,
  onRetry,
  onConfirmOccupation,
  onRunManualOccupation,
  onCheckOccupation,
  onEngineeringManager,
  onContinueOccupation,
}: {
  assessment: AssessmentResult | null;
  loading: boolean;
  error: string | null;
  onBack: () => void;
  /** Re-score the saved subjects (no transcript re-read). */
  onRetry: () => void;
  onConfirmOccupation?: (candidate: AnzscoCandidate) => void;
  /** Gate 1 manual review: score the assessor-selected occupation. */
  onRunManualOccupation?: (occupationId: string) => void;
  /** Assessor check of any ANZSCO on the saved subjects (read-only). */
  onCheckOccupation?: (occupationId: string) => Promise<OccupationCheck>;
  /** Engineering Manager check in the Check an ANZSCO popup (answers saved on the case). */
  onEngineeringManager?: (answers?: EmAnswers) => Promise<EngineeringManagerResult>;
  /** After a check: lock this ANZSCO (User-selected) and re-score. */
  onContinueOccupation?: (occupation: string) => void;
}) {
  const candidates = useMemo(
    () => (assessment ? candidatesFromAssessment(assessment) : []),
    [assessment],
  );

  // Family rules (API) supply adjusted %; Issue 6 orders cards by displayed score.
  const family = assessment?.familyAdjustment ?? null;
  const rankCtx = useMemo(() => {
    const usedQual = (assessment?.gate1?.qualifications ?? []).find((q) => q.used);
    return {
      degreeTitle:
        usedQual?.title ??
        assessment?.gate1?.qualificationUsed ??
        assessment?.degreeField?.sourceTitle ??
        null,
      fieldOfStudy: assessment?.degreeField?.label ?? null,
      // Same priority numbers Gate1Box shows — per track, not array index.
      trackPriorities: trackPrioritiesFromGate1(assessment?.gate1?.tracks),
    };
  }, [assessment]);
  const orderedCards = useMemo(() => {
    if (!candidates.length && !family?.maybeSuitable) return [] as RankableOccupationCard[];
    return orderOccupationCards(buildOccupationCards(candidates, family), rankCtx);
  }, [candidates, family, rankCtx]);
  /** Score leader after Gate 1 track priority (PE = 1 before ET = 2 on a score tie). */
  const featuredCard = orderedCards[0] ?? null;
  const secondaryCards = orderedCards.slice(1);
  const secondaryCount = secondaryCards.length;
  const primaryCandidate = useMemo(() => {
    if (featuredCard?.candidate) return featuredCard.candidate;
    if (featuredCard?.kind === "et" && featuredCard.candidate) return featuredCard.candidate;
    return (
      (family ? candidates.find((c) => c.anzscoCode === family.primaryCode) : null) ??
      candidates[0] ??
      null
    );
  }, [featuredCard, family, candidates]);
  const [viewingCode, setViewingCode] = useState<string | null>(null);
  const [priorOpen, setPriorOpen] = useState(false);
  const showPriorStudy = () => {
    setPriorOpen(true);
    requestAnimationFrame(() =>
      document
        .getElementById(PRIOR_STUDY_SECTION_ID)
        ?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  };
  const [confirmedCode, setConfirmedCode] = useState<string | null>(null);
  const [detailSubject, setDetailSubject] = useState<{
    name: string;
    tier: "tier1" | "tier2";
  } | null>(null);

  const assessorSelectedCode = assessment?.assessorSelected?.anzscoCode ?? null;

  useEffect(() => {
    if (!candidates.length) {
      setViewingCode(null);
      setConfirmedCode(null);
      setDetailSubject(null);
      return;
    }
    setViewingCode((prev) =>
      preferredAssessmentViewingCode(
        candidates.map((c) => c.anzscoCode),
        {
          prev,
          assessorSelectedCode,
          featuredCode: featuredCard?.anzscoCode ?? primaryCandidate?.anzscoCode,
        },
      ),
    );
    setConfirmedCode((prev) => {
      if (
        assessorSelectedCode &&
        candidates.some((c) => c.anzscoCode === assessorSelectedCode)
      ) {
        return assessorSelectedCode;
      }
      return prev && candidates.some((c) => c.anzscoCode === prev) ? prev : null;
    });
    setDetailSubject(null);
  }, [candidates, primaryCandidate, featuredCard?.anzscoCode, assessorSelectedCode]);

  const gateBlocked = isGateBlocked(assessment);
  const noSubjects = (assessment?.extractedSubjects ?? []).length === 0;
  const businessDegree = assessment?.gate1?.businessDegree ?? null;
  const durationUnknown = assessment?.gate1?.durationUnknown ?? null;
  const fieldNotListed = assessment?.gate1?.fieldNotListed ?? null;
  const hideAnzsco =
    assessment?.gate1?.advancedDiplomaCredit ||
    hideAnzscoForBusinessDegree(assessment) ||
    hideAnzscoForDurationUnknown(assessment) ||
    hideAnzscoForFieldNotListed(assessment);
  const notUsedQualifications = businessDegree || durationUnknown || fieldNotListed
    ? []
    : (assessment?.gate1?.qualifications ?? []).filter((q) => q.notUsedForAssessment);
  const notUsedLevels = new Set<string>(
    notUsedQualifications.map((q) => q.level).filter((level) => level !== "unknown"),
  );
  const extractedSubjects = assessment?.extractedSubjects ?? [];
  const usedSubjects = notUsedLevels.size
    ? extractedSubjects.filter((s) => !notUsedLevels.has(s.qualification))
    : extractedSubjects;
  const unusedSubjects = notUsedLevels.size
    ? extractedSubjects.filter((s) => notUsedLevels.has(s.qualification))
    : [];
  // "Check an ANZSCO" button + popup: sits on the Top matches header (or alone at the top when that is hidden).
  // Never for a business degree: no ANZSCO (including ET) may be suggested or locked.
  const anzscoCheck =
    assessment &&
    onCheckOccupation &&
    !noSubjects &&
    !hideAnzsco &&
    !(assessment.gate1?.result === "manual_review" && onRunManualOccupation) ? (
      <AnzscoCheck
        onCheck={onCheckOccupation}
        cards={orderedCards}
        onEngineeringManager={onEngineeringManager}
        onContinue={onContinueOccupation}
        continueBusy={loading}
        onShowPriorStudy={
          assessment.lateralEntry?.priorSubjects?.length ? showPriorStudy : undefined
        }
      />
    ) : null;
  const selected =
    candidates.find((c) => c.anzscoCode === viewingCode) ??
    primaryCandidate ??
    candidates[0] ??
    null;

  const matchedTier1 = useMemo(
    () => groupMatchedByRubric(selected?.matches ?? [], "tier1"),
    [selected],
  );
  const matchedTier2 = useMemo(
    () => groupMatchedByRubric(selected?.matches ?? [], "tier2"),
    [selected],
  );

  const missingTier1 = selected?.missingSubjects.tier1 ?? [];
  const missingTier2 = selected?.missingSubjects.tier2 ?? [];
  const unclassified = selected?.unmatched ?? [];
  const catalog = selected?.subjectCatalog ?? [];
  const routing = assessment?.workflowRouting;
  const selectedTrackOpen =
    selected != null &&
    (!selected.track ||
      (assessment?.gate1?.tracks ?? []).some((t) => t.open && t.track === selected.track));
  // Under the confidence floor an open-track occupation can still be chosen.
  // A closed track or a specialisation hold stays blocked.
  const belowFloorManual =
    routing?.code === "below_min_confidence" &&
    routing.allowRisk === false &&
    selectedTrackOpen;
  const riskBlocked = routing?.allowRisk === false && !belowFloorManual;
  const continueDisabled = noSubjects || riskBlocked || !selected;
  const continueLabel = noSubjects
    ? "Select & continue to risk"
    : riskBlocked
      ? "Risk blocked — needs intervention"
      : belowFloorManual
        ? "Continue to risk — manual review"
        : routing?.code === "below_min_confidence" && routing.allowRisk
          ? "Continue to risk →"
          : confirmedCode === selected?.anzscoCode
            ? "Continue to risk →"
            : "Select & continue to risk";

  const catalogByName = useMemo(() => {
    const map = new Map<string, RubricSubjectCatalogEntry>();
    for (const s of catalog) map.set(s.name, s);
    return map;
  }, [catalog]);

  const tier1Coverage = selected
    ? coverageLabel(
        selected.foundationalMatched,
        selected.foundationalExpected,
        selected.foundationalPct,
      )
    : "";
  const tier2Coverage = selected
    ? coverageLabel(
        selected.coreMatched,
        selected.coreExpected,
        selected.corePct,
      )
    : "";

  const selectedScoreRaw = selected
    ? resolveConfidenceScore(selected)
    : typeof assessment?.confidenceScore === "number"
      ? assessment.confidenceScore
      : null;
  // ET final card score is written onto candidate.confidenceScore / maybeSuitable.adjustedConfidence.
  const etCardScore =
    family?.maybeSuitable &&
    selected &&
    String(family.maybeSuitable.anzscoCode).replace(/\s+/g, "") ===
      String(selected.anzscoCode).replace(/\s+/g, "")
      ? family.maybeSuitable.adjustedConfidence
      : null;
  const selectedScore =
    typeof etCardScore === "number" && Number.isFinite(etCardScore)
      ? etCardScore
      : resolveDisplayOwnMatchPct(selectedScoreRaw, {
          candidateConfidence: selected?.confidenceScore,
          riskOverallPct: null,
        });
  // Labels from FINAL displayed score — never fall back to another occupation's band.
  const selectedConfidence = confidenceBadgeFromScore(selectedScore);
  const selectedDetermination = determinationLabelFromScore(selectedScore);
  const selectedDeterminationNote = determinationDowngradeNote(selected);
  const etCandidateForNote =
    family?.maybeSuitable != null
      ? candidates.find((c) => c.anzscoCode === family.maybeSuitable!.anzscoCode)
      : null;
  const etNote = etDualScoreNote(
    family?.maybeSuitable,
    familyPrimaryTitle(family, candidates) ?? primaryCandidate?.title,
    {
      forAnzscoCode: selected?.anzscoCode,
      candidateConfidence: etCandidateForNote?.confidenceScore ?? selected?.confidenceScore,
    },
  );

  const selectedWorkAnalysis = selected?.workExperienceAnalysis ?? null;
  const selectedWorkRelated = Boolean(
    selectedWorkAnalysis?.related ??
      selected?.workExperienceBoost ??
      assessment?.workExperienceBoost,
  );
  const workConfidenceBefore =
    typeof selectedWorkAnalysis?.confidenceScoreBefore === "number"
      ? selectedWorkAnalysis.confidenceScoreBefore
      : selectedWorkRelated && typeof selectedScore === "number"
        ? Math.max(0, selectedScore - 4)
        : typeof selectedScore === "number"
          ? selectedScore
          : null;
  const workConfidenceAfter =
    typeof selectedWorkAnalysis?.confidenceScoreAfter === "number"
      ? selectedWorkAnalysis.confidenceScoreAfter
      : typeof selectedScore === "number"
        ? selectedScore
        : null;
  const workConfidenceDelta =
    workConfidenceBefore != null && workConfidenceAfter != null
      ? workConfidenceAfter - workConfidenceBefore
      : null;
  const matchedWorkJobs =
    selectedWorkAnalysis?.matchedJobs?.filter((j) => j.title) ?? [];

  const detailCatalog = detailSubject
    ? catalogByName.get(detailSubject.name)
    : undefined;
  const detailHits = detailSubject
    ? (selected?.matches ?? []).filter(
        (m) =>
          isScoringMatch(m) &&
          m.rubricSubject === detailSubject.name &&
          m.tier === detailSubject.tier,
      )
    : [];

  return (
    <div>
      <header className="mb-7">
        <h1 className="text-[1.75rem] font-semibold tracking-tight text-ink">
          ANZSCO matching
        </h1>
      </header>

      {loading ? (
        <div className="rounded-2xl border border-line bg-card p-8 text-center">
          <p className="text-sm font-medium text-ink">
            Matching subjects against ANZSCO rubrics
          </p>
          <p className="mt-2 text-xs text-ink-muted">
            Uses the subjects saved in Transcript data. This may take a moment.
          </p>
        </div>
      ) : null}

      {error && !loading ? (
        <div className="mb-5 rounded-2xl border border-line bg-surface-tint p-5">
          <p className="text-sm font-medium text-ink">{error}</p>
          <button
            type="button"
            onClick={onRetry}
            className="mt-3 rounded-full bg-brand px-4 py-2 text-sm font-medium text-white hover:bg-brand-dark"
          >
            Retry
          </button>
        </div>
      ) : null}

      {assessment && !loading ? (
        <div className="space-y-4">
          {businessDegree ? <BusinessDegreeBanner flag={businessDegree} /> : null}
          {durationUnknown ? <DurationUnknownBanner flag={durationUnknown} /> : null}
          {fieldNotListed ? <FieldNotListedBanner flag={fieldNotListed} /> : null}
          {notUsedQualifications.map((q) => (
            <NotUsedForAssessmentNote
              key={`${q.level}-${q.title ?? ""}`}
              title={q.title || "This qualification"}
              reason={
                q.businessDegree
                  ? `Non-engineering degree (${q.businessDegree.reasonCategory ?? nonEngineeringCategory(q.businessDegree.keyword) ?? "Business"}, matched "${q.businessDegree.keyword}"); the engineering qualification is assessed and only its subjects are matched.`
                  : "Not an engineering qualification; the engineering qualification is assessed and only its subjects are matched."
              }
            />
          ))}
          {assessment.workflowRouting?.code === "below_min_confidence" ? (
            <BelowFloorReview
              routing={assessment.workflowRouting}
              unclassifiedCount={selected?.unmatched.length ?? 0}
              canContinue={belowFloorManual}
            />
          ) : assessment.workflowRouting && assessment.workflowRouting.kind !== "ok" ? (
            <div
              role="status"
              className={`rounded-2xl px-4 py-3 text-sm leading-snug ${
                assessment.workflowRouting.kind === "manual_intervention"
                  ? "border border-line bg-[var(--warning-soft)] text-[var(--warning-ink)]"
                  : "border border-line bg-surface-tint text-ink"
              }`}
            >
              <p className="font-medium">
                {assessment.workflowRouting.kind === "manual_intervention"
                  ? "Manual intervention"
                  : "Manual review"}
              </p>
              <p className="mt-1">{assessment.workflowRouting.message}</p>
              {assessment.workflowRouting.topScores?.length ? (
                <ul className="mt-2 space-y-0.5">
                  {assessment.workflowRouting.topScores.map((s) => (
                    <li key={s.anzscoCode} className="font-mono text-xs tabular-nums">
                      {s.title} · {s.anzscoCode} · {s.confidenceScore}%
                    </li>
                  ))}
                </ul>
              ) : null}
              {assessment.workflowRouting.factors?.length ? (
                <p className="mt-2 text-xs">Factors: {assessment.workflowRouting.factors.join(", ")}</p>
              ) : null}
              {assessment.workflowRouting.code === "specialisation_masters" ? (
                <p className="mt-2 text-xs">
                  {assessment.workflowRouting.masters?.length
                    ? assessment.workflowRouting.masters
                        .map((m) =>
                          [m.title, m.field, m.institution].filter(Boolean).join(", ") || "Master's on file",
                        )
                        .join("; ")
                    : "No Master's was found."}
                </p>
              ) : null}
              {assessment.workflowRouting.closedTrack ? (
                <p className="mt-2 text-xs">
                  {assessment.workflowRouting.closedTrack.anzscoCode}
                  {assessment.workflowRouting.closedTrack.trackLabel
                    ? ` · ${assessment.workflowRouting.closedTrack.trackLabel}`
                    : ""}
                </p>
              ) : null}
            </div>
          ) : null}
          {assessment.occupationSelectionHistory?.length ? (
            <section
              aria-label="Earlier ANZSCO choices"
              className="rounded-2xl border border-line bg-card px-4 py-3 text-sm text-ink"
            >
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                Earlier ANZSCO choices
              </p>
              <ul className="mt-2 space-y-1">
                {assessment.occupationSelectionHistory.map((h) => (
                  <li key={`${h.occupationId}-${h.replacedAt}`} className="text-xs leading-snug text-ink-muted">
                    <span className="font-medium text-ink">{h.title}</span>
                    <span className="font-mono"> · {h.anzscoCode}</span>
                    {h.cleared ? " — Cleared" : h.reason ? ` — ${h.reason}` : ""}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {anzscoCheck && (gateBlocked || !primaryCandidate) ? (
            <div className="flex justify-end">{anzscoCheck}</div>
          ) : null}

          <section
            aria-label="Extracted subjects"
            className="rounded-2xl border border-line bg-card p-4 sm:p-5"
          >
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                Extracted subjects
              </p>
              <p className="text-xs font-medium tabular-nums text-ink-faint">
                {usedSubjects.length}
                {unusedSubjects.length ? ` used · ${unusedSubjects.length} not used` : " subjects"}
              </p>
            </div>
            {usedSubjects.length ? (
              <ul className="grid max-h-64 gap-1.5 overflow-y-auto overscroll-contain sm:grid-cols-2 [scrollbar-gutter:stable]">
                {usedSubjects.map((s, i) => (
                  <li
                    key={`ex-${s.name}-${i}`}
                    className="rounded-lg bg-surface-subtle px-2.5 py-2 text-xs leading-snug text-ink"
                  >
                    <span className="font-medium">{s.name}</span>
                    {s.qualification && s.qualification !== "unknown" ? (
                      <span className="ml-1.5 text-ink-faint">
                        · {s.qualification}
                      </span>
                    ) : null}
                    {s.code ? (
                      <span className="ml-1.5 text-ink-faint">{s.code}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="rounded-lg bg-surface-tint px-3 py-2.5 text-sm text-ink-muted">
                No subjects extracted from the transcript.
              </p>
            )}
            {unusedSubjects.length ? (
              <div className="mt-4 border-t border-line pt-3">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                  Not used for assessment
                </p>
                <ul className="grid max-h-40 gap-1.5 overflow-y-auto overscroll-contain sm:grid-cols-2 [scrollbar-gutter:stable]">
                  {unusedSubjects.map((s, i) => (
                    <li
                      key={`unused-${s.name}-${i}`}
                      className="rounded-lg bg-surface-tint/60 px-2.5 py-2 text-xs leading-snug text-ink-muted"
                    >
                      <span className="font-medium">{s.name}</span>
                      {s.qualification && s.qualification !== "unknown" ? (
                        <span className="ml-1.5 text-ink-faint">· {s.qualification}</span>
                      ) : null}
                      <span className="ml-1.5 text-[10px] uppercase tracking-wide text-ink-faint">
                        not used
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          {noSubjects ? (
            <section
              aria-label="No subjects found"
              className="rounded-2xl border border-line bg-card p-5"
            >
              <h2 className="text-base font-semibold text-ink">No subjects found</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-muted">
                {assessment.explanation || "No subjects were found in the transcript."}
              </p>
            </section>
          ) : null}

          {assessment.lateralEntry?.priorSubjects?.length ? (
            <PriorStudySubjects
              names={assessment.lateralEntry.priorSubjects}
              source={
                assessment.lateralEntry.priorDocuments
                  .map((d) => d.name)
                  .filter(Boolean)
                  .join(", ") || null
              }
              matches={selected?.matches ?? []}
              open={priorOpen}
              onToggle={() => setPriorOpen((v) => !v)}
            />
          ) : null}

          {assessment.gate1 ? <Gate1Box gate={assessment.gate1} /> : null}

          {!(assessment.qualificationEvidence && !gateBlocked) ? (
            <LateralEntryLine view={assessment.lateralEntry} />
          ) : null}

          {assessment.gate1?.result === "manual_review" &&
          onRunManualOccupation &&
          !noSubjects &&
          !hideAnzsco ? (
            <ManualOccupationPicker
              key={assessment.assessorSelected?.occupationId ?? "none"}
              current={assessment.assessorSelected}
              busy={loading}
              onRun={onRunManualOccupation}
            />
          ) : null}


          {!assessment.gate1 && assessment.routing?.note ? (
            <section
              aria-label="Qualification route"
              className="rounded-xl border border-line bg-card px-4 py-2.5"
            >
              <p className="text-sm leading-snug text-ink">{assessment.routing.note}</p>
              {assessment.routing.notes.length ? (
                <ul className="mt-1 space-y-0.5">
                  {assessment.routing.notes.map((note, i) => (
                    <li key={`route-${i}`} className="text-[12px] leading-snug text-ink-muted">
                      {note}
                    </li>
                  ))}
                </ul>
              ) : null}
            </section>
          ) : null}

          {assessment.qualificationEvidence && !gateBlocked ? (
            <QualificationEvidenceBox
              evidence={assessment.qualificationEvidence}
              lateralEntry={assessment.lateralEntry}
            />
          ) : null}

          {/* 1. Suggested ANZSCOs — ordered by displayed card score (Issue 6) */}
          {!gateBlocked && featuredCard ? (
          <section aria-label="Suggested ANZSCO occupations" className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                Top matches
              </p>
              {anzscoCheck}
            </div>
            <div
              className={`grid w-full gap-3 ${
                secondaryCount >= 1
                  ? "grid-cols-1 md:grid-cols-[minmax(220px,1.4fr)_minmax(220px,1fr)] xl:grid-cols-[minmax(240px,1.4fr)_repeat(2,minmax(220px,1fr))]"
                  : ""
              }`}
            >
            {(() => {
              const card = featuredCard;
              const c = card.candidate;
              const active = selected?.anzscoCode === card.anzscoCode;
              const conf = confidenceBadgeFromScore(card.displayedScore);
              // Issue 6: priority 1 / Recommended = score-ordered top card.
              const recommendedLabel =
                (c && suggestionBadge(c)?.label) ?? "Recommended";
              const recommendedClass =
                (c && suggestionBadge(c)?.className) ??
                "bg-success-soft text-success";
              const etDual =
                card.kind === "et" && card.maybeSuitable
                  ? etDualScoreNote(
                      card.maybeSuitable,
                      familyPrimaryTitle(family, candidates) ??
                        family?.occupations?.find((o) => o.isPrimary)?.title,
                      { candidateConfidence: c?.confidenceScore },
                    )
                  : null;
              const tierLine =
                card.kind === "et" && card.maybeSuitable?.tiers
                  ? etTierLine(card.maybeSuitable.tiers)
                  : null;
              const clickable = Boolean(c);
              const inner = (
                <>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${recommendedClass}`}
                    >
                      {recommendedLabel}
                    </span>
                    {card.kind === "et" && card.maybeSuitable ? (
                      <span className="rounded-full bg-[var(--warning-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--warning-ink)]">
                        {card.maybeSuitable.label}
                      </span>
                    ) : null}
                    {isAssessorSelectedOccupation(
                      assessment.assessorSelected,
                      card.anzscoCode,
                    ) ? (
                      <span className="rounded-full bg-surface-tint px-2 py-0.5 text-[10px] font-medium text-ink-muted">
                        {selectedBadgeLabel(assessment.assessorSelected?.source)}
                      </span>
                    ) : null}
                    {conf ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${conf.className}`}
                      >
                        {conf.label}
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-2 flex items-start justify-between gap-3">
                    <p className="font-mono text-[10px] tabular-nums text-ink-muted">
                      {card.anzscoCode}
                    </p>
                    <p className="shrink-0 font-mono text-2xl font-semibold tabular-nums text-brand-deeper">
                      {formatAdjustedPct(card.displayedScore)}
                    </p>
                  </div>
                  <p className="mt-1 text-base font-semibold leading-snug text-ink [overflow-wrap:normal] [word-break:normal]">
                    {card.title}
                  </p>
                  {c ? fieldMismatchLine(c) : null}
                  {card.track ? (
                    <p className="mt-0.5 text-[11px] text-ink-faint">
                      {TRACK_SHORT[card.track]}
                    </p>
                  ) : null}
                  {etDual ? <EtDualScoreLine note={etDual} /> : null}
                  {tierLine ? (
                    <p
                      className="mt-1.5 text-xs tabular-nums text-ink-muted"
                      title={tierLine.detail}
                    >
                      {tierLine.summary}
                    </p>
                  ) : null}
                  {c ? (
                    <CandidateMetrics
                      c={c}
                      className={`mt-3 grid gap-x-5 gap-y-1 text-xs text-ink-muted ${
                        secondaryCount >= 1 ? "sm:grid-cols-2 xl:grid-cols-1" : "sm:grid-cols-2"
                      }`}
                    />
                  ) : null}
                </>
              );
                  const featuredCls = `w-full min-w-[220px] rounded-2xl border p-4 text-left transition ${
                secondaryCount >= 1 ? "md:col-span-2 xl:col-span-1 xl:row-span-2" : ""
              } ${
                active
                  ? "border-brand bg-surface shadow-[0_0_0_1px_var(--brand)]"
                  : "border-line bg-card hover:border-line-strong"
              }`;
              return clickable ? (
                <button
                  type="button"
                  onClick={() => setViewingCode(card.anzscoCode)}
                  className={featuredCls}
                >
                  {inner}
                </button>
              ) : (
                <div className={featuredCls}>{inner}</div>
              );
            })()}

            {secondaryCards.map((card, cardIndex) => {
              const c = card.candidate;
              const tieNote = occupationCardTieNote(orderedCards, cardIndex + 1, rankCtx);
              const active = selected?.anzscoCode === card.anzscoCode;
              const adj = c ? familyRowFor(family?.occupations, c.anzscoCode, c.title) : undefined;
              const etDual =
                card.kind === "et" && card.maybeSuitable
                  ? etDualScoreNote(
                      card.maybeSuitable,
                      familyPrimaryTitle(family, candidates) ??
                        family?.occupations?.find((o) => o.isPrimary)?.title,
                      { candidateConfidence: c?.confidenceScore },
                    )
                  : null;
              const tierLine =
                card.kind === "et" && card.maybeSuitable?.tiers
                  ? etTierLine(card.maybeSuitable.tiers)
                  : null;
              const clickable = Boolean(c);
              const body = (
                <>
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-mono text-[10px] tabular-nums text-ink-muted">
                      {card.anzscoCode}
                    </p>
                    <p className="shrink-0 font-mono text-[13px] font-semibold tabular-nums text-ink">
                      {formatAdjustedPct(card.displayedScore)}
                    </p>
                  </div>
                  <p className="mt-0.5 text-[13px] font-medium leading-snug text-ink [overflow-wrap:normal] [word-break:normal]">
                    {card.title}
                  </p>
                  {c ? fieldMismatchLine(c) : null}
                  {tieNote ? (
                    <p className="mt-1 text-[10px] leading-snug text-ink-muted">
                      {tieNote}
                    </p>
                  ) : null}
                  <div className="mt-1 flex flex-wrap gap-1">
                    {card.kind === "et" && card.maybeSuitable ? (
                      <span className="inline-block rounded-full bg-[var(--warning-soft)] px-2 py-0.5 text-[10px] font-medium text-[var(--warning-ink)]">
                        {card.maybeSuitable.label}
                      </span>
                    ) : null}
                    {c && suggestionBadge(c) ? (
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-medium ${suggestionBadge(c)!.className}`}
                      >
                        {suggestionBadge(c)!.label}
                      </span>
                    ) : null}
                    {isAssessorSelectedOccupation(
                      assessment.assessorSelected,
                      card.anzscoCode,
                    ) ? (
                      <span className="inline-block rounded-full bg-surface-tint px-2 py-0.5 text-[10px] font-medium text-ink-muted">
                        {selectedBadgeLabel(assessment.assessorSelected?.source)}
                      </span>
                    ) : null}
                  </div>
                  {etDual ? <EtDualScoreLine note={etDual} /> : null}
                  {adj?.changed ? (
                    <p className="mt-1 text-[10px] leading-snug text-ink-muted">
                      <span className="font-mono tabular-nums">
                        {formatAdjustedPct(adj.originalConfidence)} →{" "}
                        {formatAdjustedPct(adj.adjustedConfidence)}
                      </span>
                      <span className="text-ink-faint"> · {adj.reason}</span>
                    </p>
                  ) : null}
                  {tierLine ? (
                    <p
                      className="mt-1.5 text-xs tabular-nums text-ink-muted"
                      title={tierLine.detail}
                    >
                      {tierLine.summary}
                    </p>
                  ) : null}
                  {c ? (
                    <CandidateMetrics
                      c={c}
                      compact
                      className="mt-1.5 space-y-0.5 text-[10px] text-ink-muted"
                    />
                  ) : null}
                </>
              );
              const cls = `min-w-[220px] self-start rounded-xl border px-3.5 py-3 text-left transition ${
                active
                  ? "border-brand bg-surface shadow-[0_0_0_1px_var(--brand)]"
                  : "border-line bg-card hover:border-line-strong"
              }`;
              return clickable ? (
                <button
                  key={`${card.anzscoCode}:${card.title}`}
                  type="button"
                  onClick={() => setViewingCode(card.anzscoCode)}
                  className={cls}
                >
                  {body}
                </button>
              ) : (
                <div key={`${card.anzscoCode}:${card.title}`} className={cls}>
                  {body}
                </div>
              );
            })}
            </div>

          </section>
          ) : null}

          {assessment.specialisation && !gateBlocked ? (
            <SpecialisationCard result={assessment.specialisation} />
          ) : null}

          {selected && !gateBlocked ? (
            <>
              {/* Meta strip: source + work experience + confidence */}
              <div className="grid gap-3 md:grid-cols-3">
                <section className="rounded-2xl border border-line bg-surface-tint px-4 py-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                    Transcript source
                  </p>
                  <p className="mt-1.5 text-sm leading-snug text-ink">
                    {transcriptSourceLabel(assessment)}
                  </p>
                </section>
                <section className="rounded-2xl border border-line bg-surface-tint px-4 py-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                    Confidence
                  </p>
                  <p className="mt-1.5 text-sm leading-snug text-ink">
                    {selectedScore != null
                      ? `${formatConfidencePct(selectedScore)}${
                          selectedConfidence
                            ? ` · ${selectedConfidence.label}`
                            : selected?.suggestionStatus === "eligible"
                              ? " · Eligible"
                              : selected?.suggestionStatus === "rejected"
                                ? " · Rejected"
                                : selected?.suggestionStatus === "review"
                                  ? " · Review"
                                  : " · Not recommended"
                        }`
                      : selectedConfidence
                        ? selectedConfidence.label
                        : "No confidence score (not recommended)"}
                  </p>
                  {etNote ? <EtDualScoreLine note={etNote} /> : null}
                  {selectedDetermination ? (
                    <p className="mt-1 text-[11px] capitalize text-ink-faint">
                      Determination: {selectedDetermination}
                      {selectedDeterminationNote ? (
                        <span className="mt-0.5 block normal-case text-ink-muted">
                          {selectedDeterminationNote}
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                </section>
                <section className="rounded-2xl border border-dashed border-line-strong bg-surface-tint px-4 py-3.5">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                    Work experience
                  </p>
                  <p className="mt-1.5 text-sm leading-snug text-ink">
                    {selectedWorkRelated
                      ? "Relevant to this occupation"
                      : "Not clearly related"}
                  </p>
                  {workConfidenceBefore != null &&
                  workConfidenceAfter != null ? (
                    <p className="mt-1.5 text-sm font-medium tabular-nums text-ink">
                      {formatConfidencePct(workConfidenceBefore)}
                      <span className="mx-1.5 text-ink-faint">→</span>
                      {formatConfidencePct(workConfidenceAfter)}
                      {workConfidenceDelta != null &&
                      workConfidenceDelta !== 0 ? (
                        <span className="ml-1.5 text-[11px] font-normal text-ink-muted">
                          ({workConfidenceDelta > 0 ? "+" : ""}
                          {formatPts(workConfidenceDelta)} pts)
                        </span>
                      ) : null}
                    </p>
                  ) : null}
                  {matchedWorkJobs.length > 0 ? (
                    <ul className="mt-2 space-y-1">
                      {matchedWorkJobs.map((job, i) => (
                        <li
                          key={`${job.title}-${i}`}
                          className="text-[12px] leading-snug text-ink"
                        >
                          <span className="font-medium">{job.title}</span>
                          {job.employer ? (
                            <span className="text-ink-muted">
                              {" "}
                              @ {job.employer}
                            </span>
                          ) : null}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {selectedWorkAnalysis?.analysis ? (
                    <p className="mt-2 text-[12px] leading-snug text-ink-muted">
                      {selectedWorkAnalysis.analysis}
                    </p>
                  ) : null}
                </section>
              </div>

              {selected.qualificationNotes?.length ? (
                <section
                  aria-label="Qualification check"
                  className="rounded-2xl border border-line bg-[var(--warning-soft)] px-4 py-3.5"
                >
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--warning-ink)]">
                    Qualification check
                    {selected.qualificationCapped
                      ? " · capped at conditional"
                      : ""}
                  </p>
                  <ul className="mt-1.5 space-y-1">
                    {selected.qualificationNotes.map((note, i) => (
                      <li
                        key={`${i}-${note}`}
                        className="text-sm leading-snug text-[var(--warning-ink)]"
                      >
                        {note}
                      </li>
                    ))}
                  </ul>
                </section>
              ) : null}

              {assessment.associateFallback?.suggested && !gateBlocked ? (
                <AssociateFallbackCard fallback={assessment.associateFallback} />
              ) : null}

              {/* 2. Full breakdown — three lists */}
              <section
                aria-label={`Breakdown for ${selected.title}`}
                className="rounded-2xl border border-line bg-card p-4 sm:p-5"
              >
                <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
                      Subject breakdown
                    </p>
                    <h2 className="mt-1 text-base font-semibold text-ink">
                      {selected.anzscoCode} — {selected.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    disabled={continueDisabled}
                    onClick={() => {
                      if (continueDisabled) return;
                      setConfirmedCode(selected.anzscoCode);
                      onConfirmOccupation?.(selected);
                    }}
                    className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                      continueDisabled
                        ? "cursor-not-allowed bg-surface-tint text-ink-muted"
                        : confirmedCode === selected.anzscoCode
                          ? "bg-brand-dark text-white"
                          : "bg-brand text-white shadow-[0_6px_16px_rgba(146,86,169,0.22)] hover:bg-brand-dark"
                    }`}
                  >
                    {continueLabel}
                  </button>
                </div>

                {selected.vocational ? (
                  <VocationalBreakdown detail={selected.vocational} />
                ) : (
                <div className="grid gap-4 lg:grid-cols-3 lg:items-stretch">
                  {/* Matched */}
                  <div className="flex h-[26rem] flex-col rounded-xl border border-line bg-surface-subtle p-3.5">
                    <div className="mb-3 shrink-0">
                      <h3 className="text-sm font-semibold text-ink">
                        Matched subjects
                      </h3>
                    </div>

                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1 [scrollbar-gutter:stable]">
                      <div>
                        <TierGroupHeader
                          title="Tier 1 · Foundational"
                          coverage={tier1Coverage}
                        />
                        {matchedTier1.length ? (
                          <ul className="space-y-2">
                            {matchedTier1.map((g) => {
                              const badge = methodBadge(g.bestMethod);
                              return (
                                <li key={`m1-${g.rubricSubject}`}>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDetailSubject({
                                        name: g.rubricSubject,
                                        tier: "tier1",
                                      })
                                    }
                                    className="w-full rounded-lg bg-surface px-2.5 py-2 text-left transition hover:ring-1 hover:ring-brand-ring"
                                  >
                                    <p className="text-xs font-medium text-ink">
                                      {g.rubricSubject}
                                    </p>
                                    {g.hits.every((h) => h.priorStudy) ? null : (
                                      <p className="mt-0.5 text-[11px] text-ink-muted">
                                        {g.hits.length === 1
                                          ? `from ${g.hits[0].transcriptName}`
                                          : `${g.hits.length} transcript subjects`}
                                      </p>
                                    )}
                                    <span className="mt-1.5 flex flex-wrap items-center gap-1">
                                      <span
                                        className={`inline-block rounded-md px-1.5 py-0.5 text-[10px] font-medium ${badge.className}`}
                                      >
                                        {badge.label}
                                      </span>
                                    </span>
                                    {g.hits.some((h) => h.priorStudy) ? (
                                      <span
                                        role="button"
                                        tabIndex={0}
                                        title="Show prior study subjects"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          showPriorStudy();
                                        }}
                                        onKeyDown={(e) => {
                                          if (e.key === "Enter" || e.key === " ") {
                                            e.preventDefault();
                                            e.stopPropagation();
                                            showPriorStudy();
                                          }
                                        }}
                                        className={`mt-2 flex w-full items-center gap-2 rounded-lg border-l-[3px] border-brand bg-brand/10 px-2 py-1.5 text-xs text-ink transition hover:bg-brand/20 ${FOCUS_RING}`}
                                      >
                                        <span className="shrink-0 rounded-full bg-brand/20 px-2 py-0.5 font-semibold text-[#8a4f12]">
                                          Prior study
                                        </span>
                                        <span className="min-w-0 truncate font-medium">
                                          {g.hits
                                            .filter((h) => h.priorStudy)
                                            .map((h) => h.transcriptName)
                                            .join(", ")}
                                        </span>
                                      </span>
                                    ) : null}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <EmptyListNote text="No Tier 1 matches" />
                        )}
                      </div>

                      <div>
                        <TierGroupHeader
                          title="Tier 2 · Core"
                          coverage={tier2Coverage}
                        />
                        {matchedTier2.length ? (
                          <ul className="space-y-2">
                            {matchedTier2.map((g) => {
                              const badge = methodBadge(g.bestMethod);
                              return (
                                <li key={`m2-${g.rubricSubject}`}>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDetailSubject({
                                        name: g.rubricSubject,
                                        tier: "tier2",
                                      })
                                    }
                                    className="w-full rounded-lg bg-surface px-2.5 py-2 text-left transition hover:ring-1 hover:ring-brand-ring"
                                  >
                                    <p className="text-xs font-medium text-ink">
                                      {g.rubricSubject}
                                    </p>
                                    <p className="mt-0.5 text-[11px] text-ink-muted">
                                      {g.hits.length === 1
                                        ? `from ${g.hits[0]!.transcriptName}`
                                        : `${g.hits.length} transcript subjects`}
                                    </p>
                                    <span
                                      className={`mt-1.5 inline-block rounded-md px-1.5 py-0.5 text-[10px] font-medium ${badge.className}`}
                                    >
                                      {badge.label}
                                    </span>
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        ) : (
                          <EmptyListNote text="No Tier 2 matches" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Missing */}
                  <div className="flex h-[26rem] flex-col rounded-xl border border-line bg-surface-subtle p-3.5">
                    <div className="mb-3 shrink-0">
                      <h3 className="text-sm font-semibold text-ink">
                        Missing subjects
                      </h3>
                    </div>

                    <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain pr-1 [scrollbar-gutter:stable]">
                      <div>
                        <TierGroupHeader
                          title="Tier 1 · Foundational"
                          coverage={tier1Coverage}
                        />
                        {missingTier1.length ? (
                          <ul className="space-y-1.5">
                            {missingTier1.map((name) => (
                              <li key={`miss1-${name}`}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDetailSubject({ name, tier: "tier1" })
                                  }
                                  className="w-full rounded-lg bg-surface px-2.5 py-2 text-left text-xs text-ink-muted transition hover:ring-1 hover:ring-brand-ring"
                                >
                                  {name}
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <EmptyListNote text="All Tier 1 expected subjects covered" />
                        )}
                      </div>

                      <div>
                        <TierGroupHeader
                          title="Tier 2 · Core"
                          coverage={tier2Coverage}
                        />
                        {missingTier2.length ? (
                          <ul className="space-y-1.5">
                            {missingTier2.map((name) => (
                              <li key={`miss2-${name}`}>
                                <button
                                  type="button"
                                  onClick={() =>
                                    setDetailSubject({ name, tier: "tier2" })
                                  }
                                  className="w-full rounded-lg bg-surface px-2.5 py-2 text-left text-xs text-ink-muted transition hover:ring-1 hover:ring-brand-ring"
                                >
                                  {name}
                                </button>
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <EmptyListNote text="All Tier 2 core subjects covered" />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Unclassified */}
                  <div className="flex h-[26rem] flex-col rounded-xl border border-line bg-surface-subtle p-3.5">
                    <div className="mb-3 shrink-0">
                      <h3 className="text-sm font-semibold text-ink">
                        Unclassified subjects
                      </h3>
                    </div>
                    <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-1 [scrollbar-gutter:stable]">
                      {unclassified.length ? (
                        <ul className="space-y-1.5">
                          {unclassified.map((u, i) => (
                            <li
                              key={`u-${u.name}-${i}`}
                              className="rounded-lg bg-surface px-2.5 py-2 text-xs text-ink-muted"
                            >
                              {u.name}
                            </li>
                          ))}
                        </ul>
                      ) : (
                        <EmptyListNote text="No unclassified transcript subjects" />
                      )}
                    </div>
                  </div>
                </div>
                )}
              </section>

              {confirmedCode ? (
                <p className="text-center text-xs text-ink-muted">
                  Opening risk analysis for{" "}
                  <span className="font-medium text-ink">
                    {
                      candidates.find((c) => c.anzscoCode === confirmedCode)
                        ?.title
                    }{" "}
                    ({confirmedCode})
                  </span>
                </p>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}

      {detailSubject && selected ? (
        <SubjectVariantsModal
          subjectName={detailSubject.name}
          tierLabel={
            detailSubject.tier === "tier1"
              ? "Tier 1 · Foundational"
              : "Tier 2 · Core"
          }
          catalog={detailCatalog}
          hits={detailHits}
          onClose={() => setDetailSubject(null)}
        />
      ) : null}

      <div className="mt-8 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="rounded-full border border-line bg-surface px-5 py-2.5 text-sm font-medium text-ink"
        >
          Back
        </button>
        {assessment && !loading ? (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-full border border-line bg-surface px-5 py-2.5 text-sm font-medium text-ink"
          >
            Re-run matching
          </button>
        ) : null}
      </div>
    </div>
  );
}

/** One-line Tier 1 / Tier 2 / project summary for the ET (Maybe Suitable) card. */
function etTierLine(d: EtTierDetail): { summary: string; detail: string } {
  const parts: string[] = [];
  const detail: string[] = [];
  for (const t of d.tiers) {
    const name = t.tier === "tier1" ? "Tier 1" : t.tier === "tier2" ? "Tier 2" : "Project";
    if (t.tier === "tier3") parts.push(`${name} ${d.gateMet ? "found" : "missing"}`);
    else parts.push(`${name} ${t.matched}/${t.expected ?? t.rows.length}`);
    const hit = t.rows.filter((r) => r.matched).map((r) => r.name);
    detail.push(`${name} – ${t.label}: ${hit.length ? hit.join(", ") : "none matched"}`);
  }
  return { summary: parts.join(" · "), detail: detail.join("\n") };
}
