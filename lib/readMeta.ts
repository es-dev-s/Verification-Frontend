import type { TranscriptReadMeta } from "./types";

/** "parser v8-read-meta · build 740342a"; null when the case has no read record yet. */
export function readMetaFooter(meta: TranscriptReadMeta | null | undefined): string | null {
  const version = meta?.parserVersion?.trim();
  if (!version) return null;
  const parser = /^v/i.test(version) ? version : `v${version}`;
  const build = meta?.gitCommit?.trim();
  return build ? `parser ${parser} · build ${build}` : `parser ${parser}`;
}

/**
 * "Some pages couldn't be read (pages 3 and 4)." from readMeta.pagesFailed
 * (pages still unread after the retry) — the only source of this warning.
 * Null for a full read, a missing record, or any other flag.
 */
export function pagesFailedWarning(meta: Pick<TranscriptReadMeta, "pagesFailed"> | null | undefined): string | null {
  const pages = [...new Set(meta?.pagesFailed ?? [])].filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!pages.length) return null;
  const list = pages.length === 1 ? `page ${pages[0]}` : `pages ${pages.slice(0, -1).join(", ")} and ${pages.at(-1)}`;
  return `Some pages couldn't be read (${list}).`;
}

/**
 * Education "Parsed via …" source. Only readMeta.educationSource === "heuristic"
 * shows the heuristic label — never the fallback / flags fields, which a CV
 * side-read can set. Null (no label) when the read has no readMeta.
 */
export function educationParseSource(result: unknown): "heuristic" | "groq" | null {
  const source = (result as { readMeta?: { educationSource?: string | null } | null } | null)?.readMeta
    ?.educationSource;
  if (!source) return null;
  return source === "heuristic" ? "heuristic" : "groq";
}
