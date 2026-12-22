// PROTOTYPE, throwaway. Things to learn word for word. Both samples are Shakespeare, Macbeth.
import type { Sequence, SequenceItem } from '@lacuna/core/db/types';
import type { RecitationState } from '../pages/learn/recitation/recitationFlow';

/** `text` is kept as typed: one line to a line, a blank line between verses, and NAME: before a line that is spoken. */
export interface Piece {
  id: string;
  name: string;
  text: string;
  part: string;
  size: number;
  done: string[];
  at?: RecitationState;
}
export const PIECES: Record<string, Piece[]> = {
  en: [
    {
      id: 'p1',
      name: 'Tomorrow, and tomorrow',
      part: '',
      size: 0,
      done: ['0', '1', '2'],
      text: `Tomorrow, and tomorrow, and tomorrow,
Creeps in this petty pace from day to day,
To the last syllable of recorded time;

And all our yesterdays have lighted fools
The way to dusty death. Out, out, brief candle!

Life’s but a walking shadow, a poor player
That struts and frets his hour upon the stage
And then is heard no more.

It is a tale told by an idiot,
Full of sound and fury, signifying nothing.`,
    },
    {
      id: 'p2',
      name: 'If we should fail',
      part: 'LADY MACBETH',
      size: 2,
      done: [],
      text: `MACBETH: If we should fail?
LADY MACBETH: We fail?
LADY MACBETH: But screw your courage to the sticking-place,
LADY MACBETH: And we’ll not fail.
MACBETH: Bring forth men-children only,
MACBETH: For thy undaunted mettle should compose nothing but males.
LADY MACBETH: Who dares receive it other,
LADY MACBETH: As we shall make our griefs and clamour roar upon his death?
MACBETH: I am settled.`,
    },
  ],
};
const SPOKEN = /^([\p{Lu}][\p{Lu}\p{M} .’'-]{1,30}):\s+(.+)$/u;
export const partsOf = (text: string) => [
  ...new Set(
    text.split('\n').flatMap((l) => {
      const x = SPOKEN.exec(l.trim());
      return x ? [x[1]!] : [];
    }),
  ),
];
/** In the shape the app's own recitation steps expect. */
export function sequence(p: Piece): Sequence {
  let verse = 0;
  const items: SequenceItem[] = [],
    verses = /\n\s*\n/.test(p.text.trim()),
    spoken = partsOf(p.text).length > 0;
  for (const raw of p.text.split('\n')) {
    const l = raw.trim();
    if (!l) {
      if (items.length) verse++;
      continue;
    }
    const x = SPOKEN.exec(l);
    items.push({
      id: `${items.length}`,
      value: x ? x[2]! : l,
      speaker: x?.[1] ?? (spoken ? p.part : undefined),
      chunkIndex: verses ? verse : undefined,
    } as SequenceItem);
  }
  return {
    id: p.id,
    items,
    mySpeaker: p.part || undefined,
    recitationChunkSize: p.size || (verses ? undefined : 4),
  } as unknown as Sequence;
}
export const title = (s: string) =>
  s.toLowerCase().replace(/(^|[\s-])\p{L}/gu, (x) => x.toUpperCase());
