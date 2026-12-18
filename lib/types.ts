export type DocumentType = "CV" | "TRANSCRIPT" | "CERTIFICATE";
export type DocumentStatus = "QUEUED" | "EXTRACTING" | "DONE" | "FAILED";
export type DocumentFormat = "PDF" | "PNG" | "JPG" | "DOCX";
export type DegreeLevel =
  | "diploma"
  | "advanced_diploma"
  | "bachelor"
  | "master"
  | "phd";

/** Display order for education blocks and upload sections (highest first). */
export const DEGREE_LEVEL_ORDER: DegreeLevel[] = [
  "phd",
  "master",
  "bachelor",
  "advanced_diploma",
  "diploma",
];

export const DEGREE_LEVEL_LABELS: Record<DegreeLevel, string> = {
  phd: "PhD",
  master: "Master's",
  bachelor: "Bachelor's",
  advanced_diploma: "Advanced Diploma",
  diploma: "Diploma",
};

export function sortDegreeLevels(levels: DegreeLevel[]): DegreeLevel[] {
  return [...levels].sort(
    (a, b) => DEGREE_LEVEL_ORDER.indexOf(a) - DEGREE_LEVEL_ORDER.indexOf(b),
  );
}

export type CaseDocument = {
  id: string;
  caseId: string;
  type: DocumentType;
  degreeLevel: DegreeLevel | null;
  originalName: string;
  format: DocumentFormat;
  sha256: string;
  status: DocumentStatus;
  error: string | null;
  text?: string | null;
  extractionMethod: string | null;
  ocrConfidence: number | null;
  createdAt: string;
  updatedAt: string;
};

export type Bachelors = {
  degreeTitle: string | null;
  institution: string | null;
  country: string | null;
};

export type ExperienceRow = {
  id?: string;
  employer: string | null;
  title: string | null;
  start: string | null;
  end: string | null;
  domainSuggested: boolean | null;
  domainFinal: boolean | null;
};

export type Alternative = {
  value: string;
  sourceDocumentId: string;
  documentType: DocumentType;
  label?: string;
};

export type FieldSource = {
  id: string;
  field: string;
  degreeLevel?: DegreeLevel | null;
  sourceDocumentId: string | null;
  extractedValue: string | null;
  finalValue: string | null;
  confidence: number | null;
  alternatives: Alternative[] | null;
};

export type ReadJob = {
  id: string;
  caseId: string;
  section: "EDUCATION" | "EXPERIENCE";
  status: "QUEUED" | "RUNNING" | "DONE" | "FAILED";
  error: string | null;
  stale: boolean;
  resultJson?: unknown;
};

export type CasePayload = {
  id: string;
  clientId: string;
  targetOccupation: string | null;
  status: "DRAFT" | "CONFIRMED";
  selectedDegreeLevels: DegreeLevel[];
  engineeringTitledDegree: boolean | null;
  documents: CaseDocument[];
  /** @deprecated Prefer qualifications — kept during multi-degree migration. */
  bachelors: Bachelors | null;
  qualifications: Qualification[];
  experienceRows: ExperienceRow[];
  fieldSources: FieldSource[];
  readJobs: ReadJob[];
  draftJson?: unknown;
  assessment?: AssessmentResult | null;
};

/** Step 6 manual decision; no saved review means pending. */
export type CaseReviewStatus = "APPROVED" | "REJECTED";

export type CaseReview = {
  status: CaseReviewStatus;
  comment: string | null;
  /** ISO time the current decision was saved. */
  reviewedAt: string;
  updatedAt: string;
};

export const CASE_REVIEW_COMMENT_MAX = 2000;

export type ProjectSource = "WORK_BASED" | "ACADEMIC_PERSONAL" | "FIRM_PREPARED";

export const PROJECT_SOURCE_OPTIONS: Array<{ value: ProjectSource; label: string }> = [
  { value: "WORK_BASED", label: "Work-based project" },
  { value: "ACADEMIC_PERSONAL", label: "Academic/personal project" },
  { value: "FIRM_PREPARED", label: "Firm-prepared project" },
];

