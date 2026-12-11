import type { FamilyAdjustment, MaybeSuitableEntry } from "./types";
import { asPercentPoints, formatScorePct, round1 } from "./occupationCardRank";

function normCode(code: string | null | undefined): string {
  return String(code ?? "").replace(/\s+/g, "");
}

/** API often stores Math.round(pct); treat near-integers as integer-rounded. */
function looksIntegerRounded(n: number): boolean {
  return Math.abs(n - Math.round(n)) < 0.05;
}

/**
 * Own-subject-match / Confidence display value (percent points).
 * Prefer Risk overall alignment when the stored confidence is integer-only.
 */
export function resolveDisplayOwnMatchPct(
  stored: number | null | undefined,
  opts?: {
    candidateConfidence?: number | null;
    /** Risk overallPct — same unrounded alignment the Risk formula shows. */
    riskOverallPct?: number | null;
  },
): number | null {
  const own =
    typeof stored === "number" && Number.isFinite(stored)
      ? asPercentPoints(stored)
      : null;
  const cand =
    typeof opts?.candidateConfidence === "number" &&
    Number.isFinite(opts.candidateConfidence)
      ? asPercentPoints(opts.candidateConfidence)
      : null;
  const risk =
    typeof opts?.riskOverallPct === "number" && Number.isFinite(opts.riskOverallPct)
      ? asPercentPoints(opts.riskOverallPct)
      : null;

  const base = own ?? cand;
  if (
    risk != null &&
    (base == null || looksIntegerRounded(base)) &&
    (base == null || Math.abs(risk - base) < 1.5)
  ) {
    return risk;
  }
  if (
    cand != null &&
    own != null &&
    looksIntegerRounded(own) &&
    !looksIntegerRounded(cand)
  ) {
    return cand;
  }
  return own ?? cand ?? risk;
}

/**
 * True when this occupation card is the locked Continue / assessor pick.
 * Badge must follow assessorSelected — never the family primary alone.
 */
export function isAssessorSelectedOccupation(
  assessorSelected: { anzscoCode: string } | null | undefined,
  cardAnzscoCode: string | null | undefined,
): boolean {
  const selected = normCode(assessorSelected?.anzscoCode);
  const card = normCode(cardAnzscoCode);
  return Boolean(selected && card && selected === card);
}

export type EtDualScoreNote = {
  cardScore: number;
  ownScore: number;
  primaryTitle: string;
  /** Single line for cards / Confidence / Risk. */
  line: string;
  /** Tooltip for the “based on … result” clause. */
  basedOnHint: string;
};

/** Readable dual-score line classes (Issue 5 polish). */
export const ET_DUAL_SCORE_LINE_CLASS =
  "mt-1.5 flex items-start gap-1.5 text-xs leading-snug text-ink-muted";

/**
 * When ET's Maybe Suitable card % (family formula / max) differs from its own
 * subject-match %, explain both. Risk and Confidence keep the raw own score;
 * the card keeps the adjusted figure — formulas unchanged.
 */
export function etDualScoreNote(
  maybeSuitable: MaybeSuitableEntry | null | undefined,
  primaryTitle: string | null | undefined,
  opts?: {
    forAnzscoCode?: string | null;
    candidateConfidence?: number | null;
    riskOverallPct?: number | null;
  },
): EtDualScoreNote | null {
  if (!maybeSuitable) return null;
  if (opts?.forAnzscoCode && normCode(opts.forAnzscoCode) !== normCode(maybeSuitable.anzscoCode)) {
    return null;
  }
  // Prefer API Risk-formula precise field; fall back for older saved results.
  const own =
    typeof maybeSuitable.ownSubjectMatchPct === "number" &&
    Number.isFinite(maybeSuitable.ownSubjectMatchPct)
      ? asPercentPoints(maybeSuitable.ownSubjectMatchPct)
      : resolveDisplayOwnMatchPct(maybeSuitable.originalConfidence, {
          candidateConfidence: opts?.candidateConfidence,
          riskOverallPct: opts?.riskOverallPct,
        });
  const card = maybeSuitable.adjustedConfidence;
  if (own == null || !Number.isFinite(own) || !Number.isFinite(card)) return null;
  if (Math.abs(round1(card) - round1(own)) < 0.05) return null;
  const title = (primaryTitle ?? "the primary occupation").trim() || "the primary occupation";
  const formula = maybeSuitable.formulaConfidence;
  const basedOnOwn =
    maybeSuitable.source === "own_score" ||
    (Number.isFinite(formula) && round1(own) >= round1(formula));
  const basedOnClause = basedOnOwn
    ? "based on its own subject match"
    : `based on ${title} result`;
  const basedOnHint = basedOnOwn
    ? "This card's score is based on its own subject match. Own subject match is how well the subjects fit this occupation on its own; Risk and Confidence use that number."
    : `This card's score is based on the ${title} result. Own subject match is how well the subjects fit this occupation on its own; Risk and Confidence use that number.`;
  return {
    cardScore: card,
    ownScore: own,
    primaryTitle: title,
    line: `Card score ${formatScorePct(card)} (${basedOnClause}) · Own subject match ${formatScorePct(own)}`,
    basedOnHint,
  };
}

/** Primary occupation title from family adjustment + candidate list. */
export function familyPrimaryTitle(
  family: FamilyAdjustment | null | undefined,
  candidates: Array<{ anzscoCode: string; title: string }> | null | undefined,
): string | null {
  const code = family?.primaryCode;
  if (!code) return null;
  const hit = (candidates ?? []).find((c) => normCode(c.anzscoCode) === normCode(code));
  return hit?.title ?? null;
}
