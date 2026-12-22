// PROTOTYPE, throwaway. Settings: one row per setting, and the rest of the page shows what it does.
import { useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import { COURSES, type Course } from './data';
import { Button } from '../components/ui/Button';
import { SegmentedPills } from '../components/ui/SegmentedPills';
import { Toggle } from '../components/ui/Toggle';
import { Permit } from './permit';
import { ACCENTS } from '../state/AccentContext';
import { FONT_SCALE_STEPS } from '../state/FontScaleContext';
import { PALETTES, type PaletteId } from '../state/themePalettes';
import { speedMultiplier, useMotionSpeed, type MotionSpeed } from '../state/motionSpeed';

export const SECTIONS = ['Course', 'Look', 'Studying', 'Data', 'Connections', 'Keys'] as const;
export type Section = (typeof SECTIONS)[number];

/** Everything a letter can do. `study` ones only count while a card is on screen. */
export const ACTIONS = [
  { id: 'show', key: ' ', study: true },
  { id: 'again', key: '1', study: true },
  { id: 'hard', key: '2', study: true },
  { id: 'good', key: '3', study: true },
  { id: 'easy', key: '4', study: true },
  { id: 'undo', key: 'u' },
  { id: 'edit', key: 'e' },
  { id: 'new', key: 'n' },
  { id: 'hide', key: 'f' },
  { id: 'next', key: 'j' },
  { id: 'prev', key: 'k' },
  { id: 'study', key: 's' },
  { id: 'lessons', key: 'l' },
  { id: 'questions', key: 'q' },
  { id: 'cards', key: 'c' },
  { id: 'progress', key: 'p' },
  { id: 'exams', key: 'x' },
  { id: 'every', key: 'a' },
  { id: 'course', key: '+' },
  { id: 'search', key: '/' },
  { id: 'settings', key: ',' },
  { id: 'help', key: '?' },
] as const satisfies readonly { id: string; key: string; study?: boolean }[];
export type Action = (typeof ACTIONS)[number]['id'];
export type Keys = Record<Action, string>;
export const KEYS_AS_MADE = Object.fromEntries(ACTIONS.map((a) => [a.id, a.key])) as Keys;
export const cap = (k: string) => (k === ' ' ? 'Space' : k.toUpperCase());
/** The key as Lacuna was made, for whatever the learner has chosen. A key that was moved away does nothing. */
export function meant(k: string, keys: Keys, studying: boolean): string {
  const live = ACTIONS.filter((a) => studying || !('study' in a)),
    hit = live.find((a) => keys[a.id] === k);
  return hit ? hit.key : live.some((a) => a.key === k) ? '' : k;
}
const NAMES: Record<Action, string> = {
  show: 'Show answer',
  again: 'Again',
  hard: 'Hard',
  good: 'Good',
  easy: 'Easy',
  undo: 'Undo',
  edit: 'Edit',
  new: 'New card, lesson or exam',
  hide: 'Hide or show courses',
  next: 'Next',
  prev: 'Previous',
  study: 'Study',
  lessons: 'Lessons',
  questions: 'Questions',
  cards: 'Cards',
  progress: 'Progress',
  exams: 'Exams',
  every: 'Every course',
  course: 'Add course',
  search: 'Search',
  settings: 'Settings',
  help: 'Shortcuts',
};
const GRADES: Action[] = ['again', 'hard', 'good', 'easy'];

export interface Prefs {
  theme: 'auto' | 'light' | 'dark';
  palette: PaletteId;
  accent: string;
  scale: number;
  by: 'course' | 'type' | 'reveal';
  strict: 'lenient' | 'standard' | 'exact';
  grades: 'manual' | 'silent';
  hide: boolean;
  autoplay: boolean;
  rate: string;
  aloud: boolean;
  work: number;
  short: number;
  long: number;
  breaks: boolean;
  practice: boolean;
  final: string;
  usage: boolean;
  keys: Keys;
  /** AI marking. Until someone has chosen, the first answer that needs it asks. */
  jev: 'ask' | 'on' | 'off';
}
export const PREFS: Prefs = {
  theme: 'auto',
  palette: 'volt',
  accent: 'default',
  scale: 1,
  by: 'course',
  strict: 'lenient',
  grades: 'manual',
  hide: true,
  autoplay: true,
  rate: '1',
  aloud: false,
  work: 25,
  short: 5,
  long: 15,
  breaks: false,
  practice: true,
  final: 'ask',
  usage: true,
  keys: KEYS_AS_MADE,
  jev: 'on',
};
/** What belongs to one course. */
export interface Mine {
  target: number;
  aim: string;
  unlock: string;
  practice: boolean;
  board: string;
  spec: string;
  far: number;
  near: number;
  window: number;
  gap: number;
  first: boolean;
  vary: boolean;
}
export const MINE: Mine = {
  target: 90,
  aim: 'marks',
  unlock: 'open',
  practice: true,
  board: '',
  spec: '',
  far: 8,
  near: 4,
  window: 14,
  gap: 2,
  first: false,
  vary: true,
};
/** How much longer a card can wait at one target than at 90%, along the forgetting curve. */
export const stretch = (target: number) => ((target / 100) ** -2 - 1) / (0.9 ** -2 - 1);
export interface Copy {
  id: number;
  at: Date;
  /** Cards studied that day by then. */ done: number;
  take: () => void;
}
/** Something just removed or replaced, and the way back. */
export interface Slip {
  label: string;
  run: () => void;
}

/** For search. The words after the name are other things people might type. */
export const FINDABLE: [Section, string, string, string?][] = [
  ['Course', 'name', 'Course name', 'rename'],
  ['Course', 'colour', 'Course colour', 'color hue'],
  ['Course', 'target', 'Target recall', 'retention workload daily how many cards'],
  ['Course', 'aim', 'Aim for', 'exam objective best marks secure topics'],
  ['Course', 'unlock', 'Open lessons', 'unlock linear order'],
  ['Course', 'practice', 'Practice between lessons', 'auto-practice'],
  ['Course', 'board', 'Exam board and specification', 'aqa ocr edexcel'],
  ['Course', 'timing', 'Practice timing', 'backlog revision period gap'],
  ['Course', 'first', 'Learn new cards first'],
  ['Course', 'vary', 'Vary review intervals', 'fuzz'],
  ['Course', 'fit', 'Fit to my memory', 'optimise fsrs scheduling'],
  ['Course', 'techniques', 'Exam techniques'],
  ['Course', 'source', 'Shared course', 'link detach update source teacher'],
  ['Course', 'merge', 'Merge courses', 'combine'],
  ['Course', 'remove', 'Archive or delete course', 'remove'],
  ['Look', 'theme', 'Light or dark', 'appearance mode night system'],
  ['Look', 'palette', 'Theme', 'palette volt graphite paper tidal heather'],
  ['Look', 'accent', 'Accent colour', 'color lime'],
  ['Look', 'scale', 'Text size', 'font bigger larger zoom'],
  ['Look', 'speed', 'Motion', 'animation speed slow fast'],
  ['Studying', 'by', 'Answer cards by', 'typing type reveal'],
  ['Studying', 'strict', 'Typed answers', 'strictness spelling lenient exact punctuation capitals'],
  ['Studying', 'grades', 'Grade with', 'yes no again hard good easy'],
  ['Studying', 'hide', 'Hide courses while studying', 'focus mode sidebar'],
  ['Studying', 'autoplay', 'Play sounds automatically', 'audio autoplay'],
  ['Studying', 'rate', 'Sound speed', 'audio playback'],
  ['Studying', 'aloud', 'Recite lines aloud', 'recitation'],
  ['Studying', 'work', 'Focus timer', 'pomodoro break'],
  ['Studying', 'newer', 'New courses', 'defaults'],
  ['Data', 'copies', 'Restore points', 'backup back up'],
  ['Data', 'folder', 'Copy to a folder', 'mirror backup'],
  ['Data', 'sync', 'Sync devices', 'pair qr passphrase phone'],
  ['Data', 'file', 'Export or import', 'download file backup'],
  ['Data', 'shelf', 'Archived courses'],
  ['Data', 'usage', 'Share usage figures', 'analytics privacy telemetry'],
  ['Connections', 'jev', 'AI marking', 'jev automatic typed answers privacy'],
  ['Connections', 'mcp', 'Assistants', 'mcp claude server'],
  ['Connections', 'install', 'Install and updates', 'desktop app offline version'],
  ['Connections', 'feedback', 'Send feedback', 'bug report'],
  ['Keys', 'show', 'Change shortcuts', 'keyboard rebind keys'],
];

function Row({
  id,
  name,
  children,
  top,
}: {
  id: string;
  name: string;
  children: ReactNode;
  top?: boolean;
}) {
  return (
    <div className={`set${top ? ' top' : ''}`} data-row={id}>
      <span className="what">{name}</span>
      <div className="how">{children}</div>
    </div>
  );
}
function Group({ name, children }: { name?: string; children: ReactNode }) {
  return (
    <section className="group">
      {name && <h2>{name}</h2>}
      {children}
    </section>
  );
}
/** A handful of choices shown rather than named. Arrows move the choice. */
function Shown({
  label,
  value,
  options,
  onChange,
  className,
  children,
}: {
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (v: string) => void;
  className: string;
  children: (v: string) => ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null),
    at = options.findIndex((o) => o.value === value);
  const move = (e: KeyboardEvent) => {
    const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const to = (Math.max(0, at) + d + options.length) % options.length;
    onChange(options[to]!.value);
    root.current!.querySelectorAll<HTMLElement>('[role=radio]')[to]?.focus();
  };
  return (
    <div ref={root} role="radiogroup" aria-label={label} className={className} onKeyDown={move}>
      {options.map((o, i) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={i === at}
          aria-label={o.label}
          title={o.label}
          tabIndex={i === Math.max(0, at) ? 0 : -1}
          onClick={() => onChange(o.value)}
        >
          {children(o.value)}
        </button>
      ))}
    </div>
  );
}
function Slide({
  label,
  value,
  min,
  max,
  step = 1,
  unit,
  onChange,
  children,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit: string;
  onChange: (n: number) => void;
  children?: ReactNode;
}) {
  const text =
    unit === '%' ? `${value}%` : `${value} ${value === 1 ? unit.replace(/s$/, '') : unit}`;
  return (
    <>
      <input
        type="range"
        aria-label={label}
        aria-valuetext={text}
        min={min}
        max={max}
        step={step}
        value={value}
        style={{ '--at': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
      <output>{text}</output>
      {children}
    </>
  );
}
/** Steps that stay as they are in the app, so they are not built again here. */
function Same({ children }: { children: string }) {
  const [said, say] = useState(false);
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => say(true)}>
        {children}
      </Button>
      <span role="status" className="aside">
        {said && 'Not built here. The app’s own steps would open'}
      </span>
    </>
  );
}

