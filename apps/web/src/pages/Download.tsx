import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { m as motion } from 'motion/react';
import { PublicFrame } from '../components/public/PublicFrame';
import { Button } from '../components/ui/Button';
import { scaledSpring } from '../components/ui/motion';
import { SegmentedPills } from '../components/ui/SegmentedPills';
import { speedMultiplier, useMotionSpeed } from '../state/motionSpeed';
import { MiniApp } from './download/MiniApp';
import { SYSTEMS, VERSION, yourSystem, type Step, type System } from './download/systems';
import './Download.css';

const FILES = `https://github.com/TJ7755/Lacuna/releases/download/v${VERSION}`;

/** The three buttons are the same three on every system: they travel along the bar and change shape. */
const Frame = ({ on, title }: { on: System; title: string }) => (
  <div className="download-bar" data-on={on}>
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

export function Download() {
  const m = speedMultiplier(useMotionSpeed()[0]);
  const [mine] = useState(yourSystem),
    [picked, setPicked] = useState<System>(),
    on = picked ?? mine ?? 'macos',
    sys = SYSTEMS[on],
    phone = !mine,
    [steps, setSteps] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);
  const stage = useRef<HTMLDivElement>(null),
    [[w, tallest], setSize] = useState([0, 0]),
    [icon, setIcon] = useState({ x: 32, y: 90, s: 88 });
  useLayoutEffect(() => {
    const el = stage.current!,
      read = () => setSize([el.clientWidth, window.innerHeight]),
      o = new ResizeObserver(read);
    o.observe(el);
    read();
    return () => o.disconnect();
  }, []);
  // The app folds into the icon in the first step, so it has to know where that stands.
  useLayoutEffect(() => {
    const t = stage.current!.querySelector<HTMLElement>('.download-a .download-tile');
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
    <div className="download-step" key={on}>
      <div className="download-picture" aria-hidden="true">
        {s.picture}
      </div>
      <p>{s.says}</p>
    </div>
  );
  return (
    <PublicFrame page="download">
      <section className="public-hold public-section" style={{ '--motion': m } as CSSProperties}>
        <h1>Lacuna for your computer</h1>
        <p className="public-lead">
          {phone
            ? 'For Windows, Mac and Linux. On a phone or tablet, use your browser.'
            : `Works offline. Version ${VERSION} for ${sys.needs}`}
        </p>
        <div className="download-get">
          {phone ? (
            <a className="public-start" href="#/">
              Open in browser
            </a>
          ) : (
            <a
              className="public-start"
              href={`${FILES}/${sys.file}`}
              onClick={() => setSteps(true)}
            >
              Download for {sys.name}
            </a>
          )}
          {!phone && (
            <>
              <Button
                variant="ghost"
                aria-expanded={steps}
                aria-controls="download-steps"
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
          className="download-stage"
          id="download-steps"
          ref={stage}
          data-steps={steps || undefined}
          initial={false}
          animate={{ height: high }}
          transition={spring}
        >
          {w > 0 && (
            <>
              <motion.div
                className="download-window download-b"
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
                className="download-window download-a"
                initial={false}
                animate={{ width: steps ? half : w, height: steps ? each : whole }}
                transition={spring}
              >
                <Frame on={on} title={steps ? sys.steps[0].title : ''} />
                <div className="download-first" inert={!steps} aria-hidden={!steps}>
                  {step(sys.steps[0])}
                </div>
                <motion.div
                  className="download-app"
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
                  <MiniApp />
                </motion.div>
              </motion.div>
            </>
          )}
        </motion.div>
        <p className="download-also">
          {!phone && sys.also && <a href={`${FILES}/${sys.also[1]}`}>{sys.also[0]}</a>}
          <a href={`https://github.com/TJ7755/Lacuna/releases/tag/v${VERSION}`}>
            Release files and checksums
          </a>
        </p>
      </section>
    </PublicFrame>
  );
}
