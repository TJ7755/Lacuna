import { useLiveQuery } from 'dexie-react-hooks';
import { MissingRecord } from '../components/course/MissingRecord';
import { useState } from 'react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { EditorFoot } from '../components/editor/EditorFoot';
import { EditorHead } from '../components/editor/EditorHead';
import { EditorKinds } from '../components/editor/EditorKinds';
import { QuestionSetAttemptList } from '../components/question-sets/QuestionSetAttemptList';
import { QuestionSetEvidencePanel } from '../components/question-sets/QuestionSetEvidencePanel';
import { questionSetReturn } from '../questions/questionSetNavigation';
import { Button, buttonClassName } from '../components/ui/Button';
import {
  QuestionSetLoading,
  QuestionSetUnavailable,
} from '../components/question-sets/QuestionSetRouteState';
import {
  listQuestionSetAttempts,
  startQuestionSetAttempt,
} from '../questions/questionSetAttemptRepository';
import type { QuestionSetAttemptMode } from '@lacuna/core/questions/questionSetAttempts';
import { AppLink as Link } from '../components/ui/AppLink';
import { getQuestionSet } from '../questions/questionSetRepository';
import { flattenQuestionSet } from '../questions/questionSetAuthoring';
import { questionSetMarks, nodeMarks } from '../components/question-sets/presentation';
import { useCourse } from '../state/useCourseData';
import { canEditLessons, resolveLessonViewMode } from '../course/lessonViewMode';
import { MarkdownView } from '../components/markdown/MarkdownView';
import '../components/question-sets/question-sets.css';

const MODE_OPTIONS = [
  { value: 'practice', label: 'Practice', description: 'Feedback after each question' },
  { value: 'paper', label: 'Paper', description: 'Feedback at the end' },
] as const;

