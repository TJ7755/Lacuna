import { coursePayload } from '../db/mergeImport.testFixtures';
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/schema';
import { createCourse } from '../db/courseRepository';
import { sha256Blob } from '../db/assets';
import type { ShareLesson, SharePayloadV6 } from '../db/share';
import type { BackupAsset } from '@lacuna/core/db/types';
import { importLineageFirstTime } from '../db/mergeImport';
import { recordShareImport } from './linkStore';
import { encodeSharePayload } from './payloadCodec';
import { pollShareUpdates } from './polling';

const SHARE_ID = 'a'.repeat(32);

function lessonOne(overrides: Partial<ShareLesson> = {}): ShareLesson {
  return {
    i: 'lesson-1',
    n: 'Cells',
    notes: [{ oi: 'note-1', n: 'Intro', c: 'Cells are the basic unit of life.' }],
    cards: [{ id: 'card-1', k: 0 as const, f: 'What is a cell?', b: 'The basic unit of life.' }],
    ...overrides,
  };
}

function manifestBytes(revision: number): Uint8Array {
  return new TextEncoder().encode(
    JSON.stringify({
      v: 1,
      lineageId: 'lineage-1',
      revision,
      publishedAt: 2000,
      byteSize: 10,
      courseName: 'Biology',
    }),
  );
}

function courseFileText(payload: SharePayloadV6): string {
  return JSON.stringify({ format: 'lacuna-course', version: 1, payload, assets: [] });
}

/** Copy bytes into a plain ArrayBuffer for Response bodies (mirrors client.ts). */
function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return buffer;
}

/** Route share-slot GETs to canned slot bodies, recording which slots were read. */
function shareFetch(meta: Uint8Array | null, payloadText: string | Uint8Array | null) {
  const seen: string[] = [];
  const fetchImpl = vi.fn(async (input: string | URL | Request) => {
    const href = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    if (href.endsWith(`/shares/${SHARE_ID}/meta`)) {
      seen.push('meta');
      if (meta === null) {
        return new Response(JSON.stringify({ error: 'not found' }), { status: 404 });
      }
      return new Response(toArrayBuffer(meta), { status: 200, headers: { ETag: '"m1"' } });
    }
    if (href.endsWith(`/shares/${SHARE_ID}/payload`)) {
      seen.push('payload');
      if (payloadText === null) {
        return new Response(JSON.stringify({ error: 'not found' }), { status: 404 });
      }
      return new Response(
        toArrayBuffer(
          typeof payloadText === 'string' ? new TextEncoder().encode(payloadText) : payloadText,
        ),
        {
          status: 200,
          headers: { ETag: '"p1"' },
        },
      );
    }
    return new Response(JSON.stringify({ error: 'not found' }), { status: 404 });
  });
  return { fetchImpl, seen };
}

beforeEach(async () => {
  localStorage.clear();
  await db.delete();
  await db.open();
});

