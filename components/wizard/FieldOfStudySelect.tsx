"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  filterStudyFields,
  matchStudyFieldText,
  othersRequiresManualReview,
  studyFieldPlainText,
  type StudyFieldDef,
} from "@/lib/fieldOfStudy";
import { FOCUS_RING } from "./UploadTile";

const INPUT = `w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink transition focus:border-brand focus:ring-2 focus:ring-brand-ring/40 ${FOCUS_RING}`;

export type FieldOfStudyValue = {
  id: string | null;
  label: string | null;
};

/** Hint copy under the combobox when a transcript suggestion is waiting. */
export const FIELD_OF_STUDY_SUGGESTION_HINT =
  "Suggested from transcript – please confirm";

/**
 * Display-only: show the transcript suggestion hint until the assessor
 * confirms or changes the value. Never when the field was picked manually
 * (no extracted suggestion).
 */
export function shouldShowFieldOfStudySuggestionHint(input: {
  extractedId?: string | null;
  extractedLabel?: string | null;
  /** Same source string Degree title / Institution use (e.g. "from transcript"). */
  source?: string | null;
  confirmed?: boolean;
}): boolean {
  if (input.confirmed) return false;
  if (input.source?.trim()) return true;
  return Boolean(input.extractedId?.trim() || input.extractedLabel?.trim());
}

/** Others free-text box value: the stored field text, never the bare "Others" label. */
export function othersBoxText(label: string | null | undefined): string {
  const t = (label ?? "").trim();
  return t && t !== "Others" ? t : "";
}

/**
 * Searchable field-of-study dropdown. Pre-selects a transcript suggestion
 * with a confirm hint; "Others" reveals a free-text box holding the
 * transcript's field text when the read found one.
 */
export function FieldOfStudySelect({
  id,
  label,
  extractedId,
  extractedLabel,
  source,
  confirmed,
  onChange,
}: {
  id: string | null;
  label: string | null;
  /** Suggested id from transcript extract (not yet confirmed). */
  extractedId?: string | null;
  extractedLabel?: string | null;
  /** Same "from transcript" / "from certificate" label as Degree title. */
  source?: string | null;
  /** True when finalValue is set (assessor confirmed or legacy). */
  confirmed?: boolean;
  onChange: (next: FieldOfStudyValue) => void;
}) {
  const listId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const displayId = confirmed ? id : (id ?? extractedId ?? null);
  const displayLabel = confirmed
    ? (label ?? studyFieldPlainText(displayId) ?? "")
    : (label ?? extractedLabel ?? studyFieldPlainText(displayId) ?? "");
  const [query, setQuery] = useState(displayId === "others" ? "Others" : displayLabel);
  const [open, setOpen] = useState(false);
  const [othersText, setOthersText] = useState(displayId === "others" ? othersBoxText(displayLabel) : "");

  useEffect(() => {
    if (displayId === "others") {
      setQuery("Others");
      // The field printed on the transcript (or the assessor's typed text) fills the Others box.
      setOthersText(othersBoxText(displayLabel));
      return;
    }
    setQuery(displayLabel);
  }, [displayId, displayLabel, confirmed, label]);

  useEffect(() => {
    function onDoc(e: MouseEvent) {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const filtered = useMemo(() => filterStudyFields(query), [query]);
  const showSuggestionHint = shouldShowFieldOfStudySuggestionHint({
    extractedId,
    extractedLabel,
    source,
    confirmed,
  });
  const isOthers = displayId === "others";

  function choose(field: StudyFieldDef) {
    setOpen(false);
    if (field.id === "others") {
      setQuery("Others");
      setOthersText("");
      onChange({ id: "others", label: "Others" });
      return;
    }
    setQuery(field.label);
    onChange({ id: field.id, label: field.label });
  }

  function onQueryChange(value: string) {
    setQuery(value);
    setOpen(true);
    const hit = matchStudyFieldText(value);
    if (hit && hit.id !== "others" && value.trim().toLowerCase() === hit.label.toLowerCase()) {
      onChange({ id: hit.id, label: hit.label });
    }
  }

  return (
    <div ref={rootRef} className="relative">
      <label className="block">
        <span className="mb-1.5 flex items-center gap-2 text-sm font-medium text-ink">
          Field of study
          {source ? <span className="text-xs font-normal text-ink-muted">{source}</span> : null}
        </span>
        <input
          className={INPUT}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          placeholder="Type to filter…"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          onFocus={() => setOpen(true)}
        />
      </label>
      {showSuggestionHint ? (
        <p className="mt-1 block text-xs text-ink-muted">{FIELD_OF_STUDY_SUGGESTION_HINT}</p>
      ) : null}
      {open ? (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-56 w-full overflow-auto rounded-xl border border-line bg-surface py-1 shadow-[0_8px_24px_rgba(36,31,42,0.12)]"
        >
          {filtered.length ? (
            filtered.map((f) => {
              const active = f.id === displayId;
              return (
                <li key={f.id}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={`flex w-full px-3 py-2 text-left text-sm ${
                      active ? "bg-brand-soft font-medium text-brand" : "text-ink hover:bg-surface-subtle"
                    }`}
                    onClick={() => choose(f)}
                  >
                    {f.label}
                  </button>
                </li>
              );
            })
          ) : (
            <li className="px-3 py-2 text-sm text-ink-muted">No matches</li>
          )}
        </ul>
      ) : null}
      {isOthers ? (
        <label className="mt-2 block">
          <span className="mb-1.5 block text-xs font-medium text-ink-muted">Describe the field</span>
          <input
            className={INPUT}
            value={othersText}
            placeholder="e.g. Software Engineering"
            onChange={(e) => {
              const text = e.target.value;
              setOthersText(text);
              setQuery("Others");
              onChange({ id: "others", label: text.trim() || "Others" });
            }}
          />
          {othersRequiresManualReview() ? (
            <p className="mt-1.5 rounded-lg bg-[#fff7ed] px-2.5 py-1.5 text-xs text-[#b45309] ring-1 ring-[#fdba74]/60">
              Others is not on the standard list — this case will go to manual review.
            </p>
          ) : null}
        </label>
      ) : null}
    </div>
  );
}
