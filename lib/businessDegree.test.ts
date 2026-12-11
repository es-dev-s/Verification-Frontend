import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  businessDegreeTags,
  businessKeyword,
  businessManualReviewCopy,
  hideAnzscoForBusinessDegree,
  hideAnzscoForDurationUnknown,
  nonEngineeringCategory,
  nonEngineeringTagLabel,
  nonEngineeringTags,
} from "./businessDegree";
import type { AssessmentResult, BusinessDegreeFlag } from "./types";

/** Same titles as Verification-backend src/assess/businessDegree.test.ts (the two matchers must agree). */
const KEYWORD_CASES: Array<[string, string | null, string | null]> = [
  ["Bachelor of Business Administration", null, "Business Administration"],
  ["BBA (Hons)", null, "BBA"],
  ["M.B.A.", null, "MBA"],
  ["B.Com", null, "B.Com"],
  ["Bachelor of Commerce", null, "Commerce"],
  ["Master of Public Administration", null, "Public Administration"],
  ["Bachelor of Science", "Accounting", "Accounting"],
  ["Master of Science", "Finance", "Finance"],
  ["Bachelor of Arts in Economics", null, "Economics"],
  ["Bachelor of Marketing", null, "Marketing"],
  ["Bachelor of Hotel Management", null, "Management"],
  ["Master of Engineering Management", null, null],
  ["MBA in Engineering Management", null, null],
  ["B.Tech in Civil Engineering", null, null],
  ["Bachelor of Science", "Industrial Engineering and Management", null],
  ["Bachelor of Arts", null, null],
  ["Bachelor of Computer Science", null, "Computer Science"],
  ["Bachelor of Science", "BS CS", "Computer Science"],
  ["BSc Physics", null, "Physics"],
  ["Bachelor of Computer Engineering", null, null],
  ["Bachelor of Engineering Physics", null, null],
  ["Bachelor of Software Engineering", null, null],
  ["Bachelor of Chemical Engineering", null, null],
  ["Bachelor of Business Administration", "Business (non-engineering)", "Business Administration"],
];

describe("business keyword", () => {
  for (const [title, field, expected] of KEYWORD_CASES) {
    it(`${title}${field ? ` / ${field}` : ""} → ${expected ?? "none"}`, () => {
      assert.equal(businessKeyword(title, field), expected);
    });
  }
});

describe("business tag on the qualification", () => {
  const bba = { degreeLevel: "bachelor", title: "Bachelor of Business Administration" };
  const mba = { degreeLevel: "master", title: "Master of Business Administration (MBA)", field: "Finance" };

  it("a business degree alone is tagged for manual review as soon as its title is read", () => {
    assert.deepEqual([...businessDegreeTags([bba])], [["bachelor", "manual_review"]]);
  });

  it("B.Tech + MBA: the MBA is tagged not used for assessment, the B.Tech is not tagged", () => {
    const btech = { degreeLevel: "bachelor", title: "B. Tech. ELECTRONICS & COMMUNICATION ENGINEERING" };
    assert.deepEqual([...businessDegreeTags([mba, btech])], [["master", "not_used"]]);
    assert.deepEqual([...businessDegreeTags([mba, btech], true)], [["master", "not_used"]]);
  });

  it("the engineering tick belongs to the other degree, never to the business degree", () => {
    const btech = { degreeLevel: "bachelor", title: "Bachelor of Technology" };
    assert.deepEqual([...businessDegreeTags([mba, btech], true)], [["master", "not_used"]]);
    assert.deepEqual([...businessDegreeTags([bba], true)], [["bachelor", "manual_review"]]);
  });

  it("a business diploma is not tagged", () => {
    assert.equal(businessDegreeTags([{ degreeLevel: "diploma", title: "Diploma of Business" }]).size, 0);
  });
});

