// PROTOTYPE, throwaway. One exam question: write, then watch each mark being found.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from 'react';
import { Button } from '../components/ui/Button';
import { splitJevEvidence } from '../jev/evidence';
import type { Question } from './lessons';
import { Rich } from './maker';
import { Permit } from './permit';
import type { Prefs } from './settings';

type Mark = { got: boolean; at?: [number, number] } | { unsure: true; at?: [number, number] };
type Box = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>;

/** A shape that leaves one place and becomes another. */
export function pour(
  from: Box,
  to: Box,
  m: number,
  delay = 0,
  colours = ['--positive', '--positive'],
) {
  if (m === 0) return;
  const drop = document.createElement('div');
  drop.className = 'drop';
  drop.setAttribute('aria-hidden', 'true');
  document.body.append(drop);
  const dx = to.left + to.width / 2 - from.left - from.width / 2,
    dy = to.top + to.height / 2 - from.top - from.height / 2;
  const frames = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12,
      e = t * t * (3 - 2 * t),
      s = Math.min(1, t * 1.7),
      g = 1 - (1 - s) ** 2;
    const width = from.width + (to.width - from.width) * g,
      height = from.height + (to.height - from.height) * g + Math.sin(Math.PI * t) * 10;
    // Heads for its height first and swings across late, the same curve a graded question takes.
    return {
      left: `${from.left + from.width / 2 + dx * e ** 1.4 - width / 2}px`,
      top: `${from.top + from.height / 2 + dy * e - height / 2}px`,
      width: `${width}px`,
      height: `${height}px`,
      opacity: Math.min(1, 0.25 + t * 2.2),
      backgroundColor: `color-mix(in oklab, hsl(var(${colours[1]})) ${e * 100}%, hsl(var(${colours[0]})))`,
    };
  });
  void drop
    .animate(frames, { duration: 380 * m, delay: delay * m, fill: 'both' })
    .finished.finally(() => drop.remove());
}

/** Stands in for Jev choosing the piece that earns a point. The pieces are the ones the real Jev is given. */
const evidence = (text: string, find?: RegExp): [number, number] | undefined => {
  const piece =
    find && splitJevEvidence(text).find(({ start, end }) => find.test(text.slice(start, end)));
  return piece && [piece.start, piece.end];
};

/** A mark that buds off another won by the same words: it stretches out of the first, then lets go. */
function bud(from: Box, to: Box, m: number) {
  if (m === 0) return;
  const drop = document.createElement('div');
  drop.className = 'drop';
  drop.setAttribute('aria-hidden', 'true');
  document.body.append(drop);
  const ease = (t: number) => {
    const x = Math.min(1, Math.max(0, t));
    return x * x * (3 - 2 * x);
  };
  const frames = Array.from({ length: 17 }, (_, i) => {
    // The leading edge sets off first and the trailing edge follows, so the drop is one stretched body.
    const t = i / 16,
      lead = ease(t * 1.45),
      trail = ease((t - 0.31) * 1.45),
      a = from.top + (to.top - from.top) * lead,
      z = from.top + (to.top - from.top) * trail;
    const width = to.width * (1 - 0.42 * Math.sin(Math.PI * t));
    return {
      left: `${to.left + (from.left - to.left) * (1 - lead) + (to.width - width) / 2}px`,
      top: `${Math.min(a, z)}px`,
      width: `${width}px`,
      height: `${Math.abs(a - z) + to.height}px`,
      backgroundColor: 'hsl(var(--positive))',
    };
  });
  void drop
    .animate(frames, { duration: 400 * m, fill: 'both' })
    .finished.finally(() => drop.remove());
}

/** How full a mark is on screen right now, even part way through a breath. */
const fullness = (bead: HTMLElement) => {
  const now = getComputedStyle(bead, '::before');
  return {
    scale: now.scale === 'none' ? 1 : Number.parseFloat(now.scale),
    colour: now.backgroundColor,
  };
};

