import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { ChevronLeftIcon, ChevronRightIcon } from '../../components/ui/icons';
import { SectionCard } from '../../components/ui/SectionCard';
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
import { getMotionMultiplier } from '../../state/motionSpeed';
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
  preview,
  files,
  busy,
  onBack,
  onEdit,
  onApply,
}: {
  preview: Preview;
  files: CourseFile[];
  busy: boolean;
  onBack: () => void;
  onEdit: () => void;
  onApply: (decisions: MergeDecisions) => void;
}) {
  const items = useMemo(() => reviewItems(preview), [preview]);
  const [activeId, setActiveId] = useState(items[0]?.id);
  const [filter, setFilter] = useState<'all' | 'conflicts'>('all');
  const [query, setQuery] = useState('');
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
    estimateSize: 65,
    overscan: 8,
    pinnedIndices,
  });
  const workspaceTitle = useRef<HTMLHeadingElement>(null);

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
    <section aria-labelledby="merge-workspace-title" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 id="merge-workspace-title" ref={workspaceTitle} tabIndex={-1} className="sr-only">
            Merge editor
          </h2>
          <p className="mt-1 text-sm text-ink-soft">
            {[
              conflicts
                ? `${conflicts} ${conflicts === 1 ? 'conflict' : 'conflicts'}`
                : 'No conflicts',
              preview.newLessons.length
                ? `${preview.newLessons.length} new ${preview.newLessons.length === 1 ? 'lesson' : 'lessons'}`
                : '',
              preview.duplicates
                ? `${preview.duplicates} ${preview.duplicates === 1 ? 'duplicate' : 'duplicates'} skipped`
                : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="ghost" disabled={busy} onClick={onBack}>
            Change sources
          </Button>
          <Button
            variant="primary"
            disabled={busy || !hasChanges || invalidEdit}
            onClick={() => onApply(decisions)}
          >
            Apply merge
          </Button>
        </div>
      </div>
      {preview.excluded > 0 && (
        <p className="text-sm text-ink-soft">
          Questions, question sets and sequences stay in their source courses.
        </p>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(13rem,0.85fr)_minmax(0,2.3fr)]">
        <SectionCard as="div" compact className="min-w-0 space-y-3">
          <Input
            type="search"
            aria-label="Find a change"
            placeholder="Find a change"
            className="mt-0"
            value={query}
            onChange={(event) => {
              setDirection(0);
              setQuery(event.target.value);
            }}
          />
          <SegmentedPills
            label="Changes to show"
            options={[
              { value: 'all', label: 'All changes' },
              { value: 'conflicts', label: 'Conflicts' },
            ]}
            value={filter}
            onChange={(value) => {
              setDirection(0);
              setFilter(value);
            }}
            size="sm"
          />
          <div
            className="max-h-[min(34rem,52vh)] overflow-y-auto -mx-2 px-2"
            aria-label="Merge changes"
          >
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
                    aria-label={`${title} · ${status} · ${item.lesson}`}
                    className={cn(
                      'absolute left-0 right-0 flex h-[61px] flex-col items-start justify-center gap-1 rounded-xl px-3 text-left transition-colors',
                      active ? 'bg-accent/15 text-ink' : 'text-ink-soft hover:bg-ink/5',
                    )}
                    style={{ transform: `translateY(${start}px)` }}
                    onClick={() => selectIndex(index)}
                    onKeyDown={navigateRows}
                  >
                    <span className="max-w-full truncate text-sm font-semibold">{title}</span>
                    <span className="max-w-full truncate text-xs">
                      {item.lesson} · {status}
                    </span>
                  </button>
                );
              })}
            </div>
            {!filtered.length && <p className="py-2 text-sm text-ink-soft">No matching changes.</p>}
          </div>
        </SectionCard>
        <div className="min-w-0 space-y-4">
          {preview.newLessons.length > 0 && (
            <div className="flex flex-wrap gap-x-2 gap-y-1 text-sm text-ink-soft">
              <span className="font-semibold">New lessons</span>
              <span>{preview.newLessons.map((lesson) => lesson.incoming?.n).join(', ')}</span>
            </div>
          )}
          {current && (
            <>
              <StepSwap stepKey={current.id} direction={direction}>
                <MergeItemEditor
                  item={current}
                  decision={currentDecision}
                  onChange={(decision) => setDecision(current, decision)}
                  resolveMedia={resolveMedia}
                  disabled={busy}
                />
              </StepSwap>
              {filtered.length > 1 && (
                <div className="flex items-center justify-between gap-2">
                  <Button
                    variant="ghost"
                    disabled={currentIndex <= 0}
                    onClick={() => selectIndex(currentIndex - 1)}
                  >
                    <ChevronLeftIcon width={16} height={16} /> Previous
                  </Button>
                  <span className="text-xs text-ink-soft" aria-live="polite">
                    {currentIndex + 1} of {filtered.length}
                  </span>
                  <Button
                    variant="ghost"
                    disabled={currentIndex >= filtered.length - 1}
                    onClick={() => selectIndex(currentIndex + 1)}
                  >
                    Next <ChevronRightIcon width={16} height={16} />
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
