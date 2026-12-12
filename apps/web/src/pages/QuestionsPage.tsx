import { transitionedSetId } from '../questions/questionTransition';
import { questionGeneratorRegistry } from '../questions/generators';
import { newQuestionState } from './questionDraft';
import { IndividualQuestionHistory } from '../components/question-sets/IndividualQuestionHistory';
import { PageLoading } from '../components/ui/PageLoadingBoundary';
import { SearchIcon, CheckIcon } from '../components/ui/icons';
import { StudyDrawing } from '../components/ui/StudyDrawing';
import { ExamSkillPracticePanel } from '../components/question-sets/ExamSkillPracticePanel';
import { QuestionBankControls } from '../components/question-sets/QuestionBankControls';
import { listExamSkillPractice } from '../questions/examSkillPractice';
import {
  COURSE_PAGE_FRAME,
  COURSE_PAGE_HEADER,
  COURSE_PAGE_TITLE,
} from '../components/course/coursePageLayout';
import { RemovedQuestionSetAttempts } from '../components/question-sets/RemovedQuestionSetAttempts';
import { QuestionSetLibraryActions } from '../components/question-sets/QuestionSetLibraryActions';
import {
  DeleteQuestionSetsDialog,
  QuestionSetBulkBar,
  useQuestionSetSelection,
  type SelectableQuestionSetItem,
} from '../components/question-sets/QuestionSetBulkDelete';
import { useQuestionSetScroll } from '../components/question-sets/useQuestionSetScroll';
import { useMemo, useState } from 'react';
import { cn } from '../components/ui/cn';
import { ExpandingCreateControl } from '../components/ui/ExpandingCreateControl';
import { Field, Input, inputClassName } from '../components/ui/Field';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { AppLink as Link } from '../components/ui/AppLink';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, makeId } from '../db/schema';
import { useCourse } from '../state/useCourseData';
import { canEditLessons, resolveLessonViewMode } from '../course/lessonViewMode';
import { updateCourse } from '../db/courseRepository';
import {
  createEmptyQuestionSetDraft,
  listQuestionSetDrafts,
  saveQuestionSetDraft,
} from '../questions/questionSetDrafts';
import { listQuestionSets } from '../questions/questionSetRepository';
import { Button } from '../components/ui/Button';
import { questionSetMarks } from '../components/question-sets/presentation';
import { QuestionSetScore } from '../components/question-sets/QuestionSetScore';
import { questionSetProgress, type QuestionSetProgress } from '../questions/questionSetProgress';
import { startQuestionSetAttempt } from '../questions/questionSetAttemptRepository';
import { parseQuestionSetAttemptRecord } from '../questions/questionSetAttemptCodec';
import type { QuestionSetAttemptRecord } from '@lacuna/core/questions/questionSetAttempts';
import { searchQuestionSets } from '../questions/questionSetSearch';
import { countOf } from '../utils/plural';
import { formatRelativeTime } from '../utils/datetime';

const NO_PROGRESS: QuestionSetProgress = { history: [] };
import '../components/question-sets/question-sets.css';

