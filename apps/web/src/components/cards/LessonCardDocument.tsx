import { useState, type ComponentProps } from 'react';
import { AnimatePresence, m as motion } from 'motion/react';
import { isLeech } from '@lacuna/core/fsrs/leech';
import type { Card, Course, Occlusion, Sequence } from '@lacuna/core/db/types';
import { useLocation, useNavigate } from 'react-router-dom';
import { baseItemId } from '../../db/sequenceGeneration';
import { occlusionForRegionId } from '../../db/occlusionGeneration';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { originFrom } from '../../utils/editorOrigin';
import { ExpandingSheet } from '../ui/ExpandingSheet';
import { Button } from '../ui/Button';
import { cn } from '../ui/cn';
import { FlagIcon, TagIcon } from '../ui/icons';
import { MOTION_DURATION, MOTION_EASING, motionTransition } from '../ui/motion';
import { SelectionMark } from '../course/CourseCardParts';
import { CardContent } from './CardContent';
import { CardKindIcon } from './CardKindIcon';
import { cardScheduleLabel, plainFront } from './lessonCardRow';
import { ScheduleChip } from './ScheduleChip';
import { StructuredCardAnswer } from '../items/StructuredCardAnswer';
import type { CardList } from './CardList';

/** Matches CardRow's entry stagger so card lists across Lacuna arrive with one rhythm. */
const STAGGER_STEP_S = 0.03;
const STAGGER_CAP_S = 0.25;

