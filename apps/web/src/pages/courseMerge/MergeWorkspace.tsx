import {
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { m as motion } from 'motion/react';
import { AnimatedDisclosure } from '../../components/ui/AnimatedDisclosure';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { ChevronDownIcon } from '../../components/ui/icons';
import { MeasuredHeight } from '../../components/ui/MeasuredHeight';
import { MOTION_DURATION, motionTransition } from '../../components/ui/motion';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import {
  StepSwap,
  stepCardExitDuration,
  stepSwapTiming,
  type StepDeparture,
} from '../../components/ui/StepSwap';
import { StudyDrawing } from '../../components/ui/StudyDrawing';
import { cn } from '../../components/ui/cn';
import { assetUrl, backupAssetToMediaAsset, referencedAssetHashes, toBlob } from '../../db/assets';
import type { CourseFile } from '../../db/courseFile';
import {
  mergeCardTextType,
  type CourseMergeDecision,
  type previewCourseMerge,
} from '../../db/mergeCourses';
import { useVirtualList } from '../../hooks/useVirtualList';
import { getMotionMultiplier, speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { itemEditError, MergeItemEditor, type ReviewItem } from './MergeItemEditor';

type Preview = Awaited<ReturnType<typeof previewCourseMerge>>;
export type MergeDecisions = Record<ReviewItem['kind'], Record<string, CourseMergeDecision>>;
type ReviewQueue = 'pending' | 'included' | 'skipped';

const REVIEW_QUEUES = [
  { value: 'pending', label: 'To review' },
  { value: 'included', label: 'Included' },
  { value: 'skipped', label: 'Skipped' },
] as const;

function reviewItems(preview: Preview): ReviewItem[] {
  const lessons = new Map([
    ...preview.storedLessons.map((lesson) => [lesson.id, lesson.name] as const),
    ...preview.newLessons.map(
      (lesson) => [lesson.key, lesson.incoming?.n ?? 'New lesson'] as const,
    ),
  ]);
  const noteFields = (note: { name: string; content: string }) => ({
    title: note.name,
    body: note.content,
  });
  const cardFields = (card: Preview['cardItems'][number]['incoming'][number]['content']) => ({
    title: card.front,
    body: card.back,
    cloze: card.type === 'cloze',
    textType: mergeCardTextType(card),
    payload: card.payload,
  });
  const byLesson = (key: string | null) => (key ? (lessons.get(key) ?? 'Lesson') : 'Card bank');
  return [
    ...preview.noteItems.map((item): ReviewItem => ({
      id: `note:${item.key}`,
      key: item.key,
      kind: 'notes',
      lesson: byLesson(item.lessonKey),
      current: item.existing && noteFields(item.existing.content),
      incoming: item.incoming.map(({ source, content }) => ({
        source,
        content: noteFields(content),
      })),
    })),
    ...preview.cardItems.map((item): ReviewItem => ({
      id: `card:${item.key}`,
      key: item.key,
      kind: 'cards',
      paired: item.paired,
      lesson: byLesson(item.lessonKey),
      current: item.existing && cardFields(item.existing.content),
      incoming: item.incoming.map(({ source, content }) => ({
        source,
        content: cardFields(content),
      })),
    })),
    ...preview.imageItems.map((item): ReviewItem => ({
      id: `image:${item.key}`,
      key: item.key,
      kind: 'images',
      lesson: byLesson(item.lessonKey),
      incoming: [
        {
          source: item.source,
          content: { title: item.content.name, body: '', image: item.content },
        },
      ],
    })),
  ].sort(
    (a, b) =>
      Number(isConflict(b)) - Number(isConflict(a)) || a.lesson.localeCompare(b.lesson, 'en-GB'),
  );
}

function isConflict(item: ReviewItem) {
  return Boolean(item.current) || item.incoming.length > 1;
}

function useFileMedia(
  files: CourseFile[],
  active: ReviewItem | undefined,
  edited?: CourseMergeDecision['edited'],
) {
  const [urls, setUrls] = useState<ReadonlyMap<string, string>>(() => new Map());
  const assets = useMemo(
    () =>
      new Map(files.flatMap((file) => file.assets.map((asset) => [asset.hash, asset] as const))),
    [files],
  );
  const contents = [active?.current, ...(active?.incoming.map((entry) => entry.content) ?? [])];
  const hashes = new Set(
    contents.flatMap((content) =>
      content
        ? [
            ...referencedAssetHashes(content.title),
            ...referencedAssetHashes(content.body),
            ...(content.image ? [content.image.assetHash] : []),
          ]
        : [],
    ),
  );
  if (edited)
    for (const hash of referencedAssetHashes(`${edited.title}\n${edited.body}`)) hashes.add(hash);
  const hashKey = [...hashes].sort().join(' ');
  useEffect(() => {
    const next = new Map<string, string>();
    for (const hash of hashKey.split(' ')) {
      const asset = assets.get(hash);
      if (!asset) continue;
      const media = backupAssetToMediaAsset(asset);
      next.set(hash, URL.createObjectURL(toBlob(media.blob, media.mimeType)));
    }
    setUrls(next);
    return () => {
      if (next.size === 0) return;
      // The outgoing item remains visible during the shared step transition.
      const multiplier = getMotionMultiplier();
      const duration =
        Math.max(stepSwapTiming(multiplier).duration, stepCardExitDuration(multiplier)) * 1000;
      window.setTimeout(() => next.forEach((url) => URL.revokeObjectURL(url)), duration);
    };
  }, [assets, hashKey]);
  return (markdown: string) => {
    let resolved = markdown;
    for (const hash of referencedAssetHashes(markdown)) {
      const url = urls.get(hash);
      if (url) resolved = resolved.replaceAll(assetUrl(hash), url);
    }
    return resolved;
  };
}

export function MergeWorkspace({
  preview,
  files,
  busy,
  onEdit,
  onApply,
}: {
  preview: Preview;
  files: CourseFile[];
  busy: boolean;
  onEdit: () => void;
  onApply: (decisions: MergeDecisions) => void;
}) {
  const items = useMemo(() => reviewItems(preview), [preview]);
  const [activeId, setActiveId] = useState<string | undefined>(items[0]?.id);
  const [queue, setQueue] = useState<ReviewQueue>('pending');
  const [reviewed, setReviewed] = useState<Record<string, ReviewQueue>>({});
  const [source, setSource] = useState<{ id: string; index: number }>();
  const [query, setQuery] = useState('');
  const [lessonsOpen, setLessonsOpen] = useState(false);
  const [motionSpeed] = useMotionSpeed();
  const multiplier = speedMultiplier(motionSpeed);
  const feedbackDuration = `${MOTION_DURATION.feedback * multiplier}s`;
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());
  const [decisions, setDecisions] = useState<MergeDecisions>({ notes: {}, cards: {}, images: {} });
  const queuedItems = useMemo(
    () => items.filter((item) => (reviewed[item.id] ?? 'pending') === queue),
    [items, queue, reviewed],
  );
  const counts = { pending: 0, included: 0, skipped: 0 };
  for (const item of items) counts[reviewed[item.id] ?? 'pending']++;
  const filtered = useMemo(
    () =>
      queuedItems.filter(
        (item) =>
          !deferredQuery ||
          [
            item.lesson,
            item.current?.title,
            item.current?.body,
            ...item.incoming.flatMap(({ source, content }) => [
              source,
              content.title,
              content.body,
            ]),
          ].some((value) => value?.toLowerCase().includes(deferredQuery)),
      ),
    [queuedItems, deferredQuery],
  );
  const currentIndex = Math.max(
    filtered.findIndex((item) => item.id === activeId),
    0,
  );
  const current = filtered[currentIndex];
  const stepKey = `${queue}:${current?.id ?? 'empty'}`;
  const currentDecision = current && decisions[current.kind][current.key];
  const sourceIndex = current && source?.id === current.id ? source.index : 0;
  const resolveMedia = useFileMedia(files, current, currentDecision?.edited);
  const [transition, setTransition] = useState<{
    direction: number;
    departure?: StepDeparture;
  }>({ direction: 0 });
  const [lastDecision, setLastDecision] = useState<{ category: ReviewQueue; title: string }>();
  const activeRow = useRef<HTMLButtonElement>(null);
  const focusNextRow = useRef(false);
  const workspace = useRef<HTMLElement>(null);
  const invalidEdit = items.some(
    (item) =>
      reviewed[item.id] === 'included' && itemEditError(item, decisions[item.kind][item.key]),
  );
  const hasChanges = Boolean(preview.newLessons.length || counts.included);
  const pinnedIndices = useMemo(() => [currentIndex], [currentIndex]);
  const { totalHeight, virtualItems, containerRef, scrollToIndex } = useVirtualList({
    enabled: queuedItems.length > 0,
    itemCount: filtered.length,
    estimateSize: 50,
    overscan: 8,
    pinnedIndices,
  });

  function selectIndex(index: number, focus = false, departure?: StepDeparture) {
    const item = filtered[index];
    if (!item) return;
    const direction = index === currentIndex ? 0 : index > currentIndex ? 1 : -1;
    setTransition({ direction, departure });
    if (focus && item.id === current?.id) activeRow.current?.focus({ preventScroll: true });
    else focusNextRow.current = focus;
    setActiveId(item.id);
    scrollToIndex(index);
  }

  useLayoutEffect(() => {
    if (!focusNextRow.current) return;
    focusNextRow.current = false;
    (activeRow.current ?? workspace.current)?.focus({ preventScroll: true });
  }, [stepKey]);

  useEffect(() => {
    (activeRow.current ?? workspace.current)?.focus({ preventScroll: true });
  }, []);

  function navigateReview(event: KeyboardEvent<HTMLElement>) {
    if (
      !current ||
      busy ||
      event.defaultPrevented ||
      event.ctrlKey ||
      event.metaKey ||
      event.altKey ||
      event.shiftKey ||
      event.repeat ||
      event.nativeEvent.isComposing
    )
      return;
    const target = event.target;
    if (
      !(target instanceof Element) ||
      target.closest('input,textarea,select,[contenteditable],[role="radiogroup"],a')
    )
      return;
    const key = event.key.toLowerCase();
    const otherButton = target.closest('button:not([data-merge-row])');
    const queueOrNavigation = target.closest('[aria-label="Review queue"],[data-merge-navigation]');
    if (otherButton && !queueOrNavigation) return;
    const skip = key === 's' || key === 'arrowleft';
    if (skip || key === 'enter' || key === 'arrowright') {
      if (otherButton && (key === 'enter' || key === 's')) return;
      event.preventDefault();
      event.stopPropagation();
      const value = skip
        ? { primary: -1 }
        : currentDecision?.edited
          ? currentDecision
          : {
              ...currentDecision,
              primary: sourceIndex,
              copies: currentDecision?.copies?.filter((copy) => copy !== sourceIndex),
            };
      if (!itemEditError(current, value)) setDecision(current, value, true);
      return;
    }
    const index =
      key === 'arrowdown'
        ? currentIndex + 1
        : key === 'arrowup'
          ? currentIndex - 1
          : key === 'home'
            ? 0
            : key === 'end'
              ? filtered.length - 1
              : null;
    if (index === null) return;
    event.preventDefault();
    event.stopPropagation();
    selectIndex(index, true);
  }

  function setDecision(item: ReviewItem, value: CourseMergeDecision, complete = false) {
    onEdit();
    setDecisions((previous) => ({
      ...previous,
      [item.kind]: { ...previous[item.kind], [item.key]: value },
    }));
    if (!complete || itemEditError(item, value)) return;
    const category =
      value.primary < 0 && !value.edited && !value.copies?.length ? 'skipped' : 'included';
    const departure: StepDeparture = {
      from: stepKey,
      side: category === 'included' ? 'right' : 'left',
    };
    setLastDecision({ category, title: item.current?.title || item.incoming[0].content.title });
    setReviewed((previous) => ({ ...previous, [item.id]: category }));
    const next = filtered[currentIndex + 1] ?? filtered[currentIndex - 1];
    if (next) selectIndex(filtered.indexOf(next), true, departure);
    else if (category !== queue) {
      setTransition({ direction: 0, departure });
      setActiveId(undefined);
      if (queue !== 'pending' && queuedItems.length === 1) {
        setQueue('pending');
        setQuery('');
      }
      workspace.current?.focus({ preventScroll: true });
    }
  }

  function applyReviewed() {
    const reviewedDecisions: MergeDecisions = { notes: {}, cards: {}, images: {} };
    for (const item of items) {
      reviewedDecisions[item.kind][item.key] =
        reviewed[item.id] === 'included' ? decisions[item.kind][item.key] : { primary: -1 };
    }
    onApply(reviewedDecisions);
  }

  return (
    <section
      ref={workspace}
      tabIndex={-1}
      onKeyDown={navigateReview}
      aria-label="Merge review"
      className="space-y-8 focus:shadow-none"
    >
      <span role="status" className="sr-only">
        {lastDecision &&
          `${lastDecision.category === 'included' ? 'Included' : 'Skipped'} ${lastDecision.title}`}
      </span>
      <div className="flex flex-wrap items-start justify-between gap-4">
        {items.length > 0 && (
          <SegmentedPills
            label="Review queue"
            semantics="pressed"
            options={REVIEW_QUEUES.map(({ label, value }) => {
              const count = counts[value];
              const acknowledged = multiplier > 0 && lastDecision?.category === value;
              return {
                value,
                ariaLabel: `${label}, ${count} ${count === 1 ? 'item' : 'items'}`,
                disabled: value !== 'pending' && count === 0,
                label: (
                  <span className="inline-flex items-center gap-2">
                    {label}
                    <span className="relative inline-grid min-w-5 place-items-center rounded-full bg-ink/10 px-1.5 tabular-nums">
                      {acknowledged && (
                        <motion.span
                          key={count}
                          aria-hidden="true"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: [0, 1, 0] }}
                          transition={{
                            ...motionTransition('milestone', multiplier),
                            times: [0, 0.28, 1],
                          }}
                          className={cn(
                            'pointer-events-none absolute inset-0 rounded-full',
                            value === 'included' ? 'bg-positive/25' : 'bg-ink/20',
                          )}
                        />
                      )}
                      <span className="relative">{count}</span>
                    </span>
                  </span>
                ),
              };
            })}
            value={queue}
            onChange={(value) => {
              if (value === queue) return;
              setTransition({ direction: 0 });
              setActiveId(undefined);
              setQuery('');
              setQueue(value);
              const scrollPane = containerRef.current?.parentElement;
              if (scrollPane) scrollPane.scrollTop = 0;
            }}
            size="sm"
          />
        )}
        <div className="ml-auto flex flex-wrap items-start gap-3">
          {preview.newLessons.length > 0 && (
            <div className="text-sm">
              <Button
                variant="ghost"
                size="sm"
                aria-expanded={lessonsOpen}
                aria-controls="merge-new-lessons"
                onClick={() => setLessonsOpen(!lessonsOpen)}
              >
                New lessons
                <ChevronDownIcon
                  width={16}
                  height={16}
                  className={cn('transition-transform', lessonsOpen && 'rotate-180')}
                  style={{ transitionDuration: feedbackDuration }}
                />
              </Button>
              <div id="merge-new-lessons">
                <AnimatedDisclosure open={lessonsOpen} innerClassName="pt-2">
                  <ul className="space-y-1 pl-4 text-ink">
                    {preview.newLessons.map((lesson) => (
                      <li key={lesson.key}>{lesson.incoming?.n}</li>
                    ))}
                  </ul>
                </AnimatedDisclosure>
              </div>
            </div>
          )}
          <Button
            variant="primary"
            className="disabled:bg-ink/10! disabled:text-ink-soft! disabled:opacity-100!"
            disabled={busy || !hasChanges || invalidEdit}
            onClick={applyReviewed}
          >
            Merge
          </Button>
        </div>
      </div>
      {preview.excluded > 0 && (
        <p className="text-sm text-ink-soft">
          Questions, question sets and sequences stay in their source courses.
        </p>
      )}
      <div
        className={cn(
          '@container grid items-start gap-7',
          items.length > 0 && 'lg:grid-cols-[minmax(12rem,0.85fr)_minmax(0,2.65fr)]',
        )}
      >
        {queuedItems.length > 0 && (
          <div className="min-w-0 space-y-4">
            <Input
              type="search"
              aria-label="Find a change"
              placeholder="Search"
              className="mt-0! rounded-2xl! border-line! focus:border-ink-soft! focus-visible:shadow-none"
              value={query}
              onChange={(event) => {
                setTransition({ direction: 0 });
                setQuery(event.target.value);
              }}
            />
            <div className="max-h-[min(34rem,52vh)] overflow-y-auto" aria-label="Merge changes">
              <div ref={containerRef} className="relative" style={{ height: totalHeight }}>
                {virtualItems.map(({ index, start }) => {
                  const item = filtered[index];
                  const active = current?.id === item.id;
                  const title = item.current?.title || item.incoming[0].content.title;
                  const status =
                    queue === 'included'
                      ? 'Included'
                      : queue === 'skipped'
                        ? 'Skipped'
                        : isConflict(item)
                          ? 'Conflict'
                          : 'New';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-merge-row
                      ref={active ? activeRow : undefined}
                      tabIndex={active ? 0 : -1}
                      aria-current={active || undefined}
                      aria-label={`${title}, ${item.lesson}, ${status}`}
                      title={`${title} (${item.lesson})`}
                      className={cn(
                        'absolute inset-x-0 flex h-11 items-center rounded-2xl px-3 text-left text-sm transition-[color,background-color,transform]',
                        active
                          ? 'bg-ink/10 font-semibold text-ink'
                          : 'text-ink-soft hover:bg-ink/5',
                      )}
                      style={{
                        transform: `translateY(${start}px)`,
                        transitionDuration: feedbackDuration,
                      }}
                      onClick={() => selectIndex(index)}
                    >
                      <span className="min-w-0 truncate">{title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
        <div className={cn('min-w-0 space-y-4', items.length > 0 && 'lg:col-start-2')}>
          {items.length > 0 && (
            <>
              <MeasuredHeight>
                <StepSwap stepKey={stepKey} {...transition}>
                  {current ? (
                    <MergeItemEditor
                      item={current}
                      decision={currentDecision}
                      sourceIndex={sourceIndex}
                      onSourceChange={(index) => setSource({ id: current.id, index })}
                      onChange={(decision, complete) => setDecision(current, decision, complete)}
                      resolveMedia={resolveMedia}
                      disabled={busy}
                    />
                  ) : queuedItems.length > 0 ? (
                    <p role="status" className="py-12 text-center text-sm text-ink-soft">
                      No items match your search.
                    </p>
                  ) : (
                    // Centre across the grid while the outgoing card keeps its column.
                    <div className="ms-[calc(100%_-_100cqi)] flex min-h-56 w-[100cqi] flex-col items-center justify-center gap-4 px-4 py-8 text-center">
                      <StudyDrawing kind="course" />
                      <h2 className="font-display text-2xl">
                        {invalidEdit
                          ? 'Check your edits'
                          : hasChanges
                            ? 'Ready to merge'
                            : 'Nothing to merge'}
                      </h2>
                    </div>
                  )}
                </StepSwap>
              </MeasuredHeight>
              {filtered.length > 1 && (
                <div data-merge-navigation className="flex items-center justify-end gap-2">
                  <Button
                    variant="ghost"
                    className="w-11 px-0! focus-visible:bg-ink/15"
                    aria-label="Previous change"
                    title="Previous change"
                    disabled={currentIndex <= 0}
                    onClick={() => selectIndex(currentIndex - 1)}
                  >
                    <ChevronDownIcon width={18} height={18} className="rotate-180" />
                  </Button>
                  <span className="sr-only" aria-live="polite">
                    {currentIndex + 1} of {filtered.length}
                  </span>
                  <Button
                    variant="ghost"
                    className="w-11 px-0! focus-visible:bg-ink/15"
                    aria-label="Next change"
                    title="Next change"
                    disabled={currentIndex >= filtered.length - 1}
                    onClick={() => selectIndex(currentIndex + 1)}
                  >
                    <ChevronDownIcon width={18} height={18} />
                  </Button>
                </div>
              )}
            </>
          )}
          {!items.length && !preview.newLessons.length && (
            <p className="text-sm text-ink-soft">There is no new content to merge.</p>
          )}
        </div>
      </div>
    </section>
  );
}
