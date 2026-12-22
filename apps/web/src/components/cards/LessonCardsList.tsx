// The lesson's cards as plain rows: the question, its answer and when it next comes up, both
// sides rendered so maths shows as maths; an occlusion card leads with its diagram. A row opens
// the lesson's complete cards at that card, and in Edit mode offers its editor. Bulk management
// (selecting, deleting, importing, linking) lives with the complete cards.

import { lazy, Suspense } from 'react';
import { useLocation } from 'react-router-dom';
import type { Card } from '@lacuna/core/db/types';
import { occlusionForRegionId, resolveOcclusionAnswerText } from '../../db/occlusionGeneration';
import { useOcclusions } from '../../state/useCourseData';
import { originFrom } from '../../utils/editorOrigin';
import { AppLink as Link } from '../ui/AppLink';
import { EditIcon } from '../ui/icons';
import { cardScheduleLabel, orderOcclusionSiblings, plainFront } from './lessonCardRow';
import { OcclusionThumbnail } from './OcclusionThumbnail';
import { ScheduleChip } from './ScheduleChip';
import './cardRows.css';

const CardContent = lazy(() =>
  import('./CardContent').then((module) => ({ default: module.CardContent })),
);

/** Rows shown before the list hands over to the lesson's complete cards. */
const VISIBLE_ROWS = 8;

export function LessonCardsList({
  courseId,
  lessonId,
  cards,
  editable,
}: {
  courseId: string;
  lessonId: string;
  cards: Card[];
  editable: boolean;
}) {
  const origin = originFrom(useLocation(), 'Back to lesson');
  const cardsPath = `/course/${courseId}/lesson/${lessonId}/cards`;
  const now = Date.now();
  const occlusions = useOcclusions(courseId);
  const visible = orderOcclusionSiblings(cards, occlusions ?? []).slice(0, VISIBLE_ROWS);

  return (
    <section aria-labelledby="lesson-cards-heading">
      <h2 id="lesson-cards-heading" className="sr-only">
        Cards in this lesson
      </h2>
      <ul className="card-rows">
        {visible.map((card) => {
          const occlusion =
            card.occlusionRegionId && occlusions
              ? occlusionForRegionId(occlusions, card.occlusionRegionId)
              : undefined;
          const name = plainFront(card);
          return (
            <li key={card.id} className="card-row" data-editable={editable || undefined}>
              <Link
                to={`${cardsPath}?card=${encodeURIComponent(card.id)}`}
                state={origin}
                aria-label={`View card: ${name}`}
                className="card-row-open"
              />
              <div className="card-row-side card-row-clamp">
                {occlusion ? (
                  <OcclusionThumbnail card={card} occlusion={occlusion} />
                ) : (
                  <Suspense fallback={name}>
                    <CardContent card={card} side="front" />
                  </Suspense>
                )}
              </div>
              <div className="card-row-side card-row-clamp">
                {occlusion && card.occlusionRegionId ? (
                  resolveOcclusionAnswerText(occlusion, card.occlusionRegionId)
                ) : (
                  <Suspense fallback={null}>
                    <CardContent card={card} side="back" />
                  </Suspense>
                )}
              </div>
              <div className="card-row-end">
                <ScheduleChip schedule={cardScheduleLabel(card, now)} />
                {editable && (
                  <Link
                    to={`/course/${courseId}/lesson/${lessonId}/cards/${card.id}/edit`}
                    aria-label="Edit card"
                    title="Edit"
                    className="card-row-edit"
                  >
                    <EditIcon width={16} height={16} />
                  </Link>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <Link to={cardsPath} state={origin} className="card-rows-all">
        All {cards.length} {cards.length === 1 ? 'card' : 'cards'}
      </Link>
    </section>
  );
}
