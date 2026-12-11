import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  filterStudyFields,
  matchStudyFieldText,
  othersRequiresManualReview,
  resolveStudyField,
  studyFieldById,
  studyFieldPlainText,
  studyFields,
} from "./fieldOfStudy";

describe("fieldOfStudy frontend list", () => {
  it("loads the shared config", () => {
    assert.equal(othersRequiresManualReview(), true);
    assert.ok(studyFields().some((f) => f.id === "electrical_electronics"));
    assert.ok(studyFieldById("business")?.business);
  });

  it("filters by typed query", () => {
    const hits = filterStudyFields("mech");
    assert.ok(hits.some((f) => f.id === "mechanical"));
    assert.ok(hits.some((f) => f.id === "mechatronics"));
    assert.ok(!hits.some((f) => f.id === "civil"));
  });

  it("maps transcript spellings to Electrical & Electronics", () => {
    for (const text of ["EEE", "Elec. Engg", "Electrical and Electronic Engineering"]) {
      assert.equal(matchStudyFieldText(text)?.id, "electrical_electronics", text);
    }
  });

  it("lists Computer Science and Information Technology as non-engineering entries", () => {
    assert.equal(studyFieldById("computer_science")?.label, "Computer Science");
    assert.equal(studyFieldById("information_technology")?.label, "Information Technology");
    assert.ok(studyFieldById("computer_science")?.nonEngineering);
    assert.ok(!studyFieldById("computer_engineering")?.nonEngineering);
    assert.ok(filterStudyFields("comp").some((f) => f.id === "computer_science"));
  });

  it("normalised match agrees with the backend (engineering words, &, punctuation, plurals)", () => {
    const cases: Array<[string, string]> = [
      ["Electronic Engineering", "electronics"],
      ["Mechatronic Engg.", "mechatronics"],
      ["Computer Science", "computer_science"],
      ["Information Technology", "information_technology"],
      ["Electrical & Electronic", "electrical_electronics"],
      ["Electrical Engineering", "electrical"],
      ["Computer Science and Engineering", "computer_engineering"],
    ];
    for (const [text, id] of cases) assert.equal(matchStudyFieldText(text)?.id, id, text);
  });

  it("does not map bare Engineering or Engineering Management to Electrical & Electronics", () => {
    assert.equal(matchStudyFieldText("Engineering"), null);
    assert.equal(matchStudyFieldText("Engineering Management"), null);
    assert.equal(matchStudyFieldText("Mechanical")?.id, "mechanical");
  });

  it("resolves unclear free text to Others", () => {
    assert.equal(resolveStudyField({ fieldOfStudy: "Obscure Basket Weaving" }).id, "others");
  });

  it("Others selection stores label Others with no copied suggestion text", () => {
    // Mirrors FieldOfStudySelect.choose("others"): combobox = Others, describe box empty.
    assert.equal(studyFieldPlainText("others", ""), "Others");
    assert.equal(studyFieldPlainText("others", null), "Others");
    assert.equal(studyFieldById("others")?.label, "Others");
  });
});
