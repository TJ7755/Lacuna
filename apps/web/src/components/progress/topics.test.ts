import { describe, expect, it } from 'vitest';
import type { Concept } from '@lacuna/core/questions/types';
import { makeCard, makeCourse } from '../../course/path.testFixtures';
import type { ConceptPracticeItem } from '../../questions/conceptPractice';
import { paperSpecification } from '../../specifications/paperFixture.testFixtures';
import { hasTopics, partsOf, progressTopics } from './topics';

const point = (id: string, parentId: string | null, title = id) => ({
  id,
  ref: id,
  title,
  parentId,
  kind: 'content' as const,
});
const spec = {
  ...paperSpecification,
  points: [
    point('biology', null, 'Biology'),
    point('cells', 'biology', 'Cells'),
    point('membranes', 'cells', 'Membranes'),
    point('nuclei', 'cells', 'Nuclei'),
    point('ecology', 'biology', 'Ecology'),
    point('unused', 'biology', 'Not taught here'),
  ],
};
const concept = (id: string, ...points: string[]) =>
  ({ id, specificationPointIds: points.map((name) => `${spec.id}:${name}`) }) as Concept;
const source = (concepts: Concept[]) => ({
  course: makeCourse({
    id: 'c',
    specificationData: spec,
    specificationRef: { specificationId: spec.id },
  }),
  lessons: [],
  cards: ['membrane', 'nucleus', 'food-web'].map((id) =>
    makeCard({ id, deckId: 'c', courseId: 'c', conceptId: `about-${id}` }),
  ),
  assessments: [],
  links: [],
  concepts,
});
const taught = source([
  concept('about-membrane', 'membranes'),
  concept('about-nucleus', 'nuclei', 'membranes'),
  concept('about-food-web', 'ecology'),
]);

describe('progressTopics', () => {
  it('opens at the first level with a choice and leaves out what the course does not teach', () => {
    const topics = progressTopics(taught);
    expect(topics.map((topic) => topic.name)).toEqual(['Cells', 'Ecology']);
    expect([...topics[0].cards].sort()).toEqual(['membrane', 'nucleus']);
    expect(partsOf(topics[0]).map((part) => [part.name, part.cards.size])).toEqual([
      ['Membranes', 2],
      ['Nuclei', 1],
    ]);
  });

  it('marks a topic, and those above it, whose latest questions lost marks', () => {
    const [cells, ecology] = progressTopics(taught, [
      { conceptId: 'about-nucleus', diagnosticEvidence: [{ latestOutcome: 'gap' }] },
      { conceptId: 'about-food-web', diagnosticEvidence: [{ latestOutcome: 'demonstrated' }] },
    ] as unknown as ConceptPracticeItem[]);
    expect([cells.dropped, ecology.dropped]).toEqual([true, false]);
  });

  it('has none until a course is matched to its specification', () => {
    expect(hasTopics(taught)).toBe(true);
    expect(hasTopics(source([]))).toBe(false);
    expect(progressTopics(source([]))).toEqual([]);
  });
});
