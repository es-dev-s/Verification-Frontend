import type {
  CareerEpisode,
  CareerEpisodeEvidence,
  CaseDocument,
  CasePayload,
  CaseReview,
  CaseReviewStatus,
  DocumentType,
  DegreeLevel,
  ProjectSource,
} from "./types";
import { withGatewayRetry } from "./gatewayRetry";

const API_URL = (
  process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001"
).replace(/\/$/, "");

const CLIENT_KEY = "ve_client_id";
const CASE_KEY = "ve_case_id";

/** crypto.randomUUID only exists in secure contexts (https/localhost); fall back elsewhere. */
function randomId(): string {
  const c = typeof crypto !== "undefined" ? crypto : undefined;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  const bytes = new Uint8Array(16);
  if (c && typeof c.getRandomValues === "function") {
    c.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8]! & 0x3f) | 0x80; // RFC 4122 variant
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function getClientId(): string {
  if (typeof window === "undefined") return "server";
  let id = localStorage.getItem(CLIENT_KEY);
  if (!id) {
    id = randomId();
    localStorage.setItem(CLIENT_KEY, id);
  }
  return id;
}

export function getStoredCaseId(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(CASE_KEY);
}

export function setStoredCaseId(id: string): void {
  localStorage.setItem(CASE_KEY, id);
}

export function clearStoredCaseId(): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(CASE_KEY);
}

/** Prefer the server's specific message over Fastify's generic "Internal Server Error". */
export function apiErrorMessage(data: unknown, status: number): string {
  if (!data || typeof data !== "object") return `Request failed (${status})`;
  const row = data as { error?: unknown; message?: unknown };
  const error = typeof row.error === "string" ? row.error.trim() : "";
  const message = typeof row.message === "string" ? row.message.trim() : "";
  const specific = [message, error].find((value) => value && value !== "Internal Server Error");
  return specific || error || message || `Request failed (${status})`;
}

/**
 * `retry`: try again after a proxy 429 / 502 / 503 / 504 or a dropped
 * connection. On by default for GET; reads that are safe to repeat opt in.
 */
