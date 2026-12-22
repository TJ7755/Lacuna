// PROTOTYPE, throwaway. Invented notes and exam questions.
import { COURSES, recallOf, type Course } from './data';
import { cardsOf, empty, link, type Asked } from './cards';
import { FRENCH, LEARNT } from './french';
import type { Block } from './text';

/** A plain labelled diagram, as someone might paste from a worksheet. */
const label = (x: number, y: number, text: string, to: [number, number], from: [number, number]) =>
  `<path d="M${from} L${to}" stroke="#55505a" stroke-width="2"/><circle cx="${to[0]}" cy="${to[1]}" r="4" fill="#55505a"/><text x="${x}" y="${y}">${text}</text>`;
const mito = (x: number, y: number, turn: number) =>
  `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="-38" y="-19" width="76" height="38" rx="19" fill="#e8a27c" stroke="#b86f4b" stroke-width="3"/><path d="M-24 8 L-14 -8 L-4 8 L6 -8 L16 8 L24 -6" fill="none" stroke="#b86f4b" stroke-width="3" stroke-linejoin="round"/></g>`;
const CELL = `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 440" width="800" height="440" font-family="Arial, sans-serif" font-size="22" fill="#2c2a30"><rect width="800" height="440" fill="#faf8f4"/><path d="M400 48 C520 40 590 110 588 214 C586 330 505 396 392 392 C280 388 208 318 212 214 C216 112 290 56 400 48Z" fill="#f6dfe0" stroke="#c98a92" stroke-width="6"/><circle cx="376" cy="212" r="70" fill="#c6b2de" stroke="#8d72b3" stroke-width="4"/><circle cx="392" cy="202" r="22" fill="#8d72b3"/>${mito(502, 154, -30)}${mito(476, 312, 24)}${mito(284, 312, 60)}${[
    [300, 130],
    [318, 118],
    [334, 134],
    [522, 232],
    [538, 246],
    [518, 254],
    [372, 340],
    [390, 350],
  ]
    .map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#5f7f9b"/>`)
    .join(
      '',
    )}${label(56, 218, 'Nucleus', [330, 212], [146, 212])}${label(56, 98, 'Ribosomes', [306, 126], [172, 92])}${label(640, 98, 'Mitochondrion', [520, 146], [632, 92])}${label(640, 238, 'Cytoplasm', [560, 206], [632, 230])}${label(626, 368, 'Cell membrane', [548, 338], [618, 360])}</svg>`,
)}`;
const PICTURES: Record<
  string,
  { src: string; ratio: number; boxes: [number, number, number, number, string][] }
> = {
  cell: {
    src: CELL,
    ratio: 800 / 440,
    boxes: [
      [0.055, 0.42, 0.14, 0.1, 'Nucleus'],
      [0.785, 0.15, 0.2, 0.1, 'Mitochondrion'],
      [0.77, 0.765, 0.205, 0.1, 'Cell membrane'],
    ],
  },
};

