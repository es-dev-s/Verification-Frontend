import assert from "node:assert/strict";
import { it } from "node:test";
import { uploadDocument } from "./api";

it("retries an interrupted transcript with the same file and a fresh timeout", async (t) => {
  const file = new File(["test"], "scan.png");
  const signals: AbortSignal[] = [];
  t.mock.method(globalThis, "fetch", async (_url: string, init: RequestInit) => {
    assert.equal((init.body as FormData).get("file"), file);
    assert.ok(init.signal);
    signals.push(init.signal);
    if (signals.length === 1) throw new TypeError("connection dropped");
    return Response.json({ documentId: "doc", document: { id: "doc", status: "QUEUED" } });
  });
  const result = await uploadDocument("case", "TRANSCRIPT", file, "bachelor");
  assert.equal(result.document.status, "QUEUED");
  assert.equal(signals.length, 2);
  assert.notEqual(signals[0], signals[1]);
});

it("retries a transcript when the backend cannot queue it on the first attempt", async (t) => {
  let attempts = 0;
  t.mock.method(globalThis, "fetch", async () => {
    if (++attempts === 1) return Response.json({ error: "Queue unavailable" }, { status: 503 });
    return Response.json({ documentId: "same", document: { id: "same", status: "QUEUED" } });
  });
  const result = await uploadDocument("case", "TRANSCRIPT", new File(["scan"], "scan.png"), "bachelor");
  assert.equal(result.documentId, "same");
  assert.equal(attempts, 2);
});

it("does not replay a timed-out CV replacement", async (t) => {
  t.mock.method(AbortSignal, "timeout", () => AbortSignal.abort());
  const fetchMock = t.mock.method(globalThis, "fetch", async () => {
    throw new DOMException("timeout", "TimeoutError");
  });
  await assert.rejects(uploadDocument("case", "CV", new File(["cv"], "cv.pdf")), /timed out/);
  assert.equal(fetchMock.mock.callCount(), 1);
});
