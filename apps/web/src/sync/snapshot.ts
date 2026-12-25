// Snapshot wire helpers for P5. Keeping JSON and size accounting here keeps
// the cycle concerned with ordering and safety rather than string handling.

import type { BackupFile, Card, SessionHistoryEntry } from '@lacuna/core/db/types';
import { isPreV22Backup, PRE_V22_BACKUP_MESSAGE, validateBackup } from '../db/portability';

/**
 * Vercel Functions reject request bodies above 4.5 MB before the relay runs.
 * The nominal limit is 4,500,000 bytes, but the platform was measured to kill
 * browser PUTs from 4,495,000 bytes (4,490,000 still passed) on 18 August
 * 2026, and a request it mangles mid-flight reaches the relay truncated, which
 * the relay answers with 400 "length mismatch". The gate therefore sits below
 * the measured boundary with margin, so oversized snapshots fail locally with
 * the course names instead of surfacing as a cryptic relay 400.
 */
export const SYNC_PLATFORM_BODY_LIMIT_BYTES = 4_400_000;

const ASSET_RE = /lacuna-asset:\/\/([a-f0-9]{64})/gi;
const textEncoder = new TextEncoder();

export class SyncPayloadError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SyncPayloadError';
  }
}

export interface SnapshotSizeReport {
  plaintextBytes: number;
  transportBytes: number;
  limitBytes: number;
  courseNames: string[];
}

export class SyncSnapshotTooLargeError extends Error {
  readonly report: SnapshotSizeReport;

  constructor(report: SnapshotSizeReport) {
    super(formatSnapshotSizeError(report));
    this.name = 'SyncSnapshotTooLargeError';
    this.report = report;
  }
}

// gzip's two-byte magic. A JSON snapshot always starts with `{`, so the
// first bytes tell compressed snapshots apart from those written before
// compression without a version field inside the sealed plaintext.
const GZIP_MAGIC = [0x1f, 0x8b] as const;

/**
 * Upper bound on an inflated snapshot. The plaintext is authenticated before
 * it reaches here, so this only stops a paired device's bug from exhausting
 * memory; it sits far above any library the app can hold comfortably.
 */
const SNAPSHOT_MAX_INFLATED_BYTES = 512 * 1024 * 1024;

export interface EncodedSnapshot {
  /** Bytes to seal: gzip-compressed JSON when the platform can compress. */
  payload: Uint8Array;
  /** UTF-8 JSON size before compression. */
  jsonBytes: number;
}

export async function encodeSnapshot(snapshot: BackupFile): Promise<EncodedSnapshot> {
  return encodeSnapshotJson(JSON.stringify(snapshot));
}

export async function encodeSnapshotJson(jsonText: string): Promise<EncodedSnapshot> {
  const json = textEncoder.encode(jsonText);
  const payload =
    typeof CompressionStream === 'undefined'
      ? json
      : await pipeThrough(json, new CompressionStream('gzip'));
  return { payload, jsonBytes: json.byteLength };
}

export async function decodeSnapshot(bytes: Uint8Array): Promise<BackupFile> {
  let json = bytes;
  if (bytes[0] === GZIP_MAGIC[0] && bytes[1] === GZIP_MAGIC[1]) {
    if (typeof DecompressionStream === 'undefined') {
      throw new SyncPayloadError('Update this browser to read compressed sync snapshots.');
    }
    try {
      json = await pipeThrough(bytes, new DecompressionStream('gzip'), SNAPSHOT_MAX_INFLATED_BYTES);
    } catch {
      throw new SyncPayloadError('The relay returned an unreadable sync snapshot.');
    }
  }

  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(json);
  } catch {
    throw new SyncPayloadError('The relay returned an unreadable sync snapshot.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new SyncPayloadError('The relay returned invalid sync data.');
  }
  if (typeof parsed === 'object' && parsed !== null && isPreV22Backup(parsed as BackupFile)) {
    throw new SyncPayloadError(PRE_V22_BACKUP_MESSAGE);
  }
  if (!validateBackup(parsed)) {
    throw new SyncPayloadError('The relay returned an invalid Lacuna snapshot.');
  }
  return parsed;
}

