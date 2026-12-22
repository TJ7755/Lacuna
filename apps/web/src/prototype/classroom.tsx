// PROTOTYPE, throwaway. A pupil's side of a class: joining it, and choosing what the teacher sees. Nothing is sent.
import { useEffect, useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Toggle } from '../components/ui/Toggle';
import type { Course } from './data';
import { Head, Line, barsIn, stream, type PageKeys } from './side';

export interface Joined {
  code: string;
  course: string;
  name: string;
  share: boolean;
  sent?: string;
}
/** What a teacher would see from this pupil's work. Invented. */
const SHOWN: [string, string, number, number][] = [
  [
    'Explain how water moves into a plant cell placed in pure water.',
    'It moves in by osmosis because there is more water outside.',
    1,
    2,
  ],
  [
    'Why does an enzyme stop working when it gets too hot?',
    'It denatures and the active site changes shape.',
    2,
    2,
  ],
];
const tidyCode = (s: string) => {
  const x = s
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
  return x.length > 4 ? `${x.slice(0, 4)}-${x.slice(4)}` : x;
};
export const CLASS_CODE = /^[A-Z0-9]{4}-[A-Z0-9]{4}$/;

export function Classroom({
  joined,
  course,
  bars,
  start,
  onJoin,
  onLeave,
  onClose,
  keys,
  m,
}: {
  joined?: Joined;
  course: Course;
  bars: { k: string; tall: number; kind: string }[];
  start?: string;
  onJoin: (to: Joined) => void;
  onLeave: () => void;
  onClose: () => void;
  keys: PageKeys;
  m: number;
}) {
  const [code, setCode] = useState(tidyCode(start ?? '')),
    [name, setName] = useState(''),
    [leaving, leave] = useState(false),
    chart = useRef<HTMLDivElement>(null),
    stamp = useRef<HTMLSpanElement>(null),
    box = useRef<HTMLInputElement>(null);
  const whole = CLASS_CODE.test(code);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, []);
  const join = () => {
    if (whole) onJoin({ code, course: course.id, name: '', share: false });
  };
  // Today's work leaves the chart for the line that says it was sent.
  const send = () => {
    if (!joined) return;
    const el = stamp.current!,
      done = [...chart.current!.querySelectorAll('.fresh')],
      from = done.length
        ? done.map((b) => ({
            r: b.getBoundingClientRect(),
            colour: getComputedStyle(b).backgroundColor,
          }))
        : barsIn(chart.current).slice(-8);
    onJoin({
      ...joined,
      sent: new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
    });
    const to = el.getBoundingClientRect(),
      colour = getComputedStyle(el).color;
    stream(
      from,
      (i, n) => ({ r: new DOMRect(to.left + (120 * i) / n, to.bottom - 3, 120 / n, 2), colour }),
      m,
    );
  };
  keys.current = (k) => {
    if (leaving && k === 'Escape') leave(false);
    else if (k === ' ' && joined?.share) send();
    else return false;
    return true;
  };
  if (!joined)
    return (
      <>
        <Head
          acts={
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
          }
        >
          <span className="name">Join a class</span>
        </Head>
        <div className="study">
          <div className="words">
            <input
              ref={box}
              className="code"
              aria-label="Class code"
              placeholder="ABCD-1234"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              value={code}
              onChange={(e) => setCode(tidyCode(e.target.value))}
              onKeyDown={(e) => {
                if (e.key === 'Enter') join();
                else if (e.key === 'Escape') onClose();
                else return;
                e.preventDefault();
                e.stopPropagation();
              }}
            />
            <p className="hush">Ask your teacher for the code. Sharing progress is optional.</p>
          </div>
          <div className="last act">
            <Button
              variant="primary"
              size="lg"
              className="w-full max-w-md"
              disabled={!whole}
              onClick={join}
            >
              Join
            </Button>
          </div>
        </div>
      </>
    );
  const set = (to: Partial<Joined>) => onJoin({ ...joined, ...to });
  return (
    <>
      <Head
        acts={
          <Button variant="ghost" onClick={onClose}>
            Done
          </Button>
        }
      >
        <span className="name">Your {course.name} class</span>
      </Head>
      <div className="chart" ref={chart}>
        <span className="strip live" data-many={bars.length > 250 || undefined} aria-hidden="true">
          {bars.map((b) => (
            <i key={b.k} className={b.kind} style={{ transform: `scaleY(${b.tall})` }} />
          ))}
        </span>
      </div>
      <div className="sets-page">
        <div className="sets">
          <div className="group">
            <Line name="Your name">
              <input
                className="line"
                aria-label="The name your teacher knows you by"
                placeholder="Name in class"
                maxLength={80}
                disabled={joined.share}
                value={joined.share ? joined.name : name || joined.name}
                onChange={(e) => setName(e.target.value)}
              />
            </Line>
            <Line name="Show your teacher">
              <Toggle
                ariaLabel="Show your teacher how you are doing"
                checked={joined.share}
                onChange={(share) => set({ share, name: (name || joined.name).trim() || 'Me' })}
              />
              <span ref={stamp} className="aside" role="status">
                {!joined.share
                  ? 'Off. Nothing is sent'
                  : joined.sent
                    ? `Last sent today, ${joined.sent}`
                    : 'On. No reports sent yet'}
              </span>
            </Line>
          </div>
          <dl className="terms">
            <div>
              <dt>Shows</dt>
              <dd>Your answers, marks and which cards you remember in this course.</dd>
            </div>
            <div>
              <dt>Hides</dt>
              <dd>Other courses. Only your teacher can read your encrypted answers.</dd>
            </div>
            <div>
              <dt>Keeps</dt>
              <dd>Reports for 12 weeks. Your teacher keeps their copies.</dd>
            </div>
            <div>
              <dt>You</dt>
              <dd>
                Can stop sharing at any time. Lacuna sends yesterday’s report when you next open it.
              </dd>
            </div>
          </dl>
          <div className="group sees" data-off={!joined.share || undefined}>
            <h2>{joined.share ? 'What your teacher sees' : 'What your teacher would see'}</h2>
            {SHOWN.map(([q, a, got, of]) => (
              <div key={q} className="seen">
                <b>{q}</b>
                <p>{a}</p>
                <span className="marks" role="img" aria-label={`${got} of ${of} marks`}>
                  {Array.from({ length: of }, (_, i) => (
                    <i key={i} className={`bead${i < got ? ' won' : ''}`} />
                  ))}
                </span>
              </div>
            ))}
          </div>
          <div className="group">
            <Line name="Leave class">
              {leaving ? (
                <>
                  <Button variant="secondary" size="sm" onClick={onLeave}>
                    Leave
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => leave(false)}>
                    Stay
                  </Button>
                  <span className="aside">You keep the course and your progress</span>
                </>
              ) : (
                <Button variant="ghost" size="sm" className="-ml-3" onClick={() => leave(true)}>
                  Leave this class
                </Button>
              )}
            </Line>
          </div>
        </div>
        {joined.share && (
          <div className="last act">
            <Button variant="primary" size="lg" className="w-full max-w-md" onClick={send}>
              Send now
            </Button>
          </div>
        )}
      </div>
    </>
  );
}
