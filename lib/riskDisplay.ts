import type {
  AnzscoCandidate,
  AssessmentResult,
  PrecedentRiskLevel,
  RiskLevel,
  RiskScoringBreakdown,
} from "./types";
import { formatScorePct } from "./occupationCardRank";
import { confidenceBand, determinationFor } from "./scoreLabels";

/** Shared display helpers for the risk (Step 4) and final review (Step 5) screens. */

/** Same as formatScorePct — always one decimal (38.7%, 54.0%). */
export function formatPct(n: number): string {
  return formatScorePct(n);
}

export function riskBadge(level: RiskLevel): {
  label: string;
  className: string;
} {
  switch (level) {
    case "no_risk":
      return {
        label: "No risk",
        className: "bg-success-soft text-success ring-1 ring-success-line",
      };
    case "low":
      return {
        label: "Low risk",
        className: "bg-brand-soft text-brand-deeper ring-1 ring-brand-muted",
      };
    case "medium":
      return {
        label: "Medium risk",
        className: "bg-[#faf4ec] text-[#7a5c32] ring-1 ring-[#ead9b8]",
      };
    case "high":
      return {
        label: "High risk",
        className: "bg-[#f8ecec] text-[#8a3a3a] ring-1 ring-[#e2c4c4]",
      };
  }
}

export function precedentRiskBadge(level: PrecedentRiskLevel): {
  label: string;
  className: string;
} {
  switch (level) {
    case "no_risk":
      return {
        label: "No risk",
        className: "bg-success-soft text-success ring-1 ring-success-line",
      };
    case "slight_risk":
      return {
        label: "Slight risk",
        className: "bg-[#faf4ec] text-[#7a5c32] ring-1 ring-[#ead9b8]",
      };
    case "high_risk":
      return {
        label: "High risk",
        className: "bg-[#f8ecec] text-[#8a3a3a] ring-1 ring-[#e2c4c4]",
      };
  }
}

export type RiskBands = RiskScoringBreakdown["bands"];

/**
 * Category for an overall score. The thresholds always come from the API
 * (risk.scoring.bands, from api/src/risk/riskBands.config.ts); there is no
 * copy of them in the web app.
 */
export function riskBandFromScore(pct: number, bands: RiskBands): RiskLevel {
  if (pct >= bands.noRisk) return "no_risk";
  if (pct >= bands.low) return "low";
  if (pct >= bands.medium) return "medium";
  return "high";
}

function below(n: number): string {
  return `${Math.round((n - 0.1) * 10) / 10}`;
}

/** Score range of a category (e.g. "low" → "<low>–<noRisk − 0.1>%"), from the API bands. */
export function riskBandRange(level: RiskLevel, bands: RiskBands): string {
  switch (level) {
    case "no_risk":
      return `${bands.noRisk}% and above`;
    case "low":
      return `${bands.low}–${below(bands.noRisk)}%`;
    case "medium":
      return `${bands.medium}–${below(bands.low)}%`;
    case "high":
      return `below ${bands.medium}%`;
  }
}

export function normalizeAnzsco(code: string | null | undefined): string {
  return (code ?? "").replace(/\s+/g, "");
}

/** Step 3 figures for one occupation (candidate row or legacy top-level result). */
export type AssessmentSummary = {
  anzscoCode: string | null;
  title: string | null;
  determination: AssessmentResult["determination"] | null;
  confidence: AssessmentResult["confidence"];
  confidenceScore: number | null;
  foundationalMatched: number;
  foundationalExpected: number;
  foundationalPct: number;
  coreMatched: number;
  coreExpected: number;
  corePct: number;
  tier3GateMet: boolean;
  /** Engineering Associate does not use the capstone gate. */
  track?: AnzscoCandidate["track"];
  recommended: boolean | null;
  workExperienceBoost: boolean | null;
  workExperienceAnalysis: string | null;
};

/**
 * Resolve the Step 3 summary for the chosen ANZSCO code: the matching candidate
 * first, then the top-level result when its code matches. Returns null otherwise
 * so callers never show figures for a different occupation.
 */
