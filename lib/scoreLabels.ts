/**
 * Mirror of Verification-backend/src/assess/scoreLabels.ts — Confidence band
 * and Determination from the FINAL displayed score (after penalties).
 */

export const SCORE_LABEL_THRESHOLDS = {
  high: 78,
  medium: 52,
  low: 35,
} as const;

export type ConfidenceBand = "high" | "medium" | "low";

export type DeterminationLabel =
  | "verified_no_risk"
  | "conditional"
  | "not_verified"
  | "no_match";

export function confidenceBandRank(band: ConfidenceBand | null | undefined): number {
  if (band === "high") return 3;
  if (band === "medium") return 2;
  if (band === "low") return 1;
  return 0;
}

export function determinationRank(
  determination: DeterminationLabel | null | undefined,
): number {
  switch (determination) {
    case "verified_no_risk":
      return 3;
    case "conditional":
      return 2;
    case "not_verified":
      return 1;
    case "no_match":
    default:
      return 0;
  }
}

export function confidenceBand(scorePct: number): ConfidenceBand | null {
  if (!Number.isFinite(scorePct)) return null;
  if (scorePct >= SCORE_LABEL_THRESHOLDS.high) return "high";
  if (scorePct >= SCORE_LABEL_THRESHOLDS.medium) return "medium";
  if (scorePct >= SCORE_LABEL_THRESHOLDS.low) return "low";
  return null;
}

export function determinationFor(scorePct: number): DeterminationLabel {
  if (!Number.isFinite(scorePct)) return "no_match";
  if (scorePct >= SCORE_LABEL_THRESHOLDS.high) return "verified_no_risk";
  if (scorePct >= SCORE_LABEL_THRESHOLDS.medium) return "conditional";
  if (scorePct >= SCORE_LABEL_THRESHOLDS.low) return "not_verified";
  return "no_match";
}

export function confidenceBandLabel(band: ConfidenceBand | null | undefined): string | null {
  if (band === "high") return "High";
  if (band === "medium") return "Medium";
  if (band === "low") return "Low";
  return null;
}

export function determinationDisplayLabel(
  determination: DeterminationLabel | null | undefined,
): string | null {
  if (!determination || determination === "no_match") return null;
  return determination.replace(/_/g, " ");
}
