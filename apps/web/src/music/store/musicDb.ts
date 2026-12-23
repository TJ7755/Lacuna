import Dexie, { type Table } from 'dexie';
import { rAtExam } from '@lacuna/core/fsrs/forwardSim';
import { applyReview, makeEngine, modelOf, type SchedulingMemory } from '@lacuna/core/fsrs/fsrs';
import {
  DEFAULT_REQUEST_RETENTION,
  MS_PER_DAY,
  clampRequestRetention,
  defaultFsrsParameters,
} from '@lacuna/core/fsrs/params';
import type { FsrsCardState, Grade } from '@lacuna/core/db/types';
import { MUSIC_SKILLS, MUSIC_SKILLS_BY_ID, type MusicModuleId } from './musicCourse';

export interface MusicSkillState extends SchedulingMemory {
  id: string;
  moduleId: MusicModuleId;
}

interface MusicReviewLog {
  id?: number;
  skillId: string;
  moduleId: MusicModuleId;
  grade: Grade;
  timestamp: number;
  durationMs: number;
  retrievabilityAtReview: number | null;
}

interface SprintScore {
  score: number;
  answered: number;
  correctCount: number;
  achievedAt: number;
}

export interface MusicHighScore {
  rounds?: (SprintScore | { score: number; achievedAt: number; legacyAccuracy: number })[];
  key: string;
  moduleId: MusicModuleId;
  variant: string;
  score: number;
  accuracy: number;
  achievedAt: number;
}

export interface MusicCourseSettings {
  id: 'singleton';
  examDate: number | null;
  requestRetention: number;
  dailyNewLimit: number;
}

export interface ModuleProgressSummary {
  readonly moduleId: MusicModuleId;
  readonly total: number;
  readonly reviewed: number;
  readonly due: number;
  readonly newCount: number;
  readonly mastered: number;
  readonly masteryRatio: number;
}

export interface MusicOverviewStats {
  readonly totalSkills: number;
  readonly reviewedSkills: number;
  readonly dueTotal: number;
  readonly masteredTotal: number;
  readonly reviewedToday: number;
  readonly streak: number;
}

export interface MusicBackupPayload {
  readonly version: 1;
  readonly exportedAt: number;
  readonly settings: MusicCourseSettings;
  readonly skills: MusicSkillState[];
  readonly reviews: MusicReviewLog[];
  readonly highScores: MusicHighScore[];
}

class LacunaMusicDatabase extends Dexie {
  skills!: Table<MusicSkillState, string>;
  reviews!: Table<MusicReviewLog, number>;
  highScores!: Table<MusicHighScore, string>;
  settings!: Table<MusicCourseSettings, string>;

  constructor(name = 'lacuna-music-v1') {
    super(name);
    this.version(1).stores({
      skills: 'id, moduleId, due, state',
      reviews: '++id, skillId, moduleId, timestamp',
      highScores: 'key, moduleId, score',
      settings: 'id',
    });
    this.version(2)
      .stores({})
      .upgrade((tx) => mergeKeyScores(tx.table('highScores')));
  }
}

export const musicDb = new LacunaMusicDatabase();

export function createMusicDbForTests(name: string): LacunaMusicDatabase {
  return new LacunaMusicDatabase(name);
}

function freshSkillMemory(id: string, moduleId: MusicModuleId): MusicSkillState {
  return {
    id,
    moduleId,
    due: null,
    stability: null,
    stabilityFast: null,
    difficulty: null,
    lastReviewed: null,
    scheduledDays: 0,
    learningSteps: 0,
    reps: 0,
    lapses: 0,
    state: 0 as FsrsCardState,
  };
}

export async function getCourseSettings(
  db: LacunaMusicDatabase = musicDb,
): Promise<MusicCourseSettings> {
  const existing = await db.settings.get('singleton');
  if (existing) return existing;
  return {
    id: 'singleton',
    examDate: null,
    requestRetention: DEFAULT_REQUEST_RETENTION,
    dailyNewLimit: 20,
  };
}

