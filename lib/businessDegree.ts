/**
 * Non-engineering degree tag while the qualification is being entered (Upload &
 * details, Verify details). Same keywords as the API's Gate 1 flag
 * (Verification-backend src/assess/businessDegree.ts); Gate 1 decides.
 * Engineering-named exceptions (Computer Engineering, Software Engineering,
 * Engineering Physics, Chemical Engineering) stay on the engineering path.
 */

import type { BusinessDegreeFlag, Gate1Decision } from "./types";

type Gate1VisibilityAssessment = {
  gate1?: Pick<
    Gate1Decision,
    "result" | "businessDegree" | "durationUnknown" | "durationUncertain" | "fieldNotListed"
  > | null;
};

const BUSINESS_KEYWORDS: ReadonlyArray<{ keyword: string; re: RegExp }> = [
  { keyword: "Business Administration", re: /\bbusiness\s+administration\b/i },
  { keyword: "Public Administration", re: /\bpublic\s+administration\b/i },
  { keyword: "MBA", re: /\bm\.?\s?b\.?\s?a\b\.?/i },
  { keyword: "BBA", re: /\bb\.?\s?b\.?\s?a\b\.?/i },
  { keyword: "B.Com", re: /\bb\.?\s?com\b\.?/i },
  { keyword: "Commerce", re: /\bcommerce\b/i },
  { keyword: "Business", re: /\bbusiness\b/i },
  { keyword: "Accounting", re: /\baccount(?:ing|ancy)\b/i },
  { keyword: "Finance", re: /\bfinanc(?:e|ial)\b/i },
  { keyword: "Economics", re: /\beconomics?\b/i },
  { keyword: "Marketing", re: /\bmarketing\b/i },
  { keyword: "Management", re: /\bmanagement\b/i },
];

const NON_ENGINEERING_SUBJECT_KEYWORDS: ReadonlyArray<{ keyword: string; re: RegExp }> = [
  { keyword: "Computer Science", re: /\bcomputer\s+science\b/i },
  { keyword: "Information Technology", re: /\binformation\s+technology\b/i },
  { keyword: "Software", re: /\bsoftware\b/i },
  { keyword: "Mathematics", re: /\bmathematics\b|\bmaths?\b/i },
  { keyword: "Statistics", re: /\bstatistics\b/i },
  { keyword: "Chemistry", re: /\bchemistry\b/i },
  { keyword: "Physics", re: /\bphysics\b/i },
];

const ALL_NON_ENGINEERING_KEYWORDS: ReadonlyArray<{ keyword: string; re: RegExp }> = [
  ...NON_ENGINEERING_SUBJECT_KEYWORDS,
  ...BUSINESS_KEYWORDS,
];

const BUSINESS_KEYWORD_SET = new Set(BUSINESS_KEYWORDS.map((k) => k.keyword));