export function LessonCardDocument({
  card,
  course,
  lessonId,
  position,
  count,
  staggerIndex = 0,
  skipAnimation = false,
  editable,
  sequences,
  occlusions,
  selection,
}: {
  card: Card;
  course: Course;
  lessonId: string;
  position: number;
  count: number;
  staggerIndex?: number;
  skipAnimation?: boolean;
  editable: boolean;
  sequences: Sequence[];
  occlusions: Occlusion[];
  selection?: Parameters<NonNullable<ComponentProps<typeof CardList>['renderCards']>>[0];
}) {
  const [enlarged, setEnlarged] = useState<{ side: 'front' | 'back'; anchor: HTMLElement } | null>(
    null,
  );
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  const navigate = useNavigate();
  const location = useLocation();
  const occlusion = card.occlusionRegionId
    ? occlusionForRegionId(occlusions, card.occlusionRegionId)
    : undefined;
  const sequence = card.sequenceItemId
    ? sequences.find((owner) =>
        owner.items.some((item) => item.id === baseItemId(card.sequenceItemId!)),
      )
    : undefined;
  const generated = Boolean(card.occlusionRegionId || card.sequenceItemId);
  const linked = Boolean(selection?.linkedCardIds?.has(card.id));
  const selecting = selection?.selectMode === true;
  const selectable = selecting && !generated && !linked;
  const isSelected = selectable && selection.selected.has(card.id);
  const nonSelectable = selecting && !selectable;
  const ownerPath = occlusion
    ? `occlusion/${occlusion.id}`
    : sequence
      ? `sequence/${sequence.id}`
      : null;

  const tags = card.tags ?? [];
  const leech = isLeech(card);
  const flagged = card.flagged === true;
  const schedule = cardScheduleLabel(card, Date.now());
  const canEdit = editable && !selecting && (!generated || Boolean(ownerPath));
  const canUnlink = Boolean(editable && linked && selection?.onUnlinkCard);
  const hasActions = canEdit || canUnlink;

  return (
    <motion.article
      id={`lesson-card-${card.id}`}
      data-lesson-card={card.id}
      aria-label={`Card ${position} of ${count}`}
      tabIndex={-1}
      initial={skipAnimation || m === 0 ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={m > 0 ? { opacity: 0, y: -4 } : undefined}
      transition={
        skipAnimation
          ? { duration: 0, delay: 0 }
          : {
              duration: MOTION_DURATION.feedback * m,
              ease: MOTION_EASING.standard,
              delay: Math.min(staggerIndex * STAGGER_STEP_S, STAGGER_CAP_S) * m,
            }
      }
      className={cn(
        'lesson-card-document group relative rounded-2xl px-5 py-4 card-surface outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent-ink',
        isSelected
          ? 'bg-accent-soft'
          : selectable
            ? 'bg-surface hover:bg-ink/[0.03]'
            : 'bg-surface hover:bg-surface-raised',
        nonSelectable && 'opacity-45',
      )}
    >
      {selectable && (
        <button
          type="button"
          aria-label={`Select card: ${plainFront(card)}`}
          aria-pressed={isSelected}
          onClick={() => selection.onToggle(card.id)}
          className="absolute inset-0 z-10 cursor-pointer rounded-2xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-ink"
        />
      )}

      <div className="flex items-start gap-3 sm:gap-4">
        <AnimatePresence initial={false}>
          {selectable && (
            <motion.span
              key="selection-mark"
              initial={m > 0 ? { opacity: 0, width: 0 } : false}
              animate={{ opacity: 1, width: 'auto' }}
              exit={m > 0 ? { opacity: 0, width: 0 } : undefined}
              transition={motionTransition('feedback', m)}
              className="mt-0.5 flex shrink-0 overflow-hidden"
            >
              <SelectionMark selected={isSelected} />
            </motion.span>
          )}
        </AnimatePresence>

        <div className="min-w-0 flex-1">
          {occlusion ? (
            <div className="grid gap-4 min-[900px]:grid-cols-2">
              {(['front', 'back'] as const).map((side) => (
                <section
                  key={side}
                  aria-label={side === 'front' ? 'Front' : 'Back'}
                  className="min-w-0"
                >
                  <CardContent card={card} side={side} occlusion={occlusion} />
                  <Button
                    variant="ghost"
                    size="sm"
                    className="mt-2"
                    onClick={(event) => setEnlarged({ side, anchor: event.currentTarget })}
                  >
                    Enlarge diagram
                  </Button>
                </section>
              ))}
            </div>
          ) : (
            <>
              <section aria-label="Front" className="min-w-0 text-[15px] font-semibold text-ink">
                <CardContent card={card} side="front" enlargeImages />
              </section>
              <section aria-label="Back" className="mt-1.5 min-w-0 text-sm text-ink-soft">
                {card.payload ? (
                  <StructuredCardAnswer payload={card.payload} />
                ) : (
                  <CardContent card={card} side="back" enlargeImages />
                )}
              </section>
            </>
          )}

          {tags.length > 0 && (
            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <TagIcon width={13} height={13} className="text-ink-faint" />
              {tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-full border border-line px-2 py-0.5 text-xs text-ink-soft"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Desktop hover devices swap resting metadata for actions in one cell, matching CardRow;
            narrow and touch screens stack actions beneath the metadata so nothing is hidden. */}
        <div className="flex shrink-0 flex-col items-end gap-1.5 sm:[@media(hover:hover)]:grid sm:[@media(hover:hover)]:items-start sm:[@media(hover:hover)]:justify-items-end">
          <div
            className={cn(
              'flex flex-col items-end gap-1 transition-opacity',
              hasActions &&
                'sm:[@media(hover:hover)]:[grid-area:1/1] sm:[@media(hover:hover)]:group-hover:pointer-events-none sm:[@media(hover:hover)]:group-hover:opacity-0 sm:[@media(hover:hover)]:group-focus-within:pointer-events-none sm:[@media(hover:hover)]:group-focus-within:opacity-0',
            )}
          >
            <div className="flex min-h-6 items-center gap-1.5">
              <CardKindIcon card={card} />
              <ScheduleChip schedule={schedule} />
            </div>
            {(flagged || leech || linked) && (
              <span className="flex items-center gap-1.5 whitespace-nowrap text-xs text-ink-faint">
                {flagged && (
                  <FlagIcon
                    width={12}
                    height={12}
                    className="text-accent-ink"
                    aria-label="Flagged"
                  />
                )}
                {leech && (
                  <span
                    title={`Failed ${card.lapses} times. Consider rewording or splitting this card.`}
                    className="font-semibold text-negative"
                  >
                    Leech
                  </span>
                )}
                {linked && <span className="font-semibold text-accent-ink">Linked</span>}
              </span>
            )}
          </div>

          {hasActions && (
            <div className="flex flex-wrap items-center justify-end gap-1 transition-opacity sm:[@media(hover:hover)]:[grid-area:1/1] sm:[@media(hover:hover)]:opacity-0 sm:[@media(hover:hover)]:focus-within:opacity-100 sm:[@media(hover:hover)]:group-hover:opacity-100 sm:[@media(hover:hover)]:group-focus-within:opacity-100">
              {canEdit && (
                <Button
                  data-card-edit
                  variant="ghost"
                  size="sm"
                  onClick={() =>
                    void navigate(
                      generated
                        ? `/course/${course.id}/${ownerPath}/edit`
                        : `/course/${course.id}/lesson/${lessonId}/cards/${card.id}/edit`,
                      {
                        state: originFrom(
                          location,
                          generated ? 'Lesson cards' : 'Back to lesson cards',
                        ),
                      },
                    )
                  }
                >
                  {occlusion ? 'Edit diagram' : sequence ? 'Edit sequence' : 'Edit'}
                </Button>
              )}
              {canUnlink && (
                <Button variant="ghost" size="sm" onClick={() => selection?.onUnlinkCard?.(card)}>
                  Remove from lesson
                </Button>
              )}
            </div>
          )}
        </div>
      </div>

      <AnimatePresence>
        {enlarged && occlusion && (
          <ExpandingSheet
            autoFocusSelector="[data-dialog-close]"
            anchor={enlarged.anchor}
            onClose={() => setEnlarged(null)}
            closeLabel="Close diagram"
            maxWidth={1100}
            face={(id) => (
              <h2 id={id} className="p-6 pr-16 font-display text-xl">
                {occlusion.name}
              </h2>
            )}
          >
            <div className="p-6 pt-0">
              <CardContent card={card} side={enlarged.side} occlusion={occlusion} />
            </div>
          </ExpandingSheet>
        )}
      </AnimatePresence>
    </motion.article>
  );
}
