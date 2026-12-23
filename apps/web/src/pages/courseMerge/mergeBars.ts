import type { CourseBar } from '../../state/courseBars';
import type { JoinedBar } from '../../components/course/JoinedStrip';

export type Review = 'pending' | 'included' | 'skipped';

/** One course or file being joined: its cards, and the colour they arrive in. */
export interface MergePile {
  id: string;
  cards: { id: string; height: number }[];
  hue?: string;
}

/** A card nobody has met yet has no recall to show, so it stands at an even height. */
const UNMET = 0.55;
const SMALLEST = 0.06;
const LIMIT = 250;

/** A course's cards as bars: the ones already met first, strongest to weakest. */
export function pileCards(cardIds: readonly string[], met: readonly CourseBar[] = []) {
  const ids = new Set(cardIds);
  const seen = new Set(met.map((bar) => bar.cardId));
  return [
    ...met
      .filter((bar) => ids.has(bar.cardId))
      .map((bar) => ({ id: bar.cardId, height: Math.max(SMALLEST, bar.recall) })),
    ...cardIds.filter((id) => !seen.has(id)).map((id) => ({ id, height: UNMET })),
  ];
}

/** Past the limit one bar stands for several neighbours, at their average height. */
function thin(cards: MergePile['cards'], step: number): MergePile['cards'] {
  if (step <= 1) return cards;
  const drawn = [];
  for (let at = 0; at < cards.length; at += step) {
    const group = cards.slice(at, at + step);
    drawn.push({
      id: group[0].id,
      height: group.reduce((sum, card) => sum + card.height, 0) / group.length,
    });
  }
  return drawn;
}

/** The course as it will be: its own cards, then each course joining it. */
export function joinedBars(
  own: MergePile['cards'],
  piles: readonly MergePile[],
  review?: readonly Review[],
): JoinedBar[] {
  const joining = piles.flatMap((pile) =>
    pile.cards.map((card, index) => ({ ...card, hue: pile.hue, first: index === 0 })),
  );
  // In review, the bars that joined become the changes themselves.
  const changes = review?.map((state, index) => {
    const card = joining[index];
    return {
      id: card?.id ?? `change-${index}`,
      hue: card?.hue ?? piles.at(-1)?.hue,
      first: index === 0,
      height: state === 'included' ? 1 : state === 'skipped' ? SMALLEST : UNMET,
      state: state === 'included' ? ('done' as const) : ('due' as const),
    };
  });
  const incoming = changes ?? joining.map((card) => ({ ...card, state: 'due' as const }));
  const step = Math.ceil((own.length + incoming.length) / LIMIT);
  return [
    ...thin(own, step).map((card) => ({ ...card, state: 'rest' as const })),
    ...(step <= 1 ? incoming : incoming.filter((bar, index) => bar.first || index % step === 0)),
  ];
}
