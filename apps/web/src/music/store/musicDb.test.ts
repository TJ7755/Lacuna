import 'fake-indexeddb/auto';
import Dexie, { type DBCore, type Middleware } from 'dexie';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createMusicDbForTests,
  exportMusicBackup,
  getAllModuleProgress,
  getCourseSettings,
  getHighScores,
  getMusicAppSnapshot,
  getMusicSummarySnapshot,
  getOverviewStats,
  importMusicBackup,
  recordSprintScore,
  recordSkillReview,
  selectNextDueSkill,
  updateCourseSettings,
} from './musicDb';
import { MUSIC_SKILLS } from './musicCourse';

const openDbs: ReturnType<typeof createMusicDbForTests>[] = [];

function freshDb() {
  const db = createMusicDbForTests(`lacuna-music-test-${Math.random().toString(36).slice(2)}`);
  openDbs.push(db);
  return db;
}

function countedDb() {
  const counts = { requests: 0, transactions: 0 };
  const db = freshDb();
  const middleware: Middleware<DBCore> = {
    stack: 'dbcore',
    name: 'CountMusicReads',
    create(downCore) {
      return {
        ...downCore,
        transaction(stores, mode, options) {
          counts.transactions += 1;
          return downCore.transaction(stores, mode, options);
        },
        table(name) {
          const table = downCore.table(name);
          return {
            ...table,
            get(request) {
              counts.requests += 1;
              return table.get(request);
            },
            getMany(request) {
              counts.requests += 1;
              return table.getMany(request);
            },
            query(request) {
              counts.requests += 1;
              return table.query(request);
            },
          };
        },
      };
    },
  };
  db.use(middleware);
  return { db, counts };
}

afterEach(async () => {
  while (openDbs.length) {
    const db = openDbs.pop()!;
    await db.delete();
  }
});

