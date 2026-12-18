import assert from "node:assert/strict";
import { it } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { AssessmentResult } from "../../lib/types";
import { Step6Approval } from "./Step6Approval";

it("includes the manual-review statement and reason in the final verification report", () => {
  const assessment = { gate1: { result: "manual_review", reason: "The Advanced Diploma records Credit Transfer." } } as AssessmentResult;
  const html = renderToStaticMarkup(createElement(Step6Approval, {
    caseId: "case-1",
    assessment,
    onBack: () => {},
  }));

  assert.match(html, /Final Client Verification/);
  assert.match(html, /Final verification report/);
  assert.match(html, /Manual review was suggested for this client\./);
  assert.match(html, /The Advanced Diploma records Credit Transfer\./);
  assert.doesNotMatch(html, /Print report/);
});

it("does not add a manual-review statement to an ordinary final verification", () => {
  const html = renderToStaticMarkup(createElement(Step6Approval, {
    caseId: "case-2",
    assessment: null,
    onBack: () => {},
  }));

  assert.doesNotMatch(html, /Manual review was suggested for this client/);
  assert.match(html, /Save decision/);
});
