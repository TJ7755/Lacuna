import type { Card, ItemPayload, Lesson, Note, PendingMergeReview } from '@lacuna/core/db/types';
import type {
  CardUpdate,
  LessonUpdate,
  NoteUpdate,
  ShareCardInput,
  ShareLessonInput,
  ShareNoteInput,
} from '@lacuna/core/db/lineageDiff';
import type { MergeReviewItemKind } from '../../db/mergeImport';
import { jsonValuesEqual } from '@lacuna/core/db/lineageDiff';
import { renderLineAsEnglish } from '../../items/markSchemeCompiler';
import { formatDate } from '../../utils/datetime';

export interface ReviewField {
  label: string;
  before: string;
  after: string;
  markdown?: boolean;
  state: 'Added' | 'Removed' | 'Changed' | 'Unchanged';
}

export interface ReviewRowModel {
  key: string;
  kind: MergeReviewItemKind;
  entityId: string;
  title: string;
  status: 'Update' | 'Removal' | 'Conflict';
  fields: ReviewField[];
  conflictRemoval?: boolean;
}

/** Text label for the change list. The comparison renders the original Markdown. */
export function toPlainLine(md: string): string {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`{1,3}([^`]*)`{1,3}/g, '$1')
    .replace(/\$\$?([^$]*)\$\$?/g, '$1')
    .replace(/[*_~#>]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function field(label: string, before = '', after = '', markdown = false): ReviewField {
  return {
    label,
    before,
    after,
    markdown,
    state: before === after ? 'Unchanged' : !before ? 'Added' : !after ? 'Removed' : 'Changed',
  };
}

function answerMode(value: 'reveal' | 'type' | undefined) {
  return value === 'type' ? 'Type answer' : value === 'reveal' ? 'Reveal answer' : '';
}

function spelling(value: boolean | null | undefined, inherited: string) {
  if (value === null || value === undefined) return inherited;
  return value ? 'Require correct spelling' : 'Allow spelling mistakes';
}

function payloadText(payload: ItemPayload | undefined): string {
  if (!payload) return '';
  if (payload.kind === 'scaffold') return 'Scaffold';
  const fixtures =
    payload.fixtures
      ?.map(
        (fixture) =>
          `${Array.isArray(fixture.studentAnswer) ? fixture.studentAnswer.join('; ') : fixture.studentAnswer}: ${fixture.expectedMarks} marks${fixture.note ? ` — ${fixture.note}` : ''}`,
      )
      .join('\n') ?? '';
  const answer =
    payload.kind === 'working'
      ? payload.scheme.map(renderLineAsEnglish).join('\n')
      : payload.answer.kind === 'matches-one-of'
        ? `One of: ${payload.answer.values.join(', ')}`
        : payload.answer.kind === 'within'
          ? `${payload.answer.value} ± ${payload.answer.tolerance}`
          : payload.answer.value;
  return [answer, fixtures].filter(Boolean).join('\n\n');
}

function lessonFields(
  existing: Lesson | undefined,
  next: LessonUpdate,
  lessonName: LessonName,
): ReviewField[] {
  const incoming = { ...existing, ...next };
  const beforePrerequisites = [...(existing?.prerequisiteLessonIds ?? [])].sort();
  const afterPrerequisites = [...(incoming.prerequisiteLessonIds ?? [])].sort();
  const prerequisites = field(
    'Advisory prerequisites',
    beforePrerequisites.map(lessonName).join('\n'),
    afterPrerequisites.map(lessonName).join('\n'),
  );
  if (
    prerequisites.state === 'Unchanged' &&
    !jsonValuesEqual(beforePrerequisites, afterPrerequisites)
  )
    prerequisites.state = 'Changed';
  const date = (value?: number, zone?: string) =>
    value === undefined ? '' : formatDate(value, zone);
  return [
    field('Name', existing?.name, incoming.name),
    field('Description', existing?.description, incoming.description, true),
    prerequisites,
    field(
      'Lesson',
      existing?.isExtension ? 'Extension' : 'Core',
      incoming.isExtension ? 'Extension' : 'Core',
    ),
    field(
      'Release date',
      date(existing?.releaseDate, existing?.timeZone),
      date(incoming.releaseDate, incoming.timeZone),
    ),
    field(
      'Exam date',
      date(existing?.examDate, existing?.timeZone),
      date(incoming.examDate, incoming.timeZone),
    ),
    field('Time zone', existing?.timeZone, incoming.timeZone),
    field(
      'Study filter',
      existing?.sessionFilter === 'new' ? undefined : existing?.sessionFilter,
      incoming.sessionFilter === 'new' ? undefined : incoming.sessionFilter,
    ),
    field('Answer mode', answerMode(existing?.answerMode), answerMode(incoming.answerMode)),
    ...(Boolean(existing?.requireCorrectSpelling) !== Boolean(incoming.requireCorrectSpelling)
      ? [
          field(
            'Spelling',
            spelling(existing?.requireCorrectSpelling, 'Allow spelling mistakes'),
            spelling(incoming.requireCorrectSpelling, 'Allow spelling mistakes'),
          ),
        ]
      : []),
    field(
      'Position',
      existing ? String(existing.orderIndex + 1) : '',
      incoming.orderIndex === undefined ? '' : String(incoming.orderIndex + 1),
    ),
  ];
}

function noteFields(
  existing: Note | undefined,
  next: NoteUpdate,
  placement: LessonPlacement,
): ReviewField[] {
  const incoming = { ...existing, ...next };
  return [
    field('Name', existing?.name, incoming.name),
    field('Content', existing?.content, incoming.content, true),
    placement(existing?.lessonId, incoming.lessonId),
    field(
      'Position',
      existing ? String(existing.orderIndex + 1) : '',
      incoming.orderIndex === undefined ? '' : String(incoming.orderIndex + 1),
    ),
  ];
}

type LessonId = string | null | undefined;
type LessonName = (id: LessonId) => string;
type LessonPlacement = (before: LessonId, after: LessonId) => ReviewField;

function cardFields(
  existing: Card | undefined,
  next: CardUpdate,
  placement: LessonPlacement,
): ReviewField[] {
  const incoming = { ...existing, ...next };
  const beforeAnswer = payloadText(existing?.payload);
  const afterAnswer = payloadText(incoming.payload);
  const showAnswerDetails =
    beforeAnswer === afterAnswer && !jsonValuesEqual(existing?.payload, incoming.payload);
  const type = (value?: string) =>
    value === 'front_back'
      ? 'Front and back'
      : value === 'basic_reversed'
        ? 'Reversed'
        : value === 'cloze'
          ? 'Cloze'
          : (value ?? '');
  return [
    field('Front', existing?.front, incoming.front, true),
    field('Back', existing?.back, incoming.back, true),
    field('Card type', type(existing?.type), type(incoming.type)),
    field(
      'Tags',
      [...(existing?.tags ?? [])].sort().join(', '),
      [...(incoming.tags ?? [])].sort().join(', '),
    ),
    placement(
      existing ? (existing.primaryLessonId ?? null) : undefined,
      incoming.primaryLessonId ?? (existing ? null : undefined),
    ),
    field('Answer mode', answerMode(existing?.answerMode), answerMode(incoming.answerMode)),
    ...((existing?.requireCorrectSpelling ?? null) !== (incoming.requireCorrectSpelling ?? null)
      ? [
          field(
            'Spelling',
            spelling(existing?.requireCorrectSpelling, 'Lesson default'),
            spelling(incoming.requireCorrectSpelling, 'Lesson default'),
          ),
        ]
      : []),
    field(
      'Answer specification',
      showAnswerDetails ? JSON.stringify(existing?.payload, null, 2) : beforeAnswer,
      showAnswerDetails ? JSON.stringify(incoming.payload, null, 2) : afterAnswer,
    ),
  ];
}

/** Presentation only: partial updates retain omitted fields; conflicts show the full incoming version. */
export function buildMergeReviewRows(
  review: PendingMergeReview | null | undefined,
  lessons: Lesson[] = [],
  notes: Note[] = [],
  cards: Card[] = [],
) {
  const updates: ReviewRowModel[] = [];
  const removals: ReviewRowModel[] = [];
  const conflicts: ReviewRowModel[] = [];
  if (!review) return { updates, removals, conflicts };
  const lessonMap = new Map(lessons.map((item) => [item.id, item]));
  const noteMap = new Map(notes.map((item) => [item.id, item]));
  const cardMap = new Map(cards.map((item) => [item.id, item]));
  const lessonPositions = new Map(lessons.map((lesson, index) => [lesson.id, index + 1]));
  const lessonName: LessonName = (id) => {
    if (id === undefined) return '';
    if (id === null) return 'Card bank';
    const lesson = lessonMap.get(id);
    if (!lesson) return 'Unavailable lesson';
    // Put the position before the editable name so a name cannot imitate
    // another lesson's label.
    return `Lesson ${lessonPositions.get(id)} · ${lesson.name}`;
  };
  const placement: LessonPlacement = (before, after) => {
    const comparison = field('Lesson', lessonName(before), lessonName(after));
    if (comparison.state === 'Unchanged' && before !== after) comparison.state = 'Changed';
    return comparison;
  };
  const model = (
    prefix: 'u' | 'r' | 'c',
    kind: MergeReviewItemKind,
    entityId: string,
    fields: ReviewField[],
  ): ReviewRowModel => ({
    key: `${prefix}-${kind}-${entityId}`,
    kind,
    status: prefix === 'u' ? 'Update' : prefix === 'r' ? 'Removal' : 'Conflict',
    entityId,
    fields: fields.filter((item) => item.before || item.after),
    title:
      kind === 'lesson'
        ? (lessonMap.get(entityId)?.name ?? 'Untitled lesson')
        : kind === 'note'
          ? (noteMap.get(entityId)?.name ?? 'Untitled note')
          : toPlainLine(cardMap.get(entityId)?.front ?? '') || 'Untitled card',
  });
  const fieldsFor = (kind: MergeReviewItemKind, id: string) =>
    kind === 'lesson'
      ? lessonFields(lessonMap.get(id), { id }, lessonName)
      : kind === 'note'
        ? noteFields(noteMap.get(id), { id }, placement)
        : cardFields(cardMap.get(id), { id }, placement);
  for (const next of review.diff.updates.lessons)
    updates.push(
      model('u', 'lesson', next.id, lessonFields(lessonMap.get(next.id), next, lessonName)),
    );
  for (const next of review.diff.updates.notes)
    updates.push(model('u', 'note', next.id, noteFields(noteMap.get(next.id), next, placement)));
  for (const next of review.diff.updates.cards)
    updates.push(model('u', 'card', next.id, cardFields(cardMap.get(next.id), next, placement)));
  for (const [kind, ids] of [
    ['lesson', review.diff.removals.lessonIds],
    ['note', review.diff.removals.noteIds],
    ['card', review.diff.removals.cardIds],
  ] as const) {
    for (const id of ids)
      removals.push(
        model(
          'r',
          kind,
          id,
          fieldsFor(kind, id).map((item) => field(item.label, item.before, '', item.markdown)),
        ),
      );
  }
  for (const conflict of review.diff.conflicts) {
    const { kind, entityId, incoming } = conflict;
    if (incoming === null) {
      conflicts.push({
        ...model(
          'c',
          kind,
          entityId,
          fieldsFor(kind, entityId).map((item) =>
            field(item.label, item.before, '', item.markdown),
          ),
        ),
        conflictRemoval: true,
      });
    } else if (kind === 'lesson') {
      const next = incoming as ShareLessonInput;
      conflicts.push(
        model(
          'c',
          kind,
          entityId,
          lessonFields(
            lessonMap.get(entityId),
            {
              id: entityId,
              prerequisiteLessonIds: next.pr ?? [],
              name: next.n.trim() || 'Untitled lesson',
              description: next.d,
              isExtension: next.x === 1,
              releaseDate: next.rd,
              examDate: next.ed,
              timeZone: next.tz,
              sessionFilter: next.sf,
              answerMode: next.am,
              requireCorrectSpelling: next.rs ?? null,
            },
            lessonName,
          ),
        ),
      );
    } else if (kind === 'note') {
      const next = incoming as ShareNoteInput;
      conflicts.push(
        model(
          'c',
          kind,
          entityId,
          noteFields(
            noteMap.get(entityId),
            {
              id: entityId,
              name: next.n.trim() || 'Untitled note',
              content: next.c,
              ...('lessonId' in conflict && conflict.lessonId
                ? { lessonId: conflict.lessonId }
                : {}),
            },
            placement,
          ),
        ),
      );
    } else {
      const next = incoming as ShareCardInput;
      conflicts.push(
        model(
          'c',
          kind,
          entityId,
          cardFields(
            cardMap.get(entityId),
            {
              id: entityId,
              front: next.f,
              back: next.k === 1 ? '' : (next.b ?? ''),
              type: next.k === 1 ? 'cloze' : 'front_back',
              tags: next.g ?? [],
              payload: next.p,
              answerMode: next.am,
              requireCorrectSpelling: next.rs ?? null,
              ...('lessonId' in conflict && conflict.lessonId !== undefined
                ? { primaryLessonId: conflict.lessonId }
                : {}),
            },
            placement,
          ),
        ),
      );
    }
  }
  return { updates, removals, conflicts };
}
