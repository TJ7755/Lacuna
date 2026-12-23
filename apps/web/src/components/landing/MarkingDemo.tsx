import { useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { splitJevEvidence, type JevEvidence } from '../../jev/evidence';
import { bud, fill, fullness, pour } from '../question-sets/markMotion';
import { Button } from '../ui/Button';
import type { SampleQuestion } from './sample';
import './MarkingDemo.css';

interface Mark {
  got: boolean;
  /** The words that earned it. */
  at?: JevEvidence;
}

/** The first clause of the answer that earns a point, cut up as the app cuts it. */
const evidence = (text: string, words: RegExp) =>
  splitJevEvidence(text).find(({ start, end }) => words.test(text.slice(start, end)));

/** One exam question with its answer already written. Submit it to watch each mark being found; any mark can be changed. */
export function MarkingDemo({
  question: { prompt, answer, points },
  strip,
  onDone,
  m,
}: {
  question: SampleQuestion;
  /** Holds a `[data-now]` for each of this question's marks, for them to rise into. */
  strip: RefObject<HTMLDivElement | null>;
  onDone: (won: boolean[]) => void;
  m: number;
}) {
  const [marks, setMarks] = useState<(Mark | undefined)[]>(),
    [leaving, setLeaving] = useState(false);
  const page = useRef<HTMLDivElement>(null),
    script = useRef<HTMLParagraphElement>(null),
    from = useRef<DOMRect[]>([]),
    before = useRef<{ marks: (Mark | undefined)[]; full: ReturnType<typeof fullness>[] }>(
      undefined,
    );
  const beads = () => [...page.current!.querySelectorAll<HTMLElement>('.marking-bead')];
  const at = marks ? marks.findIndex((x) => !x) : -1,
    settled = !!marks && at < 0,
    total = `${points.length} ${points.length === 1 ? 'mark' : 'marks'}`;

  const submit = () => {
    from.current = beads().map((b) => b.getBoundingClientRect());
    setMarks(points.map(() => undefined));
  };
  // The marks beside the question each drop to the point that can earn them.
  useLayoutEffect(() => {
    const start = from.current;
    if (!marks || !start.length) return;
    from.current = [];
    page.current!.focus({ preventScroll: true });
    if (m === 0) return;
    beads().forEach((b, i) => {
      const a = start[i]!,
        z = b.getBoundingClientRect();
      b.animate?.(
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
  const set = (i: number, mark: Mark) => {
    before.current = { marks: marks ?? [], full: m === 0 ? [] : beads().map(fullness) };
    setMarks((all) => all?.map((x, j) => (j === i ? mark : x)));
  };
  // Points are read in turn. Whatever earned a mark pours out of the answer into that mark.
  useEffect(() => {
    if (at < 0) return;
    const timer = setTimeout(
      () => {
        const found = evidence(answer, points[at]!.words);
        set(at, { got: !!found, at: found });
      },
      at ? 620 : 1000,
    );
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `set` only records where the marks are now
  }, [at, answer, points]);
  useLayoutEffect(() => {
    const was = before.current;
    before.current = undefined;
    if (!marks || !was || m === 0) return;
    marks.forEach((x, i) => {
      if (!x || x === was.marks[i]) return;
      const bead = beads()[i]!,
        to = bead.getBoundingClientRect();
      if (!bead.animate) return;
      let lands = false;
      if (x.got && x.at) {
        const start = x.at.start,
          parent = marks
            .flatMap((y, j) =>
              j !== i && was.marks[j]?.got && y?.got && y.at?.start === start ? [j] : [],
            )
            .sort((a, b) => Math.abs(a - i) - Math.abs(b - i))[0],
          words = [...script.current!.querySelectorAll('[data-at]')].find((e) =>
            e.getAttribute('data-at')!.split(' ').includes(String(i)),
          );
        // Words that have already won a mark don't send another: the mark they won divides instead.
        if (parent !== undefined) bud(beads()[parent]!.getBoundingClientRect(), to, m);
        else if (words) pour(words.getClientRects()[0]!, to, m);
        lands = parent !== undefined || !!words;
      }
      fill(bead, was.full[i]!, x.got, lands, m);
    });
  }, [marks, m]);
  // The marks won rise into the question's own bars, one after another.
  const finish = () => {
    if (!marks || !settled || leaving) return;
    const won = marks.map((x) => !!x?.got),
      bars = strip.current?.querySelectorAll('[data-now]'),
      foot = strip.current?.getBoundingClientRect().bottom ?? 0;
    if (m !== 0)
      beads().forEach((b, i) => {
        const bar = bars?.[i]?.getBoundingClientRect();
        if (won[i] && bar)
          pour(
            b.getBoundingClientRect(),
            { left: bar.left, width: bar.width, top: foot - 4, height: 4 },
            m,
            i * 60,
            ['--positive', '--accent'],
          );
      });
    setLeaving(true);
    setTimeout(() => onDone(won), (won.includes(true) ? 140 : 40) * m);
  };

  const cuts = [
    ...new Set([
      0,
      answer.length,
      ...(marks ?? []).flatMap((x) => (x?.at ? [x.at.start, x.at.end] : [])),
    ]),
  ].sort((a, b) => a - b);
  return (
    <div
      className="marking"
      data-leaving={leaving || undefined}
      ref={page}
      role="group"
      aria-label="Try an exam question"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key !== ' ' || e.metaKey || e.ctrlKey || e.altKey) return;
        if (!marks || (e.target as HTMLElement).closest('button')) return;
        e.preventDefault();
        finish();
      }}
    >
      <div className="marking-words">
        <h3>{prompt}</h3>
        <div className="marking-beads" role="img" aria-label={total} title={total}>
          {!marks && points.map((p) => <i key={p.text} className="marking-bead" />)}
        </div>
        <p className="marking-script" ref={script}>
          {cuts.slice(0, -1).map((a, i) => {
            const z = cuts[i + 1]!,
              on = (marks ?? []).flatMap((x, j) =>
                x?.at && x.at.start <= a && x.at.end >= z ? [j] : [],
              );
            return (
              <span
                key={a}
                data-at={on.join(' ') || undefined}
                data-won={on.some((j) => marks![j]!.got) || undefined}
              >
                {answer.slice(a, z)}
              </span>
            );
          })}
        </p>
        {marks && (
          <ul className="marking-scheme">
            {points.map((p, i) => {
              const x = marks[i],
                state = x ? (x.got ? 'won' : 'lost') : i === at ? 'reading' : undefined;
              return (
                <li key={p.text} data-state={state}>
                  <button
                    type="button"
                    className="marking-bead"
                    data-state={state}
                    disabled={!settled || leaving}
                    aria-pressed={!!x?.got}
                    aria-label={`${p.text}, ${x?.got ? 'awarded' : 'not awarded'}`}
                    onClick={() => set(i, { got: !x?.got, at: x?.at })}
                  />
                  <span style={{ animationDelay: `${(120 + 35 * i) * m}ms` }}>
                    <span>{p.text}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        <span className="sr-only" role="status">
          {at >= 0 ? 'Marking' : settled ? `${marks.filter((x) => x?.got).length} of ${total}` : ''}
        </span>
      </div>
      <Button
        variant="primary"
        size="lg"
        className={`w-full max-w-md${marks && !settled ? ' invisible' : ''}`}
        onClick={marks ? finish : submit}
      >
        {marks ? 'Continue' : 'Submit'}
      </Button>
    </div>
  );
}
