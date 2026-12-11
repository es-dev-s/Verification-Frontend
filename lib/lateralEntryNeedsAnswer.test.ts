import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  lateralEntryBlockingReason,
  lateralEntryNeedsAnswer,
} from "../components/wizard/LateralEntryCard";
import type { LateralEntryView } from "./types";
import { continueBlockReason } from "./fieldConflict";
import { qualificationDetailsOk } from "./fieldConflict";
import { MISSING_QUALIFICATION_DETAILS_HINT } from "./fieldConflict";

function view(partial: Partial<LateralEntryView>): LateralEntryView {
  return {
    route: 2,
    step: "ask",
    reason: "under four years",
    flagged: false,
    contradiction: { fired: false, reasons: [] },
    degreeLevel: "bachelor",
    durationYears: 3,
    durationSource: "counted",
    startPeriod: null,
    answer: null,
    confirm: null,
    priorDocuments: [],
    priorSubjects: null,
    events: [],
    ...partial,
  } as LateralEntryView;
}

describe("lateralEntryNeedsAnswer (shared render + Continue gate)", () => {
  it("engineering 3yr: question required until answered", () => {
    assert.equal(lateralEntryNeedsAnswer(view({ step: "ask" }), { engineeringTitled: true }), true);
    assert.equal(lateralEntryNeedsAnswer(view({ step: "done", route: 2 }), { engineeringTitled: true }), false);
  });

  it("non-engineering (BBA / unticked): no question", () => {
    assert.equal(lateralEntryNeedsAnswer(view({ step: "ask" }), { engineeringTitled: false }), false);
    assert.equal(lateralEntryNeedsAnswer(null, { engineeringTitled: true }), false);
  });

  it("Lateral EC Sem 3–8: still needs an answer (reason may mention duration)", () => {
    assert.equal(
      lateralEntryNeedsAnswer(
        view({ step: "ask", reason: "Duration under four years (semester 3–8)" }),
        { engineeringTitled: true },
      ),
      true,
    );
  });

  it("Yes without upload stays blocked with upload reason; never stale ask reason", () => {
    const uploading = view({ step: "upload", answer: { value: "yes", at: "x" }, route: 3 });
    assert.equal(
      lateralEntryBlockingReason(uploading, { engineeringTitled: true }),
      "Upload the earlier-study transcript (diploma) to continue",
    );
    assert.equal(
      continueBlockReason({
        hasTranscriptData: true,
        loading: false,
        lateralOpen: true,
        lateralReason: lateralEntryBlockingReason(uploading, { engineeringTitled: true }),
        subjectCount: 20,
        durationOk: true,
        qualificationDetailsOk: true,
      }),
      "Upload the earlier-study transcript (diploma) to continue",
    );
  });

  it("No path and Yes+upload path unblock Continue", () => {
    const noDone = view({ route: 2, step: "done", answer: { value: "no", at: "x" } });
    assert.equal(lateralEntryNeedsAnswer(noDone, { engineeringTitled: true }), false);
    const yesDone = view({ route: 3, step: "done", answer: { value: "yes", at: "x" } });
    assert.equal(lateralEntryNeedsAnswer(yesDone, { engineeringTitled: true }), false);
  });

  it("empty title disables Upload Next with the inline reason", () => {
    assert.equal(
      qualificationDetailsOk(["bachelor"], () => "", () => ({ id: "electrical", label: "Electrical" })),
      false,
    );
    assert.match(MISSING_QUALIFICATION_DETAILS_HINT, /Enter the degree title and field of study before continuing/);
  });
});