async function pipeThrough(
  bytes: Uint8Array,
  stream: TransformStream<BufferSource, Uint8Array>,
  maxBytes = Infinity,
): Promise<Uint8Array> {
  const writer = stream.writable.getWriter();
  // Write and close without awaiting: the readable side must be drained
  // concurrently or backpressure stalls the writer on large inputs.
  writer.write(bytes as BufferSource).catch(() => undefined);
  writer.close().catch(() => undefined);
  const reader = stream.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw new SyncPayloadError('This sync snapshot is too large to open.');
    }
    chunks.push(value);
  }
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return result;
}

export function guardSnapshotSize(
  snapshot: BackupFile,
  transportBytes: number,
  plaintextBytes: number,
  limitBytes = SYNC_PLATFORM_BODY_LIMIT_BYTES,
): void {
  if (transportBytes > limitBytes) {
    assertSnapshotSize(snapshot, transportBytes, plaintextBytes, limitBytes);
  }
}

export function assertSnapshotSize(
  snapshot: BackupFile,
  transportBytes: number,
  plaintextBytes: number,
  limitBytes = SYNC_PLATFORM_BODY_LIMIT_BYTES,
): SnapshotSizeReport {
  const report: SnapshotSizeReport = {
    plaintextBytes,
    transportBytes,
    limitBytes,
    courseNames: courseContributors(snapshot),
  };
  if (transportBytes > limitBytes) throw new SyncSnapshotTooLargeError(report);
  return report;
}

/** Compare snapshots as state, not as export timestamps or object-key order. */
export function snapshotsEquivalent(left: BackupFile, right: BackupFile): boolean {
  const leftComparable = comparableSnapshot(left);
  const rightComparable = comparableSnapshot(right);
  // Any top-level collection length difference rules out equivalence in O(1).
  for (const key of Object.keys(leftComparable)) {
    const lv = leftComparable[key];
    const rv = rightComparable[key];
    if (Array.isArray(lv) || Array.isArray(rv)) {
      if (!Array.isArray(lv) || !Array.isArray(rv) || lv.length !== rv.length) return false;
    }
  }
  if (sameOrderedValue(leftComparable, rightComparable)) return true;
  return canonicalJson(leftComparable) === canonicalJson(rightComparable);
}

function sameOrderedValue(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (left === null || right === null || typeof left !== 'object' || typeof right !== 'object') {
    return false;
  }
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    for (let i = 0; i < left.length; i += 1) {
      if (!sameOrderedValue(left[i], right[i])) return false;
    }
    return true;
  }
  const a = left as Record<string, unknown>;
  const b = right as Record<string, unknown>;
  let aCount = 0;
  for (const key in a) {
    if (!Object.hasOwn(a, key) || a[key] === undefined) continue;
    aCount += 1;
    if (!Object.hasOwn(b, key) || b[key] === undefined) return false;
    if (!sameOrderedValue(a[key], b[key])) return false;
  }
  let bCount = 0;
  for (const key in b) {
    if (Object.hasOwn(b, key) && b[key] !== undefined) bCount += 1;
  }
  return aCount === bCount;
}

const OPTIONAL_COLLECTIONS = [
  'reviewHistory',
  'schedulingUnits',
  'coursePerformance',
  'schedulingPerformance',
  'courses',
  'lessons',
  'notes',
  'lessonCards',
  'lessonCardExposures',
  'lessonCompletions',
  'practiceNodes',
  'practiceMilestones',
  'courseAssessments',
  'revisionPlans',
  'sequences',
  'occlusions',
  'tombstones',
  'concepts',
  'questions',
  'questionConcepts',
  'questionAttempts',
  'questionSets',
  'questionSetAttempts',
  'agentMemories',
] as const;

function comparableSnapshot(snapshot: BackupFile): Record<string, unknown> {
  const result: Record<string, unknown> = { ...snapshot, exportedAt: 0 };
  for (const key of OPTIONAL_COLLECTIONS) {
    if (result[key] === undefined) result[key] = [];
  }
  return result;
}

