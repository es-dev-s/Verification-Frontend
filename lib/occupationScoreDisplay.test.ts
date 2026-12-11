import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  etDualScoreNote,
  isAssessorSelectedOccupation,
  resolveDisplayOwnMatchPct,
} from "./occupationScoreDisplay";
import { formatScorePct } from "./occupationCardRank";
import type { MaybeSuitableEntry } from "./types";

const et: MaybeSuitableEntry = {
  anzscoCode: "233914",
  title: "Engineering Technologist",
  label: "Maybe Suitable",
  originalConfidence: 38.7,
  formulaConfidence: 64.1,
  adjustedConfidence: 64.1,
  source: "formula",
  capped: false,
  inCandidates: true,
};

describe("isAssessorSelectedOccupation", () => {
  it("follows assessorSelected code, not the family primary", () => {
    assert.equal(
      isAssessorSelectedOccupation({ anzscoCode: "233914" }, "233914"),
      true,
    );
    assert.equal(
      isAssessorSelectedOccupation({ anzscoCode: "233914" }, "233311"),
      false,
    );
    assert.equal(
      isAssessorSelectedOccupation({ anzscoCode: "233 914" }, "233914"),
      true,
    );
    assert.equal(isAssessorSelectedOccupation(null, "233914"), false);
    assert.equal(isAssessorSelectedOccupation({ anzscoCode: "233914" }, null), false);
  });
});

describe("etDualScoreNote", () => {
  it("explains card formula % vs own subject match when they differ", () => {
    const note = etDualScoreNote(et, "Electrical Engineer");
    assert.ok(note);
    assert.match(note!.line, /Own subject match 38\.7%/);
    assert.match(
      note!.basedOnHint,
      /This card's score is based on the Electrical Engineer result/,
    );
    assert.match(note!.basedOnHint, /Risk and Confidence use that number/);
    assert.equal(note!.cardScore, 64.1);
    assert.equal(note!.ownScore, 38.7);
    assert.match(
      note!.line,
      /Card score 64\.1% \(based on Electrical Engineer result\) · Own subject match 38\.7%/,
    );
    const whole = etDualScoreNote(
      { ...et, originalConfidence: 38, adjustedConfidence: 54 },
      "Electrical Engineer",
    );
    assert.match(whole!.line, /Card score 54\.0%/);
    assert.match(whole!.line, /Own subject match 38\.0%/);
  });

  it("is null when own and card scores match or occupation differs", () => {
    assert.equal(
      etDualScoreNote({ ...et, originalConfidence: 64.1, adjustedConfidence: 64.1 }, "Electrical Engineer"),
      null,
    );
    assert.equal(etDualScoreNote(et, "Electrical Engineer", { forAnzscoCode: "233311" }), null);
  });

  it("uses Risk overall when own match was integer-rounded (38 → 38.7)", () => {
    const note = etDualScoreNote(
      { ...et, originalConfidence: 38 },
      "Electrical Engineer",
      { riskOverallPct: 38.74 },
    );
    assert.ok(note);
    assert.equal(formatScorePct(note!.ownScore), "38.7%");
    assert.match(note!.line, /Own subject match 38\.7%/);
  });

  it("Step 3 prefers ownSubjectMatchPct (Risk formula) over integer originalConfidence", () => {
    const note = etDualScoreNote(
      { ...et, originalConfidence: 38, ownSubjectMatchPct: 38.74 },
      "Electrical Engineer",
    );
    assert.ok(note);
    assert.equal(formatScorePct(note!.ownScore), "38.7%");
    assert.match(note!.line, /Own subject match 38\.7%/);
  });

  it("when own match is the basis, dual line says based on its own subject match", () => {
    const note = etDualScoreNote(
      {
        ...et,
        originalConfidence: 80,
        ownSubjectMatchPct: 80,
        formulaConfidence: 75.2,
        adjustedConfidence: 74, // capped below primary
        source: "own_score",
        capped: true,
      },
      "Electrical Engineer",
    );
    assert.ok(note);
    assert.match(note!.line, /based on its own subject match/);
    assert.doesNotMatch(note!.line, /Electrical Engineer result/);
    assert.match(note!.basedOnHint, /based on its own subject match/);
  });

  it("Barinder: card equals precise own → no dual line", () => {
    assert.equal(
      etDualScoreNote(
        {
          ...et,
          originalConfidence: 63,
          ownSubjectMatchPct: 63.8,
          formulaConfidence: 63.1,
          adjustedConfidence: 63.8,
          source: "own_score",
        },
        "Electrical Engineer",
      ),
      null,
    );
  });
});

describe("resolveDisplayOwnMatchPct", () => {
  it("own match 0.3874 → 38.74 percent points (formats to 38.7%)", () => {
    assert.equal(resolveDisplayOwnMatchPct(0.3874), 38.74);
    assert.equal(formatScorePct(resolveDisplayOwnMatchPct(0.3874)!), "38.7%");
  });

  it("prefers Risk overall over an integer-stored confidence", () => {
    assert.equal(
      resolveDisplayOwnMatchPct(38, { riskOverallPct: 38.74 }),
      38.74,
    );
  });
});
