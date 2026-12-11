import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { engineeringCheckboxChecked } from "./engineeringTitle";

describe("engineeringCheckboxChecked (Final review Yes/No)", () => {
  it("shows Yes when the title names Engineering and the tick was never saved", () => {
    assert.equal(engineeringCheckboxChecked(null, true), true);
  });

  it("keeps an explicit No", () => {
    assert.equal(engineeringCheckboxChecked(false, true), false);
  });

  it("keeps an explicit Yes", () => {
    assert.equal(engineeringCheckboxChecked(true, false), true);
  });

  it("is No when unset and the title does not name engineering", () => {
    assert.equal(engineeringCheckboxChecked(null, false), false);
  });

  it("BBA / Business field is never pre-ticked even if a title flag leaked", () => {
    assert.equal(engineeringCheckboxChecked(null, true, { businessField: true }), false);
    assert.equal(engineeringCheckboxChecked(null, false, { businessField: true }), false);
  });
});