export async function updateCourseSettings(
  patch: Partial<Omit<MusicCourseSettings, 'id'>>,
  db: LacunaMusicDatabase = musicDb,
): Promise<MusicCourseSettings> {
  const current = await getCourseSettings(db);
  const next: MusicCourseSettings = {
    ...current,
    ...patch,
    id: 'singleton',
    requestRetention: clampRequestRetention(patch.requestRetention ?? current.requestRetention),
  };
  await db.settings.put(next);
  return next;
}

export async function recordSkillReview(
  skillId: string,
  grade: Grade,
  durationMs: number,
  now = Date.now(),
  db: LacunaMusicDatabase = musicDb,
): Promise<MusicSkillState> {
  const spec = MUSIC_SKILLS_BY_ID.get(skillId);
  const moduleId = spec?.moduleId ?? 'terms';
  const settings = await getCourseSettings(db);
  const params = {
    ...defaultFsrsParameters(),
    requestRetention: settings.requestRetention,
  };
  const engine = makeEngine(params);
  const current = (await db.skills.get(skillId)) ?? freshSkillMemory(skillId, moduleId);
  const result = applyReview(engine, current, grade, now);

  const updated: MusicSkillState = {
    id: skillId,
    moduleId,
    ...result.memory,
  };

  await db.transaction('rw', db.skills, db.reviews, async () => {
    await db.skills.put(updated);
    await db.reviews.add({
      skillId,
      moduleId,
      grade,
      timestamp: now,
      durationMs,
      retrievabilityAtReview: result.retrievabilityAtReview,
    });
  });

  return updated;
}

export async function selectNextDueSkill(
  options: {
    moduleId?: MusicModuleId;
    now?: number;
    excludeId?: string;
    matches?: (id: string) => boolean;
  } = {},
  db: LacunaMusicDatabase = musicDb,
): Promise<{ skillId: string; moduleId: MusicModuleId; isNew: boolean } | null> {
  const now = options.now ?? Date.now();
  const candidates = MUSIC_SKILLS.filter(
    (s) =>
      (!options.moduleId || s.moduleId === options.moduleId) &&
      (!options.matches || options.matches(s.id)),
  );
  if (candidates.length === 0) return null;

  const stored = await db.skills.toArray();
  const byId = new Map(stored.map((s) => [s.id, s]));

  // 1. Most overdue reviewed skill first.
  const due: MusicSkillState[] = [];
  const unseen: { id: string; moduleId: MusicModuleId }[] = [];

  for (const spec of candidates) {
    if (spec.id === options.excludeId) continue;
    const state = byId.get(spec.id);
    if (!state || state.state === 0 || state.reps === 0) {
      unseen.push({ id: spec.id, moduleId: spec.moduleId });
    } else if (state.due !== null && state.due <= now) {
      due.push(state);
    }
  }

  if (due.length > 0) {
    due.sort((a, b) => (a.due ?? 0) - (b.due ?? 0));
    const pick = due[0]!;
    return { skillId: pick.id, moduleId: pick.moduleId, isNew: false };
  }

  // 2. Otherwise introduce a new skill.
  if (unseen.length > 0) {
    const pick = unseen[0]!;
    return { skillId: pick.id, moduleId: pick.moduleId, isNew: true };
  }

  // 3. Nothing due & nothing new: return soonest-due skill for extra practice.
  const soonest = candidates
    .map((c) => byId.get(c.id))
    .filter((s): s is MusicSkillState => s !== undefined && s.id !== options.excludeId)
    .sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity))[0];

  if (!soonest) return null;
  return { skillId: soonest.id, moduleId: soonest.moduleId, isNew: false };
}

