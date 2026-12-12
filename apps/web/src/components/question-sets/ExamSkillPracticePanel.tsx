import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  QuestionPracticeExhaustedError,
  startExamSkillPractice,
  type ExamSkillPracticeItem,
} from '../../questions/examSkillPractice';
import { undoConceptPracticeAttempt } from '../../questions/conceptPractice';
import type { TechniqueId } from '@lacuna/core/questions/techniqueTags';
import type { QuestionBankMetadata } from '@lacuna/core/questions/bankMetadata';
import type { QuestionSetAttemptRecord } from '@lacuna/core/questions/questionSetAttempts';
import { CourseCardHeading } from '../course/CourseCardParts';
import { Button } from '../ui/Button';
import { Field } from '../ui/Field';
import { ArrowRightIcon, ChevronRightIcon } from '../ui/icons';
import { SectionCard } from '../ui/SectionCard';
import { Select } from '../ui/Select';

function skillSummary(skill: ExamSkillPracticeItem): string {
  const parts: string[] = [];
  if (skill.readiness !== 'unassessed') {
    parts.push(skill.due ? 'Due now' : 'Scheduled');
  }
  if (skill.unseenCount === 0) {
    parts.push(`All ${skill.availableCount} seen`);
  } else if (skill.unseenCount === skill.availableCount) {
    parts.push(`${skill.unseenCount} unseen`);
  } else {
    parts.push(`${skill.unseenCount} of ${skill.availableCount} unseen`);
  }
  if (skill.estimatedRecall !== null && skill.estimatedRecall !== undefined) {
    parts.push(
      `${Math.round(skill.estimatedRecall * 100)}% estimated recall${skill.examDate ? ' at exam' : ''}`,
    );
  }
  return parts.join(' · ');
}

