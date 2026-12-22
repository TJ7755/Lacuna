// PROTOTYPE, throwaway. /gaps.html: the teacher's side. One bar is one pupil's answer, and every page is an arrangement of the same answers.
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { createRoot } from 'react-dom/client';
import { LazyMotion, m as motion } from 'motion/react';
import QRCode from 'react-qr-code';
import { Button } from '../components/ui/Button';
import { SegmentedPills } from '../components/ui/SegmentedPills';
import { PlusIcon, SettingsIcon } from '../components/ui/icons';
import { expandingActionSpring } from '../components/ui/motion';
import { installPressFeedback } from '../components/ui/pressFeedback';
import {
  band,
  dayLabel,
  eventScore,
  groupAnswers,
  percent,
  pupilScore,
  summariseItems,
} from '../teacher/classInsights';
import type { DailyEvidence } from '../insights/evidence';
import { speedMultiplier, useMotionSpeed } from '../state/motionSpeed';
import { DAYS, ROOMS, dayOf, freshRoom, reportsOn, type Room } from './gaps-data';
import { useBars, type Mark } from './progress';
import { Board } from './share';
import { Head, Line, copyText, count } from './side';
import '../index.css';
import './quiet.css';
import './side.css';
import './gaps.css';
import { PhoneList } from './phone';

type View = 'questions' | 'pupils' | 'days';
type Page = 'results' | 'invite' | 'settings' | 'add';
const VIEWS: View[] = ['questions', 'pupils', 'days'];
const HUE = 'var(--c)',
  REST = 'hsl(var(--line-strong))';
/** One pupil's answer to one question. It keeps its name on every page and every day. */
interface Answer {
  k: string;
  who: string;
  pupil: string;
  item: string;
  prompt: string;
  text: string;
  score: number | null;
  earned: number | null;
  of: number;
}
const answersIn = (room: Room, reports: DailyEvidence[]): Answer[] =>
  reports.flatMap((r) =>
    r.events.map((e) => ({
      k: `${room.id}:${Number(r.pupil.id)}:${e.itemId}`,
      who: r.pupil.label,
      pupil: r.pupil.id,
      item: e.itemId,
      prompt: e.prompt,
      text: e.answer,
      score: eventScore(e),
      earned: e.earned,
      of: e.available ?? 1,
    })),
  );
const gap = (a: Answer) => band(a.score) === 'gap';
/** An answer nobody has marked is a pale bar at full height. It must never look like nought. */
const tall = (a: Answer) => (a.score === null ? 1 : Math.max(0.12, a.score));
const byScore = (a: Answer, b: Answer) =>
  (a.score ?? 2) - (b.score ?? 2) || a.who.localeCompare(b.who);
const marksOf = (a: Answer) => (a.earned === null ? 'Not marked' : `${a.earned} of ${a.of}`);
const names = (list: string[]) =>
  new Intl.ListFormat('en-GB').format(
    list.length > 4 ? [...list.slice(0, 3), `${list.length - 3} more`] : list,
  );
const nice = (back: number) =>
  back === 0 ? 'Today' : back === 1 ? 'Yesterday' : dayLabel(dayOf(back));

const RoomStrip = ({ list }: { list: Answer[] }) => (
  <span className="strip" aria-hidden="true">
    {[...list]
      .sort((a, b) => byScore(b, a))
      .map((a) => (
        <i
          key={a.k}
          data-k={a.k}
          className={gap(a) ? 'due' : ''}
          style={{ transform: `scaleY(${tall(a)})`, opacity: a.score === null ? 0.28 : undefined }}
        />
      ))}
  </span>
);

