// PROTOTYPE, throwaway. Sending a course by link, and opening one that was sent. No link here reaches a server.
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { flushSync } from 'react-dom';
import QRCode from 'react-qr-code';
import { Button } from '../components/ui/Button';
import type { Course } from './data';
import { say as sayDate, today } from './exams';
import { lessonFrom, type Lesson } from './lessons';
import { Head, barsIn, copyText, count, sprout, stream, type PageKeys } from './side';

/** A course's link. `behind` counts cards changed since students were last sent it. */
export interface Link {
  code: string;
  sent: number;
  behind: number;
}
export const LINKS: Record<string, Link> = { bi: { code: 'k7p2-9xq4', sent: 4, behind: 3 } };
export const urlOf = (l: Link) => `getlacuna.app/s/${l.code}`;
const code = () =>
  Array.from(
    { length: 8 },
    (_, i) =>
      `${i === 4 ? '-' : ''}${'23456789abcdefghjkmnpqrstuvwxyz'[Math.floor(Math.random() * 31)]}`,
  ).join('');

/** Where each dark bar of the code is on screen, so other things can become it. */
function squares(qr: Element | null | undefined) {
  const svg = qr?.querySelector('svg'),
    path = [...(svg?.querySelectorAll('path') ?? [])].at(-1);
  if (!svg || !path) return [];
  const box = svg.getBoundingClientRect(),
    size = box.width / svg.viewBox.baseVal.width;
  const cells = [...path.getAttribute('d')!.matchAll(/M\s*([\d.]+)[ ,]+([\d.]+)/g)]
      .map((x) => [Number(x[1]), Number(x[2])] as const)
      .sort((p, q) => p[0] - q[0] || p[1] - q[1]),
    runs: [number, number, number][] = [];
  // Squares that touch, one above another, travel as one bar.
  for (const [x, y] of cells) {
    const last = runs.at(-1);
    if (last && last[0] === x && last[1] + last[2] === y) last[2]++;
    else runs.push([x, y, 1]);
  }
  return runs.map(
    ([x, y, tall]) => new DOMRect(box.left + x * size, box.top + y * size, size, size * tall),
  );
}
const INK = '#111';
const spread = <T,>(list: T[], n: number) =>
  Array.from({ length: n }, (_, i) => list[Math.floor((i * list.length) / n)]!);

