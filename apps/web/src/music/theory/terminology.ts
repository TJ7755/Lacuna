import { IGCSE_TERMS, type IgcseTerm } from '../curriculum/igcseTerms';
import { shuffle } from './pitch';

const norm = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[‘’'`ʻ]/g, '')
    .replace(/[–—\-_/.,;:!?()"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const singular = (s: string) => s.replace(/s$/, '');
// every way of writing a term that counts as right
function acceptedForms(term: IgcseTerm) {
  const forms = new Set([term.term, ...term.aliases]);
  const paren = term.term.match(/^(.*?)\s*\((.*)\)\s*$/); // "Stepwise (conjunct)" -> "Stepwise", "conjunct"
  if (paren) {
    forms.add(paren[1]!);
    if (paren[2]!.toLowerCase() !== 'effect') forms.add(paren[2]!);
  }
  if (term.term.includes(' / ')) term.term.split(' / ').forEach((p) => forms.add(p));
  return [...forms].map(norm).filter(Boolean);
}
function distance(a: string, b: string) {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++)
      next.push(
        Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + Number(a[i - 1] !== b[j - 1])),
      );
    row = next;
  }
  return row[b.length]!;
}
// "right", "close" (a spelling slip: no penalty) or "wrong"
export function markTyped(input: string, term: IgcseTerm) {
  const x = norm(input);
  if (!x) return 'empty';
  const forms = acceptedForms(term);
  if (
    forms.some(
      (f) => f === x || singular(f) === singular(x) || f.replace(/ /g, '') === x.replace(/ /g, ''),
    )
  )
    return 'right';
  if (
    forms.some(
      (f) =>
        f.length >= 4 &&
        Math.abs(f.length - x.length) <= 2 &&
        distance(f, x) <= (f.length >= 9 ? 2 : 1),
    )
  )
    return 'close';
  return 'wrong';
}

// ---- multiple choice ----
// Terms that should never be offered beside each other: one is a more general name for the other,
// or their definitions overlap, so either could be argued as right.
// A general term and its specific kinds: the general one never appears beside a specific one (the specific ones may appear together)
const GENERAL = [
  ['Sequence', 'Ascending sequence', 'Descending sequence'],
  ['Pedal', 'Tonic pedal', 'Dominant pedal', 'Drone'],
  ['Cadence', 'Perfect cadence', 'Imperfect cadence', 'Interrupted cadence'],
  ['Clave', 'Claves'],
  ['Related keys', 'Dominant key', 'Subdominant key', 'Relative minor', 'Relative major'],
  ['Chromatic', 'Chromatic scale'],
  ['Broken chord', 'Arpeggio', 'Alberti bass'],
];
// Terms close enough that none of the group should appear together
const CLASH = [
  ['Imitation', 'Imitative', 'Polyphonic'],
  ['Homophonic', 'Melody and accompaniment'],
  ['Riff', 'Ostinato', 'Hook', 'Loop'],
  ['Unison', 'Doubled in octaves'],
  ['Intro', 'Introduction', 'Overture'],
  ['Outro', 'Coda', 'Codetta'],
  ['Glissando', 'Portamento', 'Pitch-bending'],
  ['Accent', 'Sforzando'],
  ['Legato', 'Slur'],
  ['Chorus', 'Chorus (effect)'],
  ['Bridge / middle eight', 'Transition'],
  ['Tremolo', 'Trill'],
  ['Sonata form', 'Exposition'],
  ['Solo', 'Cadenza'],
  ['Tanpura', 'Drone'],
  ['Repetition', 'Ostinato', 'Loop'],
  ['Delay', 'Reverb'],
  ['Sample', 'Loop'],
  ['Cross-rhythm', 'Polyrhythm'],
  ['Modal', 'Rāga', 'Maqām'],
  ['Concertino', 'Concerto grosso'],
  ['Ripieno', 'Concerto grosso', 'Tutti'],
];
const clashes = (a: string, b: string) =>
  CLASH.some((g) => g.includes(a) && g.includes(b)) ||
  GENERAL.some(([g, ...sp]) => (a === g && sp.includes(b)) || (b === g && sp.includes(a)));
export function termOptions(answer: IgcseTerm) {
  const available = IGCSE_TERMS.filter((t) => t.id !== answer.id && !clashes(t.term, answer.term));
  const sameGroup = (t: IgcseTerm) => t.topic.startsWith('AoS') === answer.topic.startsWith('AoS');
  const tiers = [
    available.filter((t) => t.topicIndex === answer.topicIndex),
    available.filter((t) => t.topicIndex !== answer.topicIndex && sameGroup(t)),
    available.filter((t) => !sameGroup(t)),
  ];
  const picked = [answer];
  for (const tier of tiers)
    for (const t of shuffle(tier)) {
      if (picked.length === 4) break;
      if (picked.every((p) => !clashes(p.term, t.term))) picked.push(t);
    }
  return shuffle(picked);
}
