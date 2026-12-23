import { CardContent } from './CardContent';
import { useMemo, useState } from 'react';
import { useFocusTrap } from '../../hooks/useFocusTrap';
import { linkCardsToLesson } from '../../db/lessonRepository';
import { Button } from '../ui/Button';
import { useToast } from '../ui/Toast';
import { CheckIcon, SearchIcon } from '../ui/icons';
import '../course/courseRows.css';
import '../course/tickRow.css';
import type { Card, Lesson } from '@lacuna/core/db/types';
import { DialogHeader, DialogPanel } from '../ui/DialogPanel';

interface LinkCardsDialogProps {
  lessonId: string;
  cards: Card[];
  lessons: Lesson[];
  onLinked: () => void;
  onCancel: () => void;
}

/** Selects existing course cards to appear additionally in the current lesson. */
export function LinkCardsDialog({
  lessonId,
  cards,
  lessons,
  onLinked,
  onCancel,
}: LinkCardsDialogProps) {
  const { notify } = useToast();
  const trapRef = useFocusTrap(true, { autoFocusSelector: '[data-link-card-search]' });
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const lessonNames = useMemo(
    () => new Map(lessons.map((lesson) => [lesson.id, lesson.name])),
    [lessons],
  );
  const normalisedQuery = query.trim().toLocaleLowerCase();
  const filteredCards = useMemo(
    () =>
      cards.filter(
        (card) =>
          !normalisedQuery ||
          card.front.toLocaleLowerCase().includes(normalisedQuery) ||
          card.back.toLocaleLowerCase().includes(normalisedQuery),
      ),
    [cards, normalisedQuery],
  );

  function toggle(cardId: string) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(cardId)) next.delete(cardId);
      else next.add(cardId);
      return next;
    });
  }

  async function handleLink() {
    if (selected.size === 0) return;
    setSaving(true);
    try {
      await linkCardsToLesson(lessonId, [...selected]);
      notify(
        `${selected.size} card${selected.size === 1 ? '' : 's'} linked to this lesson.`,
        'positive',
      );
      onLinked();
    } catch (error) {
      setSaving(false);
      notify(
        error instanceof Error ? error.message : 'Could not link the selected cards.',
        'negative',
      );
    }
  }

  return (
    <DialogPanel
      label="Link existing cards"
      trapRef={trapRef}
      onBackdropClick={onCancel}
      className="max-h-[90vh] max-w-2xl"
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape') {
          event.preventDefault();
          onCancel();
        }
      }}
    >
      <DialogHeader title="Link existing cards" onClose={onCancel} closeLabel="Close card picker" />

      <div className="flex min-h-0 flex-1 flex-col px-6 py-2">
        <label className="course-find mb-2 flex-none!">
          <SearchIcon width={18} height={18} />
          <input
            data-link-card-search
            type="search"
            aria-label="Search cards"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search cards"
          />
        </label>

        <div className="-mx-3 min-h-0 flex-1 overflow-y-auto">
          {filteredCards.length === 0 ? (
            <p className="px-3 py-3 text-ink-soft">
              {cards.length === 0
                ? 'This lesson already includes every card.'
                : 'No matching cards'}
            </p>
          ) : (
            <div>
              {filteredCards.map((card) => {
                const isSelected = selected.has(card.id);
                const source = card.primaryLessonId
                  ? (lessonNames.get(card.primaryLessonId) ?? 'Unknown lesson')
                  : 'Cards';
                return (
                  <div
                    key={card.id}
                    className="link-card relative flex w-full items-start gap-3 rounded-[14px] px-3 py-2.5 transition-colors hover:bg-ink/[0.045]"
                  >
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      aria-label={`${card.front} From ${source}`}
                      onClick={() => toggle(card.id)}
                      className="absolute inset-0 z-10 rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-accent-ink"
                    />
                    <span className="tick" aria-hidden="true">
                      <CheckIcon width={13} height={13} />
                    </span>
                    <div className="pointer-events-none min-w-0 flex-1" inert>
                      <CardContent
                        card={card}
                        side="front"
                        className="card-row-clamp line-clamp-2 max-h-[3.75rem] text-ink"
                      />
                      <span className="mt-0.5 block text-sm text-ink-soft">{source}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <footer className="flex items-center justify-end gap-3 px-6 pb-5 pt-3">
        <div className="flex gap-2">
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant="primary"
            disabled={selected.size === 0 || saving}
            onClick={() => void handleLink()}
          >
            {selected.size === 0
              ? 'Link cards'
              : `Link ${selected.size} card${selected.size === 1 ? '' : 's'}`}
          </Button>
        </div>
      </footer>
    </DialogPanel>
  );
}