describe('music FSRS-7 store', () => {
  it('combines old key filters on upgrade and backup import without losing the task best', async () => {
    const db = freshDb();
    const old = new Dexie(db.name);
    old.version(1).stores({
      highScores: 'key, moduleId, score',
      skills: 'id, moduleId, due, state',
      reviews: '++id, skillId, moduleId, timestamp',
      settings: 'id',
    });
    const row = (variant: string, score: number) => ({
      key: 'key-signatures:' + variant,
      moduleId: 'key-signatures' as const,
      variant,
      score,
      accuracy: 0.8,
      achievedAt: 2,
    });
    const previous = [
      row('Write · both', 80),
      row('Write · minor', 100),
      row('Write · major', 90),
      row('Name · both', 60),
    ];
    await old.table('highScores').bulkPut(previous);
    old.close();
    expect((await getHighScores('key-signatures', db)).map((r) => [r.variant, r.score])).toEqual([
      ['Write', 100],
      ['Name', 60],
    ]);
    const round = { score: 95, answered: 11, correctCount: 10, achievedAt: 3 };
    expect(await recordSprintScore('key-signatures', 'Write', round, db)).toBe(false);
    const backup = await exportMusicBackup(db);
    const restored = freshDb();
    await importMusicBackup(
      { ...backup, highScores: [...previous, { ...row('Write', 95), rounds: [round] }] },
      restored,
    );
    const rows = await getHighScores('key-signatures', restored);
    expect(rows).toEqual(await getHighScores('key-signatures', db));
    expect(rows[0]?.rounds?.map((r) => r.score)).toEqual([100, 95, 90, 80]);
    expect(rows[0]?.accuracy).toBe(0.8);
  });

  it('ranks the two listening boards separately and keeps first-try accuracy', async () => {
    const db = freshDb();
    for (const moduleId of ['orchestral', 'world'] as const) {
      for (let i = 0; i < 12; i++)
        await recordSprintScore(
          moduleId,
          'All instruments',
          {
            score: i * 5 + (moduleId === 'world' ? 5 : 0),
            answered: 4,
            correctCount: 3,
            achievedAt: i,
          },
          db,
        );
    }
    for (const moduleId of ['orchestral', 'world'] as const) {
      const scores = await getHighScores(moduleId, db);
      expect(scores).toHaveLength(1);
      expect(scores[0]?.rounds).toHaveLength(10);
      expect(scores[0]?.score).toBe(moduleId === 'world' ? 60 : 55);
      expect(scores[0]?.accuracy).toBe(0.75);
    }
  });

  it('retains ten dictation rounds per task, preferring earlier ties', async () => {
    const db = freshDb();
    for (let i = 0; i < 12; i++)
      await recordSprintScore(
        'dictation',
        'Pitch',
        { score: 5, answered: 1, correctCount: 0, achievedAt: i },
        db,
      );
    await recordSprintScore(
      'dictation',
      'Rhythm',
      { score: -5, answered: 0, correctCount: 0, achievedAt: 13 },
      db,
    );
    const scores = await getHighScores('dictation', db);
    expect(scores).toHaveLength(2);
    expect(scores[0]?.rounds?.map((r) => r.achievedAt)).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
    expect(scores[1]?.accuracy).toBe(0);
  });

  it('schedules reviews via FSRS-7 and surfaces overdue skills first', async () => {
    const db = freshDb();
    const now = Date.UTC(2026, 11, 14, 12, 0, 0);

    expect(MUSIC_SKILLS.length).toBeGreaterThan(300);
    const updated = await recordSkillReview('key:Eb-major', 3, 3500, now, db);
    expect(updated.reps).toBe(1);
    expect(updated.stability).toBeGreaterThan(0);
    expect(updated.due).toBeGreaterThan(now);

    const progress = await getAllModuleProgress(now, db);
    expect(progress.get('key-signatures')?.reviewed).toBe(1);

    // Jump past the scheduled due date and ensure the skill is surfaced as due.
    const future = (updated.due ?? now) + 60_000;
    const nextDue = await selectNextDueSkill({ moduleId: 'key-signatures', now: future }, db);
    expect(nextDue?.skillId).toBe('key:Eb-major');
    expect(nextDue?.isNew).toBe(false);

    const stats = await getOverviewStats(now, db);
    expect(stats.reviewedToday).toBe(1);
    expect(stats.streak).toBe(1);
  });

  it('keeps the chosen exercise filter even when another skill is overdue', async () => {
    const db = freshDb();
    const progress = await recordSkillReview('key:Eb-major', 1, 500, Date.now(), db);
    const next = await selectNextDueSkill(
      {
        moduleId: 'key-signatures',
        matches: (id) => id.endsWith('-minor'),
        now: progress.due! + 1,
      },
      db,
    );
    expect(next?.skillId).toMatch(/-minor$/);
  });

  it('loads the app snapshot in one transaction with a single skills read', async () => {
    const { db, counts } = countedDb();
    const now = Date.UTC(2026, 11, 14, 12, 0, 0);
    await updateCourseSettings({ examDate: now + 5 * 86_400_000, requestRetention: 0.85 }, db);
    await recordSkillReview('key:Eb-major', 3, 3500, now, db);
    await recordSprintScore(
      'note-reading',
      'Treble · Easier',
      { score: 80, answered: 8, correctCount: 7, achievedAt: now },
      db,
    );
    await recordSprintScore(
      'dictation',
      'Pitch',
      { score: 120, answered: 8, correctCount: 8, achievedAt: now + 1000 },
      db,
    );
    await db.open();
    counts.requests = 0;
    counts.transactions = 0;

    const snapshot = await getMusicAppSnapshot(now, db);

    expect(counts).toEqual({ requests: 4, transactions: 1 });
    expect(snapshot.settings).toEqual(await getCourseSettings(db));
    expect(snapshot.stats).toEqual(await getOverviewStats(now, db));
    expect(snapshot.progress).toEqual(await getAllModuleProgress(now, db));
    expect(snapshot.scores).toEqual(await getHighScores(undefined, db));
    expect(snapshot.scores.map((row) => row.score)).toEqual([120, 80]);
  });

  it('loads the dashboard summary in one transaction with settings defaults', async () => {
    const { db, counts } = countedDb();
    const now = Date.UTC(2026, 11, 14, 12, 0, 0);
    await recordSkillReview('key:Eb-major', 3, 3500, now, db);
    await db.open();
    counts.requests = 0;
    counts.transactions = 0;

    const snapshot = await getMusicSummarySnapshot(now, db);

    expect(counts).toEqual({ requests: 3, transactions: 1 });
    expect(snapshot).toEqual({
      settings: await getCourseSettings(db),
      stats: await getOverviewStats(now, db),
    });
  });

  it('persists high scores and supports full JSON backup/restore', async () => {
    const db = freshDb();
    await db.highScores.put({
      key: 'note-reading:Treble · Easier',
      moduleId: 'note-reading',
      variant: 'Treble · Easier',
      score: 120,
      accuracy: 0.92,
      achievedAt: 1,
    });
    expect(
      await recordSprintScore(
        'note-reading',
        'Treble · Easier',
        { score: 90, answered: 12, correctCount: 9, achievedAt: 2 },
        db,
      ),
    ).toBe(false);
    expect((await getHighScores('note-reading', db))[0]).toMatchObject({
      score: 120,
      accuracy: 0.92,
      rounds: [{ score: 120, legacyAccuracy: 0.92 }, { score: 90 }],
    });
    const backup = await exportMusicBackup(db);
    const db2 = freshDb();
    await importMusicBackup(backup, db2);
    expect((await getHighScores('note-reading', db2))[0]?.score).toBe(120);
  });
});
