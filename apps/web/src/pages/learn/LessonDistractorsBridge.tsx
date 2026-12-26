import { useEffect } from 'react';
import { useLessonDistractors } from '../../jev/lessonDistractors';
import type { LessonChoiceCard } from './simpleLearnQuestions';

/** Bridge hook loaded only during Simple lesson introduction sessions. */
export default function LessonDistractorsBridge({
  lessonId,
  cards,
  onRankings,
}: {
  lessonId: string | undefined;
  cards: readonly LessonChoiceCard[];
  onRankings: (rankings: ReadonlyMap<string, readonly string[]>) => void;
}) {
  const rankings = useLessonDistractors(lessonId, cards);
  useEffect(() => {
    onRankings(rankings);
  }, [rankings, onRankings]);
  return null;
}