/** Fills or empties a mark from wherever it is. `wait` holds it until something lands on it. */
function fill(
  bead: HTMLElement,
  from: ReturnType<typeof fullness>,
  won: boolean,
  wait: boolean,
  m: number,
) {
  if (m === 0) return;
  const pseudoElement = '::before',
    green = getComputedStyle(bead, pseudoElement).backgroundColor;
  if (!won) {
    bead.animate(
      [
        { scale: from.scale, backgroundColor: from.colour },
        { scale: 0, backgroundColor: from.colour },
      ],
      { pseudoElement, duration: 220 * m, easing: 'cubic-bezier(.4, 0, .2, 1)' },
    );
    return;
  }
  if (wait) {
    bead.animate(
      [
        { scale: from.scale, backgroundColor: from.colour },
        { scale: from.scale, backgroundColor: from.colour, offset: 0.7 },
        { scale: 1, backgroundColor: green },
      ],
      { pseudoElement, duration: 380 * m },
    );
    bead.animate(
      { scale: [1, 1.3, 0.92, 1], offset: [0, 0.3, 0.6, 1] },
      { duration: 460 * m, delay: 320 * m, easing: 'ease-out' },
    );
    return;
  }
  // Nothing arrives, so the breath the mark was already drawing simply carries on until it is full.
  bead.animate(
    [
      { scale: from.scale, backgroundColor: from.colour },
      { scale: 1, backgroundColor: green },
    ],
    { pseudoElement, duration: 520 * m, easing: 'cubic-bezier(.45, .05, .25, 1)' },
  );
  bead.animate(
    {
      scale: [1, 1.14, 1],
      offset: [0, 0.55, 1],
      easing: ['cubic-bezier(.4, 0, .4, 1)', 'cubic-bezier(.3, 0, .2, 1)'],
    },
    { duration: 760 * m, delay: 120 * m },
  );
}

/** Brings part of a scrolling region into view, unhurried, and leaves the rest of the page alone. */
function reveal(
  box: HTMLElement | null | undefined,
  part: Pick<DOMRect, 'top' | 'bottom'> | undefined,
  m: number,
) {
  if (!box || !part || box.scrollHeight <= box.clientHeight) return;
  const view = box.getBoundingClientRect(),
    edge = Math.min(36, view.height / 4),
    start = box.scrollTop;
  const by =
    part.top < view.top + edge
      ? part.top - view.top - edge
      : part.bottom > view.bottom - edge
        ? Math.min(part.bottom - view.bottom + edge, part.top - view.top - edge)
        : 0;
  if (!by) return;
  const began = performance.now(),
    step = (now: number) => {
      const t = m === 0 ? 1 : Math.min(1, Math.max(0, now - began) / (240 * m));
      box.scrollTop = start + by * (1 - (1 - t) ** 3);
      if (t < 1) requestAnimationFrame(step);
    };
  step(began);
}

/** Where a stretch of the answer sits on screen. */
function rangeOf(script: HTMLElement, [a, z]: [number, number]) {
  const range = document.createRange(),
    walk = document.createTreeWalker(script, NodeFilter.SHOW_TEXT);
  let n = 0,
    open = false;
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    const size = node.nodeValue!.length;
    if (!open && a < n + size) {
      range.setStart(node, a - n);
      open = true;
    }
    if (open && z <= n + size) {
      range.setEnd(node, z - n);
      return range.getBoundingClientRect();
    }
    n += size;
  }
}

/** The question, under anything its parts share. */
const Asked = ({ question: { q, above, pic } }: { question: Question }) => (
  <>
    {above.map((x, i) => (
      <div key={i} className="stem">
        {x.text && <Rich text={x.text} />}
        {x.pic && <Photo pic={x.pic} />}
      </div>
    ))}
    {q && (
      <h2>
        <Rich text={q} />
      </h2>
    )}
    {pic && <Photo pic={pic} />}
  </>
);
export const Photo = ({ pic }: { pic: { src: string; ratio: number } }) => (
  <img
    className="photo"
    src={pic.src}
    alt="Picture for the question"
    style={{ aspectRatio: pic.ratio, '--ratio': pic.ratio } as CSSProperties}
    draggable={false}
  />
);

