import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db/schema';
import { loadDraft } from '../utils/drafts';
import { MissingRecord } from '../components/course/MissingRecord';
import { EditorFoot } from '../components/editor/EditorFoot';
import { EditorHead } from '../components/editor/EditorHead';
import { EditorKinds } from '../components/editor/EditorKinds';
import { GeneratedQuestionConfiguration } from '../components/questions/GeneratedQuestionConfiguration';
import { QuestionMetadataFields } from '../components/questions/QuestionMetadataFields';
import { useCourseQuestionData, useQuestionRecord } from '../components/questions/useQuestionData';
import { Button } from '../components/ui/Button';
import { ConfirmInlineSwap } from '../components/ui/ConfirmInline';
import { PageLoading } from '../components/ui/PageLoadingBoundary';
import { NavigationGuard } from '../components/ui/NavigationGuard';
import { StepSwap } from '../components/ui/StepSwap';
import { TagInput } from '../components/ui/TagInput';
import { useToast } from '../components/ui/Toast';
import { Toggle } from '../components/ui/Toggle';
import { canEditLessons } from '../course/lessonViewMode';
import { useEditorKeys } from '../hooks/dialogKeys';
import { compileMarkScheme } from '../items/markSchemeCompiler';
import { questionGeneratorRegistry } from '../questions/generators';
import {
  createConcept,
  createFixedQuestion,
  createGeneratedQuestion,
  deleteQuestion,
  updateFixedQuestion,
  updateGeneratedQuestion,
} from '../questions/repository';
import { useCourse, useLessons } from '../state/useCourseData';
import { FixedQuestionFields } from './FixedQuestionFields';
import {
  newQuestionState,
  questionDraftKey,
  questionStateFromRecord,
  useQuestionDraft,
} from './questionDraft';
import { fixedPayload, generatedConfigurationErrors } from './questionValidation';

// Old links share aggregate authoring; the original form recovers unfinished drafts
// and supports legacy creation/import callers.
export function QuestionEditor() {
  const { courseId, questionId } = useParams<{ courseId: string; questionId?: string }>();
  return questionId ? (
    <ExistingQuestionEditor key={`${courseId}:${questionId}`} />
  ) : (
    <LegacyQuestionEditor />
  );
}

function ExistingQuestionEditor() {
  const { courseId, questionId } = useParams<{ courseId: string; questionId: string }>();
  const location = useLocation();
  const record = useQuestionRecord(questionId);
  const source = record?.question;
  const [savedDraft] = useState(() =>
    loadDraft(questionDraftKey(courseId ?? 'missing', questionId)),
  );
  const aggregate = useLiveQuery(
    async () =>
      savedDraft && source?.migratedToSetId
        ? ((await db.questionSets.get(source.migratedToSetId)) ?? null)
        : null,
    [source?.migratedToSetId, Boolean(savedDraft)],
  );
  if (record === undefined) return <PageLoading />;
  const destination =
    source && source.id === questionId && source.courseId === courseId
      ? source.migratedToSetId
      : null;
  // An unfinished old-form draft may contain uncompiled working text. Keep its
  // recovery flow intact instead of silently replacing it with a composer draft.
  if (destination && savedDraft) {
    if (aggregate === undefined) return <PageLoading />;
    return (
      <LegacyQuestionEditor
        recoverAsCopy={!!aggregate && !aggregate.contentRevisionId.startsWith('individual:')}
        composerDestination={`/course/${courseId}/question-sets/${destination}/edit`}
      />
    );
  }
  if (destination)
    return (
      <Navigate
        replace
        to={`/course/${courseId}/question-sets/${destination}/edit`}
        state={location.state}
      />
    );
  return <LegacyQuestionEditor />;
}