export function resolveAssessmentSummary(
  assessment: AssessmentResult | null | undefined,
  anzscoCode: string | null | undefined,
): AssessmentSummary | null {
  if (!assessment) return null;
  const code = normalizeAnzsco(anzscoCode);
  const candidate: AnzscoCandidate | undefined = code
    ? assessment.candidates?.find((c) => normalizeAnzsco(c.anzscoCode) === code)
    : undefined;
  if (candidate) {
    const et = assessment.familyAdjustment?.maybeSuitable;
    const etFinal =
      et &&
      normalizeAnzsco(et.anzscoCode) === normalizeAnzsco(candidate.anzscoCode) &&
      typeof et.adjustedConfidence === "number" &&
      Number.isFinite(et.adjustedConfidence)
        ? et.adjustedConfidence
        : null;
    const confidenceScore =
      etFinal ??
      (typeof candidate.confidenceScore === "number" &&
      Number.isFinite(candidate.confidenceScore)
        ? candidate.confidenceScore
        : null);
    // Derive labels from final score so Final review never shows a stale band.
    const fromScore =
      confidenceScore != null
        ? {
            determination: determinationFor(confidenceScore),
            confidence: confidenceBand(confidenceScore),
          }
        : {
            determination: candidate.determination ?? null,
            confidence: candidate.confidence ?? null,
          };
    return {
      anzscoCode: candidate.anzscoCode,
      title: candidate.title,
      determination: fromScore.determination,
      confidence: fromScore.confidence,
      confidenceScore,
      foundationalMatched: candidate.foundationalMatched,
      foundationalExpected: candidate.foundationalExpected,
      foundationalPct: candidate.foundationalPct,
      coreMatched: candidate.coreMatched,
      coreExpected: candidate.coreExpected,
      corePct: candidate.corePct,
      tier3GateMet: candidate.tier3GateMet,
      track: candidate.track,
      recommended:
        typeof candidate.recommended === "boolean" ? candidate.recommended : null,
      workExperienceBoost:
        candidate.workExperienceAnalysis?.related ??
        candidate.workExperienceBoost ??
        null,
      workExperienceAnalysis:
        candidate.workExperienceAnalysis?.analysis?.trim() || null,
    };
  }
  if (code && normalizeAnzsco(assessment.anzscoCode) === code) {
    const confidenceScore =
      typeof assessment.confidenceScore === "number" &&
      Number.isFinite(assessment.confidenceScore)
        ? assessment.confidenceScore
        : null;
    const fromScore =
      confidenceScore != null
        ? {
            determination: determinationFor(confidenceScore),
            confidence: confidenceBand(confidenceScore),
          }
        : {
            determination: assessment.determination ?? null,
            confidence: assessment.confidence ?? null,
          };
    return {
      anzscoCode: assessment.anzscoCode,
      title: assessment.title,
      determination: fromScore.determination,
      confidence: fromScore.confidence,
      confidenceScore,
      foundationalMatched: assessment.foundationalMatched,
      foundationalExpected: assessment.foundationalExpected,
      foundationalPct: assessment.foundationalPct,
      coreMatched: assessment.coreMatched,
      coreExpected: assessment.coreExpected,
      corePct: assessment.corePct,
      tier3GateMet: assessment.tier3GateMet,
      recommended: assessment.recommended,
      workExperienceBoost: assessment.workExperienceBoost,
      workExperienceAnalysis: null,
    };
  }
  return null;
}

export function determinationText(
  determination: AssessmentResult["determination"] | null | undefined,
): string | null {
  switch (determination) {
    case "verified_no_risk":
      return "Verified — no risk";
    case "conditional":
      return "Conditional";
    case "not_verified":
      return "Not verified";
    case "no_match":
      return "No match";
    default:
      return null;
  }
}

export function competenceLabel(
  competence: "competent" | "not_competent",
): string {
  return competence === "competent" ? "Competent" : "Not competent";
}
