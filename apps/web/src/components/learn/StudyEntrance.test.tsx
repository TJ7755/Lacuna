import { useState } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { StudyEntrance } from './StudyEntrance';

const preference = vi.hoisted(() => ({ multiplier: 1 }));
vi.mock('../../state/motionSpeed', () => ({
  useMotionSpeed: () => ['normal'],
  speedMultiplier: () => preference.multiplier,
}));

beforeEach(() => {
  vi.restoreAllMocks();
  preference.multiplier = 1;
});

it('reveals immediately with no animations under reduced motion', () => {
  preference.multiplier = 0;
  const animate = vi.spyOn(Element.prototype, 'animate');
  render(
    <StudyEntrance>
      <header>Session</header>
      <main>
        <button>Continue</button>
      </main>
    </StudyEntrance>,
  );
  expect(animate).not.toHaveBeenCalled();
});

// Setup resolves inside the entrance boundary, without rerendering that boundary.
function LoadingStudy() {
  const [ready, setReady] = useState(false);
  return ready ? (
    <main>
      <h1>Revision plan</h1>
      <button>Start revision</button>
    </main>
  ) : (
    <button onClick={() => setReady(true)}>Resolve local plan</button>
  );
}

it.each([0, 1])(
  'brings the parts in only once internally loaded content is ready at motion %s',
  async (multiplier) => {
    preference.multiplier = multiplier;
    const animate = vi.spyOn(Element.prototype, 'animate');
    render(
      <StudyEntrance>
        <LoadingStudy />
      </StudyEntrance>,
    );
    expect(animate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Resolve local plan' }));
    expect(await screen.findByRole('button', { name: 'Start revision' })).toBeEnabled();
    if (!multiplier) expect(animate).not.toHaveBeenCalled();
  },
);
