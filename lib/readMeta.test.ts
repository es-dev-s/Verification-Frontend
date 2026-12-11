import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { educationParseSource, pagesFailedWarning, readMetaFooter } from "./readMeta";
import type { TranscriptReadMeta } from "./types";

const meta = (patch: Partial<TranscriptReadMeta> = {}): TranscriptReadMeta => ({
  parserVersion: "v8-read-meta",
  gitCommit: "740342a",
  educationSource: "llm",
  educationRejectReason: null,
  durationSource: null,
  durationRaw: [],
  durationConflicts: [],
  pagesFailed: [],
  cacheHit: false,
  ...patch,
});

describe("pagesFailedWarning (\"Some pages couldn't be read\")", () => {
  it("a full read shows no warning", () => {
    assert.equal(pagesFailedWarning(meta()), null);
    assert.equal(pagesFailedWarning(meta({ pagesFailed: [] })), null);
    assert.equal(pagesFailedWarning(null), null);
    assert.equal(pagesFailedWarning(undefined), null);
  });

  it("other read flags never raise it", () => {
    assert.equal(
      pagesFailedWarning(meta({ cacheHit: true, educationSource: "heuristic", durationConflicts: [{ a: 1 }] as never })),
      null,
    );
  });

  it("names the pages still unread after the retry", () => {
    assert.equal(pagesFailedWarning(meta({ pagesFailed: [3] })), "Some pages couldn't be read (page 3).");
    assert.equal(pagesFailedWarning(meta({ pagesFailed: [5, 3, 3] })), "Some pages couldn't be read (pages 3 and 5).");
    assert.equal(
      pagesFailedWarning(meta({ pagesFailed: [7, 2, 4] })),
      "Some pages couldn't be read (pages 2, 4 and 7).",
    );
  });
});

describe("readMetaFooter", () => {
  it("shows parser version and build", () => {
    assert.equal(readMetaFooter(meta()), "parser v8-read-meta · build 740342a");
  });

  it("prefixes v when the version has none", () => {
    assert.equal(readMetaFooter(meta({ parserVersion: "8" })), "parser v8 · build 740342a");
  });

  it("is hidden when there is no read record", () => {
    assert.equal(readMetaFooter(null), null);
    assert.equal(readMetaFooter(undefined), null);
  });
});

describe("educationParseSource (Parsed via … label)", () => {
  it("heuristic only when readMeta.educationSource is heuristic", () => {
    assert.equal(educationParseSource({ readMeta: { educationSource: "heuristic" } }), "heuristic");
    assert.equal(educationParseSource({ readMeta: { educationSource: "llm" } }), "groq");
    assert.equal(educationParseSource({ readMeta: { educationSource: "llm-retry" } }), "groq");
  });

  it("ignores fallback / heuristics_fallback flags (a CV side-read can set them)", () => {
    assert.equal(
      educationParseSource({ fallback: true, flags: ["heuristics_fallback"], readMeta: { educationSource: "llm" } }),
      "groq",
    );
    assert.equal(educationParseSource({ fallback: true, flags: ["heuristics_fallback"] }), null);
    assert.equal(educationParseSource(null), null);
  });
});
