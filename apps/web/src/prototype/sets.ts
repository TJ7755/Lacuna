// PROTOTYPE, throwaway. Question sets as they are written, and the questions they ask.
import { QUESTIONS, newKey, type Point, type Question } from './lessons';

/** One line of a mark scheme, or one option when the question is multiple choice. */
export interface MarkLine {
  key: number;
  text: string;
  right?: boolean;
  /** What the pretend marker knows about a sample line. */ as?: Point;
}
export interface Photo {
  src: string;
  ratio: number;
}
/** A question, a part (depth 1) or a part of a part (depth 2). Whatever has parts below it is their shared introduction. */
export interface Line {
  key: number;
  depth: number;
  q: string;
  marks: MarkLine[];
  choice?: boolean;
  pic?: Photo;
  sample?: string;
}
export interface QSet {
  id: string;
  name: string;
  lines: Line[];
}

export const blankMark = (): MarkLine => ({ key: newKey(), text: '' });
export const blankLine = (depth = 0): Line => ({
  key: newKey(),
  depth,
  q: '',
  marks: [blankMark()],
});
/** The end of a line's block: itself and every part below it. */
export const endOf = (lines: Line[], i: number) => {
  let z = i + 1;
  while (z < lines.length && lines[z]!.depth > lines[i]!.depth) z++;
  return z;
};
export const hasParts = (lines: Line[], i: number) => endOf(lines, i) > i + 1;
export const isEmpty = (lines: Line[], i: number) => {
  const l = lines[i]!;
  return !hasParts(lines, i) && !l.q.trim() && !l.pic && l.marks.every((x) => !x.text.trim());
};
/** Where each of a line's neighbours at its own level begins. */
export const peers = (lines: Line[], i: number) => {
  const d = lines[i]!.depth;
  let a = i;
  while (a > 0 && lines[a - 1]!.depth >= d) a--;
  const all: number[] = [];
  for (let k = a; k < lines.length && lines[k]!.depth >= d; k++)
    if (lines[k]!.depth === d) all.push(k);
  return all;
};
/** Moves a line, with its parts, to another place among its neighbours. */
export function moveTo(lines: Line[], i: number, to: number): Line[] {
  const all = peers(lines, i),
    at = all.indexOf(i);
  if (to < 0 || to >= all.length || to === at) return lines;
  const blocks = all.map((k) => lines.slice(k, endOf(lines, k))),
    [mine] = blocks.splice(at, 1);
  blocks.splice(to, 0, mine!);
  return [...lines.slice(0, all[0]), ...blocks.flat(), ...lines.slice(endOf(lines, all.at(-1)!))];
}
export const labelOf = (lines: Line[], i: number) => {
  const n = peers(lines, i).indexOf(i),
    d = lines[i]!.depth;
  return d === 0
    ? `${n + 1}`
    : d === 1
      ? String.fromCharCode(97 + (n % 26))
      : (['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'][n] ?? `${n + 1}`);
};
/** The same line in full: 2 (b) (i). */
export const fullLabel = (lines: Line[], i: number) => {
  const out = [labelOf(lines, i)];
  for (let k = i - 1, d = lines[i]!.depth; d > 0 && k >= 0; k--)
    if (lines[k]!.depth === d - 1) {
      out.unshift(labelOf(lines, k));
      d--;
    }
  return out.map((x, k) => (k ? `(${x})` : x)).join(' ');
};

