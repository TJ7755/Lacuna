import { useLiveQuery } from 'dexie-react-hooks';
import { useLocation } from 'react-router-dom';
import { AppLink as Link } from '../ui/AppLink';
import {
  listQuestionSetsForAssessment,
  listQuestionSetsForCard,
  listQuestionSetsForLesson,
} from '../../questions/questionSetRepository';

export function RelatedQuestionSets({
  courseId,
  lessonId,
  assessmentId,
  cardId,
  onNavigate,
}: {
  courseId: string;
  lessonId?: string;
  assessmentId?: string;
  cardId?: string;
  onNavigate?: () => void;
}) {
  const location = useLocation();
  const sets = useLiveQuery(
    () => {
      if (lessonId) return listQuestionSetsForLesson(courseId, lessonId);
      if (assessmentId) return listQuestionSetsForAssessment(courseId, assessmentId);
      if (cardId) return listQuestionSetsForCard(courseId, cardId, 'target');
      return Promise.resolve([]);
    },
    [courseId, lessonId, assessmentId, cardId],
    [],
  );
  if (!sets.length) return null;
  const search = new URLSearchParams(location.search);
  if (assessmentId) search.set('exam', assessmentId);
  const state = {
    questionSetReturnTo: location.pathname + (search.size ? `?${search}` : ''),
    questionSetReturnLabel: lessonId
      ? 'Back to lesson'
      : assessmentId
        ? 'Back to exam'
        : 'Back to Cards',
  };
  return (
    <section aria-label="Practice questions">
      <h3 className="text-[15px] font-semibold text-ink-soft">Practice questions</h3>
      <ul className="mt-1">
        {sets.map((set) => (
          <li key={set.id}>
            <Link
              className="-mx-3.5 block rounded-2xl px-3.5 py-2.5 text-ink transition-colors hover:bg-ink/[0.045]"
              to={`/course/${courseId}/question-sets/${set.id}`}
              state={state}
              onClick={() => onNavigate?.()}
            >
              {set.title}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
