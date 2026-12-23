import { AnimatedDisclosure } from '../ui/AnimatedDisclosure';
import { useId, useMemo, useRef, useState, type Ref, type KeyboardEvent } from 'react';
import type { ItemFixture, MarkSchemeLine } from '@lacuna/core/db/types';
import {
  compileMarkScheme,
  renderLineAsEnglish,
  suggestMarkSchemePredicates,
  type MarkSchemeCompileError,
  type PredicateName,
} from '../../items/markSchemeCompiler';
import { verifyWorkingLines } from '../../items/verify';
import { runWorkingFixtures } from '../../items/fixtureRunner';
import { makeId } from '../../utils/id';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { CloseIcon } from '../ui/icons';
import '../editor/editor.css';

interface MarkSchemeEditorProps {
  value: string;
  onChange: (value: string) => void;
  fixtures?: ItemFixture[];
  onFixturesChange?: (fixtures: ItemFixture[]) => void;
  onDraftMarkScheme?: () => void;
  draftDisabled?: boolean;
  invalid?: boolean;
  sourceRef?: Ref<HTMLTextAreaElement>;
  onTabForward?: () => void;
  onTabBackward?: () => void;
}

interface Suggestion {
  label: string;
  detail: string;
  replacement: string;
  start: number;
  end: number;
}

const PREDICATE_TEMPLATES: Record<PredicateName, string> = {
  equals: 'equals :: expression',
  within: 'within 0.01 :: value',
  'matches-one-of': 'matches-one-of :: value :: alternative',
  contains: 'contains :: text',
};

