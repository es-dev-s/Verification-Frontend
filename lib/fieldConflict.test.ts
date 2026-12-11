import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canSendDurationToManualReview,
  continueBlockReason,
  DURATION_UNCERTAIN_CONTINUE_HINT,
  hasFieldConflict,
  isMissingDegreeTitle,
  isMissingFieldOfStudy,
  MISSING_DEGREE_TITLE_HINT,
  MISSING_QUALIFICATION_DETAILS_HINT,
  qualificationDetailsOk,
} from "./fieldConflict";

describe("hasFieldConflict", () => {
  it("ignores a labelled same-institution alternative", () => {
    assert.equal(hasFieldConflict([{ label: "same institution, abbreviated" }]), false);
    assert.equal(hasFieldConflict([]), false);
    assert.equal(hasFieldConflict(undefined), false);
  });

  it("flags a different printed value", () => {
    assert.equal(hasFieldConflict([{ label: "same institution, abbreviated" }, {}]), true);
  });
});

describe("continueBlockReason", () => {
  const ready = {
    hasTranscriptData: true,
    loading: false,
    lateralOpen: false,
    subjectCount: 57,
    durationOk: true,
  };

  it("lets a case with subjects continue", () => {
    assert.equal(continueBlockReason(ready), null);
  });

  it("blocks with the reason when no subjects were read", () => {
    assert.equal(continueBlockReason({ ...ready, subjectCount: 0 }), "No subjects found");
  });

  it("blocks when duration is uncertain and no assessor value is saved", () => {
    assert.equal(
      continueBlockReason({ ...ready, durationOk: false }),
      DURATION_UNCERTAIN_CONTINUE_HINT,
    );
  });

  it("offers Send to manual review only when duration is the remaining blocker", () => {
    assert.equal(
      canSendDurationToManualReview({ ...ready, durationOk: false, qualificationDetailsOk: true }),
      true,
    );
    assert.equal(canSendDurationToManualReview({ ...ready, durationOk: true }), false);
    assert.equal(
      canSendDurationToManualReview({
        ...ready,
        durationOk: false,
        qualificationDetailsOk: false,
      }),
      false,
    );
    assert.equal(
      canSendDurationToManualReview({ ...ready, durationOk: false, subjectCount: 0 }),
      false,
    );
  });

  it("keeps the earlier waiting and lateral-entry reasons", () => {
    assert.equal(
      continueBlockReason({ ...ready, hasTranscriptData: false, subjectCount: 0 }),
      "Waiting for transcript data",
    );
    assert.equal(
      continueBlockReason({ ...ready, lateralOpen: true }),
      "Answer the lateral-entry question first",
    );
    assert.equal(
      continueBlockReason({
        ...ready,
        lateralOpen: true,
        lateralReason: "Upload the earlier-study transcript (diploma) to continue",
      }),
      "Upload the earlier-study transcript (diploma) to continue",
    );
  });

  it("blocks Continue to assessment when degree title or field of study is missing", () => {
    assert.equal(
      continueBlockReason({ ...ready, qualificationDetailsOk: false }),
      MISSING_QUALIFICATION_DETAILS_HINT,
    );
    assert.equal(
      continueBlockReason({ ...ready, qualificationDetailsOk: true }),
      null,
    );
  });
});

describe("missing degree title / field of study (Bug H)", () => {
  it("treats bare Bachelor's as missing and keeps real titles", () => {
    assert.equal(isMissingDegreeTitle(""), true);
    assert.equal(isMissingDegreeTitle("Bachelor's"), true);
    assert.equal(isMissingDegreeTitle("Bachelor of Engineering"), false);
    assert.match(MISSING_DEGREE_TITLE_HINT, /couldn't read the degree title/i);
  });

  it("requires field of study id or label", () => {
    assert.equal(isMissingFieldOfStudy(null, null), true);
    assert.equal(isMissingFieldOfStudy("electrical", null), false);
    assert.equal(isMissingFieldOfStudy(null, "Electrical"), false);
  });

  it("qualificationDetailsOk needs title and field for every level", () => {
    assert.equal(
      qualificationDetailsOk(
        ["bachelor"],
        () => "Bachelor of Engineering",
        () => ({ id: "electrical", label: "Electrical" }),
      ),
      true,
    );
    assert.equal(
      qualificationDetailsOk(["bachelor"], () => "Bachelor's", () => ({ id: "electrical" })),
      false,
    );
    assert.equal(
      qualificationDetailsOk(
        ["bachelor"],
        () => "Bachelor of Engineering",
        () => ({ id: null, label: null }),
      ),
      false,
    );
  });
});
