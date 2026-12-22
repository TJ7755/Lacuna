// PROTOTYPE, throwaway. Invented sample data.
import { KNOWN } from './french';
export interface Course {
  id: string;
  name: string;
  hue: string;
  cards: number;
  due: number;
  min: number;
  recall: number;
  exam: string;
  lessons: string[];
  qa: QA[];
}
/** Question, answer, whether it is typed, and what the pretend marker looks for: a part of the answer and a pattern that covers it. */
/** Part of a picture that a card asks about. */
export interface Pic {
  src: string;
  ratio: number;
  box: { x: number; y: number; w: number; h: number };
}
export type QA = [string, string, boolean?, [string, RegExp][]?, Pic?, More?];
/** How far out a number may be, whether spelling must be exact, and a sound to play. */
export interface More {
  within?: number;
  exact?: boolean;
  sound?: string;
}
const c = (
  id: string,
  name: string,
  hue: string,
  cards: number,
  due: number,
  min: number,
  recall: number,
  exam: string,
  lessons: string[],
  qa: QA[],
): Course => ({ id, name, hue, cards, due, min, recall, exam, lessons, qa });
export const COURSES: Course[] = [
  c(
    'rs',
    'Religious Studies',
    '#d9482b',
    64,
    16,
    4,
    30,
    '14 Jan',
    [
      'Beliefs in Islam',
      'Practices in Islam',
      'The nature of God',
      'Love and agape',
      'Crime and punishment',
    ],
    [
      [
        'What does “tawhid” mean in Islam?',
        'The oneness of God: Allah is one, without partner or equal.',
      ],
      ['Which Greek word means selfless, unconditional love?', 'agape', true],
      [
        'Name the Five Pillars of Sunni Islam.',
        'Shahadah, salah, zakah, sawm and hajj.',
        true,
        [
          ['Shahadah', /shahad|faith|creed/i],
          ['salah', /sala[ht]|pray/i],
          ['zakah', /zaka[ht]|alms|charity/i],
          ['sawm', /sawm|fast/i],
          ['hajj', /hajj|pilgrim/i],
        ],
      ],
      [
        'What does “omnibenevolent” mean?',
        'All-loving. Christians use it to describe God.',
        true,
        [['All-loving', /all.?loving|loves (all|every)|loving/i]],
      ],
    ],
  ),
  c(
    'hi',
    'History',
    '#0a7d70',
    112,
    10,
    4,
    86,
    '19 Jan',
    [
      'The Treaty of Versailles',
      'The Ruhr and hyperinflation',
      'The Stresemann years',
      'The rise of the Nazis',
    ],
    [
      [
        'Why did French and Belgian troops occupy the Ruhr in 1923?',
        'Germany had fallen behind on its reparations. The government backed passive resistance and printed money to pay striking workers, which turned existing inflation into hyperinflation.',
      ],
      ['In which year was the Treaty of Versailles signed?', '1919', true],
      [
        'What did the Enabling Act of March 1933 let Hitler do?',
        'Pass laws without the consent of the Reichstag.',
      ],
    ],
  ),
  c(
    'ch',
    'Chemistry',
    '#b86a00',
    104,
    12,
    5,
    71,
    '21 Jan',
    ['Atomic structure', 'Bonding', 'Quantitative chemistry', 'Electrolysis'],
    [
      ['What is an isotope?', 'An atom of the same element with a different number of neutrons.'],
      [
        'Why do ionic compounds conduct when molten?',
        'Their ions are free to move and carry charge.',
      ],
      ['Which gas relights a glowing splint?', 'oxygen', true],
    ],
  ),
  c(
    'bi',
    'Biology',
    '#9445b8',
    96,
    8,
    2,
    90,
    '',
    ['Cells', 'Transport in cells', 'Enzymes', 'Respiration'],
    [
      [
        'Why does an enzyme stop working when it gets too hot?',
        'It denatures. The active site changes shape, so the substrate no longer fits.',
        true,
        [
          ['It denatures', /denatur/i],
          ['The active site changes shape', /active site|shape/i],
          ['the substrate no longer fits', /substrate|fit/i],
        ],
      ],
      ['What do ribosomes do?', 'They make proteins.'],
      ['Where does most of aerobic respiration happen?', 'mitochondria', true],
    ],
  ),
  c(
    'cs',
    'Computer Science',
    '#2a62d6',
    80,
    7,
    4,
    84,
    '',
    ['The processor', 'Data representation', 'Searching and sorting'],
    [
      ['What does the program counter hold?', 'The address of the next instruction to be fetched.'],
      ['What is 1011 in denary?', '11', true],
      [
        'What is the worst case for binary search on n items?',
        'O(log n). Each comparison halves what is left.',
      ],
    ],
  ),
  c(
    'ma',
    'Mathematics',
    '#c2316b',
    72,
    6,
    5,
    78,
    '26 Jan',
    ['Quadratics', 'Straight lines', 'Trigonometry'],
    [
      ['What is the quadratic formula?', 'x = (−b ± √(b² − 4ac)) ÷ 2a'],
      ['What is the gradient of a line perpendicular to one with gradient m?', '−1 ÷ m'],
      ['What is sin 30°?', '½'],
    ],
  ),
  c(
    'ge',
    'Geography',
    '#4c7d1f',
    58,
    5,
    2,
    66,
    '',
    ['Coasts', 'Population', 'Weather hazards'],
    [
      [
        'What is longshore drift?',
        'The zigzag movement of sediment along a coast, driven by waves arriving at an angle.',
      ],
      [
        'What does the demographic transition model show?',
        'How birth and death rates change as a country develops.',
      ],
    ],
  ),
  c(
    'en',
    'English Literature',
    '#5b5bd0',
    46,
    3,
    1,
    81,
    '',
    ['Macbeth', 'An Inspector Calls'],
    [
      [
        'Who says “Look like th’ innocent flower, but be the serpent under ’t”?',
        'Lady Macbeth, to Macbeth, in Act 1, Scene 5.',
      ],
      ['What is dramatic irony?', 'When the audience knows something a character does not.'],
    ],
  ),
  // Every card in this one is written out, lesson by lesson, so it has no sample deck.
  c('fr', 'French', '#16799c', KNOWN, 22, 6, 86, '', [], []),
  c(
    'ph',
    'Physics',
    '#7a6a55',
    38,
    0,
    0,
    88,
    '',
    ['Electricity'],
    [['What is the unit of charge?', 'The coulomb.']],
  ),
];
/** Predicted recall per card, strongest first; the weakest cards are the due ones. */
export function recallOf(course: Course): number[] {
  const mean = course.recall / 100;
  const k = (1 - mean) / mean;
  return Array.from({ length: course.cards }, (_, i) =>
    Math.max(0.06, Math.min(0.99, 1 - Math.pow((i + 0.5) / course.cards, 1 / k) * 0.97)),
  );
}
