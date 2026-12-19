import { expect, it } from 'vitest';
import { instrumentsForCategory } from './instruments';

it.each([
  ['orchestral', 23, 200],
  ['world', 24, 120],
] as const)('provides a complete %s listening board', (category, count, total) => {
  const entries = instrumentsForCategory(category);
  expect(new Set(entries.map((entry) => entry.id)).size).toBe(count);
  const clips = entries.flatMap((entry) => entry.clips);
  expect(clips).toHaveLength(total);
  expect(new Set(clips.map((clip) => clip.url)).size).toBe(total);
  for (const entry of entries) {
    expect(entry.clips.length).toBeGreaterThan(0);
    for (const clip of entry.clips) {
      expect(clip.url).toMatch(new RegExp('^/audio/' + category + '/'));
      expect(clip.attribution).toContain(clip.sourceUrl);
    }
  }
});