function Gaps() {
  const m = speedMultiplier(useMotionSpeed()[0]),
    { sheet, engine } = useBars(m),
    query = useMemo(() => new URLSearchParams(location.search), []);
  const [dark, setDark] = useState(() =>
    query.has('light')
      ? false
      : query.has('dark') || matchMedia('(prefers-color-scheme: dark)').matches,
  );
  const [rooms, setRooms] = useState(ROOMS),
    [id, setId] = useState(query.get('room') ?? 'b10'),
    [page, setPage] = useState<Page>((query.get('page') as Page | null) ?? 'results'),
    [view, setView] = useState<View>((query.get('view') as View | null) ?? 'questions');
  const [back, setBack] = useState(0),
    [item, setItem] = useState(query.get('item') ?? ''),
    [pupil, setPupil] = useState(''),
    [over, setOver] = useState<string>(),
    [said, say] = useState(''),
    [big, setBig] = useState(false),
    [asking, ask] = useState(false),
    [away, setAway] = useState<{ room: Room; at: number }>();
  const field = useRef<HTMLDivElement>(null),
    qr = useRef<HTMLButtonElement>(null),
    marks = useRef<Mark[]>([]),
    size = useRef('');
  const room = rooms.find((r) => r.id === id),
    locked = !!room?.locked,
    live = page === 'results' && !!room && !locked;
  useLayoutEffect(() => {
    document.documentElement.classList.toggle('dark', dark);
  }, [dark]);
  const today = useMemo(
    () => new Map(rooms.map((r) => [r.id, r.locked ? [] : answersIn(r, reportsOn(r, 0))])),
    [rooms],
  );
  const reports = useMemo(
    () => (room && !locked ? reportsOn(room, back) : []),
    [room, locked, back],
  );
  const fortnight = useMemo(
    () =>
      room && !locked ? Array.from({ length: DAYS }, (_, n) => reportsOn(room, DAYS - 1 - n)) : [],
    [room, locked],
  );
  const list = useMemo(() => (room ? answersIn(room, reports) : []), [room, reports]),
    by = useMemo(() => new Map(list.map((a) => [a.k, a])), [list]);
  const items = useMemo(() => summariseItems(reports), [reports]),
    pupils = useMemo(
      () =>
        [...reports].sort(
          (a, b) =>
            (pupilScore(a) ?? 2) - (pupilScore(b) ?? 2) ||
            a.pupil.label.localeCompare(b.pupil.label),
        ),
      [reports],
    );
  const asked = items.find((x) => x.itemId === item),
    who = reports.find((r) => r.pupil.id === pupil),
    groups = useMemo(() => (asked ? groupAnswers(asked) : []), [asked]);
  const keyOf = useCallback((p: string, i: string) => `${id}:${Number(p)}:${i}`, [id]);
  /** What is under the pointer, and everything else that belongs with it. */
  const at = over ? by.get(over) : undefined,
    dayAt = over?.startsWith('day') ? Number(over.slice(3)) : undefined;
  const lit = (k: string) =>
    !at ||
    (view === 'questions' && !asked
      ? by.get(k)?.pupil === at.pupil
      : view === 'pupils' && !who
        ? by.get(k)?.item === at.item
        : k === at.k);

  // The page is words with empty spaces for bars. The bars fly to wherever those spaces are.
  const lay = (jump = false) => {
    const root = field.current;
    if (!root) {
      marks.current = [];
      engine.current?.set([], jump);
      return;
    }
    const next: Mark[] = [];
    if (root.dataset.kind === 'days') {
      const cols = [...root.querySelectorAll<HTMLElement>('[data-day]')],
        most = Math.max(1, ...fortnight.map((d) => d.length)),
        used = new Set<string>();
      cols.forEach((col, n) => {
        const r = col.querySelector('.slot')!.getBoundingClientRect(),
          pitch = Math.min(18, r.height / most),
          low = 'hsl(var(--line-strong))';
        [...fortnight[n]!]
          .sort((a, b) => (pupilScore(a) ?? 2) - (pupilScore(b) ?? 2))
          .forEach((rep, j) => {
            const chosen = DAYS - 1 - n === back,
              first = chosen ? rep.events[0] : undefined,
              k = first ? keyOf(rep.pupil.id, first.itemId) : `${id}:d${n}:${rep.pupil.id}`,
              box = { x: r.x, y: r.bottom - (j + 1) * pitch, w: r.width, h: pitch - 2 };
            next.push({
              k,
              ...box,
              tone: band(pupilScore(rep)) === 'gap' ? HUE : low,
              hue: room!.hue,
              dim: dayAt !== undefined && dayAt !== n,
            });
            used.add(k);
          });
      });
    } else
      root.querySelectorAll<HTMLElement>('.slot').forEach((slot) => {
        const mine = slot.dataset
            .of!.split(' ')
            .map((k) => by.get(k))
            .filter((a): a is Answer => !!a),
          r = slot.getBoundingClientRect(),
          pitch = Math.min(26, r.width / Math.max(1, Number(slot.dataset.room ?? mine.length))),
          space = pitch > 5 ? 2 : pitch > 2.5 ? 1 : 0;
        mine.forEach((a, n) => {
          const h = r.height * tall(a);
          next.push({
            k: a.k,
            x: r.x + n * pitch,
            y: r.bottom - h,
            w: pitch - space,
            h,
            tone: gap(a) ? HUE : REST,
            hue: room!.hue,
            dim: a.score === null || !lit(a.k),
          });
        });
      });
    marks.current = next;
    engine.current?.set(next, jump);
  };
  const latest = useRef(lay);
  latest.current = lay;
  useLayoutEffect(() => {
    const now = `${innerWidth}x${innerHeight}${dark}`;
    lay(size.current !== '' && size.current !== now);
    size.current = now;
  });
  useEffect(() => {
    const again = () => latest.current(true);
    addEventListener('resize', again);
    void document.fonts.ready.then(again);
    return () => removeEventListener('resize', again);
  }, []);

  const go = (to: Page) => {
    setPage(to);
    setOver(undefined);
    say('');
    ask(false);
  };
  const show = (to: View) => {
    setView(to);
    setItem('');
    setPupil('');
    setOver(undefined);
  };
  const enter = (to: string) => {
    setId(to);
    go('results');
    setItem('');
    setPupil('');
    setBack(0);
  };
  const day = (d: number) => {
    const to = back + d;
    if (to >= 0 && to < DAYS) {
      setBack(to);
      setOver(undefined);
    }
  };
  const leave = () => {
    if (big) setBig(false);
    else if (asking) ask(false);
    else if (item || pupil) {
      setItem('');
      setPupil('');
      setOver(undefined);
    } else if (page !== 'results') go('results');
    else return false;
    return true;
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || big) return;
      if (e.key === 'Escape') {
        if (leave()) e.preventDefault();
        return;
      }
      if (t.matches('input, textarea, select')) return;
      const k = e.key.toLowerCase(),
        rows = [...document.querySelectorAll<HTMLElement>('main [data-row]')],
        i = rows.indexOf(document.activeElement as HTMLElement);
      if (k === 'j' || k === 'k') {
        const n = rooms.findIndex((r) => r.id === id) + (k === 'j' ? 1 : -1);
        if (rooms[n]) enter(rooms[n]!.id);
      } else if (k === 'i' && room && !locked) go('invite');
      else if (k === ',' && room) go('settings');
      else if (k === 'n') go('add');
      else if (!live) return;
      else if ('123'.includes(k)) show(VIEWS[Number(k) - 1]!);
      else if (k === '[') day(1);
      else if (k === ']') day(-1);
      else if (
        view === 'days' &&
        (k === 'arrowleft' || k === 'arrowright') &&
        !t.matches('[role=radio]')
      )
        day(k === 'arrowleft' ? 1 : -1);
      else if ((k === 'arrowdown' || k === 'arrowup') && rows.length && !t.matches('[role=radio]'))
        rows[
          Math.max(0, Math.min(rows.length - 1, i < 0 ? 0 : i + (k === 'arrowdown' ? 1 : -1)))
        ]!.focus();
      else return;
      e.preventDefault();
    };
    addEventListener('keydown', key);
    return () => removeEventListener('keydown', key);
  });
  const point = (e: { clientX: number; clientY: number }) => {
    if (view === 'days') return;
    const hit = marks.current.find((b) => {
      const slotBottom = b.y + b.h;
      return (
        e.clientX >= b.x &&
        e.clientX < b.x + b.w + 2 &&
        e.clientY <= slotBottom + 6 &&
        e.clientY >= slotBottom - 46
      );
    });
    if (hit?.k !== over) setOver(hit?.k);
  };
  const change = (to: Partial<Room>) =>
    setRooms((x) => x.map((r) => (r.id === id ? { ...r, ...to } : r)));
  const remove = () => {
    const n = rooms.indexOf(room!);
    setAway({ room: room!, at: n });
    const left = rooms.filter((r) => r !== room);
    setRooms(left);
    setId(left[Math.min(n, left.length - 1)]?.id ?? '');
    go(left.length ? 'results' : 'add');
  };
  const undo = () => {
    const { room: r, at: n } = away!;
    setRooms([...rooms.slice(0, n), r, ...rooms.slice(n)]);
    setAway(undefined);
    enter(r.id);
  };

  const weak = items.filter((x) => x.score !== null && x.score < 0.75),
    low = pupils.filter((r) => band(pupilScore(r)) === 'gap'),
    sent = reports.length,
    of = room?.pupils.length ?? 0,
    stuck = groups.find((g) => band(g.score) === 'gap');
  const told: [string, string] =
    dayAt !== undefined
      ? [nice(DAYS - 1 - dayAt), `${fortnight[dayAt]!.length} of ${of} pupils sent a report`]
      : at
        ? [
            `${at.who}, ${at.earned === null ? 'not marked' : marksOf(at)}`,
            asked ? at.text : view === 'pupils' && !who ? at.prompt : `“${at.text}”`,
          ]
        : asked
          ? [
              stuck
                ? stuck.answers.length > 1
                  ? `${stuck.answers.length} pupils made the same mistake`
                  : 'One pupil missed this'
                : 'Nobody missed this',
              stuck ? `“${stuck.answer}”` : `${percent(asked.score)} of the marks`,
            ]
          : who
            ? [
                `${percent(pupilScore(who))} of the marks`,
                `${count(who.events.filter((e) => band(eventScore(e)) === 'gap').length, 'question')} to go over`,
              ]
            : view === 'days'
              ? [`${fortnight.flat().length} reports in two weeks`, '']
              : view === 'pupils'
                ? [
                    low.length ? `${count(low.length, 'pupil')} below 40%` : 'Nobody is below 40%',
                    '',
                  ]
                : [
                    weak.length
                      ? `${count(weak.length, 'question')} to go over`
                      : 'Nothing to go over',
                    `${sent} of ${of} pupils sent a report${back || sent === of ? '' : ' so far'}`,
                  ];
  const slot = (keys: string[], room?: number) => (
    <span className="slot" data-of={keys.join(' ')} data-room={room} />
  );
  const topStrip = (
    <div ref={field} className="chart" data-kind="strip" aria-hidden="true">
      {slot([...(room ? today.get(room.id)! : [])].sort((a, b) => byScore(b, a)).map((a) => a.k))}
    </div>
  );
  const glide = expandingActionSpring(m),
    mark = (
      <motion.span
        layoutId="room"
        className="glide"
        style={{ borderRadius: 18 }}
        transition={glide}
      />
    );

  return (
    <>
      <nav aria-label="Classes">
        <div className="day">
          <h2>Classes</h2>
        </div>
        <ul>
          {rooms.map((r) => (
            <li key={r.id} style={{ '--hue': r.hue } as CSSProperties}>
              <button
                data-press="none"
                aria-current={(r.id === id && page !== 'add') || undefined}
                onClick={() => enter(r.id)}
              >
                {r.id === id && page !== 'add' && mark}
                <span className="name">{r.name}</span>
                <span className="n">
                  {r.locked
                    ? 'Locked'
                    : summariseItems(reportsOn(r, 0)).filter(
                        (x) => x.score !== null && x.score < 0.75,
                      ).length || ''}
                </span>
                <RoomStrip list={today.get(r.id)!} />
              </button>
            </li>
          ))}
        </ul>
        <button
          data-press="none"
          className="plus"
          aria-current={page === 'add' || undefined}
          onClick={() => go('add')}
        >
          {page === 'add' && mark}
          <PlusIcon width={18} height={18} />
          <span>Add class</span>
        </button>
        {away && (
          <div className="foot">
            <button data-press="none" className="seek" onClick={undo}>
              Restore {away.room.name}
            </button>
          </div>
        )}
      </nav>
      <PhoneList />
      <main style={{ '--hue': room?.hue ?? '#2f6fde' } as CSSProperties}>
        {page === 'add' || !room ? (
          <AddRoom
            onDone={(r) => {
              setRooms((x) => [...x, r]);
              setId(r.id);
              go('invite');
            }}
            onClose={rooms.length ? () => go('results') : undefined}
            m={m}
          />
        ) : locked ? (
          <Unlock key={room.id} room={room} onOpen={() => change({ locked: false })} />
        ) : page === 'invite' ? (
          <>
            <Head
              acts={
                <Button variant="ghost" onClick={() => go('results')}>
                  Done
                </Button>
              }
            >
              <span className="name">Invite to {room.name}</span>
            </Head>
            {topStrip}
            <div className="sets-page">
              <div className="slip">
                <div className="slip-link">
                  <b>
                    <output className="room-code" aria-label="Class code">
                      {room.code}
                    </output>
                    <span className="slip-line" />
                  </b>
                  <p role="status">
                    {said || 'Pupils enter this in Add course and choose whether to share answers.'}
                  </p>
                  <div className="two">
                    <Button
                      variant="primary"
                      size="lg"
                      onClick={async () =>
                        say(
                          (await copyText(room.code))
                            ? 'Code copied'
                            : 'Couldn’t copy the code. Select it instead.',
                        )
                      }
                    >
                      Copy code
                    </Button>
                    <Button
                      variant="secondary"
                      size="lg"
                      onClick={async () =>
                        say(
                          (await copyText(`https://getlacuna.app/s/${room.code}`))
                            ? 'Join link copied'
                            : 'Could not copy the link',
                        )
                      }
                    >
                      Copy link
                    </Button>
                  </div>
                </div>
                <button
                  ref={qr}
                  data-press="none"
                  className="qr"
                  aria-label="Show the code to the whole room"
                  onClick={() => setBig(true)}
                >
                  <QRCode
                    value={`https://getlacuna.app/s/${room.code}`}
                    size={148}
                    bgColor="#fff"
                    fgColor="#111"
                    level="M"
                  />
                </button>
              </div>
              <dl className="terms">
                <div>
                  <dt>You see</dt>
                  <dd>
                    Each pupil’s answers in {room.course}, their marks and the name they entered.
                  </dd>
                </div>
                <div>
                  <dt>You don’t</dt>
                  <dd>See other courses or data from pupils who haven’t agreed.</dd>
                </div>
                <div>
                  <dt>We keep</dt>
                  <dd>Encrypted reports for 12 weeks. Only your recovery code opens them.</dd>
                </div>
              </dl>
            </div>
            {big && (
              <Board
                url={`getlacuna.app/s/${room.code}`}
                text={room.code}
                name={room.name}
                from={qr.current?.getBoundingClientRect()}
                m={m}
                onClose={() => {
                  setBig(false);
                  qr.current?.focus({ preventScroll: true });
                }}
              />
            )}
          </>
        ) : page === 'settings' ? (
          <>
            <Head
              acts={
                <Button variant="ghost" onClick={() => go('results')}>
                  Done
                </Button>
              }
            >
              <span className="name">{room.name}</span>
            </Head>
            {topStrip}
            <div className="sets-page">
              <div className="sets">
                <div className="group">
                  <Line name="Class name">
                    <input
                      className="line"
                      aria-label="Class name"
                      maxLength={80}
                      value={room.name}
                      onChange={(e) => change({ name: e.target.value })}
                    />
                  </Line>
                  <Line name="Course">
                    <span>{room.course}</span>
                  </Line>
                  <Line name="Recovery file">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => say('Recovery file saved')}
                    >
                      Save a copy
                    </Button>
                    <span className="aside" role="status">
                      {said || 'New computers need this file and your recovery code.'}
                    </span>
                  </Line>
                  <Line name="Lock">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        change({ locked: true });
                        go('results');
                      }}
                    >
                      Lock now
                    </Button>
                    <span className="aside">You’ll need your recovery code next time</span>
                  </Line>
                </div>
                <div className="group">
                  <Line name="Remove">
                    {asking ? (
                      <>
                        <Button variant="secondary" size="sm" onClick={remove}>
                          Remove
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => ask(false)}>
                          Keep
                        </Button>
                        <span className="aside">You and your pupils keep your copies</span>
                      </>
                    ) : (
                      <Button variant="ghost" size="sm" className="-ml-3" onClick={() => ask(true)}>
                        Remove from this computer
                      </Button>
                    )}
                  </Line>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <header>
              <h1 className="crumb">
                {asked || who ? (
                  <button data-press="none" className="name" onClick={() => leave()}>
                    {room.name}
                  </button>
                ) : (
                  <span className="name">{room.name}</span>
                )}
              </h1>
              <span className="acts tight">
                <SegmentedPills
                  label="View"
                  value={view}
                  options={[
                    { value: 'questions', label: 'Questions' },
                    { value: 'pupils', label: 'Pupils' },
                    { value: 'days', label: 'Days' },
                  ]}
                  onChange={show}
                />
                <button
                  data-press="none"
                  className="gear"
                  aria-label="Class settings"
                  title="Class settings (,)"
                  onClick={() => go('settings')}
                >
                  <SettingsIcon width={20} height={20} />
                </button>
              </span>
            </header>
            {(asked || who) && (
              <h2 className="put" key={item + pupil}>
                {asked ? asked.prompt : who!.pupil.label}
              </h2>
            )}
            {!of ? (
              <div className="study">
                <div className="words">
                  <h2>No reports yet</h2>
                  <p>Pupils must join and agree to share answers.</p>
                </div>
              </div>
            ) : (
              <div
                ref={field}
                className={`plot ${asked || who ? 'opened' : view}`}
                data-kind={view}
                onPointerMove={point}
                onPointerLeave={() => setOver(undefined)}
              >
                {!sent && view !== 'days' ? (
                  <p className="none">No reports {back === 0 ? 'yet today' : 'that day'}</p>
                ) : asked ? (
                  groups.slice(0, 5).map((g) => (
                    <div key={g.answer + g.score} className="given">
                      <span>
                        <b>{g.answer || 'No answer'}</b>
                        <small>{names(g.answers.map((a) => a.report.pupil.label))}</small>
                      </span>
                      {slot(
                        g.answers.map((a) => keyOf(a.report.pupil.id, a.event.itemId)),
                        Math.max(12, ...groups.map((x) => x.answers.length)),
                      )}
                      <span className="n">
                        {g.answers[0]!.event.earned === null
                          ? '–'
                          : `${g.answers[0]!.event.earned} of ${g.answers[0]!.event.available}`}
                      </span>
                    </div>
                  ))
                ) : who ? (
                  [...who.events]
                    .sort((a, b) => (eventScore(a) ?? 2) - (eventScore(b) ?? 2))
                    .map((e) => (
                      <div key={e.itemId} className="given">
                        <span>
                          <b>{e.prompt}</b>
                          <small>{e.answer}</small>
                        </span>
                        {slot([keyOf(who.pupil.id, e.itemId)], 1)}
                        <span className="n">
                          {e.earned === null ? '–' : `${e.earned} of ${e.available}`}
                        </span>
                      </div>
                    ))
                ) : view === 'questions' ? (
                  items.map((x) => (
                    <button
                      key={x.itemId}
                      data-row=""
                      data-press="none"
                      onClick={() => {
                        setItem(x.itemId);
                        setOver(undefined);
                      }}
                    >
                      <span className="name">{x.prompt}</span>
                      {slot(
                        list
                          .filter((a) => a.item === x.itemId)
                          .sort(byScore)
                          .map((a) => a.k),
                        sent,
                      )}
                      <span className="n">{percent(x.score)}</span>
                    </button>
                  ))
                ) : view === 'pupils' ? (
                  pupils.map((r) => (
                    <button
                      key={r.pupil.id}
                      data-row=""
                      data-press="none"
                      onClick={() => {
                        setPupil(r.pupil.id);
                        setOver(undefined);
                      }}
                    >
                      <span className="name">{r.pupil.label}</span>
                      {slot(
                        items.map((x) => keyOf(r.pupil.id, x.itemId)),
                        items.length,
                      )}
                      <span className="n">{percent(pupilScore(r))}</span>
                    </button>
                  ))
                ) : (
                  fortnight.map((d, n) => {
                    const b = DAYS - 1 - n;
                    return (
                      <button
                        key={n}
                        data-day={n}
                        data-row=""
                        data-press="none"
                        aria-label={`${nice(b)}, ${count(d.length, 'report')}`}
                        aria-pressed={b === back}
                        onPointerEnter={() => setOver(`day${n}`)}
                        onFocus={(e) => {
                          if (e.currentTarget.matches(':focus-visible')) setOver(`day${n}`);
                        }}
                        onBlur={() => setOver(undefined)}
                        onClick={() => {
                          setBack(b);
                          setView('questions');
                          setOver(undefined);
                        }}
                      >
                        <span className="slot" data-of="" />
                        <small>
                          {b === 0
                            ? 'Today'
                            : new Date(`${dayOf(b)}T12:00`).toLocaleDateString('en-GB', {
                                weekday: 'short',
                              })}
                        </small>
                      </button>
                    );
                  })
                )}
              </div>
            )}
            {of > 0 && (
              <div className="say" role="status">
                <h2>{told[0]}</h2>
                <p>{told[1]}</p>
              </div>
            )}
            <div className="act walk">
              {of > 0 && view !== 'days' && (
                <div className="days-by">
                  <Button
                    variant="ghost"
                    aria-label="Day before"
                    title="Day before ([)"
                    disabled={back === DAYS - 1}
                    onClick={() => day(1)}
                  >
                    ←
                  </Button>
                  <button data-press="none" onClick={() => show('days')}>
                    {nice(back)}
                  </button>
                  <Button
                    variant="ghost"
                    aria-label="Day after"
                    title="Day after (])"
                    disabled={back === 0}
                    onClick={() => day(-1)}
                  >
                    →
                  </Button>
                </div>
              )}
              <Button
                className={of ? 'aside-act' : ''}
                variant={of ? 'ghost' : 'primary'}
                size={of ? undefined : 'lg'}
                onClick={() => go('invite')}
              >
                Invite pupils
              </Button>
            </div>
          </>
        )}
      </main>
      <canvas ref={sheet} className="bars" aria-hidden="true" />
      <div id="bar" onMouseDown={(e) => e.preventDefault()}>
        <button onClick={() => setDark(!dark)}>{dark ? 'Light' : 'Dark'}</button>
        <button
          onClick={() => {
            location.search = '';
          }}
        >
          Reset
        </button>
        <button
          onClick={() => {
            location.href = '/quiet.html';
          }}
        >
          Student app
        </button>
      </div>
    </>
  );
}