export type CareerEpisode = {
  id: string;
  caseId: string;
  projectSource: ProjectSource | null;
  /** ExperienceRow id at link time (rows can be re-created; see experienceLabel). */
  experienceRowId: string | null;
  /** Snapshot of the linked role, e.g. "Site Engineer — ABC Pvt Ltd (2020 – Present)". */
  experienceLabel: string | null;
  originalName: string;
  format: DocumentFormat;
  sizeBytes: number;
  sha256: string;
  sortOrder: number;
  hasCalculations: boolean;
  hasDrawingsCad: boolean;
  hasDataTables: boolean;
  hasSiteProductImages: boolean;
  hasStandardsReferenced: boolean;
  hasQuantifiableOutcomes: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CareerEpisodeEvidenceField =
  | "hasCalculations"
  | "hasDrawingsCad"
  | "hasDataTables"
  | "hasSiteProductImages"
  | "hasStandardsReferenced"
  | "hasQuantifiableOutcomes";

export type CareerEpisodeEvidence = Record<CareerEpisodeEvidenceField, boolean>;

/** Evidence checkboxes shown on every career episode card (manual ticks). */
export const CAREER_EPISODE_EVIDENCE_OPTIONS: Array<{
  field: CareerEpisodeEvidenceField;
  label: string;
}> = [
  { field: "hasCalculations", label: "Calculations" },
  { field: "hasDrawingsCad", label: "Drawings / CAD" },
  { field: "hasDataTables", label: "Data tables" },
  { field: "hasSiteProductImages", label: "Site / product images" },
  { field: "hasStandardsReferenced", label: "Standards referenced" },
  { field: "hasQuantifiableOutcomes", label: "Quantifiable outcomes" },
];

/** Level a transcript subject row was scored under (Diploma levels are their own group). */
export type SubjectQualification =
  | "bachelor"
  | "master"
  | "diploma"
  | "advanced_diploma"
  | "associate_degree"
  | "unknown";

export type SubjectMatchRow = {
  transcriptName: string;
  transcriptCode: string | null;
  qualification: SubjectQualification;
  rubricSubject: string | null;
  tier: "tier1" | "tier2" | "tier3" | null;
  category: string | null;
  method: "exact" | "fuzzy" | "llm" | "none";
  confidence: number;
  reason?: string;
  /** Matched from the earlier study (lateral entry). */
  priorStudy?: boolean;
};

export type MissingSubjectsByTier = {
  tier1: string[];
  tier2: string[];
};

export type TranscriptSourceInfo = {
  kind: "bachelor" | "master" | "master_fallback" | "mixed" | "diploma" | "unknown";
  label: string;
};

export type RubricSubjectCatalogEntry = {
  name: string;
  tier: "tier1" | "tier2" | "tier3";
  category: string;
  variants: string[];
};

export type MatchedJob = {
  title: string;
  employer: string | null;
};

export type WorkExperienceCandidateAnalysis = {
  related: boolean;
  matchedJobs: MatchedJob[];
  analysis: string;
  confidenceScoreBefore: number;
  confidenceScoreAfter: number;
};

/** Gate 1 (qualification eligibility, checked before any scoring). */
export type Gate1Result = "open" | "manual_review" | "not_eligible";

/** Occupation tracks (categories in src/lib/anzsco_skill_levels.json). */
export type Gate1TrackId = "professional_engineer" | "engineering_technologist" | "engineering_associate";

export type Gate1Track = {
  track: Gate1TrackId;
  label: string;
  open: boolean;
  /** 1 = assess first; null when closed. */
  priority: number | null;
  /** Plain reason (why open / why closed). */
  reason: string;
  /** ANZSCO codes in this track. */
  anzscoCodes: string[];
  /** Occupations in this track that cannot be scored automatically (assess manually). */
  notes: string[];
};

/** Award level read from the DB level, the title and any training-package code. */
export type Gate1AwardLevel =
  | "certificate"
  | "diploma"
  | "advanced_diploma"
  | "associate_degree"
  | "bachelor"
  | "honours"
  | "graduate_diploma"
  | "master"
  | "doctorate"
  | "unknown";

export type Gate1Qualification = {
  title: string | null;
  level: SubjectQualification | "unknown";
  award: Gate1AwardLevel;
  aqfLevel: number | null;
  engineering: "yes" | "no" | "unclear";
  engineeringReason: string;
  /** From Transcript data: the assessor's entry, else printed years / semesters, else credits. */
  countedYears: number | null;
  /** Duration Gate 1 used (same as countedYears). */
  durationYears: number | null;
  durationSource: "manual" | "counted" | "none" | "default";
  /** How the count was made (or why it could not be). */
  durationMethod: string;
  /** Flag text when the counted duration was converted from credits (absent on older results). */
  creditConversion?: string | null;
  /** Unusual-case flags (combined degree, part-time, credit transfer …). */
  flags: string[];
  /** True for the qualification that decided the gate. */
  used: boolean;
  /** Short outcome for this qualification. */
  outcome: string;
  /** Business-degree flag on this qualification's own title / field (absent on older results). */
  businessDegree?: BusinessDegreeFlag | null;
  /** Set aside next to an engineering qualification: its subjects are not scored. */
  notUsedForAssessment?: boolean;
};

export type Gate1Decision = {
  result: Gate1Result;
  /** Spec rule that matched (1 not eligible, 2 manual review, 3 PE + Technologist, 4 Technologist, 5 Associate). */
  rule: 1 | 2 | 3 | 4 | 5;
  ruleLabel: string;
  /** Plain reason shown to the assessor. */
  reason: string;
  /** Title (or level) of the qualification that decided the gate; null when none. */
  qualificationUsed: string | null;
  tracks: Gate1Track[];
  qualifications: Gate1Qualification[];
  /** Credit-conversion flag of the qualification that decided the gate (absent on older results). */
  creditConversionNote?: string | null;
  /** Engineering decision for the qualification that decided the gate (null when none). */
  engineering: EngineeringDecision | null;
  /** Set when a business degree sent the case to manual review (absent on older results). */
  businessDegree?: BusinessDegreeFlag | null;
  /** Programme duration could not be determined (reasonCode DURATION_UNCERTAIN). */
  durationUncertain?: DurationUncertainFlag | null;
  /** Assessor sent an unreadable duration to manual review (reasonCode DURATION_UNKNOWN). */
  durationUnknown?: DurationUnknownFlag | null;
  /** Field of study is "Others" (reasonCode FIELD_NOT_LISTED). */
  fieldNotListed?: FieldNotListedFlag | null;
  advancedDiplomaCredit?: true;
  notes: string[];
};

/** Gate 1: field of study not on the standard list — manual review, no auto scoring. */
export type FieldNotListedFlag = {
  status: "MANUAL_REVIEW";
  reasonCode: "FIELD_NOT_LISTED";
  reason: string;
  reasonMessage: string;
  fieldOfStudy: string | null;
};

/** Gate 1: duration could not be counted confidently — manual review, no auto scoring. */
export type DurationUncertainFlag = {
  status: "MANUAL_REVIEW";
  reasonCode: "DURATION_UNCERTAIN" | "DURATION_CONFLICT";
  reason: string;
  reasonMessage: string;
  qualification: string | null;
  method: string | null;
};

/** Verify details: assessor sent an unreadable programme duration to manual review. */
export type DurationUnknownFlag = {
  status: "MANUAL_REVIEW";
  reasonCode: "DURATION_UNKNOWN";
  reason: string;
  reasonMessage: string;
  qualification: string | null;
};

/** Business Bachelor / Master / Doctorate: manual review, not automatic scoring. */
export type BusinessDegreeFlag = {
  title: string | null;
  field: string | null;
  /** The business keyword that matched. */
  keyword: string;
  reason: string;
  /** Structured routing (absent on older saved results). */
  status?: "MANUAL_REVIEW";
  reasonCode?: "NON_ENGINEERING_DEGREE";
  /** e.g. "Business", "Computer Science", "Physics". */
  reasonCategory?: string;
  reasonMessage?: string;
  /** Exact title or field-of-study text that triggered the keyword. */
  matchedOn?: string;
};

/** Legacy Step 1 routing (results saved before Gate 1). */
export type RoutingInfo = {
  routes: Array<"professional" | "draftsperson_academic" | "vocational" | "unknown">;
  label: string;
  basedOn: string;
  /** One-line note: "Scored as: <route> — based on <title>". */
  note: string;
  notes: string[];
  qualifications: Array<{
    title: string | null;
    level: string;
    route: string;
    reason: string;
  }>;
};

export type CoreBand = "no_risk" | "low_risk" | "medium_risk" | "high_risk";

export type VocationalUnitMatch = {
  unitId: string;
  code: string;
  title: string;
  transcriptCode: string | null;
  transcriptName: string;
  matchType: "exact" | "release" | "equivalent" | "typo" | "title";
  note: string;
  confidence: number;
  source?: string;
};

/** Unit-code (vocational) assessment detail for one occupation. */
export type VocationalAssessmentDetail = {
  occupationId: string;
  qualificationCodes: string[];
  coreMatched: number;
  coreTotal: number;
  coreBand: CoreBand;
  thresholds: { noRisk: number; lowRisk: number; mediumRisk: number };
  matchedCore: VocationalUnitMatch[];
  missingCore: Array<{ unitId: string; code: string; title: string }>;
  electivesFound: Array<{ code: string; name: string }>;
  electiveStatus: "not_assessed" | "met" | "not_met";
  electiveMinimum: number | null;
  electiveNote: string;
  qualificationMet: boolean;
  qualificationNote: string;
  flags: string[];
  /** "pool": core units are a list to pick from (matched units count against coreTotal). */
  coreMode?: "all" | "pool";
  /** Foundational units (Tier 1). Absent when the rubric has none. */
  foundationalMatched?: number;
  foundationalTotal?: number;
  foundationalBand?: "no_risk" | "low_risk" | "flag";
  foundationalThresholds?: { noRisk: number; lowRisk: number };
  matchedFoundational?: VocationalUnitMatch[];
  missingFoundational?: Array<{ unitId: string; code: string; title: string }>;
};

/** Draftsperson scoring path (312211 / 312311): AU unit codes, overseas subjects, or both (best kept). */
export type DraftspersonPathId = "au_unit_codes" | "overseas_subjects" | "both_best";

export type DraftspersonPath = {
  path: DraftspersonPathId;
  /** Qualification origin from Step 1 data. */
  origin: "australian" | "overseas" | "unknown";
  /** Why the origin was decided (country, AU qualification code, unit codes …). */
  reason: string;
  /** both_best: assessor note (origin unknown, which path was kept and why). */
  note?: string;
  /** both_best: the path that was also scored but not kept, with its result. */
  alsoScored?: {
    path: "au_unit_codes" | "overseas_subjects";
    determination: "verified_no_risk" | "conditional" | "not_verified" | "no_match";
    confidenceScore: number;
  } | null;
};

export type DurationEvidence = {
  level: SubjectQualification;
  title: string | null;
  countedYears: number | null;
  minimumYears: number | null;
  creditTotal: number | null;
  method: string;
  unit: "semester" | "trimester" | "quarter" | "year" | "calendar" | null;
  confidence: "high" | "medium" | "low";
  status: "ok" | "below_minimum" | "mismatch" | "not_counted";
  capped: boolean;
  note: string;
};

export type EngineeringDecision = {
  decision: "yes" | "no" | "unclear";
  reason: string;
  titleSignal: "engineering" | "related" | "other" | "none";
  subjectShare: number | null;
  subjectsConsidered: number;
  capped: boolean;
  note: string | null;
};

export type FinalProjectEvidence = {
  title: string | null;
  term: string | null;
  inFinalYear: boolean | null;
  note: string | null;
};

export type QualificationEvidence = {
  duration: DurationEvidence[];
  engineering: EngineeringDecision;
  finalProject: FinalProjectEvidence | null;
  completionYear?: number | null;
  completionYearMissing?: boolean;
};

export type AnzscoCandidate = {
  anzscoCode: string;
  title: string;
  foundationalMatched: number;
  foundationalExpected: number;
  foundationalPct: number;
  coreMatched: number;
  coreExpected: number;
  corePct: number;
  tier3GateMet: boolean;
  confidence?: "high" | "medium" | "low" | null;
  /** 0–100 numeric confidence for ranking and display. */
  confidenceScore?: number;
  determination?: "verified_no_risk" | "conditional" | "not_verified" | "no_match";
  recommended?: boolean;
  /**
   * Telecommunications group label. Set only for 313212 / 313213 / 313214
   * when the qualification is ICT60220 and Engineering Associate is open.
   */
  suggestionStatus?: "recommended" | "eligible" | "rejected" | "review";
  workExperienceBoost?: boolean;
  workExperienceAnalysis?: WorkExperienceCandidateAnalysis | null;
  matches: SubjectMatchRow[];
  missingSubjects: MissingSubjectsByTier;
  unmatched: Array<{
    name: string;
    code: string | null;
    qualification: SubjectQualification;
  }>;
  subjectCatalog?: RubricSubjectCatalogEntry[];
  /** Step 1 qualification-check notes (e.g. diploma-only, field to confirm). */
  qualificationNotes?: string[];
  /** Related-field mismatch penalty (percentage points), when applied. */
  fieldMismatchPenalty?: number;
  /** e.g. "Field of study is Electrical, not Electronics". */
  fieldMismatchReason?: string | null;
  /** True when the qualification check capped this occupation at conditional. */
  qualificationCapped?: boolean;
  /** "vocational_units" for unit-code occupations (e.g. 312311). */
  assessmentFlow?: "academic" | "vocational_units";
  tier1Outcome?: string | null;
  tier2Outcome?: string | null;
  /** Determination from the Step 3 bands (before surfacing as no_match). */
  bandDetermination?: "verified_no_risk" | "conditional" | "not_verified" | "no_match";
  gateDowngraded?: boolean;
  routeCapped?: boolean;
  vocational?: VocationalAssessmentDetail | null;
  /** Gate 1 track this occupation was scored under. */
  track?: Gate1TrackId;
  /** 312211 / 312311 only: which draftsperson path was scored and why. */
  draftspersonPath?: DraftspersonPath | null;
  /** False when the Tier 3 gate was not applied (Engineering Associate track, except 312411). */
  capstoneApplies?: boolean;
};

export type RiskLevel = "no_risk" | "low" | "medium" | "high";

export type RiskComponentKey = "fundamental" | "core" | "historical";

/** One component of the overall academic alignment score (mirrors api risk/schemas.ts). */
export type RiskComponentScore = {
  key: RiskComponentKey;
  label: string;
  /** 0–100; null when there is no data. */
  pct: number | null;
  /** Configured weight (0–1). */
  weight: number;
  /** Weight applied after re-normalisation (0 when not used). */
  appliedWeight: number;
  used: boolean;
  reason?: string;
};

/** Weighted overall score and the governance settings used for it. */
export type RiskScoringBreakdown = {
  configVersion: string;
  components: RiskComponentScore[];
  overallPct: number;
  riskLevel: RiskLevel;
  /** Risk-band thresholds from api/src/risk/riskBands.config.ts (the only source of the bands). */
  bands: { noRisk: number; low: number; medium: number };
  renormalised: boolean;
  notes: string[];
};
export type Competence = "competent" | "not_competent";

export type PrecedentRiskLevel = "no_risk" | "slight_risk" | "high_risk";

export type PrecedentCaseRow = {
  id: string;
  occupation: string;
  degree: string | null;
  university: string | null;
  country: string | null;
  matchRisk: PrecedentRiskLevel;
  outcome: string | null;
  verifiedDate: string | null;
};

export type PrecedentCheck = {
  matchingCases: number;
  positiveOutcomeRate: number;
  overallRisk: PrecedentRiskLevel | null;
  riskCounts: {
    no_risk: number;
    slight_risk: number;
    high_risk: number;
  };
  cases: PrecedentCaseRow[];
};

export type RiskComponentSplit = {
  method: "rubric" | "derived" | "plain";
  pct: number;
  majorMatched: number;
  majorTotal: number;
  majorPct: number;
  supportingMatched: number;
  supportingTotal: number;
  supportingPct: number | null;
  missingMajor: string[];
  missingSupporting: string[];
};

export type RiskAssessmentResult = {
  anzscoCode: string;
  title: string;
  fundamentalPct: number;
  corePct: number;
  historicalPct: number;
  historical: {
    totalCases: number;
    positive: number;
    negative: number;
    banned: number;
    positivePct: number;
    /** Historical component score (similarity-weighted); absent on older results. */
    scorePct?: number;
    similar?: {
      cases: number;
      positive: number;
      negative: number;
      weightedPositivePct: number | null;
      method: string;
    };
  };
  precedent: PrecedentCheck;
  workExperienceBoost: boolean;
  /** Overall academic alignment score (0–100), current weights. */
  overallPct: number;
  /** Category from the overall score and the configured bands. */
  riskLevel: RiskLevel;
  /**
   * Components, weights and band thresholds behind the overall score. Always
   * sent: the API re-scores older saved results with the current settings.
   */
  scoring: RiskScoringBreakdown;
  riskNotes?: string[];
  assessmentFlow?: "academic" | "vocational_units";
  /** Competence check disagrees with the band (band stands; assessor to review). */
  competenceConflict?: boolean;
  reducingRisk: string[];
  increasingRisk: string[];
  missingMajorDomains: string;
  /** 70% Major / 30% Supporting detail behind Fundamental and Core (academic). */
  componentSplits?: { fundamental: RiskComponentSplit; core: RiskComponentSplit };
  competence: Competence;
  competenceSource: "ai" | "manual";
  insight: string;
};

export type AssessmentResult = {
  /** Subject-read record; partial = some transcript pages could not be read. */
  extraction?: {
    source?: string;
    partial?: { failedChunks: number; pages: number[]; reasons: string[] };
  };
  anzscoCode: string | null;
  title: string | null;
  recommended: boolean;
  confidence: "high" | "medium" | "low" | null;
  /** 0–100 numeric confidence for the top recommended occupation. */
  confidenceScore?: number;
  determination: "verified_no_risk" | "conditional" | "not_verified" | "no_match";
  foundationalMatched: number;
  foundationalExpected: number;
  foundationalPct: number;
  coreMatched: number;
  coreExpected: number;
  corePct: number;
  tier1Outcome: string | null;
  tier2Outcome: string | null;
  tier3GateMet: boolean;
  workExperienceBoost: boolean;
  qualificationsUsed: Array<SubjectQualification>;
  matches: SubjectMatchRow[];
  unmatched: Array<{
    name: string;
    code: string | null;
    qualification: SubjectQualification;
  }>;
  missingSubjects?: MissingSubjectsByTier;
  transcriptSource?: TranscriptSourceInfo;
  mastersFallbackUsed?: boolean;
  candidates?: AnzscoCandidate[];
  extractedSubjects?: ExtractedSubjectRow[];
  qualificationNotes?: string[];
  /** Legacy Step 1 routing (results saved before Gate 1; no longer written). */
  routing?: RoutingInfo;
  /** Gate 1 qualification eligibility (decided before any scoring). */
  gate1?: Gate1Decision;
  /** Lateral-entry check for the bachelor. */
  lateralEntry?: LateralEntryView | null;
  /** Engineering decision and final-year project (duration is shown by Gate 1). */
  qualificationEvidence?: QualificationEvidence;
  /** Gate project / thesis title of the top occupation. */
  finalProjectTitle?: string | null;
  assessmentFlow?: "academic" | "vocational_units";
  bandDetermination?: "verified_no_risk" | "conditional" | "not_verified" | "no_match";
  explanation: string;
  risk?: RiskAssessmentResult;
  /**
   * Gate 1 = manual review and the assessor picked the occupation: only that
   * occupation was scored (gate1 stays manual_review).
   */
  assessorSelected?: {
    anzscoCode: string;
    title: string;
    occupationId: string;
    source?: "assessor" | "user";
  };
  /** After scoring: 50% floor, closed-track Continue, specialisation Master's. */
  workflowRouting?: {
    kind: "ok" | "manual_review" | "manual_intervention";
    code: "below_min_confidence" | "closed_track" | "specialisation_masters" | null;
    message: string;
    minConfidence: number;
    highestConfidence: number;
    allowRisk: boolean;
    topScores?: Array<{ anzscoCode: string; title: string; confidenceScore: number }>;
    factors?: string[];
    masters?: Array<{ title: string | null; field: string | null; institution: string | null }>;
    closedTrack?: { anzscoCode: string; track: string | null; trackLabel: string | null };
  };
  /** Earlier Continue / assessor picks, newest last. */
  occupationSelectionHistory?: Array<{
    anzscoCode: string;
    title: string;
    occupationId: string;
    source: "assessor" | "user";
    reason: string | null;
    cleared?: boolean;
    replacedAt: string;
  }>;
  /** Family rules on the suggested ANZSCOs (primary, alternatives, ET Maybe Suitable). */
  familyAdjustment?: FamilyAdjustment;
  /** Completion year used for the academic-alignment year multiplier. */
  qualificationYear?: number | null;
  /** True when no readable qualification completion year was found. */
  qualificationYearMissing?: boolean;
  /** Degree-title field used to filter / penalise PE occupations (ET Plus Degree Logic). */
  degreeField?: {
    fieldId: string | null;
    label: string | null;
    sourceTitle: string;
    matchedAnzsco: string | null;
    matchedTitle: string | null;
    penaltyApplies: boolean;
  };
  /** Civil specialisation check (Structural / Geotechnical / Transport, doc 12). */
  specialisation?: SpecialisationResult | null;
  /** 312999 fallback (no rubric): suggested when no specific Associate ANZSCO reaches 70%. */
  associateFallback?: AssociateFallback | null;
};

/** One specific Associate ANZSCO in the 312999 near-miss list. */
export type AssociateFallbackNearMiss = {
  anzscoCode: string;
  title: string;
  confidenceScore: number | null;
  determination: string | null;
  missing: string[];
};

/** 312999 Building and Engineering Technicians nec: fallback only, never a first-pass match. */
export type AssociateFallback = {
  anzscoCode: string;
  title: string;
  suggested: boolean;
  threshold: number;
  reason: string;
  nearMisses: AssociateFallbackNearMiss[];
};

/** One occupation after the family rules (Step 4 ANZSCO cards). */
export type FamilyAdjustedOccupation = {
  anzscoCode: string;
  title: string;
  isPrimary: boolean;
  /** Family ids from anzsco_families.json (ECE / CSI / MIP / CMM / OTHERS). */
  families: string[];
  skillLevel: 1 | 2 | null;
  /** Families shared with the primary (empty when none / unknown). */
  sharedFamilies: string[];
  /** Subject-matching % before the family rules. */
  originalConfidence: number;
  adjustedConfidence: number;
  changed: boolean;
  /** True when it was capped one point below the primary. */
  capped: boolean;
  /** Short reason, e.g. "Same family (CSI)", "Different family −20 pp". */
  reason: string;
};

/** Engineering Technologist added as "Maybe Suitable" (primary is PE and above 50%). */
export type MaybeSuitableEntry = {
  anzscoCode: string;
  title: string;
  label: "Maybe Suitable";
  /** ET's own matching % when it was scored (null when not scored). */
  originalConfidence: number | null;
  /**
   * Risk-formula own subject match (precise). Prefer for Step 3 dual line /
   * Confidence; originalConfidence may be integer / academic-only.
   */
  ownSubjectMatchPct?: number | null;
  /** primary − (10 − 0.1 × (primary − 50)). */
  formulaConfidence: number;
  /** Higher of own and formula, capped below the primary. */
  adjustedConfidence: number;
  source: "formula" | "own_score";
  capped: boolean;
  /** True when ET was one of the suggested candidates (detail view available). */
  inCandidates: boolean;
  /** ET's own Tier 1 / Tier 2 / Tier 3 detail (sheet parts A / B / C) when it was scored. */
  tiers?: EtTierDetail;
};

export type EtTierDetail = {
  tiers: Array<{
    tier: "tier1" | "tier2" | "tier3";
    label: string;
    matched: number;
    expected: number | null;
    rows: Array<{ name: string; matched: boolean; optional: boolean }>;
  }>;
  gateMet: boolean;
};

/** Family rules applied to the suggested ANZSCOs (confidence = matching %). */
export type FamilyAdjustment = {
  primaryCode: string;
  primaryConfidence: number;
  primaryFamilies: string[];
  /** Primary first, then alternatives by adjusted confidence (ET excluded when maybeSuitable is set). */
  occupations: FamilyAdjustedOccupation[];
  maybeSuitable: MaybeSuitableEntry | null;
  /** E.g. occupations missing from the family list. */
  notes: string[];
};

/** Occupation an assessor can pick for a manual-review case. */
/** Assessor check of one ANZSCO (POST /cases/:id/assess/check). Read-only, never saved. */
export type OccupationCheck = {
  occupationId: string;
  candidate: AnzscoCandidate;
  track: NonNullable<AnzscoCandidate["track"]> | null;
  trackLabel: string | null;
  /** False when Gate 1 did not open this occupation's track for the case. */
  trackOpen: boolean;
  gateResult: "open" | "manual_review" | "not_eligible";
  continueRouting?: AssessmentResult["workflowRouting"];
};

export type ManualOccupationOption = {
  occupationId: string | null;
  anzscoCode: string;
  title: string;
  flow: "academic" | "vocational_units" | "telecom_group" | "engineering_manager" | null;
  available: boolean;
  unavailableReason: string | null;
};

/** Engineering Manager (133211): CV job level picked by the assessor. */
export type EmJobLevel = "professional" | "manager" | "project" | "other";

/** Engineering Manager assessor answers (saved on the case). */
export type EmAnswers = {
  disciplineId: string | null;
  /** Level per CV job, keyed by the job key. */
  jobLevels: Record<string, EmJobLevel>;
  managerialRole: boolean | null;
  managersReport: boolean | null;
  rseApplied: boolean | null;
  redirectConfirmed: boolean | null;
};

export type EmCheckStatus = "met" | "not_met" | "pending";

/** Engineering Manager check (Check an ANZSCO only; never a suggestion). */
export type EngineeringManagerCheck = {
  anzscoCode: string;
  title: string;
  outcome: "qualified" | "not_qualified" | "redirect" | "pending";
  message: string;
  missing: string[];
  checks: Array<{ id: string; label: string; status: EmCheckStatus; detail: string | null }>;
  jobs: Array<{
    key: string;
    title: string | null;
    employer: string | null;
    start: string | null;
    end: string | null;
    suggestedLevel: EmJobLevel;
    level: EmJobLevel;
    partTime: boolean;
    years: number | null;
  }>;
  years: { professional: number; manager: number };
  redirectSuggested: boolean;
  answers: EmAnswers;
  disciplines: Array<{ occupationId: string; anzscoCode: string; title: string }>;
  prerequisite: {
    status: EmCheckStatus;
    disciplineId: string | null;
    anzscoCode: string | null;
    title: string | null;
    detail: string;
  };
};

/**
 * True when Gate 1 stops scoring: not open, unless the assessor selected the
 * occupation for a manual-review case.
 */
export function gateBlocksScoring(
  assessment: Pick<AssessmentResult, "gate1" | "assessorSelected"> | null | undefined,
): boolean {
  const gate = assessment?.gate1;
  if (gate?.advancedDiplomaCredit) return true;
  if (!gate || gate.result === "open") return false;
  return !(gate.result === "manual_review" && assessment?.assessorSelected);
}

export type ExtractedSubjectRow = {
  name: string;
  code?: string | null;
  credits?: string | null;
  grade?: string | null;
  yearOrSemester?: string | null;
  qualification: SubjectQualification;
  sourceSnippet?: string | null;
  isRepeat?: boolean;
};

export type Qualification = {
  id: string;
  degreeLevel: DegreeLevel;
  degreeTitle: string | null;
  institution: string | null;
  country: string | null;
  completionYear?: number | null;
};

export const UNCERTAIN_THRESHOLD = 0.7;

export function emptyBachelors(): Bachelors {
  return {
    degreeTitle: "",
    institution: "",
    country: "",
  };
}

/** Form-state helper for a qualification block (same fields as Bachelors). */
export function emptyQualification(): Bachelors {
  return emptyBachelors();
}

export function emptyExperience(): ExperienceRow {
  return {
    employer: "",
    title: "",
    start: "",
    end: "",
    domainSuggested: null,
    domainFinal: null,
  };
}

export const OCCUPATIONS = [
  "Software Engineer",
  "Data Analyst",
  "Registered Nurse",
  "Civil Engineer",
  "Accountant",
  "Teacher",
  "Electrician",
  "Chef",
  "Project Manager",
  "Marketing Specialist",
  "Other",
] as const;

export function sourceLabel(
  type: DocumentType | string | null | undefined,
): string {
  switch (type) {
    case "CERTIFICATE":
      return "from certificate";
    case "TRANSCRIPT":
      return "from transcript";
    case "CV":
      return "from CV";
    default:
      return "";
  }
}

/** Clients list (GET /clients) — one row per case, grouped by the Step 7 decision. */
export type ClientVerification = "approved" | "rejected" | "unverified";
export type ClientFilter = "all" | ClientVerification;

export type ClientSummary = {
  caseId: string;
  name: string;
  nameSource: "cv_text" | "cv_file" | "document_file" | "case_id";
  anzscoCode: string | null;
  occupation: string | null;
  degreeLevel: string | null;
  degreeLabel: string | null;
  degreeTitle: string | null;
  institution: string | null;
  riskLevel: string | null;
  overallPct: number | null;
  documentCount: number;
  /** Business degree, uncertain duration, or below-floor score: manual review. */
  manualReview?: boolean;
  workflowRouting?: AssessmentResult["workflowRouting"] | null;
  businessDegree?: BusinessDegreeFlag | null;
  durationUncertain?: DurationUncertainFlag | null;
  durationUnknown?: DurationUnknownFlag | null;
  verification: ClientVerification;
  reviewStatus: CaseReviewStatus | null;
  reviewComment: string | null;
  reviewedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ClientsResponse = {
  status: ClientFilter;
  counts: Record<ClientFilter, number>;
  reviewsAvailable: boolean;
  clients: ClientSummary[];
};

/** Gate 1 award level (Upload & details "Award level"). */
export type AwardLevel =
  | "certificate"
  | "diploma"
  | "advanced_diploma"
  | "associate_degree"
  | "bachelor"
  | "honours"
  | "graduate_diploma"
  | "master"
  | "doctorate"
  | "unknown";

export const AWARD_LEVEL_OPTIONS: Array<{ value: Exclude<AwardLevel, "unknown">; label: string }> = [
  { value: "certificate", label: "Certificate I–IV (AQF 1–4)" },
  { value: "diploma", label: "Diploma (AQF 5)" },
  { value: "advanced_diploma", label: "Advanced Diploma (AQF 6)" },
  { value: "associate_degree", label: "Associate Degree (AQF 6)" },
  { value: "bachelor", label: "Bachelor (AQF 7)" },
  { value: "honours", label: "Bachelor Honours (AQF 8)" },
  { value: "graduate_diploma", label: "Graduate Diploma / Certificate (AQF 8)" },
  { value: "master", label: "Master (AQF 9)" },
  { value: "doctorate", label: "Doctorate (AQF 10)" },
];

/**
 * Where the study duration came from (Transcript data); "missing" when none;
 * "conflict" when the header duration and the term headings disagree.
 */
export type DurationCheckStatus = "edited" | "transcript" | "credits" | "default" | "missing" | "conflict";

/** Header duration vs term headings disagreement (backend detectProgrammeDuration). */
export type DurationConflictSummary = {
  /** "Duration conflict: header says 3 years, transcript shows 8 semesters". */
  message: string;
  headerYears: number;
  blockYears: number;
  blockUnit: string;
  blockMax: number;
};

export type TranscriptFinalProject = {
  title: string;
  term: string | null;
  inFinalYear: boolean | null;
};

export type TranscriptOverrides = {
  countedYears: number | null;
  creditTotal: number | null;
  finalProject: string | null;
  /** 0–1. */
  engineeringShare: number | null;
  completionDate?: string | null;
};

/** Transcript data for one qualification (Transcript data / Verify details). */
export type QualificationTranscriptSummary = {
  notUsedForAssessment?: boolean;
  degreeLevel: DegreeLevel;
  title: string | null;
  fieldOfStudy: string | null;
  /** Shared list id when confirmed / migrated; null when unset. */
  fieldOfStudyId?: string | null;
  /** Same rule as the assessment line "title names engineering". */
  titleNamesEngineering?: boolean;
  award: AwardLevel;
  awardLabel: string;
  aqfLevel: number | null;
  awardManual: boolean;
  detectedAward: AwardLevel;
  subjectCount: number;
  transcript: {
    countedYears: number | null;
    completionPeriod?: string | null;
    terms: number | null;
    unit: "semester" | "trimester" | "quarter" | "year" | "calendar" | null;
    confidence: "high" | "medium" | "low";
    reliable: boolean;
    method: string;
    rowsWithTerm: number;
    /** First and last period printed, e.g. semester 3 → 8 (null when not counted from periods). */
    periodRange?: { unit: "semester" | "trimester" | "quarter" | "year"; first: number; last: number } | null;
    creditTotal: number | null;
    finalProject: TranscriptFinalProject | null;
    engineeringShare: number | null;
    conflict?: DurationConflictSummary | null;
  };
  overrides: TranscriptOverrides;
  effective: {
    countedYears: number | null;
    creditTotal: number | null;
    finalProject: TranscriptFinalProject | null;
    engineeringShare: number | null;
  };
  basis: "counted" | "manual" | "none" | "default";
  basisLabel: string;
  /** e.g. "Converted from credits (240 credits ÷ 60 per year)" when the years came from credits. */
  creditConversion?: string | null;
  showEngineeringShare: boolean;
  durationCheck: {
    status: DurationCheckStatus;
    ok: boolean;
    message: string;
  };
};

export type TranscriptDataSummary = {
  transcriptCount: number;
  subjectCount: number;
  subjectsCurrent: boolean;
  source: string | null;
  workExperienceEligibility?: { from: string | null; months: number };
  /** True when every qualification has a study duration. */
  durationOk: boolean;
  message: string | null;
  /** @deprecated Not displayed: the UI derives the warning from readMeta.pagesFailed only. */
  readWarning?: string | null;
  /** How the last transcript read ran (diagnostic only). */
  readMeta?: TranscriptReadMeta | null;
  qualifications: QualificationTranscriptSummary[];
  /** Lateral-entry check for the bachelor (null when there is no bachelor). */
  lateralEntry?: LateralEntryView | null;
};

export type TranscriptReadMeta = {
  parserVersion: string;
  /** Short git SHA, or "built <time>" when no SHA is available. */
  gitCommit: string;
  educationSource: "llm" | "llm-retry" | "heuristic" | null;
  educationRejectReason: string | null;
  durationSource: string | null;
  durationYears?: number | null;
  durationByLevel?: Array<{ degreeLevel: string; years: number | null; source: string | null; conflict: string | null }>;
  durationRaw: Array<{ documentId: string; header: string | null; headings: string[] }>;
  durationConflicts: Array<{
    documentId: string;
    kind: string;
    headerYears: number;
    blockYears: number;
    headerLabel: string;
    blockLabel: string;
    message?: string;
  }>;
  pagesFailed: number[];
  cacheHit: boolean;
};

/** Lateral-entry check (runs before the ANZSCO gate). */
export type LateralEntryView = {
  /** 1 = four years or longer, 2 = standard entry, 3 = lateral entry, 4 = manual review. */
  route: 1 | 2 | 3 | 4 | null;
  step: "ask" | "reconfirm" | "upload" | "done";
  reason: string;
  flagged: boolean;
  contradiction: { fired: boolean; reasons: string[] };
  degreeLevel: "bachelor";
  durationYears: number | null;
  durationSource: string;
  startPeriod: string | null;
  answer: { value: "yes" | "no"; at: string } | null;
  confirm: { value: "yes" | "no"; at: string } | null;
  priorDocuments: Array<{
    id: string;
    name: string;
    format: string;
    status: string;
    error: string | null;
  }>;
  priorSubjects: string[] | null;
  events: Array<{ at: string; event: string }>;
};

/** Field names on FieldSource for the award details (Upload & details). */
export const AWARD_LEVEL_FIELD = "awardLevel";
export const FIELD_OF_STUDY_FIELD = "fieldOfStudy";
/** Shared list id alongside the plain-text fieldOfStudy label. */
export const FIELD_OF_STUDY_ID_FIELD = "fieldOfStudyId";

export function awardOptionLabel(level: AwardLevel | null | undefined): string {
  if (!level || level === "unknown") return "Not identified";
  return AWARD_LEVEL_OPTIONS.find((o) => o.value === level)?.label ?? level;
}

export type SpecialisationTier = "no_risk" | "slight_risk" | "high_risk";
export type SpecialisationHit = { item: string; evidence: string; confidence: number };
export type SpecialisationCoverage = {
  matched: SpecialisationHit[];
  missing: string[];
  coveragePct: number;
};
export type SpecialisationOutcome = {
  anzscoCode: string;
  title: string;
  base: SpecialisationCoverage & { level: "full" | "partial" | "little" };
  pathwayA: {
    available: boolean;
    degreeTitle: string | null;
    titleFit: "specific" | "generic" | "unrelated" | "none";
    subjectsCounted: number;
    matched: SpecialisationHit[];
    unmatched: string[];
    coursePct: number | null;
    relevancePct: number;
    satisfied: boolean;
    tier: SpecialisationTier;
    notes: string[];
  };
  pathwayB: {
    available: boolean;
    fteYears: number;
    totalYears: number;
    relevancePct: number;
    competencyPct: number;
    roles: Array<{
      title: string;
      start: string | null;
      end: string | null;
      months: number;
      fte: number;
      specialistTitle: boolean;
      competencies: string[];
      relevance: number;
      counted: boolean;
    }>;
    competenciesMatched: SpecialisationHit[];
    competenciesMissing: string[];
    referenceLetters: "not_in_system";
    timelineConsistent: boolean;
    satisfied: boolean;
    tier: SpecialisationTier;
    notes: string[];
  };
  chosen: "A" | "B" | null;
  academicTier: SpecialisationTier;
  score: number;
  tier: SpecialisationTier;
  gaps: string[];
  routing: string;
  /** Master's in an accepted field is required. Absent on older results. */
  mastersRequired?: { ok: boolean; message: string };
};
export type SpecialisationResult = {
  version: string;
  computedAt: string;
  civilCore: SpecialisationCoverage & { met: boolean };
  specialisations: SpecialisationOutcome[];
  audit: Array<{ step: string; detail: string }>;
};