export function QuestionSetOverview() {
  const { courseId, setId } = useParams<{ courseId: string; setId: string }>();
  const origin = questionSetReturn(useLocation().state, courseId!);
  const course = useCourse(courseId);
  const navigate = useNavigate();
  const [mode, setMode] = useState<QuestionSetAttemptMode>('practice');
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');
  const attempts = useLiveQuery(() => listQuestionSetAttempts(setId!), [setId]);
  const content = useLiveQuery(() => getQuestionSet(setId!), [setId]);
  if (course === null)
    return (
      <MissingRecord message="This course could not be found." to="/">
        Back to Today
      </MissingRecord>
    );
  if (content === undefined || course === undefined || !attempts) return <QuestionSetLoading />;
  const retainedAttempts = attempts.filter((attempt) => attempt.courseId === courseId);
  const back = {
    backLabel: origin?.questionSetReturnLabel ?? 'Questions',
    link: { to: origin?.questionSetReturnTo ?? `/course/${courseId}/questions` },
  };
  if (!content && retainedAttempts.length)
    return (
      <div className="course-column course-body">
        <EditorHead title={retainedAttempts[0].receipt.title} {...back} />
        <div className="editor-body">
          <p className="text-ink-soft">This set was removed. Your attempts are still here.</p>
          <section className="sheet" aria-labelledby="attempts-heading">
            <div>
              <div className="sheet-line">
                <h2 id="attempts-heading">Attempts</h2>
              </div>
              <div className="px-5 pb-3">
                <QuestionSetAttemptList attempts={retainedAttempts} origin={origin} />
              </div>
            </div>
          </section>
        </div>
      </div>
    );
  if (!content || content.courseId !== courseId)
    return (
      <QuestionSetUnavailable
        title="Question set not found"
        backTo={origin?.questionSetReturnTo ?? `/course/${courseId}/questions`}
      >
        It may have been removed or belong to another course. Return to Questions to choose a set.
      </QuestionSetUnavailable>
    );
  const unfinishedAttempts = retainedAttempts
    .filter((attempt) => attempt.status !== 'complete')
    .sort((a, b) => b.updatedAt - a.updatedAt);
  const unfinished =
    unfinishedAttempts.find(
      (attempt) => attempt.receipt.contentRevisionId === content.contentRevisionId,
    ) ?? unfinishedAttempts[0];
  // Attempts retain their original questions and marking. A later edit needs a fresh attempt.
  const previousVersion =
    unfinished && unfinished.receipt.contentRevisionId !== content.contentRevisionId;
  const resuming = unfinished && !previousVersion;
  const marks = questionSetMarks(content);
  const openAttempt = (id: string) =>
    navigate(`/course/${courseId}/question-sets/${setId}/attempts/${id}`, { state: origin });
  return (
    <div className="course-column course-body">
      <EditorHead title={content.title} data-tight {...back}>
        {canEditLessons(course) && resolveLessonViewMode(course) === 'edit' && !course.archived && (
          <Link
            className={buttonClassName('ghost', 'md')}
            state={origin}
            to={`/course/${courseId}/question-sets/${setId}/edit`}
          >
            Edit
          </Link>
        )}
      </EditorHead>
      <div className="editor-body">
        {!resuming && (
          <EditorKinds
            label="Attempt mode"
            semantics="pressed"
            options={MODE_OPTIONS}
            value={mode}
            onChange={setMode}
          />
        )}
        <section className="sheet" aria-labelledby="questions-heading">
          <div>
            <div className="sheet-line">
              <h2 id="questions-heading">Questions</h2>
              <span className="sheet-count pr-2">
                {marks} {marks === 1 ? 'mark' : 'marks'}
              </span>
            </div>
            <ol className="px-5 pb-3">
              {flattenQuestionSet(content).map((row) => {
                const marks = nodeMarks(row.node);
                return (
                  <li
                    key={row.id}
                    className="flex min-w-0 items-baseline gap-3 py-2.5"
                    style={{ marginLeft: row.depth * 20 }}
                  >
                    <span className="w-8 shrink-0 text-sm text-ink-faint tabular-nums">
                      {row.label}
                    </span>
                    <MarkdownView
                      source={row.node.prompt}
                      className="qs-question-line min-w-0 flex-1"
                    />
                    <span className="shrink-0 whitespace-nowrap text-sm text-ink-faint tabular-nums">
                      {marks} {marks === 1 ? 'mark' : 'marks'}
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
        {retainedAttempts.length > 0 && (
          <section className="sheet" aria-labelledby="attempts-heading">
            <div>
              <div className="sheet-line">
                <h2 id="attempts-heading">Attempts</h2>
              </div>
              <div className="px-5 pb-4">
                <QuestionSetAttemptList attempts={retainedAttempts} origin={origin} />
                <QuestionSetEvidencePanel content={content} attempts={retainedAttempts} />
              </div>
            </div>
          </section>
        )}
      </div>
      <EditorFoot
        label="Attempt this set"
        error={error}
        tally={
          resuming
            ? unfinished.mode === 'paper'
              ? 'Paper attempt'
              : 'Practice attempt'
            : undefined
        }
      >
        <Button
          variant="primary"
          size="lg"
          data-lead
          aria-busy={starting}
          disabled={starting || course.archived}
          onClick={() => {
            if (resuming) {
              void openAttempt(unfinished.id);
              return;
            }
            setStarting(true);
            setError('');
            void startQuestionSetAttempt(setId!, mode)
              .then((attempt) => openAttempt(attempt.id))
              .catch((cause) => {
                setError(cause instanceof Error ? cause.message : 'Could not start this attempt.');
                setStarting(false);
              });
          }}
        >
          {previousVersion ? 'Start latest version' : unfinished ? 'Resume' : 'Start'}
        </Button>
        {previousVersion && (
          <Button
            variant="ghost"
            size="lg"
            disabled={starting || course.archived}
            onClick={() => void openAttempt(unfinished.id)}
          >
            Resume previous version
          </Button>
        )}
      </EditorFoot>
    </div>
  );
}
