/**
 * Assign the theme-aware palette to courses in the order given, oldest first, so adding a
 * course never recolours another. The first six are distinct; only later courses cycle. The
 * accent is left out, since it marks finished work. Stored legacy/import colours remain
 * untouched because they do not guarantee contrast in both themes.
 */
export function courseColours(courseIds: readonly string[]): Map<string, string> {
  return new Map(
    [...new Set(courseIds)].map((id, rank) => [id, `hsl(var(--series-${(rank % 6) + 1}))`]),
  );
}
