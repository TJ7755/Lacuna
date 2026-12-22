// PROTOTYPE, throwaway. Downloads. One Lacuna window: its frame takes the shape of your computer's, and it becomes the steps for opening it.
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { motion } from 'motion/react';
import { Button } from '../components/ui/Button';
import { LacunaIcon } from '../components/ui/icons';
import { scaledSpring } from '../components/ui/motion';
import { SegmentedPills } from '../components/ui/SegmentedPills';
import { SUBJECTS } from './landing-data';
import './download.css';

declare const __APP_VERSION__: string;
type System = 'windows' | 'macos' | 'linux';
const VERSION = typeof __APP_VERSION__ === 'string' ? __APP_VERSION__ : '0.2.5',
  FILES = `https://github.com/TJ7755/Lacuna/releases/download/v${VERSION}`;

const Tile = () => (
  <span className="dl-tile">
    <LacunaIcon />
  </span>
);
const Folder = () => (
  <svg className="dl-folder" viewBox="0 0 96 80" aria-hidden="true">
    <path d="M8 0h25q5 0 8 4l5 6h42q8 0 8 8v54q0 8-8 8H8q-8 0-8-8V8q0-8 8-8Z" />
  </svg>
);
const Press = ({ children }: { children: ReactNode }) => (
  <span className="dl-press">{children}</span>
);
interface Step {
  title: string;
  picture: ReactNode;
  says: string;
}
/** The words inside the pictures are the systems' own. */
const SYSTEMS: Record<
  System,
  { name: string; file: string; needs: string; steps: [Step, Step]; also?: [string, string] }
> = {
  windows: {
    name: 'Windows',
    file: `Lacuna-Setup-${VERSION}.exe`,
    needs: '64-bit Windows',
    also: ['Portable version for school computers', `Lacuna-Portable-${VERSION}.exe`],
    steps: [
      {
        title: 'Windows protected your PC',
        picture: (
          <>
            <Tile />
            <Press>More info</Press>
          </>
        ),
        says: 'If Windows blocks it, choose More info',
      },
      {
        title: 'Windows protected your PC',
        picture: (
          <>
            <Tile />
            <Press>Run anyway</Press>
          </>
        ),
        says: 'Then choose Run anyway',
      },
    ],
  },
  macos: {
    name: 'Mac',
    file: `Lacuna-${VERSION}-arm64.dmg`,
    needs: 'Macs with Apple silicon',
    steps: [
      {
        title: 'Lacuna',
        picture: (
          <>
            <Tile />
            <i className="dl-way" />
            <span className="dl-drop">
              <Folder />
              Applications
            </span>
          </>
        ),
        says: 'Drag Lacuna to Applications',
      },
      {
        title: 'Privacy & Security',
        picture: (
          <>
            <Tile />
            <Press>Open Anyway</Press>
          </>
        ),
        says: 'If your Mac blocks it, choose Open Anyway',
      },
    ],
  },
  linux: {
    name: 'Linux',
    file: `Lacuna-${VERSION}.AppImage`,
    needs: '64-bit Linux',
    also: ['Debian and Ubuntu package', `lacuna_${VERSION}_amd64.deb`],
    steps: [
      {
        title: 'Permissions',
        picture: (
          <>
            <Tile />
            <span className="dl-allow">
              Allow running as a program
              <i />
            </span>
          </>
        ),
        says: 'Allow the file to run',
      },
      {
        title: 'Files',
        picture: (
          <>
            <Tile />
            <Press>Open</Press>
          </>
        ),
        says: 'Open Lacuna',
      },
    ],
  },
};
function yours(): System | undefined {
  const a = navigator.userAgent;
  if (
    /android|iphone|ipad|ipod|mobile/i.test(a) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  )
    return undefined;
  return /windows/i.test(a)
    ? 'windows'
    : /macintosh|mac os x/i.test(a)
      ? 'macos'
      : /linux/i.test(a)
        ? 'linux'
        : undefined;
}

