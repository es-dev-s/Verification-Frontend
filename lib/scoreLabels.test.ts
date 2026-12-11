import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  confidenceBand,
  confidenceBandRank,
  determinationFor,
  determinationRank,
  SCORE_LABEL_THRESHOLDS,
} from "./scoreLabels";

describe("frontend scoreLabels (Bug D)", () => {
  it("matches backend thresholds", () => {
    assert.deepEqual(SCORE_LABEL_THRESHOLDS, { high: 78, medium: 52, low: 35 });
  });

  it("Barinder: 70.5% band ≥ 69.5% band", () => {
    assert.equal(confidenceBand(70.5), "medium");
    assert.equal(confidenceBand(69.5), "medium");
    assert.ok(confidenceBandRank(confidenceBand(70.5)) >= confidenceBandRank(confidenceBand(69.5)));
    assert.ok(
      determinationRank(determinationFor(70.5)) >= determinationRank(determinationFor(69.5)),
    );
  });

  it("monotonic across sample scores", () => {
    const scores = [90, 78, 70.5, 69.5, 52, 35, 10];
    for (let i = 0; i < scores.length - 1; i++) {
      const a = scores[i]!;
      const b = scores[i + 1]!;
      assert.ok(confidenceBandRank(confidenceBand(a)) >= confidenceBandRank(confidenceBand(b)));
      assert.ok(determinationRank(determinationFor(a)) >= determinationRank(determinationFor(b)));
    }
  });
});
