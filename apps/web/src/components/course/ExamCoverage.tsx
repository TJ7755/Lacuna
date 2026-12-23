import { useMemo } from 'react';
import { useCourseColours } from '../../state/ShellCourseData';
import type { Card, Lesson } from '@lacuna/core/db/types';
import type { CourseBar } from '../../state/courseBars';
import { countOf } from '../../utils/plural';
import { CardStrip } from './CardStrip';

/** Every card of the course, in lesson order: those on the exam stand, the rest lie low. */
export function ExamCoverage({
  courseId,
  lessons,
  cards,
  covered,
  excluded,
}: {
  courseId: string;
  lessons: readonly Lesson[];
  cards: readonly Card[];
  covered: { cards: readonly Card[]; coveredLessons: readonly Lesson[] };
  excluded: readonly string[];
}) {
  const hue = useCourseColours().get(courseId);
  const bars = useMemo(() => {
    const on = new Set(covered.cards.map((card) => card.id));
    const out = new Set(excluded);
    const order = new Map(lessons.map((lesson, index) => [lesson.id, index]));
    const place = (card: Card) => order.get(card.primaryLessonId ?? '') ?? order.size;
    return [...cards]
      .sort((a, b) => place(a) - place(b))
      .map((card): CourseBar => {
        const chosen = on.has(card.id);
        return {
          cardId: card.id,
          recall: chosen ? 1 : out.has(card.id) ? 0 : 0.3,
          state: chosen ? 'due' : 'rest',
        };
      });
  }, [cards, covered, excluded, lessons]);
  return (
    <div className="exam-coverage">
      <CardStrip courseId={`exam:${courseId}`} bars={bars} hue={hue} />
      <p role="status">
        {countOf(covered.coveredLessons.length, 'lesson')}, {countOf(covered.cards.length, 'card')}
      </p>
    </div>
  );
}
