import type { CSSProperties } from 'react';
import { SUBJECT_HUES } from '../../components/public/subjects';

/** The app's own Progress page, small: courses down the side and one bar for each card. */
const COURSES: [string, number, string][] = [
  ['Biology', 8, SUBJECT_HUES.Biology!],
  ['Chemistry', 12, SUBJECT_HUES.Chemistry!],
  ['Physics', 5, SUBJECT_HUES.Physics!],
  ['History', 10, SUBJECT_HUES.History!],
  ['Religious Studies', 16, SUBJECT_HUES['Religious Studies']!],
];
const LESSONS: [string, number, number, number][] = [
  ['Cells', 17, 0.97, 0],
  ['Enzymes', 14, 0.93, 0],
  ['Transport', 19, 0.9, 2],
  ['Respiration', 15, 0.86, 3],
  ['Inheritance', 18, 0.78, 4],
];
const tall = (i: number, n: number, top: number) => top - 0.62 * top * (i / n) ** 1.7;
const BARS = LESSONS.reduce((n, l) => n + l[1], 0);
export function MiniApp() {
  let k = 0;
  return (
    <div className="download-mini" style={{ '--hue': SUBJECT_HUES.Biology } as CSSProperties}>
      <div className="download-list">
        <b>Today</b>
        {COURSES.map(([name, due, hue], c) => (
          <div key={name} data-on={!c || undefined}>
            <span>
              {name}
              <em>{due}</em>
            </span>
            <svg viewBox="0 0 60 13" preserveAspectRatio="none" aria-hidden="true">
              {[0, 1].map((late) => (
                <path
                  key={late}
                  style={{
                    fill: late ? `color-mix(in oklch, ${hue}, white var(--lift))` : 'var(--rest)',
                  }}
                  d={Array.from({ length: 60 }, (_, i) =>
                    Number(i >= 60 - due) === late
                      ? `M${i} 13v${-13 * tall(i, 60, 1 - c * 0.04)}h.7V13Z`
                      : '',
                  ).join('')}
                />
              ))}
            </svg>
          </div>
        ))}
      </div>
      <div className="download-page">
        <b>Biology</b>
        <div className="download-chart">
          {LESSONS.map(([name, n, top, due]) => (
            <div key={name} style={{ flexGrow: n }}>
              <span>
                {Array.from({ length: n }, (_, i) => (
                  <i
                    key={i}
                    data-due={i >= n - due || undefined}
                    style={
                      { height: `${tall(i, n, top) * 100}%`, '--at': k++ / BARS } as CSSProperties
                    }
                  />
                ))}
              </span>
              <em>{name}</em>
            </div>
          ))}
        </div>
        <strong>84% by exam day</strong>
      </div>
    </div>
  );
}
