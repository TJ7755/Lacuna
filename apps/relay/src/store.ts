import type * as VercelBlob from '@vercel/blob';

type VercelBlobModule = typeof VercelBlob;

let vercelBlobPromise: Promise<VercelBlobModule> | null = null;
function loadVercelBlob(): Promise<VercelBlobModule> {
  vercelBlobPromise ??= import('@vercel/blob');
  return vercelBlobPromise;
}

export interface StoredMetadata {
  uploadedAt: number;
}

export interface StoredObject extends StoredMetadata {
  body: Uint8Array;
  etag: string;
}

export interface ListedObject {
  key: string;
  uploadedAt: number;
}

export interface ListedPage {
  objects: ListedObject[];
  cursor?: string;
}

export type PutOptions = { exclusive: true } | { ifMatch: string } | { overwrite: true };

export type PutResult = { ok: true; etag: string } | { ok: false; reason: 'precondition' };

/**
 * Thin key/value seam over the backing store.
 *
 * Overwrite of an existing key is compare-and-swap on `ifMatch`. Exclusive
 * create (`exclusive: true`) is used for channel mint and for the first write
 * into an empty slot. Whether that create is atomic is not documented.
 * Measured as an atomic create on live Blob on 15 August 2026 (see
 * `relay/README.md`); that is evidence, not a guarantee. The in-memory
 * store is atomic only because the check and set share a turn.
 */
export interface BlobStore {
  /** Current existence and upload time, without a body or cached/listed metadata. */
  stat(key: string): Promise<StoredMetadata | null>;
  get(key: string): Promise<StoredObject | null>;
  put(key: string, body: Uint8Array, opts: PutOptions): Promise<PutResult>;
  del(keys: string[]): Promise<void>;
  list(prefix: string): Promise<ListedObject[]>;
  listPage(prefix: string, cursor: string | undefined, limit: number): Promise<ListedPage>;
}

export function canonicalEtag(value: string): string {
  let trimmed = value.trim();
  if (trimmed.startsWith('W/')) trimmed = trimmed.slice(2).trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"') && trimmed.length >= 2) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export class MemoryStore implements BlobStore {
  private readonly objects = new Map<string, StoredObject>();
  private seq = 0;

  constructor(private readonly now: () => number = Date.now) {}

  async stat(key: string): Promise<StoredMetadata | null> {
    const found = this.objects.get(key);
    return found ? { uploadedAt: found.uploadedAt } : null;
  }

  async get(key: string): Promise<StoredObject | null> {
    const found = this.objects.get(key);
    return found ? { body: found.body, uploadedAt: found.uploadedAt, etag: found.etag } : null;
  }

  async put(key: string, body: Uint8Array, opts: PutOptions): Promise<PutResult> {
    if ('exclusive' in opts) {
      if (this.objects.has(key)) return { ok: false, reason: 'precondition' };
    } else if ('ifMatch' in opts) {
      const current = this.objects.get(key);
      if (!current || canonicalEtag(current.etag) !== canonicalEtag(opts.ifMatch)) {
        return { ok: false, reason: 'precondition' };
      }
    }
    this.seq += 1;
    const etag = `t${this.seq}`;
    this.objects.set(key, { body, uploadedAt: this.now(), etag });
    return { ok: true, etag };
  }

  async del(keys: string[]): Promise<void> {
    for (const key of keys) this.objects.delete(key);
  }

  async list(prefix: string): Promise<ListedObject[]> {
    const out: ListedObject[] = [];
    for (const [key, value] of this.objects) {
      if (key.startsWith(prefix)) {
        out.push({ key, uploadedAt: value.uploadedAt });
      }
    }
    return out;
  }

  async listPage(prefix: string, cursor: string | undefined, limit: number): Promise<ListedPage> {
    const objects = (await this.list(prefix)).sort((a, b) => a.key.localeCompare(b.key));
    const start = cursor ? objects.findIndex((object) => object.key > cursor) : 0;
    const offset = start < 0 ? objects.length : start;
    const page = objects.slice(offset, offset + limit);
    return {
      objects: page,
      cursor: page.length === limit ? page.at(-1)?.key : undefined,
    };
  }
}

/** A cached pull is a wrong merge base. Required on every read. */
const BLOB_GET_OPTIONS = {
  access: 'private' as const,
  useCache: false,
};

export interface BlobClient {
  head: (pathname: string) => Promise<{ uploadedAt: Date }>;
  get: (
    pathname: string,
    options: { access: 'private'; useCache: boolean },
  ) => Promise<{
    statusCode: number;
    stream: ReadableStream<Uint8Array> | null;
    blob: { uploadedAt: Date; etag: string };
  } | null>;
  put: (
    pathname: string,
    body: Buffer,
    options: {
      access: 'private';
      addRandomSuffix: boolean;
      allowOverwrite: boolean;
      ifMatch?: string;
      contentType: string;
      cacheControlMaxAge: number;
    },
  ) => Promise<{ etag: string }>;
  del: (pathnames: string[]) => Promise<void>;
  list: (options: { prefix: string; cursor?: string; limit: number }) => Promise<{
    blobs: { pathname: string; uploadedAt: Date }[];
    hasMore: boolean;
    cursor?: string;
  }>;
}