/** In these samples, {phrase|question} makes a card whose answer is that phrase; |t makes it typed. */
const NOTES: Record<string, string> = {
  'bi:0': `Animal cells have no cell wall and no chloroplasts. The nucleus holds {DNA|What does the nucleus hold?|t} and controls what the cell does.

[cell]

Most of the chemical reactions happen in the cytoplasm. Aerobic respiration releases energy in the {mitochondria|Where does aerobic respiration release energy?|t}.`,
  'rs:0': `Muslims believe in {tawhid|What is the Arabic word for the oneness of God?|t}, the oneness of God. Allah has no partner, no equal and no beginning. Treating anything as equal to God is {shirk|Which sin means treating something as equal to God?|t}, the gravest sin in Islam.

Allah is described as {transcendent|Which word describes God as beyond the universe and time?}, beyond the universe and time, but also as {immanent|Which word describes God as close to every person?}, close to every person. The Qur’an says he is nearer to someone than their jugular vein.`,
  'rs:1': `Sunni Muslims follow the Five Pillars. The first is {the Shahadah|What is the declaration of faith called?}, the declaration of faith. The second is salah, prayer {five times a day|How often do Sunni Muslims pray salah?}.

Zakah means giving {2.5%|What share of their savings do Muslims give as zakah?} of savings above a minimum amount to people in need. Sawm is fasting during {Ramadan|In which month do Muslims fast?|t}, and hajj is the pilgrimage to Makkah.`,
  'rs:3': `Agape is {selfless, unconditional love|What kind of love is agape?}. It asks nothing in return and is owed to everyone, including enemies.

Jesus illustrated it with {the parable of the Good Samaritan|Which parable shows love for a stranger?}, where a man helps a stranger whom others had passed by.`,
  'rs:5': `Christians believe they should forgive because God forgives them. In the Lord’s Prayer they ask God to “forgive us our trespasses, as {we forgive those who trespass against us|How does this line of the Lord’s Prayer end? “Forgive us our trespasses, as…”}”.

When Peter asked whether he should forgive someone seven times, Jesus answered {seventy-seven times|How many times did Jesus tell Peter to forgive?}. He meant that there should be no limit.

Forgiving is not the same as letting someone off. Many Christians support punishment that aims at {reformation|Which aim of punishment tries to change the offender?|t}, because it gives the offender a chance to change.

Islam also values forgiveness. One of the names of Allah is {Al-Ghaffar|Which name of Allah means “the ever-forgiving”?}, the ever-forgiving.`,
  'hi:4': `The constitution of 1919 made Germany a democracy. {Everyone aged 20 or over|Who could vote under the Weimar constitution?} could vote, including women.

Seats in the Reichstag were shared by {proportional representation|Which voting system did the Weimar Republic use?}. Small parties could win seats easily, so most governments were coalitions, and many of them fell quickly.

In an emergency, {Article 48|Which article let the president rule by decree?} let the president rule by decree, without the consent of the Reichstag.`,
  'ch:4': `Particles only react when they collide with enough energy. The least energy they need is the {activation energy|What is the least energy particles need in order to react?}.

At a higher temperature particles move faster. They collide {more often and with more energy|How does a higher temperature change the collisions between particles?}, so the reaction speeds up.

A {catalyst|What speeds up a reaction without being used up?|t} speeds up a reaction without being used up. It provides {a different pathway with a lower activation energy|How does a catalyst speed up a reaction?}.`,
};
const NEW: Record<string, string> = {
  rs: 'Forgiveness',
  hi: 'The Weimar constitution',
  ch: 'Rates of reaction',
};

export interface Lesson {
  id: string;
  name: string;
  fresh: boolean;
  /** Not a lesson at all: the cards that no longer belong to one. Always last. */ loose?: boolean;
  /** Its cards' places in the course: those from elsewhere, then those from its notes. */ at: number[];
  rest: number[];
  notes: Block[];
  asked: Record<number, Asked>;
  /** Its own cards, as their bars stand. */ keys: number[];
  course: Course;
}
/** Cards made from notes have places of their own, so they never meet another lesson's. */
let made = 0;
const placed: Record<string, number> = {};
export const newPlace = (lesson: string) =>
  1000 * (Number(lesson.split(':')[1]) + 1) + (placed[lesson] = (placed[lesson] ?? 0) + 1);
export const newKey = () => ++made;
/** The number a course's loose cards are kept under. No lesson gets this far. */
const LOOSE = 99;
/** Never one that has been used, since a deleted lesson can come back. */
const numbered: Record<string, number> = {};
export const newId = (c: string) =>
  (numbered[c] =
    Math.max(
      numbered[c] ?? -1,
      ...(LESSONS[c] ?? []).filter((l) => !l.loose).map((l) => Number(l.id.split(':')[1])),
    ) + 1);