function LegacyQuestionEditor({
  recoverAsCopy = false,
  composerDestination,
}: {
  recoverAsCopy?: boolean;
  composerDestination?: string;
}) {
  const { courseId, questionId } = useParams<{ courseId: string; questionId?: string }>();
  const navigate = useNavigate();
  const { notify } = useToast();
  const course = useCourse(courseId);
  const editable = Boolean(course && canEditLessons(course));
  const lessons = useLessons(courseId);
  const data = useCourseQuestionData(courseId);
  const storedRecord = useQuestionRecord(questionId);
  const record = storedRecord && storedRecord.question.courseId !== courseId ? null : storedRecord;
  const editing = Boolean(questionId);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const draft = useQuestionDraft(questionDraftKey(courseId ?? 'missing', questionId));
  const {
    kind,
    name,
    newConceptName = '',
    lessonId,
    targetConceptId,
    prerequisiteConceptIds,
    tags,
    suspended,
    prompt,
    explanation,
    answerKind,
    numericAnswer,
    workingSource,
    workingFixtures,
    generatorConfig,
  } = draft.state;
  const [saving, setSaving] = useState(false);
  const workingCompilation = useMemo(() => compileMarkScheme(workingSource), [workingSource]);
  const generator =
    record?.question.kind === 'generated'
      ? questionGeneratorRegistry.describe(
          record.question.generatorKey,
          record.question.generatorVersion,
        )
      : questionGeneratorRegistry.list()[0];

  useEffect(() => {
    if (draft.loaded || data === undefined || (editing && record === undefined)) return;
    if (!editing) {
      draft.initialise(newQuestionState(''));
      return;
    }
    if (!record) {
      draft.initialise(newQuestionState(''));
      return;
    }
    draft.initialise(questionStateFromRecord(record.question, record.conceptSet));
  }, [data, draft, editing, record]);

  // Field messages appear once a save has been attempted, and update as the fields change.
  const [attempted, setAttempted] = useState(false);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const answerRef = useRef<HTMLDivElement>(null);
  const numericAnswerRef = useRef<HTMLInputElement>(null);
  const [numericFocusAttempt, setNumericFocusAttempt] = useState(0);
  useLayoutEffect(() => {
    // The numeric editor publishes its invalid target after the error state commits.
    if (numericFocusAttempt === 0) return;
    const target = numericAnswerRef.current;
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: 'center' });
  }, [numericFocusAttempt]);
  const configurationRef = useRef<HTMLElement>(null);
  const explanationRef = useRef<HTMLTextAreaElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const conceptRef = useRef<HTMLSelectElement>(null);
  const payload =
    kind === 'fixed'
      ? fixedPayload(answerKind, numericAnswer, workingCompilation, workingFixtures)
      : undefined;
  const configurationErrors = useMemo(
    () =>
      kind === 'generated' && generator
        ? generatedConfigurationErrors(generator, generatorConfig)
        : {},
    [generator, generatorConfig, kind],
  );
  const firstConfigurationError = generator?.configurationFields.find(
    (field) => configurationErrors[field.key],
  )?.key;
  const allErrors = {
    configuration: firstConfigurationError,
    prompt: kind === 'fixed' && !prompt.trim() ? 'Add a prompt.' : undefined,
    answer: kind === 'fixed' && !payload ? 'Add a valid answer.' : undefined,
    explanation: kind === 'fixed' && !explanation.trim() ? 'Add a worked explanation.' : undefined,
    name: !name.trim() ? 'Add a name.' : undefined,
    concept: !targetConceptId ? 'Choose the primary skill practised.' : undefined,
  };
  const errors: Partial<typeof allErrors> = attempted ? allErrors : {};

  /** Where a new Question's entry starts: its prompt, or its name for a generated family. */
  const focusEntry = () =>
    (kind === 'fixed' ? promptRef.current : nameRef.current)?.focus({ preventScroll: true });
  const entryFocused = useRef(false);
  useEffect(() => {
    if (!draft.loaded || saving || draft.draftPrompt || entryFocused.current) return;
    entryFocused.current = true;
    focusEntry();
    // First load and repeat-save only, after authoring becomes interactive again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft.loaded, draft.draftPrompt, saving]);

  /** `another` starts a fresh Question in the same lesson, Concept and form. */
  const save = async (another = false) => {
    if (!editable || saving || draft.draftPrompt || !courseId) return;
    setAttempted(true);
    const first = (
      [
        [
          'configuration',
          configurationRef.current?.querySelector<HTMLElement>(
            `[name="${firstConfigurationError}"]`,
          ),
        ],
        ['prompt', promptRef.current],
        [
          'answer',
          answerKind === 'numeric'
            ? null
            : answerRef.current?.querySelector<HTMLElement>('input, textarea, select'),
        ],
        ['explanation', explanationRef.current],
        ['name', nameRef.current],
        ['concept', conceptRef.current],
      ] as const
    ).find(([key]) => allErrors[key]);
    if (first) {
      if (first[0] === 'answer' && answerKind === 'numeric') {
        setNumericFocusAttempt((attempt) => attempt + 1);
      } else {
        first[1]?.focus();
      }
      return;
    }
    setSaving(true);
    try {
      const shared = {
        name,
        primaryLessonId: lessonId || null,
        tags,
        suspended,
        targetConceptId,
        prerequisiteConceptIds,
      };
      if (kind === 'fixed' && payload) {
        if (questionId && !recoverAsCopy) {
          await updateFixedQuestion(questionId, { ...shared, prompt, payload, explanation });
        } else {
          await createFixedQuestion({ courseId, ...shared, prompt, payload, explanation });
        }
      } else {
        if (!generator) throw new Error('No built-in Question generator is available.');
        if (questionId) {
          await updateGeneratedQuestion(questionId, {
            ...shared,
            generatorKey: generator.key,
            generatorVersion: generator.version,
            generatorConfig,
          });
        } else {
          await createGeneratedQuestion({
            courseId,
            ...shared,
            generatorKey: generator.key,
            generatorVersion: generator.version,
            generatorConfig,
          });
        }
      }
      notify(questionId && !recoverAsCopy ? 'Question updated.' : 'Question created.', 'positive');
      if (another && !questionId) {
        setAttempted(false);
        draft.startAnother({
          ...newQuestionState(targetConceptId),
          kind,
          lessonId,
          answerKind,
          tags,
        });
        entryFocused.current = false;
        return;
      }
      draft.finish();
      void navigate(`/course/${courseId}/questions`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not save the Question.', 'negative');
    } finally {
      setSaving(false);
    }
  };
  const editorKeys = useEditorKeys({
    onCancel: () => void navigate(`/course/${courseId}/questions`),
    onSubmit: () => void save(!editing),
  });

  const addConcept = async () => {
    if (!editable || saving || draft.draftPrompt || !courseId || !newConceptName.trim()) return;
    try {
      const concept = await createConcept(courseId, newConceptName);
      draft.update({ targetConceptId: concept.id, newConceptName: '' });
      notify('Concept created.', 'positive');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not create the Concept.', 'negative');
    }
  };

  const remove = async () => {
    if (!editable || saving || draft.draftPrompt || !questionId || !courseId) return;
    await deleteQuestion(questionId);
    draft.finish();
    notify('Question deleted.', 'positive');
    void navigate(`/course/${courseId}/questions`);
  };

  if (
    course === undefined ||
    lessons === undefined ||
    data === undefined ||
    (editing && record === undefined) ||
    !draft.loaded
  ) {
    return <PageLoading />;
  }
  if (course === null || (editing && record === null)) {
    return (
      <MissingRecord
        message="This Question could not be found."
        to={course === null ? '/' : `/course/${courseId}/questions`}
      >
        {course === null ? 'Back to Today' : 'Questions'}
      </MissingRecord>
    );
  }

  const tagSuggestions = [...new Set(data.questions.flatMap((question) => question.tags))].sort();
  const saveLabel = recoverAsCopy
    ? 'Save as new question'
    : editing
      ? 'Save Question'
      : 'Create Question';

  return (
    <div className="course-column course-body" {...editorKeys}>
      <NavigationGuard
        active={draft.shouldBlock}
        onAttempt={draft.flushDraft}
        title={draft.storageFailed ? 'Discard changes?' : 'Leave this Question?'}
        message={
          draft.storageFailed
            ? 'Your draft could not be saved. Leaving will lose your changes.'
            : 'Your unsaved changes are kept as a draft and can be restored when you return.'
        }
        leaveLabel={draft.storageFailed ? 'Discard changes' : 'Leave'}
        onConfirm={draft.storageFailed ? draft.finish : undefined}
      />
      <EditorHead
        title={editing ? 'Edit question' : 'New question'}
        backLabel="Questions"
        link={{ to: `/course/${courseId}/questions` }}
      >
        {editable && editing && !recoverAsCopy && (
          <ConfirmInlineSwap
            active={confirmingDelete}
            message="Delete this Question definition? Its attempt evidence will be retained."
            confirmLabel="Delete"
            disabled={saving || draft.draftPrompt}
            onConfirm={() => void remove()}
            onCancel={() => setConfirmingDelete(false)}
          >
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="hover:bg-negative/10 hover:text-negative"
              disabled={saving || draft.draftPrompt}
              onClick={() => setConfirmingDelete(true)}
            >
              Delete
            </Button>
          </ConfirmInlineSwap>
        )}
      </EditorHead>

      <div className="editor-body">
        {draft.draftPrompt && (
          <section role="status" className="editor-note">
            <p>A saved draft from a previous session was found.</p>
            <div className="flex">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  draft.discardDraft();
                  if (composerDestination) void navigate(composerDestination, { replace: true });
                }}
              >
                Discard draft
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={draft.restoreDraft}>
                Restore draft
              </Button>
            </div>
          </section>
        )}
        <fieldset
          disabled={saving || draft.draftPrompt}
          inert={saving || draft.draftPrompt}
          className="editor-body min-w-0"
        >
          {!editing && (
            <EditorKinds<typeof kind>
              label="Question form"
              semantics="pressed"
              value={kind}
              onChange={(option) => draft.update({ kind: option })}
              options={[
                { value: 'fixed', label: 'Fixed problem' },
                { value: 'generated', label: 'Generated family' },
              ]}
            />
          )}
          <div className="sheet">
            <StepSwap
              stepKey={kind}
              direction={kind === 'generated' ? 1 : -1}
              className="sheet-rows"
            >
              {kind === 'fixed' ? (
                <FixedQuestionFields
                  prompt={prompt}
                  explanation={explanation}
                  answerKind={answerKind}
                  numericAnswer={numericAnswer}
                  workingSource={workingSource}
                  workingFixtures={workingFixtures}
                  draft={draft}
                  notify={notify}
                  promptRef={promptRef}
                  answerRef={answerRef}
                  numericAnswerRef={numericAnswerRef}
                  explanationRef={explanationRef}
                  errors={errors}
                />
              ) : generator ? (
                <GeneratedQuestionConfiguration
                  ref={configurationRef}
                  generator={generator}
                  configuration={generatorConfig}
                  onChange={(value) => draft.update({ generatorConfig: value })}
                  errors={attempted ? configurationErrors : undefined}
                />
              ) : null}
            </StepSwap>
            <QuestionMetadataFields
              state={draft.state}
              update={draft.update}
              lessons={lessons}
              concepts={data.concepts}
              onAddConcept={() => void addConcept()}
              editable={editable}
              errors={errors}
              nameRef={nameRef}
              conceptRef={conceptRef}
            />
            <div className="sheet-options sheet-tags">
              <TagInput
                tags={tags}
                onChange={(value) => draft.update({ tags: value })}
                suggestions={tagSuggestions}
                placeholder="Add tags"
              />
            </div>
            {editing && (
              <div className="sheet-settings">
                <div data-toggle="">
                  <span>Suspend</span>
                  <Toggle
                    checked={suspended}
                    onChange={(suspended) => draft.update({ suspended })}
                    ariaLabel="Suspend this Question"
                  />
                </div>
              </div>
            )}
          </div>
        </fieldset>
      </div>

      <EditorFoot label="Question editor actions">
        <Button
          type="button"
          variant="primary"
          size="lg"
          data-lead=""
          onClick={() => void save()}
          disabled={!editable || saving || draft.draftPrompt}
          aria-busy={saving}
        >
          {saveLabel}
        </Button>
        {!editing && (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => void save(true)}
            disabled={!editable || saving || draft.draftPrompt}
            title="Save and add another (Ctrl/Cmd+Enter)"
          >
            Save &amp; add another
          </Button>
        )}
      </EditorFoot>
    </div>
  );
}