/** Multiple choice: the same dots, filled in by the learner. There is nothing to mark, so the answer is known at once. */
export function ChoicePage({
  question,
  onDone,
  keys,
  m,
}: {
  question: Question;
  onDone: (marks: boolean[]) => void;
  keys: RefObject<((k: string) => boolean) | undefined>;
  m: number;
}) {
  const options = question.options!,
    many = options.filter((x) => x.right).length > 1;
  const [on, setOn] = useState<number[]>([]),
    [told, setTold] = useState(false),
    [leaving, setLeaving] = useState(false),
    page = useRef<HTMLDivElement>(null);
  const right = options.every((x, i) => x.right === on.includes(i));
  useEffect(() => page.current?.focus(), []);
  const pick = (i: number) => {
    if (!told) setOn(many ? (on.includes(i) ? on.filter((x) => x !== i) : [...on, i]) : [i]);
  };
  const next = () => {
    if (!on.length || leaving) return;
    if (!told) {
      setTold(true);
      return;
    }
    const bar = document.querySelector('.strip.live [data-now]')?.getBoundingClientRect(),
      foot = document.querySelector('.strip.live')!.getBoundingClientRect().bottom,
      bead = page.current!.querySelector('.bead.won');
    if (right && bar && bead)
      pour(
        bead.getBoundingClientRect(),
        { left: bar.left, width: bar.width, top: foot - 4, height: 4 },
        m,
        0,
        ['--positive', '--accent'],
      );
    setLeaving(true);
    setTimeout(() => onDone([right]), (right ? 140 : 40) * m);
  };
  keys.current = (k) => {
    if (k === ' ' || k === 'Enter') next();
    else if (/^[1-9]$/.test(k) && options[Number(k) - 1]) pick(Number(k) - 1);
    else if (k === 'ArrowDown' || k === 'ArrowUp') {
      if (!many)
        pick(
          ((on[0] ?? (k === 'ArrowDown' ? -1 : 0)) +
            (k === 'ArrowDown' ? 1 : -1) +
            options.length) %
            options.length,
        );
      else return false;
    } else return false;
    return true;
  };
  return (
    <div className={`study question${leaving ? ' leaving' : ''}`} ref={page} tabIndex={-1}>
      <div className="words">
        <Asked question={question} />
        <div
          className="picks"
          role={many ? 'group' : 'radiogroup'}
          aria-label={many ? 'Select all correct answers' : 'Choose one answer'}
        >
          {options.map((x, i) => (
            <button
              key={i}
              type="button"
              role={many ? 'checkbox' : 'radio'}
              aria-checked={on.includes(i)}
              data-press="none"
              disabled={told}
              className={told ? (x.right ? 'won' : on.includes(i) ? 'lost' : '') : ''}
              onClick={() => pick(i)}
            >
              <i className={`bead${told && x.right ? ' won' : on.includes(i) ? ' on' : ''}`} />
              <span>
                <Rich text={x.text} />
              </span>
            </button>
          ))}
        </div>
        <span className="sr-only" role="status">
          {told
            ? right
              ? 'Right'
              : `Not quite. ${many ? 'The correct answers are' : 'The correct answer is'} ${options
                  .filter((x) => x.right)
                  .map((x) => x.text)
                  .join(' and ')}`
            : ''}
        </span>
      </div>
      <div className="last">
        <Button
          variant="primary"
          size="lg"
          className="w-full max-w-md"
          disabled={!on.length}
          onClick={next}
        >
          {told ? 'Continue' : 'Submit'}
        </Button>
      </div>
    </div>
  );
}

