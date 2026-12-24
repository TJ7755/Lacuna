// Snapshot contents and storage are shared by interactive and worker backups.
import { db } from './schema';
import { exportDatabase } from './backupSnapshot';
import { mirrorToFolder, type FolderMirrorResult } from './backupFolder';
import type { BackupFile, BackupSnapshot } from '@lacuna/core/db/types';

const MAX_RESTORE_POINTS = 10;
const STALE_MS = 24 * 60 * 60 * 1000;

export async function backupIsStale(): Promise<boolean> {
  const lastCreatedAt = await db.backups.orderBy('createdAt').lastKey();
  return typeof lastCreatedAt !== 'number' || Date.now() - lastCreatedAt >= STALE_MS;
}

export async function createRestorePoint(
  onStored: () => void,
  onMirror?: (result: FolderMirrorResult) => void,
): Promise<BackupFile> {
  const payload = await exportDatabase();
  const snapshot: BackupSnapshot = {
    createdAt: payload.exportedAt,
    deckCount: payload.lessons?.length ?? 0,
    cardCount: payload.cards.length,
    payload,
  };
  await db.transaction('rw', db.backups, async () => {
    await db.backups.add(snapshot);
    // Keep only the most recent restore points. Pre-migration snapshots are exempt:
    // they are the safety net for a botched upgrade and must not be pruned away.
    const all = await db.backups.orderBy('createdAt').toArray();
    const prunable = all.filter((s) => (s.tag ?? '') !== 'pre-migration');
    if (prunable.length > MAX_RESTORE_POINTS) {
      const excess = prunable.slice(0, prunable.length - MAX_RESTORE_POINTS);
      await db.backups.bulkDelete(excess.map((s) => s.id!));
    }
  });
  onStored();

  // Best-effort folder mirror; never let it break the backup itself.
  const mirror = await mirrorToFolder(payload).catch((e: unknown): FolderMirrorResult => {
    if (import.meta.env.DEV) {
      // eslint-disable-next-line no-console
      console.warn('Folder mirror failed:', e);
    }
    return { state: 'failed' };
  });
  onMirror?.(mirror);

  return payload;
}
