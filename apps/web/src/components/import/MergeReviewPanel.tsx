import {
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from 'react';
import { useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import type { Note } from '@lacuna/core/db/types';
import { db } from '../../db/schema';
import {
  useCourse,
  useCourseCardProjections,
  useLessons,
  usePendingMergeReview,
} from '../../state/useCourseData';
import {
  acceptAllMergeReview,
  acceptMergeReviewItems,
  rejectMergeReviewItems,
} from '../../db/mergeImport';
import { pruneUnchangedCardConflicts } from '../../db/mergeReview';
import { useActionFocus } from '../../hooks/useActionFocus';
import { useVirtualList } from '../../hooks/useVirtualList';
import { COURSE_PAGE_FRAME, COURSE_PAGE_TITLE } from '../course/coursePageLayout';
import { AppLink } from '../ui/AppLink';
import { Button } from '../ui/Button';
import { ChevronLeftIcon } from '../ui/icons';
import { MeasuredHeight } from '../ui/MeasuredHeight';
import { PageLoading } from '../ui/PageLoadingBoundary';
import { StepSwap, type StepDeparture } from '../ui/StepSwap';
import { MergeChangeList, MERGE_REVIEW_GRID } from './MergeChangeList';
import { MergeReviewRow } from './MergeReviewRow';
import { buildMergeReviewRows, type ReviewRowModel } from './mergeReviewRows';

export function MergeReviewPanel() {
  const { courseId } = useParams<{ courseId: string }>();
  const course = useCourse(courseId);
  const review = usePendingMergeReview(courseId);
  const lessons = useLessons(courseId);
  const cards = useCourseCardProjections(courseId);
  const notes = useLiveQuery(async () => {
    if (!courseId) return [] as Note[];
    const courseLessons = await db.lessons.where('courseId').equals(courseId).primaryKeys();
    return courseLessons.length ? db.notes.where('lessonId').anyOf(courseLessons).toArray() : [];
  }, [courseId]);
  const [query, setQuery] = useState('');
  const search = useDeferredValue(query.trim().toLowerCase());
  const [activeKey, setActiveKey] = useState<string>();
  const [transition, setTransition] = useState<{ direction: number; departure?: StepDeparture }>({
    direction: 0,
  });
  const [pending, setPending] = useState(false);
  const applying = useRef(false);
  const retryTarget = useRef<HTMLElement | null>(null);
  const [error, setError] = useState('');
  const [checkedReviewId, setCheckedReviewId] = useState<string>();
  const [announcement, setAnnouncement] = useState('');
  const [decision, setDecision] = useState<{
    key?: string;
    index: number;
    result: string;
    beforeCount: number;
  } | null>(null);
  const back = useRef<HTMLAnchorElement>(null);
  const activeRow = useRef<HTMLButtonElement>(null);
  const workspace = useRef<HTMLElement>(null);
  const { remember, restore } = useActionFocus();
  const rows = useMemo(
    () => buildMergeReviewRows(review, lessons, notes, cards),
    [review, lessons, notes, cards],
  );
  const ordered = useMemo(() => [...rows.updates, ...rows.removals, ...rows.conflicts], [rows]);
  const filtered = useMemo(
    () =>
      ordered.filter(
        (row) =>
          !search ||
          [
            row.title,
            row.kind,
            row.status,
            ...row.fields.flatMap((field) => [field.before, field.after]),
          ].some((value) => value.toLowerCase().includes(search)),
      ),
    [ordered, search],
  );
  const selected = filtered.findIndex((row) => row.key === activeKey);
  const currentIndex =
    selected < 0 ? Math.min(decision?.index ?? 0, filtered.length - 1) : selected;
  const current = filtered[currentIndex];
  const pinnedIndices = useMemo(() => [currentIndex], [currentIndex]);
  const reviewId = review?.id;
  const loaded =
    course !== undefined &&
    review !== undefined &&
    (!reviewId || checkedReviewId === reviewId) &&
    lessons !== undefined &&
    notes !== undefined &&
    cards !== undefined;
  const list = useVirtualList({
    enabled: loaded && ordered.length > 0,
    itemCount: filtered.length,
    estimateSize: 50,
    overscan: 8,
    pinnedIndices,
  });

  useEffect(() => {
    if (!reviewId) return;
    let active = true;
    void pruneUnchangedCardConflicts(reviewId)
      .catch(() => {
        if (active)
          setError('Could not check for unchanged conflicts. Reopen the review to try again.');
      })
      .finally(() => {
        if (active) setCheckedReviewId(reviewId);
      });
    return () => {
      active = false;
    };
  }, [reviewId]);

  useLayoutEffect(() => {
    if (!pending && error) {
      restore(retryTarget.current);
      retryTarget.current = null;
    }
  }, [error, pending, restore]);

  useLayoutEffect(() => {
    if (pending || !decision || review === undefined) return;
    if (
      decision.key
        ? ordered.some((row) => row.key === decision.key)
        : ordered.length >= decision.beforeCount
    )
      return;
    // Keep the neighbouring selection after the resolved card leaves the queue.
    setActiveKey(current?.key);
    const element = ordered.length ? (activeRow.current ?? workspace.current) : back.current;
    restore(element);
    if (element === activeRow.current && element && document.activeElement === element)
      element.scrollIntoView?.({ block: 'nearest' });
    setAnnouncement(
      `${decision.result} ${ordered.length ? `${ordered.length} change${ordered.length === 1 ? '' : 's'} remaining.` : 'All changes reviewed.'}`,
    );
    setDecision(null);
  }, [current, decision, ordered, pending, restore, review]);

  const apply = async (accept: boolean, row?: ReviewRowModel) => {
    if (!review || applying.current) return;
    applying.current = true;
    retryTarget.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    remember();
    setPending(true);
    setError('');
    setDecision({
      key: row?.key,
      index: row ? currentIndex : 0,
      result: accept ? (row ? 'Accepted.' : 'Updates accepted.') : 'Kept your version.',
      beforeCount: ordered.length,
    });
    if (row)
      setTransition({
        direction: 0,
        departure: { from: row.key, side: accept ? 'right' : 'left' },
      });
    try {
      if (!row) await acceptAllMergeReview(review.id);
      else
        await (accept ? acceptMergeReviewItems : rejectMergeReviewItems)(review.id, [
          { kind: row.kind, entityId: row.entityId },
        ]);
    } catch {
      setDecision(null);
      setError('Could not apply this decision. Try again.');
    } finally {
      applying.current = false;
      setPending(false);
    }
  };

  function selectIndex(index: number) {
    const row = filtered[index];
    if (!row) return;
    setTransition({ direction: Math.sign(index - currentIndex) });
    setActiveKey(row.key);
    list.scrollToIndex(index);
  }

  function navigateReview(event: KeyboardEvent<HTMLElement>) {
    if (
      !current ||
      pending ||
      event.defaultPrevented ||
      event.altKey ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.nativeEvent.isComposing ||
      !(event.target instanceof Element) ||
      !event.target.closest('[data-merge-row]')
    )
      return;
    const index = {
      ArrowDown: currentIndex + 1,
      ArrowUp: currentIndex - 1,
      Home: 0,
      End: filtered.length - 1,
    }[event.key];
    if (index !== undefined) {
      event.preventDefault();
      // Focus moves after React attaches the selected row ref, including virtual rows.
      if (filtered[index] && index !== currentIndex) {
        focusRow.current = true;
        selectIndex(index);
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      workspace.current
        ?.querySelector<HTMLButtonElement>('[data-merge-incoming]:not([inert] *)')
        ?.focus();
    }
  }

  const focusRow = useRef(false);
  useLayoutEffect(() => {
    if (focusRow.current) activeRow.current?.focus({ preventScroll: true });
    focusRow.current = false;
  }, [current?.key]);

  if (!loaded) return <PageLoading />;

  const createdCount = review
    ? review.diff.creates.lessons.length +
      review.diff.creates.notes.length +
      review.diff.creates.cards.length
    : 0;
  const sourceLabel = course?.distributedCopy?.sourceLabel;
  const headerLine = sourceLabel
    ? `Update from ${sourceLabel} (revision ${review?.revision})`
    : `Revision ${review?.revision}`;
  const hasBulkChanges = rows.updates.length + rows.removals.length > 0;
  return (
    <div className={`${COURSE_PAGE_FRAME} py-6 md:py-8`}>
      <AppLink
        ref={back}
        to={courseId ? `/course/${courseId}` : '/'}
        className="mb-6 inline-flex min-h-11 items-center gap-1.5 text-sm text-ink-faint transition-colors hover:text-ink active:text-ink"
      >
        <ChevronLeftIcon width={16} height={16} />
        Back to course
      </AppLink>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {review && (
        <header className="mb-8">
          <h1 className={COURSE_PAGE_TITLE}>{course?.name ?? 'Course update'}</h1>
          <p className="mt-1 text-sm text-ink-soft">{headerLine}</p>
        </header>
      )}
      {createdCount > 0 && (
        <p className="mb-8 text-sm text-ink-faint">
          {createdCount} new item{createdCount === 1 ? ' was' : 's were'} added automatically.
        </p>
      )}
      {error && (
        <p role="alert" className="mb-4 text-sm text-negative">
          {error}
        </p>
      )}
      {ordered.length ? (
        <section
          ref={workspace}
          tabIndex={-1}
          onKeyDown={navigateReview}
          aria-label="Merge review"
          className="space-y-8 focus:shadow-none"
        >
          {hasBulkChanges && (
            <div className="flex flex-wrap items-center justify-end gap-3">
              {rows.removals.length > 0 && (
                <p className="text-xs text-ink-soft">Accept all includes removals.</p>
              )}
              <Button variant="primary" disabled={pending} onClick={() => void apply(true)}>
                Accept all
              </Button>
            </div>
          )}
          <div className={MERGE_REVIEW_GRID}>
            <MergeChangeList
              items={filtered}
              describe={(row) => ({
                id: row.key,
                title: row.title,
                status: row.status,
                context: row.kind,
              })}
              list={list}
              activeIndex={currentIndex}
              activeRow={activeRow}
              query={query}
              onQuery={(value) => {
                setTransition({ direction: 0 });
                setQuery(value);
              }}
              onSelect={selectIndex}
            />
            <div className="min-w-0">
              <MeasuredHeight>
                <StepSwap stepKey={current?.key ?? 'empty'} {...transition}>
                  {current ? (
                    <MergeReviewRow
                      row={current}
                      incomingAction={
                        current.status === 'Removal' || current.conflictRemoval
                          ? 'Remove'
                          : current.status === 'Conflict'
                            ? 'Use incoming'
                            : 'Accept'
                      }
                      onDecision={(accept) => void apply(accept, current)}
                      pending={pending}
                    />
                  ) : (
                    <p className="py-12 text-center text-sm text-ink-soft">
                      No items match your search.
                    </p>
                  )}
                </StepSwap>
              </MeasuredHeight>
            </div>
          </div>
        </section>
      ) : (
        <div className="rounded-3xl bg-surface card-surface p-6 text-center md:p-8">
          <p className="text-sm text-ink-soft">
            {review
              ? 'Everything in this update has been reviewed.'
              : 'This course is up to date. There is nothing to review.'}
          </p>
        </div>
      )}
    </div>
  );
}