const tidy = (s: string) =>
  (
    s
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 24)
      .match(/.{1,4}/g) ?? []
  ).join(' ');
/** The key never leaves this computer, so without the code nobody can read a class. */
function Unlock({ room, onOpen }: { room: Room; onOpen: () => void }) {
  const [code, setCode] = useState(''),
    [wrong, setWrong] = useState(false),
    whole = code.length === 29,
    box = useRef<HTMLInputElement>(null);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, []);
  const open = () => {
    if (!whole) return;
    if (code === room.recovery) onOpen();
    else setWrong(true);
  };
  return (
    <>
      <Head>
        <span className="name">{room.name}</span>
      </Head>
      <div className="study">
        <div className="words">
          <input
            ref={box}
            className="code long"
            aria-label="Recovery code"
            aria-invalid={wrong}
            placeholder="Recovery code"
            autoComplete="off"
            spellCheck={false}
            value={code}
            onChange={(e) => {
              setWrong(false);
              setCode(tidy(e.target.value));
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') open();
            }}
          />
          <p className="hush" role="status">
            {wrong
              ? 'Wrong code. Check your saved recovery code.'
              : 'Enter your 24 saved letters and numbers.'}
          </p>
          <Button
            variant="ghost"
            className="sample"
            onClick={() => {
              setWrong(false);
              setCode(room.recovery);
            }}
          >
            Fill in the sample code
          </Button>
        </div>
        <div className="last act">
          <Button
            variant="primary"
            size="lg"
            className="w-full max-w-md"
            disabled={!whole}
            onClick={open}
          >
            Open class
          </Button>
        </div>
      </div>
    </>
  );
}

