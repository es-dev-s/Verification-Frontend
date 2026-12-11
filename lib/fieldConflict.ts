/**
 * A field conflicts when another document printed a different value. A
 * labelled alternative (e.g. "same institution, abbreviated") is the same
 * value written another way and is not a conflict.
 */
export function hasFieldConflict(
  alternatives: ReadonlyArray<{ label?: string | null }> | null | undefined,
): boolean {
  return (alternatives ?? []).some((alt) => !alt.label);
}

/** Tooltip when programme duration is uncertain and no assessor value is saved. */
export const DURATION_UNCERTAIN_CONTINUE_HINT =
  "Enter the programme duration first – manual review required";

/**
 * "Send to manual review" is offered only when duration is the thing blocking
 * Continue. Other blockers (no subjects, lateral entry, missing title) stay.
 */
export function canSendDurationToManualReview(input: {
  durationOk?: boolean | null;
  hasTranscriptData: boolean;
  loading: boolean;
  lateralOpen: boolean;
  subjectCount: number | null | undefined;
  qualificationDetailsOk?: boolean | null;
}): boolean {
  return (
    input.durationOk === false &&
    input.hasTranscriptData &&
    !input.loading &&
    !input.lateralOpen &&
    Boolean(input.subjectCount) &&
    input.qualificationDetailsOk !== false
  );
}

/** Shown when Read left Degree title empty (heuristic / Groq miss). */
export const MISSING_DEGREE_TITLE_HINT =
  "We couldn't read the degree title. Please enter it or re-read.";

/** Blocks Next / Continue when title or field of study is missing. */
export const MISSING_QUALIFICATION_DETAILS_HINT =
  "Enter the degree title and field of study before continuing";

/** True when the title is missing or only a bare level ("Bachelor's"). */
export function isMissingDegreeTitle(title: string | null | undefined): boolean {
  const s = String(title ?? "").trim().replace(/\.+$/, "");
  if (!s || s === "—") return true;
  return /^(?:bachelor'?s?|master'?s?|doctorate|doctoral|phd|ph\.?d\.?|honours?|graduate\s+diploma|advanced\s+diploma|associate(?:\s+degree)?|diploma|certificate)(?:\s+degree)?$/i.test(
    s,
  );
}

export function isMissingFieldOfStudy(
  fieldId: string | null | undefined,
  fieldLabel: string | null | undefined,
): boolean {
  return !String(fieldId ?? "").trim() && !String(fieldLabel ?? "").trim();
}

/** Every selected level has a real degree title and a field of study. */
export function qualificationDetailsOk(
  levels: readonly string[],
  titleOf: (level: string) => string | null | undefined,
  fieldOf: (level: string) => {
    id?: string | null;
    label?: string | null;
  },
): boolean {
  if (!levels.length) return true;
  return levels.every((level) => {
    if (isMissingDegreeTitle(titleOf(level))) return false;
    const field = fieldOf(level);
    return !isMissingFieldOfStudy(field.id, field.label);
  });
}

/** Why Verify details cannot continue to the assessment, or null when it can. */
export function continueBlockReason(input: {
  hasTranscriptData: boolean;
  loading: boolean;
  lateralOpen: boolean;
  /** When lateralOpen is true, show the real missing item (ask vs upload). */
  lateralReason?: string | null;
  subjectCount: number | null | undefined;
  /** False when any selected qualification still needs a study duration. */
  durationOk?: boolean | null;
  /** False when any selected level is missing degree title or field of study. */
  qualificationDetailsOk?: boolean | null;
}): string | null {
  if (input.lateralOpen) return input.lateralReason ?? "Answer the lateral-entry question first";
  if (!input.hasTranscriptData || input.loading) return "Waiting for transcript data";
  if (!input.subjectCount) return "No subjects found";
  if (input.qualificationDetailsOk === false) return MISSING_QUALIFICATION_DETAILS_HINT;
  if (input.durationOk === false) return DURATION_UNCERTAIN_CONTINUE_HINT;
  return null;
}
