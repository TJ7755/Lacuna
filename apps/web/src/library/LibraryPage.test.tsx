import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider } from '../state/ThemeContext';
import { LibraryPage } from './LibraryPage';
import { libraryCourses, type LibraryCourse } from './catalogue';

const biologyUrl = 'https://getlacuna.app/#/s/0123456789abcdef0123456789abcdef';
const physicsUrl = 'https://getlacuna.app/#/s/abcdef0123456789abcdef0123456789';
const courses: readonly LibraryCourse[] = [
  {
    id: 'biology',
    subject: 'Biology',
    board: 'AQA',
    qualification: 'AQA GCSE',
    code: '8461',
    summary: 'Explore living systems from cells to ecosystems.',
    topics: ['Cell biology', 'Ecology'],
    shareUrl: biologyUrl,
    author: 'Test author',
    publisher: 'Test publisher',
    revision: 7,
    revisionDate: '2026-10-01',
    stats: { cards: 1200, notes: 80, practiceSets: 40, practiceMarks: 100 },
  },
  {
    id: 'physics',
    subject: 'Physics',
    board: 'OCR',
    qualification: 'OCR GCSE',
    code: 'J249',
    summary: 'Explore energy, forces and matter.',
    topics: ['Energy', 'Forces'],
    shareUrl: physicsUrl,
    stats: { cards: 600, notes: 60, practiceSets: 30, practiceMarks: 75 },
  },
];

function renderLibrary(data: readonly LibraryCourse[] = courses) {
  return render(
    <ThemeProvider>
      <LibraryPage courses={data} />
    </ThemeProvider>,
  );
}

const search = () => screen.getByRole('searchbox', { name: 'Find a course' });
const find = (value: string) => fireEvent.change(search(), { target: { value } });
const book = (name: string | RegExp) => screen.getByRole('button', { name });
/** Books that stand on a shelf; the rest are inert. */
const standing = () => document.querySelectorAll('[data-book]:not([inert])');

describe('LibraryPage', () => {
  beforeEach(() => {
    window.history.replaceState(null, '', '/');
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1040);
    // Happy DOM cancels Web Animations with an unhandled rejection, so these tests run reduced.
    const matchMedia = window.matchMedia.bind(window);
    vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
      const list = matchMedia(query);
      if (query !== '(prefers-reduced-motion: reduce)') return list;
      Object.defineProperty(list, 'matches', { value: true });
      return list;
    });
  });
  afterEach(() => vi.restoreAllMocks());

  it.each([
    ['0977', 'History, Cambridge IGCSE 0977 / 0470'],
    ['0470', 'History, Cambridge IGCSE 0977 / 0470'],
    ['0972', 'Physics, Cambridge IGCSE (9–1) 0972'],
    ['cAmBrIdGe 0625', 'Physics, Cambridge IGCSE 0625'],
  ])('finds one course for %s', (query, name) => {
    renderLibrary(libraryCourses);
    find(query);
    expect(standing()).toHaveLength(1);
    expect(standing()[0]).toHaveAccessibleName(name);
  });

  it('opens a course with its counts, scope, topics and link, and closes it again', () => {
    renderLibrary();
    const physics = book(/^Physics/);
    expect(physics).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('link', { name: 'Open in Lacuna' })).not.toBeInTheDocument();
    fireEvent.click(physics);
    expect(physics).toHaveAttribute('aria-expanded', 'true');
    expect(window.location.hash).toBe('#physics');
    expect(screen.getByText('600')).toBeInTheDocument();
    expect(screen.getByText('Explore energy, forces and matter.')).toBeInTheDocument();
    expect(screen.getByText('Forces')).toBeInTheDocument();
    expect(screen.queryByText('Ecology')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open in Lacuna' })).toHaveAttribute(
      'href',
      physicsUrl,
    );
    fireEvent.keyDown(physics, { key: 'Escape' });
    expect(physics).toHaveAttribute('aria-expanded', 'false');
    expect(window.location.hash).toBe('');
  });

  it('opens the course named in the address and follows Back', () => {
    window.history.replaceState(null, '', '/#biology');
    renderLibrary();
    expect(book(/^Biology/)).toHaveAttribute('aria-expanded', 'true');
    act(() => {
      window.history.replaceState(null, '', '/');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(book(/^Biology/)).toHaveAttribute('aria-expanded', 'false');
  });

  it('works from the keyboard', () => {
    renderLibrary();
    fireEvent.keyDown(document.body, { key: '/' });
    expect(search()).toHaveFocus();
    fireEvent.keyDown(search(), { key: 'ArrowDown' });
    expect(book(/^Biology/)).toHaveFocus();
    fireEvent.keyDown(book(/^Biology/), { key: 'ArrowRight' });
    expect(book(/^Physics/)).toHaveFocus();
    find('phys');
    fireEvent.keyDown(search(), { key: 'Enter' });
    expect(book(/^Physics/)).toHaveAttribute('aria-expanded', 'true');
  });

  it('arranges the shelves by subject or exam board', () => {
    renderLibrary();
    expect(screen.getByRole('heading', { name: 'Biology' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: 'By exam board' }));
    expect(screen.getByRole('heading', { name: 'AQA' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Biology' })).not.toBeInTheDocument();
  });

  it('says who made a course and reports only its id and revision', () => {
    localStorage.setItem('learner-progress', 'private study history');
    renderLibrary();
    fireEvent.click(book(/^Biology/));
    expect(screen.getByText('Revision 7')).toBeInTheDocument();
    expect(screen.getByText('By Test author, Test publisher, 1 October 2026')).toBeInTheDocument();
    const url = new URL(
      screen.getByRole('link', { name: 'Report a mistake' }).getAttribute('href')!,
    );
    expect(url.origin + url.pathname).toBe('https://github.com/TJ7755/Lacuna/issues/new');
    expect([...url.searchParams]).toEqual([
      ['title', 'Course mistake: biology'],
      ['body', 'Course: biology\nRevision: 7\nCard, note or question: '],
    ]);
  });

  it.each([null, 'https://example.com/course'])('gives no link for the address %s', (shareUrl) => {
    renderLibrary([{ ...courses[0], shareUrl }]);
    fireEvent.click(book(/^Biology/));
    expect(screen.getByText('Available soon')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Open in Lacuna' })).not.toBeInTheDocument();
  });

  it('leaves out counts and an edition it does not know', () => {
    renderLibrary([{ ...courses[1], stats: undefined, author: undefined, publisher: undefined }]);
    fireEvent.click(book(/^Physics/));
    expect(screen.queryByText('cards')).not.toBeInTheDocument();
    expect(screen.queryByText(/^Revision/)).not.toBeInTheDocument();
  });

  it('switches the theme', () => {
    localStorage.setItem('lacuna-theme', 'light');
    renderLibrary();
    fireEvent.click(screen.getByRole('button', { name: 'Use dark theme' }));
    expect(document.documentElement).toHaveClass('dark');
    fireEvent.click(screen.getByRole('button', { name: 'Use light theme' }));
    expect(document.documentElement).not.toHaveClass('dark');
  });

  it('says when nothing matches and when there are no courses', () => {
    const { unmount } = renderLibrary();
    find('zebra');
    expect(screen.getByText('No courses match “zebra”')).toBeInTheDocument();
    unmount();
    renderLibrary([]);
    expect(screen.getByText('Courses are on their way')).toBeInTheDocument();
  });
});
