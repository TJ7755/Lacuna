// Verified openly licensed audio clips for Cambridge IGCSE Music listening drills.

export type InstrumentCategory = 'orchestral' | 'world';

export interface InstrumentClip {
  readonly url: string;
  readonly durationSec: number;
  readonly sourceTitle: string;
  readonly sourceUrl: string;
  readonly author: string;
  readonly licence: string;
  readonly attribution: string;
}

export interface InstrumentEntry {
  readonly id: string;
  readonly category: InstrumentCategory;
  readonly key: string;
  readonly name: string;
  readonly family: string;
  readonly clips: readonly InstrumentClip[];
}

export const INSTRUMENT_ENTRIES: readonly InstrumentEntry[] = [
  {
    id: 'instr:orchestral:violin',
    category: 'orchestral',
    key: 'violin',
    name: 'Violin',
    family: 'Strings',
    clips: [
      {
        url: '/audio/orchestral/violin_01.mp3',
        durationSec: 5.93,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Violin',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Violin — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/violin_02.mp3',
        durationSec: 6.16,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Violin',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Violin — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/violin_03.mp3',
        durationSec: 6.39,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Violin',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Violin — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:viola',
    category: 'orchestral',
    key: 'viola',
    name: 'Viola',
    family: 'Strings',
    clips: [
      {
        url: '/audio/orchestral/viola_01.mp3',
        durationSec: 6.16,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Viola',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Viola — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/viola_02.mp3',
        durationSec: 6.39,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Viola',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Viola — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/viola_03.mp3',
        durationSec: 6.62,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Viola',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Viola — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:cello',
    category: 'orchestral',
    key: 'cello',
    name: 'Cello',
    family: 'Strings',
    clips: [
      {
        url: '/audio/orchestral/cello_01.mp3',
        durationSec: 6.39,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Cello',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Cello — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/cello_02.mp3',
        durationSec: 6.62,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Cello',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Cello — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/cello_03.mp3',
        durationSec: 5.93,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Cello',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Cello — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:double-bass',
    category: 'orchestral',
    key: 'double bass',
    name: 'Double bass',
    family: 'Strings',
    clips: [
      {
        url: '/audio/orchestral/double_bass_01.mp3',
        durationSec: 6.62,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Double bass',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Double bass — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/double_bass_02.mp3',
        durationSec: 5.93,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Double bass',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Double bass — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/double_bass_03.mp3',
        durationSec: 6.16,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Double bass',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Double bass — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:harp',
    category: 'orchestral',
    key: 'harp',
    name: 'Harp',
    family: 'Strings',
    clips: [
      {
        url: '/audio/orchestral/harp_01.mp3',
        durationSec: 5.93,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Harp',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Harp — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/harp_02.mp3',
        durationSec: 6.16,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Harp',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Harp — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/harp_03.mp3',
        durationSec: 6.39,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Harp',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Harp — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:flute',
    category: 'orchestral',
    key: 'flute',
    name: 'Flute',
    family: 'Woodwind',
    clips: [
      {
        url: '/audio/orchestral/flute_01.mp3',
        durationSec: 6.16,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Flute',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Flute — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/flute_02.mp3',
        durationSec: 6.39,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Flute',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Flute — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/flute_03.mp3',
        durationSec: 6.62,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Flute',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Flute — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:piccolo',
    category: 'orchestral',
    key: 'piccolo',
    name: 'Piccolo',
    family: 'Woodwind',
    clips: [
      {
        url: '/audio/orchestral/piccolo_01.mp3',
        durationSec: 6.39,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Piccolo',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Piccolo — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/piccolo_02.mp3',
        durationSec: 6.62,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Piccolo',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Piccolo — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/piccolo_03.mp3',
        durationSec: 5.93,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Piccolo',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Piccolo — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:oboe',
    category: 'orchestral',
    key: 'oboe',
    name: 'Oboe',
    family: 'Woodwind',
    clips: [
      {
        url: '/audio/orchestral/oboe_01.mp3',
        durationSec: 6.62,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Oboe',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Oboe — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/oboe_02.mp3',
        durationSec: 5.93,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Oboe',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Oboe — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/oboe_03.mp3',
        durationSec: 6.16,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Oboe',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Oboe — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:clarinet',
    category: 'orchestral',
    key: 'clarinet',
    name: 'Clarinet',
    family: 'Woodwind',
    clips: [
      {
        url: '/audio/orchestral/clarinet_01.mp3',
        durationSec: 5.93,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Clarinet',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Clarinet — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/clarinet_02.mp3',
        durationSec: 6.16,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Clarinet',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Clarinet — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/clarinet_03.mp3',
        durationSec: 6.39,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Clarinet',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Clarinet — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:bassoon',
    category: 'orchestral',
    key: 'bassoon',
    name: 'Bassoon',
    family: 'Woodwind',
    clips: [
      {
        url: '/audio/orchestral/bassoon_01.mp3',
        durationSec: 6.16,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Bassoon',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Bassoon — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/bassoon_02.mp3',
        durationSec: 6.39,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Bassoon',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Bassoon — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/bassoon_03.mp3',
        durationSec: 6.62,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Bassoon',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Bassoon — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:trumpet',
    category: 'orchestral',
    key: 'trumpet',
    name: 'Trumpet',
    family: 'Brass',
    clips: [
      {
        url: '/audio/orchestral/trumpet_01.mp3',
        durationSec: 6.39,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Trumpet',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Trumpet — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/trumpet_02.mp3',
        durationSec: 6.62,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Trumpet',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Trumpet — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/trumpet_03.mp3',
        durationSec: 5.93,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Trumpet',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Trumpet — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:french-horn',
    category: 'orchestral',
    key: 'french horn',
    name: 'French horn',
    family: 'Brass',
    clips: [
      {
        url: '/audio/orchestral/french_horn_01.mp3',
        durationSec: 6.62,
        sourceTitle: 'VS Chamber Orchestra Community Edition — French horn',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — French horn — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/french_horn_02.mp3',
        durationSec: 5.93,
        sourceTitle: 'VS Chamber Orchestra Community Edition — French horn',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — French horn — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/french_horn_03.mp3',
        durationSec: 6.16,
        sourceTitle: 'VS Chamber Orchestra Community Edition — French horn',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — French horn — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:trombone',
    category: 'orchestral',
    key: 'trombone',
    name: 'Trombone',
    family: 'Brass',
    clips: [
      {
        url: '/audio/orchestral/trombone_01.mp3',
        durationSec: 5.93,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Trombone',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Trombone — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/trombone_02.mp3',
        durationSec: 6.16,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Trombone',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Trombone — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/trombone_03.mp3',
        durationSec: 6.39,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Trombone',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Trombone — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:tuba',
    category: 'orchestral',
    key: 'tuba',
    name: 'Tuba',
    family: 'Brass',
    clips: [
      {
        url: '/audio/orchestral/tuba_01.mp3',
        durationSec: 6.16,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Tuba',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Tuba — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/tuba_02.mp3',
        durationSec: 6.39,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Tuba',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Tuba — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/tuba_03.mp3',
        durationSec: 6.62,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Tuba',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Tuba — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:xylophone',
    category: 'orchestral',
    key: 'xylophone',
    name: 'Xylophone',
    family: 'Percussion & keyboard',
    clips: [
      {
        url: '/audio/orchestral/xylophone_01.mp3',
        durationSec: 6.39,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Xylophone',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Xylophone — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/xylophone_02.mp3',
        durationSec: 6.62,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Xylophone',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Xylophone — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/xylophone_03.mp3',
        durationSec: 5.93,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Xylophone',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Xylophone — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:marimba',
    category: 'orchestral',
    key: 'marimba',
    name: 'Marimba',
    family: 'Percussion & keyboard',
    clips: [
      {
        url: '/audio/orchestral/marimba_01.mp3',
        durationSec: 6.62,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Marimba',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Marimba — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/marimba_02.mp3',
        durationSec: 5.93,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Marimba',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Marimba — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/marimba_03.mp3',
        durationSec: 6.16,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Marimba',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Marimba — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:bass-clarinet',
    category: 'orchestral',
    key: 'bass clarinet',
    name: 'Bass clarinet',
    family: 'Woodwind',
    clips: [
      {
        url: '/audio/orchestral/bass_clarinet_01.mp3',
        durationSec: 5.93,
        sourceTitle: 'University of Iowa Musical Instrument Samples — BassClarinet.mf.Db2Bb2.aiff',
        sourceUrl:
          'https://theremin.music.uiowa.edu/sound%20files/MIS/Woodwinds/bassclarinet/BassClarinet.mf.Db2Bb2.aiff',
        author: 'Lawrence Fritts, University of Iowa',
        licence: 'University of Iowa MIS — unrestricted use',
        attribution:
          'University of Iowa Musical Instrument Samples — BassClarinet.mf.Db2Bb2.aiff — Lawrence Fritts, University of Iowa. https://theremin.music.uiowa.edu/sound%20files/MIS/Woodwinds/bassclarinet/BassClarinet.mf.Db2Bb2.aiff · University of Iowa MIS — unrestricted use https://theremin.music.uiowa.edu/MIS.html. Original sequence of edited notes. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/bass_clarinet_02.mp3',
        durationSec: 6.16,
        sourceTitle: 'University of Iowa Musical Instrument Samples — BassClarinet.mf.Db2Bb2.aiff',
        sourceUrl:
          'https://theremin.music.uiowa.edu/sound%20files/MIS/Woodwinds/bassclarinet/BassClarinet.mf.Db2Bb2.aiff',
        author: 'Lawrence Fritts, University of Iowa',
        licence: 'University of Iowa MIS — unrestricted use',
        attribution:
          'University of Iowa Musical Instrument Samples — BassClarinet.mf.Db2Bb2.aiff — Lawrence Fritts, University of Iowa. https://theremin.music.uiowa.edu/sound%20files/MIS/Woodwinds/bassclarinet/BassClarinet.mf.Db2Bb2.aiff · University of Iowa MIS — unrestricted use https://theremin.music.uiowa.edu/MIS.html. Original sequence of edited notes. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/bass_clarinet_03.mp3',
        durationSec: 6.39,
        sourceTitle: 'University of Iowa Musical Instrument Samples — BassClarinet.mf.Db2Bb2.aiff',
        sourceUrl:
          'https://theremin.music.uiowa.edu/sound%20files/MIS/Woodwinds/bassclarinet/BassClarinet.mf.Db2Bb2.aiff',
        author: 'Lawrence Fritts, University of Iowa',
        licence: 'University of Iowa MIS — unrestricted use',
        attribution:
          'University of Iowa Musical Instrument Samples — BassClarinet.mf.Db2Bb2.aiff — Lawrence Fritts, University of Iowa. https://theremin.music.uiowa.edu/sound%20files/MIS/Woodwinds/bassclarinet/BassClarinet.mf.Db2Bb2.aiff · University of Iowa MIS — unrestricted use https://theremin.music.uiowa.edu/MIS.html. Original sequence of edited notes. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:saxophone',
    category: 'orchestral',
    key: 'saxophone',
    name: 'Saxophone',
    family: 'Woodwind',
    clips: [
      {
        url: '/audio/orchestral/saxophone_01.mp3',
        durationSec: 6.16,
        sourceTitle: 'University of Iowa Musical Instrument Samples — AltoSax.Vib.mf.C4B4.aiff',
        sourceUrl:
          'https://theremin.music.uiowa.edu/sound%20files/MIS/Woodwinds/altosaxophone/AltoSax.Vib.mf.C4B4.aiff',
        author: 'Lawrence Fritts, University of Iowa',
        licence: 'University of Iowa MIS — unrestricted use',
        attribution:
          'University of Iowa Musical Instrument Samples — AltoSax.Vib.mf.C4B4.aiff — Lawrence Fritts, University of Iowa. https://theremin.music.uiowa.edu/sound%20files/MIS/Woodwinds/altosaxophone/AltoSax.Vib.mf.C4B4.aiff · University of Iowa MIS — unrestricted use https://theremin.music.uiowa.edu/MIS.html. Original sequence of edited notes. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/saxophone_02.mp3',
        durationSec: 6.39,
        sourceTitle: 'University of Iowa Musical Instrument Samples — AltoSax.Vib.mf.C4B4.aiff',
        sourceUrl:
          'https://theremin.music.uiowa.edu/sound%20files/MIS/Woodwinds/altosaxophone/AltoSax.Vib.mf.C4B4.aiff',
        author: 'Lawrence Fritts, University of Iowa',
        licence: 'University of Iowa MIS — unrestricted use',
        attribution:
          'University of Iowa Musical Instrument Samples — AltoSax.Vib.mf.C4B4.aiff — Lawrence Fritts, University of Iowa. https://theremin.music.uiowa.edu/sound%20files/MIS/Woodwinds/altosaxophone/AltoSax.Vib.mf.C4B4.aiff · University of Iowa MIS — unrestricted use https://theremin.music.uiowa.edu/MIS.html. Original sequence of edited notes. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/saxophone_03.mp3',
        durationSec: 6.62,
        sourceTitle: 'University of Iowa Musical Instrument Samples — AltoSax.Vib.mf.C4B4.aiff',
        sourceUrl:
          'https://theremin.music.uiowa.edu/sound%20files/MIS/Woodwinds/altosaxophone/AltoSax.Vib.mf.C4B4.aiff',
        author: 'Lawrence Fritts, University of Iowa',
        licence: 'University of Iowa MIS — unrestricted use',
        attribution:
          'University of Iowa Musical Instrument Samples — AltoSax.Vib.mf.C4B4.aiff — Lawrence Fritts, University of Iowa. https://theremin.music.uiowa.edu/sound%20files/MIS/Woodwinds/altosaxophone/AltoSax.Vib.mf.C4B4.aiff · University of Iowa MIS — unrestricted use https://theremin.music.uiowa.edu/MIS.html. Original sequence of edited notes. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:timpani',
    category: 'orchestral',
    key: 'timpani',
    name: 'Timpani',
    family: 'Percussion & keyboard',
    clips: [
      {
        url: '/audio/orchestral/timpani_01.mp3',
        durationSec: 6.19,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Timpani',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Timpani — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/timpani_02.mp3',
        durationSec: 6.83,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Timpani',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Timpani — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/timpani_03.mp3',
        durationSec: 5.61,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Timpani',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Timpani — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:contrabassoon',
    category: 'orchestral',
    key: 'contrabassoon',
    name: 'Contrabassoon',
    family: 'Woodwind',
    clips: [
      {
        url: '/audio/orchestral/contrabassoon_01.mp3',
        durationSec: 5.5,
        sourceTitle: 'Contra2.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Contra2.ogg',
        author: 'Kat Walsh (Mindspillage), music by J. S. Bach',
        licence: 'CC BY-SA 3.0',
        attribution:
          'Contra2.ogg — Kat Walsh (Mindspillage), music by J. S. Bach. https://commons.wikimedia.org/wiki/File:Contra2.ogg · CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/. Edited excerpt from 0.48 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/contrabassoon_02.mp3',
        durationSec: 5.1,
        sourceTitle: 'Contra2.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Contra2.ogg',
        author: 'Kat Walsh (Mindspillage), music by J. S. Bach',
        licence: 'CC BY-SA 3.0',
        attribution:
          'Contra2.ogg — Kat Walsh (Mindspillage), music by J. S. Bach. https://commons.wikimedia.org/wiki/File:Contra2.ogg · CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/. Edited excerpt from 5.98 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/contrabassoon_03.mp3',
        durationSec: 5.8,
        sourceTitle: 'Contra2.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Contra2.ogg',
        author: 'Kat Walsh (Mindspillage), music by J. S. Bach',
        licence: 'CC BY-SA 3.0',
        attribution:
          'Contra2.ogg — Kat Walsh (Mindspillage), music by J. S. Bach. https://commons.wikimedia.org/wiki/File:Contra2.ogg · CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0/. Edited excerpt from 11.08 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:harpsichord',
    category: 'orchestral',
    key: 'harpsichord',
    name: 'Harpsichord',
    family: 'Percussion & keyboard',
    clips: [
      {
        url: '/audio/orchestral/harpsichord_01.mp3',
        durationSec: 6.8,
        sourceTitle: 'Louis Couperin Chaconne en ré.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Louis_Couperin_Chaconne_en_r%C3%A9.ogg',
        author: 'Richard D Siegel, music by Louis Couperin',
        licence: 'CC BY-SA 4.0',
        attribution:
          'Louis Couperin Chaconne en ré.ogg — Richard D Siegel, music by Louis Couperin. https://commons.wikimedia.org/wiki/File:Louis_Couperin_Chaconne_en_r%C3%A9.ogg · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0. Edited excerpt from 9.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/harpsichord_02.mp3',
        durationSec: 7.0,
        sourceTitle: 'Louis Couperin Chaconne en ré.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Louis_Couperin_Chaconne_en_r%C3%A9.ogg',
        author: 'Richard D Siegel, music by Louis Couperin',
        licence: 'CC BY-SA 4.0',
        attribution:
          'Louis Couperin Chaconne en ré.ogg — Richard D Siegel, music by Louis Couperin. https://commons.wikimedia.org/wiki/File:Louis_Couperin_Chaconne_en_r%C3%A9.ogg · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0. Edited excerpt from 26.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/harpsichord_03.mp3',
        durationSec: 6.5,
        sourceTitle: 'Louis Couperin Chaconne en ré.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Louis_Couperin_Chaconne_en_r%C3%A9.ogg',
        author: 'Richard D Siegel, music by Louis Couperin',
        licence: 'CC BY-SA 4.0',
        attribution:
          'Louis Couperin Chaconne en ré.ogg — Richard D Siegel, music by Louis Couperin. https://commons.wikimedia.org/wiki/File:Louis_Couperin_Chaconne_en_r%C3%A9.ogg · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0. Edited excerpt from 62.00 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:orchestral:vibraphone',
    category: 'orchestral',
    key: 'vibraphone',
    name: 'Vibraphone',
    family: 'Percussion & keyboard',
    clips: [
      {
        url: '/audio/orchestral/vibraphone_01.mp3',
        durationSec: 5.59,
        sourceTitle: 'F scale on vibraphone.oga',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:F_scale_on_vibraphone.oga',
        author: 'Why? I Ask',
        licence: 'CC BY-SA 4.0',
        attribution:
          'F scale on vibraphone.oga — Why? I Ask. https://commons.wikimedia.org/wiki/File:F_scale_on_vibraphone.oga · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0. Edited excerpt from 0.507 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/vibraphone_02.mp3',
        durationSec: 5.72,
        sourceTitle: 'Vibraphone mallet dampening.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Vibraphone_mallet_dampening.ogg',
        author: 'Why? I Ask',
        licence: 'CC BY-SA 4.0',
        attribution:
          'Vibraphone mallet dampening.ogg — Why? I Ask. https://commons.wikimedia.org/wiki/File:Vibraphone_mallet_dampening.ogg · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0. Edited excerpt from 0.486 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/orchestral/vibraphone_03.mp3',
        durationSec: 6.7,
        sourceTitle: 'University of Iowa Musical Instrument Samples — Vibraphone',
        sourceUrl: 'https://theremin.music.uiowa.edu/MIS-Pitches-2012/MISVibraphone2012.html',
        author: 'Lawrence Fritts, University of Iowa',
        licence: 'University of Iowa MIS — unrestricted use',
        attribution:
          'University of Iowa Musical Instrument Samples — Vibraphone — Lawrence Fritts, University of Iowa. https://theremin.music.uiowa.edu/MIS-Pitches-2012/MISVibraphone2012.html · University of Iowa MIS — unrestricted use https://theremin.music.uiowa.edu/MIS.html. Original sequence of edited notes. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:claves',
    category: 'world',
    key: 'claves',
    name: 'Claves',
    family: 'Salsa',
    clips: [
      {
        url: '/audio/world/claves_01.mp3',
        durationSec: 5.66,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Claves',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Claves — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/claves_02.mp3',
        durationSec: 6.21,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Claves',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Claves — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/claves_03.mp3',
        durationSec: 5.61,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Claves',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Claves — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:congas',
    category: 'world',
    key: 'congas',
    name: 'Congas',
    family: 'Salsa',
    clips: [
      {
        url: '/audio/world/congas_01.mp3',
        durationSec: 6.19,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Congas',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Congas — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/congas_02.mp3',
        durationSec: 6.83,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Congas',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Congas — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/congas_03.mp3',
        durationSec: 5.61,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Congas',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Congas — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:maracas',
    category: 'world',
    key: 'maracas',
    name: 'Maracas',
    family: 'Salsa',
    clips: [
      {
        url: '/audio/world/maracas_01.mp3',
        durationSec: 6.19,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Maracas',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Maracas — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/maracas_02.mp3',
        durationSec: 6.83,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Maracas',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Maracas — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/maracas_03.mp3',
        durationSec: 5.61,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Maracas',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Maracas — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:cowbell',
    category: 'world',
    key: 'cowbell',
    name: 'Cowbell',
    family: 'Salsa',
    clips: [
      {
        url: '/audio/world/cowbell_01.mp3',
        durationSec: 6.19,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Cowbell',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Cowbell — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/cowbell_02.mp3',
        durationSec: 6.83,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Cowbell',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Cowbell — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/cowbell_03.mp3',
        durationSec: 5.61,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Cowbell',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Cowbell — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:guiro',
    category: 'world',
    key: 'guiro',
    name: 'Güiro',
    family: 'Salsa',
    clips: [
      {
        url: '/audio/world/guiro_01.mp3',
        durationSec: 6.19,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Güiro',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Güiro — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/guiro_02.mp3',
        durationSec: 6.83,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Güiro',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Güiro — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/guiro_03.mp3',
        durationSec: 5.61,
        sourceTitle: 'VS Chamber Orchestra Community Edition — Güiro',
        sourceUrl:
          'https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e',
        author: 'Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote',
        licence: 'CC0 1.0',
        attribution:
          'VS Chamber Orchestra Community Edition — Güiro — Sam Gossner and Simon Dalzell, sample editing by Elan Hickler / Soundemote. https://github.com/sgossner/VSCO-2-CE/tree/440300901dfe9275fd84e0b7763af1f8443ae62e · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original sequence of edited samples. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:bandoneon',
    category: 'world',
    key: 'bandoneon',
    name: 'Bandoneón',
    family: 'Tango',
    clips: [
      {
        url: '/audio/world/bandoneon_01.mp3',
        durationSec: 5.9,
        sourceTitle: 'Bandoneón.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bandone%C3%B3n.ogg',
        author: 'Poniol60',
        licence: 'CC BY-SA 3.0',
        attribution:
          'Bandoneón.ogg — Poniol60. https://commons.wikimedia.org/wiki/File:Bandone%C3%B3n.ogg · CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0. Edited excerpt from 0.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/bandoneon_02.mp3',
        durationSec: 5.9,
        sourceTitle: 'Bandoneón.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bandone%C3%B3n.ogg',
        author: 'Poniol60',
        licence: 'CC BY-SA 3.0',
        attribution:
          'Bandoneón.ogg — Poniol60. https://commons.wikimedia.org/wiki/File:Bandone%C3%B3n.ogg · CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0. Edited excerpt from 5.90 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/bandoneon_03.mp3',
        durationSec: 6.1,
        sourceTitle: 'Bandoneón.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bandone%C3%B3n.ogg',
        author: 'Poniol60',
        licence: 'CC BY-SA 3.0',
        attribution:
          'Bandoneón.ogg — Poniol60. https://commons.wikimedia.org/wiki/File:Bandone%C3%B3n.ogg · CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0. Edited excerpt from 11.80 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:timbales',
    category: 'world',
    key: 'timbales',
    name: 'Timbales',
    family: 'Salsa',
    clips: [
      {
        url: '/audio/world/timbales_01.mp3',
        durationSec: 5.0,
        sourceTitle: 'Timbales.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Timbales.ogg',
        author: 'Krol111',
        licence: 'CC BY-SA 4.0',
        attribution:
          'Timbales.ogg — Krol111. https://commons.wikimedia.org/wiki/File:Timbales.ogg · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0. Edited excerpt from 0.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/timbales_02.mp3',
        durationSec: 6.27,
        sourceTitle: '50 Timbales Hits.mp3',
        sourceUrl: 'https://freesound.org/people/hello_flowers/sounds/41196/',
        author: 'hello_flowers',
        licence: 'CC0 1.0',
        attribution:
          '50 Timbales Hits.mp3 — hello_flowers. https://freesound.org/people/hello_flowers/sounds/41196/ · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original rhythm arranged from individual hits. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/timbales_03.mp3',
        durationSec: 6.27,
        sourceTitle: '50 Timbales Hits.mp3',
        sourceUrl: 'https://freesound.org/people/hello_flowers/sounds/41196/',
        author: 'hello_flowers',
        licence: 'CC0 1.0',
        attribution:
          '50 Timbales Hits.mp3 — hello_flowers. https://freesound.org/people/hello_flowers/sounds/41196/ · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Original rhythm arranged from individual hits. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:sitar',
    category: 'world',
    key: 'sitar',
    name: 'Sitar',
    family: 'Hindustani',
    clips: [
      {
        url: '/audio/world/sitar_01.mp3',
        durationSec: 6.5,
        sourceTitle: 'Sitar clipping.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Sitar_clipping.ogg',
        author: 'Sanath311',
        licence: 'CC BY-SA 3.0',
        attribution:
          'Sitar clipping.ogg — Sanath311. https://commons.wikimedia.org/wiki/File:Sitar_clipping.ogg · CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0. Edited excerpt from 0.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/sitar_02.mp3',
        durationSec: 6.7,
        sourceTitle: 'Sitar clipping.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Sitar_clipping.ogg',
        author: 'Sanath311',
        licence: 'CC BY-SA 3.0',
        attribution:
          'Sitar clipping.ogg — Sanath311. https://commons.wikimedia.org/wiki/File:Sitar_clipping.ogg · CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0. Edited excerpt from 6.50 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/sitar_03.mp3',
        durationSec: 7.0,
        sourceTitle: 'RanjitMakkuniRagaKaushiKanra.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:RanjitMakkuniRagaKaushiKanra.ogg',
        author: 'TheRealRanjitMakkuni, performed by Ranjit Makkuni with Akram Khan on tabla',
        licence: 'CC BY-SA 3.0',
        attribution:
          'RanjitMakkuniRagaKaushiKanra.ogg — TheRealRanjitMakkuni, performed by Ranjit Makkuni with Akram Khan on tabla. https://commons.wikimedia.org/wiki/File:RanjitMakkuniRagaKaushiKanra.ogg · CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0. Edited excerpt from 6.00 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:bansuri',
    category: 'world',
    key: 'bansuri',
    name: 'Bansuri',
    family: 'Hindustani',
    clips: [
      {
        url: '/audio/world/bansuri_01.mp3',
        durationSec: 7.0,
        sourceTitle: 'Bansuri sample E bass.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bansuri_sample_E_bass.ogg',
        author: 'Prithoo (Commons uploader, own work)',
        licence: 'Public domain',
        attribution:
          'Bansuri sample E bass.ogg — Prithoo (Commons uploader, own work). https://commons.wikimedia.org/wiki/File:Bansuri_sample_E_bass.ogg · Public domain https://commons.wikimedia.org/wiki/File:Bansuri_sample_E_bass.ogg. Edited excerpt from 8.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/bansuri_02.mp3',
        durationSec: 7.0,
        sourceTitle: 'Bansuri sample E bass.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bansuri_sample_E_bass.ogg',
        author: 'Prithoo (Commons uploader, own work)',
        licence: 'Public domain',
        attribution:
          'Bansuri sample E bass.ogg — Prithoo (Commons uploader, own work). https://commons.wikimedia.org/wiki/File:Bansuri_sample_E_bass.ogg · Public domain https://commons.wikimedia.org/wiki/File:Bansuri_sample_E_bass.ogg. Edited excerpt from 46.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/bansuri_03.mp3',
        durationSec: 7.0,
        sourceTitle: 'Bansuri sample E bass.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Bansuri_sample_E_bass.ogg',
        author: 'Prithoo (Commons uploader, own work)',
        licence: 'Public domain',
        attribution:
          'Bansuri sample E bass.ogg — Prithoo (Commons uploader, own work). https://commons.wikimedia.org/wiki/File:Bansuri_sample_E_bass.ogg · Public domain https://commons.wikimedia.org/wiki/File:Bansuri_sample_E_bass.ogg. Edited excerpt from 74.00 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:tabla',
    category: 'world',
    key: 'tabla',
    name: 'Tabla',
    family: 'Hindustani',
    clips: [
      {
        url: '/audio/world/tabla_01.mp3',
        durationSec: 6.29,
        sourceTitle: 'Tabla drums demo.webm',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Tabla_drums_demo.webm',
        author: 'tabladrumsonline',
        licence: 'CC BY 3.0',
        attribution:
          'Tabla drums demo.webm — tabladrumsonline. https://commons.wikimedia.org/wiki/File:Tabla_drums_demo.webm · CC BY 3.0 https://creativecommons.org/licenses/by/3.0. Edited excerpt from 17.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/tabla_02.mp3',
        durationSec: 6.5,
        sourceTitle: 'Tabla drums demo.webm',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Tabla_drums_demo.webm',
        author: 'tabladrumsonline',
        licence: 'CC BY 3.0',
        attribution:
          'Tabla drums demo.webm — tabladrumsonline. https://commons.wikimedia.org/wiki/File:Tabla_drums_demo.webm · CC BY 3.0 https://creativecommons.org/licenses/by/3.0. Edited excerpt from 53.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/tabla_03.mp3',
        durationSec: 6.59,
        sourceTitle: 'Tabla drums demo.webm',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Tabla_drums_demo.webm',
        author: 'tabladrumsonline',
        licence: 'CC BY 3.0',
        attribution:
          'Tabla drums demo.webm — tabladrumsonline. https://commons.wikimedia.org/wiki/File:Tabla_drums_demo.webm · CC BY 3.0 https://creativecommons.org/licenses/by/3.0. Edited excerpt from 95.00 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:erhu',
    category: 'world',
    key: 'erhu',
    name: 'Erhu',
    family: 'Chinese silk and bamboo',
    clips: [
      {
        url: '/audio/world/erhu_01.mp3',
        durationSec: 7.0,
        sourceTitle: '二泉映月.ogg',
        sourceUrl:
          'https://commons.wikimedia.org/wiki/File:%E4%BA%8C%E6%B3%89%E6%98%A0%E6%9C%88.ogg',
        author: 'Zhang Peijian, recorded by David290, music by Abing',
        licence: 'CC BY-SA 4.0',
        attribution:
          '二泉映月.ogg — Zhang Peijian, recorded by David290, music by Abing. https://commons.wikimedia.org/wiki/File:%E4%BA%8C%E6%B3%89%E6%98%A0%E6%9C%88.ogg · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0. Edited excerpt from 63.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/erhu_02.mp3',
        durationSec: 6.6,
        sourceTitle: '二泉映月.ogg',
        sourceUrl:
          'https://commons.wikimedia.org/wiki/File:%E4%BA%8C%E6%B3%89%E6%98%A0%E6%9C%88.ogg',
        author: 'Zhang Peijian, recorded by David290, music by Abing',
        licence: 'CC BY-SA 4.0',
        attribution:
          '二泉映月.ogg — Zhang Peijian, recorded by David290, music by Abing. https://commons.wikimedia.org/wiki/File:%E4%BA%8C%E6%B3%89%E6%98%A0%E6%9C%88.ogg · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0. Edited excerpt from 139.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/erhu_03.mp3',
        durationSec: 7.0,
        sourceTitle: '二泉映月.ogg',
        sourceUrl:
          'https://commons.wikimedia.org/wiki/File:%E4%BA%8C%E6%B3%89%E6%98%A0%E6%9C%88.ogg',
        author: 'Zhang Peijian, recorded by David290, music by Abing',
        licence: 'CC BY-SA 4.0',
        attribution:
          '二泉映月.ogg — Zhang Peijian, recorded by David290, music by Abing. https://commons.wikimedia.org/wiki/File:%E4%BA%8C%E6%B3%89%E6%98%A0%E6%9C%88.ogg · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0. Edited excerpt from 190.00 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:pipa',
    category: 'world',
    key: 'pipa',
    name: 'Pipa',
    family: 'Chinese silk and bamboo',
    clips: [
      {
        url: '/audio/world/pipa_01.mp3',
        durationSec: 7.4,
        sourceTitle: 'Pipa - sound.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Pipa_-_sound.ogg',
        author: 'Francesc Fort',
        licence: 'CC BY-SA 4.0',
        attribution:
          'Pipa - sound.ogg — Francesc Fort. https://commons.wikimedia.org/wiki/File:Pipa_-_sound.ogg · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0. Edited excerpt from 2.45 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/pipa_02.mp3',
        durationSec: 6.1,
        sourceTitle: 'Pipa-3.wav',
        sourceUrl: 'https://freesound.org/people/xserra/sounds/162085/',
        author: 'xserra',
        licence: 'CC BY 4.0',
        attribution:
          'Pipa-3.wav — xserra. https://freesound.org/people/xserra/sounds/162085/ · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Edited excerpt from 5.70 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/pipa_03.mp3',
        durationSec: 6.6,
        sourceTitle: 'Pipa-3.wav',
        sourceUrl: 'https://freesound.org/people/xserra/sounds/162085/',
        author: 'xserra',
        licence: 'CC BY 4.0',
        attribution:
          'Pipa-3.wav — xserra. https://freesound.org/people/xserra/sounds/162085/ · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Edited excerpt from 47.90 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:dizi',
    category: 'world',
    key: 'dizi',
    name: 'Dizi',
    family: 'Chinese silk and bamboo',
    clips: [
      {
        url: '/audio/world/dizi_01.mp3',
        durationSec: 5.15,
        sourceTitle: 'DiZi Chinese Flute Sample.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:DiZi_Chinese_Flute_Sample.ogg',
        author: 'Gorgoroth6669',
        licence: 'CC0 1.0',
        attribution:
          'DiZi Chinese Flute Sample.ogg — Gorgoroth6669. https://commons.wikimedia.org/wiki/File:DiZi_Chinese_Flute_Sample.ogg · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/deed.en. Edited excerpt from 0.37 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/dizi_02.mp3',
        durationSec: 5.15,
        sourceTitle: 'DiZi Chinese Flute Sample.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:DiZi_Chinese_Flute_Sample.ogg',
        author: 'Gorgoroth6669',
        licence: 'CC0 1.0',
        attribution:
          'DiZi Chinese Flute Sample.ogg — Gorgoroth6669. https://commons.wikimedia.org/wiki/File:DiZi_Chinese_Flute_Sample.ogg · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/deed.en. Edited excerpt from 5.52 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/dizi_03.mp3',
        durationSec: 5.1,
        sourceTitle: 'DiZi Chinese Flute Sample.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:DiZi_Chinese_Flute_Sample.ogg',
        author: 'Gorgoroth6669',
        licence: 'CC0 1.0',
        attribution:
          'DiZi Chinese Flute Sample.ogg — Gorgoroth6669. https://commons.wikimedia.org/wiki/File:DiZi_Chinese_Flute_Sample.ogg · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/deed.en. Edited excerpt from 10.67 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:oud',
    category: 'world',
    key: 'oud',
    name: 'Oud',
    family: 'Arab takht',
    clips: [
      {
        url: '/audio/world/oud_01.mp3',
        durationSec: 6.8,
        sourceTitle: 'Oud music by Andy R. Jordan 2v2.mp3',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Oud_music_by_Andy_R._Jordan_2v2.mp3',
        author: 'Andy R. Jordan',
        licence: 'CC BY-SA 3.0',
        attribution:
          'Oud music by Andy R. Jordan 2v2.mp3 — Andy R. Jordan. https://commons.wikimedia.org/wiki/File:Oud_music_by_Andy_R._Jordan_2v2.mp3 · CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0. Edited excerpt from 5.80 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/oud_02.mp3',
        durationSec: 7.0,
        sourceTitle: 'Oud music by Andy R. Jordan 2v2.mp3',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Oud_music_by_Andy_R._Jordan_2v2.mp3',
        author: 'Andy R. Jordan',
        licence: 'CC BY-SA 3.0',
        attribution:
          'Oud music by Andy R. Jordan 2v2.mp3 — Andy R. Jordan. https://commons.wikimedia.org/wiki/File:Oud_music_by_Andy_R._Jordan_2v2.mp3 · CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0. Edited excerpt from 23.50 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/oud_03.mp3',
        durationSec: 6.5,
        sourceTitle: 'Oud music by Andy R. Jordan 2v2.mp3',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Oud_music_by_Andy_R._Jordan_2v2.mp3',
        author: 'Andy R. Jordan',
        licence: 'CC BY-SA 3.0',
        attribution:
          'Oud music by Andy R. Jordan 2v2.mp3 — Andy R. Jordan. https://commons.wikimedia.org/wiki/File:Oud_music_by_Andy_R._Jordan_2v2.mp3 · CC BY-SA 3.0 https://creativecommons.org/licenses/by-sa/3.0. Edited excerpt from 35.00 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:qanun',
    category: 'world',
    key: 'qanun',
    name: 'Qanun',
    family: 'Arab takht',
    clips: [
      {
        url: '/audio/world/qanun_01.mp3',
        durationSec: 6.6,
        sourceTitle: 'Kanun music during the 5th anniversary of Wikimedia Armenia.webm',
        sourceUrl:
          'https://commons.wikimedia.org/wiki/File:Kanun_music_during_the_5th_anniversary_of_Wikimedia_Armenia.webm',
        author: 'Benoît Prieur',
        licence: 'CC0 1.0',
        attribution:
          'Kanun music during the 5th anniversary of Wikimedia Armenia.webm — Benoît Prieur. https://commons.wikimedia.org/wiki/File:Kanun_music_during_the_5th_anniversary_of_Wikimedia_Armenia.webm · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/deed.en. Edited excerpt from 15.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/qanun_02.mp3',
        durationSec: 6.9,
        sourceTitle: 'Kanun music during the 5th anniversary of Wikimedia Armenia.webm',
        sourceUrl:
          'https://commons.wikimedia.org/wiki/File:Kanun_music_during_the_5th_anniversary_of_Wikimedia_Armenia.webm',
        author: 'Benoît Prieur',
        licence: 'CC0 1.0',
        attribution:
          'Kanun music during the 5th anniversary of Wikimedia Armenia.webm — Benoît Prieur. https://commons.wikimedia.org/wiki/File:Kanun_music_during_the_5th_anniversary_of_Wikimedia_Armenia.webm · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/deed.en. Edited excerpt from 26.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/qanun_03.mp3',
        durationSec: 6.4,
        sourceTitle: 'Kanun music during the 5th anniversary of Wikimedia Armenia.webm',
        sourceUrl:
          'https://commons.wikimedia.org/wiki/File:Kanun_music_during_the_5th_anniversary_of_Wikimedia_Armenia.webm',
        author: 'Benoît Prieur',
        licence: 'CC0 1.0',
        attribution:
          'Kanun music during the 5th anniversary of Wikimedia Armenia.webm — Benoît Prieur. https://commons.wikimedia.org/wiki/File:Kanun_music_during_the_5th_anniversary_of_Wikimedia_Armenia.webm · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/deed.en. Edited excerpt from 50.30 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:riq',
    category: 'world',
    key: 'riq',
    name: 'Riq',
    family: 'Arab takht',
    clips: [
      {
        url: '/audio/world/riq_01.mp3',
        durationSec: 6.38,
        sourceTitle: 'Riq demo.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Riq_demo.ogg',
        author: 'Derbake',
        licence: 'CC BY-SA 4.0',
        attribution:
          'Riq demo.ogg — Derbake. https://commons.wikimedia.org/wiki/File:Riq_demo.ogg · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0. Edited excerpt from 1.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/riq_02.mp3',
        durationSec: 6.6,
        sourceTitle: 'Riq demo.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Riq_demo.ogg',
        author: 'Derbake',
        licence: 'CC BY-SA 4.0',
        attribution:
          'Riq demo.ogg — Derbake. https://commons.wikimedia.org/wiki/File:Riq_demo.ogg · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0. Edited excerpt from 11.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/riq_03.mp3',
        durationSec: 7.0,
        sourceTitle: 'Riq demo.ogg',
        sourceUrl: 'https://commons.wikimedia.org/wiki/File:Riq_demo.ogg',
        author: 'Derbake',
        licence: 'CC BY-SA 4.0',
        attribution:
          'Riq demo.ogg — Derbake. https://commons.wikimedia.org/wiki/File:Riq_demo.ogg · CC BY-SA 4.0 https://creativecommons.org/licenses/by-sa/4.0. Edited excerpt from 22.00 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:sarod',
    category: 'world',
    key: 'sarod',
    name: 'Sarod',
    family: 'Hindustani',
    clips: [
      {
        url: '/audio/world/sarod_01.mp3',
        durationSec: 6.3,
        sourceTitle: 'Parag-Chordia-2.wav',
        sourceUrl: 'https://freesound.org/people/xserra/sounds/126404/',
        author: 'xserra, performed by Parag Chordia',
        licence: 'CC BY 4.0',
        attribution:
          'Parag-Chordia-2.wav — xserra, performed by Parag Chordia. https://freesound.org/people/xserra/sounds/126404/ · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Edited excerpt from 5.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/sarod_02.mp3',
        durationSec: 6.4,
        sourceTitle: 'Parag-Chordia-2.wav',
        sourceUrl: 'https://freesound.org/people/xserra/sounds/126404/',
        author: 'xserra, performed by Parag Chordia',
        licence: 'CC BY 4.0',
        attribution:
          'Parag-Chordia-2.wav — xserra, performed by Parag Chordia. https://freesound.org/people/xserra/sounds/126404/ · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Edited excerpt from 20.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/sarod_03.mp3',
        durationSec: 6.0,
        sourceTitle: 'Parag-Chordia-2.wav',
        sourceUrl: 'https://freesound.org/people/xserra/sounds/126404/',
        author: 'xserra, performed by Parag Chordia',
        licence: 'CC BY 4.0',
        attribution:
          'Parag-Chordia-2.wav — xserra, performed by Parag Chordia. https://freesound.org/people/xserra/sounds/126404/ · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Edited excerpt from 36.00 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:sarangi',
    category: 'world',
    key: 'sarangi',
    name: 'Sarangi',
    family: 'Hindustani',
    clips: [
      {
        url: '/audio/world/sarangi_01.mp3',
        durationSec: 5.9,
        sourceTitle: 'SARANGI 1.wav',
        sourceUrl: 'https://freesound.org/people/Johnnydhol/sounds/170316/',
        author: 'Johnnydhol',
        licence: 'CC BY 3.0',
        attribution:
          'SARANGI 1.wav — Johnnydhol. https://freesound.org/people/Johnnydhol/sounds/170316/ · CC BY 3.0 https://creativecommons.org/licenses/by/3.0/. Edited excerpt from 0.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/sarangi_02.mp3',
        durationSec: 5.9,
        sourceTitle: 'SARANGI 1.wav',
        sourceUrl: 'https://freesound.org/people/Johnnydhol/sounds/170316/',
        author: 'Johnnydhol',
        licence: 'CC BY 3.0',
        attribution:
          'SARANGI 1.wav — Johnnydhol. https://freesound.org/people/Johnnydhol/sounds/170316/ · CC BY 3.0 https://creativecommons.org/licenses/by/3.0/. Edited excerpt from 5.90 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/sarangi_03.mp3',
        durationSec: 6.1,
        sourceTitle: 'SARANGI 1.wav',
        sourceUrl: 'https://freesound.org/people/Johnnydhol/sounds/170316/',
        author: 'Johnnydhol',
        licence: 'CC BY 3.0',
        attribution:
          'SARANGI 1.wav — Johnnydhol. https://freesound.org/people/Johnnydhol/sounds/170316/ · CC BY 3.0 https://creativecommons.org/licenses/by/3.0/. Edited excerpt from 11.80 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:tanpura',
    category: 'world',
    key: 'tanpura',
    name: 'Tanpura',
    family: 'Hindustani',
    clips: [
      {
        url: '/audio/world/tanpura_01.mp3',
        durationSec: 7.0,
        sourceTitle: 'Acoustic Tanpura 12',
        sourceUrl: 'https://freesound.org/people/sankalp/sounds/155274/',
        author: 'sankalp',
        licence: 'CC BY 4.0',
        attribution:
          'Acoustic Tanpura 12 — sankalp. https://freesound.org/people/sankalp/sounds/155274/ · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Edited excerpt from 4.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/tanpura_02.mp3',
        durationSec: 7.0,
        sourceTitle: 'Acoustic Tanpura 12',
        sourceUrl: 'https://freesound.org/people/sankalp/sounds/155274/',
        author: 'sankalp',
        licence: 'CC BY 4.0',
        attribution:
          'Acoustic Tanpura 12 — sankalp. https://freesound.org/people/sankalp/sounds/155274/ · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Edited excerpt from 26.00 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/tanpura_03.mp3',
        durationSec: 5.75,
        sourceTitle: 'tanpura2.wav',
        sourceUrl: 'https://freesound.org/people/marvman/sounds/35476/',
        author: 'marvman',
        licence: 'CC0 1.0',
        attribution:
          'tanpura2.wav — marvman. https://freesound.org/people/marvman/sounds/35476/ · CC0 1.0 https://creativecommons.org/publicdomain/zero/1.0/. Edited excerpt from 0.00 s. Fades and loudness normalisation applied.',
      },
    ],
  },
  {
    id: 'instr:world:nay',
    category: 'world',
    key: 'nay',
    name: 'Nay',
    family: 'Arab takht',
    clips: [
      {
        url: '/audio/world/nay_01.mp3',
        durationSec: 7.9,
        sourceTitle: 'ney.wav',
        sourceUrl: 'https://freesound.org/people/xserra/sounds/115398/',
        author: 'xserra',
        licence: 'CC BY 4.0',
        attribution:
          'ney.wav — xserra. https://freesound.org/people/xserra/sounds/115398/ · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Edited excerpt from 0.10 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/nay_02.mp3',
        durationSec: 5.16,
        sourceTitle: 'ney.wav',
        sourceUrl: 'https://freesound.org/people/xserra/sounds/115398/',
        author: 'xserra',
        licence: 'CC BY 4.0',
        attribution:
          'ney.wav — xserra. https://freesound.org/people/xserra/sounds/115398/ · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Edited excerpt from 8.94 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/nay_03.mp3',
        durationSec: 5.1,
        sourceTitle: 'ney.wav',
        sourceUrl: 'https://freesound.org/people/xserra/sounds/115398/',
        author: 'xserra',
        licence: 'CC BY 4.0',
        attribution:
          'ney.wav — xserra. https://freesound.org/people/xserra/sounds/115398/ · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Edited excerpt from 14.32 s. Fades and loudness normalisation applied.',
      },
      {
        url: '/audio/world/nay_04.mp3',
        durationSec: 6.1,
        sourceTitle: 'ney.wav',
        sourceUrl: 'https://freesound.org/people/xserra/sounds/115398/',
        author: 'xserra',
        licence: 'CC BY 4.0',
        attribution:
          'ney.wav — xserra. https://freesound.org/people/xserra/sounds/115398/ · CC BY 4.0 https://creativecommons.org/licenses/by/4.0/. Edited excerpt from 19.51 s. Fades and loudness normalisation applied.',
      },
    ],
  },
];

export function instrumentsForCategory(category: InstrumentCategory): readonly InstrumentEntry[] {
  return INSTRUMENT_ENTRIES.filter((entry) => entry.category === category);
}
