/**
 * Shared field-of-study list. Source of truth: field-of-study.json
 * (kept in sync with Verification-backend/src/lib/field-of-study.json).
 */
import raw from "./field-of-study.json";

export const FIELD_OF_STUDY_ID_FIELD = "fieldOfStudyId";

export type StudyFieldDef = {
  id: string;
  label: string;
  anzscoCodes: readonly string[];
  matchingAnzsco?: readonly string[];
  relatedAnzsco?: readonly string[];
  matchedTitle: string | null;
  aliases: readonly string[];
  business?: boolean;
  nonEngineering?: boolean;
};

export type FieldOfStudyConfig = {
  othersRequiresManualReview: boolean;
  fields: readonly StudyFieldDef[];
};

const config = raw as FieldOfStudyConfig;

export function fieldOfStudyConfig(): FieldOfStudyConfig {
  return config;
}

export function studyFields(): readonly StudyFieldDef[] {
  return config.fields;
}

export function studyFieldById(id: string | null | undefined): StudyFieldDef | null {
  if (!id) return null;
  return config.fields.find((f) => f.id === id) ?? null;
}

export function othersRequiresManualReview(): boolean {
  return config.othersRequiresManualReview !== false;
}

function norm(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const CORE_DROP = new Set(["engineering", "engineer", "engg", "eng", "and"]);

/** Same as the backend: norm() key without engineering words / "and", each token singular. */
export function fieldCoreKey(normalised: string): string {
  return normalised
    .split(" ")
    .filter((t) => t && !CORE_DROP.has(t))
    .map((t) => (t.length > 4 && t.endsWith("s") && !t.endsWith("ss") ? t.slice(0, -1) : t))
    .join(" ");
}

function aliasEntries(): Array<{ field: StudyFieldDef; key: string }> {
  const out: Array<{ field: StudyFieldDef; key: string }> = [];
  for (const field of config.fields) {
    if (field.id === "others") continue;
    out.push({ field, key: norm(field.label) });
    for (const alias of field.aliases) out.push({ field, key: norm(alias) });
  }
  out.sort((a, b) => b.key.length - a.key.length || a.field.id.localeCompare(b.field.id));
  return out;
}

const EXACT_OR_FIELD_ONLY = new Set([
  "management",
  "finance",
  "economics",
  "marketing",
  "accounting",
  "commerce",
  "business",
  "water",
  "naval",
  "marine",
  "industrial",
  "production",
  "manufacturing",
]);

const AWARD_NOISE_TOKEN =
  /^(?:bachelor|master|of|in|and|the|with|honours|honors|hons|degree|engg?|science|technology|tech|studies|b|be|beng|btech|m|meng|mtech|sc|a)$/i;

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Map extracted / legacy free text to a list entry, or null when unclear. */
export function matchStudyFieldText(text: string | null | undefined): StudyFieldDef | null {
  const rawText = (text ?? "").trim();
  if (!rawText) return null;
  const key = norm(rawText);
  if (!key) return null;

  for (const entry of aliasEntries()) {
    if (!entry.key) continue;
    if (key === entry.key) return entry.field;
  }

  const core = fieldCoreKey(key);
  if (core) {
    const droppedEngineering = /\b(?:engineering|engineer|engg|eng)\b/.test(key);
    for (const entry of aliasEntries()) {
      if (droppedEngineering && (entry.field.business || entry.field.nonEngineering)) continue;
      if (fieldCoreKey(entry.key) === core) return entry.field;
    }
  }

  for (const entry of aliasEntries()) {
    if (!entry.key || entry.key.length < 3) continue;
    const multi = entry.key.includes(" ");
    if (multi) {
      if (key.includes(entry.key)) return entry.field;
      continue;
    }
    if (entry.key.length <= 3) {
      const re = new RegExp(`(?:^|\\s)${escapeRe(entry.key)}(?:\\s|$)`);
      if (re.test(key)) return entry.field;
      continue;
    }
    const re = new RegExp(`(?:^|\\s)${escapeRe(entry.key)}(?:\\s|$)`);
    if (!re.test(key)) continue;
    if (EXACT_OR_FIELD_ONLY.has(entry.key) && key !== entry.key) {
      const rest = key
        .replace(new RegExp(`(?:^|\\s)${escapeRe(entry.key)}(?=\\s|$)`, "g"), " ")
        .replace(/\s+/g, " ")
        .trim();
      const tokens = rest.split(" ").filter(Boolean);
      if (!(tokens.length && tokens.every((t) => AWARD_NOISE_TOKEN.test(t)))) continue;
      if (tokens.includes("engineering") || tokens.includes("eng")) continue;
    }
    if (key.includes(entry.key)) return entry.field;
  }
  return null;
}

export function resolveStudyField(input: {
  fieldOfStudyId?: string | null;
  fieldOfStudy?: string | null;
}): { id: string | null; def: StudyFieldDef | null } {
  const idRaw = input.fieldOfStudyId?.trim() || null;
  if (idRaw) {
    const def = studyFieldById(idRaw);
    return { id: def?.id ?? idRaw, def };
  }
  const text = input.fieldOfStudy?.trim() || null;
  if (!text) return { id: null, def: null };
  const matched = matchStudyFieldText(text);
  if (matched) return { id: matched.id, def: matched };
  return { id: "others", def: studyFieldById("others") };
}

export function studyFieldPlainText(id: string | null | undefined, othersText?: string | null): string | null {
  if (!id) return null;
  if (id === "others") {
    const t = othersText?.trim();
    return t || studyFieldById("others")?.label || "Others";
  }
  return studyFieldById(id)?.label ?? (othersText?.trim() || null);
}

/** Filter the list by a typed query (label or alias). */
export function filterStudyFields(query: string): StudyFieldDef[] {
  const q = norm(query);
  if (!q) return [...config.fields];
  return config.fields.filter((f) => {
    if (norm(f.label).includes(q) || f.id.includes(q)) return true;
    return f.aliases.some((a) => norm(a).includes(q));
  });
}
