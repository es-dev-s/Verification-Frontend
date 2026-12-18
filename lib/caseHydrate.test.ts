import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildDraftBody,
  hydrateCase,
  isMissingCaseError,
  missingCaseMessage,
  planHomeBoot,
  resolveDraftDegreeLevel,
  runHomeBoot,
  startHomeBoot,
  wizardStepFromCase,
} from "./caseHydrate";
import type { CaseDocument, CasePayload, DegreeLevel, FieldSource } from "./types";
import { manualReviewReason } from "./wizard";

function doc(partial: Partial<CaseDocument> & Pick<CaseDocument, "id">): CaseDocument {
  return {
    caseId: "case-1",
    type: "TRANSCRIPT",
    degreeLevel: "bachelor",
    originalName: "transcript.pdf",
    format: "PDF",
    sha256: "abc",
    status: "DONE",
    error: null,
    extractionMethod: null,
    ocrConfidence: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
    ...partial,
  };
}

function source(partial: Partial<FieldSource> & Pick<FieldSource, "field">): FieldSource {
  return {
    id: partial.field,
    sourceDocumentId: "doc-1",
    extractedValue: "Bachelor of Engineering",
    finalValue: null,
    confidence: 0.9,
    alternatives: [],
    degreeLevel: "bachelor",
    ...partial,
  };
}

function payload(partial: Partial<CasePayload> = {}): CasePayload {
  return {
    id: "case-1",
    clientId: "client-1",
    targetOccupation: null,
    status: "DRAFT",
    selectedDegreeLevels: ["bachelor"],
    engineeringTitledDegree: true,
    documents: [doc({ id: "doc-1" })],
    bachelors: null,
    qualifications: [
      {
        id: "q1",
        degreeLevel: "bachelor",
        degreeTitle: "Bachelor of Engineering",
        institution: "Example University",
        country: "Australia",
      },
    ],
    experienceRows: [
      {
        id: "exp-1",
        employer: "Acme",
        title: "Engineer",
        start: "2020",
        end: "2024",
        domainSuggested: true,
        domainFinal: true,
      },
    ],
    fieldSources: [source({ field: "degreeTitle", finalValue: "Bachelor of Engineering" })],
    readJobs: [],
    ...partial,
  };
}

describe("planHomeBoot", () => {
  it("loads the case in the query and does not plan a create", () => {
    assert.deepEqual(planHomeBoot("?case=case-1"), { action: "load", caseId: "case-1" });
    assert.deepEqual(planHomeBoot("case=case-1"), { action: "load", caseId: "case-1" });
    assert.deepEqual(planHomeBoot("?case=case-1&step=7"), {
      action: "load",
      caseId: "case-1",
      initialStep: 7,
    });
  });

  it("creates a case only when no case id is present", () => {
    assert.deepEqual(planHomeBoot(""), { action: "create" });
    assert.deepEqual(planHomeBoot("?other=1"), { action: "create" });
  });
});

describe("runHomeBoot", () => {
  it("fetches the saved case and never creates one when ?case= is set", async () => {
    let created = 0;
    const result = await runHomeBoot(
      { action: "load", caseId: "case-1" },
      {
        getCase: async () => payload({ draftJson: { wizardStep: 4 } }),
        createCase: async () => {
          created += 1;
          return { id: "new" };
        },
        getRisk: async () => null,
        getTranscript: async () => null,
      },
    );
    assert.equal(created, 0);
    assert.equal(result.kind, "ready");
    if (result.kind !== "ready") return;
    assert.equal(result.created, false);
    assert.equal(result.caseId, "case-1");
    assert.equal(result.payload.documents[0]?.originalName, "transcript.pdf");
  });

  it("reports a missing case instead of creating a replacement", async () => {
    let created = 0;
    const result = await runHomeBoot(
      { action: "load", caseId: "missing" },
      {
        getCase: async () => {
          throw new Error("Case not found");
        },
        createCase: async () => {
          created += 1;
          return { id: "new" };
        },
      },
    );
    assert.equal(created, 0);
    assert.equal(result.kind, "missing");
    if (result.kind !== "missing") return;
    assert.equal(result.message, missingCaseMessage("missing"));
    assert.match(result.message, /No saved case was found/);
  });

  it("creates at most one case when boot starts twice", async () => {
    let created = 0;
    const deps = {
      createCase: async () => {
        created += 1;
        await new Promise((resolve) => setTimeout(resolve, 10));
        return { id: "case-new" };
      },
      getCase: async (id: string) => payload({ id, documents: [], qualifications: [], experienceRows: [], fieldSources: [] }),
    };
    const slot: Parameters<typeof startHomeBoot>[0] = { current: null };
    const plan = planHomeBoot("");
    const [a, b] = await Promise.all([
      startHomeBoot(slot, plan, deps),
      startHomeBoot(slot, plan, deps),
    ]);
    assert.equal(created, 1);
    assert.equal(a.kind, "ready");
    assert.equal(b.kind, "ready");
    if (a.kind === "ready" && b.kind === "ready") {
      assert.equal(a.caseId, "case-new");
      assert.equal(b.caseId, "case-new");
    }
  });
});

