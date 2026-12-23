import type { LibraryCourse } from './catalogue';

/** A GitHub report that names the course, with a line for the card, note or question. */
export function reportUrl({ id, revision }: LibraryCourse) {
  const query = new URLSearchParams({
    title: `Course mistake: ${id}`,
    body: [
      `Course: ${id}`,
      ...(revision === undefined ? [] : [`Revision: ${revision}`]),
      'Card, note or question: ',
    ].join('\n'),
  });
  return `https://github.com/TJ7755/Lacuna/issues/new?${query}`;
}