const ENGINEERING_WORD =
  /(?<![\w-])(?:engineering|engineer|engg|b\.?\s?e\b\.?|b\.?\s?eng\b|m\.?\s?eng\b|b\.?\s?tech\b|m\.?\s?tech\b|b\.?\s?sc\.?\s?(?:\(\s*)?engg?\b)/i;

const DEGREE_LEVELS = new Set(["bachelor", "master", "phd"]);

export const BUSINESS_DEGREE_NOTE = "Will go to manual review, not automatic scoring";

/**
 * NON_ENGINEERING_DEGREE category for a matched keyword: business-family
 * keywords (BBA, B.Com, Commerce, …) → "Business"; any other discipline is
 * named as matched ("Computer Science", "Physics"). Same rule as Gate 1's
 * reasonCategory (backend businessDegree.ts).
 */
export function nonEngineeringCategory(keyword: string | null | undefined): string | null {
  const k = keyword?.trim();
  if (!k) return null;
  return BUSINESS_KEYWORD_SET.has(k) ? "Business" : k;
}

/** "Non-engineering degree (Computer Science) – manual review" / "… – not used for assessment". */
export function nonEngineeringTagLabel(category: string | null | undefined, kind: BusinessTagKind = "manual_review"): string {
  const head = `Non-engineering degree (${category?.trim() || "Business"})`;
  return kind === "manual_review" ? `${head} – manual review` : `${head} – not used for assessment`;
}

/**
 * "manual_review": no engineering qualification on file, the case goes to
 * manual review. "not_used": an engineering qualification is on file and is
 * assessed; the business degree and its subjects are not used.
 */
export type BusinessTagKind = "manual_review" | "not_used";

/** Expand "BS CS" / "BSCS" / "CS" → Computer Science; "IT" → Information Technology. */
export function expandFieldAbbreviations(text: string | null | undefined): string {
  let t = (text ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "";
  if (/^(?:b\.?\s*s\.?\s*c\.?\s*s|bs\s*cs|bscs|cs)$/i.test(t)) return "Computer Science";
  if (/^(?:i\.?\s*t\.?)$/i.test(t)) return "Information Technology";
  t = t.replace(/\bb\.?\s*s\.?\s*c\.?\s*s\b/gi, "Computer Science");
  t = t.replace(/\bbs\s*[-./]?\s*cs\b/gi, "Computer Science");
  t = t.replace(/\bbscs\b/gi, "Computer Science");
  t = t.replace(
    /\b((?:bachelor(?:\s+of\s+science)?|b\.?\s*sc\.?|b\.?\s*s\.?)(?:\s+in)?|of|in)\s+cs\b/gi,
    "$1 Computer Science",
  );
  t = t.replace(/(^|[\s(/])cs(?=[\s)/.,]|$)/gi, "$1Computer Science");
  t = t.replace(
    /\b((?:bachelor(?:\s+of\s+science)?|b\.?\s*sc\.?|b\.?\s*s\.?)(?:\s+in)?|of|in)\s+i\.?t\.?\b/gi,
    "$1 Information Technology",
  );
  t = t.replace(/\binformation\s+tech\b/gi, "Information Technology");
  t = t.replace(/(^|[\s(/])i\.?t\.?(?=[\s)/.,]|$)/gi, "$1Information Technology");
  return t.replace(/\s+/g, " ").trim();
}

/** True when the field of study is non-engineering (Business, CS, Physics, …). */
export function isBusinessNonEngineeringField(field: string | null | undefined): boolean {
  const f = (field ?? "").trim();
  if (!f) return false;
  if (/\bnon[\s-]*engineering\b/i.test(f)) return true;
  return businessKeyword(null, f) != null;
}

/** The non-engineering keyword in this title / field, or null (engineering words win). */
export function businessKeyword(
  title: string | null | undefined,
  field?: string | null,
  rawField?: string | null,
): string | null {
  const parts = [title, field, rawField]
    .map((v) => (v ?? "").trim())
    .filter(Boolean);
  if (!parts.length) return null;
  const text = expandFieldAbbreviations(parts.join(" "));
  if (!text) return null;
  const forEng = text.replace(/non[\s-]*engineering/gi, " ");
  if (ENGINEERING_WORD.test(forEng)) return null;
  return ALL_NON_ENGINEERING_KEYWORDS.find((k) => k.re.test(text))?.keyword ?? null;
}

/** Prefer the field of study when that is what matched; else the title. */
export function businessMatchedOn(
  title: string | null | undefined,
  field: string | null | undefined,
  keyword: string,
): string {
  const entry = ALL_NON_ENGINEERING_KEYWORDS.find((k) => k.keyword === keyword);
  const fieldText = expandFieldAbbreviations(field?.trim() || "") || field?.trim() || "";
  const titleText = title?.trim() || "";
  const titleExpanded = expandFieldAbbreviations(titleText) || titleText;
  if (entry && fieldText && entry.re.test(expandFieldAbbreviations(fieldText))) return fieldText;
  if (entry && titleExpanded && entry.re.test(titleExpanded)) return titleText || titleExpanded;
  return fieldText || titleText || keyword;
}

/**
 * Strip legacy outer quotes: "'Field of study \"X\"' is not…" →
 * 'Field of study "X" is not…'.
 */
export function normalizeBusinessBannerBody(body: string): string {
  return body.replace(
    /^'+(.+?)'+\s+is not an engineering qualification/,
    "$1 is not an engineering qualification",
  );
}

/** Banner copy for Assessment / Final review / Approval. */
export function businessManualReviewCopy(flag: BusinessDegreeFlag): {
  headline: string;
  body: string;
  matchedOn: string;
} {
  const matchedOn =
    flag.matchedOn?.trim() ||
    businessMatchedOn(flag.title, flag.field, flag.keyword) ||
    flag.title?.trim() ||
    flag.field?.trim() ||
    flag.keyword;
  const category = flag.reasonCategory ?? nonEngineeringCategory(flag.keyword) ?? "Business";
  const rawBody =
    flag.reasonMessage?.trim() ||
    `${matchedOn} is not an engineering qualification, so this tool can't verify it against an ANZSCO occupation. Please assess manually.`;
  return {
    headline: `Manual review required: Non-engineering degree (${category})`,
    body: normalizeBusinessBannerBody(rawBody),
    matchedOn,
  };
}

/** Business-only cases must not show ANZSCO cards or the occupation picker. */
export function hideAnzscoForBusinessDegree(
  assessment: Gate1VisibilityAssessment | null | undefined,
): boolean {
  return Boolean(assessment?.gate1?.businessDegree);
}

/**
 * Unknown or conflicting programme duration sent to manual review
 * (DURATION_UNKNOWN / DURATION_CONFLICT): no ANZSCO cards.
 */
export function hideAnzscoForDurationUnknown(
  assessment: Gate1VisibilityAssessment | null | undefined,
): boolean {
  return (
    assessment?.gate1?.durationUnknown?.reasonCode === "DURATION_UNKNOWN" ||
    assessment?.gate1?.durationUncertain?.reasonCode === "DURATION_CONFLICT"
  );
}

/** Field-not-listed ("Others") cases must not show ANZSCO cards either. */
export function hideAnzscoForFieldNotListed(
  assessment: Gate1VisibilityAssessment | null | undefined,
): boolean {
  return Boolean(assessment?.gate1?.fieldNotListed);
}

export type QualificationForTag = {
  degreeLevel: string;
  title: string | null | undefined;
  field?: string | null;
};

/**
 * Tag per qualification: each non-engineering Bachelor / Master / PhD, judged
 * on its own title and field of study. The engineering-titled tick belongs to
 * the other (non-business) degree, so it never removes the tag; it only means
 * an engineering qualification is on file.
 */
export function businessDegreeTags(
  quals: readonly QualificationForTag[],
  engineeringTitledDegree?: boolean | null,
): Map<string, BusinessTagKind> {
  const isBusiness = (q: QualificationForTag) =>
    DEGREE_LEVELS.has(q.degreeLevel) && Boolean(businessKeyword(q.title, q.field));
  const business = quals.filter(isBusiness);
  const others = quals.filter((q) => !isBusiness(q));
  const engineeringOnFile =
    others.some((q) =>
      ENGINEERING_WORD.test(expandFieldAbbreviations(`${q.title ?? ""} ${q.field ?? ""}`)),
    ) ||
    (engineeringTitledDegree === true && others.some((q) => DEGREE_LEVELS.has(q.degreeLevel)));
  const kind: BusinessTagKind = engineeringOnFile ? "not_used" : "manual_review";
  return new Map(business.map((q) => [q.degreeLevel, kind]));
}

export type NonEngineeringTag = { kind: BusinessTagKind; category: string; label: string };

/**
 * One tag per non-engineering qualification, labelled from the
 * NON_ENGINEERING_DEGREE category: Gate 1's flag (reasonCategory) when the case
 * was assessed and the flag is about this qualification, else the same keyword
 * rules on its title / field of study.
 */
export function nonEngineeringTags(
  quals: readonly QualificationForTag[],
  engineeringTitledDegree?: boolean | null,
  flag?: Pick<BusinessDegreeFlag, "title" | "field" | "keyword" | "reasonCategory"> | null,
): Map<string, NonEngineeringTag> {
  const kinds = businessDegreeTags(quals, engineeringTitledDegree);
  const norm = (s: string | null | undefined) => (s ?? "").replace(/\s+/g, " ").trim().toLowerCase();
  const out = new Map<string, NonEngineeringTag>();
  for (const [level, kind] of kinds) {
    const q = quals.find((x) => x.degreeLevel === level)!;
    const flagIsThis =
      flag &&
      ((flag.title && norm(flag.title) === norm(q.title)) || (flag.field && norm(flag.field) === norm(q.field)) || kinds.size === 1);
    const category =
      (flagIsThis ? flag.reasonCategory ?? nonEngineeringCategory(flag.keyword) : null) ??
      nonEngineeringCategory(businessKeyword(q.title, q.field)) ??
      "Business";
    out.set(level, { kind, category, label: nonEngineeringTagLabel(category, kind) });
  }
  return out;
}
