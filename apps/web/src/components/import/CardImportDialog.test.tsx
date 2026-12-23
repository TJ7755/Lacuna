import 'fake-indexeddb/auto';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CardImportDialog } from './CardImportDialog';
import { ImportDestination, useImportDestination } from './ImportDestination';
import type { ApkgImportResult } from '../../db/apkgImport';
import { createCourse, createCourseCard } from '../../db/repository';
import type * as CardRepository from '../../db/cardRepository';

const mocks = vi.hoisted(() => ({ parseApkg: vi.fn(), duplicates: vi.fn() }));
vi.mock('../../state/useCourseData', () => ({ useCourses: () => [], useLessons: () => [] }));
vi.mock('../../db/apkgImport', () => ({ parseApkg: mocks.parseApkg }));
vi.mock('../../db/cardRepository', async (original) => ({
  ...(await original<typeof CardRepository>()),
  checkDuplicatesBatch: mocks.duplicates,
}));
vi.mock('../../state/motionSpeed', () => ({
  useMotionSpeed: () => ['normal'],
  speedMultiplier: () => 0,
}));
vi.mock('../cards/CardContent', () => ({
  CardContent: ({
    card,
    side,
  }: {
    card: { front: string; back: string };
    side: 'front' | 'back';
  }) => <div>{card[side]}</div>,
}));

beforeEach(() => {
  vi.clearAllMocks();
  mocks.duplicates.mockResolvedValue(new Set());
});
function paste(value = 'bonjour\thello\n{{c1::Paris}} is in France\t') {
  fireEvent.change(screen.getByLabelText('Paste your cards'), { target: { value } });
}
describe('CardImportDialog', () => {
  it('imports what was pasted, in the chosen format and both ways', async () => {
    const onImport = vi.fn();
    render(
      <CardImportDialog
        titleLabel="Lesson title"
        initialTitle="Greetings"
        onCancel={vi.fn()}
        onImport={onImport}
      />,
    );
    paste('bonjour\thello');
    fireEvent.change(screen.getByLabelText('Format'), { target: { value: 'tsv' } });
    const rows = screen.getByRole('list', { name: 'Cards to import' });
    expect(rows).toHaveTextContent('bonjourhello');
    fireEvent.click(screen.getByRole('button', { name: 'Swap sides' }));
    expect(rows).toHaveTextContent('hellobonjour');
    fireEvent.click(screen.getByRole('switch', { name: 'Ask both ways' }));
    expect(onImport).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Import 2 cards' }));
    await waitFor(() =>
      expect(onImport).toHaveBeenCalledWith(
        {
          kind: 'text',
          cards: [{ type: 'front_back', front: 'hello', back: 'bonjour' }],
          reverse: true,
        },
        'Greetings',
      ),
    );
  });
  it('excludes cloze reverses and warns when a generated reverse already exists', async () => {
    const course = await createCourse('French');
    await createCourseCard(course.id, 'front_back', 'hello', 'bonjour');
    const { checkDuplicatesBatch } =
      await vi.importActual<typeof CardRepository>('../../db/cardRepository');
    await mocks.duplicates.withImplementation(checkDuplicatesBatch, async () => {
      render(
        <CardImportDialog
          targetName="French"
          schedulingUnitId={course.id}
          onCancel={vi.fn()}
          onImport={vi.fn()}
        />,
      );
      paste();
      fireEvent.click(screen.getByRole('switch'));
      expect(screen.getByRole('button', { name: 'Import 3 cards' })).toBeEnabled();
      expect(await screen.findByText('1 card already added')).toBeVisible();
      fireEvent.click(screen.getByRole('switch'));
      await waitFor(() => expect(screen.queryByText(/already added/)).not.toBeInTheDocument());
    });
  });
  it('blocks generated totals above the import limit', async () => {
    render(<CardImportDialog targetName="French" onCancel={vi.fn()} onImport={vi.fn()} />);
    paste(Array.from({ length: 2501 }, (_, i) => `${i}\tanswer`).join('\n'));
    fireEvent.click(screen.getByRole('switch'));
    expect(screen.getByRole('button', { name: 'Import 5,002 cards' })).toBeDisabled();
    expect(screen.getByRole('alert')).toHaveTextContent('5,002');
  });
  it('keeps failures retryable and blocks closing or double submission while saving', async () => {
    let reject!: (reason: Error) => void;
    const onImport = vi.fn(
      () =>
        new Promise<void>((_, no) => {
          reject = no;
        }),
    );
    const onCancel = vi.fn();
    render(<CardImportDialog targetName="French" onCancel={onCancel} onImport={onImport} />);
    paste('Q\tA');
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 card' }));
    const importButton = screen.getByRole('button', { name: 'Import 1 card' });
    expect(importButton).toBeDisabled();
    expect(importButton.closest('[aria-busy]')).toHaveAttribute('aria-busy', 'true');
    fireEvent.click(importButton);
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });
    expect(onCancel).not.toHaveBeenCalled();
    expect(onImport).toHaveBeenCalledTimes(1);
    reject(new Error('Storage full'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Storage full');
    expect(screen.getByLabelText('Paste your cards')).toHaveValue('Q\tA');
  });
  it('imports an Anki package whole and does not offer automatic reverses', async () => {
    const result = {
      deckName: 'Anki',
      cards: [{ type: 'front_back', front: 'Q', back: 'A' }],
      media: new Map(),
      skippedCards: 0,
      skippedNotes: 0,
    } as ApkgImportResult;
    mocks.parseApkg.mockResolvedValue(result);
    const onImport = vi.fn();
    render(<CardImportDialog targetName="French" onCancel={vi.fn()} onImport={onImport} />);
    fireEvent.change(screen.getByLabelText('Upload cards'), {
      target: { files: [new File(['test'], 'CARDS.APKG')] },
    });
    await screen.findByText('CARDS.APKG');
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Import 1 card' }));
    await waitFor(() => expect(onImport).toHaveBeenCalledWith({ kind: 'apkg', result }, ''));
  });
  it('wraps keyboard focus within the dialogue in both directions', () => {
    render(<CardImportDialog targetName="French" onCancel={vi.fn()} onImport={vi.fn()} />);
    paste('Q\tA');
    const first = screen.getByRole('button', { name: 'Close import' });
    const last = screen.getByRole('button', { name: 'Import 1 card' });
    last.focus();
    fireEvent.keyDown(last, { key: 'Tab' });
    expect(first).toHaveFocus();
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true });
    expect(last).toHaveFocus();
  });
  it('requires a title only for new destinations, and Tab goes to it first', () => {
    render(<CardImportDialog titleLabel="Course title" onCancel={vi.fn()} onImport={vi.fn()} />);
    paste('Q\tA');
    const button = screen.getByRole('button', { name: 'Import 1 card' });
    expect(button).toBeDisabled();
    const text = screen.getByLabelText('Paste your cards');
    text.focus();
    fireEvent.keyDown(text, { key: 'Tab' });
    const title = screen.getByLabelText('Course title');
    expect(title).toHaveFocus();
    fireEvent.change(title, { target: { value: 'French' } });
    expect(button).toBeEnabled();
    text.focus();
    fireEvent.keyDown(text, { key: 'Tab' });
    expect(button).toHaveFocus();
  });
});

