"use client";

import { ET_DUAL_SCORE_LINE_CLASS, type EtDualScoreNote } from "@/lib/occupationScoreDisplay";

/** Dual card/own % line with a plain-English hover/focus info popup. */
export function EtDualScoreLine({ note }: { note: EtDualScoreNote }) {
  return (
    <p className={ET_DUAL_SCORE_LINE_CLASS}>
      <span className="relative inline-flex shrink-0">
        <button
          type="button"
          className="peer group inline-flex h-[18px] w-[18px] items-center justify-center rounded-full border border-line-strong bg-surface text-[11px] font-semibold leading-none text-ink-muted hover:border-ink-muted hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand"
          aria-label={note.basedOnHint}
        >
          i
        </button>
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-[calc(100%+6px)] left-0 z-20 hidden w-64 rounded-lg border border-line bg-card px-2.5 py-2 text-left text-[11px] font-normal leading-snug text-ink shadow-md peer-hover:block peer-focus-visible:block"
        >
          {note.basedOnHint}
        </span>
      </span>
      <span>{note.line}</span>
    </p>
  );
}
