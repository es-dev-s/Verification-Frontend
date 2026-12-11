import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it } from "node:test";
import {
  FIELD_OF_STUDY_SUGGESTION_HINT,
  FieldOfStudySelect,
  othersBoxText,
  shouldShowFieldOfStudySuggestionHint,
} from "./FieldOfStudySelect";

describe("FieldOfStudySelect suggestion hint", () => {
  it("shows when a transcript suggestion is present and not confirmed", () => {
    assert.equal(
      shouldShowFieldOfStudySuggestionHint({
        extractedId: "civil",
        extractedLabel: "Civil",
        confirmed: false,
      }),
      true,
    );
    assert.equal(
      shouldShowFieldOfStudySuggestionHint({
        extractedId: null,
        extractedLabel: "Civil Engineering",
        confirmed: false,
      }),
      true,
    );
  });

  it("hides after confirm or when the field was picked manually", () => {
    assert.equal(
      shouldShowFieldOfStudySuggestionHint({
        extractedId: "civil",
        extractedLabel: "Civil",
        confirmed: true,
      }),
      false,
    );
    assert.equal(
      shouldShowFieldOfStudySuggestionHint({
        extractedId: null,
        extractedLabel: null,
        confirmed: false,
      }),
      false,
    );
    assert.equal(
      shouldShowFieldOfStudySuggestionHint({
        extractedId: "",
        extractedLabel: "  ",
        confirmed: false,
      }),
      false,
    );
  });

  it("renders the hint under the combobox only while unconfirmed", () => {
    const suggested = renderToStaticMarkup(
      createElement(FieldOfStudySelect, {
        id: null,
        label: null,
        extractedId: "electrical",
        extractedLabel: "Electrical",
        confirmed: false,
        onChange: () => undefined,
      }),
    );
    assert.match(suggested, new RegExp(FIELD_OF_STUDY_SUGGESTION_HINT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.match(suggested, /text-ink-muted/);

    const confirmed = renderToStaticMarkup(
      createElement(FieldOfStudySelect, {
        id: "electrical",
        label: "Electrical",
        extractedId: "electrical",
        extractedLabel: "Electrical",
        confirmed: true,
        onChange: () => undefined,
      }),
    );
    assert.doesNotMatch(
      confirmed,
      new RegExp(FIELD_OF_STUDY_SUGGESTION_HINT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );

    const manual = renderToStaticMarkup(
      createElement(FieldOfStudySelect, {
        id: "mechanical",
        label: "Mechanical",
        extractedId: null,
        extractedLabel: null,
        confirmed: true,
        onChange: () => undefined,
      }),
    );
    assert.doesNotMatch(
      manual,
      new RegExp(FIELD_OF_STUDY_SUGGESTION_HINT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );
  });
});

describe("FieldOfStudySelect Others box", () => {
  it("is filled with the transcript's field text when the read mapped to Others", () => {
    const html = renderToStaticMarkup(
      createElement(FieldOfStudySelect, {
        id: null,
        label: null,
        extractedId: "others",
        extractedLabel: "Marine Technology Systems",
        confirmed: false,
        onChange: () => undefined,
      }),
    );
    assert.match(html, /value="Others"/);
    assert.match(html, /value="Marine Technology Systems"/);
    assert.match(html, /manual review/);
  });

  it("never shows the bare Others label as the describe text", () => {
    assert.equal(othersBoxText("Others"), "");
    assert.equal(othersBoxText(null), "");
    assert.equal(othersBoxText(" Software Engineering "), "Software Engineering");
  });
});
