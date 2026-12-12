import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCourse, createCourseCard } from '../db/repository';
import { reviewHistoryEntryForCard } from '@lacuna/core/db/reviewHistory';
import { searchCardsInScope } from '@lacuna/core/db/search';
import { db } from '../db/schema';
import { render, renderHook, waitFor } from '@testing-library/react';
import { ShellCourseDataProvider, useShellCards } from './ShellCourseData';
import { useSearchData } from './useSearchData';

beforeEach(async () => {
  await Promise.all([
    db.cards.clear(),
    db.courses.clear(),
    db.courseAssessments.clear(),
    db.lessons.clear(),
    db.notes.clear(),
    db.questions.clear(),
    db.reviewHistory.clear(),
  ]);
});

describe('useSearchData', () => {
  it('shares the shell card read and follows edits while search is open', async () => {
    const course = await createCourse('Biology');
    const card = await createCourseCard(course.id, 'front_back', 'Before', 'Answer');
    const reads = vi.spyOn(db.cards, 'toArray');
    let search: ReturnType<typeof useSearchData>;
    function Search() {
      search = useSearchData();
      return null;
    }
    function Consumer() {
      return useShellCards() ? <Search /> : null;
    }
    const { unmount } = render(
      <ShellCourseDataProvider>
        <Consumer />
      </ShellCourseDataProvider>,
    );
    try {
      await waitFor(() => expect(search?.cards[0]?.front).toBe('Before'));
      expect(reads).toHaveBeenCalledTimes(1);
      await db.cards.update(card.id, { front: 'After' });
      await waitFor(() => expect(search?.cards[0]?.front).toBe('After'));
      expect(reads).toHaveBeenCalledTimes(2);
    } finally {
      unmount();
      reads.mockRestore();
    }
  });

  it('loads searchable card projections without reading review history', async () => {
    const course = await createCourse('Biology');
    const card = await createCourseCard(course.id, 'front_back', 'Cell membrane', 'Phospholipid');
    await db.cards.update(card.id, { lapses: 8, tags: ['cells'] });
    await db.reviewHistory.put(
      reviewHistoryEntryForCard(card, {
        timestamp: Date.now(),
        grade: 1,
        responseTimeSec: 4,
        distracted: false,
        stabilityBefore: 1,
        stabilityAfter: 0.5,
        difficultyBefore: 5,
        difficultyAfter: 6,
        retrievabilityAtReview: 0.8,
      }),
    );

    const reviewHistoryRead = vi.spyOn(db.reviewHistory, 'where').mockImplementation(() => {
      throw new Error('Search read review history');
    });

    try {
      const { result } = renderHook(useSearchData);
      await waitFor(() => expect(result.current).toBeDefined());
      const data = result.current!;

      expect(data.cards).toHaveLength(1);
      expect(data.cards[0]).toMatchObject({
        id: card.id,
        front: 'Cell membrane',
        lapses: 8,
        tags: ['cells'],
        history: [],
      });
      expect(
        searchCardsInScope('cell tag:cells is:leech', data, { parseQuery: true }).map(
          (result) => result.card.id,
        ),
      ).toEqual([card.id]);
    } finally {
      reviewHistoryRead.mockRestore();
    }
  });
});