export function QuestionPage({
  question,
  draft,
  onDraft,
  onDone,
  keys,
  jev,
  onJev,
  m,
  demo,
}: {
  /** On the landing page: the answer is given, and nothing takes the focus uninvited. */ demo?: boolean;
  jev: Prefs['jev'];
  onJev: (on: boolean) => void;
  question: Question;
  draft: string;
  onDraft: (text: string) => void;
  onDone: (marks: boolean[]) => void;
  keys: RefObject<((k: string) => boolean) | undefined>;
  m: number;
}) {
  const { points } = question;
  const [marks, setMarks] = useState<(Mark | undefined)[]>();
  const [leaving, setLeaving] = useState(false),
    [asks, setAsks] = useState(false);
  const pressed = useRef<DOMRect>(undefined),
    page = useRef<HTMLDivElement>(null),
    script = useRef<HTMLParagraphElement>(null),
    scheme = useRef<HTMLUListElement>(null),
    from = useRef<DOMRect[]>([]);
  const beads = () => [...page.current!.querySelectorAll<HTMLElement>('.bead')];
  const at = marks ? marks.findIndex((x) => !x) : -1;
  const ask = marks && at < 0 ? marks.findIndex((x) => x && 'unsure' in x) : -1;
  const settled = !!marks && at < 0 && ask < 0;

  const submit = () => {
    if (!draft.trim() || marks || asks) return;
    if (jev === 'ask') {
      pressed.current = page.current!.querySelector('.last button')?.getBoundingClientRect();
      setAsks(true);
    } else start(jev === 'on');
  };
  /** Without AI marking every point is left open, for the learner to give 0 or 1. */
  const start = (reads: boolean) => {
    from.current = beads().map((b) => b.getBoundingClientRect());
    setMarks(points.map(() => (reads ? undefined : { unsure: true })));
  };
  // The marks beside the question each drop to the point that can earn them.
  useLayoutEffect(() => {
    if (!marks || !from.current.length) return;
    const start = from.current;
    from.current = [];
    page.current?.focus({ preventScroll: true });
    if (m === 0) return;
    beads().forEach((b, i) => {
      const a = start[i]!,
        z = b.getBoundingClientRect();
      b.animate(
        [
          {
            transform: `translate(${a.left - z.left}px, ${a.top - z.top}px) scale(${a.width / z.width})`,
          },
          { transform: 'none' },
        ],
        {
          duration: 440 * m,
          delay: 35 * i * m,
          easing: 'cubic-bezier(.3, 1.2, .4, 1)',
          fill: 'backwards',
        },
      );
    });
  }, [marks, m]);
  // Points are read in turn. Whatever earned a mark pours out of the answer into that mark.
  const before = useRef<{ marks: (Mark | undefined)[]; full: ReturnType<typeof fullness>[] }>(
    undefined,
  );
  const set = (i: number, mark: Mark) => {
    before.current = { marks: marks ?? [], full: beads().map(fullness) };
    setMarks((all) => all?.map((x, j) => (j === i ? mark : x)));
  };
  useEffect(() => {
    if (at < 0) return;
    const p = points[at]!,
      spread = !!p.spread?.test(draft),
      sure = spread ? undefined : evidence(draft, p.sure),
      maybe = evidence(draft, p.maybe),
      found = spread ? undefined : (sure ?? maybe),
      wait = at ? 620 : 1000;
    reveal(scheme.current, scheme.current?.children[at]?.getBoundingClientRect(), m);
    // The answer turns to the evidence first, so the mark is always seen leaving it.
    const look = setTimeout(() => {
      if (found) reveal(script.current, rangeOf(script.current!, found), m);
    }, wait - 280);
    const timer = setTimeout(
      () =>
        set(
          at,
          spread
            ? { got: true }
            : sure
              ? { got: true, at: sure }
              : maybe
                ? { unsure: true, at: maybe }
                : { got: false },
        ),
      wait,
    );
    return () => {
      clearTimeout(look);
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `set` only wraps a state setter
  }, [at, draft, points, m]);
  // Then rests on whatever needs the learner: an open choice, or else the first mark missed.
  const rest =
    !marks || at >= 0 ? -1 : ask >= 0 ? ask : marks.findIndex((x) => x && 'got' in x && !x.got);
  useEffect(() => {
    if (rest < 0) return;
    const timer = setTimeout(() => {
      const x = marks?.[rest];
      reveal(scheme.current, scheme.current?.children[rest]?.getBoundingClientRect(), m);
      if (x?.at) reveal(script.current, rangeOf(script.current!, x.at), m);
    }, 420 * m);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only when the resting place moves
  }, [rest, m]);
  const won = (x?: Mark) => !!x && 'got' in x && x.got;
  useLayoutEffect(() => {
    const was = before.current;
    before.current = undefined;
    if (!marks || !was) return;
    marks.forEach((x, i) => {
      if (!x || x === was.marks[i]) return;
      const bead = beads()[i]!,
        to = bead.getBoundingClientRect(),
        found = x.at;
      let lands = false;
      if (won(x) && found) {
        const box = scheme.current!.getBoundingClientRect(),
          same = marks.flatMap((y, j) =>
            j !== i && won(was.marks[j]) && won(y) && y?.at?.[0] === found[0] ? [j] : [],
          );
        const parent = same.sort((a, b) => Math.abs(a - i) - Math.abs(b - i))[0];
        const words = [...script.current!.querySelectorAll('[data-at]')].filter((e) =>
          e.getAttribute('data-at')!.split(' ').includes(String(i)),
        );
        if (parent !== undefined) {
          // These words have already been spent once, so the mark they won divides instead of leaving the answer again.
          const from = beads()[parent]!.getBoundingClientRect();
          bud(
            {
              left: from.left,
              width: from.width,
              height: from.height,
              top: Math.min(box.bottom - from.height, Math.max(box.top, from.top)),
            },
            to,
            m,
          );
          if (m)
            words.forEach((e) =>
              e.animate([{}, { backgroundColor: 'hsl(var(--positive) / .38)', offset: 0.35 }, {}], {
                duration: 620 * m,
                easing: 'ease-in-out',
              }),
            );
          lands = true;
        } else if (words[0]) {
          pour(words[0].getClientRects()[0]!, to, m);
          lands = true;
        }
      }
      fill(bead, was.full[i]!, won(x), lands, m);
    });
  }, [marks, m]);
  const choose = (i: number, got: boolean) => {
    const x = marks?.[i];
    if (!x) return;
    set(i, { got, at: x.at });
  };
  // The marks won rise into the question's own bar, one after another.
  const finish = () => {
    if (!settled || leaving) return;
    const all = marks.map(won),
      bars = document.querySelectorAll('.strip.live [data-now]'),
      foot = document.querySelector('.strip.live')!.getBoundingClientRect().bottom;
    beads().forEach((b, i) => {
      const bar = bars[i]?.getBoundingClientRect();
      if (all[i] && bar)
        pour(
          b.getBoundingClientRect(),
          { left: bar.left, width: bar.width, top: foot - 4, height: 4 },
          m,
          i * 60,
          ['--positive', '--accent'],
        );
    });
    setLeaving(true);
    setTimeout(() => onDone(all), (all.includes(true) ? 140 : 40) * m);
  };
  // Choosing a point brings back the words that settled it.
  const find = (i: number) => {
    const x = marks?.[i];
    if (!x?.at) return;
    reveal(script.current, rangeOf(script.current!, x.at), m);
    if (m)
      script.current!.querySelectorAll('[data-at]').forEach((e) => {
        if (e.getAttribute('data-at')!.split(' ').includes(String(i)))
          e.animate(
            [
              {},
              {
                backgroundColor: `hsl(var(${won(x) ? '--positive' : '--ink'}) / .38)`,
                offset: 0.35,
              },
              {},
            ],
            { duration: 900 * m, easing: 'ease-in-out' },
          );
      });
  };
  keys.current = (k) => {
    if (!marks) return false;
    if (ask >= 0 && (k === '0' || k === '1')) choose(ask, k === '1');
    else if (k === ' ' && settled) finish();
    else return k === ' ';
    return true;
  };

  const cuts = [...new Set([0, draft.length, ...(marks ?? []).flatMap((x) => x?.at ?? [])])].sort(
    (a, b) => a - b,
  );
  const bead = (i: number) => {
    const x = marks?.[i],
      state = !marks
        ? ''
        : !x
          ? i === at
            ? 'reading'
            : ''
          : 'unsure' in x
            ? 'asking'
            : x.got
              ? 'won'
              : 'lost';
    return (
      <button
        key={i}
        className={`bead ${state}`}
        data-press={settled ? undefined : 'none'}
        disabled={!x || 'unsure' in x || leaving}
        aria-pressed={state === 'won'}
        aria-label={
          marks ? `Mark ${i + 1}, ${state === 'won' ? 'awarded' : 'not awarded'}` : undefined
        }
        onClick={() => choose(i, state !== 'won')}
      />
    );
  };
  return (
    <div className={`study question${leaving ? ' leaving' : ''}`} ref={page} tabIndex={-1}>
      <div className="words">
        <Asked question={question} />
        <div
          className="marks"
          role="img"
          aria-label={`${points.length} ${points.length === 1 ? 'mark' : 'marks'}`}
          title={`${points.length} ${points.length === 1 ? 'mark' : 'marks'}`}
        >
          {!marks && points.map((_, i) => bead(i))}
        </div>
        {marks ? (
          <p className="script" ref={script} tabIndex={-1}>
            {cuts.slice(0, -1).map((a, i) => {
              const z = cuts[i + 1]!,
                on = marks.flatMap((x, j) => (x?.at && x.at[0] <= a && x.at[1] >= z ? [j] : []));
              return (
                <span
                  key={a}
                  data-at={on.join(' ') || undefined}
                  className={
                    on.some((j) => won(marks[j]))
                      ? 'won'
                      : on.some((j) => 'unsure' in marks[j]!)
                        ? 'asking'
                        : ''
                  }
                >
                  {draft.slice(a, z)}
                </span>
              );
            })}
          </p>
        ) : (
          <textarea
            autoFocus={!demo}
            className="script"
            aria-label="Your answer"
            placeholder="Your answer"
            value={draft}
            readOnly={asks || demo}
            onChange={(e) => onDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) submit();
              else if (e.key === 'Escape') e.currentTarget.blur();
              else return;
              e.preventDefault();
              e.stopPropagation();
            }}
          />
        )}
        {marks && (
          <ul className="scheme" ref={scheme}>
            {points.map((p, i) => {
              const x = marks[i];
              return (
                <li
                  key={i}
                  className={!x ? '' : 'unsure' in x ? 'asking' : x.got ? 'won' : 'lost'}
                  style={{ animationDelay: `${(120 + 35 * i) * m}ms` }}
                >
                  {bead(i)}
                  <span
                    data-find={x?.at && settled ? '' : undefined}
                    onClick={x?.at && settled ? () => find(i) : undefined}
                  >
                    <span>{p.text}</span>
                  </span>
                  {x && 'unsure' in x && (
                    <span className="choice">
                      <Button variant="secondary" size="sm" onClick={() => choose(i, false)}>
                        0
                      </Button>
                      <Button variant="secondary" size="sm" onClick={() => choose(i, true)}>
                        1
                      </Button>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        <span className="sr-only" role="status">
          {at >= 0
            ? 'Marking'
            : ask >= 0
              ? 'Mark the rest yourself'
              : settled
                ? `${marks.filter((x) => x && 'got' in x && x.got).length} of ${points.length} ${points.length === 1 ? 'mark' : 'marks'}`
                : ''}
        </span>
      </div>
      <div className="last">
        {asks ? (
          <Permit
            title="Have AI mark your answers?"
            yes="Agree and mark"
            no="Mark them myself"
            from={pressed.current}
            m={m}
            onChoose={(agreed) => {
              setAsks(false);
              onJev(agreed);
              start(agreed);
            }}
          />
        ) : !marks ? (
          <Button
            variant="primary"
            size="lg"
            className="w-full max-w-md"
            disabled={!draft.trim()}
            onClick={submit}
          >
            Submit
          </Button>
        ) : (
          <Button
            variant="primary"
            size="lg"
            className={`w-full max-w-md${settled ? '' : ' invisible'}`}
            onClick={finish}
          >
            Continue
          </Button>
        )}
      </div>
    </div>
  );
}
