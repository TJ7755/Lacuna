import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { Landing } from '../../pages/Landing';
import { LIBRARY_ORIGIN } from '../../config/origins';

vi.mock('../welcome/useSmoothScroll', () => ({ useSmoothScroll: vi.fn() }));

it('exposes the course library from navigation without leaving the app window', () => {
  render(
    <MemoryRouter>
      <Landing />
    </MemoryRouter>,
  );
  const link = within(screen.getByRole('navigation', { name: 'Landing navigation' }))
    .getAllByRole('link')
    .find((anchor) => anchor.getAttribute('href') === LIBRARY_ORIGIN);
  expect(link).toBeDefined();
  expect(link).toHaveAccessibleName();
  expect(link).toHaveAttribute('target', '_blank');
  expect(link).toHaveAttribute('rel', 'noopener noreferrer');
});

it('points discovery and keyboard skip at the first section', () => {
  render(
    <MemoryRouter>
      <Landing />
    </MemoryRouter>,
  );
  const section = document.getElementById('how-it-works')!;
  expect(section).not.toBeNull();
  const scroll = vi.spyOn(section, 'scrollIntoView');
  const discover = screen.getByRole('link', { name: 'See how it works' });
  expect(discover).toHaveAttribute('href', '#how-it-works');
  fireEvent.click(discover);
  expect(section).toHaveFocus();
  expect(scroll).toHaveBeenCalled();
  const skip = screen.getByRole('link', { name: 'Skip to Lacuna' });
  expect(skip).toHaveAttribute('href', '#how-it-works');
  fireEvent.click(skip);
  expect(section).toHaveFocus();
});

it('keeps product visuals decorative and outside the tab order', () => {
  const { container } = render(
    <MemoryRouter>
      <Landing />
    </MemoryRouter>,
  );
  const visuals = container.querySelectorAll('.landing-feature-visual');
  expect(visuals.length).toBeGreaterThan(0);
  for (const visual of visuals) {
    expect(visual).toHaveAttribute('aria-hidden', 'true');
    expect(visual.querySelector('button, a, input, textarea, [tabindex]')).toBeNull();
  }
});

it('shows local product screenshots and links to Gaps', () => {
  render(
    <MemoryRouter>
      <Landing />
    </MemoryRouter>,
  );
  expect(screen.getByRole('img', { name: /Lacuna revision dashboard/ })).toHaveAttribute(
    'src',
    '/landing/films/student.webp',
  );
  expect(screen.getByRole('img', { name: /Gaps class report/ })).toHaveAttribute(
    'src',
    '/landing/films/gaps.webp',
  );
  expect(screen.getByRole('link', { name: 'Open Gaps' })).toHaveAttribute(
    'href',
    'https://gaps.getlacuna.app',
  );
});

it('lets visitors reveal the sample answer and compare it with a marked response', () => {
  render(
    <MemoryRouter>
      <Landing />
    </MemoryRouter>,
  );
  const reveal = screen.getByRole('button', { name: 'Reveal answer' });
  expect(reveal).toHaveAttribute('aria-expanded', 'false');
  fireEvent.click(reveal);
  expect(screen.getByText(/The net movement of water/)).toBeVisible();
  fireEvent.click(screen.getByRole('button', { name: 'Exam question' }));
  expect(screen.getByText('2 / 3 marks')).toBeVisible();
  expect(screen.queryByText(/The net movement of water/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Flashcard' }));
  fireEvent.click(screen.getByRole('button', { name: 'Hide answer' }));
  expect(screen.queryByText(/The net movement of water/)).toBeNull();
});
