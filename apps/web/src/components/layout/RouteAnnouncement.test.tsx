import { render, screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';
import RouteAnnouncement from './RouteAnnouncement';

it('announces the shared-course page for share links', async () => {
  render(<RouteAnnouncement pathname="/s/aaaabbbbccccddddeeeeffffgggghhhh" />);
  await waitFor(() => expect(document.title).toBe('Shared course – Lacuna'));
  expect(await screen.findByRole('status')).toHaveTextContent('Shared course');
});

it('keeps announcing known pages', async () => {
  const { unmount } = render(<RouteAnnouncement pathname="/share" />);
  await waitFor(() => expect(document.title).toBe('Share – Lacuna'));
  unmount();
});

it('names and announces the teacher view', async () => {
  render(<RouteAnnouncement pathname="/teach" />);
  await waitFor(() => expect(document.title).toBe('Gaps – Lacuna'));
  expect(await screen.findByRole('status')).toHaveTextContent('Gaps');
});

it('announces an unknown route as a missing page', async () => {
  render(<RouteAnnouncement pathname="/unknown-route" />);
  await waitFor(() => expect(document.title).toBe('Page not found – Lacuna'));
  expect(await screen.findByRole('status')).toHaveTextContent('Page not found');
});

it('names the question set editor', async () => {
  render(<RouteAnnouncement pathname="/course/biology/question-sets/cells/edit" />);
  expect(await screen.findByText('Edit question set')).toBeInTheDocument();
});

it('names and announces a joined pupil class', async () => {
  render(<RouteAnnouncement pathname="/gaps/biology" />);
  await waitFor(() => expect(document.title).toBe('Gaps – Lacuna'));
  expect(await screen.findByRole('status')).toHaveTextContent('Gaps');
});

it('names and announces onboarding', async () => {
  render(<RouteAnnouncement pathname="/start" />);
  await waitFor(() => expect(document.title).toBe('Get started – Lacuna'));
  expect(await screen.findByRole('status')).toHaveTextContent('Get started');
});

it('names and announces Lacuna Music and its modules', async () => {
  const { rerender } = render(<RouteAnnouncement pathname="/music" />);
  await waitFor(() => expect(document.title).toBe('Music – Lacuna'));
  expect(await screen.findByRole('status')).toHaveTextContent('Music');

  rerender(<RouteAnnouncement pathname="/music/note-reading" />);
  await waitFor(() => expect(document.title).toBe('Note reading – Lacuna'));
  expect(await screen.findByRole('status')).toHaveTextContent('Note reading');

  rerender(<RouteAnnouncement pathname="/music/unknown-module" />);
  await waitFor(() => expect(document.title).toBe('Music – Lacuna'));
  expect(await screen.findByRole('status')).toHaveTextContent('Music');

  rerender(<RouteAnnouncement pathname="/music/note-reading/extra" />);
  await waitFor(() => expect(document.title).toBe('Page not found – Lacuna'));
  expect(await screen.findByRole('status')).toHaveTextContent('Page not found');
});
