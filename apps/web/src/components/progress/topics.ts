// A course's specification as groups of its cards, so Progress can arrange its bars by topic.
import type { Concept } from '@lacuna/core/questions/types';
import { pointsForSelection } from '@lacuna/core/specifications/selection';
import type { ProgressSource } from '../../course/progressCards';
import type { ConceptPracticeItem } from '../../questions/conceptPractice';
import type { ProgressTopic } from './chart';

const linked = (concept: Concept) => !!concept.specificationPointIds?.length;

/** Whether any of the course has been matched to its specification. */
export const hasTopics = ({ course, concepts }: ProgressSource) =>
  !!course.specificationData && concepts.some(linked);

/** A topic on its own is no choice, so its parts stand in its place. */
const unfold = (topics: ProgressTopic[]): ProgressTopic[] =>
  topics.length === 1 && topics[0].children.length ? unfold(topics[0].children) : topics;

/** The parts of a topic to show side by side. */
export const partsOf = (topic: ProgressTopic) => unfold(topic.children);

/** The specification as a tree of the topics this course teaches, each with every card beneath it. */
export function progressTopics(
  { course, cards, concepts }: ProgressSource,
  practice: readonly ConceptPracticeItem[] = [],
): ProgressTopic[] {
  const spec = course.specificationData;
  if (!spec || course.specificationRef?.specificationId !== spec.id) return [];
  const points = pointsForSelection(spec, course.specificationRef);
  const parentOf = new Map(points.map((point) => [point.id, point.parentId]));
  const conceptsAt = new Map(points.map((point) => [point.id, new Set<string>()]));
  for (const concept of concepts)
    for (const link of concept.specificationPointIds ?? []) {
      if (!link.startsWith(`${spec.id}:`)) continue;
      let at: string | null | undefined = link.slice(spec.id.length + 1);
      while (at) {
        const here = conceptsAt.get(at);
        if (!here || here.has(concept.id)) break;
        here.add(concept.id);
        at = parentOf.get(at);
      }
    }
  const cardsOf = new Map<string, string[]>();
  for (const card of cards) {
    const list = cardsOf.get(card.conceptId);
    if (list) list.push(card.id);
    else cardsOf.set(card.conceptId, [card.id]);
  }
  const gaps = new Set(
    practice
      .filter((item) => item.diagnosticEvidence?.some((row) => row.latestOutcome === 'gap'))
      .map((item) => item.conceptId),
  );
  const topics = new Map<string, ProgressTopic>();
  for (const point of points) {
    const ids = [...conceptsAt.get(point.id)!];
    if (!ids.length) continue;
    topics.set(point.id, {
      id: `${spec.id}:${point.id}`,
      name: point.title,
      cards: new Set(ids.flatMap((id) => cardsOf.get(id) ?? [])),
      dropped: ids.some((id) => gaps.has(id)),
      children: [],
    });
  }
  const roots: ProgressTopic[] = [];
  for (const point of points) {
    const topic = topics.get(point.id);
    if (!topic) continue;
    const parent = point.parentId ? topics.get(point.parentId) : undefined;
    (parent ? parent.children : roots).push(topic);
  }
  return unfold(roots);
}
