import { IGCSE_TERMS, IGCSE_TOPICS } from '../curriculum/igcseTerms';
import { INSTRUMENT_ENTRIES } from '../curriculum/instruments';
import { CADENCE_SPECS } from '../theory/cadences';
import { CHORD_QUALITIES } from '../theory/chords';
import { INTERVAL_SPECS } from '../theory/intervals';
import { ALL_KEYS } from '../theory/keys';
import { CLEF_IDS, CLEFS } from '../theory/pitch';
import { TRANSPOSING_INSTRUMENTS } from '../theory/transposition';

export type MusicModuleId =
  | 'note-reading'
  | 'key-signatures'
  | 'cadences'
  | 'intervals'
  | 'chords'
  | 'transposition'
  | 'dictation'
  | 'terms'
  | 'orchestral'
  | 'world';

export interface MusicModuleMeta {
  readonly id: MusicModuleId;
  readonly title: string;
  readonly shortTitle: string;
  readonly group: 'theory' | 'aural' | 'igcse';
  readonly description: string;
  readonly available: boolean;
  readonly shortcut: string;
}

export const MUSIC_MODULES: readonly MusicModuleMeta[] = [
  {
    id: 'note-reading',
    title: 'Note Reading',
    shortTitle: 'Notes',
    group: 'theory',
    description: 'Read notes in four clefs',
    available: true,
    shortcut: '1',
  },
  {
    id: 'key-signatures',
    title: 'Key Signatures',
    shortTitle: 'Keys',
    group: 'theory',
    description: 'Name and write major and minor keys',
    available: true,
    shortcut: '2',
  },
  {
    id: 'intervals',
    title: 'Intervals',
    shortTitle: 'Intervals',
    group: 'theory',
    description: 'Name, write or hear intervals',
    available: true,
    shortcut: '3',
  },
  {
    id: 'chords',
    title: 'Chords',
    shortTitle: 'Chords',
    group: 'theory',
    description: 'Identify triads and sevenths',
    available: true,
    shortcut: '4',
  },
  {
    id: 'transposition',
    title: 'Transposition',
    shortTitle: 'Transpose',
    group: 'theory',
    description: 'Switch between concert and written pitch',
    available: true,
    shortcut: '5',
  },
  {
    id: 'cadences',
    title: 'Cadences',
    shortTitle: 'Cadences',
    group: 'aural',
    description: 'Recognise four harmonic endings',
    available: true,
    shortcut: '6',
  },
  {
    id: 'dictation',
    title: 'Dictation',
    shortTitle: 'Dictation',
    group: 'aural',
    description: 'Complete a four-bar melody',
    available: true,
    shortcut: '7',
  },
  {
    id: 'terms',
    title: 'IGCSE Terminology',
    shortTitle: 'Terms',
    group: 'igcse',
    description: `Recall terms across ${IGCSE_TOPICS.length} topics`,
    available: true,
    shortcut: '8',
  },
  {
    id: 'orchestral',
    title: 'Orchestral Instruments',
    shortTitle: 'Orchestral',
    group: 'igcse',
    description: 'Identify orchestral sounds by ear',
    available: true,
    shortcut: '9',
  },
  {
    id: 'world',
    title: 'World Music Instruments',
    shortTitle: 'World Music',
    group: 'igcse',
    description: 'Recognise instruments across traditions',
    available: true,
    shortcut: '0',
  },
];

export interface MusicSkillSpec {
  readonly id: string;
  readonly moduleId: MusicModuleId;
  readonly label: string;
  readonly topic: string;
}

function buildCatalogue(): readonly MusicSkillSpec[] {
  const skills: MusicSkillSpec[] = [];

  for (const clef of CLEF_IDS) {
    for (const [band, label] of [
      ['staff', 'Stave lines & spaces'],
      ['low', 'Lower ledger lines'],
      ['high', 'Upper ledger lines'],
    ] as const) {
      skills.push({
        id: `note:${clef}:${band}`,
        moduleId: 'note-reading',
        label: `${CLEFS[clef].label} clef – ${label}`,
        topic: CLEFS[clef].label,
      });
    }
  }

  for (const key of ALL_KEYS) {
    skills.push({
      id: key.id,
      moduleId: 'key-signatures',
      label: key.name,
      topic: key.mode === 'major' ? 'Major keys' : 'Minor keys',
    });
  }

  for (const cad of CADENCE_SPECS) {
    for (const mode of ['major', 'minor'] as const) {
      skills.push({
        id: `cad:${cad.id}:${mode}`,
        moduleId: 'cadences',
        label: `${cad.label} cadence (${mode})`,
        topic: mode === 'major' ? 'Major' : 'Minor',
      });
    }
  }

  for (const interval of INTERVAL_SPECS) {
    skills.push({
      id: interval.id,
      moduleId: 'intervals',
      label: interval.name,
      topic: interval.harderOnly ? 'Extended' : 'Standard',
    });
  }

  for (const chord of CHORD_QUALITIES) {
    skills.push({
      id: chord.skillId,
      moduleId: 'chords',
      label: chord.label,
      topic: chord.isSeventh ? 'Seventh chords' : 'Triads',
    });
  }

  for (const instr of TRANSPOSING_INSTRUMENTS) {
    skills.push({
      id: `${instr.id}:concert-to-written`,
      moduleId: 'transposition',
      label: `${instr.name} (concert → written)`,
      topic: instr.name,
    });
    skills.push({
      id: `${instr.id}:written-to-concert`,
      moduleId: 'transposition',
      label: `${instr.name} (written → concert)`,
      topic: instr.name,
    });
  }

  for (const focus of ['notes', 'rhythm', 'both'] as const) {
    for (const mode of ['major', 'minor'] as const) {
      skills.push({
        id: `dict:${focus}:${mode}`,
        moduleId: 'dictation',
        label: `${focus === 'both' ? 'Notes & rhythm' : focus === 'notes' ? 'Pitch' : 'Rhythm'} (${mode})`,
        topic: mode === 'major' ? 'Major' : 'Minor',
      });
    }
  }

  for (const term of IGCSE_TERMS) {
    skills.push({
      id: term.id,
      moduleId: 'terms',
      label: term.term,
      topic: term.topic,
    });
  }

  for (const instr of INSTRUMENT_ENTRIES) {
    skills.push({
      id: instr.id,
      moduleId: instr.category,
      label: instr.name,
      topic: instr.family,
    });
  }

  return skills;
}

export const MUSIC_SKILLS: readonly MusicSkillSpec[] = buildCatalogue();

export const MUSIC_SKILLS_BY_ID: ReadonlyMap<string, MusicSkillSpec> = new Map(
  MUSIC_SKILLS.map((s) => [s.id, s]),
);

export function skillsForModule(moduleId: MusicModuleId): readonly MusicSkillSpec[] {
  return MUSIC_SKILLS.filter((s) => s.moduleId === moduleId);
}
