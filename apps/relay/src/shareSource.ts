import type { BlobStore, StoredObject } from './store.js';
import { CHANNEL_TTL_MS } from './channelMaintenance.js';
import { isOfficialPublication } from './officialPublications.js';

export const SHARE_ID_RE = /^[0-9a-f]{32}$/;

/** Flatten classroom links to the publisher, never to another teacher's keys or mailbox. */
export async function courseSource(
  store: BlobStore,
  id: string,
  now: () => number,
): Promise<string | null> {
  const visited = new Set<string>();
  for (let hop = 0; hop < 8; hop += 1) {
    if (!SHARE_ID_RE.test(id) || visited.has(id)) return null;
    const [auth, source] = await Promise.all([
      store.stat(`shares/${id}/auth`),
      store.get(`shares/${id}/source`),
    ]);
    if (!auth) return null;
    const directLive =
      now() - auth.uploadedAt < CHANNEL_TTL_MS ||
      (source !== null && now() - source.uploadedAt < CHANNEL_TTL_MS);
    if (!directLive && !(await shareLiveStateWithKnown(store, id, now, auth, source)).live) {
      return null;
    }
    visited.add(id);
    if (!source) return id;
    id = new TextDecoder().decode(source.body);
  }
  return null;
}

export async function shareLive(store: BlobStore, id: string, now: () => number): Promise<boolean> {
  return (await shareLiveState(store, id, now)).live;
}

interface ShareLiveResult {
  live: boolean;
  /** Undefined for the unread official early return; null when a fetched pointer is missing. */
  source?: StoredObject | null;
}

async function shareLiveStateWithKnown(
  store: BlobStore,
  id: string,
  now: () => number,
  auth: { uploadedAt: number },
  source: StoredObject | null,
): Promise<ShareLiveResult> {
  if (isOfficialPublication(id) && (await store.stat(`shares/${id}/payload`)) !== null) {
    return { live: true, source };
  }
  const otherSlots = await Promise.all(
    ['payload', 'meta', 'teacher', 'class-code'].map((name) => store.stat(`shares/${id}/${name}`)),
  );
  const latest = latestUpload(
    auth.uploadedAt,
    source?.uploadedAt,
    ...otherSlots.map((stored) => stored?.uploadedAt),
  );
  if (latest !== null && now() - latest < CHANNEL_TTL_MS) return { live: true, source };
  if (!source) return { live: false };
  const sourceId = new TextDecoder().decode(source.body);
  if (!SHARE_ID_RE.test(sourceId)) return { live: false };
  const sourceAuth = await store.stat(`shares/${sourceId}/auth`);
  if (!sourceAuth) return { live: false };
  if (now() - sourceAuth.uploadedAt < CHANNEL_TTL_MS) return { live: true, source };
  if (
    isOfficialPublication(sourceId) &&
    (await store.stat(`shares/${sourceId}/payload`)) !== null
  ) {
    return { live: true, source };
  }
  // Mint flattens links to the publisher. Its updates also keep classroom links alive.
  const sourceOther = await Promise.all(
    ['payload', 'meta', 'teacher', 'source', 'class-code'].map((name) =>
      store.stat(`shares/${sourceId}/${name}`),
    ),
  );
  const sourceLatest = latestUpload(
    sourceAuth.uploadedAt,
    ...sourceOther.map((stored) => stored?.uploadedAt),
  );
  return { live: sourceLatest !== null && now() - sourceLatest < CHANNEL_TTL_MS, source };
}

async function shareLiveState(
  store: BlobStore,
  id: string,
  now: () => number,
): Promise<ShareLiveResult> {
  if (await persistentPublicationExists(store, id)) return { live: true };
  const [source, metadataLatest] = await Promise.all([
    store.get(`shares/${id}/source`),
    lastShareWrite(store, id, false),
  ]);
  const latest = latestUpload(metadataLatest, source?.uploadedAt);
  if (latest !== null && now() - latest < CHANNEL_TTL_MS) return { live: true, source };
  if (!source || !(await store.stat(`shares/${id}/auth`))) return { live: false };
  const sourceId = new TextDecoder().decode(source.body);
  if (!SHARE_ID_RE.test(sourceId) || !(await store.stat(`shares/${sourceId}/auth`))) {
    return { live: false };
  }
  if (await persistentPublicationExists(store, sourceId)) return { live: true, source };
  // Mint flattens links to the publisher. Its updates also keep classroom links alive.
  const sourceLatest = await lastShareWrite(store, sourceId);
  return { live: sourceLatest !== null && now() - sourceLatest < CHANNEL_TTL_MS, source };
}

async function persistentPublicationExists(store: BlobStore, id: string): Promise<boolean> {
  if (!isOfficialPublication(id)) return false;
  const [auth, payload] = await Promise.all([
    store.stat(`shares/${id}/auth`),
    store.stat(`shares/${id}/payload`),
  ]);
  return auth !== null && payload !== null;
}

async function lastShareWrite(
  store: BlobStore,
  id: string,
  includeSource = true,
): Promise<number | null> {
  const names = ['auth', 'payload', 'meta', 'teacher', 'source', 'class-code'].filter(
    (name) => includeSource || name !== 'source',
  );
  const objects = await Promise.all(names.map((name) => store.stat(`shares/${id}/${name}`)));
  return latestUpload(...objects.map((stored) => stored?.uploadedAt));
}

function latestUpload(...stamps: Array<number | null | undefined>): number | null {
  const present = stamps.filter((stamp): stamp is number => stamp !== null && stamp !== undefined);
  return present.length ? Math.max(...present) : null;
}