const HUES = [...COURSES.map((c) => ({ value: c.hue, label: c.name }))].map((h, i) => ({
  value: h.value,
  label: ['Red', 'Teal', 'Amber', 'Purple', 'Blue', 'Pink', 'Green', 'Indigo', 'Cyan', 'Stone'][i]!,
}));
const BARS = [1, 0.92, 0.84, 0.72, 0.58, 0.4, 0.26];
const stamp = (d: Date) =>
  `${d.toDateString() === new Date().toDateString() ? 'Today' : d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, ${d.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}`;

/** The chart's bars stand up again, at the speed just chosen. */
export function rise(speed: MotionSpeed) {
  const m = speedMultiplier(speed),
    bars = [...document.querySelectorAll<HTMLElement>('main .strip.live i')];
  if (!m) return;
  bars.forEach((el, i) => {
    el.getAnimations().forEach((a) => a.cancel());
    el.animate([{ transform: 'scaleY(0)' }, { transform: el.style.transform }], {
      duration: 500 * m,
      delay: (110 * i * m) / bars.length,
      easing: 'linear(0, .3 10%, .8 23%, 1.06 35%, 1.1 43%, 1.04 58%, .985 74%, 1)',
      fill: 'backwards',
    });
  });
}

export function Settings({
  section,
  prefs,
  set,
  course,
  mine,
  setMine,
  onCourse,
  onTarget,
  due,
  minutes,
  exams,
  onExams,
  dark,
  m,
  more,
  setMore,
  copies,
  onCopy,
  shelf,
  onShelf,
  onRemove,
  slip,
  onSide,
  shared,
}: {
  section: Section;
  prefs: Prefs;
  set: (p: Partial<Prefs>) => void;
  course: Course;
  mine: Mine;
  setMine: (p: Partial<Mine>) => void;
  onCourse: (to: { name?: string; hue?: string }) => void;
  onTarget: (n: number) => void;
  due: number;
  minutes: number;
  exams: string;
  onExams: () => void;
  dark: boolean;
  m: number;
  more: boolean;
  setMore: (v: boolean) => void;
  copies: Copy[];
  onCopy: () => void;
  shelf: Course[];
  onShelf: (c: Course) => void;
  onRemove?: (how: 'archived' | 'deleted') => void;
  slip?: Slip;
  onSide: (to: 'share' | 'updates' | 'merge' | 'bring') => void;
  /** What the shared-course button says. */ shared: string;
}) {
  const root = useRef<HTMLDivElement>(null),
    [speed, setSpeed] = useMotionSpeed();
  const [listening, listen] = useState<Action>(),
    [note, tell] = useState(''),
    [terms, setTerms] = useState(false);
  // Up and down go from row to row; left and right belong to the row.
  const walk = (e: KeyboardEvent) => {
    if (listening || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp')) return;
    e.preventDefault();
    e.stopPropagation();
    stepRow(root.current!, e.key === 'ArrowDown' ? 1 : -1);
  };
  const across = (e: KeyboardEvent) => {
    const t = e.target as HTMLElement,
      d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!d || t.matches('input, [role=radio]')) return;
    const list = [...(t.closest('.how')?.querySelectorAll<HTMLElement>('button') ?? [])];
    list[list.indexOf(t) + d]?.focus();
    e.preventDefault();
  };
  const hear = (id: Action) => (e: KeyboardEvent) => {
    if (listening !== id) return;
    if (e.key === 'Tab') {
      listen(undefined);
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      listen(undefined);
      tell('');
      return;
    }
    if (['Shift', 'Meta', 'Control', 'Alt', 'CapsLock'].includes(e.key)) return;
    if (e.key.length !== 1) {
      tell('Use a letter, symbol or Space');
      return;
    }
    const k = e.key.toLowerCase(),
      was = prefs.keys[id],
      other = ACTIONS.find((a) => a.id !== id && prefs.keys[a.id] === k)?.id;
    if (/\d/.test(k) && !GRADES.includes(id)) {
      tell('Numbers select grades and views');
      return;
    }
    if (other && /\d/.test(was) && !GRADES.includes(other)) {
      tell(`${cap(k)} is already ${NAMES[other]}`);
      return;
    }
    set({ keys: { ...prefs.keys, [id]: k, ...(other ? { [other]: was } : {}) } });
    listen(undefined);
    tell(other ? `${NAMES[other]} is now ${cap(was)}` : '');
  };
  const key = (id: Action, shown?: string) => (
    <button
      key={id}
      type="button"
      className="cap"
      data-listening={listening === id || undefined}
      aria-label={`${NAMES[id]}: ${listening === id ? 'press a key' : cap(prefs.keys[id])}`}
      onClick={() => {
        listen(id);
        tell('');
      }}
      onBlur={() => listen(undefined)}
      onKeyDown={hear(id)}
    >
      {shown && <span>{shown}</span>}
      <kbd>{listening === id ? 'Press a key' : cap(prefs.keys[id])}</kbd>
    </button>
  );
  const keyRow = (id: Action, name = NAMES[id]) => (
    <Row key={id} id={id} name={name}>
      {key(id)}
    </Row>
  );
  const pills = <T extends string>(
    label: string,
    value: T,
    options: [T, string][],
    onChange: (v: T) => void,
  ) => (
    <SegmentedPills
      label={label}
      value={value}
      options={options.map(([value, label]) => ({ value, label }))}
      onChange={onChange}
      motionMultiplier={m}
    />
  );
  const flip = (label: string, checked: boolean, onChange: (v: boolean) => void) => (
    <Toggle ariaLabel={label} checked={checked} onChange={onChange} />
  );
  const line = (
    label: string,
    value: string,
    onChange: (v: string) => void,
    more?: { placeholder?: string; empty?: string },
  ) => (
    <input
      className="line"
      aria-label={label}
      placeholder={more?.placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={() => {
        if (!value.trim() && more?.empty) onChange(more.empty);
      }}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== 'Escape') return;
        e.preventDefault();
        e.stopPropagation();
        e.currentTarget.blur();
      }}
    />
  );
  const changed = ACTIONS.some((a) => prefs.keys[a.id] !== a.key);

  return (
    <div className="sets-page">
      <div ref={root} className="sets" key={section} onKeyDownCapture={walk} onKeyDown={across}>
        {section === 'Course' && (
          <>
            <Group>
              <Row id="name" name="Name">
                {line('Course name', course.name, (name) => onCourse({ name }), {
                  empty: 'Untitled course',
                })}
              </Row>
              <Row id="colour" name="Colour">
                <Shown
                  label="Colour"
                  className="dots"
                  value={course.hue}
                  options={HUES}
                  onChange={(hue) => onCourse({ hue })}
                >
                  {(h) => <i style={{ background: h }} />}
                </Shown>
              </Row>
            </Group>
            <Group>
              <Row id="target" name="Target recall">
                <Slide
                  label="Target recall"
                  value={mine.target}
                  min={80}
                  max={97}
                  unit="%"
                  onChange={onTarget}
                >
                  <span className="aside" role="status">
                    {due ? `${due} due, about ${minutes} min` : 'Nothing due today'}
                  </span>
                </Slide>
              </Row>
              <Row id="aim" name="Aim for">
                {pills(
                  'Aim for',
                  mine.aim,
                  [
                    ['marks', 'Best overall recall'],
                    ['topics', 'Secure topics'],
                  ],
                  (aim) => setMine({ aim }),
                )}
              </Row>
              <Row id="exams" name="Exams">
                <Button variant="secondary" size="sm" onClick={onExams}>
                  {exams}
                </Button>
              </Row>
            </Group>
            <Group>
              <Row id="unlock" name="Open lessons">
                {pills(
                  'Open lessons',
                  mine.unlock,
                  [
                    ['open', 'All at once'],
                    ['semi-linear', 'One after another'],
                    ['linear', 'By date'],
                  ],
                  (unlock) => setMine({ unlock }),
                )}
              </Row>
              <Row id="practice" name="Practice between lessons">
                {flip('Practice between lessons', mine.practice, (practice) =>
                  setMine({ practice }),
                )}
              </Row>
            </Group>
            {more ? (
              <>
                <Group>
                  <Row id="board" name="Exam board">
                    {line('Exam board', mine.board, (board) => setMine({ board }), {
                      placeholder: 'AQA',
                    })}
                  </Row>
                  <Row id="spec" name="Specification">
                    {line('Specification', mine.spec, (spec) => setMine({ spec }), {
                      placeholder: '8062',
                    })}
                  </Row>
                </Group>
                <Group name="Practice timing">
                  <Row id="timing" name="Practise when there is">
                    <Slide
                      label="Practise when there is"
                      value={mine.far}
                      min={1}
                      max={30}
                      unit="min due"
                      onChange={(far) => setMine({ far })}
                    />
                  </Row>
                  <Row id="near" name="Near an exam">
                    <Slide
                      label="Near an exam"
                      value={mine.near}
                      min={1}
                      max={30}
                      unit="min due"
                      onChange={(near) => setMine({ near })}
                    />
                  </Row>
                  <Row id="window" name="Near means within">
                    <Slide
                      label="Near means within"
                      value={mine.window}
                      min={1}
                      max={60}
                      unit="days"
                      onChange={(window) => setMine({ window })}
                    />
                  </Row>
                  <Row id="gap" name="At least every">
                    <Slide
                      label="At least every"
                      value={mine.gap}
                      min={1}
                      max={10}
                      unit="lessons"
                      onChange={(gap) => setMine({ gap })}
                    />
                  </Row>
                </Group>
                <Group name="Scheduling">
                  <Row id="first" name="Learn new cards first">
                    {flip('Learn new cards first', mine.first, (first) => setMine({ first }))}
                  </Row>
                  <Row id="vary" name="Vary review intervals">
                    {flip('Vary review intervals', mine.vary, (vary) => setMine({ vary }))}
                  </Row>
                  <Row id="fit" name="Fit to my memory">
                    <Same>Optimise</Same>
                  </Row>
                </Group>
                <Group>
                  <Row id="techniques" name="Exam techniques">
                    <Same>Choose techniques</Same>
                  </Row>
                  <Row id="source" name="Shared course">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => onSide(shared.startsWith('Review') ? 'updates' : 'share')}
                    >
                      {shared}
                    </Button>
                  </Row>
                  <Row id="merge" name="Merge">
                    <Button variant="secondary" size="sm" onClick={() => onSide('merge')}>
                      Merge courses
                    </Button>
                  </Row>
                </Group>
                <Group>
                  <Row id="remove" name="Remove">
                    <Button
                      variant="secondary"
                      size="sm"
                      disabled={!onRemove}
                      onClick={() => onRemove?.('archived')}
                    >
                      Archive
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!onRemove}
                      onClick={() => onRemove?.('deleted')}
                    >
                      Delete
                    </Button>
                  </Row>
                </Group>
              </>
            ) : (
              <Group>
                <Row id="more" name="">
                  <Button
                    variant="ghost"
                    size="sm"
                    className="open"
                    onClick={() => {
                      setMore(true);
                      requestAnimationFrame(() => focusRow('board'));
                    }}
                  >
                    More for this course
                  </Button>
                </Row>
              </Group>
            )}
          </>
        )}

        {section === 'Look' && (
          <Group>
            <Row id="theme" name="Appearance">
              {pills(
                'Appearance',
                prefs.theme,
                [
                  ['auto', 'System'],
                  ['light', 'Light'],
                  ['dark', 'Dark'],
                ],
                (theme) => set({ theme }),
              )}
            </Row>
            <Row id="palette" name="Theme" top>
              <Shown
                label="Theme"
                className="themes"
                value={prefs.palette}
                options={PALETTES.map((p) => ({ value: p.key, label: p.label }))}
                onChange={(v) => set({ palette: v as PaletteId })}
              >
                {(v) => (
                  <>
                    <span
                      className={`plate${dark ? ' dark' : ''}`}
                      data-theme-preview=""
                      data-palette={v}
                      data-accent={prefs.accent === 'default' ? undefined : prefs.accent}
                      style={{ '--hue': course.hue } as CSSProperties}
                    >
                      {BARS.map((h, i) => (
                        <i
                          key={h}
                          className={i === 1 || i === 2 ? 'fresh' : i > 4 ? 'due' : ''}
                          style={{ height: `${h * 100}%` }}
                        />
                      ))}
                    </span>
                    <span>{PALETTES.find((p) => p.key === v)!.label}</span>
                  </>
                )}
              </Shown>
            </Row>
            <Row id="accent" name="Accent">
              <Shown
                label="Accent"
                className="dots"
                value={prefs.accent}
                options={[
                  { value: 'default', label: 'From the theme' },
                  ...ACCENTS.map((a) => ({ value: a.key, label: a.label })),
                ]}
                onChange={(accent) => set({ accent })}
              >
                {(v) =>
                  v === 'default' ? (
                    <i className="split" data-theme-preview="" data-palette={prefs.palette} />
                  ) : (
                    <i style={{ background: ACCENTS.find((a) => a.key === v)!.swatch }} />
                  )
                }
              </Shown>
            </Row>
            <Row id="scale" name="Text size">
              {pills(
                'Text size',
                String(prefs.scale),
                FONT_SCALE_STEPS.map((s) => [String(s.value), s.label]),
                (v) => set({ scale: Number(v) }),
              )}
            </Row>
            <Row id="speed" name="Motion">
              {pills(
                'Motion',
                speed,
                [
                  ['slow', 'Slow'],
                  ['normal', 'Normal'],
                  ['fast', 'Fast'],
                ],
                (v) => {
                  setSpeed(v);
                  rise(v);
                },
              )}
              {m === 0 && <span className="aside">Off in your device settings</span>}
            </Row>
          </Group>
        )}

        {section === 'Studying' && (
          <>
            <Group>
              <Row id="by" name="Answer cards by">
                {pills(
                  'Answer cards by',
                  prefs.by,
                  [
                    ['course', 'Use each card’s setting'],
                    ['type', 'Typing'],
                    ['reveal', 'Revealing'],
                  ],
                  (by) => set({ by }),
                )}
              </Row>
              <Row id="strict" name="In typed answers">
                {pills(
                  'In typed answers',
                  prefs.strict,
                  [
                    ['lenient', 'Allow typos'],
                    ['standard', 'Ignore capitals'],
                    ['exact', 'Exact'],
                  ],
                  (strict) => set({ strict }),
                )}
              </Row>
              <Row id="grades" name="Grade with">
                {pills(
                  'Grade with',
                  prefs.grades,
                  [
                    ['manual', 'Again to Easy'],
                    ['silent', 'No or Yes'],
                  ],
                  (grades) => set({ grades }),
                )}
              </Row>
              <Row id="hide" name="Hide courses while studying">
                {flip('Hide courses while studying', prefs.hide, (hide) => set({ hide }))}
              </Row>
            </Group>
            <Group>
              <Row id="autoplay" name="Play sounds automatically">
                {flip('Play sounds automatically', prefs.autoplay, (autoplay) => set({ autoplay }))}
              </Row>
              <Row id="rate" name="Sound speed">
                {pills(
                  'Sound speed',
                  prefs.rate,
                  [
                    ['0.75', '0.75×'],
                    ['1', '1×'],
                    ['1.25', '1.25×'],
                    ['1.5', '1.5×'],
                  ],
                  (rate) => set({ rate }),
                )}
              </Row>
              <Row id="aloud" name="Recite lines aloud">
                {flip('Recite lines aloud', prefs.aloud, (aloud) => set({ aloud }))}
              </Row>
            </Group>
            <Group name="Focus timer">
              <Row id="work" name="Focus">
                <Slide
                  label="Focus"
                  value={prefs.work}
                  min={5}
                  max={120}
                  step={5}
                  unit="min"
                  onChange={(work) => set({ work })}
                />
              </Row>
              <Row id="short" name="Short break">
                <Slide
                  label="Short break"
                  value={prefs.short}
                  min={1}
                  max={30}
                  unit="min"
                  onChange={(short) => set({ short })}
                />
              </Row>
              <Row id="long" name="Long break">
                <Slide
                  label="Long break"
                  value={prefs.long}
                  min={5}
                  max={60}
                  step={5}
                  unit="min"
                  onChange={(long) => set({ long })}
                />
              </Row>
              <Row id="breaks" name="Start breaks automatically">
                {flip('Start breaks automatically', prefs.breaks, (breaks) => set({ breaks }))}
              </Row>
            </Group>
            <Group name="New courses">
              <Row id="newer" name="Practice between lessons">
                {flip('Practice between lessons in new courses', prefs.practice, (practice) =>
                  set({ practice }),
                )}
              </Row>
              <Row id="final" name="After the last exam">
                {pills(
                  'After the last exam',
                  prefs.final,
                  [
                    ['ask', 'Ask me'],
                    ['archive', 'Archive'],
                    ['keep', 'Keep revising'],
                  ],
                  (final) => set({ final }),
                )}
              </Row>
            </Group>
          </>
        )}

        {section === 'Data' && (
          <>
            <Group name="Restore points">
              {copies.map((c, i) => (
                <Row key={c.id} id={i ? `copy${c.id}` : 'copies'} name={stamp(c.at)}>
                  <Button variant="secondary" size="sm" onClick={c.take}>
                    Restore
                  </Button>
                  <span className="aside">
                    {c.done
                      ? `${c.done} ${c.done === 1 ? 'card' : 'cards'} done`
                      : 'Before studying'}
                  </span>
                </Row>
              ))}
            </Group>
            <Group>
              <Row id="folder" name="Copy to a folder">
                <Same>Choose folder</Same>
              </Row>
              <Row id="sync" name="Sync devices">
                <Same>Pair a device</Same>
              </Row>
              <Row id="file" name="File">
                <Button variant="secondary" size="sm" onClick={() => onSide('bring')}>
                  Import cards
                </Button>
                <Same>Export everything</Same>
              </Row>
              <Row id="usage" name="Share usage figures">
                {flip('Share usage figures', prefs.usage, (usage) => set({ usage }))}
              </Row>
            </Group>
            {shelf.length > 0 && (
              <Group name="Archived courses">
                {shelf.map((c, i) => (
                  <Row key={c.id} id={i ? `shelf${c.id}` : 'shelf'} name={c.name}>
                    <Button variant="secondary" size="sm" onClick={() => onShelf(c)}>
                      Restore
                    </Button>
                  </Row>
                ))}
              </Group>
            )}
          </>
        )}

        {section === 'Connections' && (
          <Group>
            <Row id="jev" name="AI marking">
              {flip('AI marking', prefs.jev === 'on', (on) => {
                setTerms(on);
                if (!on) set({ jev: 'off' });
              })}
            </Row>
            {terms && (
              <Permit
                title="Turn on AI marking?"
                yes="Agree and turn on"
                no="Cancel"
                m={m}
                onChoose={(agreed) => {
                  if (agreed) set({ jev: 'on' });
                  setTerms(false);
                  root.current?.querySelector<HTMLElement>('[data-row=jev] button')?.focus();
                }}
              />
            )}
            <Row id="mcp" name="Assistants">
              <Same>Connect with MCP</Same>
            </Row>
            <Row id="install" name="This device">
              <Same>Install Lacuna</Same>
            </Row>
            <Row id="feedback" name="Feedback">
              <Same>Send feedback</Same>
            </Row>
          </Group>
        )}

        {section === 'Keys' && (
          <>
            <Group name="Studying">
              {keyRow('show')}
              <Row id="again" name="Grade">
                {prefs.grades === 'manual' ? (
                  GRADES.map((g) => key(g, NAMES[g]))
                ) : (
                  <>
                    {key('again', 'No')}
                    {key('hard', 'Yes')}
                  </>
                )}
              </Row>
              {keyRow('undo')}
              {keyRow('edit')}
              {keyRow('new')}
              {keyRow('hide')}
            </Group>
            <Group name="Going places">
              <Row id="study" name="This course">
                <span className="caps">
                  {(['study', 'lessons', 'questions', 'cards', 'progress', 'exams'] as const).map(
                    (a) => key(a, NAMES[a]),
                  )}
                </span>
              </Row>
              <Row id="next" name="Another course">
                {key('next', 'Next')}
                {key('prev', 'Previous')}
                {key('every', 'All')}
                {key('course', 'Add')}
              </Row>
              {keyRow('search')}
              {keyRow('settings')}
              {keyRow('help')}
            </Group>
          </>
        )}
      </div>
      {section === 'Data' ? (
        <div className="last act two">
          <Button variant="primary" size="lg" onClick={onCopy}>
            Back up now
          </Button>
          {slip && (
            <Button variant="ghost" onClick={slip.run}>
              {slip.label}
            </Button>
          )}
        </div>
      ) : section === 'Keys' ? (
        (changed || note) && (
          <div className="last act two noted">
            <span role="status" className="aside">
              {note}
            </span>
            {changed && (
              <Button
                variant="ghost"
                onClick={() => {
                  set({ keys: KEYS_AS_MADE });
                  tell('');
                }}
              >
                Reset shortcuts
              </Button>
            )}
          </div>
        )
      ) : (
        slip && (
          <div className="last act">
            <Button variant="ghost" onClick={slip.run}>
              {slip.label}
            </Button>
          </div>
        )
      )}
    </div>
  );
}

const inside = (row: Element) =>
  row.querySelector<HTMLElement>(
    '[role=radio][aria-checked=true], [role=radio][tabindex="0"], input, button:not(:disabled)',
  );
export function stepRow(root: Element, d: number) {
  const rows = [...root.querySelectorAll('[data-row]')].filter(inside),
    at = rows.findIndex((r) => r.contains(document.activeElement));
  const row = rows[at < 0 ? 0 : Math.max(0, Math.min(rows.length - 1, at + d))];
  if (!row) return;
  inside(row)!.focus({ preventScroll: true });
  row.scrollIntoView({ block: 'nearest' });
}
/** Brings someone from search straight to a setting. */
export function focusRow(id: string) {
  const row = document.querySelector<HTMLElement>(`[data-row="${id}"]`);
  if (!row) return;
  row.scrollIntoView({ block: 'center' });
  inside(row)?.focus({ preventScroll: true });
  row.dataset.lit = '';
  setTimeout(() => delete row.dataset.lit, 1200);
}