/** A lesson with new notes or cards. The notes never add or remove a card. */
export function rewrite(l: Lesson, notes: Block[], asked: Record<number, Asked>): Lesson {
  const keys = Object.keys(asked)
      .map(Number)
      .sort((a, b) => asked[a]!.place - asked[b]!.place),
    at = [...l.rest, ...keys.map((k) => asked[k]!.place)];
  return {
    ...l,
    notes,
    asked,
    keys,
    at,
    course: { ...l.course, cards: at.length, due: keys.length, qa: keys.map((k) => asked[k]!.qa) },
  };
}
export const newLesson = (c: Course, i: number): Lesson => {
  const id = `${c.id}:${i}`;
  return {
    id,
    name: '',
    fresh: true,
    at: [],
    rest: [],
    notes: [{ kind: 'p', runs: [] }],
    asked: {},
    keys: [],
    course: { ...c, id, name: '', cards: 0, due: 0, qa: [] },
  };
};
/** A lesson not yet learnt, from the same shorthand as the samples below. */
export function lessonFrom(c: Course, i: number, name: string, text: string): Lesson {
  const l = newLesson(c, i),
    asked: Record<number, Asked> = {};
  const notes = text.split('\n\n').map((p): Block => ({
    kind: 'p',
    runs: p
      .split(/(\{[^}]+\})/)
      .filter(Boolean)
      .map((bit) => {
        if (bit[0] !== '{') return { text: bit };
        const [back, front, typed] = bit.slice(1, -1).split('|') as [string, string, string?],
          key = newKey(),
          draft = { ...empty(), front, back, typed: !!typed };
        asked[key] = { draft, group: key, ...cardsOf(draft)[0]!, place: newPlace(l.id) };
        return { text: back, key };
      }),
  }));
  return rewrite({ ...l, name, course: { ...l.course, name } }, notes, asked);
}
/** A steady number from 0 to 1 for a name, so the sample is the same every time. */
export const noise = (s: string) => {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
};
/** Which cards each lesson covers. Some lessons are weaker than others, and none is all weak or all strong. */
const COVER = Object.fromEntries(
  COURSES.map((c) => {
    const cards = Array.from({ length: c.cards }, (_, i) => i).sort((a, b) => {
        const key = (i: number) => (i / c.cards) * 0.7 + noise(`${c.id}card${i}`) * 0.8;
        return key(a) - key(b);
      }),
      n = c.lessons.length;
    const parts = Array.from({ length: n }, (_, i) =>
      cards
        .slice(Math.floor((c.cards * i) / n), Math.floor((c.cards * (i + 1)) / n))
        .sort((a, b) => a - b),
    );
    return [
      c.id,
      parts
        .map((part, i) => ({ part, by: noise(`${c.id}lesson${i}`) }))
        .sort((a, b) => a.by - b.by)
        .map((x) => x.part),
    ];
  }),
);
/** Each lesson is also a small course of its own, so studying one works exactly like Today. */
export const LESSONS: Record<string, Lesson[]> = Object.fromEntries(
  COURSES.map((c) => [
    c.id,
    [...c.lessons, ...(NEW[c.id] ? [NEW[c.id]!] : [])].map((name, i) => {
      const id = `${c.id}:${i}`,
        fresh = i === c.lessons.length,
        asked: Record<number, Asked> = {},
        cover = COVER[c.id]?.[i] ?? [];
      const found =
        [...(NOTES[id] ?? '').matchAll(/\{[^}]+\}/g)].length +
        [...(NOTES[id] ?? '').matchAll(/\[(\w+)\]/g)].reduce(
          (n, x) => n + PICTURES[x[1]!]!.boxes.length,
          0,
        );
      let nth = 0;
      const place = () => (fresh ? newPlace(id) : cover[cover.length - found + nth++]!);
      const notes = (NOTES[id] ?? '').split('\n\n').map((p): Block => {
        const pic = PICTURES[/^\[(\w+)\]$/.exec(p)?.[1] ?? ''];
        if (pic) {
          const group = newKey(),
            draft = {
              ...empty(),
              kind: 'occlusion' as const,
              pic: {
                src: pic.src,
                ratio: pic.ratio,
                parts: pic.boxes.map(([x, y, w, h, label]) => ({
                  key: newKey(),
                  x,
                  y,
                  w,
                  h,
                  label,
                })),
              },
            };
          for (const one of cardsOf(draft))
            asked[newKey()] = { draft, group, ...one, place: place() };
          return { kind: 'pic', runs: [], src: pic.src, ratio: pic.ratio };
        }
        return {
          kind: 'p',
          runs: p
            .split(/(\{[^}]+\})/)
            .filter(Boolean)
            .map((bit) => {
              if (bit[0] !== '{') return { text: bit };
              const [text, q, typed] = bit.slice(1, -1).split('|') as [string, string, string?],
                key = newKey(),
                draft = { ...empty(), front: q, back: text, typed: !!typed };
              asked[key] = { draft, group: key, ...cardsOf(draft)[0]!, place: place() };
              return { text, key };
            }),
        };
      });
      return rewrite(
        {
          id,
          name,
          fresh,
          notes,
          asked,
          keys: [],
          at: [],
          rest: fresh ? [] : cover.slice(0, cover.length - found),
          course: { ...c, id, name },
        },
        notes,
        asked,
      );
    }),
  ]),
);
const FR = COURSES.find((c) => !c.qa.length)!;
LESSONS[FR.id] = FRENCH.map(([name, list], i) => {
  const l = newLesson(FR, i),
    asked: Record<number, Asked> = {};
  for (const [front, back] of list) {
    const key = newKey(),
      draft = { ...empty(), front, back };
    asked[key] = { draft, group: key, ...cardsOf(draft)[0]!, place: newPlace(l.id) };
  }
  return rewrite(
    { ...l, name, fresh: i >= LEARNT, course: { ...l.course, name } },
    [{ kind: 'p', runs: [] }],
    asked,
  );
});
/** Its learnt cards from strongest to weakest. Later lessons are weaker on the whole. */
const RANKED = LESSONS[FR.id]!.slice(0, LEARNT)
  .flatMap((l, i) => l.at.map((place) => ({ place, by: (i / LEARNT) * 0.5 + noise(`fr${place}`) })))
  .sort((a, b) => a.by - b.by)
  .map((x) => x.place);
