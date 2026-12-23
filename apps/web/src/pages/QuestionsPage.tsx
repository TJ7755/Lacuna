import { transitionedSetId } from '../questions/questionTransition';
import { questionGeneratorRegistry } from '../questions/generators';
import { newQuestionState } from './questionDraft';
import { IndividualQuestionHistory } from '../components/question-sets/IndividualQuestionHistory';
import { PageLoading } from '../components/ui/PageLoadingBoundary';
import { SearchIcon } from '../components/ui/icons';
import { SelectionMark } from '../components/course/CourseCardParts';
import { ExamSkillPracticePanel } from '../components/question-sets/ExamSkillPracticePanel';
import { QuestionBankControls } from '../components/question-sets/QuestionBankControls';
import { listExamSkillPractice } from '../questions/examSkillPractice';
import { CourseFoot } from '../components/course/CourseFoot';
import { AnimatedDisclosure } from '../components/ui/AnimatedDisclosure';
import { RemovedQuestionSetAttempts } from '../components/question-sets/RemovedQuestionSetAttempts';
import { QuestionSetLibraryActions } from '../components/question-sets/QuestionSetLibraryActions';
import {
  DeleteQuestionSetsDialog,
  QuestionSetBulkBar,
  useQuestionSetSelection,
  type SelectableQuestionSetItem,
} from '../components/question-sets/QuestionSetBulkDelete';
import { useQuestionSetScroll } from '../components/question-sets/useQuestionSetScroll';
import { useMemo, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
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
import { QuestionSetStrip } from '../components/question-sets/QuestionSetStrip';
import {
  questionSetProgress,
  questionShares,
  type QuestionSetProgress,
} from '../questions/questionSetProgress';
import { startQuestionSetAttempt } from '../questions/questionSetAttemptRepository';
import { parseQuestionSetAttemptRecord } from '../questions/questionSetAttemptCodec';
import type { QuestionSetAttemptRecord } from '@lacuna/core/questions/questionSetAttempts';
import { searchQuestionSets } from '../questions/questionSetSearch';
import { countOf } from '../utils/plural';
import { formatRelativeTime } from '../utils/datetime';
import '../components/course/courseRows.css';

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
  const createButton = useRef<HTMLButtonElement>(null);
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
  const canAuthor = !course.archived && canEditLessons(course);
  const focusList = () =>
    requestAnimationFrame(() => {
      (
        root.current?.querySelector<HTMLElement>('input[type="search"]') ??
        root.current?.querySelector<HTMLElement>('#question-sets-heading')
      )?.focus();
    });
  const openCreate = async () => {
    if (!author) {
      try {
        await updateCourse(course.id, { lessonViewMode: 'edit' });
      } catch (cause) {
        setError(String(cause));
        return;
      }
    }
    setCreateOpen(true);
  };
  const closeCreate = () => {
    if (creating) return;
    // The button is drawn again before it takes focus back.
    flushSync(() => setCreateOpen(false));
    createButton.current?.focus();
  };
  const attempts = [...data.attemptsBySet.values()].flat();
  return (
    <div ref={root} className="course-column course-body qs-library gap-4">
      {(data.sets.length > 0 || (author && data.drafts.length > 0)) && (
        <label className="course-find flex-none">
          <SearchIcon width={18} height={18} />
          <input
            type="search"
            aria-label="Search sets"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find a question set"
          />
        </label>
      )}
      {(error || data.error) && (
        <p role="alert" className="qs-error">
          {error || data.error}
        </p>
      )}
      <section aria-labelledby="question-sets-heading">
        <h2 id="question-sets-heading" tabIndex={-1} className="sr-only">
          Question sets
        </h2>
        {rows.length > 0 ? (
          <ul className="course-rows">
            {rows.map(({ content, draft, location: matchLocation, excerpt }) => {
              const isSelected = selection.selectMode && selection.selected.has(content.id);
              const title = content.title || 'Untitled set';
              const standing = progress.get(content.id) ?? NO_PROGRESS;
              const quickAction = !author && !selection.selectMode;
              const summary = (
                <>
                  <span className="course-row-name">
                    <span className="flex items-center gap-3">
                      {selection.selectMode && <SelectionMark selected={isSelected} />}
                      <h3 className="min-w-0">{title}</h3>
                    </span>
                    <small
                      title={
                        standing.lastTriedAt === undefined
                          ? undefined
                          : `Last tried ${formatRelativeTime(standing.lastTriedAt)}`
                      }
                    >
                      {draft
                        ? 'Draft'
                        : standing.latest !== undefined
                          ? `${standing.latest}%`
                          : countOf(questionSetMarks(content), 'mark')}
                    </small>
                  </span>
                  <QuestionSetStrip
                    shares={questionShares(content, data.attemptsBySet.get(content.id))}
                  />
                  {search.trim() && (
                    <span className="text-[15px] text-ink-soft">
                      {matchLocation}: {excerpt}
                    </span>
                  )}
                </>
              );
              return (
                <li key={content.id} className="has-[[aria-expanded=true]]:z-20">
                  {selection.selectMode ? (
                    <button
                      type="button"
                      data-press="none"
                      aria-label={`Select question set: ${title}`}
                      aria-pressed={isSelected}
                      onClick={(event) => selection.toggle(content.id, event.shiftKey)}
                      className="course-row"
                    >
                      {summary}
                    </button>
                  ) : (
                    <Link
                      className="course-row"
                      data-press="none"
                      data-menu={author || undefined}
                      data-action={quickAction || undefined}
                      state={origin}
                      to={
                        author && content.legacyQuestionId
                          ? `/course/${course.id}/questions/${content.legacyQuestionId}/edit`
                          : `/course/${course.id}/question-sets/${content.id}${author ? '/edit' : ''}`
                      }
                    >
                      {summary}
                    </Link>
                  )}
                  {quickAction && (
                    <div className="course-row-action">
                      {standing.open ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            void navigate(
                              `/course/${course.id}/question-sets/${content.id}/attempts/${standing.open!.id}`,
                              { state: origin },
                            )
                          }
                        >
                          Continue
                        </Button>
                      ) : (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-busy={startingSetId === content.id}
                          disabled={
                            course.archived ||
                            startingSetId !== null ||
                            data.legacy.some(
                              (source) =>
                                source.id === content.legacyQuestionId && source.suspended,
                            )
                          }
                          onClick={() => void attempt(content.id)}
                        >
                          Attempt
                        </Button>
                      )}
                    </div>
                  )}
                  {author && !selection.selectMode && (
                    <div className="course-row-more">
                      <QuestionSetLibraryActions
                        courseId={course.id}
                        setId={content.id}
                        title={title}
                        contentRevisionId={
                          data.sets.find((set) => set.id === content.id)?.contentRevisionId ?? null
                        }
                        draftRevisionId={
                          data.drafts.find((row) => row.content.id === content.id)
                            ?.draftRevisionId ?? null
                        }
                        onRemoved={focusList}
                      />
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        ) : search ? (
          <div className="flex flex-wrap items-center gap-2 py-4 text-ink-soft">
            <p>No matching sets</p>
            <Button variant="ghost" size="sm" onClick={() => setSearch('')}>
              Clear search
            </Button>
          </div>
        ) : (
          <p className="course-empty">No question sets yet</p>
        )}
      </section>
      <ExamSkillPracticePanel
        courseId={course.id}
        skills={data.skills ?? []}
        blueprints={data.sets.flatMap((set) => (set.bank ? [set.bank.blueprint] : []))}
        disabled={!!course.archived}
        unfinished={
          attempts
            .filter((attempt) => attempt.status !== 'complete' && attempt.undoneAt === undefined)
            .sort((a, b) => b.updatedAt - a.updatedAt)[0]
        }
        recent={
          attempts
            .filter(
              (attempt) =>
                attempt.conceptPractice &&
                attempt.status === 'complete' &&
                attempt.undoneAt === undefined,
            )
            .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))[0]
        }
      />
      <QuestionSetBulkBar
        open={selection.selectMode}
        selectedCount={selection.selected.size}
        allSelected={selection.allSelected}
        onToggleAll={selection.toggleAll}
        onDelete={() => selection.setConfirmOpen(true)}
        onDone={() => selection.exitSelect(true)}
      />
      {selection.confirmOpen && selection.selectedItems.length > 0 && (
        <DeleteQuestionSetsDialog
          courseId={course.id}
          items={selection.selectedItems}
          onClose={() => selection.setConfirmOpen(false)}
          onDeleted={() => {
            selection.exitSelect(false);
            focusList();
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
      {showBankControls && (
        <QuestionBankControls
          courseId={course.id}
          disabled={!!course.archived}
          bankIds={[...new Set(data.sets.flatMap((set) => (set.bank ? [set.bank.bankId] : [])))]}
        />
      )}
      {canAuthor && (
        <CourseFoot
          hidden={selection.selectMode}
          form={
            <AnimatedDisclosure open={createOpen} className="w-full max-w-md">
              <form
                aria-label="New question set"
                className="grid gap-3 rounded-3xl bg-surface p-4 card-surface"
                onSubmit={(event) => {
                  event.preventDefault();
                  void create();
                }}
                onKeyDown={(event) => {
                  if (event.key !== 'Escape') return;
                  event.preventDefault();
                  closeCreate();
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
                <div className="flex gap-2">
                  <Button
                    type="submit"
                    variant="primary"
                    aria-busy={creating}
                    disabled={creating || !name.trim()}
                  >
                    Create
                  </Button>
                  <Button variant="ghost" type="button" disabled={creating} onClick={closeCreate}>
                    Cancel
                  </Button>
                </div>
              </form>
            </AnimatedDisclosure>
          }
          more={
            !createOpen &&
            author &&
            rows.length > 0 && (
              <Button
                ref={selection.selectButtonRef}
                variant="ghost"
                onClick={selection.enterSelect}
              >
                Select
              </Button>
            )
          }
        >
          {!createOpen && (
            <Button
              ref={createButton}
              variant={data.sets.length > 0 ? 'secondary' : 'primary'}
              size="lg"
              className="foot-main"
              onClick={() => void openCreate()}
            >
              New question set
            </Button>
          )}
        </CourseFoot>
      )}
    </div>
  );
}
