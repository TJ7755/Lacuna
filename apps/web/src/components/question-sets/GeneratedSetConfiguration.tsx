import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/schema';
import { createConcept } from '../../questions/repository.concepts';
import { Input } from '../ui/Field';
import { TickRow } from '../course/TickRow';
import { Select } from '../ui/Select';
import { Button } from '../ui/Button';
import type { QuestionSet } from '@lacuna/core/questions/questionSets';
import type { GeneratedQuestionSetDraft } from '../../questions/questionSetDraftMaintenance';
import type { QuestionSetDraftSession } from '../../questions/questionSetDraftSession';
import { questionGeneratorRegistry } from '../../questions/generators';
import { transitionedQuestion } from '../../questions/questionTransition';
import { generatedConfigurationErrors } from '../../pages/questionValidation';
import { GeneratedQuestionConfiguration } from '../questions/GeneratedQuestionConfiguration';

export function generatedSetPreview(
  content: QuestionSet,
  generated: GeneratedQuestionSetDraft,
): QuestionSet | null {
  try {
    const original = content.questions[0];

    const instance = questionGeneratorRegistry.resolve({
      generatorKey: generated.generatorKey,
      generatorVersion: generated.generatorVersion,
      configuration: generated.configuration,
      seed: `authoring:${content.id}`,
    });
    return {
      ...content,
      questions: [
        transitionedQuestion(
          original?.id ?? content.legacyQuestionId ?? `${content.id}:question`,
          instance,
          {
            targetConceptIds: generated.targetConceptId ? [generated.targetConceptId] : [],
            prerequisiteConceptIds: generated.prerequisiteConceptIds,
          },
        ),
      ],
    };
  } catch {
    return null;
  }
}

export function GeneratedSetConfiguration({
  generated,
  session,
  attempted,
  courseId,
}: {
  generated: GeneratedQuestionSetDraft;
  session: QuestionSetDraftSession;
  attempted: boolean;
  courseId: string;
}) {
  const concepts = useLiveQuery(
    () => db.concepts.where('courseId').equals(courseId).toArray(),
    [courseId],
  );
  const [name, setName] = useState('');
  const [error, setError] = useState('');
  const generator = questionGeneratorRegistry.describe(
    generated.generatorKey,
    generated.generatorVersion,
  );
  if (!generator)
    return (
      <p role="alert">
        This generator version is unavailable. Its saved configuration is retained.
      </p>
    );
  return (
    <div className="sheet">
      <GeneratedQuestionConfiguration
        generator={generator}
        configuration={generated.configuration}
        onChange={(configuration) => session.updateGenerated({ configuration })}
        errors={
          attempted ? generatedConfigurationErrors(generator, generated.configuration) : undefined
        }
      />
      <div className="sheet-settings">
        <div>
          <label htmlFor="set-concept">Primary skill practised</label>
          <Select
            id="set-concept"
            aria-invalid={attempted && !generated.targetConceptId ? true : undefined}
            aria-describedby={
              attempted && !generated.targetConceptId ? 'set-concept-error' : undefined
            }
            value={generated.targetConceptId}
            onChange={(event) =>
              session.updateGenerated({
                targetConceptId: event.target.value,
                prerequisiteConceptIds: generated.prerequisiteConceptIds.filter(
                  (id) => id !== event.target.value,
                ),
              })
            }
          >
            <option value="">Choose a Concept</option>
            {concepts?.map((concept) => (
              <option key={concept.id} value={concept.id}>
                {concept.name}
              </option>
            ))}
          </Select>
          {attempted && !generated.targetConceptId && (
            <p id="set-concept-error" className="w-full text-sm text-negative">
              Choose a Concept.
            </p>
          )}
        </div>
        <div>
          <label htmlFor="set-new-concept">Add a Concept</label>
          <span className="flex min-w-0 flex-1 justify-end gap-2">
            <Input
              id="set-new-concept"
              className="mt-0! w-full max-w-[280px]"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            <Button
              disabled={!name.trim()}
              onClick={async () => {
                try {
                  const concept = await createConcept(courseId, name);
                  session.updateGenerated({ targetConceptId: concept.id });
                  setName('');
                  setError('');
                } catch (cause) {
                  setError(String(cause));
                }
              }}
            >
              Add
            </Button>
          </span>
          {error && (
            <p role="alert" className="w-full text-sm text-negative">
              {error}
            </p>
          )}
        </div>
        {!!concepts?.some((concept) => concept.id !== generated.targetConceptId) && (
          <fieldset className="py-3">
            <legend className="float-left text-sm">Prerequisite Concepts</legend>
            <div className="flex flex-wrap gap-3">
              {concepts
                .filter((concept) => concept.id !== generated.targetConceptId)
                .map((concept) => (
                  <TickRow
                    key={concept.id}
                    checked={generated.prerequisiteConceptIds.includes(concept.id)}
                    onChange={() =>
                      session.updateGenerated({
                        prerequisiteConceptIds: generated.prerequisiteConceptIds.includes(
                          concept.id,
                        )
                          ? generated.prerequisiteConceptIds.filter((id) => id !== concept.id)
                          : [...generated.prerequisiteConceptIds, concept.id],
                      })
                    }
                  >
                    {concept.name}
                  </TickRow>
                ))}
            </div>
          </fieldset>
        )}
      </div>
    </div>
  );
}
