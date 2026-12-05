import { expect } from 'vitest';

/** Check the destination of an app navigation control. */
export function expectAppDestination(link: HTMLElement, destination: string) {
  expect(link).toHaveAttribute('data-href', destination);
}
