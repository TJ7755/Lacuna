import { useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { apart, type Mark } from '../../components/progress/chart';
import { useBars } from '../../components/progress/useBars';
import type { SkillStanding } from '../store/musicDb';
import type { SprintView } from './practiceFrame';

export interface SkillGroup {
  readonly name: string;
  readonly ids: readonly string[];
}

export interface SkillMapHandle {
  /** Where a bar stands on screen, or where the next bar of a round will. */
  spot: (target: { skill: string } | { score: number }) => DOMRect | null;
}

/** Music has no course colour of its own to choose, so its due bars are always this one. */
export const MUSIC_HUE = '#c8407a';
const POINTS = 10;
const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
export const points = (score: number) => `${String(score).replace('-', '−')} points`;
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** One bar is one skill, as tall as the chance of getting it right now. Pressing a topic keeps to it. */
export function SkillMap({
  ref,
  groups,
  standings,
  noun,
  topic,
  onTopic,
  sprint,
  multiplier,
}: {
  ref: Ref<SkillMapHandle>;
  groups: readonly SkillGroup[];
  standings: ReadonlyMap<string, SkillStanding>;
  noun: 'topic' | 'module';
  topic?: string;
  onTopic: (name: string) => void;
  sprint: SprintView | null;
  multiplier: number;
}) {
  const field = useRef<HTMLDivElement>(null);
  const marks = useRef<Mark[]>([]);
  const { canvas, show } = useBars(multiplier);
  const [over, setOver] = useState<string>();
  const total = groups.reduce((sum, group) => sum + group.ids.length, 0);
  // Module names are long, so more than a few would be cut short.
  const tagged = !sprint && groups.length <= (noun === 'module' ? 4 : 9);
  const pointed = over ?? topic;
  const about = groups.find((group) => group.name === pointed);

  const lay = (jump: boolean) => {
    const root = field.current;
    if (!root) return;
    const box = root.getBoundingClientRect();
    const list: Mark[] = [];
    if (sprint) {
      const best = Math.max(0, sprint.best) / POINTS;
      const got = Math.max(0, sprint.score) / POINTS;
      const count = Math.max(Math.ceil(best) + 5, Math.floor(got) + 1);
      const pitch = box.width / count;
      for (let i = 0; i < count; i++) {
        const done = Math.min(1, Math.max(0, got - i));
        const height = Math.max(3, box.height * (done || Math.min(1, Math.max(0, best - i))));
        list.push({
          key: `round${i}`,
          x: i * pitch,
          y: box.height - height,
          w: pitch - 2,
          h: height,
          tone: done ? 'done' : 'rest',
          hue: MUSIC_HUE,
        });
      }
    } else
      root.querySelectorAll('.skill-slot').forEach((slot, index) => {
        const ids = groups[index]!.ids;
        const place = slot.getBoundingClientRect();
        const pitch = Math.min(26, place.width / ids.length);
        ids.forEach((id, i) => {
          const { recall, tone } = standings.get(id) ?? { recall: 0, tone: 'rest' };
          const height = Math.max(3, place.height * recall);
          list.push({
            key: id,
            x: place.left - box.left + i * pitch,
            y: place.bottom - box.top - height,
            w: pitch - apart(pitch),
            h: height,
            tone,
            hue: MUSIC_HUE,
          });
        });
      });
    marks.current = list;
    show(list, !sprint && about ? new Set(about.ids) : undefined, jump);
  };
  const latest = useRef(lay);
  latest.current = lay;
  useLayoutEffect(() => latest.current(false), [groups, standings, sprint, about]);
  useEffect(() => {
    const sizes = new ResizeObserver(() => latest.current(true));
    sizes.observe(field.current!);
    return () => sizes.disconnect();
  }, []);

  useImperativeHandle(ref, () => ({
    spot(target) {
      const key =
        'skill' in target
          ? target.skill
          : `round${Math.floor(Math.max(0, target.score - 1) / POINTS)}`;
      const bar = marks.current.find((mark) => mark.key === key);
      const box = field.current?.getBoundingClientRect();
      return bar && box ? new DOMRect(box.left + bar.x, box.top + bar.y, bar.w, bar.h) : null;
    },
  }));

  return (
    <>
      <div
        ref={field}
        className="skillmap"
        data-tagged={tagged || undefined}
        style={{
          gridTemplateColumns: sprint
            ? '1fr'
            : groups
                .map(
                  ({ ids }) =>
                    `minmax(0, ${tagged ? Math.max(ids.length, total / groups.length / 1.6) : ids.length}fr)`,
                )
                .join(' '),
        }}
      >
        {!sprint &&
          groups.map(({ name }) => (
            <button
              key={name}
              type="button"
              data-press="none"
              aria-pressed={topic === name}
              aria-label={`Only ${name}`}
              onClick={() => onTopic(name)}
              onPointerEnter={() => setOver(name)}
              onPointerLeave={() => setOver(undefined)}
              onFocus={(event) => event.target.matches(':focus-visible') && setOver(name)}
              onBlur={() => setOver(undefined)}
            >
              <span className="skill-slot" />
              {tagged && (
                <span className="skill-tag">
                  {name.replace('saxophone', 'sax').replace(' in ', ' ')}
                </span>
              )}
            </button>
          ))}
        <canvas ref={canvas} aria-hidden="true" />
      </div>
      {!tagged && (
        <p className="skill-tell">
          {sprint ? (
            <>
              <span>
                {sprint.phase !== 'ready'
                  ? points(sprint.score)
                  : sprint.best > 0 && `Best ${sprint.best}`}
              </span>
              <span role="timer">{clock(sprint.secondsLeft)}</span>
            </>
          ) : (
            <span>
              {about
                ? `${about.name.replace(/^AoS \d+ /, '')}, ${plural(about.ids.length, 'skill')}`
                : `${plural(groups.length, noun)}, ${plural(total, 'skill')}`}
            </span>
          )}
        </p>
      )}
    </>
  );
}
