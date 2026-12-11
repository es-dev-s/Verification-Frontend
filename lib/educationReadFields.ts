import {
  AWARD_LEVEL_FIELD,
  FIELD_OF_STUDY_FIELD,
  FIELD_OF_STUDY_ID_FIELD,
  type DegreeLevel,
  type FieldSource,
} from "./types";

/** Fields the assessor must confirm; Read leaves finalValue null (like award level). */
export function isAssessorConfirmField(field: string): boolean {
  return (
    field === AWARD_LEVEL_FIELD ||
    field === FIELD_OF_STUDY_FIELD ||
    field === FIELD_OF_STUDY_ID_FIELD
  );
}

export type EducationReadFieldMeta = {
  value: string | null;
  sourceDocumentId?: string | null;
  confidence?: number | null;
  alternatives?: FieldSource["alternatives"];
};

/**
 * Map an education Read `fields` payload into FieldSource rows.
 * extractedValue + sourceDocumentId come from the transcript. Field of study
 * / award level leave finalValue null so the UI can show a confirm hint;
 * downstream scoring still uses extractedValue when final is null.
 */
export function fieldSourcesFromEducationRead(
  degreeLevel: DegreeLevel,
  fields: Record<string, EducationReadFieldMeta>,
): Omit<FieldSource, "id">[] {
  return Object.entries(fields).map(([field, meta]) => ({
    field,
    degreeLevel,
    sourceDocumentId: meta.sourceDocumentId ?? null,
    extractedValue: meta.value,
    finalValue: isAssessorConfirmField(field) ? null : meta.value,
    confidence: meta.confidence ?? null,
    alternatives: meta.alternatives ?? [],
  }));
}
