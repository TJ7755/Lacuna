import { useState } from 'react';
import type { Card } from '@lacuna/core/db/types';
import { useJevPermission } from '../../jev/permission';

/**
 * Handing in the first typed answer that AI marking would read asks about it, before the answer
 * is shown. A word-for-word match needs no marking, so it is never the one that asks.
 */
export function useMarkingPermission({
  card,
  answer,
  matches,
  reveal,
}: {
  /** The card being answered by typing, if it is. */
  card: Card | null;
  answer: string;
  matches: (card: Card) => boolean;
  reveal: () => void;
}) {
  const permission = useJevPermission();
  const [asked, setAsked] = useState<{ cardId: string; from?: DOMRect } | null>(null);
  const asking = asked && asked.cardId === card?.id ? asked : null;
  return {
    asking,
    reveal: () => {
      if (asking) return;
      if (!card || !answer.trim() || !permission.needed() || matches(card)) return reveal();
      setAsked({
        cardId: card.id,
        from: document.getElementById('study-typed-answer')?.getBoundingClientRect(),
      });
    },
    choose: (agreed: boolean) => {
      permission.choose(agreed);
      setAsked(null);
      reveal();
    },
  };
}