describe("hydrateCase", () => {
  it("reopens flagged cases at Final Client Verification even with a saved risk step", () => {
    const cases = [
      { gate1: { result: "manual_review", reason: "Credit Transfer (CT)" } },
      { workflowRouting: { kind: "manual_review", code: "below_min_confidence", minConfidence: 50, allowRisk: true, message: "Risk can still run." } },
      { workflowRouting: { kind: "manual_intervention", code: "closed_track", message: "The chosen track is closed." } },
    ] as CasePayload["assessment"][];
    for (const assessment of cases) {
      const hydrated = hydrateCase(payload({ assessment, draftJson: { wizardStep: 5 } }), { hasRisk: true });
      assert.equal(hydrated.wizardStep, 7);
      assert.ok(manualReviewReason(assessment));
    }
    assert.match(manualReviewReason(cases[1]) ?? "", /minimum confidence of 50%/);
    assert.equal(manualReviewReason({ gate1: { result: "not_eligible" } } as CasePayload["assessment"]), null);
  });
  it("restores files, extracted fields, answers, and the saved step", () => {
    const row = payload({
      draftJson: {
        wizardStep: 5,
        engineeringTitledDegree: false,
        qualifications: [
          {
            degreeLevel: "bachelor",
            degreeTitle: "Bachelor of Civil Engineering",
            institution: "Example University",
            country: "Australia",
          },
        ],
        experienceRows: [
          {
            id: "exp-1",
            employer: "Acme",
            title: "Site Engineer",
            start: "2020",
            end: "2024",
            domainSuggested: true,
            domainFinal: false,
          },
        ],
        fieldFinalEntries: [
          { field: "degreeTitle", degreeLevel: "bachelor", finalValue: "Bachelor of Civil Engineering" },
        ],
      },
    });
    const hydrated = hydrateCase(row);
    assert.equal(hydrated.wizardStep, 5);
    assert.equal(hydrated.engineeringTitledDegree, false);
    assert.equal(hydrated.qualifications.bachelor?.degreeTitle, "Bachelor of Civil Engineering");
    assert.equal(hydrated.experience[0]?.title, "Site Engineer");
    assert.equal(hydrated.experience[0]?.domainFinal, false);
    assert.equal(hydrated.fieldSources[0]?.finalValue, "Bachelor of Civil Engineering");
    assert.equal(hydrated.fieldSources[0]?.extractedValue, "Bachelor of Engineering");
    assert.deepEqual(hydrated.selectedLevels, ["bachelor"]);
  });

  it("infers the step when the draft has none", () => {
    assert.equal(
      wizardStepFromCase({ hasAssessment: true, hasDocuments: true, hasQualifications: true }),
      4,
    );
    const hydrated = hydrateCase(payload({ assessment: { anzscoCode: "233211" } as CasePayload["assessment"] }));
    assert.equal(hydrated.wizardStep, 4);
  });

  it("keeps an invalid draft degree level off the form and uses the extracted level", () => {
    const row = payload({
      draftJson: {
        qualifications: [
          {
            degreeLevel: "associate_degree",
            degreeTitle: "Edited title",
            institution: "Example University",
            country: "Australia",
          },
        ],
        fieldFinalEntries: [
          { field: "degreeTitle", degreeLevel: "associate_degree", finalValue: "Edited title" },
        ],
      },
    });
    const hydrated = hydrateCase(row);
    assert.equal(hydrated.qualifications.bachelor?.degreeTitle, "Edited title");
    assert.equal("associate_degree" in hydrated.qualifications, false);
    assert.equal(hydrated.fieldSources[0]?.degreeLevel, "bachelor");
    assert.equal(hydrated.fieldSources[0]?.finalValue, "Edited title");
  });
});

describe("buildDraftBody degreeLevel", () => {
  it("sends the extracted level when the draft level is invalid", () => {
    const body = buildDraftBody(
      ["bachelor"],
      { bachelor: { degreeTitle: "Edited title", institution: "Example University", country: "Australia" } },
      [],
      [
        source({
          field: "degreeTitle",
          degreeLevel: "associate_degree" as DegreeLevel,
          finalValue: "Edited title",
        }),
      ],
      true,
      { documents: [doc({ id: "doc-1", degreeLevel: "bachelor" })], wizardStep: 3 },
    );
    assert.deepEqual(
      body.fieldFinalEntries.map((entry) => entry.degreeLevel),
      ["bachelor"],
    );
    assert.equal(body.qualifications[0]?.degreeLevel, "bachelor");
    assert.equal(JSON.stringify(body).includes("associate_degree"), false);
    assert.equal(body.wizardStep, 3);
  });

  it("replaces a stale level that is no longer selected", () => {
    assert.equal(
      resolveDraftDegreeLevel({
        draftLevel: "master",
        extractedLevel: "bachelor",
        selectedLevels: ["bachelor"],
      }),
      "bachelor",
    );
    const body = buildDraftBody(
      ["bachelor"],
      { bachelor: { degreeTitle: "BE", institution: "", country: "" } },
      [],
      [source({ field: "institution", degreeLevel: "master", finalValue: "Example University" })],
      null,
      { documents: [doc({ id: "doc-1", degreeLevel: "bachelor" })] },
    );
    assert.equal(body.fieldFinalEntries[0]?.degreeLevel, "bachelor");
    assert.equal(body.fieldFinalEntries[0]?.finalValue, "Example University");
  });
});

describe("isMissingCaseError", () => {
  it("recognises a not-found response", () => {
    assert.equal(isMissingCaseError(new Error("Case not found")), true);
    assert.equal(isMissingCaseError(new Error("Request failed (404)")), true);
    assert.equal(isMissingCaseError(new Error("network down")), false);
  });
});