describe("non-engineering tag label (same category as the NON_ENGINEERING_DEGREE banner)", () => {
  const label = (title: string, field?: string | null) =>
    nonEngineeringTags([{ degreeLevel: "bachelor", title, field }]).get("bachelor")?.label;

  it("BSc Computer Science reads Computer Science, never Business", () => {
    assert.equal(label("Bachelor of Science in Computer Science"), "Non-engineering degree (Computer Science) – manual review");
    assert.equal(label("Bachelor of Science", "BS CS"), "Non-engineering degree (Computer Science) – manual review");
    assert.doesNotMatch(label("BSc Computer Science") ?? "", /Business/);
  });

  it("real business degrees still say Business; Physics says Physics", () => {
    assert.equal(label("BBA (Hons)"), "Non-engineering degree (Business) – manual review");
    assert.equal(label("Bachelor of Commerce"), "Non-engineering degree (Business) – manual review");
    assert.equal(label("Bachelor of Business Administration"), "Non-engineering degree (Business) – manual review");
    assert.equal(label("BSc Physics"), "Non-engineering degree (Physics) – manual review");
  });

  it("the tag and the banner name the same category", () => {
    const csFlag: BusinessDegreeFlag = {
      title: "Bachelor of Science",
      field: "Computer Science",
      keyword: "Computer Science",
      reason: "Non-engineering degree",
      reasonCode: "NON_ENGINEERING_DEGREE",
      reasonCategory: "Computer Science",
    };
    const tag = nonEngineeringTags(
      [{ degreeLevel: "bachelor", title: "Bachelor of Science", field: "Computer Science" }],
      null,
      csFlag,
    ).get("bachelor")!;
    assert.equal(tag.category, "Computer Science");
    assert.equal(tag.label, "Non-engineering degree (Computer Science) – manual review");
    assert.equal(businessManualReviewCopy(csFlag).headline, `Manual review required: Non-engineering degree (${tag.category})`);
  });

  it("Gate 1's reasonCategory wins over the local keyword guess", () => {
    const tag = nonEngineeringTags(
      [{ degreeLevel: "bachelor", title: "Bachelor of Science (Software)", field: null }],
      null,
      { title: "Bachelor of Science (Software)", field: null, keyword: "Software", reasonCategory: "Computer Science" },
    ).get("bachelor")!;
    assert.equal(tag.category, "Computer Science");
  });

  it("one tag per qualification; next to an engineering degree it is 'not used for assessment'", () => {
    const tags = nonEngineeringTags([
      { degreeLevel: "bachelor", title: "B.Tech Electrical Engineering" },
      { degreeLevel: "master", title: "Master of Science", field: "Computer Science" },
    ]);
    assert.equal(tags.size, 1);
    assert.equal(tags.get("master")?.label, "Non-engineering degree (Computer Science) – not used for assessment");
  });

  it("category helper: business family → Business, others as named", () => {
    assert.equal(nonEngineeringCategory("B.Com"), "Business");
    assert.equal(nonEngineeringCategory("Management"), "Business");
    assert.equal(nonEngineeringCategory("Computer Science"), "Computer Science");
    assert.equal(nonEngineeringCategory("Physics"), "Physics");
    assert.equal(nonEngineeringCategory(null), null);
    assert.equal(nonEngineeringTagLabel("Physics", "not_used"), "Non-engineering degree (Physics) – not used for assessment");
  });
});

