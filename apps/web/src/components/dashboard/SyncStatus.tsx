import { useEffect, useState } from 'react';
import { AppLink as Link } from '../ui/AppLink';
import { readSyncState } from '../../db/mutationStamp';
import type { SyncState } from '@lacuna/core/db/types';

/** Shown only while syncing needs attention. */
export function SyncStatus() {
  const [state, setState] = useState<SyncState | null>(null);

  useEffect(() => {
    let active = true;
    void readSyncState()
      .then((value) => {
        if (!active) return;
        setState(value ?? null);
      })
      .catch(() => {
        if (!active) return;
        setState(null);
      });
    const interval = window.setInterval(() => {
      void readSyncState()
        .then((value) => {
          if (!active) return;
          setState(value ?? null);
        })
        .catch(() => {});
    }, 5000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void readSyncState()
          .then((value) => {
            if (!active) return;
            setState(value ?? null);
          })
          .catch(() => {});
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      active = false;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // A healthy sync needs no words here; Settings has the full record.
  if (!state?.channelId || (!state.lastError && state.lastSuccessfulSyncAt)) return null;

  const label = state.lastError ? 'Sync failed' : 'Not yet synced';
  return (
    <Link
      to="/settings"
      aria-label={`${label}. Open sync`}
      className={`flex min-h-11 shrink-0 items-center gap-2 px-3 ${state.lastError ? 'text-negative' : 'text-warning-fg'}`}
    >
      <span className="mx-[5px] h-2 w-2 shrink-0 rounded-full bg-current" aria-hidden="true" />
      {label}
    </Link>
  );
}