describe('pollShareUpdates', () => {
  it('checks only the persisted share when a previous share is still remembered', async () => {
    const { course } = await importLineageFirstTime(coursePayload());
    recordShareImport('b'.repeat(32), course.id);
    await db.courses.update(course.id, { 'distributedCopy.shareId': SHARE_ID });
    const { fetchImpl } = shareFetch(manifestBytes(1), null);

    expect(await pollShareUpdates({ fetchImpl, throttleMs: 0 })).toEqual([
      { courseId: course.id, shareId: SHARE_ID, status: 'up-to-date', revision: 1 },
    ]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('applies a compressed subscriber update through the existing course-file importer', async () => {
    const { course } = await importLineageFirstTime(coursePayload());
    recordShareImport(SHARE_ID, course.id);
    const updated = coursePayload({
      rv: 2,
      course: { ...coursePayload().course, n: 'Updated biology' },
    });
    const bytes = new TextEncoder().encode(`${courseFileText(updated)}${' '.repeat(4_300_000)}`);
    const { fetchImpl } = shareFetch(manifestBytes(2), await encodeSharePayload(bytes));
    const results = await pollShareUpdates({ throttleMs: 0, fetchImpl: fetchImpl as typeof fetch });
    expect(results).toContainEqual(
      expect.objectContaining({ courseId: course.id, status: 'updated', revision: 2 }),
    );
    expect((await db.courses.get(course.id))?.name).toBe('Updated biology');
  });

  it('applies published specification corrections through the course-file parser', async () => {
    const first: SharePayloadV6 = {
      ...coursePayload(),
      v: 6,
      course: {
        ...coursePayload().course,
        specificationRef: { specificationId: 'pearson-4bi1-2028' },
        examBoard: 'Custom fallback',
      },
      concepts: [
        {
          id: 'concept-cells',
          n: 'Cells',
          specificationPointIds: ['pearson-4bi1-2028:1.a'],
        },
      ],
      questions: [],
      questionSets: [],
      questionSetPracticeNodes: [],
    };
    const { course } = await importLineageFirstTime(first);
    recordShareImport(SHARE_ID, course.id);
    const reference = { specificationId: 'uninstalled-spec', routeIds: ['new-route'] };
    const revised: SharePayloadV6 = {
      ...first,
      at: 2_000,
      rv: 2,
      course: { ...first.course, specificationRef: reference },
      concepts: [{ ...first.concepts[0], specificationPointIds: ['uninstalled-spec:point-1'] }],
    };
    const { fetchImpl } = shareFetch(manifestBytes(2), courseFileText(revised));

    expect(await pollShareUpdates({ fetchImpl, throttleMs: 0 })).toEqual([
      { courseId: course.id, shareId: SHARE_ID, status: 'updated', revision: 2 },
    ]);
    expect(await db.courses.get(course.id)).toMatchObject({
      specificationRef: reference,
      examBoard: 'Custom fallback',
      distributedCopy: { source: { specificationRef: reference } },
    });
    expect(await db.concepts.get('concept-cells')).toMatchObject({
      specificationPointIds: ['uninstalled-spec:point-1'],
    });
  });

  it('merges a newer teacher revision and queues it for review after opting out', async () => {
    const { course } = await importLineageFirstTime(coursePayload({ lessons: [lessonOne()] }));
    await db.courses.update(course.id, { 'distributedCopy.autoAcceptUpdates': false });
    recordShareImport(SHARE_ID, course.id);
    const revised = coursePayload({
      rv: 2,
      at: 2000,
      lessons: [lessonOne({ n: 'Cells (revised)' })],
    });
    const { fetchImpl, seen } = shareFetch(manifestBytes(2), courseFileText(revised));

    const results = await pollShareUpdates({ fetchImpl, throttleMs: 0 });

    expect(results).toEqual([
      { courseId: course.id, shareId: SHARE_ID, status: 'updated', revision: 2 },
    ]);
    expect(seen).toEqual(['meta', 'payload']);
    expect((await db.courses.get(course.id))?.distributedCopy?.revision).toBe(2);
    const review = await db.pendingMergeReviews.where('courseId').equals(course.id).first();
    expect(review?.revision).toBe(2);
  });

  it('stands down when the payload and manifest name different revisions', async () => {
    const { course } = await importLineageFirstTime(coursePayload({ lessons: [lessonOne()] }));
    recordShareImport(SHARE_ID, course.id);
    // Publish uploads the payload before the manifest, so a poll can read a
    // newer payload beside a newer-but-different manifest: merging it would
    // apply an update the manifest never announced. The manifest must name a
    // newer revision than the local course, or polling returns before the
    // payload is even fetched and the guard below goes untested.
    const { fetchImpl } = shareFetch(
      manifestBytes(2),
      courseFileText(
        coursePayload({ rv: 3, at: 2000, lessons: [lessonOne({ n: 'Unannounced' })] }),
      ),
    );

    const results = await pollShareUpdates({ fetchImpl, throttleMs: 0 });

    expect(results).toEqual([
      { courseId: course.id, shareId: SHARE_ID, status: 'up-to-date', revision: 1 },
    ]);
    expect((await db.courses.get(course.id))?.distributedCopy?.revision).toBe(1);
    expect(await db.pendingMergeReviews.where('courseId').equals(course.id).count()).toBe(0);
  });

  it('leaves an up-to-date course alone without fetching the payload', async () => {
    const { course } = await importLineageFirstTime(coursePayload({ lessons: [lessonOne()] }));
    recordShareImport(SHARE_ID, course.id);
    const { fetchImpl, seen } = shareFetch(
      manifestBytes(1),
      courseFileText(coursePayload({ rv: 99, lessons: [lessonOne({ n: 'Changed' })] })),
    );

    const results = await pollShareUpdates({ fetchImpl, throttleMs: 0 });

    expect(results).toEqual([
      { courseId: course.id, shareId: SHARE_ID, status: 'up-to-date', revision: 1 },
    ]);
    expect(seen).toEqual(['meta']);
    expect(await db.pendingMergeReviews.where('courseId').equals(course.id).count()).toBe(0);
  });

  it('throttles repeat polls within the window', async () => {
    const { course } = await importLineageFirstTime(coursePayload({ lessons: [lessonOne()] }));
    recordShareImport(SHARE_ID, course.id);
    const { fetchImpl } = shareFetch(manifestBytes(1), null);
    const now = 1_000_000;

    const first = await pollShareUpdates({ fetchImpl, now: () => now });
    expect(first[0]?.status).toBe('up-to-date');
    expect(fetchImpl).toHaveBeenCalledTimes(1);

    const second = await pollShareUpdates({ fetchImpl, now: () => now + 1000 });
    expect(second).toEqual([{ courseId: course.id, shareId: SHARE_ID, status: 'throttled' }]);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('fails soft when the relay is unreachable', async () => {
    const { course } = await importLineageFirstTime(coursePayload({ lessons: [lessonOne()] }));
    recordShareImport(SHARE_ID, course.id);
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('Load failed');
    });

    const results = await pollShareUpdates({ fetchImpl, throttleMs: 0 });

    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      courseId: course.id,
      shareId: SHARE_ID,
      status: 'failed',
    });
    expect((await db.courses.get(course.id))?.distributedCopy?.revision).toBe(1);
    expect(await db.pendingMergeReviews.where('courseId').equals(course.id).count()).toBe(0);
  });

  it('stores bundled media when a polled update carries new images', async () => {
    const { course } = await importLineageFirstTime(coursePayload({ lessons: [lessonOne()] }));
    await db.courses.update(course.id, { 'distributedCopy.autoAcceptUpdates': false });
    recordShareImport(SHARE_ID, course.id);
    const imageBytes = new TextEncoder().encode('new-diagram');
    const hash = await sha256Blob(new Blob([imageBytes], { type: 'image/png' }));
    const mediaCard = {
      id: 'card-1',
      k: 0 as const,
      f: `![Diagram](lacuna-asset://${hash})`,
      b: 'The basic unit of life.',
    };
    const revised = coursePayload({
      rv: 2,
      at: 2000,
      lessons: [lessonOne({ cards: [mediaCard] })],
    });
    const asset: BackupAsset = {
      hash,
      data: Buffer.from(imageBytes).toString('base64'),
      mimeType: 'image/png',
      kind: 'image',
      createdAt: 1500,
    };
    const fileText = JSON.stringify({
      format: 'lacuna-course',
      version: 1,
      payload: revised,
      assets: [asset],
    });
    const { fetchImpl } = shareFetch(manifestBytes(2), fileText);

    const results = await pollShareUpdates({ fetchImpl, throttleMs: 0 });

    expect(results[0]?.status).toBe('updated');
    expect(await db.assets.get(hash)).toMatchObject({ hash, mimeType: 'image/png' });
    // The front change itself queues for review (auto-accept is off), but the
    // queued content already references the stored asset, so accepting the
    // update resolves its media instead of a placeholder.
    const review = await db.pendingMergeReviews.where('courseId').equals(course.id).first();
    const queued = review?.diff.updates.cards.find((update) => update.id === 'card-1');
    expect(queued?.front).toContain(`lacuna-asset://${hash}`);
  });

  it('does not let a slow older poll roll back a newer merged revision', async () => {
    const { course } = await importLineageFirstTime(coursePayload({ lessons: [lessonOne()] }));
    await db.courses.update(course.id, { 'distributedCopy.autoAcceptUpdates': false });
    recordShareImport(SHARE_ID, course.id);
    let releaseRev2!: () => void;
    const rev2Gate = new Promise<void>((resolve) => {
      releaseRev2 = resolve;
    });
    const rev2Payload = courseFileText(
      coursePayload({ rv: 2, at: 2000, lessons: [lessonOne({ n: 'Rev two' })] }),
    );
    const rev3Payload = courseFileText(
      coursePayload({ rv: 3, at: 3000, lessons: [lessonOne({ n: 'Rev three' })] }),
    );
    const rev2 = shareFetch(manifestBytes(2), rev2Payload);
    const rev3 = shareFetch(manifestBytes(3), rev3Payload);
    const gatedPayload = vi.fn(async (input: string | URL | Request) => {
      const href =
        typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      const response = await rev2.fetchImpl(href);
      if (href.endsWith('/payload')) await rev2Gate;
      return response;
    });

    const slowOld = pollShareUpdates({ fetchImpl: gatedPayload, throttleMs: 0 });
    const fastNew = await pollShareUpdates({ fetchImpl: rev3.fetchImpl, throttleMs: 0 });
    releaseRev2();
    const [staleResult] = await slowOld;

    expect(fastNew[0]).toMatchObject({ status: 'updated', revision: 3 });
    expect(staleResult).toMatchObject({ status: 'up-to-date', revision: 3 });
    expect((await db.courses.get(course.id))?.distributedCopy?.revision).toBe(3);
    const review = await db.pendingMergeReviews.where('courseId').equals(course.id).first();
    expect(review?.revision).toBe(3);
  });

  it('skips mappings with no local course or no shared copy', async () => {
    recordShareImport(SHARE_ID, 'missing-course-id');
    const local = await createCourse('Local notes');
    recordShareImport('b'.repeat(32), local.id);
    const fetchImpl = vi.fn();

    const results = await pollShareUpdates({ fetchImpl, throttleMs: 0 });

    expect(results).toEqual([
      {
        courseId: 'missing-course-id',
        shareId: SHARE_ID,
        status: 'skipped',
        reason: 'Course no longer exists.',
      },
      {
        courseId: local.id,
        shareId: 'b'.repeat(32),
        status: 'skipped',
        reason: 'Course is not a shared copy.',
      },
    ]);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