/** A sample course's cards as they start, each by its place, with its rank from strongest to weakest. */
export const ranked = (c: Course) =>
  recallOf(c).map((recall, i) => ({ place: c.id === FR.id ? RANKED[i]! : i, recall, i }));
const firstRecall = (c: Course) => {
  const list: number[] = [];
  for (const x of ranked(c)) list[x.place] = x.recall;
  return list;
};

/** A card on its way from one lesson to another, or out altogether. One from a sample deck is in no lesson. */
export interface Taken {
  place: number;
  from: string;
  key?: number;
  one?: Asked;
  /** Its number in the sample deck, and where it stood. */ deck?: { id: number; at: number };
}
/** Lessons without some of their cards, and the cards. */
export function take(list: Lesson[], places: Set<number>): [Lesson[], Taken[]] {
  const out: Taken[] = [];
  return [
    list.map((l) => {
      if (!l.at.some((p) => places.has(p))) return l;
      let notes = l.notes;
      const asked = { ...l.asked };
      for (const p of l.rest) if (places.has(p)) out.push({ place: p, from: l.id });
      for (const key of l.keys) {
        const one = l.asked[key]!;
        if (!places.has(one.place)) continue;
        out.push({ place: one.place, from: l.id, key, one });
        notes = link(notes, key, '');
        delete asked[key];
      }
      return rewrite({ ...l, rest: l.rest.filter((p) => !places.has(p)) }, notes, asked);
    }),
    out,
  ];
}
/** Puts cards into the lessons `to` names. Any whose lesson has gone are kept loose. */
export function give(
  c: Course,
  list: Lesson[],
  cards: Taken[],
  to: (t: Taken) => string | undefined,
): Lesson[] {
  const groups = Map.groupBy(cards, (t) => {
    const id = to(t);
    return list.some((l) => l.id === id && !l.loose) ? id! : `${c.id}:${LOOSE}`;
  });
  const all =
    [...groups.keys()].some((id) => id === `${c.id}:${LOOSE}`) && !list.some((l) => l.loose)
      ? [...list, { ...newLesson(c, LOOSE), name: 'Not in a lesson', fresh: false, loose: true }]
      : list;
  return all.map((l) => {
    const mine = groups.get(l.id);
    if (!mine) return l;
    let notes = l.notes;
    const asked = { ...l.asked };
    for (const t of mine)
      if (t.key !== undefined) {
        asked[t.key] = t.one!;
        if (!l.loose && ['front_back', 'occlusion'].includes(t.one!.draft.kind))
          notes = link(notes, t.key, t.one!.qa[1]);
      }
    return rewrite(
      { ...l, rest: [...l.rest, ...mine.filter((t) => t.key === undefined).map((t) => t.place)] },
      notes,
      asked,
    );
  });
}
export const lessonRecall = (l: Lesson, parent: number[]) => l.at.map((i) => parent[i] ?? 0.06);
export const startRecall = (l: Lesson) =>
  lessonRecall(l, firstRecall(COURSES.find((c) => l.id.startsWith(`${c.id}:`))!));

