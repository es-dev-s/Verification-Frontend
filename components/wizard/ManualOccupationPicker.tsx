"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { getAssessOccupations } from "@/lib/api";
import type { ManualOccupationOption } from "@/lib/types";
import { studyFields } from "@/lib/fieldOfStudy";
import { BTN_PRIMARY, FOCUS_RING } from "./UploadTile";

const INPUT = `w-full rounded-xl border border-line bg-surface px-3 py-2.5 text-sm text-ink transition focus:border-brand focus:ring-2 focus:ring-brand-ring/40 ${FOCUS_RING}`;

type Current = { anzscoCode: string; title: string; occupationId: string } | null | undefined;

const CHECK_SHORTCUT_FIELDS = [
  { fieldId: "software_engineering", label: "Software Engineer" },
  { fieldId: "biotechnology_biochemical", label: "Biotechnology/Biochemical" },
  { fieldId: "electronics", label: "Electronics" },
  { fieldId: "telecommunications", label: "Telecommunications" },
] as const;

/**
 * Step 4, Gate 1 = manual review: the assessor picks one ANZSCO occupation
 * (code or searchable name) and runs the normal matching for it only.
 * `compact`: compact search/action layout with quick checks; used by the
 * always-on "Check an ANZSCO" popup.
 */
export function ManualOccupationPicker({
  current,
  busy,
  onRun,
  compact = false,
  actionLabel = "Run matching",
  includeCheckOnly = false,
}: {
  current: Current;
  busy?: boolean;
  onRun: (occupationId: string) => void;
  compact?: boolean;
  actionLabel?: string;
  /** List check-only occupations (Engineering Manager); off for manual-review matching. */
  includeCheckOnly?: boolean;
}) {
  const listId = useId();
  const [options, setOptions] = useState<ManualOccupationOption[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [code, setCode] = useState(current?.anzscoCode ?? "");
  const [query, setQuery] = useState(current?.title ?? "");
  const [pickedId, setPickedId] = useState<string | null>(current?.occupationId ?? null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    let alive = true;
    getAssessOccupations()
      .then((list) => {
        if (alive) setOptions(includeCheckOnly ? list : list.filter((o) => o.flow !== "engineering_manager"));
      })
      .catch(() => {
        if (alive) setLoadError("Could not load the occupation list.");
      });
    return () => {
      alive = false;
    };
  }, [includeCheckOnly]);

  const picked = useMemo(
    () => options?.find((o) => o.occupationId === pickedId && o.available) ?? null,
    [options, pickedId],
  );

  // Message for the typed code (no rubric / more than one occupation).
  const codeMessage = useMemo(() => {
    const c = code.replace(/\s+/g, "");
    if (!options || picked || !/^\d{6}$/.test(c)) return null;
    const hits = options.filter((o) => o.anzscoCode === c);
    if (!hits.length) return `No rubric for ANZSCO ${c}. Matching is not available for this code.`;
    const usable = hits.filter((o) => o.available);
    if (!usable.length) return `ANZSCO ${c} (${hits[0]!.title}): ${hits[0]!.unavailableReason ?? "no rubric."}`;
    if (usable.length > 1) return `More than one occupation uses ANZSCO ${c}. Pick one from the list.`;
    return null;
  }, [code, options, picked]);

  const filtered = useMemo(() => {
    if (!options) return [];
    const q = query.trim().toLowerCase();
    const c = code.replace(/\s+/g, "");
    return options.filter((o) => {
      if (picked) return true;
      if (/^\d{6}$/.test(c) && o.anzscoCode !== c && !q) return false;
      if (!q) return true;
      if (o.title.toLowerCase().includes(q) || o.anzscoCode.includes(q)) return true;
      const optionCode = o.anzscoCode.replace(/\s+/g, "");
      return studyFields().some((field) => {
        const codes = field.matchingAnzsco ?? field.anzscoCodes;
        if (!codes.includes(optionCode)) return false;
        return [field.label, ...field.aliases].some((term) =>
          term.toLowerCase().includes(q),
        );
      });
    });
  }, [options, query, code, picked]);

  const checkShortcuts = useMemo(() => {
    if (!options) return [];
    return CHECK_SHORTCUT_FIELDS.flatMap(({ fieldId, label }) => {
      const field = studyFields().find((item) => item.id === fieldId);
      if (!field) return [];
      const codes = field.matchingAnzsco ?? field.anzscoCodes;
      const option = options.find((item) => codes.includes(item.anzscoCode) && item.available);
      return option ? [{ label, option, field }] : [];
    });
  }, [options]);

  const checkDropdownItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    const aliases = compact
      ? checkShortcuts.filter(({ label, field }) => {
          if (!q) return true;
          return [label, field.label, ...field.aliases].some((term) =>
            term.toLowerCase().includes(q),
          );
        })
      : [];
    const replacedIds = new Set(aliases.map(({ option }) => option.occupationId));
    return [
      ...aliases.map(({ label, option }) => ({
        key: `alias-${option.anzscoCode}-${label}`,
        label,
        option,
      })),
      ...filtered
        .filter((option) => !replacedIds.has(option.occupationId))
        .map((option) => ({
          key: `occupation-${option.anzscoCode}-${option.occupationId ?? option.title}`,
          label: option.title,
          option,
        })),
    ];
  }, [compact, checkShortcuts, filtered, query]);

  function choose(o: ManualOccupationOption) {
    setCode(o.anzscoCode);
    setQuery(o.title);
    setPickedId(o.available ? o.occupationId : null);
    setOpen(false);
  }

  function onCodeChange(value: string) {
    const c = value.replace(/[^\d]/g, "").slice(0, 6);
    setCode(c);
    setPickedId(null);
    const usable = options?.filter((o) => o.anzscoCode === c && o.available) ?? [];
    if (c.length === 6 && usable.length === 1) {
      setQuery(usable[0]!.title);
      setPickedId(usable[0]!.occupationId);
    } else if (c.length === 6) {
      const any = options?.find((o) => o.anzscoCode === c);
      setQuery(usable.length > 1 ? "" : (any?.title ?? ""));
      if (usable.length > 1) setOpen(true);
    } else {
      setQuery("");
    }
  }

  const message = loadError ?? codeMessage;

  if (compact) {
    return (
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 gap-2">
          <div className="relative min-w-0 flex-1">
            <input
              className={INPUT}
              role="combobox"
              aria-label="ANZSCO code or occupation"
              aria-expanded={open}
              aria-controls={listId}
              placeholder={options ? "Search ANZSCO code or occupation" : "Loading occupations…"}
              value={query}
              disabled={!options}
              onFocus={() => setOpen(true)}
              onBlur={() => setOpen(false)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !busy) {
                  const usable = filtered.filter((o) => o.available && o.occupationId);
                  const target = picked ?? (usable.length === 1 ? usable[0]! : null);
                  if (target?.occupationId) {
                    if (!picked) choose(target);
                    onRun(target.occupationId);
                  }
                }
                if (e.key === "Escape") setOpen(false);
              }}
              onChange={(e) => {
                setQuery(e.target.value);
                setPickedId(null);
                setCode("");
                setOpen(true);
              }}
            />
            {open && options ? (
              <ul
                id={listId}
                role="listbox"
                className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-line bg-surface py-1 shadow-[0_8px_24px_rgba(36,31,42,0.12)]"
              >
                {checkDropdownItems.length ? (
                  checkDropdownItems.map(({ key, label, option }) => (
                    <li
                      key={key}
                      role="option"
                      aria-selected={option.occupationId !== null && option.occupationId === pickedId}
                      aria-disabled={!option.available}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        choose(option);
                      }}
                      className={`flex cursor-pointer items-baseline justify-between gap-3 px-3 py-2 text-sm hover:bg-brand-soft/50 ${
                        option.available ? "text-ink" : "text-ink-faint"
                      }`}
                    >
                      <span className="min-w-0 truncate">
                        <span className="font-mono tabular-nums text-ink-muted">{option.anzscoCode}</span>
                        <span className="ml-2">{label}</span>
                      </span>
                      {!option.available ? <span className="shrink-0 text-xs">No rubric</span> : null}
                    </li>
                  ))
                ) : (
                  <li className="px-3 py-2 text-sm text-ink-muted">No matching occupation</li>
                )}
              </ul>
            ) : null}
          </div>
          <button
            type="button"
            className={BTN_PRIMARY}
            disabled={!picked || busy}
            onClick={() => picked?.occupationId && onRun(picked.occupationId)}
          >
            {busy ? "Checking…" : actionLabel}
          </button>
        </div>
        {message ? (
          <p className="mt-2 text-sm leading-snug text-[var(--warning-ink)]">{message}</p>
        ) : null}
      </div>
    );
  }

  return (
    <section
      aria-label="Assessor-selected occupation"
      className="rounded-xl border border-line bg-card px-5 py-4"
    >
      <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-ink-muted">
        Assessor-selected occupation
      </p>
      <p className="mt-1 text-sm leading-snug text-ink-muted">
        Gate 1 needs manual review. Pick the ANZSCO occupation to match the saved subjects
        against.
      </p>
      <div className="mt-3 flex min-w-0 items-end gap-2">
        <div className="relative min-w-0 flex-1">
          <label className="block">
            <span className="mb-1.5 block text-sm font-medium text-ink">ANZSCO</span>
            <input
              className={INPUT}
              role="combobox"
              aria-label="ANZSCO code or occupation"
              aria-expanded={open}
              aria-controls={listId}
              placeholder={options ? "Search ANZSCO code or occupation" : "Loading occupations…"}
              value={query}
              disabled={!options}
              onFocus={() => setOpen(true)}
              onBlur={() => setOpen(false)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !busy) {
                  const usable = filtered.filter((o) => o.available && o.occupationId);
                  const target = picked ?? (usable.length === 1 ? usable[0]! : null);
                  if (target?.occupationId) {
                    if (!picked) choose(target);
                    onRun(target.occupationId);
                  }
                }
                if (e.key === "Escape") setOpen(false);
              }}
              onChange={(e) => {
                const value = e.target.value;
                const digits = value.replace(/[^\d]/g, "");
                if (digits.length === 6 && digits === value.replace(/\s+/g, "")) {
                  onCodeChange(digits);
                } else {
                  setQuery(value);
                  setPickedId(null);
                  setCode("");
                }
                setOpen(true);
              }}
            />
          </label>
          {open && options ? (
            <ul
              id={listId}
              role="listbox"
              className="absolute z-20 mt-1 max-h-64 w-full overflow-y-auto rounded-xl border border-line bg-surface py-1 shadow-[0_8px_24px_rgba(36,31,42,0.12)]"
            >
              {filtered.length ? (
                filtered.map((o) => (
                  <li
                    key={`${o.anzscoCode}-${o.occupationId ?? o.title}`}
                    role="option"
                    aria-selected={o.occupationId !== null && o.occupationId === pickedId}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      choose(o);
                    }}
                    className={`flex cursor-pointer items-baseline justify-between gap-3 px-3 py-2 text-sm hover:bg-brand-soft/50 ${
                      o.available ? "text-ink" : "text-ink-faint"
                    }`}
                  >
                    <span className="min-w-0 truncate">
                      <span className="font-mono tabular-nums text-ink-muted">{o.anzscoCode}</span>
                      <span className="ml-2">{o.title}</span>
                    </span>
                    {!o.available ? (
                      <span className="shrink-0 text-[11px]">No rubric</span>
                    ) : null}
                  </li>
                ))
              ) : (
                <li className="px-3 py-2 text-sm text-ink-muted">No matching occupation</li>
              )}
            </ul>
          ) : null}
        </div>
        <button
          type="button"
          className={BTN_PRIMARY}
          disabled={!picked || busy}
          onClick={() => picked?.occupationId && onRun(picked.occupationId)}
        >
          {actionLabel}
        </button>
      </div>
      {message ? (
        <p className="mt-2 text-sm leading-snug text-[var(--warning-ink)]">{message}</p>
      ) : null}
    </section>
  );
}