export async function getAllModuleProgress(
  now = Date.now(),
  db: LacunaMusicDatabase = musicDb,
): Promise<Map<MusicModuleId, ModuleProgressSummary>> {
  const stored = await db.skills.toArray();
  const byId = new Map(stored.map((s) => [s.id, s]));

  const grouped = new Map<MusicModuleId, ModuleProgressSummary>();
  const buckets = new Map<
    MusicModuleId,
    { total: number; reviewed: number; due: number; newCount: number; mastered: number }
  >();

  for (const spec of MUSIC_SKILLS) {
    let b = buckets.get(spec.moduleId);
    if (!b) {
      b = { total: 0, reviewed: 0, due: 0, newCount: 0, mastered: 0 };
      buckets.set(spec.moduleId, b);
    }
    b.total += 1;
    const s = byId.get(spec.id);
    if (!s || s.reps === 0) {
      b.newCount += 1;
    } else {
      b.reviewed += 1;
      if (s.due !== null && s.due <= now) b.due += 1;
      if ((s.stability ?? 0) >= 7 && s.state === 2) b.mastered += 1;
    }
  }

  for (const [moduleId, b] of buckets) {
    grouped.set(moduleId, {
      moduleId,
      ...b,
      masteryRatio: b.total > 0 ? b.mastered / b.total : 0,
    });
  }
  return grouped;
}

export interface SkillStanding {
  /** The chance of getting it right now, 0 before the first answer. */
  readonly recall: number;
  readonly tone: 'due' | 'done' | 'rest';
}

/** How every skill stands now. Done means answered correctly today and not due again yet. */
export async function getSkillStandings(
  now = Date.now(),
  db: LacunaMusicDatabase = musicDb,
): Promise<Map<string, SkillStanding>> {
  const [stored, reviews] = await Promise.all([
    db.skills.toArray(),
    db.reviews
      .where('timestamp')
      .aboveOrEqual(new Date(now).setHours(0, 0, 0, 0))
      .toArray(),
  ]);
  const correctToday = new Set<string>();
  for (const review of reviews.sort((a, b) => a.timestamp - b.timestamp)) {
    if (review.grade >= 3) correctToday.add(review.skillId);
    else correctToday.delete(review.skillId);
  }
  const model = modelOf(defaultFsrsParameters());
  const byId = new Map(stored.map((skill) => [skill.id, skill]));
  return new Map(
    MUSIC_SKILLS.map(({ id }) => {
      const skill = byId.get(id);
      const seen = skill && skill.reps > 0;
      const due = seen && skill.due !== null && skill.due <= now;
      return [
        id,
        {
          recall: seen ? (rAtExam(skill, now, now, model) ?? 0) : 0,
          tone: due ? 'due' : correctToday.has(id) ? 'done' : 'rest',
        },
      ];
    }),
  );
}

function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export async function getOverviewStats(
  now = Date.now(),
  db: LacunaMusicDatabase = musicDb,
): Promise<MusicOverviewStats> {
  const [progressMap, reviews] = await Promise.all([
    getAllModuleProgress(now, db),
    db.reviews.toArray(),
  ]);

  let totalSkills = 0;
  let reviewedSkills = 0;
  let dueTotal = 0;
  let masteredTotal = 0;
  for (const p of progressMap.values()) {
    totalSkills += p.total;
    reviewedSkills += p.reviewed;
    dueTotal += p.due;
    masteredTotal += p.mastered;
  }

  const today = dayKey(now);
  const reviewedToday = reviews.filter((r) => dayKey(r.timestamp) === today).length;
  const activeDays = new Set(reviews.map((r) => dayKey(r.timestamp)));

  let streak = 0;
  let cursor = now;
  while (activeDays.has(dayKey(cursor))) {
    streak += 1;
    cursor -= MS_PER_DAY;
  }

  return {
    totalSkills,
    reviewedSkills,
    dueTotal,
    masteredTotal,
    reviewedToday,
    streak,
  };
}

type RankedRound = NonNullable<MusicHighScore['rounds']>[number];