function DestinationPanel({ onImport }: { onImport: () => Promise<void> }) {
  const draft = useImportDestination();
  return (
    <CardImportDialog
      presentation="panel"
      onCancel={vi.fn()}
      onImport={onImport}
      canImport={!!draft.destination}
      destination={<ImportDestination draft={draft} />}
    />
  );
}

async function chooseDestination(onImport = vi.fn().mockResolvedValue(undefined)) {
  render(<DestinationPanel onImport={onImport} />);
  paste('bonjour\thello');
  const title = await screen.findByLabelText('Course title');
  fireEvent.change(title, { target: { value: 'French vocabulary' } });
  title.focus();
  return { title, onImport };
}

it('tabs directly from a valid destination title to Import', async () => {
  const { title } = await chooseDestination();
  fireEvent.keyDown(title, { key: 'Tab' });
  expect(screen.getByRole('button', { name: 'Import 1 card' })).toHaveFocus();
});

it('imports once on plain Enter from the destination title, including repeated keys while busy', async () => {
  let finish!: () => void;
  const onImport = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        finish = resolve;
      }),
  );
  const { title } = await chooseDestination(onImport);
  fireEvent.keyDown(title, { key: 'Enter' });
  fireEvent.keyDown(title, { key: 'Enter' });
  expect(onImport).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('button', { name: 'Import 1 card' })).toBeDisabled();
  finish();
  await waitFor(() => expect(screen.getByRole('button', { name: 'Import 1 card' })).toBeEnabled());
});

it.each([
  { key: 'Enter', isComposing: true },
  { key: 'Enter', keyCode: 229 },
  { key: 'Enter', shiftKey: true },
  { key: 'Enter', altKey: true },
  { key: 'Tab', shiftKey: true },
  { key: 'Tab', isComposing: true },
])('leaves composition and modified title keys alone: %j', async (key) => {
  const { title, onImport } = await chooseDestination();
  expect(fireEvent.keyDown(title, key)).toBe(true);
  expect(title).toHaveFocus();
  expect(onImport).not.toHaveBeenCalled();
});

it('does not shortcut an empty title or an invalid exam date', async () => {
  const { title, onImport } = await chooseDestination();
  fireEvent.change(title, { target: { value: '   ' } });
  expect(screen.getByRole('button', { name: 'Import 1 card' })).toBeDisabled();
  expect(fireEvent.keyDown(title, { key: 'Tab' })).toBe(true);
  fireEvent.keyDown(title, { key: 'Enter' });
  expect(onImport).not.toHaveBeenCalled();
  fireEvent.change(title, { target: { value: 'French' } });
  fireEvent.click(screen.getByRole('switch', { name: 'Exam date' }));
  fireEvent.click(await screen.findByRole('button', { name: 'Exam date and time' }));
  fireEvent.change(await screen.findByLabelText('Hour'), { target: { value: '99' } });
  expect(screen.getByRole('button', { name: 'Import 1 card' })).toBeDisabled();
  title.focus();
  expect(fireEvent.keyDown(title, { key: 'Tab' })).toBe(true);
  fireEvent.keyDown(title, { key: 'Enter' });
  expect(onImport).not.toHaveBeenCalled();
});

it('leaves plain Enter in the pasted cards alone', () => {
  const onImport = vi.fn();
  render(<DestinationPanel onImport={onImport} />);
  paste('bonjour\thello');
  expect(fireEvent.keyDown(screen.getByLabelText('Paste your cards'), { key: 'Enter' })).toBe(true);
  expect(onImport).not.toHaveBeenCalled();
});
