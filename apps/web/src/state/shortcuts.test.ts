import { describe, expect, it } from 'vitest';
import { SHORTCUT_GROUPS } from './shortcuts';

describe('SHORTCUT_GROUPS', () => {
  it('lists both ways to open quick search', () => {
    const anywhere = SHORTCUT_GROUPS.find((group) => group.title === 'Anywhere');
    expect(anywhere?.shortcuts).toEqual(
      expect.arrayContaining([
        { keys: ['Ctrl/Cmd', 'K'], description: 'Open quick search, even while typing' },
        { keys: ['/'], description: 'Open quick search' },
      ]),
    );
  });
});