export function QuestionsPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const course = useCourse(courseId);
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const search = params.get('q') ?? '';
  const setSearch = (value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set('q', value);
    else next.delete('q');
    setParams(next, { replace: true, flushSync: true });
  };
  const origin = {
    questionSetReturnTo: location.pathname + location.search,
    questionSetReturnLabel: 'Back to Questions',
  };
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [generated, setGenerated] = useState(false);
  const [name, setName] = useState('');
  const [startingSetId, setStartingSetId] = useState<string | null>(null);
  const data = useLiveQuery(async () => {
    if (!courseId) return null;
    try {
      const [sets, drafts, legacy, attemptRows, skills, lessons, concepts] = await Promise.all([
        listQuestionSets(courseId),
        listQuestionSetDrafts(courseId),
        db.questions.where('courseId').equals(courseId).toArray(),
        db.questionSetAttempts.where('courseId').equals(courseId).toArray(),
        listExamSkillPractice(courseId),
        db.lessons.where('courseId').equals(courseId).toArray(),
        db.concepts.where('courseId').equals(courseId).toArray(),
      ]);
      const attemptsBySet = new Map<string, QuestionSetAttemptRecord[]>();
      for (const row of attemptRows) {
        // Scores are a summary: an attempt that cannot be read leaves its set unscored
        // rather than hiding every set. The set's own page still reports it.
        try {
          const attempt = parseQuestionSetAttemptRecord(row);
          attemptsBySet.set(attempt.questionSetId, [
            ...(attemptsBySet.get(attempt.questionSetId) ?? []),
            attempt,
          ]);
        } catch {
          continue;
        }
      }
      return { sets, drafts, legacy, attemptsBySet, skills, lessons, concepts, error: '' };
    } catch (cause) {
      return {
        sets: [],
        drafts: [],
        legacy: [],
        skills: [],
        attemptsBySet: new Map<string, QuestionSetAttemptRecord[]>(),
        error: String(cause),
      };
    }
  }, [courseId]);
  const root = useQuestionSetScroll(
    `question-set-library-scroll:${courseId}:${search}`,
    !!course && !!data,
    `question-set-library:${courseId}`,
  );
  const author = Boolean(course && resolveLessonViewMode(course) === 'edit' && !course.archived);
  const rows = useMemo(() => {
    if (!data) return [];
    const draftIds = new Set(data.drafts.map((d) => d.content.id));
    const visibleRows = [
      ...data.drafts.filter(() => author).map((d) => ({ content: d.content, draft: true })),
      ...data.sets
        .filter((s) => !author || !draftIds.has(s.id))
        .map((content) => ({ content, draft: false })),
    ];
    const drafts = new Set(visibleRows.filter((row) => row.draft).map((row) => row.content.id));
    return searchQuestionSets(
      visibleRows.map((row) => row.content),
      search,
      data,
      { includeMarkScheme: author },
    ).map((hit) => ({ ...hit, draft: drafts.has(hit.content.id) }));
  }, [data, author, search]);

  const selectableItems = useMemo<SelectableQuestionSetItem[]>(() => {
    if (!data) return [];
    const setRevisions = new Map(data.sets.map((set) => [set.id, set.contentRevisionId]));
    const draftRevisions = new Map(
      data.drafts.map((draft) => [draft.content.id, draft.draftRevisionId]),
    );
    return rows.map(({ content }) => ({
      id: content.id,
      title: content.title || 'Untitled set',
      contentRevisionId: setRevisions.get(content.id) ?? null,
      draftRevisionId: draftRevisions.get(content.id) ?? null,
    }));
  }, [data, rows]);

  const selection = useQuestionSetSelection({
    items: selectableItems,
    enabled: author,
  });

  if (course === undefined || data === undefined) return <PageLoading />;
  if (!course || !data) return <p className="p-8 text-ink-soft">This course could not be found.</p>;
  const showBankControls = !course.archived && (author || course.distributedCopy?.locked === true);
  const progress = new Map<string, QuestionSetProgress>();
  for (const [setId, attempts] of data.attemptsBySet) {
    try {
      progress.set(setId, questionSetProgress(attempts));
    } catch {
      // A receipt that no longer validates cannot be scored; the set stays unscored.
    }
  }
  const create = async () => {
    if (creating || !name.trim()) return;
    setCreating(true);
    setError('');
    try {
      const sourceId = makeId();
      const draft = createEmptyQuestionSetDraft(
        course.id,
        generated ? transitionedSetId(sourceId) : sourceId,
      );
      if (generated) {
        const generator = questionGeneratorRegistry.list()[0];
        if (!generator) throw new Error('No built-in generator is available.');
        draft.content.legacyQuestionId = sourceId;
        draft.generated = {
          sourceRevisionId: null,
          suspended: false,
          targetConceptId: '',
          prerequisiteConceptIds: [],
          generatorKey: generator.key,
          generatorVersion: generator.version,
          configuration: newQuestionState('').generatorConfig,
        };
      }
      draft.content.title = name.trim();
      await saveQuestionSetDraft(draft, { expectedDraftRevisionId: null });
      await navigate(`/course/${course.id}/question-sets/${draft.content.id}/edit`, {
        state: origin,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not create a set.');
    } finally {
      setCreating(false);
    }
  };
  // Practice mode is the default; Paper is one tap further, on the set's own page.
  const attempt = async (setId: string) => {
    setStartingSetId(setId);
    setError('');
    try {
      const started = await startQuestionSetAttempt(setId, 'practice');
      await navigate(`/course/${course.id}/question-sets/${setId}/attempts/${started.id}`, {
        state: origin,
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not start this attempt.');
      setStartingSetId(null);
    }
  };
  return (
    <div ref={root} className={`${COURSE_PAGE_FRAME} qs-library pb-8`}>
      <header className={`${COURSE_PAGE_HEADER} [&>*]:self-center`}>
        <div>
          <h1 tabIndex={-1} className={COURSE_PAGE_TITLE}>
            Questions
          </h1>
        </div>
        {!course.archived && canEditLessons(course) && (
          <div className="ml-auto flex items-center gap-2">
            {author && rows.length > 0 && (
              <Button
                ref={selection.selectButtonRef}
                variant={selection.selectMode ? 'primary' : 'ghost'}
                size="sm"
                onClick={() => {
                  if (selection.selectMode) {
                    selection.exitSelect(false);
                  } else {
                    setCreateOpen(false);
                    selection.enterSelect();
                  }
                }}
              >
                {selection.selectMode ? 'Done' : 'Select'}
              </Button>
            )}
            {!selection.selectMode && (
              <ExpandingCreateControl
                label="New question set"
                closedWidth={192}
                open={createOpen}
                onOpenChange={(open) => {
                  if (creating) return;
                  if (open && !author) {
                    void updateCourse(course.id, { lessonViewMode: 'edit' })
                      .then(() => setCreateOpen(true))
                      .catch((cause) => setError(String(cause)));
                  } else setCreateOpen(open);
                }}
              >
                <form
                  aria-label="New question set"
                  className="flex flex-col gap-5 p-6"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void create();
                  }}
                >
                  <Field label="Name">
                    <Input
                      autoFocus
                      value={name}
                      onChange={(event) => setName(event.target.value)}
                      placeholder="e.g. Cell biology practice"
                      disabled={creating}
                    />
                  </Field>
                  <Field label="Question form">
                    <select
                      className={inputClassName}
                      value={generated ? 'generated' : 'fixed'}
                      disabled={creating}
                      onChange={(event) => setGenerated(event.target.value === 'generated')}
                    >
                      <option value="fixed">Fixed questions</option>
                      <option value="generated">Generated family</option>
                    </select>
                  </Field>
                  <Button
                    type="submit"
                    variant="primary"
                    className="self-end"
                    aria-busy={creating}
                    disabled={creating || !name.trim()}
                  >
                    Create
                  </Button>
                </form>
              </ExpandingCreateControl>
            )}
          </div>
        )}
      </header>
      <ExamSkillPracticePanel
        courseId={course.id}
        skills={data.skills ?? []}
        blueprints={data.sets.flatMap((set) => (set.bank ? [set.bank.blueprint] : []))}
        disabled={!!course.archived}
        unfinished={
          [...data.attemptsBySet.values()]
            .flat()
            .filter((attempt) => attempt.status !== 'complete' && attempt.undoneAt === undefined)
            .sort((a, b) => b.updatedAt - a.updatedAt)[0]
        }
        recent={
          [...data.attemptsBySet.values()]
            .flat()
            .filter(
              (attempt) =>
                attempt.conceptPractice &&
                attempt.status === 'complete' &&
                attempt.undoneAt === undefined,
            )
            .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))[0]
        }
      />
      {(error || data.error) && (
        <p role="alert" className="qs-error">
          {error || data.error}
        </p>
      )}
      <div className="mb-6 flex flex-wrap items-start gap-3">
        {(data.sets.length > 0 || (author && data.drafts.length > 0)) && (
          <label className="relative min-w-0 flex-1 basis-64 md:max-w-sm">
            <span className="sr-only">Search sets</span>
            <SearchIcon
              width={18}
              height={18}
              className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-ink-faint"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find a question set"
              className="h-12 w-full rounded-full bg-surface pl-11 pr-4 text-ink card-surface card-surface-control outline-none placeholder:text-ink-faint focus-visible:ring-2 focus-visible:ring-accent-ink"
            />
          </label>
        )}
        {showBankControls && (
          <QuestionBankControls
            courseId={course.id}
            disabled={!!course.archived}
            bankIds={[...new Set(data.sets.flatMap((set) => (set.bank ? [set.bank.bankId] : [])))]}
          />
        )}
      </div>
      <section className="qs-set-list" aria-label="Question sets">
        {rows.map(({ content, draft, location: matchLocation, excerpt }) => {
          const isSelected = selection.selectMode && selection.selected.has(content.id);
          const title = content.title || 'Untitled set';
          return (
            <div className="qs-library-row" key={content.id}>
              {selection.selectMode ? (
                <button
                  type="button"
                  aria-label={`Select question set: ${title}`}
                  aria-pressed={isSelected}
                  onClick={(event) => selection.toggle(content.id, event.shiftKey)}
                  className={cn(
                    'qs-set-row qs-library-select-row',
                    isSelected ? 'bg-accent-soft' : 'hover:bg-ink/[0.03]',
                  )}
                >
                  <span
                    aria-hidden="true"
                    className={cn(
                      'grid h-5 w-5 shrink-0 place-items-center rounded-full border transition-colors',
                      isSelected ? 'border-accent bg-accent text-accent-fg' : 'border-line-strong',
                    )}
                  >
                    {isSelected && <CheckIcon width={12} height={12} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <h2 className="font-display font-semibold tracking-tight">{title}</h2>
                    <p>
                      {countOf(content.questions.length, 'question')},{' '}
                      {countOf(questionSetMarks(content), 'mark')}
                      {draft
                        ? ' (draft)'
                        : progress.get(content.id)?.lastTriedAt !== undefined
                          ? `, last tried ${formatRelativeTime(progress.get(content.id)!.lastTriedAt!)}`
                          : ''}
                    </p>
                    {search.trim() && (
                      <p>
                        {matchLocation}: {excerpt}
                      </p>
                    )}
                  </div>
                  {!draft && (
                    <QuestionSetScore progress={progress.get(content.id) ?? NO_PROGRESS} />
                  )}
                </button>
              ) : (
                <>
                  <div className="qs-set-row qs-scored-row">
                    <Link
                      className="qs-scored-title"
                      state={origin}
                      to={
                        author && content.legacyQuestionId
                          ? `/course/${course.id}/questions/${content.legacyQuestionId}/edit`
                          : `/course/${course.id}/question-sets/${content.id}${author ? '/edit' : ''}`
                      }
                    >
                      <h2 className="font-display font-semibold tracking-tight">{title}</h2>
                      <p>
                        {countOf(content.questions.length, 'question')},{' '}
                        {countOf(questionSetMarks(content), 'mark')}
                        {draft
                          ? ' (draft)'
                          : progress.get(content.id)?.lastTriedAt !== undefined
                            ? `, last tried ${formatRelativeTime(progress.get(content.id)!.lastTriedAt!)}`
                            : ''}
                      </p>
                      {search.trim() && (
                        <p>
                          {matchLocation}: {excerpt}
                        </p>
                      )}
                    </Link>
                    {!draft && (
                      <QuestionSetScore progress={progress.get(content.id) ?? NO_PROGRESS} />
                    )}
                    {author ? (
                      !draft && <span className="qs-scored-hint">Edit</span>
                    ) : progress.get(content.id)?.open ? (
                      <Button
                        variant="secondary"
                        onClick={() =>
                          void navigate(
                            `/course/${course.id}/question-sets/${content.id}/attempts/${progress.get(content.id)!.open!.id}`,
                            { state: origin },
                          )
                        }
                      >
                        Continue
                      </Button>
                    ) : (
                      <Button
                        variant="secondary"
                        aria-busy={startingSetId === content.id}
                        disabled={
                          course.archived ||
                          startingSetId !== null ||
                          data.legacy.some(
                            (source) => source.id === content.legacyQuestionId && source.suspended,
                          )
                        }
                        onClick={() => void attempt(content.id)}
                      >
                        Attempt
                      </Button>
                    )}
                  </div>
                  {author && (
                    <QuestionSetLibraryActions
                      courseId={course.id}
                      setId={content.id}
                      title={title}
                      contentRevisionId={
                        data.sets.find((set) => set.id === content.id)?.contentRevisionId ?? null
                      }
                      draftRevisionId={
                        data.drafts.find((row) => row.content.id === content.id)?.draftRevisionId ??
                        null
                      }
                      onRemoved={() =>
                        requestAnimationFrame(() => {
                          (
                            root.current?.querySelector<HTMLElement>('input[type="search"]') ??
                            root.current?.querySelector<HTMLElement>('h1')
                          )?.focus();
                        })
                      }
                    />
                  )}
                </>
              )}
            </div>
          );
        })}
        {rows.length === 0 && (
          <div className="qs-empty">
            <StudyDrawing kind={search ? 'search' : 'activity'} className="mx-auto mb-5" />
            <h2 className="font-display font-semibold tracking-tight">
              {search ? 'No matching sets' : 'No question sets yet'}
            </h2>
            {search ? (
              <p>Try a different search.</p>
            ) : (
              <p>
                {!course.archived && canEditLessons(course)
                  ? 'Choose New question set to add exam-style questions.'
                  : 'Question sets will appear here when they are added to this course.'}
              </p>
            )}
            {search && (
              <Button variant="ghost" className="mt-3" onClick={() => setSearch('')}>
                Clear search
              </Button>
            )}
          </div>
        )}
      </section>
      <QuestionSetBulkBar
        open={selection.selectMode}
        selectedCount={selection.selected.size}
        allSelected={selection.allSelected}
        onToggleAll={selection.toggleAll}
        onDelete={() => selection.setConfirmOpen(true)}
      />
      {selection.confirmOpen && selection.selectedItems.length > 0 && (
        <DeleteQuestionSetsDialog
          courseId={course.id}
          items={selection.selectedItems}
          onClose={() => selection.setConfirmOpen(false)}
          onDeleted={() => {
            selection.exitSelect(false);
            requestAnimationFrame(() => {
              (
                root.current?.querySelector<HTMLElement>('input[type="search"]') ??
                root.current?.querySelector<HTMLElement>('h1')
              )?.focus();
            });
          }}
        />
      )}
      <RemovedQuestionSetAttempts courseId={course.id} />
      <IndividualQuestionHistory courseId={course.id} />
      {data.legacy
        .filter((source) => !source.migratedToSetId)
        .map((source) => (
          <Link
            key={source.id}
            className="qs-legacy-link"
            to={`/course/${course.id}/questions/${source.id}/edit`}
          >
            {source.name} — content needs repair
          </Link>
        ))}
    </div>
  );
}
