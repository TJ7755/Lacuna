import type { Course } from '@lacuna/core/db/types';
import type { QuestionSetRecord } from '@lacuna/core/questions/questionSetCodec';
import type { HelpTopic } from '../../pages/help/helpTopics';
import { isAudioCardFront } from '../../media/audio';
import {
  plainPreview,
  cardEditPath,
  questionEditPath,
  type CourseContentHit,
  type ScopedSearchResult,
} from '@lacuna/core/db/search';

export interface QuestionSetHit {
  kind: 'question-set';
  questionSet: QuestionSetRecord;
  course: Course;
  excerpt: string;
}

/** A destination or action of the app itself, as quick search lists it. */
export interface PalettePage {
  name: string;
  /** Other words that find it. */
  also: string;
  key?: string;
  to?: string;
  run?: () => void;
}

export type SearchHit =
  | CourseContentHit
  | ScopedSearchResult
  | QuestionSetHit
  | { kind: 'help'; topic: HelpTopic }
  | { kind: 'page'; page: PalettePage };

/** Keep media-only primary labels identical in rendering and relevance scoring. */
export function cardMedia(front: string): { kind: 'audio' | 'image'; label: string } | null {
  if (isAudioCardFront(front)) return { kind: 'audio', label: 'Audio clip' };
  const image = /!\[([^\]]*)\]\([^)]+\)/.exec(front);
  return image ? { kind: 'image', label: image[1].trim() || 'Image' } : null;
}

export function hitPath(hit: SearchHit): string {
  switch (hit.kind) {
    case 'page':
      return hit.page.to ?? '';
    case 'help':
      return `/help#${hit.topic.id}`;
    case 'card':
      return cardEditPath(hit.card);
    case 'question':
      return questionEditPath(hit.question);
    case 'question-set':
      return `/course/${hit.course.id}/question-sets/${hit.questionSet.id}`;
    case 'course':
      return `/course/${hit.course.id}`;
    case 'lesson':
    case 'note':
      return `/course/${hit.course.id}/lesson/${hit.lesson.id}`;
  }
}

export function hitKey(hit: SearchHit): string {
  if (hit.kind === 'page') return `page-${hit.page.name}`;
  if (hit.kind === 'help') return `help-${hit.topic.id}`;
  if (hit.kind === 'question-set') return `question-set-${hit.questionSet.id}`;
  const id =
    hit.kind === 'card'
      ? hit.card.id
      : hit.kind === 'question'
        ? hit.question.id
        : hit.kind === 'course'
          ? hit.course.id
          : hit.kind === 'lesson'
            ? hit.lesson.id
            : hit.note.id;
  return `${hit.kind}-${id}`;
}

/** Keep highlight matching aligned with the offline search's accent folding. */
function folded(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function matchRanges(text: string, query: string): [number, number][] {
  const needle = folded(query.trim());
  if (!needle) return [];
  let haystack = '';
  const offsets: number[] = [];
  let offset = 0;
  for (const character of text) {
    const value = folded(character);
    for (let i = 0; i < value.length; i++) offsets.push(offset);
    haystack += value;
    offset += character.length;
  }
  offsets.push(text.length);
  const ranges: [number, number][] = [];
  let index = haystack.indexOf(needle);
  while (index !== -1) {
    ranges.push([offsets[index]!, offsets[index + needle.length]!]);
    index = haystack.indexOf(needle, index + needle.length);
  }
  return ranges;
}

export function hasTextMatch(text: string, query: string): boolean {
  return query.trim() !== '' && folded(text).includes(folded(query.trim()));
}

/** Centre a bounded plain-text excerpt on its first match, including long answers. */
export function matchPreview(text: string, query: string, max = 140): string {
  const plain = plainPreview(text, Infinity);
  if (plain.length <= max) return plain;
  const match = matchRanges(plain, query)[0];
  const start = match ? Math.max(0, match[0] - Math.floor(max / 3)) : 0;
  const end = Math.min(plain.length, Math.max(start + max, match?.[1] ?? 0));
  return `${start > 0 ? '…' : ''}${plain.slice(start, end)}${end < plain.length ? '…' : ''}`;
}

export function HighlightedText({ text, query }: { text: string; query: string }) {
  const ranges = matchRanges(text, query);
  if (!ranges.length) return <>{text}</>;
  const parts = [];
  let end = 0;
  for (const [start, next] of ranges) {
    parts.push(<span key={`text-${start}`}>{text.slice(end, start)}</span>);
    // No padding: a partly matched word must remain joined up.
    parts.push(
      <mark key={`match-${start}`} className="rounded-sm bg-accent/15 text-accent-ink">
        {text.slice(start, next)}
      </mark>,
    );
    end = next;
  }
  parts.push(<span key="tail">{text.slice(end)}</span>);
  return <>{parts}</>;
}