function formatSnapshotSizeError(report: SnapshotSizeReport): string {
  const size = formatBytes(report.transportBytes);
  const limit = formatBytes(report.limitBytes);
  const names =
    report.courseNames.length > 0 ? ` Reduce content in: ${report.courseNames.join(', ')}.` : '';
  return `This sync snapshot is ${size}, above the ${limit} limit.${names}`;
}

function formatBytes(bytes: number): string {
  return `${(bytes / 1_000_000).toFixed(2)} MB`;
}

interface Contribution {
  id: string;
  name: string;
  bytes: number;
}

function courseContributors(snapshot: BackupFile): string[] {
  const courses = snapshot.courses ?? [];
  const contributions = new Map<string, Contribution>(
    courses.map((course) => [course.id, { id: course.id, name: course.name, bytes: 0 }]),
  );
  let unassignedBytes = 0;

  const add = (value: unknown, courseId: string | undefined): void => {
    const bytes = jsonBytes(value);
    const contribution = courseId ? contributions.get(courseId) : undefined;
    if (contribution) contribution.bytes += bytes;
    else unassignedBytes += bytes;
  };

  const lessons = snapshot.lessons ?? [];
  const lessonCourse = new Map(lessons.map((lesson) => [lesson.id, lesson.courseId]));
  const units = snapshot.schedulingUnits ?? [];
  const unitCourse = new Map(
    units.flatMap((unit) => (unit.courseId ? [[unit.id, unit.courseId] as const] : [])),
  );
  const cardCourse = (card: Pick<Card, 'courseId' | 'schedulingUnitId'>): string | undefined =>
    card.courseId ?? unitCourse.get(card.schedulingUnitId);

  for (const course of courses) add(course, course.id);
  for (const lesson of lessons) add(lesson, lesson.courseId);
  for (const note of snapshot.notes ?? []) add(note, lessonCourse.get(note.lessonId));
  for (const link of snapshot.lessonCards ?? []) add(link, lessonCourse.get(link.lessonId));
  for (const exposure of snapshot.lessonCardExposures ?? []) {
    add(exposure, lessonCourse.get(exposure.lessonId));
  }
  for (const completion of snapshot.lessonCompletions ?? []) {
    add(completion, lessonCourse.get(completion.lessonId));
  }

  const cards = snapshot.cards ?? [];
  const cardById = new Map(cards.map((card) => [card.id, card]));
  for (const card of cards) add(card, cardCourse(card));
  for (const review of snapshot.reviewHistory ?? []) {
    add(
      review,
      cardCourse(cardById.get(review.cardId) ?? { courseId: undefined, schedulingUnitId: '' }),
    );
  }
  for (const session of snapshot.sessionHistory ?? []) {
    add(session, sessionCourse(session, unitCourse, contributions));
  }

  for (const node of snapshot.practiceNodes ?? []) add(node, node.courseId);
  for (const milestone of snapshot.practiceMilestones ?? []) add(milestone, milestone.courseId);
  for (const assessment of snapshot.courseAssessments ?? []) add(assessment, assessment.courseId);
  for (const plan of snapshot.revisionPlans ?? []) add(plan, plan.courseId);
  for (const sequence of snapshot.sequences ?? []) add(sequence, sequence.courseId);
  for (const occlusion of snapshot.occlusions ?? []) add(occlusion, occlusion.courseId);
  for (const unit of units) add(unit, unit.courseId ?? undefined);
  for (const row of snapshot.coursePerformance ?? []) add(row, row.courseId);
  for (const row of snapshot.schedulingPerformance ?? []) add(row, row.courseId);
  for (const concept of snapshot.concepts ?? []) add(concept, concept.courseId ?? undefined);
  for (const question of snapshot.questions ?? []) add(question, question.courseId);
  for (const set of snapshot.questionConcepts ?? []) add(set, set.courseId);
  for (const attempt of snapshot.questionAttempts ?? []) add(attempt, attempt.courseId);
  for (const set of snapshot.questionSets ?? []) add(set, set.courseId);
  for (const attempt of snapshot.questionSetAttempts ?? []) add(attempt, attempt.courseId);
  for (const memory of snapshot.agentMemories ?? []) add(memory, memory.courseId ?? undefined);

  const assetOwners = assetOwnerMap(snapshot, lessonCourse, cardCourse);
  for (const asset of snapshot.assets ?? []) {
    const owners = assetOwners.get(asset.hash.toLowerCase());
    if (!owners || owners.size === 0) {
      unassignedBytes += jsonBytes(asset);
      continue;
    }
    const bytes = jsonBytes(asset);
    for (const courseId of owners) {
      const contribution = contributions.get(courseId);
      if (contribution) contribution.bytes += bytes;
    }
  }

  const names = [...contributions.values()]
    .filter((contribution) => contribution.bytes > 0)
    .sort((a, b) => b.bytes - a.bytes || a.name.localeCompare(b.name))
    .map((contribution) => contribution.name);
  if (unassignedBytes > 0) names.push('other local data');
  return names;
}