/** One mark each: what earns it, what the pretend marker is sure about, and what leaves it unsure. */
export interface Point {
  text: string;
  sure: RegExp;
  maybe?: RegExp;
  /** Earned, but by no single part of the answer. */ spread?: RegExp;
}
export interface Question {
  key: number;
  q: string;
  points: Point[];
  sample: string;
  /** What the question’s parts share, from the outside in. */ above: {
    text: string;
    pic?: { src: string; ratio: number };
  }[];
  pic?: { src: string; ratio: number };
  options?: { text: string; right: boolean }[];
}
export const QUESTIONS: Record<
  string,
  { name: string; list: Pick<Question, 'q' | 'points' | 'sample'>[] }
> = {
  rs: {
    name: 'Beliefs and practices',
    list: [
      {
        q: 'Explain two ways in which belief in tawhid influences Muslims today.',
        sample:
          'Muslims pray only to Allah, because nobody else is equal to him. They pray five times a day to show this. They also avoid making pictures of God.',
        points: [
          {
            text: 'Gives one way, such as worshipping only Allah',
            sure: /pray only|only (pray|worship)|worship(ping)? only/i,
            maybe: /pray|worship/i,
          },
          {
            text: 'Develops it, for example by linking it to daily salah',
            sure: /five times|salah|daily/i,
          },
          {
            text: 'Gives a second way, such as avoiding idols and images',
            sure: /idol|statue|shirk/i,
            maybe: /picture|image/i,
          },
          {
            text: 'Develops it, for example by explaining that shirk is the gravest sin',
            sure: /shirk|gravest|sin\b/i,
          },
        ],
      },
      {
        q: 'Give two reasons why Christians forgive others.',
        sample:
          'God forgives them, so they should do the same. Jesus told Peter to forgive without limit.',
        points: [
          {
            text: 'God forgives them',
            sure: /god forgives|forgiven by god|trespass/i,
            maybe: /god/i,
          },
          {
            text: 'Jesus taught that forgiveness has no limit',
            sure: /limit|seventy|77|peter/i,
            maybe: /jesus/i,
          },
        ],
      },
    ],
  },
  hi: {
    name: 'Weimar Germany',
    list: [
      {
        q: 'Describe two effects of hyperinflation in Germany in 1923.',
        sample:
          'Savings became worthless, which hit the middle class hardest. Bread cost billions of marks. People had to hurry to the shops.',
        points: [
          { text: 'Savings lost their value', sure: /saving/i },
          {
            text: 'Says who suffered, such as the middle class or pensioners',
            sure: /middle.class|pension/i,
          },
          {
            text: 'Prices rose extremely quickly',
            sure: /price|cost (b|m)illion/i,
            spread: /billions[\s\S]*hurry/i,
          },
          {
            text: 'Gives a consequence, such as workers being paid twice a day',
            sure: /twice a day|wheelbarrow/i,
            maybe: /hurry|rush|shop/i,
          },
        ],
      },
    ],
  },
  ch: {
    name: 'Rates of reaction',
    list: [
      {
        q: 'Explain why increasing the temperature increases the rate of a reaction.',
        sample: 'The particles move faster, so they collide more often.',
        points: [
          {
            text: 'Particles have more energy and move faster',
            sure: /faster|kinetic|more energy/i,
          },
          {
            text: 'They collide more often',
            sure: /more often|more frequent|frequently/i,
            maybe: /collide|collision/i,
          },
          {
            text: 'More of the collisions have at least the activation energy',
            sure: /activation/i,
            maybe: /enough energy|successful/i,
          },
        ],
      },
    ],
  },
  bi: {
    name: 'Enzymes',
    list: [
      {
        q: 'Explain why an enzyme stops working above its optimum temperature.',
        sample: 'It denatures. The active site changes shape.',
        points: [
          { text: 'The enzyme denatures', sure: /denatur/i },
          { text: 'The active site changes shape', sure: /active site/i, maybe: /shape/i },
          { text: 'The substrate no longer fits', sure: /substrate|no longer fit/i },
        ],
      },
    ],
  },
};
