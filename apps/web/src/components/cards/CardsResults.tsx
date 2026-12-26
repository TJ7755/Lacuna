import { memo, useMemo } from 'react';
import { m as motion } from 'motion/react';
import type {
  Card,
  Lesson,
  Occlusion,
  SchedulingUnitRecord,
  Sequence,
} from '@lacuna/core/db/types';
import { AppLink as Link } from '../ui/AppLink';
import { MOTION_EASING } from '../ui/motion';
import { arrivalDelay } from '../../pages/settings/arrivalDelay';
import { CardList } from './CardList';
import { CardSections } from './CardSections';
import { courseCardListContext } from './cardListContext';

const NO_SEQUENCES: Sequence[] = [];
const NO_OCCLUSIONS: Occlusion[] = [];
const NO_CARDS: Card[] = [];

function groupByLesson<T extends { primaryLessonId: string | null }>(
  rows: readonly T[],
): Map<string | null, T[]> {
  const map = new Map<string | null, T[]>();
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const key = row.primaryLessonId ?? null;
    const list = map.get(key);
    if (list) list.push(row);
    else map.set(key, [row]);
  }
  return map;
}

/** Keep the image lists out of urgent URL/input renders until the deferred result changes. */
export const CardsResults = memo(function CardsResults({
  courseId,
  courseName,
  multiplier,
  lessonsWithCards,
  unassigned,
  byLesson,
  shownCount,
  backingDecks,
  assignableLessons,
  sequences,
  occlusions,
  onSelectModeChange,
  go,
}: {
  courseId: string;
  courseName: string;
  multiplier: number;
  lessonsWithCards: Lesson[];
  unassigned: Card[];
  byLesson: Map<string, Card[]>;
  shownCount: number;
  backingDecks: Map<string | null, SchedulingUnitRecord> | undefined;
  assignableLessons: AssignableLesson[];
  sequences: Sequence[];
  occlusions: Occlusion[];
  onSelectModeChange: (selectMode: boolean) => void;
  go: (to: string) => void;
}) {
  const sequencesByLesson = useMemo(() => groupByLesson(sequences), [sequences]);
  const occlusionsByLesson = useMemo(() => groupByLesson(occlusions), [occlusions]);
  return (
    <CardSections
      entranceWindowMs={
        (0.45 * multiplier +
          arrivalDelay(lessonsWithCards.length - (unassigned.length ? 0 : 1), multiplier)) *
        1000
      }
      sections={[...lessonsWithCards, ...(unassigned.length ? [null] : [])]}
      cardCount={shownCount}
      sectionKey={(lesson) => lesson?.id ?? 'unassigned'}
    >
      {(lesson, index, previouslyMounted) => (
        <motion.div
          initial={!previouslyMounted && multiplier > 0 ? { opacity: 0, y: 14 } : false}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: 0.45 * multiplier,
            delay: arrivalDelay(index, multiplier),
            ease: MOTION_EASING.emphasised,
          }}
        >
          {lesson ? (
            <LessonBucket
              courseId={courseId}
              lesson={lesson}
              cards={byLesson.get(lesson.id) ?? NO_CARDS}
              deck={backingDecks?.get(lesson.id)}
              assignableLessons={assignableLessons}
              sequences={sequencesByLesson.get(lesson.id) ?? NO_SEQUENCES}
              occlusions={occlusionsByLesson.get(lesson.id) ?? NO_OCCLUSIONS}
              onSelectModeChange={onSelectModeChange}
              go={go}
            />
          ) : (
            <UnassignedBucket
              courseId={courseId}
              courseName={courseName}
              cards={unassigned}
              deck={backingDecks?.get(null)}
              assignableLessons={assignableLessons}
              sequences={sequencesByLesson.get(null) ?? NO_SEQUENCES}
              occlusions={occlusionsByLesson.get(null) ?? NO_OCCLUSIONS}
              onSelectModeChange={onSelectModeChange}
              go={go}
            />
          )}
        </motion.div>
      )}
    </CardSections>
  );
});

const SECTION_CLASS = 'pb-6';

interface AssignableLesson {
  id: string;
  name: string;
}

function LessonBucket({
  courseId,
  lesson,
  cards,
  deck,
  assignableLessons,
  sequences,
  occlusions,
  onSelectModeChange,
  go,
}: {
  courseId: string;
  lesson: Lesson;
  cards: Card[];
  deck: SchedulingUnitRecord | undefined;
  assignableLessons: AssignableLesson[];
  sequences: Sequence[];
  occlusions: Occlusion[];
  onSelectModeChange: (selectMode: boolean) => void;
  go: (to: string) => void;
}) {
  const heading = (
    <h2 className="min-w-0 flex-1 text-[15px] font-semibold text-ink-soft">
      <Link
        to={`/course/${courseId}/lesson/${lesson.id}`}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
      >
        {lesson.name} <span className="font-normal tabular-nums">{cards.length}</span>
      </Link>
    </h2>
  );
  return (
    <section className={SECTION_CLASS}>
      {deck ? (
        <CardList
          heading={heading}
          cards={cards}
          context={courseCardListContext({
            schedulingConfig: deck,
            courseId,
            primaryLessonId: lesson.id,
            importTargetName: lesson.name,
          })}
          hideHeader
          stickyHeader
          onSelectModeChange={onSelectModeChange}
          courseId={courseId}
          assignableLessons={assignableLessons}
          onEditCard={(card) => go(`/course/${courseId}/lesson/${lesson.id}/cards/${card.id}/edit`)}
          sequences={sequences}
          onEditSequence={(sequenceId) => go(`/course/${courseId}/sequence/${sequenceId}/edit`)}
          occlusions={occlusions}
          onEditOcclusion={(occlusionId) => go(`/course/${courseId}/occlusion/${occlusionId}/edit`)}
        />
      ) : (
        <div className="mb-3">{heading}</div>
      )}
    </section>
  );
}

function UnassignedBucket({
  courseId,
  courseName,
  cards,
  deck,
  assignableLessons,
  sequences,
  occlusions,
  onSelectModeChange,
  go,
}: {
  courseId: string;
  courseName: string;
  cards: Card[];
  deck: SchedulingUnitRecord | undefined;
  assignableLessons: AssignableLesson[];
  sequences: Sequence[];
  occlusions: Occlusion[];
  onSelectModeChange: (selectMode: boolean) => void;
  go: (to: string) => void;
}) {
  const heading = (
    <h2 className="flex min-h-11 items-center gap-2 text-[15px] font-semibold text-ink-soft">
      Unassigned <span className="font-normal tabular-nums">{cards.length}</span>
    </h2>
  );
  return (
    <section className={SECTION_CLASS}>
      {deck ? (
        <CardList
          heading={heading}
          cards={cards}
          context={courseCardListContext({
            schedulingConfig: deck,
            courseId,
            primaryLessonId: null,
            importTargetName: courseName,
          })}
          hideHeader
          stickyHeader
          onSelectModeChange={onSelectModeChange}
          courseId={courseId}
          assignableLessons={assignableLessons}
          onEditCard={(card) => go(`/course/${courseId}/cards/${card.id}/edit`)}
          sequences={sequences}
          onEditSequence={(sequenceId) => go(`/course/${courseId}/sequence/${sequenceId}/edit`)}
          occlusions={occlusions}
          onEditOcclusion={(occlusionId) => go(`/course/${courseId}/occlusion/${occlusionId}/edit`)}
        />
      ) : (
        <div className="mb-3">{heading}</div>
      )}
    </section>
  );
}
