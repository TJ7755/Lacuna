// The Question editor's metadata: name, lesson, the primary skill practised and optional
// prerequisites. It follows the prompt and answer, so ordinary entry starts with content.

import type { Ref } from 'react';
import type { Lesson } from '@lacuna/core/db/types';
import type { Concept } from '@lacuna/core/questions/types';
import { inputFrameClassName } from '../ui/Field';
import { SheetName } from '../editor/SheetName';
import { Button } from '../ui/Button';
import { Select } from '../ui/Select';
import type { QuestionAuthoringState } from '../../pages/questionDraft';

/** A field's validation message, linked to its control by `id`. */
export function FieldError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} className="sheet-fault">
      {message}
    </p>
  );
}

type Update = (
  patch:
    | Partial<QuestionAuthoringState>
    | ((current: QuestionAuthoringState) => Partial<QuestionAuthoringState>),
) => void;

export function QuestionMetadataFields({
  state,
  update,
  lessons,
  concepts,
  onAddConcept,
  editable,
  errors,
  nameRef,
  conceptRef,
}: {
  state: QuestionAuthoringState;
  update: Update;
  lessons: Lesson[];
  concepts: Concept[];
  onAddConcept: () => void;
  editable: boolean;
  errors: { name?: string; concept?: string };
  nameRef: Ref<HTMLInputElement>;
  conceptRef: Ref<HTMLSelectElement>;
}) {
  const { name, newConceptName = '', lessonId, targetConceptId, prerequisiteConceptIds } = state;
  const prerequisites = concepts.filter((concept) => concept.id !== targetConceptId);
  return (
    <>
      <SheetName
        id="question-name"
        value={name}
        onChange={(value) => update({ name: value })}
        placeholder="Completing the square"
        error={errors.name}
        autoFocus={false}
        inputRef={nameRef}
      />
      <div className="sheet-settings">
        <label>
          <span>Lesson</span>
          <Select value={lessonId} onChange={(event) => update({ lessonId: event.target.value })}>
            <option value="">No primary Lesson</option>
            {lessons.map((lesson) => (
              <option key={lesson.id} value={lesson.id}>
                {lesson.name}
              </option>
            ))}
          </Select>
        </label>
        <div>
          <label htmlFor="question-concept">Primary skill practised</label>
          <Select
            id="question-concept"
            ref={conceptRef}
            value={targetConceptId}
            onChange={(event) => {
              const nextTarget = event.target.value;
              update((current) => ({
                targetConceptId: nextTarget,
                prerequisiteConceptIds: current.prerequisiteConceptIds.filter(
                  (id) => id !== nextTarget,
                ),
              }));
            }}
            aria-invalid={errors.concept ? true : undefined}
            aria-describedby={errors.concept ? 'question-concept-error' : undefined}
          >
            <option value="">Choose a Concept</option>
            {concepts.map((concept) => (
              <option key={concept.id} value={concept.id}>
                {concept.name}
              </option>
            ))}
          </Select>
          {errors.concept && (
            <p id="question-concept-error" className="w-full text-sm text-negative">
              {errors.concept}
            </p>
          )}
        </div>
        <div>
          <label htmlFor="question-new-concept">New Concept</label>
          <span className="flex min-w-0 flex-1 justify-end gap-2">
            <input
              id="question-new-concept"
              value={newConceptName}
              onChange={(event) => update({ newConceptName: event.target.value })}
              placeholder="A single piece of knowledge"
              className={`${inputFrameClassName} min-h-11 w-full max-w-[280px]`}
            />
            <Button
              type="button"
              onClick={onAddConcept}
              disabled={!editable || !newConceptName.trim()}
            >
              Add
            </Button>
          </span>
        </div>
        {prerequisites.length > 0 && (
          <div role="group" aria-labelledby="question-prerequisites">
            <span id="question-prerequisites">Prerequisite Concepts</span>
            <span className="flex max-h-56 flex-wrap gap-2 overflow-y-auto">
              {prerequisites.map((concept) => {
                const selected = prerequisiteConceptIds.includes(concept.id);
                return (
                  <button
                    key={concept.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() =>
                      update((current) => ({
                        prerequisiteConceptIds: selected
                          ? current.prerequisiteConceptIds.filter((id) => id !== concept.id)
                          : [...current.prerequisiteConceptIds, concept.id],
                      }))
                    }
                    className={`min-h-11 rounded-full px-4 text-sm font-semibold transition ${
                      selected ? 'bg-ink text-paper' : 'bg-ink/[0.06] text-ink-soft hover:text-ink'
                    }`}
                  >
                    {concept.name}
                  </button>
                );
              })}
            </span>
          </div>
        )}
      </div>
    </>
  );
}