async function api<T>(
  path: string,
  init: RequestInit & { retry?: boolean; timeoutMs?: number } = {},
): Promise<T> {
  const { retry, timeoutMs, ...requestInit } = init;
  const headers = new Headers(requestInit.headers);
  headers.set("X-Client-Id", getClientId());
  if (requestInit.body && !(requestInit.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const send = async () => {
    const signal = timeoutMs ? AbortSignal.timeout(timeoutMs) : requestInit.signal;
    try {
      const res = await fetch(`${API_URL}${path}`, {
        ...requestInit,
        headers,
        signal,
        cache: requestInit.cache ?? "no-store",
      });
      const data: unknown = await res.json().catch((err) => {
        if (timeoutMs && res.ok) throw new TypeError("Incomplete server response", { cause: err });
        return {};
      });
      if (res.status === 503 && requestInit.body instanceof FormData && retry) {
        throw new TypeError(apiErrorMessage(data, res.status));
      }
      return { status: res.status, ok: res.ok, data };
    } catch (err) {
      if (timeoutMs && signal?.aborted) {
        throw new TypeError("Request timed out. Check the file status before trying again.");
      }
      throw err;
    }
  };
  const repeatable = retry ?? (!requestInit.method || requestInit.method === "GET");
  const res = repeatable ? await withGatewayRetry(send) : await send();
  if (!res.ok) {
    throw new Error(apiErrorMessage(res.data, res.status));
  }
  return res.data as T;
}

export async function createCase(): Promise<{ id: string }> {
  return api("/cases", { method: "POST", body: "{}" });
}

export async function getCase(caseId: string): Promise<CasePayload> {
  return api(`/cases/${caseId}`, { timeoutMs: 15_000 });
}

export async function setOccupation(
  caseId: string,
  targetOccupation: string,
): Promise<void> {
  await api(`/cases/${caseId}`, {
    method: "PATCH",
    body: JSON.stringify({ targetOccupation }),
  });
}

export async function uploadDocument(
  caseId: string,
  type: DocumentType,
  file: File,
  degreeLevel?: DegreeLevel | null,
): Promise<{ documentId: string; document: CaseDocument }> {
  const form = new FormData();
  form.append("file", file);
  form.append("type", type);
  if (type !== "CV" && degreeLevel) {
    form.append("degreeLevel", degreeLevel);
  }
  const qs = new URLSearchParams({ type });
  if (type !== "CV" && degreeLevel) {
    qs.set("degreeLevel", degreeLevel);
  }
  return api(`/cases/${caseId}/documents?${qs.toString()}`, {
    method: "POST",
    body: form,
    timeoutMs: 60_000,
    // Degree uploads deduplicate by content and slot. CV uploads replace the old CV.
    retry: type !== "CV",
  });
}

export type CareerEpisodeLink = {
  projectSource?: ProjectSource | null;
  experienceRowId?: string | null;
  experienceLabel?: string | null;
} & Partial<CareerEpisodeEvidence>;

/** Upload a career episode / project file (stored only — no OCR or parsing). */
export async function uploadCareerEpisode(
  caseId: string,
  file: File,
  link: CareerEpisodeLink,
): Promise<{ episode: CareerEpisode; episodes: CareerEpisode[] }> {
  const form = new FormData();
  const qs = new URLSearchParams();
  if (link.projectSource) qs.set("projectSource", link.projectSource);
  if (link.experienceRowId) qs.set("experienceRowId", link.experienceRowId);
  if (link.experienceLabel) qs.set("experienceLabel", link.experienceLabel);
  // Evidence ticks go as multipart fields placed before the file so the server sees them.
  for (const key of [
    "hasCalculations",
    "hasDrawingsCad",
    "hasDataTables",
    "hasSiteProductImages",
    "hasStandardsReferenced",
    "hasQuantifiableOutcomes",
  ] as const) {
    if (link[key] !== undefined) form.append(key, link[key] ? "true" : "false");
  }
  form.append("file", file);
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return api(`/cases/${caseId}/career-episodes${suffix}`, {
    method: "POST",
    body: form,
  });
}

export async function listCareerEpisodes(
  caseId: string,
): Promise<{ episodes: CareerEpisode[] }> {
  return api(`/cases/${caseId}/career-episodes`);
}

export async function updateCareerEpisode(
  caseId: string,
  episodeId: string,
  link: CareerEpisodeLink,
): Promise<{ episode: CareerEpisode; episodes: CareerEpisode[] }> {
  return api(`/cases/${caseId}/career-episodes/${episodeId}`, {
    method: "PATCH",
    body: JSON.stringify(link),
  });
}

export async function deleteCareerEpisode(
  caseId: string,
  episodeId: string,
): Promise<{ ok: true; episodes: CareerEpisode[] }> {
  return api(`/cases/${caseId}/career-episodes/${episodeId}`, {
    method: "DELETE",
  });
}

export async function setSelectedDegreeLevels(
  caseId: string,
  selectedDegreeLevels: DegreeLevel[],
): Promise<void> {
  await api(`/cases/${caseId}`, {
    method: "PATCH",
    body: JSON.stringify({ selectedDegreeLevels }),
  });
}

export async function setEngineeringTitledDegree(
  caseId: string,
  engineeringTitledDegree: boolean | null,
): Promise<void> {
  await api(`/cases/${caseId}`, {
    method: "PATCH",
    body: JSON.stringify({ engineeringTitledDegree }),
  });
}

export async function retryDocument(
  caseId: string,
  docId: string,
): Promise<void> {
  await api(`/cases/${caseId}/documents/${docId}/retry`, { method: "POST" });
}

export async function deleteDocument(
  caseId: string,
  docId: string,
): Promise<void> {
  await api(`/cases/${caseId}/documents/${docId}`, { method: "DELETE" });
}

export async function startRead(
  caseId: string,
  section: "education" | "experience",
  degreeLevel?: DegreeLevel | null,
): Promise<{
  jobId: string;
  status: string;
  cached?: boolean;
  degreeLevel?: string;
  result?: unknown;
  error?: string;
}> {
  if (section === "education" && degreeLevel) {
    return api(
      `/cases/${caseId}/read/education/${encodeURIComponent(degreeLevel)}`,
      { method: "POST", retry: true },
    );
  }
  return api(`/cases/${caseId}/read/${section}`, { method: "POST", retry: true });
}

export async function saveDraft(
  caseId: string,
  body: unknown,
): Promise<void> {
  await api(`/cases/${caseId}/draft`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

export async function confirmCase(
  caseId: string,
  body: unknown,
): Promise<CasePayload> {
  return api(`/cases/${caseId}/confirm`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/**
 * Score the saved subjects (never re-extracts transcripts). `rescore` skips
 * the cached result; `manualOccupation` (manual-review cases) saves the
 * assessor-selected occupation id / ANZSCO and scores only it (null clears).
 */
export async function runAssessment(
  caseId: string,
  opts?: {
    rescore?: boolean;
    manualOccupation?: string | null;
    continueOccupation?: string | null;
    durationManualReview?: boolean;
  },
): Promise<import("./types").AssessmentResult> {
  const body: {
    rescore: boolean;
    manualOccupation?: string | null;
    continueOccupation?: string | null;
    durationManualReview?: boolean;
  } = {
    rescore: opts?.rescore ?? false,
  };
  if (opts?.manualOccupation !== undefined) body.manualOccupation = opts.manualOccupation;
  if (opts?.continueOccupation !== undefined) body.continueOccupation = opts.continueOccupation;
  if (opts?.durationManualReview) body.durationManualReview = true;
  return api(`/cases/${caseId}/assess`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

/** Check one ANZSCO on the saved subjects (read-only: nothing is saved). */
export async function checkAssessOccupation(
  caseId: string,
  occupation: string,
): Promise<import("./types").OccupationCheck> {
  return api(`/cases/${caseId}/assess/check`, {
    method: "POST",
    body: JSON.stringify({ occupation }),
  });
}

/** Engineering Manager check with the saved answers (read-only). */
export async function getEngineeringManagerCheck(
  caseId: string,
): Promise<import("./types").EngineeringManagerCheck> {
  return api(`/cases/${caseId}/assess/engineering-manager`);
}

/** Save the Engineering Manager answers and return the check. */
export async function saveEngineeringManagerAnswers(
  caseId: string,
  answers: import("./types").EmAnswers,
): Promise<import("./types").EngineeringManagerCheck> {
  return api(`/cases/${caseId}/assess/engineering-manager`, {
    method: "PUT",
    body: JSON.stringify(answers),
  });
}

/** Occupations an assessor can pick for a manual-review case. */
export async function getAssessOccupations(): Promise<
  import("./types").ManualOccupationOption[]
> {
  return api("/assess/occupations");
}

/** Transcript data summary (no LLM call). Subjects are not included. */
export async function getTranscriptData(
  caseId: string,
): Promise<import("./types").TranscriptDataSummary> {
  return api(`/cases/${caseId}/transcript-data`);
}

/** Read subjects from the transcripts (reuses saved subjects unless force). */
export async function extractTranscriptData(
  caseId: string,
  opts?: { force?: boolean },
): Promise<import("./types").TranscriptDataSummary> {
  return api(`/cases/${caseId}/transcript-data`, {
    method: "POST",
    body: JSON.stringify({ force: opts?.force ?? false }),
    retry: true,
  });
}

/** Save assessor values for one level; null clears a value. */
export async function saveTranscriptOverrides(
  caseId: string,
  body: { degreeLevel: import("./types").DegreeLevel } & Partial<
    import("./types").TranscriptOverrides
  >,
): Promise<import("./types").TranscriptDataSummary> {
  return api(`/cases/${caseId}/transcript-data/overrides`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

/** Lateral entry: answer the question ("answer") or the re-confirmation ("confirm"). */
export async function answerLateralEntry(
  caseId: string,
  question: "answer" | "confirm",
  answer: "yes" | "no",
): Promise<import("./types").TranscriptDataSummary> {
  return api(`/cases/${caseId}/lateral-entry`, {
    method: "PUT",
    body: JSON.stringify({ question, answer }),
  });
}

/** Lateral entry: upload the earlier study's transcript (kept apart from the bachelor's own). */
export async function uploadPriorStudyTranscript(
  caseId: string,
  file: File,
): Promise<{ documentId: string }> {
  const form = new FormData();
  form.append("file", file);
  form.append("type", "TRANSCRIPT");
  form.append("degreeLevel", "bachelor");
  const qs = new URLSearchParams({ type: "TRANSCRIPT", degreeLevel: "bachelor", role: "prior_study" });
  return api(`/cases/${caseId}/documents?${qs.toString()}`, {
    method: "POST",
    body: form,
  });
}

/** Lateral entry: read the earlier study's subjects once its transcript is processed. */
export async function readPriorStudySubjects(
  caseId: string,
): Promise<import("./types").TranscriptDataSummary> {
  return api(`/cases/${caseId}/lateral-entry/prior-subjects`, { method: "POST", retry: true });
}

export async function getAssessment(
  caseId: string,
): Promise<import("./types").AssessmentResult> {
  return api(`/cases/${caseId}/assess`);
}

export async function runRiskAssessment(
  caseId: string,
  body: { anzscoCode: string; title?: string },
): Promise<import("./types").RiskAssessmentResult> {
  return api(`/cases/${caseId}/risk`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export async function getRiskAssessment(
  caseId: string,
): Promise<import("./types").RiskAssessmentResult> {
  return api(`/cases/${caseId}/risk`);
}

export async function patchRiskCompetence(
  caseId: string,
  competence: import("./types").Competence,
): Promise<import("./types").RiskAssessmentResult> {
  return api(`/cases/${caseId}/risk`, {
    method: "PATCH",
    body: JSON.stringify({ competence }),
  });
}

/** Step 7 — saved approve / reject decision (null when still pending). */
export async function getCaseReview(
  caseId: string,
): Promise<{
  review: CaseReview | null;
  businessDegree?: import("./types").BusinessDegreeFlag | null;
  durationUnknown?: import("./types").DurationUnknownFlag | null;
}> {
  return api(`/cases/${caseId}/review`);
}

/** Save or overwrite the Step 7 decision for this case. */
export async function saveCaseReview(
  caseId: string,
  body: { status: CaseReviewStatus; comment: string | null },
): Promise<{ review: CaseReview }> {
  return api(`/cases/${caseId}/review`, {
    method: "PUT",
    body: JSON.stringify(body),
  });
}

/** Clients list for this browser's client id, filtered by Step 6 approval. */
export async function listClients(
  status: import("./types").ClientFilter = "all",
): Promise<import("./types").ClientsResponse> {
  return api(`/clients?status=${encodeURIComponent(status)}`);
}

/** Permanently delete a client (case) and all of its data. */
export async function deleteClientCase(caseId: string): Promise<void> {
  await api(`/cases/${encodeURIComponent(caseId)}`, { method: "DELETE" });
}
