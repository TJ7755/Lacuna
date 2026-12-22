// PROTOTYPE, throwaway. What the card editor holds, and the cards that it makes.
import type { QA, Pic } from './data';
import { style, textOf, unkey, type Block } from './text';

export type Kind =
  | 'front_back'
  | 'cloze'
  | 'basic_reversed'
  | 'numeric'
  | 'working'
  | 'audio'
  | 'sequence'
  | 'occlusion';
export interface Part {
  key: number;
  x: number;
  y: number;
  w: number;
  h: number;
  label: string;
}
/** What was typed, kept whole so that it can be edited again. One of these can make several cards. */
export interface Draft {
  kind: Kind;
  front: string;
  back: string;
  typed: boolean;
  exact: boolean;
  within: string;
  tags: string[];
  sound?: string;
  pic?: { src: string; ratio: number; parts: Part[] };
}
/** One card in a lesson. Cards made together share a `group`; `place` is the card's place in the course. */
export interface Asked {
  draft: Draft;
  group: number;
  part: string;
  place: number;
  qa: QA;
}

export const empty = (from?: Draft): Draft => ({
  kind: from?.kind ?? 'front_back',
  front: '',
  back: '',
  typed: from?.typed ?? false,
  exact: from?.exact ?? false,
  within: '',
  tags: [],
});
const CLOZE = /\{\{c\d+::([\s\S]+?)(?:::[\s\S]*?)?\}\}/g;
const lines = (s: string) =>
  s
    .split('\n')
    .map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);
const number = (s: string) =>
  s.trim() ? Number(s.trim().replace(/,/g, '').replace('−', '-')) : NaN;
export const near = (typed: string, answer: string, within: number) =>
  Math.abs(number(typed) - number(answer)) <= within + 1e-9;

/** The first field that still needs something, if any. */
export function missing(d: Draft): string | undefined {
  if (d.kind === 'occlusion')
    return !d.pic
      ? 'pic'
      : !d.pic.parts.length
        ? 'pic'
        : d.pic.parts.some((x) => !x.label.trim())
          ? 'label'
          : undefined;
  if (d.kind === 'cloze') return [...d.front.matchAll(CLOZE)].length ? undefined : 'front';
  if (d.kind === 'audio') return !d.sound ? 'sound' : d.back.trim() ? undefined : 'back';
  if (!d.front.trim()) return 'front';
  if (d.kind === 'numeric') return Number.isNaN(number(d.back)) ? 'back' : undefined;
  return (d.kind === 'sequence' ? lines(d.back).length > 1 : d.back.trim()) ? undefined : 'back';
}
export function cardsOf(d: Draft): { part: string; qa: QA }[] {
  const front = d.front.trim(),
    back = d.back.trim(),
    one = (q: string, a: string, typed = d.typed, more?: QA[5], pic?: Pic) =>
      [q, a, typed, undefined, pic, { exact: d.exact, ...more }] as QA;
  switch (d.kind) {
    case 'cloze':
      return [
        {
          part: '',
          qa: one(
            front.replace(CLOZE, '____'),
            [...front.matchAll(CLOZE)].map((x) => x[1]!).join(', '),
          ),
        },
      ];
    case 'basic_reversed':
      return [
        { part: '', qa: one(front, back) },
        { part: 'back', qa: one(back, front) },
      ];
    case 'numeric':
      return [
        { part: '', qa: one(front, back, true, { within: Math.abs(number(d.within)) || 0 }) },
      ];
    case 'working':
      return [
        {
          part: '',
          qa: one(
            front,
            lines(back)
              .map((x) => `- ${x}`)
              .join('\n'),
            false,
          ),
        },
      ];
    case 'sequence':
      return [
        {
          part: '',
          qa: one(
            front,
            lines(back)
              .map((x, i) => `${i + 1}. ${x}`)
              .join('\n'),
            false,
          ),
        },
      ];
    case 'audio':
      return [
        { part: '', qa: one(front || 'What do you hear?', back, d.typed, { sound: d.sound }) },
      ];
    case 'occlusion':
      return (d.pic?.parts ?? []).map((box) => ({
        part: `${box.key}`,
        qa: one(front || 'What is this?', box.label.trim(), d.typed, undefined, {
          src: d.pic!.src,
          ratio: d.pic!.ratio,
          box,
        }),
      }));
    default:
      return [{ part: '', qa: one(front, back) }];
  }
}
/** Markdown as one plain line, for lists. */
export const flat = (s: string) =>
  s
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^\s*(?:#+|[-*]|\d+\.)\s+/gm, '')
    .replace(/\*\*|[$`]|(?<!\w)_|_(?!\w)/g, (x, at: number, all: string) =>
      x === '_' && /_/.test((all[at - 1] ?? '') + (all[at + 1] ?? '')) ? x : '',
    )
    .replace(/\s*\n\s*/g, ', ');

/** Where the notes use a card's answer, those words are underlined as the card's. */
export function link(notes: Block[], key: number, answer: string): Block[] {
  const doc = unkey(notes, key),
    words = answer.trim();
  if (words.length < 2) return doc;
  const letter = /[\p{L}\p{N}]/u;
  for (const [i, b] of doc.entries()) {
    const text = textOf(b);
    for (let at = text.indexOf(words); at >= 0; at = text.indexOf(words, at + 1)) {
      const end = at + words.length;
      let n = 0;
      if (letter.test(text[at - 1] ?? '') || letter.test(text[end] ?? '')) continue;
      if (
        b.runs.some((r) => {
          const from = n;
          n += r.text.length;
          return r.key !== undefined && from < end && n > at;
        })
      )
        continue;
      return style(doc, [i, at], [i, end], { key });
    }
  }
  return doc;
}
