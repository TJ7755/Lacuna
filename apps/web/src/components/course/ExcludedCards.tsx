import { useMemo, useState } from 'react';
import type { Card, Lesson, LessonCardLink } from '@lacuna/core/db/types';
import { plainFront } from '../cards/lessonCardRow';
import { SearchIcon } from '../ui/icons';
import { TickRow } from './TickRow';
import './courseRows.css';

/** The exam's cards by lesson, each once. An unticked card is left out of this exam only. */
export function ExcludedCards({
  lessons,
  cards,
  links,
  excluded,
  onChange,
}: {
  lessons: readonly Lesson[];
  cards: readonly Card[];
  links: readonly LessonCardLink[];
  excluded: readonly string[];
  onChange: (ids: string[]) => void;
}) {
  const [query, setQuery] = useState('');
  const byLesson = useMemo(() => {
    const linked = new Set(links.map((link) => `${link.lessonId} ${link.cardId}`));
    const seen = new Set<string>();
    return lessons.map((lesson) => ({
      lesson,
      cards: cards
        .filter((card) => {
          if (seen.has(card.id)) return false;
          if (card.primaryLessonId !== lesson.id && !linked.has(`${lesson.id} ${card.id}`))
            return false;
          seen.add(card.id);
          return true;
        })
        .map((card) => ({ card, front: plainFront(card) })),
    }));
  }, [cards, lessons, links]);
  const normalised = query.trim().toLocaleLowerCase();
  const groups = byLesson
    .map(({ lesson, cards }) => ({
      lesson,
      cards: cards.filter(({ card, front }) =>
        `${front} ${card.back}`.toLocaleLowerCase().includes(normalised),
      ),
    }))
    .filter((group) => group.cards.length);
  const out = new Set(excluded);
  return (
    <section className="tick-list" aria-label="Cards in this exam">
      <div className="tick-list-head">
        <label className="course-find">
          <SearchIcon width={18} height={18} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search covered cards"
            placeholder="Search cards"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>
      </div>
      <div className="tick-list-scroll">
        {groups.map(({ lesson, cards }) => (
          <section key={lesson.id} aria-label={lesson.name}>
            <h4>{lesson.name}</h4>
            {cards.map(({ card, front }) => (
              <TickRow
                key={card.id}
                checked={!out.has(card.id)}
                onChange={() =>
                  onChange(
                    out.has(card.id)
                      ? excluded.filter((id) => id !== card.id)
                      : [...excluded, card.id],
                  )
                }
              >
                {front}
              </TickRow>
            ))}
          </section>
        ))}
        {!groups.length && <p className="tick-list-empty">No matches</p>}
      </div>
    </section>
  );
}
