import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readSyncState } from '../../db/mutationStamp';
import type { SyncState } from '@lacuna/core/db/types';
import { SyncStatus } from './SyncStatus';

vi.mock('../../db/mutationStamp', () => ({ readSyncState: vi.fn() }));

const paired: SyncState = { channelId: 'channel', lastSuccessfulSyncAt: Date.now() };

async function renderStatus(state: SyncState | undefined) {
  vi.mocked(readSyncState).mockResolvedValue(state);
  await act(async () => {
    render(
      <MemoryRouter>
        <SyncStatus />
      </MemoryRouter>,
    );
  });
}

describe('Today sync status', () => {
  beforeEach(() => vi.mocked(readSyncState).mockReset());
  afterEach(() => vi.useRealTimers());

  it.each([undefined, {}, { shareLinks: {} }])('hides unpaired state %j', async (state) => {
    await renderStatus(state);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('says nothing while syncing is healthy', async () => {
    await renderStatus(paired);
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });

  it('keeps a first sync pending visibly labelled', async () => {
    await renderStatus({ channelId: 'channel' });
    expect(screen.getByRole('link', { name: 'Not yet synced. Open sync' })).toHaveTextContent(
      'Not yet synced',
    );
  });

  it.each([
    ['Network unavailable', paired],
    ['Conflict', paired],
    ['Passphrase required', { channelId: 'channel' }],
  ])('keeps a stored error visible: %s', async (lastError, state) => {
    await renderStatus({ ...state, lastError });
    const link = screen.getByRole('link', { name: 'Sync failed. Open sync' });
    expect(link).toHaveAttribute('data-href', '/settings');
    expect(link).toHaveTextContent('Sync failed');
  });

  it('updates on polling, visibility and unpairing', async () => {
    vi.useFakeTimers();
    await renderStatus(paired);
    vi.mocked(readSyncState).mockResolvedValue({ ...paired, lastError: 'Network unavailable' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(screen.getByRole('link')).toHaveTextContent('Sync failed');

    vi.mocked(readSyncState).mockResolvedValue(paired);
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(screen.queryByRole('link')).not.toBeInTheDocument();

    vi.mocked(readSyncState).mockResolvedValue({ channelId: 'channel' });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(screen.getByRole('link')).toHaveTextContent('Not yet synced');

    vi.mocked(readSyncState).mockResolvedValue(undefined);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(5000);
    });
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
});
