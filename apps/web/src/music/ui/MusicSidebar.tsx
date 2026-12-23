import { useEffect, useId, useRef, type ReactNode } from 'react';
import { m as motion } from 'motion/react';
import { AppLink } from '../../components/ui/AppLink';
import { ChevronLeftIcon } from '../../components/ui/icons';
import { scaledSpring } from '../../components/ui/motion';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import '../../components/course/CardStrip.css';
import '../../components/layout/TodaySidebar.css';
import { MUSIC_MODULES, MUSIC_SKILLS, type MusicModuleId } from '../store/musicCourse';
import type { SkillStanding } from '../store/musicDb';
import { MUSIC_HUE } from './SkillMap';

const GROUPS = [
  ['theory', 'Theory'],
  ['aural', 'Listening'],
  ['igcse', 'IGCSE'],
] as const;

/** The modules, each drawn as its skills, in the same list the courses use. */
export function MusicSidebar({
  place,
  standings,
  tools,
  drawer = false,
}: {
  place: MusicModuleId | 'today';
  standings: ReadonlyMap<string, SkillStanding>;
  tools: ReactNode;
  drawer?: boolean;
}) {
  const group = useId();
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  const due = (id?: MusicModuleId) =>
    MUSIC_SKILLS.filter(
      (skill) => (!id || skill.moduleId === id) && standings.get(skill.id)?.tone === 'due',
    ).length;
  const all = due();
  const started = [...standings.values()].some((standing) => standing.recall > 0);
  const list = useRef<HTMLDivElement>(null);
  useEffect(() => {
    list.current?.querySelector('[data-current]')?.scrollIntoView({ block: 'nearest' });
  }, [place]);
  const here = (
    <motion.span
      layoutId={`${group}-place`}
      className="today-place"
      style={{ borderRadius: 18 }}
      transition={scaledSpring(m, 380, 34)}
      aria-hidden="true"
    />
  );
  return (
    <nav
      aria-label="Music"
      className="today-sidebar music-sidebar"
      data-drawer={drawer || undefined}
    >
      <AppLink
        to="/music"
        className="today-row"
        data-current={place === 'today' || undefined}
        aria-current={place === 'today' ? 'page' : undefined}
        aria-label={all ? `Music, ${all} due` : 'Music'}
      >
        {place === 'today' && here}
        <h2>Music</h2>
        {started && <span>{all ? `${all} due` : 'Done'}</span>}
      </AppLink>
      <div ref={list} className="music-modules scroll-edge-fade">
        {GROUPS.map(([id, name]) => (
          <section key={id} aria-label={name}>
            <h3>{name}</h3>
            <ul>
              {MUSIC_MODULES.filter((module) => module.group === id).map((module) => {
                const current = place === module.id;
                const count = due(module.id);
                const skills = MUSIC_SKILLS.filter((skill) => skill.moduleId === module.id);
                return (
                  <li key={module.id} className="today-course" data-current={current || undefined}>
                    {current && here}
                    <AppLink
                      to={`/music/${module.id}`}
                      className="today-name"
                      aria-current={current ? 'page' : undefined}
                      aria-label={count ? `${module.title}, ${count} due` : module.title}
                    >
                      {module.title}
                    </AppLink>
                    <span />
                    <span aria-hidden="true">{count || null}</span>
                    <span
                      className="card-strip"
                      data-many={skills.length > 100 || undefined}
                      style={{
                        ['--strip-hue' as string]: MUSIC_HUE,
                        ['--strip-motion' as string]: m,
                      }}
                      aria-hidden="true"
                    >
                      {skills.map((skill) => {
                        const standing = standings.get(skill.id);
                        return (
                          <i
                            key={skill.id}
                            data-state={standing?.tone === 'rest' ? undefined : standing?.tone}
                            style={{
                              transform: `scaleY(${Math.max(0.12, standing?.recall ?? 0)})`,
                            }}
                          />
                        );
                      })}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <div className="music-foot">
        {tools}
        <AppLink to="/" className="today-add">
          <ChevronLeftIcon width={18} height={18} aria-hidden="true" />
          <span>Back to Lacuna</span>
        </AppLink>
      </div>
    </nav>
  );
}
