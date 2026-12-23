import { createRef, useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import { Button } from '../ui/Button';
import type { NumericAnswerSpec } from '@lacuna/core/db/types';
import { numericAnswerSpecIsValid } from '../../items/numericAnswerSpec';
import { MathsAnswerInput } from './MathsAnswerInput';
import { CloseIcon, PlusIcon } from '../ui/icons';
import '../editor/editor.css';
import { inputFrameClassName } from '../ui/Field';
import { PillToggleGroup } from '../cards/PillToggleGroup';
import { StepSwap } from '../ui/StepSwap';
import { MeasuredHeight } from '../ui/MeasuredHeight';

interface NumericAnswerEditorProps {
  value: NumericAnswerSpec;
  onChange: (value: NumericAnswerSpec) => void;
  invalid?: boolean;
  /** Active answer, or the first invalid answer/tolerance when invalid; clears on unmount. */
  inputRef?: Ref<HTMLInputElement>;
  onTabForward?: () => void;
  onTabBackward?: () => void;
}

const ANSWER_KINDS = [
  { value: 'exact' as const, label: 'Exact' },
  { value: 'within' as const, label: 'Tolerance' },
  { value: 'matches-one-of' as const, label: 'One of' },
];

export { numericAnswerSpecIsValid } from '../../items/numericAnswerSpec';

function firstValue(spec: NumericAnswerSpec): string {
  return spec.kind === 'matches-one-of' ? (spec.values[0] ?? '') : spec.value;
}

export function NumericAnswerEditor({
  value,
  onChange,
  invalid = false,
  inputRef,
  onTabForward,
  onTabBackward,
}: NumericAnswerEditorProps) {
  const invalidAlternative =
    value.kind === 'matches-one-of'
      ? value.values.findIndex(
          (candidate) => !numericAnswerSpecIsValid({ kind: 'exact', value: candidate }),
        )
      : -1;
  const focusTolerance =
    invalid &&
    value.kind === 'within' &&
    numericAnswerSpecIsValid({ kind: 'exact', value: value.value }) &&
    !numericAnswerSpecIsValid(value);
  const exactRef = useRef<HTMLInputElement>(null);
  const withinRef = useRef<HTMLInputElement>(null);
  const toleranceRef = useRef<HTMLInputElement>(null);
  const alternativeIndex = invalid && invalidAlternative >= 0 ? invalidAlternative : 0;
  const alternativeCount = value.kind === 'matches-one-of' ? value.values.length : 0;
  const alternativeRefs = useMemo(
    () => Array.from({ length: alternativeCount }, () => createRef<HTMLInputElement>()),
    [alternativeCount],
  );
  const targetRef =
    value.kind === 'matches-one-of'
      ? alternativeRefs[alternativeIndex]
      : value.kind === 'exact'
        ? exactRef
        : focusTolerance
          ? toleranceRef
          : withinRef;

  // Exiting StepSwap branches may unmount after the incoming input has mounted.
  // Only this editor publishes the current target; branch cleanup owns local refs.
  useImperativeHandle<HTMLInputElement | null, HTMLInputElement | null>(
    inputRef,
    () => targetRef?.current ?? null,
    [targetRef],
  );

  const selectKind = (kind: NumericAnswerSpec['kind']) => {
    const current = firstValue(value);
    if (kind === 'exact') onChange({ kind, value: current });
    else if (kind === 'within') onChange({ kind, value: current, tolerance: 0.01 });
    else onChange({ kind, values: value.kind === kind ? value.values : [current] });
  };

  const updateMatch = (index: number, next: string) => {
    if (value.kind !== 'matches-one-of') return;
    const values = value.values.map((candidate, candidateIndex) =>
      candidateIndex === index ? next : candidate,
    );
    onChange({ ...value, values });
  };

  const typed = value.kind === 'matches-one-of' ? value.values.some(Boolean) : Boolean(value.value);

  return (
    <section data-answer-editor="" aria-labelledby="numeric-answer-heading">
      <div className="sheet-line">
        <h2 id="numeric-answer-heading">Answer</h2>
        <PillToggleGroup
          label="Answer check"
          options={ANSWER_KINDS}
          value={value.kind}
          onChange={selectKind}
          size="sm"
        />
      </div>

      <MeasuredHeight>
        <StepSwap stepKey={value.kind}>
          {value.kind === 'matches-one-of' ? (
            <>
              {value.values.map((candidate, index) => (
                <div key={index} className="sheet-answer">
                  <MathsAnswerInput
                    inline
                    ref={alternativeRefs[index]}
                    onTabForward={onTabForward}
                    onTabBackward={onTabBackward}
                    label={`Accepted answer ${index + 1}`}
                    value={candidate}
                    onChange={(next) => updateMatch(index, next)}
                  />
                  {value.values.length > 1 && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      aria-label={`Remove answer ${index + 1}`}
                      onClick={() =>
                        onChange({ ...value, values: value.values.filter((_, i) => i !== index) })
                      }
                    >
                      <CloseIcon width={14} height={14} />
                    </Button>
                  )}
                </div>
              ))}
              <div className="sheet-add">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label="Add accepted answer"
                  onClick={() => onChange({ ...value, values: [...value.values, ''] })}
                >
                  <PlusIcon width={14} height={14} />
                  Add answer
                </Button>
              </div>
            </>
          ) : (
            <div className="sheet-answer">
              <MathsAnswerInput
                inline
                ref={value.kind === 'exact' ? exactRef : withinRef}
                onTabForward={onTabForward}
                onTabBackward={onTabBackward}
                label="Expected answer"
                value={value.value}
                onChange={(next) => onChange({ ...value, value: next })}
              />
              {value.kind === 'within' && (
                <label className="sheet-choice">
                  <span>Plus or minus</span>
                  <input
                    ref={toleranceRef}
                    type="number"
                    aria-label="Plus or minus"
                    min="0"
                    step="any"
                    value={Number.isFinite(value.tolerance) ? value.tolerance : ''}
                    onChange={(event) => {
                      const raw = event.target.value;
                      onChange({ ...value, tolerance: raw === '' ? Number.NaN : Number(raw) });
                    }}
                    className={`${inputFrameClassName} min-h-11 w-24 text-base`}
                  />
                </label>
              )}
            </div>
          )}
        </StepSwap>
      </MeasuredHeight>

      {(invalid || typed) && !numericAnswerSpecIsValid(value) && (
        <p className="sheet-fault">Enter at least one valid numeric answer without variables.</p>
      )}
    </section>
  );
}