export function MarkSchemeEditor({
  value,
  onChange,
  fixtures = [],
  onFixturesChange,
  onDraftMarkScheme,
  draftDisabled = false,
  invalid = false,
  sourceRef,
  onTabForward,
  onTabBackward,
}: MarkSchemeEditorProps) {
  const generatedId = useId();
  const sourceId = `mark-scheme-source-${generatedId}`;
  const suggestionsId = `${sourceId}-suggestions`;
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const [cursor, setCursor] = useState(0);
  const [activeSuggestion, setActiveSuggestion] = useState(0);
  const [testAnswer, setTestAnswer] = useState('');
  const compilation = useMemo(() => compileMarkScheme(value), [value]);
  const suggestions = useMemo(() => suggestionsAt(value, cursor), [value, cursor]);
  const scheme = useMemo(
    () => compilation.lines.flatMap((line) => (line.kind === 'compiled' ? [line.value] : [])),
    [compilation],
  );
  const schemeValid =
    scheme.length > 0 && compilation.lines.every((line) => line.kind === 'compiled');
  const testLines = useMemo(() => answerLines(testAnswer), [testAnswer]);
  const testResult = useMemo(
    () => (schemeValid ? verifyWorkingLines(testLines, scheme, 'authoring-preview') : null),
    [scheme, schemeValid, testLines],
  );

  const refreshCursor = () => {
    const next = inputRef.current?.selectionStart ?? 0;
    setCursor(next);
    setActiveSuggestion(0);
  };

  const chooseSuggestion = (suggestion: Suggestion) => {
    const next = `${value.slice(0, suggestion.start)}${suggestion.replacement}${value.slice(
      suggestion.end,
    )}`;
    const nextCursor = suggestion.start + suggestion.replacement.length;
    onChange(next);
    setCursor(nextCursor);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
      inputRef.current?.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (
      event.defaultPrevented ||
      event.nativeEvent.isComposing ||
      event.nativeEvent.keyCode === 229
    )
      return;
    if (suggestions.length === 0 || (event.key === 'Tab' && event.shiftKey)) {
      if (event.key === 'Tab') {
        const moveFocus = event.shiftKey ? onTabBackward : onTabForward;
        if (moveFocus) {
          moveFocus();
          if (document.activeElement !== event.currentTarget) event.preventDefault();
        }
      }
      return;
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const delta = event.key === 'ArrowDown' ? 1 : -1;
      setActiveSuggestion((index) => (index + delta + suggestions.length) % suggestions.length);
    } else if (event.key === 'Enter' || event.key === 'Tab') {
      event.preventDefault();
      chooseSuggestion(suggestions[activeSuggestion]);
    } else if (event.key === 'Escape') {
      event.preventDefault();
      setCursor(-1);
    }
  };

  return (
    <section data-answer-editor="" aria-label="Mark scheme" className="sheet-rows">
      <div>
        <div className="sheet-line">
          <h2>Mark scheme</h2>
          <div>
            {compilation.lines.length > 0 && (
              <span className="sheet-count">
                {compilation.totalMarks} {compilation.totalMarks === 1 ? 'mark' : 'marks'} total
              </span>
            )}
            {onDraftMarkScheme && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                disabled={draftDisabled}
                onClick={onDraftMarkScheme}
              >
                Draft mark scheme
              </Button>
            )}
          </div>
        </div>
        <div className="relative">
          <label htmlFor={sourceId} className="sr-only">
            Scheme source
          </label>
          <textarea
            ref={(node) => {
              inputRef.current = node;
              if (typeof sourceRef === 'function') sourceRef(node);
              else if (sourceRef) sourceRef.current = node;
            }}
            id={sourceId}
            value={value}
            onChange={(event) => {
              onChange(event.target.value);
              setCursor(event.target.selectionStart);
              setActiveSuggestion(0);
            }}
            onClick={refreshCursor}
            onSelect={refreshCursor}
            onKeyDown={handleKeyDown}
            spellCheck={false}
            placeholder="[1] substitution :: 2x = 8"
            aria-controls={suggestions.length > 0 ? suggestionsId : undefined}
            aria-expanded={suggestions.length > 0}
            aria-invalid={invalid || undefined}
            className="sheet-text sheet-code"
          />
          {suggestions.length > 0 && (
            <div
              id={suggestionsId}
              role="listbox"
              aria-label="Mark scheme suggestions"
              className="absolute inset-x-3 top-full z-20 overflow-hidden rounded-3xl bg-surface-raised shadow-lg"
            >
              {suggestions.map((suggestion, index) => (
                <button
                  key={`${suggestion.label}-${suggestion.replacement}`}
                  type="button"
                  role="option"
                  aria-selected={index === activeSuggestion}
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => chooseSuggestion(suggestion)}
                  className={cn(
                    'flex min-h-11 w-full flex-wrap items-baseline gap-x-3 px-4 py-2.5 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-ink',
                    index === activeSuggestion
                      ? 'bg-accent-soft text-accent-ink'
                      : 'text-ink hover:bg-ink/5',
                  )}
                >
                  <span className="font-mono font-medium">{suggestion.label}</span>
                  <span className="ml-auto text-xs text-ink-faint">{suggestion.detail}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {compilation.lines.length > 0 && (
          <ol className="sheet-lines">
            {compilation.lines.map((line) =>
              line.kind === 'compiled' ? (
                <li key={line.lineNumber}>
                  <span>{line.lineNumber}</span>
                  <p>{renderLineAsEnglish(line.value)}</p>
                </li>
              ) : (
                <SchemeError key={line.lineNumber} error={line} />
              ),
            )}
          </ol>
        )}
      </div>

      <div>
        <div className="sheet-line">
          <h3>Test answer</h3>
          <div>
            {testResult && testLines.length > 0 && (
              <span className="sheet-count">
                {testResult.marksEarned} / {testResult.marksAvailable} marks
              </span>
            )}
            {onFixturesChange && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={!testResult || testLines.length === 0}
                onClick={() => {
                  if (!testResult) return;
                  onFixturesChange([
                    ...fixtures,
                    {
                      id: makeId(),
                      studentAnswer: testLines,
                      expectedMarks: testResult.marksEarned,
                    },
                  ]);
                }}
              >
                Pin as fixture
              </Button>
            )}
          </div>
        </div>
        <label htmlFor={`${sourceId}-test`} className="sr-only">
          Test student answer
        </label>
        <textarea
          id={`${sourceId}-test`}
          value={testAnswer}
          onChange={(event) => setTestAnswer(event.target.value)}
          placeholder={'2x = 8\nx = 4'}
          className="sheet-text sheet-code"
        />
        {!schemeValid && testLines.length > 0 && (
          <p className="sheet-fault">Fix every scheme error before testing answers.</p>
        )}
        <AnimatedDisclosure open={Boolean(testResult && testLines.length > 0)}>
          <ol className="sheet-lines">
            {testResult?.lineVerdicts.map((verdict, index) => (
              <li
                key={`${index}-${verdict.studentLine}`}
                data-right={verdict.matchedLineIndex !== null}
              >
                <span>{verdict.marksEarned}</span>
                <p className="font-mono">{verdict.studentLine}</p>
              </li>
            ))}
          </ol>
        </AnimatedDisclosure>
      </div>

      {onFixturesChange && fixtures.length > 0 && (
        <div>
          <div className="sheet-line">
            <h3>Pinned fixtures</h3>
          </div>
          <ul className="sheet-lines">
            {fixtures.map((fixture, index) => (
              <FixtureRow
                key={fixture.id}
                fixture={fixture}
                scheme={schemeValid ? scheme : null}
                onRemove={() =>
                  onFixturesChange(fixtures.filter((entry) => entry.id !== fixture.id))
                }
                index={index}
              />
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function FixtureRow({
  fixture,
  scheme,
  onRemove,
  index,
}: {
  fixture: ItemFixture;
  scheme: MarkSchemeLine[] | null;
  onRemove: () => void;
  index: number;
}) {
  const lines = Array.isArray(fixture.studentAnswer)
    ? fixture.studentAnswer
    : answerLines(fixture.studentAnswer);
  const result = scheme ? runWorkingFixtures(scheme, [fixture])[0] : null;
  const matches = result?.passes ?? false;

  return (
    <li data-right={matches}>
      <span>{index + 1}</span>
      <p className="font-mono">{lines.join(', ')}</p>
      <span className="sheet-count">
        Expected {fixture.expectedMarks}, got {result?.marksEarned ?? '—'}
      </span>
      <strong>{matches ? 'Pass' : 'Mismatch'}</strong>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        aria-label={`Remove fixture ${index + 1}`}
        onClick={onRemove}
      >
        <CloseIcon width={14} height={14} />
      </Button>
    </li>
  );
}

function answerLines(answer: string): string[] {
  return answer
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
}

function SchemeError({ error }: { error: MarkSchemeCompileError }) {
  const start = Math.max(0, error.column - 1);
  const end = Math.min(error.source.length, start + error.length);
  return (
    <li data-fault="">
      <span>{error.lineNumber}</span>
      <p>
        <code>
          {error.source.slice(0, start)}
          <span className="text-negative underline decoration-negative decoration-wavy underline-offset-4">
            {error.source.slice(start, end) || ' '}
          </span>
          {error.source.slice(end)}
        </code>
        <small>{error.message}</small>
      </p>
    </li>
  );
}

function suggestionsAt(source: string, cursor: number): Suggestion[] {
  if (cursor < 0) return [];
  const lineStart = source.lastIndexOf('\n', Math.max(0, cursor - 1)) + 1;
  const beforeCursor = source.slice(lineStart, cursor);
  if (beforeCursor.trim() === '[') {
    return [1, 2, 3].map((marks) => ({
      label: `[${marks}]`,
      detail: `${marks} ${marks === 1 ? 'mark' : 'marks'}`,
      replacement: `[${marks}] `,
      start: lineStart + beforeCursor.indexOf('['),
      end: cursor,
    }));
  }

  const separator = beforeCursor.indexOf('::');
  if (separator === -1) return [];
  const body = beforeCursor.slice(separator + 2);
  const tokenMatch = body.match(/^\s*([a-z-]*)$/i);
  if (!tokenMatch) return [];
  const candidate = tokenMatch[1];
  const tokenStart = cursor - candidate.length;
  return suggestMarkSchemePredicates(candidate).map((predicate) => ({
    label: predicate,
    detail: PREDICATE_TEMPLATES[predicate],
    replacement: PREDICATE_TEMPLATES[predicate],
    start: tokenStart,
    end: cursor,
  }));
}