describe("manual-review banner copy and ANZSCO hide", () => {
  const flag: BusinessDegreeFlag = {
    title: "Bachelor of Business Administration",
    field: null,
    keyword: "Business Administration",
    reason: "r",
    status: "MANUAL_REVIEW",
    reasonCode: "NON_ENGINEERING_DEGREE",
    reasonCategory: "Business",
    reasonMessage:
      "'Bachelor of Business Administration' is not an engineering qualification, so this tool can't verify it against an ANZSCO occupation. Please assess manually.",
    matchedOn: "Bachelor of Business Administration",
  };

  it("builds the prominent banner headline and body from the structured flag", () => {
    const copy = businessManualReviewCopy(flag);
    assert.equal(copy.headline, "Manual review required: Non-engineering degree (Business)");
    assert.match(copy.body, /Bachelor of Business Administration/);
    assert.match(copy.body, /Please assess manually/);
    assert.equal(copy.matchedOn, "Bachelor of Business Administration");
    assert.doesNotMatch(copy.body, /^'/);
  });

  it("Computer Science uses the same NON_ENGINEERING_DEGREE banner shape", () => {
    const csFlag: BusinessDegreeFlag = {
      ...flag,
      title: "BSc Computer Science",
      field: "Computer Science",
      keyword: "Computer Science",
      reasonCategory: "Computer Science",
      matchedOn: "Computer Science",
      reasonMessage:
        "Computer Science is not an engineering qualification, so this tool can't verify it against an ANZSCO occupation. Please assess manually.",
    };
    const copy = businessManualReviewCopy(csFlag);
    assert.equal(copy.headline, "Manual review required: Non-engineering degree (Computer Science)");
    assert.equal(businessKeyword("BSc Computer Science", "BS CS"), "Computer Science");
    assert.equal(businessKeyword("Bachelor of Computer Engineering", null), null);
    assert.equal(businessKeyword("Bachelor of Engineering Physics", null), null);
  });

  it("drops nested outer quotes around Field of study matchedOn", () => {
    const fieldFlag: BusinessDegreeFlag = {
      ...flag,
      field: "Business (non-engineering)",
      matchedOn: 'Field of study "Business (non-engineering)"',
      reasonMessage:
        `'Field of study "Business (non-engineering)"' is not an engineering qualification, so this tool can't verify it against an ANZSCO occupation. Please assess manually.`,
    };
    const copy = businessManualReviewCopy(fieldFlag);
    assert.equal(
      copy.body,
      'Field of study "Business (non-engineering)" is not an engineering qualification, so this tool can\'t verify it against an ANZSCO occupation. Please assess manually.',
    );
    assert.doesNotMatch(copy.body, /^'/);
  });

  it("hides the ANZSCO list when Gate 1 has a business-degree flag", () => {
    const withFlag = {
      gate1: { businessDegree: flag, result: "manual_review" },
    } as Pick<AssessmentResult, "gate1">;
    const without = {
      gate1: { businessDegree: null, result: "open" },
    } as Pick<AssessmentResult, "gate1">;
    assert.equal(hideAnzscoForBusinessDegree(withFlag), true);
    assert.equal(hideAnzscoForBusinessDegree(without), false);
    assert.equal(hideAnzscoForBusinessDegree(null), false);
  });

  it("hides ANZSCO cards for DURATION_UNKNOWN the same way as a business degree", () => {
    const sent = {
      gate1: {
        result: "manual_review" as const,
        durationUnknown: {
          status: "MANUAL_REVIEW" as const,
          reasonCode: "DURATION_UNKNOWN" as const,
          reason: "Programme duration could not be determined from the transcript",
          reasonMessage: "Programme duration could not be determined from the transcript",
          qualification: "Bachelor of Engineering",
        },
      },
    };
    assert.equal(hideAnzscoForDurationUnknown(sent), true);
    assert.equal(hideAnzscoForDurationUnknown({ gate1: { result: "open" } }), false);
  });

  it("treats a DURATION_CONFLICT manual review the same way (step 4 unlocks, no ANZSCO cards)", () => {
    const conflict = {
      gate1: {
        result: "manual_review" as const,
        durationUncertain: {
          status: "MANUAL_REVIEW" as const,
          reasonCode: "DURATION_CONFLICT" as const,
          reason: "conflict",
          reasonMessage: "Bachelor: duration conflict (header says 3 years, transcript shows 8 semesters).",
          qualification: "Bachelor",
          method: null,
        },
      },
    } as unknown as Pick<AssessmentResult, "gate1">;
    assert.equal(hideAnzscoForDurationUnknown(conflict), true);
  });
});
