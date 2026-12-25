import { array, enum as zEnum, literal, number, strictObject, type infer as ZodInfer } from 'zod';
import {
  activeTechniqueIds,
  builtInTechniqueIdSchema,
  isBuiltInTechniqueId,
  SCIENCE_TECHNIQUES,
  validTechniqueSelection,
  type TechniqueTags,
} from '../questions/techniqueTags.js';

export const JEV_DIAGNOSTIC_CONFIDENCE_THRESHOLD = 0.85;
export const JEV_DIAGNOSTIC_OUTCOMES = ['gap', 'no-gap', 'insufficient-evidence'] as const;
export const JEV_DIAGNOSTIC_CATEGORIES = ['knowledge', 'application', 'causal-link'] as const;

export const jevDiagnosticRequestSchema = strictObject({
  taxonomyId: zEnum(['science-explanations', 'science-techniques']),
  taxonomyVersion: literal(1),
  techniqueIds: array(builtInTechniqueIdSchema).min(1).max(SCIENCE_TECHNIQUES.length),
}).refine(validTechniqueSelection, 'Unsupported or duplicate diagnostic techniques.');
export type JevDiagnosticRequest = ZodInfer<typeof jevDiagnosticRequestSchema>;

/**
 * Jev can diagnose only built-in techniques, whose definitions the service holds. Course
 * catalogue tags contribute their active built-in identities; custom techniques are omitted.
 * Legacy tags go through the same active-identities rule, so Jev-suggested (unreviewed)
 * techniques never drive diagnosis on either path.
 */
export function diagnosticRequestForTags(
  tags: TechniqueTags | undefined,
): JevDiagnosticRequest | undefined {
  if (!tags) return undefined;
  if (tags.taxonomyId !== 'course') {
    const techniqueIds = activeTechniqueIds(tags).filter(isBuiltInTechniqueId);
    return techniqueIds.length
      ? {
          taxonomyId: tags.taxonomyId,
          taxonomyVersion: tags.taxonomyVersion,
          techniqueIds,
        }
      : undefined;
  }
  const techniqueIds = activeTechniqueIds(tags).filter(isBuiltInTechniqueId);
  return techniqueIds.length
    ? { taxonomyId: 'science-techniques', taxonomyVersion: 1, techniqueIds }
    : undefined;
}

export function diagnosticCategories(request: JevDiagnosticRequest) {
  return ['knowledge', 'application', ...request.techniqueIds] as const;
}

export const jevDiagnosisSchema = strictObject({
  taxonomyId: zEnum(['science-explanations', 'science-techniques']),
  taxonomyVersion: literal(1),
  decisions: array(
    strictObject({
      categoryId: zEnum([
        'knowledge',
        'application',
        ...SCIENCE_TECHNIQUES.map((skill) => skill.id),
      ]),
      outcome: zEnum(JEV_DIAGNOSTIC_OUTCOMES),
      confidence: number().min(0).max(1),
    }),
  )
    .min(3)
    .max(SCIENCE_TECHNIQUES.length + 2)
    .refine(
      (rows) =>
        new Set(rows.map((row) => row.categoryId)).size === rows.length &&
        rows.some((row) => row.categoryId === 'knowledge') &&
        rows.some((row) => row.categoryId === 'application'),
    ),
}).refine(
  (diagnosis) =>
    diagnosis.taxonomyId === 'science-techniques' ||
    (diagnosis.decisions.length === JEV_DIAGNOSTIC_CATEGORIES.length &&
      diagnosis.decisions.every((row) =>
        JEV_DIAGNOSTIC_CATEGORIES.some((id) => id === row.categoryId),
      )),
);

export type JevDiagnosis = ZodInfer<typeof jevDiagnosisSchema>;

export function diagnosisMatchesRequest(
  diagnosis: JevDiagnosis,
  request: JevDiagnosticRequest,
): boolean {
  const categories = diagnosticCategories(request);
  return (
    diagnosis.taxonomyId === request.taxonomyId &&
    diagnosis.taxonomyVersion === request.taxonomyVersion &&
    diagnosis.decisions.length === categories.length &&
    diagnosis.decisions.every((row) => categories.some((id) => id === row.categoryId))
  );
}

/** Confidence in a mark never establishes confidence in the cause of a lost mark. */
export function checkedDiagnosis(diagnosis: JevDiagnosis, answer: string): JevDiagnosis {
  return {
    ...diagnosis,
    decisions: diagnosis.decisions.map((row) => ({
      ...row,
      outcome:
        !answer.trim() || row.confidence < JEV_DIAGNOSTIC_CONFIDENCE_THRESHOLD
          ? 'insufficient-evidence'
          : row.outcome,
    })),
  };
}