export function ExamSkillPracticePanel({
  courseId,
  skills,
  recent,
  unfinished,
  disabled,
  blueprints = [],
}: {
  courseId: string;
  skills: ExamSkillPracticeItem[];
  recent?: QuestionSetAttemptRecord;
  unfinished?: QuestionSetAttemptRecord;
  disabled: boolean;
  blueprints?: QuestionBankMetadata['blueprint'][];
}) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fallback, setFallback] = useState<{ techniqueId?: TechniqueId } | null>(null);
  const [blueprint, setBlueprint] = useState<
    Partial<{ type: string; difficulty: string; context: string }>
  >({});
  const [selectedSkill, setSelectedSkill] = useState<TechniqueId | ''>('');
  const available = skills.filter((skill) => skill.availableCount > 0);
  const start = async (techniqueId?: TechniqueId, allowFamiliar = false) => {
    setBusy(true);
    setError('');
    setFallback(null);
    try {
      const { attempt } = await startExamSkillPractice(courseId, techniqueId, {
        allowFamiliar,
        blueprint,
      });
      await navigate(
        `/course/${courseId}/question-sets/${attempt.questionSetId}/attempts/${attempt.id}`,
        {
          state: {
            questionSetReturnTo: `/course/${courseId}/questions`,
            questionSetReturnLabel: 'Back to Questions',
          },
        },
      );
    } catch (cause) {
      if (
        cause instanceof QuestionPracticeExhaustedError &&
        cause.reason === 'no-unseen-questions'
      ) {
        setFallback({ techniqueId });
      } else setError(cause instanceof Error ? cause.message : 'Could not start skill practice.');
    } finally {
      setBusy(false);
    }
  };
  const undo = async () => {
    if (!recent) return;
    setBusy(true);
    setError('');
    try {
      await undoConceptPracticeAttempt(recent.id, recent.revisionId);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not undo practice.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <SectionCard
      aria-label="Exam-skill practice"
      aria-busy={busy}
      className="mb-6 min-w-0 px-5 pb-4 pt-6 md:px-7 md:pt-7"
    >
      <CourseCardHeading id="exam-skill-practice-heading" title="Exam-skill practice">
        <Button
          variant="primary"
          aria-label="Practise exam skills"
          disabled={disabled || busy || !available.length}
          onClick={() => void start()}
        >
          Practise
          <ArrowRightIcon />
        </Button>
      </CourseCardHeading>
      {blueprints.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer select-none text-ink-soft hover:text-ink">
            Filters
          </summary>
          <p className="my-2.5 text-ink-soft">
            Practice balances authored question types, difficulty and contexts. It does not apply
            official exam weightings.
          </p>
          <div className="grid gap-3 pt-1 sm:grid-cols-3">
            {(['type', 'difficulty', 'context'] as const).map((key) => (
              <Field
                key={key}
                label={
                  key === 'type' ? 'Question type' : key === 'difficulty' ? 'Difficulty' : 'Context'
                }
                className="min-w-0"
              >
                <Select
                  className="mt-1.5 block w-full min-w-0 max-w-full"
                  value={blueprint[key] ?? ''}
                  disabled={disabled || busy}
                  onChange={(event) => {
                    setBlueprint((previous) => {
                      const next = { ...previous };
                      if (event.target.value) next[key] = event.target.value;
                      else delete next[key];
                      return next;
                    });
                    setFallback(null);
                  }}
                >
                  <option value="">Any</option>
                  {[...new Set(blueprints.map((row) => row[key]))].sort().map((value) => (
                    <option key={value} value={value}>
                      {value}
                    </option>
                  ))}
                </Select>
              </Field>
            ))}
          </div>
        </details>
      )}
      {!available.length && (
        <p className="mt-3 text-sm text-ink-soft">No tagged exam skills yet.</p>
      )}
      <ul className="-mx-3 mt-3 list-none p-0 empty:hidden">
        {available.slice(0, 6).map((skill) => {
          const summaryId = `exam-skill-summary-${skill.techniqueId}`;
          return (
            <li key={skill.techniqueId}>
              <button
                type="button"
                aria-label={`Practise ${skill.name}`}
                aria-describedby={summaryId}
                disabled={disabled || busy}
                onClick={() => void start(skill.techniqueId)}
                className="group flex w-full items-center gap-4 rounded-2xl px-3 py-3 text-left text-ink transition-colors hover:bg-ink/[0.03] disabled:cursor-default disabled:opacity-50"
              >
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="break-words font-bold">{skill.name}</span>
                  <span id={summaryId} className="text-sm text-ink-faint">
                    {skillSummary(skill)}
                  </span>
                </span>
                <ChevronRightIcon
                  width={16}
                  height={16}
                  className="shrink-0 text-ink-faint transition-transform duration-200 group-hover:translate-x-0.5"
                />
              </button>
            </li>
          );
        })}
      </ul>
      {available.length > 6 && (
        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-line pt-4">
          <Field label="All skills" className="min-w-0 max-w-full flex-1 basis-64">
            <Select
              className="mt-2 block w-full min-w-0 max-w-full"
              value={selectedSkill}
              onChange={(event) => setSelectedSkill(event.target.value as TechniqueId | '')}
              disabled={disabled || busy}
            >
              <option value="">Choose one</option>
              {available.map((skill) => (
                <option key={skill.techniqueId} value={skill.techniqueId}>
                  {skill.name} ({skillSummary(skill)})
                </option>
              ))}
            </Select>
          </Field>
          <Button
            variant="secondary"
            aria-label="Practise selected skill"
            disabled={disabled || busy || !selectedSkill}
            onClick={() => void start(selectedSkill || undefined)}
          >
            Practise
          </Button>
        </div>
      )}
      {busy && (
        <p role="status">
          <span aria-hidden="true" className="invisible">
            Starting practice…
          </span>
          <span className="sr-only">Starting practice…</span>
        </p>
      )}
      {fallback && (
        <div role="status" className="mt-4 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-ink-soft">No unseen questions left.</p>
          <Button
            variant="secondary"
            size="sm"
            disabled={disabled || busy}
            onClick={() => void start(fallback.techniqueId, true)}
          >
            Practise familiar questions
          </Button>
        </div>
      )}
      {(unfinished || recent) && (
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {unfinished && (
            <Button
              variant="secondary"
              size="sm"
              disabled={disabled || busy}
              onClick={() =>
                void navigate(
                  `/course/${courseId}/question-sets/${unfinished.questionSetId}/attempts/${unfinished.id}`,
                  {
                    state: {
                      questionSetReturnTo: `/course/${courseId}/questions`,
                      questionSetReturnLabel: 'Back to Questions',
                    },
                  },
                )
              }
            >
              {unfinished.conceptPractice
                ? 'Resume Concept application practice'
                : 'Resume question practice'}
            </Button>
          )}
          {recent && (
            <Button
              variant="ghost"
              size="sm"
              disabled={disabled || busy}
              onClick={() => void undo()}
            >
              Undo latest Concept application practice
            </Button>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="qs-error">
          {error}
        </p>
      )}
    </SectionCard>
  );
}
