const NUMBER_FORMAT = new Intl.NumberFormat('en-GB');

/** "1 card", "2 cards", "5,002 cards": a count with its regular English plural. */
export function countOf(count: number, noun: string): string {
  return `${NUMBER_FORMAT.format(count)} ${noun}${count === 1 ? '' : 's'}`;
}