/** A course link makes a class, or a recovery file brings one back. The code is shown once, so it has to be kept before going on. */
function AddRoom({
  onDone,
  onClose,
  m,
}: {
  onDone: (r: Room) => void;
  onClose?: () => void;
  m: number;
}) {
  const [link, setLink] = useState(''),
    [made, setMade] = useState<Room>(),
    [kept, keep] = useState({ code: false, file: false }),
    [said, say] = useState(''),
    box = useRef<HTMLInputElement>(null),
    code = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, []);
  const good = /^(https?:\/\/)?getlacuna\.app\/s\/[\w-]{4,}$/i.test(link.trim()),
    both = kept.code && kept.file;
  const make = () => {
    if (good) setMade(freshRoom('New Biology class', 'Biology', '#2f6fde'));
  };
  useLayoutEffect(() => {
    if (made && m)
      code.current!.querySelectorAll('span').forEach((el, i) =>
        el.animate(
          [
            { opacity: 0, transform: 'translateY(14px)' },
            { opacity: 1, transform: 'none' },
          ],
          {
            duration: 300 * m,
            delay: 20 * i * m,
            easing: 'cubic-bezier(.3, 1.3, .4, 1)',
            fill: 'backwards',
          },
        ),
      );
  }, [made, m]);
  if (made)
    return (
      <>
        <Head>
          <span className="name">Keep these safe</span>
        </Head>
        <div className="study">
          <div className="words">
            <h2 ref={code} className="recovery" aria-label={`Recovery code ${made.recovery}`}>
              {made.recovery.split(' ').map((x) => (
                <span key={x}>{x}</span>
              ))}
            </h2>
            <p className="hush" role="status">
              {said ||
                'You need both on another computer. We show the code once and can’t retrieve it.'}
            </p>
            <div className="two keepers">
              <Button
                variant={kept.code ? 'secondary' : 'primary'}
                size="lg"
                onClick={async () => {
                  const ok = await copyText(made.recovery);
                  if (!ok) say('Couldn’t copy. Write down the code first.');
                  keep({ ...kept, code: true });
                }}
              >
                {kept.code ? 'Code copied' : 'Copy code'}
              </Button>
              <Button
                variant={kept.file ? 'secondary' : 'primary'}
                size="lg"
                onClick={() => keep({ ...kept, file: true })}
              >
                {kept.file ? 'File saved' : 'Save file'}
              </Button>
            </div>
          </div>
          <div className="last act">
            <Button
              variant={both ? 'primary' : 'secondary'}
              size="lg"
              className="w-full max-w-md"
              disabled={!both}
              onClick={() => onDone(made)}
            >
              Go to class
            </Button>
          </div>
        </div>
      </>
    );
  return (
    <>
      <Head
        acts={
          onClose && (
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
          )
        }
      >
        <span className="name">Add class</span>
      </Head>
      <div className="study">
        <div className="words">
          <input
            ref={box}
            className="ask"
            aria-label="Course link"
            placeholder="Course link"
            autoComplete="off"
            spellCheck={false}
            value={link}
            onChange={(e) => setLink(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') make();
            }}
          />
          <p className="hush">Open the course in Lacuna and choose Share.</p>
          <Button
            variant="ghost"
            className="sample"
            onClick={() => setLink('getlacuna.app/s/k7p2-9xq4')}
          >
            Fill in a sample link
          </Button>
        </div>
        <div className="last act two">
          <Button variant="primary" size="lg" disabled={!good} onClick={make}>
            Create class
          </Button>
          <Button
            variant="ghost"
            onClick={() =>
              onDone({ ...freshRoom('8D Biology', 'Biology', '#2f6fde'), locked: true })
            }
          >
            I have a recovery file
          </Button>
        </div>
      </div>
    </>
  );
}

installPressFeedback();
createRoot(document.getElementById('root')!).render(
  <LazyMotion features={() => import('../motionFeatures').then((x) => x.default)}>
    <Gaps />
  </LazyMotion>,
);
