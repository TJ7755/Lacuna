import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { COURSE_PAGE_TITLE } from '../../components/course/coursePageLayout';
import { AnimatedDisclosure } from '../../components/ui/AnimatedDisclosure';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { ChevronDownIcon, ChevronLeftIcon, ChevronRightIcon } from '../../components/ui/icons';
import { MeasuredHeight } from '../../components/ui/MeasuredHeight';
import { MOTION_DURATION } from '../../components/ui/motion';
import { SegmentedPills } from '../../components/ui/SegmentedPills';
import { StepSwap, stepSwapTiming } from '../../components/ui/StepSwap';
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
      const duration = stepSwapTiming(getMotionMultiplier()).duration * 1000;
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
  courseName,
  preview,
  files,
  busy,
  onEdit,
  onApply,
}: {
  courseName: string;
  preview: Preview;
  files: CourseFile[];
  busy: boolean;
  onEdit: () => void;
  onApply: (decisions: MergeDecisions) => void;
}) {
  const items = useMemo(() => reviewItems(preview), [preview]);
  const [activeId, setActiveId] = useState(items[0]?.id);
  const [filter, setFilter] = useState<'all' | 'conflicts'>('all');
  const [query, setQuery] = useState('');
  const [lessonsOpen, setLessonsOpen] = useState(false);
  const [motionSpeed] = useMotionSpeed();
  const feedbackDuration = `${MOTION_DURATION.feedback * speedMultiplier(motionSpeed)}s`;
  const deferredQuery = useDeferredValue(query.trim().toLowerCase());
  const [decisions, setDecisions] = useState<MergeDecisions>({ notes: {}, cards: {}, images: {} });
  const conflicts = items.filter(isConflict).length;
  const filtered = useMemo(
    () =>
      items.filter(
        (item) =>
          (filter !== 'conflicts' || isConflict(item)) &&
          (!deferredQuery ||
            [
              item.lesson,
              item.current?.title,
              item.current?.body,
              ...item.incoming.flatMap(({ source, content }) => [
                source,
                content.title,
                content.body,
              ]),
            ].some((value) => value?.toLowerCase().includes(deferredQuery))),
      ),
    [items, filter, deferredQuery],
  );
  const currentIndex = Math.max(
    filtered.findIndex((item) => item.id === activeId),
    0,
  );
  const current = filtered[currentIndex];
  const currentDecision = current && decisions[current.kind][current.key];
  const resolveMedia = useFileMedia(files, current, currentDecision?.edited);
  const [direction, setDirection] = useState(0);
  const activeRow = useRef<HTMLButtonElement>(null);
  const invalidEdit = items.some((item) => itemEditError(item, decisions[item.kind][item.key]));
  const hasChanges = Boolean(items.length || preview.newLessons.length);
  const pinnedIndices = useMemo(() => [currentIndex], [currentIndex]);
  const { totalHeight, virtualItems, containerRef, scrollToIndex } = useVirtualList({
    itemCount: filtered.length,
    estimateSize: 50,
    overscan: 8,
    pinnedIndices,
  });

  function selectIndex(index: number, focus = false) {
    const item = filtered[index];
    if (!item) return;
    setDirection(index === currentIndex ? 0 : index > currentIndex ? 1 : -1);
    setActiveId(item.id);
    scrollToIndex(index);
    if (focus) requestAnimationFrame(() => activeRow.current?.focus({ preventScroll: true }));
  }

  function navigateRows(event: KeyboardEvent<HTMLButtonElement>) {
    const index =
      event.key === 'ArrowDown'
        ? currentIndex + 1
        : event.key === 'ArrowUp'
          ? currentIndex - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? filtered.length - 1
              : null;
    if (index === null) return;
    event.preventDefault();
    selectIndex(index, true);
  }

  function setDecision(item: ReviewItem, value: CourseMergeDecision) {
    onEdit();
    setDecisions((previous) => ({
      ...previous,
      [item.kind]: { ...previous[item.kind], [item.key]: value },
    }));
  }

  return (
    <section aria-labelledby="merge-workspace-title" className="space-y-8">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <h1 id="merge-workspace-title" tabIndex={-1} className={COURSE_PAGE_TITLE}>
          Merge into {courseName}
        </h1>
        <Button
          variant="primary"
          disabled={busy || !hasChanges || invalidEdit}
          onClick={() => onApply(decisions)}
        >
          Merge
        </Button>
      </header>
      {preview.excluded > 0 && (
        <p className="text-sm text-ink-soft">
          Questions, question sets and sequences stay in their source courses.
        </p>
      )}
      {preview.newLessons.length > 0 && (
        <div className="text-sm">
          <Button
            variant="ghost"
            size="sm"
            className="-ml-3"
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
      <div
        className={cn(
          'grid items-start gap-7',
          items.length > 1 && 'lg:grid-cols-[minmax(12rem,0.85fr)_minmax(0,2.65fr)]',
        )}
      >
        {items.length > 1 && (
          <div className="min-w-0 space-y-4">
            <Input
              type="search"
              aria-label="Find a change"
              placeholder="Search"
              className="mt-0"
              value={query}
              onChange={(event) => {
                setDirection(0);
                setQuery(event.target.value);
              }}
            />
            {conflicts > 0 && conflicts < items.length && (
              <SegmentedPills
                label="Changes to show"
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'conflicts', label: 'Conflicts' },
                ]}
                value={filter}
                onChange={(value) => {
                  setDirection(0);
                  setFilter(value);
                }}
                size="sm"
              />
            )}
            <div className="max-h-[min(34rem,52vh)] overflow-y-auto" aria-label="Merge changes">
              <div ref={containerRef} className="relative" style={{ height: totalHeight }}>
                {virtualItems.map(({ index, start }) => {
                  const item = filtered[index];
                  const active = current?.id === item.id;
                  const title = item.current?.title || item.incoming[0].content.title;
                  const status = decisions[item.kind][item.key]
                    ? 'Reviewed'
                    : isConflict(item)
                      ? 'Conflict'
                      : 'New';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      ref={active ? activeRow : undefined}
                      tabIndex={active ? 0 : -1}
                      aria-current={active || undefined}
                      aria-label={`${title}, ${item.lesson}, ${status}`}
                      title={`${title} (${item.lesson})`}
                      className={cn(
                        'absolute inset-x-0 flex h-11 items-center rounded-xl px-3 text-left text-sm transition-colors',
                        active
                          ? 'bg-ink/10 font-semibold text-ink'
                          : 'text-ink-soft hover:bg-ink/5',
                      )}
                      style={{
                        transform: `translateY(${start}px)`,
                        transitionDuration: feedbackDuration,
                      }}
                      onClick={() => selectIndex(index)}
                      onKeyDown={navigateRows}
                    >
                      <span className="min-w-0 truncate">{title}</span>
                    </button>
                  );
                })}
              </div>
              {!filtered.length && (
                <p className="py-2 text-sm text-ink-soft">No matching changes.</p>
              )}
            </div>
          </div>
        )}
        <div className="min-w-0 space-y-4">
          {current && (
            <>
              <MeasuredHeight>
                <StepSwap stepKey={current.id} direction={direction}>
                  <MergeItemEditor
                    item={current}
                    decision={currentDecision}
                    onChange={(decision) => setDecision(current, decision)}
                    resolveMedia={resolveMedia}
                    disabled={busy}
                  />
                </StepSwap>
              </MeasuredHeight>
              {filtered.length > 1 && (
                <div className="flex items-center justify-end gap-2">
                  <Button
                    variant="ghost"
                    className="w-11 px-0!"
                    aria-label="Previous change"
                    title="Previous change"
                    disabled={currentIndex <= 0}
                    onClick={() => selectIndex(currentIndex - 1)}
                  >
                    <ChevronLeftIcon width={18} height={18} />
                  </Button>
                  <span className="sr-only" aria-live="polite">
                    {currentIndex + 1} of {filtered.length}
                  </span>
                  <Button
                    variant="ghost"
                    className="w-11 px-0!"
                    aria-label="Next change"
                    title="Next change"
                    disabled={currentIndex >= filtered.length - 1}
                    onClick={() => selectIndex(currentIndex + 1)}
                  >
                    <ChevronRightIcon width={18} height={18} />
                  </Button>
                </div>
              )}
            </>
          )}
          {!hasChanges && (
            <p className="text-sm text-ink-soft">There is no new content to merge.</p>
          )}
        </div>
      </div>
    </section>
  );
}
