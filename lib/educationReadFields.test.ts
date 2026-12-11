import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  FIELD_OF_STUDY_SUGGESTION_HINT,
  FieldOfStudySelect,
  shouldShowFieldOfStudySuggestionHint,
} from "../components/wizard/FieldOfStudySelect";
import {
  fieldSourcesFromEducationRead,
  isAssessorConfirmField,
} from "./educationReadFields";
import {
  AWARD_LEVEL_FIELD,
  FIELD_OF_STUDY_FIELD,
  FIELD_OF_STUDY_ID_FIELD,
} from "./types";

describe("education Read → Field of study auto-fill", () => {
  it("leaves Field of study finalValue null (same confirm pattern as award level)", () => {
    assert.equal(isAssessorConfirmField(FIELD_OF_STUDY_FIELD), true);
    assert.equal(isAssessorConfirmField(FIELD_OF_STUDY_ID_FIELD), true);
    assert.equal(isAssessorConfirmField(AWARD_LEVEL_FIELD), true);
    assert.equal(isAssessorConfirmField("degreeTitle"), false);

    const rows = fieldSourcesFromEducationRead("bachelor", {
      degreeTitle: {
        value: "Bachelor of Electrical Engineering",
        sourceDocumentId: "doc-transcript-1",
      },
      institution: {
        value: "Example University",
        sourceDocumentId: "doc-transcript-1",
      },
      [FIELD_OF_STUDY_FIELD]: {
        value: "Electrical",
        sourceDocumentId: "doc-transcript-1",
      },
      [FIELD_OF_STUDY_ID_FIELD]: {
        value: "electrical",
        sourceDocumentId: "doc-transcript-1",
      },
      [AWARD_LEVEL_FIELD]: {
        value: "bachelor",
        sourceDocumentId: "doc-transcript-1",
      },
    });

    const byField = Object.fromEntries(rows.map((r) => [r.field, r]));
    assert.equal(byField.degreeTitle?.finalValue, "Bachelor of Electrical Engineering");
    assert.equal(byField.degreeTitle?.extractedValue, "Bachelor of Electrical Engineering");
    assert.equal(byField.institution?.finalValue, "Example University");

    assert.equal(byField[FIELD_OF_STUDY_ID_FIELD]?.extractedValue, "electrical");
    assert.equal(byField[FIELD_OF_STUDY_FIELD]?.extractedValue, "Electrical");
    assert.equal(byField[FIELD_OF_STUDY_ID_FIELD]?.finalValue, null);
    assert.equal(byField[FIELD_OF_STUDY_FIELD]?.finalValue, null);
    assert.equal(byField[FIELD_OF_STUDY_ID_FIELD]?.sourceDocumentId, "doc-transcript-1");
    assert.equal(byField[AWARD_LEVEL_FIELD]?.finalValue, null);
  });

  it("real auto-fill path shows the confirm hint (and hides after assessor finalValue)", () => {
    const rows = fieldSourcesFromEducationRead("bachelor", {
      [FIELD_OF_STUDY_FIELD]: {
        value: "Electrical",
        sourceDocumentId: "doc-t",
      },
      [FIELD_OF_STUDY_ID_FIELD]: {
        value: "electrical",
        sourceDocumentId: "doc-t",
      },
    });
    const idRow = rows.find((r) => r.field === FIELD_OF_STUDY_ID_FIELD)!;
    const labelRow = rows.find((r) => r.field === FIELD_OF_STUDY_FIELD)!;
    const source = "from transcript";

    assert.equal(
      shouldShowFieldOfStudySuggestionHint({
        extractedId: idRow.extractedValue,
        extractedLabel: labelRow.extractedValue,
        source,
        confirmed: Boolean(idRow.finalValue ?? labelRow.finalValue),
      }),
      true,
    );

    const markup = renderToStaticMarkup(
      createElement(FieldOfStudySelect, {
        id: idRow.finalValue,
        label: labelRow.finalValue,
        extractedId: idRow.extractedValue,
        extractedLabel: labelRow.extractedValue,
        source,
        confirmed: Boolean(idRow.finalValue ?? labelRow.finalValue),
        onChange: () => undefined,
      }),
    );
    assert.match(
      markup,
      new RegExp(FIELD_OF_STUDY_SUGGESTION_HINT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );
    assert.match(markup, /from transcript/);
    assert.match(markup, /Electrical/);

    const confirmed = renderToStaticMarkup(
      createElement(FieldOfStudySelect, {
        id: "electrical",
        label: "Electrical",
        extractedId: idRow.extractedValue,
        extractedLabel: labelRow.extractedValue,
        source,
        confirmed: true,
        onChange: () => undefined,
      }),
    );
    assert.doesNotMatch(
      confirmed,
      new RegExp(FIELD_OF_STUDY_SUGGESTION_HINT.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    );
  });
});