function isNotFoundError(err: unknown, blobMod?: VercelBlobModule): boolean {
  if (!err || typeof err !== 'object') return false;
  if (blobMod && err instanceof blobMod.BlobNotFoundError) return true;
  const name = 'name' in err ? String(err.name) : '';
  return name === 'BlobNotFoundError';
}

function isCreateConflict(err: unknown, blobMod?: VercelBlobModule): boolean {
  if (!err || typeof err !== 'object') return false;
  if (blobMod && err instanceof blobMod.BlobPreconditionFailedError) return true;
  const name = 'name' in err ? String(err.name) : '';
  const message = 'message' in err ? String(err.message).toLowerCase() : '';
  return (
    name === 'BlobAlreadyExistsError' ||
    name === 'BlobPreconditionFailedError' ||
    message.includes('already exists') ||
    message.includes('precondition failed')
  );
}

const putBase = {
  access: 'private' as const,
  addRandomSuffix: false,
  contentType: 'application/octet-stream',
  cacheControlMaxAge: 60,
};

export function createVercelStore(customClient?: BlobClient): BlobStore {
  async function resolveClient(): Promise<{ client: BlobClient; blobMod?: VercelBlobModule }> {
    if (customClient) return { client: customClient };
    const blobMod = await loadVercelBlob();
    return { client: blobMod, blobMod };
  }

  return {
    async stat(key) {
      let blobMod: VercelBlobModule | undefined;
      try {
        const resolved = await resolveClient();
        blobMod = resolved.blobMod;
        // SDK head() queries the authenticated metadata API, not the download
        // cache. It has no useCache option; call it afresh for every recheck.
        const result = await resolved.client.head(key);
        return { uploadedAt: result.uploadedAt.getTime() };
      } catch (err) {
        if (isNotFoundError(err, blobMod)) return null;
        throw new Error('blob stat failed', { cause: err });
      }
    },

    async get(key) {
      try {
        const { client } = await resolveClient();
        const result = await client.get(key, BLOB_GET_OPTIONS);
        if (!result || result.statusCode !== 200 || !result.stream) return null;
        return {
          body: new Uint8Array(await new Response(result.stream).arrayBuffer()),
          uploadedAt: result.blob.uploadedAt.getTime(),
          etag: result.blob.etag,
        };
      } catch (err) {
        throw new Error('blob read failed', { cause: err });
      }
    },

    async put(key, body, opts) {
      let blobMod: VercelBlobModule | undefined;
      try {
        const resolved = await resolveClient();
        blobMod = resolved.blobMod;
        const buf = Buffer.from(body.buffer, body.byteOffset, body.byteLength);
        if ('exclusive' in opts) {
          const result = await resolved.client.put(key, buf, {
            ...putBase,
            allowOverwrite: false,
          });
          return { ok: true, etag: result.etag };
        }
        if ('overwrite' in opts) {
          const result = await resolved.client.put(key, buf, {
            ...putBase,
            allowOverwrite: true,
          });
          return { ok: true, etag: result.etag };
        }
        const result = await resolved.client.put(key, buf, {
          ...putBase,
          allowOverwrite: true,
          ifMatch: opts.ifMatch,
        });
        return { ok: true, etag: result.etag };
      } catch (err) {
        if (isCreateConflict(err, blobMod)) return { ok: false, reason: 'precondition' };
        throw new Error('blob write failed', { cause: err });
      }
    },

    async del(keys) {
      if (keys.length === 0) return;
      try {
        const { client } = await resolveClient();
        await client.del(keys);
      } catch (err) {
        throw new Error('blob delete failed', { cause: err });
      }
    },

    async list(prefix) {
      try {
        const { client } = await resolveClient();
        const out: ListedObject[] = [];
        let cursor: string | undefined;
        do {
          const page = await client.list({ prefix, cursor, limit: 1000 });
          for (const blob of page.blobs) {
            out.push({
              key: blob.pathname,
              uploadedAt: blob.uploadedAt.getTime(),
            });
          }
          cursor = page.hasMore ? page.cursor : undefined;
        } while (cursor);
        return out;
      } catch (err) {
        throw new Error('blob list failed', { cause: err });
      }
    },
    async listPage(prefix, cursor, limit) {
      try {
        const { client } = await resolveClient();
        const page = await client.list({ prefix, cursor, limit });
        return {
          objects: page.blobs.map((blob) => ({
            key: blob.pathname,
            uploadedAt: blob.uploadedAt.getTime(),
          })),
          cursor: page.hasMore ? page.cursor : undefined,
        };
      } catch (err) {
        throw new Error('blob list failed', { cause: err });
      }
    },
  };
}
