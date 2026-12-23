import { useEffect, useState } from 'react';
import { AppLink } from '../ui/AppLink';
import { SectionCard } from '../ui/SectionCard';
import type { SkillStanding } from '../../music/store/musicDb';
import '../course/CardStrip.css';

/** Music on Progress, drawn as its skills in the way a course is drawn as its cards. */
export function MusicSummaryCard() {
  const [skills, setSkills] = useState<readonly SkillStanding[]>();
  useEffect(() => {
    if (typeof indexedDB === 'undefined') return;
    let cancelled = false;
    void import('../../music/store/musicDb')
      .then(({ getSkillStandings }) => getSkillStandings())
      .then((standings) => {
        if (!cancelled) setSkills([...standings.values()]);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);
  if (!skills) return null;

  const due = skills.filter((skill) => skill.tone === 'due').length;
  return (
    <SectionCard className="relative min-w-0 rounded-3xl bg-surface p-5 card-surface md:p-6">
      <div className="flex items-baseline justify-between gap-4">
        <h3 className="font-display text-lg font-semibold tracking-tight">
          <AppLink to="/music" className="after:absolute after:inset-0 after:rounded-3xl">
            Music
          </AppLink>
        </h3>
        {due > 0 && <span className="text-ink-soft">{due} due</span>}
      </div>
      <div
        className="card-strip mt-5"
        style={{ height: 48, gap: 0, ['--strip-hue' as string]: '#c8407a' }}
        aria-hidden="true"
      >
        {skills.map(({ tone, recall }, index) => (
          <i
            key={index}
            data-state={tone === 'rest' ? undefined : tone}
            style={{ transform: `scaleY(${Math.max(0.05, recall)})` }}
          />
        ))}
      </div>
    </SectionCard>
  );
}
