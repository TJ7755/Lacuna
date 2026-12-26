import type { Card } from '@lacuna/core/db/types';
import {
  plainPreview,
  searchCardsInScope,
  searchCourseContent,
  searchQuestionsInScope,
  type CardFilter,
} from '@lacuna/core/db/search';
import { searchHelp } from '../../pages/help/searchHelp';
import { flattenQuestionSet } from '../../questions/questionSetAuthoring';
import type { SearchData } from '../../state/useSearchData';
import { searchQuestionSetHits } from './searchQuestionSetHits';
import { cardMedia, type SearchHit } from './searchPresentation';

const NON_ASCII = /[^\x20-\x7e]/;
const cardNormalisedPrimary = new WeakMap<Card, { front: string; value: string }>();

function normalise(text: string): string {
  const preview = plainPreview(text, Infinity);
  if (!NON_ASCII.test(preview)) {
    return preview.toLowerCase().replace(/\s+/g, ' ').trim();
  }
  return preview
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function normalisedCardPrimary(card: Card): string {
  const cached = cardNormalisedPrimary.get(card);
  if (cached && cached.front === card.front) return cached.value;
  const raw = plainPreview(card.front, Infinity) || cardMedia(card.front)?.label || '';
  const value = !NON_ASCII.test(raw)
    ? raw.toLowerCase().replace(/\s+/g, ' ').trim()
    : raw
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/\s+/g, ' ')
        .trim();
  cardNormalisedPrimary.set(card, { front: card.front, value });
  return value;
}

function primaryText(hit: SearchHit): string[] {
  switch (hit.kind) {
    case 'page':
      return [hit.page.name];
    case 'help':
      return [hit.topic.question];
    case 'course':
      return [hit.course.name];
    case 'lesson':
      return [hit.lesson.name];
    case 'note':
      return [hit.note.name];
    case 'card':
      return [normalisedCardPrimary(hit.card)];
    case 'question':
      return hit.question.kind === 'fixed'
        ? [hit.question.name, hit.question.prompt]
        : [hit.question.name];
    case 'question-set':
      return [
        hit.questionSet.title,
        ...flattenQuestionSet(hit.questionSet).map(({ node }) => node.prompt),
      ];
  }
}

/** Share relevance across global surfaces; ties retain each searcher's existing order. */
export function globalSearch(
  query: string,
  data: SearchData | undefined,
  filters: CardFilter[] = [],
): SearchHit[] {
  const courses = data?.courses ?? [];
  const lessons = data?.lessons ?? [];
  const scope = { courses, lessons, cards: data?.cards ?? [] };
  // A Card filter scopes the whole result list to matching Cards.
  const results: SearchHit[] =
    filters.length > 0
      ? searchCardsInScope(query, scope, { filters })
      : [
          ...(query.trim()
            ? searchHelp(query)
                .slice(0, 3)
                .map((topic): SearchHit => ({ kind: 'help', topic }))
            : []),
          ...searchCourseContent(query, courses, lessons, data?.notes ?? []),
          ...searchQuestionSetHits(query, data),
          ...searchQuestionsInScope(query, { ...scope, questions: data?.questions ?? [] }),
          ...searchCardsInScope(query, scope, { filters }),
        ];
  const phrase = normalise(query);
  if (!phrase) return results;
  const scoreValue = (value: string) =>
    value === phrase ? 3 : value.startsWith(phrase) ? 2 : value.includes(phrase) ? 1 : 0;
  const relevance = (hit: SearchHit) => {
    if (hit.kind === 'card') return scoreValue(normalisedCardPrimary(hit.card));
    let best = 0;
    for (const text of primaryText(hit)) {
      const score = scoreValue(normalise(text));
      if (score > best) best = score;
    }
    return best;
  };
  return results
    .map((hit, index) => ({ hit, index, score: relevance(hit) }))
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(({ hit }) => hit);
}