function pastRounds(row: MusicHighScore): RankedRound[] {
  // Earlier personal bests stored only a percentage. Leave the counts unknown.
  return (
    row.rounds ?? [{ score: row.score, achievedAt: row.achievedAt, legacyAccuracy: row.accuracy }]
  );
}

function leaderboard(
  moduleId: MusicModuleId,
  variant: string,
  entries: RankedRound[],
): MusicHighScore {
  const rounds = entries
    .sort((a, b) => b.score - a.score || a.achievedAt - b.achievedAt)
    .slice(0, 10);
  const best = rounds[0]!;
  return {
    key: moduleId + ':' + variant,
    moduleId,
    variant,
    rounds,
    score: best.score,
    accuracy:
      'legacyAccuracy' in best
        ? best.legacyAccuracy
        : best.answered
          ? best.correctCount / best.answered
          : 0,
    achievedAt: best.achievedAt,
  };
}

async function mergeKeyScores(table: Table<MusicHighScore, string>) {
  const rows = await table.where('moduleId').equals('key-signatures').toArray();
  for (const task of ['Write', 'Name']) {
    const old = rows.filter((row) =>
      ['both', 'major', 'minor'].some((mode) => row.variant === task + ' · ' + mode),
    );
    if (!old.length) continue;
    const current = rows.find((row) => row.variant === task);
    const rounds = old.flatMap(pastRounds);
    if (current) rounds.push(...pastRounds(current));
    await table.put(leaderboard('key-signatures', task, rounds));
    await table.bulkDelete(old.map((row) => row.key));
  }
}

export async function recordSprintScore(
  moduleId: MusicModuleId,
  variant: string,
  round: SprintScore,
  db: LacunaMusicDatabase = musicDb,
) {
  const key = moduleId + ':' + variant;
  return db.transaction('rw', db.highScores, async () => {
    const previous = await db.highScores.get(key);
    const prior = previous ? pastRounds(previous) : [];
    await db.highScores.put(leaderboard(moduleId, variant, [...prior, round]));
    return round.score > Math.max(0, previous?.score ?? 0);
  });
}

export async function clearSprintScores(moduleId: MusicModuleId) {
  await musicDb.highScores.where('moduleId').equals(moduleId).delete();
}

export async function getHighScores(
  moduleId?: MusicModuleId,
  db: LacunaMusicDatabase = musicDb,
): Promise<MusicHighScore[]> {
  const rows = moduleId
    ? await db.highScores.where('moduleId').equals(moduleId).toArray()
    : await db.highScores.toArray();
  return rows.sort((a, b) => b.score - a.score);
}

export async function exportMusicBackup(
  db: LacunaMusicDatabase = musicDb,
): Promise<MusicBackupPayload> {
  const [settings, skills, reviews, highScores] = await Promise.all([
    getCourseSettings(db),
    db.skills.toArray(),
    db.reviews.toArray(),
    db.highScores.toArray(),
  ]);
  return {
    version: 1,
    exportedAt: Date.now(),
    settings,
    skills,
    reviews,
    highScores,
  };
}

export async function importMusicBackup(
  payload: MusicBackupPayload,
  db: LacunaMusicDatabase = musicDb,
): Promise<void> {
  if (payload.version !== 1) {
    throw new Error('Unsupported Lacuna Music backup format.');
  }
  await db.transaction('rw', db.settings, db.skills, db.reviews, db.highScores, async () => {
    await db.settings.clear();
    await db.skills.clear();
    await db.reviews.clear();
    await db.highScores.clear();
    await db.settings.put(payload.settings);
    if (payload.skills.length) await db.skills.bulkPut(payload.skills);
    if (payload.reviews.length) await db.reviews.bulkPut(payload.reviews);
    if (payload.highScores.length) await db.highScores.bulkPut(payload.highScores);
    await mergeKeyScores(db.highScores);
  });
}
