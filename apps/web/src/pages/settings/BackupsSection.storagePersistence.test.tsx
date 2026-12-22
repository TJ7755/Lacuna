import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/ui/Toast';
import { BackupsSection } from './BackupsSection';

vi.mock('../../state/useData', () => ({ useBackups: () => [] }));
vi.mock('../../db/backupFolder', () => ({
  backupFolderName: async () => null,
  folderMirrorSupported: () => false,
}));

const storage = {
  persist: vi.fn(async () => true),
  persisted: vi.fn(async () => false),
  estimate: vi.fn(async () => ({})),
};

describe('backup storage guidance', () => {
  beforeEach(() => {
    Reflect.deleteProperty(window, 'electronAPI');
    storage.persisted.mockResolvedValue(false);
    Object.defineProperty(navigator, 'storage', { configurable: true, value: storage });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'storage');
  });

  const show = () =>
    render(
      <ToastProvider>
        <BackupsSection />
      </ToastProvider>,
    );

  it('warns beside the control when browser storage is not protected', async () => {
    show();
    const note = await screen.findByRole('note', { name: 'Browser storage' });
    expect(note).toHaveTextContent('Your browser may delete your data.');
    expect(screen.getByRole('button', { name: 'Protect' })).toBeEnabled();
  });

  it.each([
    ['persisted', 'Protected'],
    ['unsupported', 'Your browser may delete your data. Export a backup.'],
    ['partial API', 'Your browser may delete your data. Export a backup.'],
  ])('offers nothing to press when %s', async (state, text) => {
    if (state === 'persisted') storage.persisted.mockResolvedValue(true);
    else
      Object.defineProperty(navigator, 'storage', {
        configurable: true,
        value: state === 'unsupported' ? undefined : { persisted: storage.persisted },
      });
    show();
    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Protect' })).not.toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });

  it('drops the warning once a request succeeds', async () => {
    show();
    const protect = await screen.findByRole('button', { name: 'Protect' });
    storage.persisted.mockResolvedValue(true);
    fireEvent.click(protect);
    expect(await screen.findByText('Protected')).toBeInTheDocument();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
  });
});