/** "Explains why (2)" is one line worth two marks. */
export const worth = (text: string): [string, number] => {
  const x = /\s*\((\d{1,2})\)\s*$/.exec(text),
    n = x ? Number(x[1]) : 1;
  return x && n > 0 ? [text.slice(0, x.index).trim(), n] : [text.trim(), 1];
};
const COMMON = new Set(
  'about above after again also because been before being below between both could does during each every example from gives given have into it’s link linking links more most must names only other over reason same says second should some states such than that their them then there these they this those through under uses using very well were what when where which while with would'.split(
    ' ',
  ),
);
/** For a line written here, the pretend marker is sure of two of its words together, and unsure of one alone. */
function guess(text: string): Point {
  const words = [
    ...new Set(
      (text.toLowerCase().match(/[\p{L}\d]{4,}/gu) ?? [])
        .filter((w) => !COMMON.has(w))
        .map((w) => w.slice(0, Math.max(4, w.length - 3))),
    ),
  ];
  const all = words.length
    ? words
    : [
        text
          .trim()
          .toLowerCase()
          .replace(/[^\p{L}\p{N}]+/gu, '\\W+') || '(?!)',
      ];
  const pairs = all.flatMap((a, i) =>
    all.slice(i + 1).map((b) => `(?=[\\s\\S]*${a})(?=[\\s\\S]*${b})`),
  );
  return {
    text,
    sure: new RegExp(pairs.length ? `^(?:${pairs.join('|')})` : all[0]!, 'iu'),
    maybe: pairs.length ? new RegExp(all.join('|'), 'iu') : undefined,
  };
}
const written = (l: Line) => l.marks.filter((x) => x.text.trim());
export const isReady = (lines: Line[], i: number) => {
  const l = lines[i]!;
  return (
    !hasParts(lines, i) &&
    !!(l.q.trim() || l.pic) &&
    (l.choice ? written(l).length > 1 && written(l).some((x) => x.right) : written(l).length > 0)
  );
};
/** What the learner is asked: every question or part that has words and a mark scheme. */
export const listOf = (set: QSet): Question[] =>
  set.lines.flatMap((l, i) => {
    if (!isReady(set.lines, i)) return [];
    const above: Question['above'] = [];
    for (let k = i - 1, d = l.depth; d > 0 && k >= 0; k--)
      if (set.lines[k]!.depth === d - 1) {
        above.unshift({ text: set.lines[k]!.q.trim(), pic: set.lines[k]!.pic });
        d--;
      }
    const lines = written(l),
      points = l.choice
        ? [{ text: 'The right answer', sure: /./ }]
        : lines.flatMap((x): Point[] => {
            const [text, n] = worth(x.text),
              p = x.as?.text === x.text ? x.as : guess(text);
            return n === 1
              ? [{ ...p, text }]
              : Array.from({ length: n }, (_, k) => ({ ...p, text: `${text} (${k + 1} of ${n})` }));
          });
    return [
      {
        key: l.key,
        q: l.q.trim(),
        above,
        pic: l.pic,
        points,
        options: l.choice
          ? lines.map((x) => ({ text: x.text.trim(), right: !!x.right }))
          : undefined,
        sample: l.sample ?? lines.map((x) => worth(x.text)[0]).join('. '),
      },
    ];
  });
/** Blank lines were never really written. */
export const tidy = (lines: Line[]): Line[] => {
  const kept = lines.filter((_, i) => !isEmpty(lines, i));
  return (kept.length === lines.length ? kept : tidy(kept)).map((l) => {
    const marks = l.marks.filter((x) => x.text.trim());
    return marks.length === l.marks.length || !marks.length ? l : { ...l, marks };
  });
};

const line = (depth: number, q: string, marks: string[], more?: Partial<Line>): Line => ({
  key: newKey(),
  depth,
  q,
  marks: marks.map((text) => ({
    key: newKey(),
    text: text.replace(/^✓/, ''),
    right: text[0] === '✓' || undefined,
  })),
  ...more,
});
export const SETS: Record<string, QSet[]> = Object.fromEntries(
  Object.entries(QUESTIONS).map(([c, s]) => [
    c,
    [
      {
        id: `${c}/0`,
        name: s.name,
        lines: s.list.map((q) => ({
          key: newKey(),
          depth: 0,
          q: q.q,
          sample: q.sample,
          marks: q.points.map((as) => ({ key: newKey(), text: as.text, as })),
        })),
      },
    ],
  ]),
);
SETS.ch!.push({
  id: 'ch/1',
  name: 'Marble chips practical',
  lines: [
    line(
      0,
      'A student adds marble chips (calcium carbonate) to dilute hydrochloric acid and measures the gas given off.',
      [],
    ),
    line(1, 'Name the gas given off.', ['Carbon dioxide'], { sample: 'Carbon dioxide' }),
    line(
      1,
      'Which change would make the reaction slower?',
      ['Warmer acid', 'More concentrated acid', '✓Larger marble chips', 'Powdered marble'],
      { choice: true },
    ),
    line(
      1,
      'Describe how the student could follow the rate of the reaction.',
      [
        'Collects the gas in a gas syringe',
        'Records the volume at regular times',
        'Plots volume against time',
      ],
      { sample: 'Collect the gas in a gas syringe. Write down the volume every ten seconds.' },
    ),
  ],
});