function sessionCourse(
  session: SessionHistoryEntry,
  unitCourse: Map<string, string>,
  contributions: Map<string, Contribution>,
): string | undefined {
  if (session.courseId && contributions.has(session.courseId)) return session.courseId;
  if (session.schedulingUnitId) return unitCourse.get(session.schedulingUnitId);
  return unitCourse.get(session.deckId);
}

function assetOwnerMap(
  snapshot: BackupFile,
  lessonCourse: Map<string, string>,
  cardCourse: (card: Pick<Card, 'courseId' | 'schedulingUnitId'>) => string | undefined,
): Map<string, Set<string>> {
  const owners = new Map<string, Set<string>>();
  const addReferences = (markdown: string, courseId: string | undefined): void => {
    if (!courseId) return;
    ASSET_RE.lastIndex = 0;
    for (const match of markdown.matchAll(ASSET_RE)) {
      const set = owners.get(match[1].toLowerCase()) ?? new Set<string>();
      set.add(courseId);
      owners.set(match[1].toLowerCase(), set);
    }
  };
  for (const card of snapshot.cards ?? [])
    addReferences(`${card.front}\n${card.back}`, cardCourse(card));
  for (const note of snapshot.notes ?? [])
    addReferences(note.content, lessonCourse.get(note.lessonId));
  for (const occlusion of snapshot.occlusions ?? []) {
    const set = owners.get(occlusion.assetHash.toLowerCase()) ?? new Set<string>();
    set.add(occlusion.courseId);
    owners.set(occlusion.assetHash.toLowerCase(), set);
  }
  const addNestedReferences = (value: unknown, courseId: string): void => {
    if (typeof value === 'string') {
      addReferences(value, courseId);
      return;
    }
    if (value === null || typeof value !== 'object') return;
    if (Array.isArray(value)) value.forEach((entry) => addNestedReferences(entry, courseId));
    else {
      Object.values(value as Record<string, unknown>).forEach((entry) =>
        addNestedReferences(entry, courseId),
      );
    }
  };
  for (const question of snapshot.questions ?? []) addNestedReferences(question, question.courseId);
  for (const attempt of snapshot.questionAttempts ?? [])
    addNestedReferences(attempt, attempt.courseId);
  for (const set of snapshot.questionSets ?? []) addNestedReferences(set, set.courseId);
  return owners;
}

function jsonBytes(value: unknown): number {
  return textEncoder.encode(JSON.stringify(value) ?? '').byteLength;
}

function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) {
    // Serialise each element once, then sort on the precomputed key. Sorting
    // inside the comparator would re-serialise both operands for every one of
    // the n log n comparisons. A plain code-unit comparison also keeps the
    // canonical form stable across locales, unlike localeCompare.
    return value
      .map((entry) => {
        const sorted = sortKeys(entry);
        return { sorted, key: JSON.stringify(sorted) ?? '' };
      })
      .sort((left, right) => (left.key < right.key ? -1 : left.key > right.key ? 1 : 0))
      .map((entry) => entry.sorted);
  }
  const record = value as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(record).sort()) {
    const entry = record[key];
    if (entry !== undefined) sorted[key] = sortKeys(entry);
  }
  return sorted;
}
