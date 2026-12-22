// PROTOTYPE, throwaway. Invented classes, in the shape real reports arrive in, so the real sums are used on them.
import type { DailyEvidence, DailyEvidenceEvent } from '../insights/evidence';
import { noise } from './lessons';

export interface Room {
  id: string;
  name: string;
  course: string;
  hue: string;
  code: string;
  recovery: string;
  locked: boolean;
  invited: boolean;
  pupils: string[];
  ask: Ask[];
}
/** A question, what it is worth, and what pupils wrote for each mark. */
type Ask = [
  id: string,
  prompt: string,
  marks: number,
  answers: [string, number | null][],
  ease: number,
];

const BIOLOGY: Ask[] = [
  [
    'osmosis',
    'Explain osmosis.',
    2,
    [
      ['Water moves from a concentrated solution to a dilute solution.', 0],
      ['Water moves into the cell through its membrane.', 1],
      [
        'Water moves from a dilute to a concentrated solution, through a partially permeable membrane.',
        2,
      ],
      ['I am unsure which way the water moves.', null],
    ],
    0.34,
  ],
  [
    'limiting',
    'What limits photosynthesis on a warm, bright day?',
    1,
    [
      ['The temperature.', 0],
      ['Light intensity.', 0],
      ['The concentration of carbon dioxide.', 1],
    ],
    0.46,
  ],
  [
    'active',
    'How does active transport differ from diffusion?',
    2,
    [
      ['It is faster.', 0],
      ['It needs energy.', 1],
      ['It needs energy, and moves particles from a low to a high concentration.', 2],
    ],
    0.6,
  ],
  [
    'enzyme',
    'Why does an enzyme stop working when it gets too hot?',
    2,
    [
      ['The heat kills it.', 0],
      ['It denatures.', 1],
      ['It denatures, so its active site no longer fits the substrate.', 2],
    ],
    0.68,
  ],
  [
    'stem',
    'Give one use of stem cells in medicine.',
    1,
    [
      ['Curing a cold.', 0],
      ['Replacing damaged nerve cells.', 1],
      ['Growing new blood cells to treat leukaemia.', 1],
    ],
    0.8,
  ],
  [
    'mitosis',
    'How many cells does mitosis make from one?',
    1,
    [
      ['Four.', 0],
      ['Two.', 1],
    ],
    0.86,
  ],
  [
    'diffusion',
    'In which direction do particles move by diffusion?',
    1,
    [
      ['From a low to a high concentration.', 0],
      ['From a high to a low concentration.', 1],
    ],
    0.92,
  ],
];
const CHEMISTRY: Ask[] = [
  [
    'ions',
    'Why does sodium form a 1+ ion?',
    2,
    [
      ['It gains an electron.', 0],
      ['It loses an electron.', 1],
      ['It loses its one outer electron, leaving a full outer shell.', 2],
    ],
    0.44,
  ],
  [
    'electrolysis',
    'What forms at the cathode when molten lead bromide is electrolysed?',
    1,
    [
      ['Bromine.', 0],
      ['Lead.', 1],
    ],
    0.55,
  ],
  [
    'isotopes',
    'What are isotopes?',
    2,
    [
      ['Atoms with different numbers of protons.', 0],
      ['Atoms of one element with different masses.', 1],
      [
        'Atoms of one element with the same number of protons and different numbers of neutrons.',
        2,
      ],
    ],
    0.7,
  ],
  [
    'alkali',
    'What happens to reactivity down Group 1?',
    1,
    [
      ['It falls.', 0],
      ['It rises.', 1],
    ],
    0.83,
  ],
  [
    'mole',
    'What is the mass of one mole of carbon-12?',
    1,
    [
      ['6 g.', 0],
      ['12 g.', 1],
    ],
    0.9,
  ],
];
const NAMES = [
  'Ada Bennett',
  'Ben Carter',
  'Chloe Evans',
  'Dylan Hughes',
  'Esme Patel',
  'Finn Wilson',
  'Grace Osei',
  'Hamza Malik',
  'Isla Reid',
  'Jacob Stone',
  'Kezia Brown',
  'Liam Doyle',
  'Maya Singh',
  'Noah Clarke',
  'Olivia Grant',
  'Priya Nair',
  'Quinn Foster',
  'Rosa Mendes',
  'Sam Turner',
  'Tilly Marsh',
  'Umar Aziz',
  'Violet Shaw',
  'Will Harper',
  'Zara Khan',
];
const OTHERS = [
  'Aisha Rahman',
  'Callum Price',
  'Daisy Ford',
  'Ellis Webb',
  'Freya Lunn',
  'George Amos',
  'Hannah Pike',
  'Idris Cole',
  'Jess Moran',
  'Kai Benson',
  'Lucy Tran',
  'Mo Farouk',
  'Nina Ross',
  'Owen Blake',
  'Poppy Lane',
  'Reece Hart',
];
export const DAYS = 14;
export const dayOf = (back: number) => {
  const d = new Date();
  d.setDate(d.getDate() - back);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
export const freshRoom = (name: string, course: string, hue: string): Room => ({
  id: `r${Date.now()}`,
  name,
  course,
  hue,
  code: 'MXT4-72QK',
  recovery: 'K7QM 4XWP 9RTD H2VN 6CJF 3YBL',
  locked: false,
  invited: false,
  pupils: [],
  ask: BIOLOGY,
});
export const ROOMS: Room[] = [
  {
    id: 'b10',
    name: '10B Biology',
    course: 'Biology',
    hue: '#b03aa8',
    code: 'BIO7-4K2P',
    recovery: 'W4PD 8KTM 2XQV 7HRC 5NJY 9FLB',
    locked: false,
    invited: true,
    pupils: NAMES,
    ask: BIOLOGY,
  },
  {
    id: 'c11',
    name: '11A Chemistry',
    course: 'Chemistry',
    hue: '#c77a1b',
    code: 'CHM4-9WTR',
    recovery: 'T9VK 3MWX 6PDQ 4CHR 8YNF 2JLB',
    locked: false,
    invited: true,
    pupils: OTHERS,
    ask: CHEMISTRY,
  },
  {
    id: 'b9',
    name: '9C Biology',
    course: 'Biology',
    hue: '#0f7f74',
    code: 'BIO3-8NHD',
    recovery: 'H6RT 2QXM 9KWP 5VDC 3FJN 7YLB',
    locked: true,
    invited: true,
    pupils: OTHERS.slice(0, 12),
    ask: BIOLOGY.slice(1),
  },
];
/** One day's reports. Not every pupil sends one, and fewer do at a weekend. */
export function reportsOn(room: Room, back: number): DailyEvidence[] {
  const day = dayOf(back),
    at = Date.parse(`${day}T16:00:00Z`),
    week = new Date(at).getUTCDay(),
    rest = week === 0 || week === 6;
  return room.pupils.flatMap((label, p) => {
    if (noise(`${room.id}${p}sent${back}`) > (back === 0 ? 0.88 : rest ? 0.34 : 0.8)) return [];
    const skill = noise(`${room.id}${p}able`),
      better = (DAYS - back) * 0.008;
    const events = room.ask.flatMap(
      ([id, prompt, available, answers, ease]): DailyEvidenceEvent[] => {
        if (noise(`${room.id}${p}${id}did${back}`) > 0.94) return [];
        const known = answers.filter((a) => a[1] !== null),
          roll = noise(`${room.id}${p}${id}${back}`) * 0.62 + skill * 0.38,
          best = 1 - ease - better;
        const odd = answers.find((a) => a[1] === null),
          pick =
            odd && noise(`${p}${id}odd${back}`) < 0.09
              ? odd
              : roll > best
                ? known.filter((a) => a[1] === available)[
                    p % known.filter((a) => a[1] === available).length
                  ]!
                : known.filter((a) => a[1]! < available)[
                    roll > best * 0.55 ? known.filter((a) => a[1]! < available).length - 1 : 0
                  ]!;
        return [
          {
            id: `${p}${id}`,
            kind: 'question',
            at,
            itemId: id,
            prompt,
            answer: pick[0],
            conceptIds: [],
            earned: pick[1],
            available,
            retained: null,
            criteria: [],
            marking: 'self',
            disputed: false,
            shortened: false,
          },
        ];
      },
    );
    return [
      {
        v: 1 as const,
        shareId: '0'.repeat(32),
        day,
        pupil: { id: String(p).padStart(32, '0'), label },
        events,
        omitted: 0,
      },
    ];
  });
}