/** The app's own Progress page, small: courses down the side and one bar for each card. */
const COURSES: [string, number, string][] = [
  ['Biology', 8, SUBJECTS.Biology!],
  ['Chemistry', 12, SUBJECTS.Chemistry!],
  ['Physics', 5, SUBJECTS.Physics!],
  ['History', 10, SUBJECTS.History!],
  ['Religious Studies', 16, SUBJECTS['Religious Studies']!],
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
function Mini() {
  let k = 0;
  return (
    <div className="dl-mini">
      <div className="dl-list">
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
      <div className="dl-page">
        <b>Biology</b>
        <div className="dl-chart">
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

/** The three buttons are the same three on every system: they travel along the bar and change shape. */
const Frame = ({ on, title }: { on: System; title: string }) => (
  <div className="dl-bar" data-on={on}>
    <i data-b="close">
      <u />
      <u />
    </i>
    <i data-b="min">
      <u />
    </i>
    <i data-b="max">
      <u />
    </i>
    <span key={title}>{title}</span>
  </div>
);

export function Download({ m }: { m: number }) {
  const [mine] = useState(yours),
    [picked, setPicked] = useState<System>(),
    on = picked ?? mine ?? 'macos',
    sys = SYSTEMS[on],
    phone = !mine,
    [steps, setSteps] = useState(false);
  const stage = useRef<HTMLDivElement>(null),
    [[w, tallest], setSize] = useState([0, 0]),
    [icon, setIcon] = useState({ x: 32, y: 90, s: 88 });
  useLayoutEffect(() => {
    const el = stage.current!,
      read = () => setSize([el.clientWidth, innerHeight]),
      o = new ResizeObserver(read);
    o.observe(el);
    read();
    return () => o.disconnect();
  }, []);
  // The app folds into the icon in the first step, so it has to know where that stands.
  useLayoutEffect(() => {
    const t = stage.current!.querySelector<HTMLElement>('.dl-a .dl-tile');
    if (t) setIcon({ x: t.offsetLeft, y: t.offsetTop, s: t.offsetWidth });
  }, [on, w]);
  const small = w < 760,
    gap = small ? 14 : 24,
    spring = scaledSpring(m, 260, 28),
    whole = small ? 400 : Math.max(430, Math.min(560, tallest - 428)),
    each = small ? 236 : 372,
    half = small ? w : (w - gap) / 2,
    high = steps ? (small ? each * 2 + gap : each) : whole;
  const step = (s: Step) => (
    <div className="dl-step" key={on}>
      <div className="dl-picture" aria-hidden="true">
        {s.picture}
      </div>
      <p>{s.says}</p>
    </div>
  );
  return (
    <section className="hold fetch">
      <h1>Lacuna for your computer</h1>
      <p className="lead">
        {phone
          ? 'For Windows, Mac and Linux. On a phone or tablet, use your browser.'
          : `Works offline. Version ${VERSION} for ${sys.needs}`}
      </p>
      <div className="dl-get">
        {phone ? (
          <a className="start" href="/quiet.html">
            Open in browser
          </a>
        ) : (
          <a className="start" href={`${FILES}/${sys.file}`} onClick={() => setSteps(true)}>
            Download for {sys.name}
          </a>
        )}
        {!phone && (
          <>
            <Button
              variant="ghost"
              aria-expanded={steps}
              aria-controls="dl-steps"
              onClick={() => setSteps(!steps)}
            >
              {steps ? 'Back' : 'How to open it'}
            </Button>
            <SegmentedPills
              label="Your computer"
              value={on}
              options={(Object.keys(SYSTEMS) as System[]).map((value) => ({
                value,
                label: SYSTEMS[value].name,
              }))}
              motionMultiplier={m}
              onChange={setPicked}
            />
          </>
        )}
      </div>
      <motion.div
        className="dl-stage"
        id="dl-steps"
        ref={stage}
        data-steps={steps || undefined}
        initial={false}
        animate={{ height: high }}
        transition={spring}
        style={{ '--m': m } as CSSProperties}
      >
        {w > 0 && (
          <>
            <motion.div
              className="dl-window dl-b"
              inert={!steps}
              aria-hidden={!steps}
              style={{ width: half, height: each }}
              initial={false}
              animate={{
                x: steps && !small ? half + gap : small ? 0 : half * 0.5,
                y: steps && small ? each + gap : 0,
                scale: steps ? 1 : 0.92,
                visibility: steps ? 'visible' : 'hidden',
              }}
              transition={{ ...spring, visibility: { delay: steps ? 0 : 0.25 * m, duration: 0 } }}
            >
              <Frame on={on} title={sys.steps[1].title} />
              {step(sys.steps[1])}
            </motion.div>
            <motion.div
              className="dl-window dl-a"
              initial={false}
              animate={{ width: steps ? half : w, height: steps ? each : whole }}
              transition={spring}
            >
              <Frame on={on} title={steps ? sys.steps[0].title : ''} />
              <div className="dl-first" inert={!steps} aria-hidden={!steps}>
                {step(sys.steps[0])}
              </div>
              <motion.div
                className="dl-app"
                role="img"
                aria-label="Lacuna, showing Biology’s progress"
                aria-hidden={steps}
                style={{ width: w, height: whole }}
                initial={false}
                animate={
                  steps
                    ? {
                        x: icon.x,
                        y: icon.y,
                        scaleX: icon.s / w,
                        scaleY: icon.s / whole,
                        opacity: 0,
                        borderRadius: 200,
                      }
                    : { x: 0, y: 0, scaleX: 1, scaleY: 1, opacity: 1, borderRadius: 0 }
                }
                transition={{
                  duration: 0.32 * m,
                  ease: [0.3, 0, 0.2, 1],
                  opacity: { duration: 0.12 * m, delay: steps ? 0.2 * m : 0 },
                }}
              >
                <Mini />
              </motion.div>
            </motion.div>
          </>
        )}
      </motion.div>
      <p className="dl-also">
        {!phone && sys.also && <a href={`${FILES}/${sys.also[1]}`}>{sys.also[0]}</a>}
        <a href={`https://github.com/TJ7755/Lacuna/releases/tag/v${VERSION}`}>
          Release files and checksums
        </a>
      </p>
    </section>
  );
}