/** One thing at a time: what will be sent, then its link. The cards become the code, and go back if sharing stops. */
export function Share({
  course,
  courses,
  lessons,
  link,
  onCourse,
  onLink,
  onClose,
  keys,
  m,
}: {
  course: Course;
  courses: Course[];
  lessons: Lesson[];
  link?: Link;
  onCourse: (id: string) => void;
  onLink: (to?: Link) => void;
  onClose: () => void;
  keys: PageKeys;
  m: number;
}) {
  const chart = useRef<HTMLDivElement>(null),
    qr = useRef<HTMLButtonElement>(null),
    page = useRef<HTMLDivElement>(null),
    timer = useRef(0);
  const [done, setDone] = useState<{ on: 'copy' | 'send' | 'file'; text: string }>(),
    [asking, ask] = useState(false),
    [big, setBig] = useState(false);
  const url = link ? urlOf(link) : '',
    real = lessons.filter((l) => !l.loose),
    n = real.reduce((a, l) => a + l.at.length, 0);
  useEffect(() => () => clearTimeout(timer.current), []);
  // A button answers for itself, then goes back to what it was.
  const say = (on: 'copy' | 'send' | 'file', text: string) => {
    clearTimeout(timer.current);
    setDone({ on, text });
    timer.current = window.setTimeout(() => setDone(undefined), 2200);
  };
  const settle = (wait: number) =>
    page.current?.querySelectorAll('[data-late]').forEach((el) =>
      el.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 200 * m,
        delay: wait * m,
        fill: 'backwards',
      }),
    );
  const make = () => {
    const from = barsIn(chart.current);
    flushSync(() => {
      onLink({ code: code(), sent: 1, behind: 0 });
      setDone(undefined);
    });
    const to = squares(qr.current);
    if (!m || !to.length || !from.length) return;
    // Every square needs a card, so a small course sends some of its cards to more than one.
    const each = spread(from, Math.min(200, Math.max(from.length, to.length)));
    stream(each, (i, of) => ({ r: to[Math.floor((i * to.length) / of)]!, colour: INK }), m);
    qr.current!.animate(
      [
        { opacity: 0, scale: 0.94 },
        { opacity: 1, scale: 1 },
      ],
      { duration: 240 * m, easing: 'ease-out' },
    );
    qr.current!.querySelector('svg')!.animate(
      [{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }],
      { duration: 550 * m },
    );
    settle(340);
  };
  const stop = () => {
    const from = squares(qr.current).map((r) => ({ r, colour: INK }));
    flushSync(() => {
      ask(false);
      setDone(undefined);
      onLink(undefined);
    });
    const to = barsIn(chart.current);
    if (!m || !to.length || !from.length) return;
    const each = spread(from, Math.min(200, Math.max(from.length, to.length)));
    stream(each, (i, of) => to[Math.floor((i * to.length) / of)]!, m);
    chart.current!.animate([{ opacity: 0 }, { opacity: 0, offset: 0.8 }, { opacity: 1 }], {
      duration: 550 * m,
    });
    settle(120);
  };
  const send = () => {
    const b = page.current!.querySelector('[data-send]')!.getBoundingClientRect(),
      to = squares(qr.current),
      k = link!.behind,
      colour = getComputedStyle(page.current!.querySelector('[data-send] button')!).backgroundColor;
    if (to.length)
      stream(
        Array.from({ length: k }, (_, i) => ({
          r: new DOMRect(b.left + (b.width * (i + 0.5)) / k - 5, b.top + 8, 10, b.height - 16),
          colour,
        })),
        (i, of) => ({ r: to[Math.floor(((i + 0.5) * to.length) / of)]!, colour: INK }),
        m,
      );
    qr.current!.animate([{ scale: 1 }, { scale: 1.05 }, { scale: 1 }], {
      duration: 300 * m,
      delay: 400 * m,
      easing: 'ease-out',
    });
    onLink({ ...link!, sent: link!.sent + 1, behind: 0 });
    say('send', 'Sent');
  };
  const copy = async () =>
    say('copy', (await copyText(`https://${url}`)) ? 'Copied' : 'Could not copy');
  const file = () => say('file', 'File saved');
  keys.current = (k) => {
    if (big && k === 'Escape') setBig(false);
    else if (asking && k === 'Escape') ask(false);
    else if (k === ' ') {
      if (asking) return true;
      if (!link) make();
      else if (link.behind) send();
      else void copy();
    } else return false;
    return true;
  };
  const fresh = done?.on === 'send';
  return (
    <>
      <Head
        acts={
          <>
            {link && !asking && (
              <Button variant="ghost" onClick={() => ask(true)}>
                Stop sharing
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>
              Done
            </Button>
          </>
        }
      >
        <span className="making">
          Share{' '}
          <select
            aria-label="Course to share"
            value={course.id}
            onChange={(e) => {
              ask(false);
              setDone(undefined);
              onCourse(e.target.value);
            }}
          >
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </span>
      </Head>
      {!link && (
        <div className="chart" ref={chart}>
          <span className="strip live parcels" data-many={n > 250 || undefined} aria-hidden="true">
            {real.flatMap((l, a) =>
              l.at.map((p, i) => (
                <i key={`${l.id}:${p}`} data-first={(a > 0 && i === 0) || undefined} />
              )),
            )}
          </span>
        </div>
      )}
      <div className="study" ref={page}>
        {!link ? (
          <div className="words" data-late="">
            <h2>
              {count(real.length, 'lesson')}, {count(n, 'card')}
            </h2>
            <p>
              Anyone with the link gets your notes, cards and exam questions. Progress stays
              private.
            </p>
          </div>
        ) : (
          <div className="sent-link">
            <div className="words" data-late="">
              {asking ? (
                <>
                  <h2>Stop sharing {course.name}?</h2>
                  <p>The link stops working. Existing copies still work.</p>
                </>
              ) : (
                <>
                  <h2 className="address">{url}</h2>
                  <p>
                    {link.behind
                      ? `${count(link.behind, 'card has', 'cards have')} changed since you last shared.`
                      : fresh
                        ? 'Everyone with the course can review changes.'
                        : 'Anyone with the link gets your notes, cards and exam questions. Progress stays private.'}
                  </p>
                </>
              )}
            </div>
            <button
              ref={qr}
              data-press="none"
              className="qr"
              disabled={asking}
              aria-label="Enlarge QR code"
              title="Enlarge QR code"
              onClick={() => setBig(true)}
            >
              <QRCode value={`https://${url}`} size={208} bgColor="#fff" fgColor={INK} level="M" />
            </button>
          </div>
        )}
        <div className="last sending">
          {asking ? (
            <div className="choose wide">
              <Button variant="secondary" size="lg" onClick={() => ask(false)}>
                Keep link
              </Button>
              <Button variant="danger" size="lg" onClick={stop}>
                Stop sharing
              </Button>
            </div>
          ) : !link ? (
            <>
              <Button variant="primary" size="lg" className="w-full max-w-md" onClick={make}>
                Create link
              </Button>
              <Button variant="ghost" onClick={file}>
                {done?.on === 'file' ? done.text : 'Save as a file instead'}
              </Button>
            </>
          ) : (
            <>
              {link.behind ? (
                <span data-send="" className="w-full max-w-md">
                  <Button variant="primary" size="lg" className="w-full" onClick={send}>
                    Send {count(link.behind, 'change')}
                  </Button>
                </span>
              ) : (
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full max-w-md"
                  onClick={() => void copy()}
                >
                  {done?.on === 'copy' ? done.text : 'Copy link'}
                </Button>
              )}
              {link.behind ? (
                <Button variant="ghost" onClick={() => void copy()}>
                  {done?.on === 'copy' ? done.text : 'Copy link'}
                </Button>
              ) : (
                <Button variant="ghost" onClick={file}>
                  {done?.on === 'file' ? done.text : 'Save as a file instead'}
                </Button>
              )}
            </>
          )}
        </div>
        <span className="sr-only" role="status">
          {done?.text}
        </span>
      </div>
      {big && (
        <Board
          url={url}
          name={course.name}
          from={qr.current?.getBoundingClientRect()}
          m={m}
          onClose={() => {
            setBig(false);
            qr.current?.focus({ preventScroll: true });
          }}
        />
      )}
    </>
  );
}

/** The code grows to fill the window, so a whole room can scan it. */
export function Board({
  url,
  text = url,
  name,
  from,
  m,
  onClose,
}: {
  url: string;
  /** What is written under it. */ text?: string;
  name: string;
  from?: DOMRect;
  m: number;
  onClose: () => void;
}) {
  const box = useRef<HTMLDialogElement>(null),
    pic = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!box.current!.open) box.current!.showModal();
    if (!from || !m) return;
    const to = pic.current!.getBoundingClientRect();
    pic.current!.animate(
      [
        {
          transformOrigin: 'left top',
          transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`,
        },
        { transformOrigin: 'left top', transform: 'none' },
      ],
      { duration: 320 * m, easing: 'cubic-bezier(.3, 1.15, .4, 1)' },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it opens
  }, []);
  return (
    <dialog
      ref={box}
      className="board"
      aria-label={`QR code for ${name}`}
      onClose={onClose}
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === ' ' || e.key === 'Enter') {
          e.preventDefault();
          onClose();
        }
      }}
    >
      <div ref={pic} className="qr">
        <QRCode
          value={`https://${url}`}
          size={512}
          bgColor="#fff"
          fgColor="#111"
          level="M"
          style={{ width: '100%', height: '100%' }}
        />
      </div>
      <p>{text}</p>
    </dialog>
  );
}

/** Invented, to stand for a course someone else sent. */
export const SENT = {
  name: 'Psychology',
  exam: 58,
  lessons: [
    [
      'Memory',
      'Short-term memory holds about {seven items|How many items does short-term memory hold?}, for up to {30 seconds|How long does short-term memory last without rehearsal?}. Repeating something to keep it there is called {rehearsal|What is repeating something to keep it in memory called?|t}.\n\nLong-term memory is coded mainly by {meaning|How is long-term memory mainly coded?|t}.',
    ],
    [
      'Attachment',
      'Attachment is {a close two-way emotional bond|What is attachment?}. Ainsworth studied it with the {Strange Situation|Which procedure did Ainsworth use?|t}. A securely attached infant is {easily soothed when the caregiver returns|How does a securely attached infant act at reunion?}.',
    ],
    [
      'Conformity',
      'Asch found that people went along with a wrong majority in {about a third of critical trials|How often did people conform in Asch’s study?}. Conforming to be liked is {normative social influence|What is conforming to be liked called?}, and conforming to be right is {informational social influence|What is conforming to be right called?}.',
    ],
    [
      'Obedience',
      'In Milgram’s study {65%|What share of Milgram’s participants went to 450 volts?|t} of participants went to 450 volts. Fewer obeyed when the experimenter {gave orders by telephone|Which change of experimenter behaviour lowered obedience in Milgram’s study?}.',
    ],
  ] as [string, string][],
};
export const sentLessons = (c: Course): Lesson[] =>
  SENT.lessons.map(([name, text], i) => lessonFrom(c, i, name, text));

/** A course from someone else, before it is yours. Its bars stand up as it opens, and leave for the list when it is added. */
export function Shared({
  onAdd,
  onClose,
  keys,
  m,
  hue,
}: {
  onAdd: (from: DOMRect, date: string) => void;
  onClose: () => void;
  keys: PageKeys;
  m: number;
  hue: string;
}) {
  const root = useRef<HTMLDivElement>(null),
    date = useRef<HTMLInputElement>(null);
  const suggested = (() => {
    const d = new Date(`${today()}T12:00`);
    d.setDate(d.getDate() + SENT.exam);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  const [exam, setExam] = useState(suggested),
    [list] = useState(() =>
      SENT.lessons.map(([name, text]) => ({
        name,
        n: [...text.matchAll(/\{/g)].length,
        first: [...text.matchAll(/\{[^|]+\|([^|}]+)/g)].map((x) => x[1]!),
      })),
    );
  useLayoutEffect(() => {
    sprout(root.current, m, 40);
  }, [m]);
  const add = () => onAdd(document.querySelector('main h1')!.getBoundingClientRect(), exam);
  keys.current = (k) => {
    if (k !== ' ') return false;
    add();
    return true;
  };
  return (
    <>
      <Head
        acts={
          <Button variant="ghost" onClick={onClose}>
            Not now
          </Button>
        }
      >
        <span className="name">{SENT.name}</span>
      </Head>
      <div ref={root} className="lessons sent" style={{ '--hue': hue } as CSSProperties}>
        {list.map((l) => (
          <div key={l.name} className="row">
            <span className="name">{l.name}</span>
            <span className="strip" aria-hidden="true">
              {l.first.map((q) => (
                <i key={q} className="due" />
              ))}
            </span>
          </div>
        ))}
      </div>
      <p className="from">
        Shared with you. {count(list.length, 'lesson')},{' '}
        {count(
          list.reduce((a, l) => a + l.n, 0),
          'card',
        )}
      </p>
      <div className="last act two">
        <Button variant="primary" size="lg" onClick={add}>
          Add to my courses
        </Button>
        <label className="dated">
          <Button variant="ghost" tabIndex={-1} onClick={() => date.current!.showPicker?.()}>
            {exam ? `Exam on ${sayDate(exam)}` : 'Set exam date'}
          </Button>
          <input
            ref={date}
            type="date"
            aria-label="Exam date"
            min={today()}
            value={exam}
            onChange={(e) => setExam(e.target.value)}
          />
        </label>
      </div>
    </>
  );
}
