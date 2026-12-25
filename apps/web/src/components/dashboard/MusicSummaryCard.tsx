import { useEffect, useState } from 'react';
import { AppLink } from '../ui/AppLink';
import { MiniRing } from '../ui/MiniRing';
import { SectionCard } from '../ui/SectionCard';
import { buttonClassName } from '../ui/buttonStyles';
import { ChevronRightIcon, FlameIcon, MusicIcon } from '../ui/icons';
import type { MusicSummarySnapshot } from '../../music/store/musicDb';
import { calendarDaysUntil } from '../../utils/datetime';

const MUSIC_DB_NAME = 'lacuna-music-v1';

async function hasMusicDatabase(): Promise<boolean> {
  if (typeof indexedDB === 'undefined' || typeof indexedDB.databases !== 'function') return true;
  try {
    const databases = await indexedDB.databases();
    return databases.some((entry) => entry.name === MUSIC_DB_NAME);
  } catch {
    return true;
  }
}

function useMusicSnapshot(variant: 'today' | 'progress'): MusicSummarySnapshot | null {
  const [snapshot, setSnapshot] = useState<MusicSummarySnapshot | null>(null);

  useEffect(() => {
    if (typeof indexedDB === 'undefined') return;
    let cancelled = false;
    void (async () => {
      // On Today the card stays hidden until the learner has used Music. Avoid
      // downloading the Music database chunk when no Music database exists yet.
      if (variant === 'today' && !(await hasMusicDatabase())) return;
      const { getMusicSummarySnapshot } = await import('../../music/store/musicDb');
      const nextSnapshot = await getMusicSummarySnapshot();
      if (!cancelled) setSnapshot(nextSnapshot);
    })().catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [variant]);

  return snapshot;
}

/** Compact Lacuna-native Music FSRS summary shown on Today (Dashboard) and Progress (Analytics). */
export function MusicSummaryCard({ variant = 'today' }: { variant?: 'today' | 'progress' }) {
  const snapshot = useMusicSnapshot(variant);
  if (!snapshot) return null;

  const { stats, settings } = snapshot;
  // On Today, keep the dashboard calm until the learner has either reviewed a Music skill or set a Music exam date.
  if (variant === 'today' && stats.reviewedSkills === 0 && !settings.examDate) {
    return null;
  }

  const mastery = stats.totalSkills > 0 ? stats.masteredTotal / stats.totalSkills : 0;
  const daysToExam =
    settings.examDate && settings.examDate > Date.now()
      ? calendarDaysUntil(settings.examDate, Date.now())
      : null;

  return (
    <SectionCard compact className="flex flex-wrap items-center justify-between gap-4">
      <div className="flex min-w-0 items-center gap-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-accent-soft text-accent-ink">
          <MusicIcon width={20} height={20} />
        </span>
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-base font-medium text-ink">Cambridge IGCSE Music</h2>
            {stats.dueTotal > 0 && (
              <span className="rounded-full bg-accent-soft px-2 py-0.5 font-mono text-[11px] font-semibold text-accent-ink">
                {stats.dueTotal} due
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-ink-soft">
            <span>
              {stats.masteredTotal} / {stats.totalSkills} skills mastered
            </span>
            <span>·</span>
            <span>{stats.reviewedToday} reviewed today</span>
            {stats.streak > 0 && (
              <>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <FlameIcon width={12} height={12} /> {stats.streak}d streak
                </span>
              </>
            )}
            {daysToExam !== null && (
              <>
                <span>·</span>
                <span>{daysToExam}d to exam</span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <MiniRing value={mastery} size={28} strokeWidth={3} />
        <AppLink to="/music" className={buttonClassName('secondary', 'sm')}>
          {stats.dueTotal > 0 ? 'Practise Music' : 'Open Music'}
          <ChevronRightIcon width={15} height={15} />
        </AppLink>
      </div>
    </SectionCard>
  );
}
