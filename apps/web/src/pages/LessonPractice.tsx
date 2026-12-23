import { useCallback } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PageLoading } from '../components/ui/PageLoadingBoundary';
import { StudyFlowMessage } from '../components/learn/StudyFlowMessage';
import { StudyFrame } from '../components/learn/StudyFrame';
import { PomodoroProvider } from '../hooks/PomodoroContext';
import { useLessonCourse } from '../state/useCourseData';
import { LearnMode } from './LearnMode';

const started = () => {};

/** Practising one lesson, or a whole course until every card is right, on the Study page. */
export function LessonPractice() {
  const { courseId, lessonId } = useParams<{ courseId: string; lessonId: string }>();
  const lessonCourse = useLessonCourse(lessonId);
  const navigate = useNavigate();
  const leave = useCallback(() => void navigate('/'), [navigate]);
  if (lessonId && lessonCourse === undefined) return <PageLoading />;
  const id = courseId ?? lessonCourse?.id;
  if (!id) return <StudyFlowMessage title="Lesson not found" onExit={leave} />;
  return (
    <PomodoroProvider>
      <StudyFrame courseId={id} started onStart={started} leaveLabel="Back">
        <LearnMode />
      </StudyFrame>
    </PomodoroProvider>
  );
}
