// PROTOTYPE, throwaway. The card editor Lacuna already has, lightly redrawn: the same fields, types and keys.
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointer,
  type ReactNode,
} from 'react';
import { CardContent } from '../components/cards/CardContent';
import { MarkdownEditor } from '../components/markdown/MarkdownEditor';
import { MarkdownView } from '../components/markdown/MarkdownView';
import { Button } from '../components/ui/Button';
import { SegmentedPills } from '../components/ui/SegmentedPills';
import { TagInput } from '../components/ui/TagInput';
import { Toggle } from '../components/ui/Toggle';
import { cardsOf, empty, flat, missing, type Draft, type Kind, type Part } from './cards';
import type { More, Pic } from './data';
import { newKey } from './lessons';

const EVERYDAY: [Kind, string][] = [
  ['front_back', 'Front / back'],
  ['cloze', 'Cloze'],
];
const RARER: [Kind, string][] = [
  ['basic_reversed', 'Reversed'],
  ['numeric', 'Number'],
  ['working', 'Working'],
  ['audio', 'Audio'],
  ['sequence', 'Sequence'],
  ['occlusion', 'Picture'],
];
/** Each type's two fields, and what they ask for. A type with one field has no second entry. */
const ASKS: Record<Kind, [string, string, string?, string?]> = {
  front_back: ['Front', 'Question or prompt', 'Back', 'Answer'],
  basic_reversed: ['Front', 'Asked in both directions', 'Back', 'Answer (also shown as the front)'],
  cloze: ['Text', 'Select words, then press Cloze'],
  numeric: ['Question', 'Question or prompt', 'Answer'],
  working: ['Question', 'Question or prompt', 'Mark scheme', 'One mark on each line'],
  audio: ['Question', 'What do you hear?', 'Back', 'Answer'],
  sequence: ['Title', 'Name the sequence', 'In order', 'One step on each line'],
  occlusion: ['Question', 'What is this?'],
};
/** Markdown where there is some, and plain text where there is not. */
export const Rich = ({ text }: { text: string }): ReactNode =>
  /[*_$`[\]#\n]|^\s*(?:-|\d+\.)\s/.test(text) ? (
    <MarkdownView source={text} className="rich" />
  ) : (
    text
  );

/** A picture in study, with the part in question covered until the answer is shown. */
export function Picture({ pic, shown }: { pic: Pic; shown: boolean }) {
  const { x, y, w, h } = pic.box;
  return (
    <figure
      className="pic asked"
      style={{ aspectRatio: pic.ratio, '--ratio': pic.ratio } as CSSProperties}
    >
      <img
        src={pic.src}
        alt={shown ? 'The picture' : 'Picture with one part hidden'}
        draggable={false}
      />
      <i
        data-shown={shown || undefined}
        style={{
          left: `${x * 100}%`,
          top: `${y * 100}%`,
          width: `${w * 100}%`,
          height: `${h * 100}%`,
        }}
      />
    </figure>
  );
}
export const Extra = ({ more }: { more?: More }) =>
  more?.sound && <audio controls src={more.sound} />;

const at = (r: DOMRect) => ({
  left: `${r.left}px`,
  top: `${r.top}px`,
  width: `${r.width}px`,
  height: `${r.height}px`,
});
function skin(className = 'skin') {
  const el = document.createElement('div');
  el.className = className;
  el.setAttribute('aria-hidden', 'true');
  document.body.append(el);
  return el;
}
/** A saved card gathers itself up into its new bar, or closes back into its row. */
export function fold(from: DOMRect, to: DOMRect | undefined, m: number, bar = false) {
  if (m === 0) return;
  const el = skin();
  if (!bar || !to) {
    const end =
      to ??
      new DOMRect(
        from.left + from.width * 0.04,
        from.top + from.height * 0.04,
        from.width * 0.92,
        from.height * 0.92,
      );
    void el
      .animate(
        [
          { ...at(from), borderRadius: '26px', opacity: 1 },
          { ...at(end), borderRadius: '18px', opacity: 0 },
        ],
        { duration: (to ? 200 : 120) * m, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' },
      )
      .finished.finally(() => el.remove());
    return;
  }
  const mid = (r: DOMRect) => r.left + r.width / 2,
    size = 34;
  // Draws in to a drop first, then curves up and across as it narrows to the bar.
  const frames = Array.from({ length: 17 }, (_, k) => {
    const t = k / 16,
      e = t * t * (3 - 2 * t),
      near = 1 - (1 - Math.min(1, t / 0.55)) ** 2,
      w0 = from.width + (size - from.width) * near,
      h0 = from.height + (size - from.height) * near,
      late = Math.max(0, (t - 0.55) / 0.45);
    const w = w0 + (to.width - w0) * late,
      h = h0 * (1 + 0.5 * Math.sin(Math.PI * late)) * (1 - late * 0.6),
      x = mid(from) + (mid(to) - mid(from)) * e ** 1.5,
      y = from.top + from.height / 2 + (to.bottom - from.top - from.height / 2) * e;
    return {
      left: `${x - w / 2}px`,
      top: `${y - h / 2}px`,
      width: `${w}px`,
      height: `${h}px`,
      borderRadius: `${Math.min(26, w / 2)}px`,
      backgroundColor: `color-mix(in oklab, var(--c) ${Math.min(1, t / 0.6) * 100}%, hsl(var(--surface-raised)))`,
    };
  });
  el.style.setProperty(
    '--c',
    getComputedStyle(document.querySelector('main')!).getPropertyValue('--c'),
  );
  void el
    .animate(frames, { duration: 320 * m, fill: 'forwards' })
    .finished.finally(() => el.remove());
}

/** A lesson's or a course's cards. Each opens in the editor. */
export function Rows({
  cards,
  on,
  onHover,
  onOpen,
}: {
  cards: { key: number; q: string; a: string }[];
  on?: number;
  onHover?: (key?: number) => void;
  onOpen: (key: number, row: Element) => void;
}) {
  return (
    <div className="rows" onPointerLeave={() => onHover?.()}>
      {cards.map((c) => (
        <button
          key={c.key}
          data-press="none"
          data-card={c.key}
          data-on={c.key === on || undefined}
          onPointerEnter={() => onHover?.(c.key)}
          onClick={(e) => onOpen(c.key, e.currentTarget)}
        >
          <span>{flat(c.q)}</span>
          <span>{flat(c.a)}</span>
        </button>
      ))}
    </div>
  );
}

const within = (n: number, low: number, high: number) => Math.max(low, Math.min(high, n));
/** Drag over a part to cover it; drag a cover to move it, or its corner to resize it. */
function Covers({
  pic,
  on,
  onPick,
  onChange,
}: {
  pic: NonNullable<Draft['pic']>;
  on?: number;
  onPick: (key: number, name?: boolean) => void;
  onChange: (parts: Part[]) => void;
}) {
  const [live, setLive] = useState<Omit<Part, 'label' | 'key'> & { key?: number }>(),
    root = useRef<HTMLElement>(null);
  const shape = ({ x, y, w, h }: Omit<Part, 'label' | 'key'>) => ({
    left: `${x * 100}%`,
    top: `${y * 100}%`,
    width: `${w * 100}%`,
    height: `${h * 100}%`,
  });
  const add = (area: Omit<Part, 'label' | 'key'>) => {
    const key = newKey();
    onChange([...pic.parts, { ...area, key, label: '' }]);
    onPick(key, true);
  };
  const drag = (e: ReactPointer) => {
    if (e.button) return;
    const el = root.current!,
      hit = (e.target as HTMLElement).closest<HTMLElement>('.box'),
      key = hit ? Number(hit.dataset.box) : undefined,
      corner = (e.target as HTMLElement).dataset.corner,
      was = pic.parts.find((x) => x.key === key);
    const spot = (p: { clientX: number; clientY: number }) => {
      const r = el.getBoundingClientRect();
      return [
        within((p.clientX - r.left) / r.width, 0, 1),
        within((p.clientY - r.top) / r.height, 0, 1),
      ] as const;
    };
    const [px, py] = spot(e),
      over = new AbortController(),
      s = { signal: over.signal };
    let now: Omit<Part, 'label' | 'key'> | undefined;
    e.preventDefault();
    (hit ?? el).focus({ preventScroll: true });
    if (key !== undefined) onPick(key);
    const end = (drop: boolean) => {
      over.abort();
      setLive(undefined);
      const r = el.getBoundingClientRect();
      if (!drop || !now || now.w * r.width < 12 || now.h * r.height < 12) return;
      if (was) onChange(pic.parts.map((x) => (x.key === key ? { ...x, ...now! } : x)));
      else add(now);
    };
    addEventListener(
      'pointermove',
      (p) => {
        if (!now && Math.hypot(p.clientX - e.clientX, p.clientY - e.clientY) < 4) return;
        const [x, y] = spot(p);
        if (was && !corner)
          now = {
            x: within(was.x + x - px, 0, 1 - was.w),
            y: within(was.y + y - py, 0, 1 - was.h),
            w: was.w,
            h: was.h,
          };
        else {
          const fx = was ? (corner![1] === 'w' ? was.x + was.w : was.x) : px,
            fy = was ? (corner![0] === 'n' ? was.y + was.h : was.y) : py;
          now = {
            x: Math.min(x, fx),
            y: Math.min(y, fy),
            w: Math.abs(x - fx),
            h: Math.abs(y - fy),
          };
        }
        setLive({ ...now, key });
      },
      s,
    );
    addEventListener('pointerup', () => end(true), s);
    addEventListener('pointercancel', () => end(false), s);
    addEventListener(
      'keydown',
      (k) => {
        if (k.key === 'Escape') {
          k.preventDefault();
          k.stopPropagation();
          end(false);
        }
      },
      { ...s, capture: true },
    );
  };
  const press = (e: React.KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const key = Number((e.target as HTMLElement).dataset.box),
      box = pic.parts.find((x) => x.key === key),
      by = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (e.key === 'Enter' || e.key === ' ') {
      if (box) onPick(box.key, true);
      else add({ x: 0.375, y: 0.4, w: 0.25, h: 0.15 });
    } else if (by && box) {
      const [x, y] = [by[0]! * 0.01, by[1]! * 0.015];
      onChange(
        pic.parts.map((p) =>
          p !== box
            ? p
            : e.shiftKey
              ? { ...p, w: within(p.w + x, 0.03, 1 - p.x), h: within(p.h + y, 0.03, 1 - p.y) }
              : { ...p, x: within(p.x + x, 0, 1 - p.w), y: within(p.y + y, 0, 1 - p.h) },
        ),
      );
    } else if (box && (e.key === 'Backspace' || e.key === 'Delete')) {
      onChange(pic.parts.filter((p) => p !== box));
      root.current!.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <figure
      ref={root}
      className="pic covers"
      tabIndex={0}
      role="group"
      aria-label="Picture. Press Enter to cover a part, then use the arrows to move it"
      style={{ aspectRatio: pic.ratio, '--ratio': pic.ratio } as CSSProperties}
      onPointerDown={drag}
      onKeyDown={press}
    >
      <img src={pic.src} alt="" draggable={false} />
      {pic.parts.map((x, i) => (
        <button
          key={x.key}
          type="button"
          className="box"
          data-press="none"
          data-box={x.key}
          data-on={x.key === on || undefined}
          aria-label={x.label || `Part ${i + 1}`}
          style={shape(live?.key === x.key ? live : x)}
        >
          {['nw', 'ne', 'sw', 'se'].map((c) => (
            <i key={c} data-corner={c} />
          ))}
        </button>
      ))}
      {live && live.key === undefined && <div className="box live" style={shape(live)} />}
    </figure>
  );
}

/** Work left unsaved, by what it was for. */
const kept = new Map<string, Draft>();
export const forget = () => kept.clear();
export function Maker({
  name,
  start,
  editing,
  from,
  m,
  twin,
  onSave,
  onLeave,
}: {
  /** What unsaved work is kept under. */ name: string;
  start?: Draft;
  editing: boolean;
  /** What was pressed to open it. */ from?: DOMRect;
  m: number;
  twin: (d: Draft) => boolean;
  onSave: (d: Draft, again: boolean, card: DOMRect) => void;
  onLeave: (card: DOMRect) => void;
}) {
  const [d, setDraft] = useState<Draft>(() => kept.get(name) ?? start ?? empty()),
    [more, setMore] = useState(false),
    [on, setOn] = useState<number>(),
    [shake, setShake] = useState<string>(),
    [added, setAdded] = useState(0),
    [turn, setTurn] = useState(0);
  const root = useRef<HTMLDivElement>(null),
    front = useRef<HTMLTextAreaElement>(null),
    back = useRef<HTMLTextAreaElement>(null),
    first = useRef<HTMLButtonElement>(null),
    files = useRef<HTMLInputElement>(null),
    sheet = useRef<HTMLDivElement>(null);
  const set = (part: Partial<Draft>) =>
    setDraft((was) => {
      const now = { ...was, ...part };
      kept.set(name, now);
      return now;
    });
  const [q, hint, a, hintA] = ASKS[d.kind],
    need = missing(d),
    types = [...EVERYDAY, ...(more ? RARER : RARER.filter(([k]) => k === d.kind))];
  const field = (what: string) => root.current?.querySelector<HTMLElement>(what);
  const reach = (what: string) =>
    ({
      front: front.current,
      back: d.kind === 'numeric' ? field('.number input') : back.current,
      pic: field('.covers') ?? field('.choose'),
      sound: field('.choose'),
      label: [...(root.current?.querySelectorAll<HTMLInputElement>('.labels input') ?? [])].find(
        (x) => !x.value.trim(),
      ),
    })[what];
  const save = (again: boolean) => {
    if (need) {
      reach(need)?.focus();
      setShake(undefined);
      requestAnimationFrame(() => setShake(need));
      return;
    }
    const box = sheet.current!.getBoundingClientRect();
    kept.delete(name);
    if (again) {
      setDraft(empty(d));
      setAdded(added + cardsOf(d).length);
      setTurn(turn + 1);
      setOn(undefined);
    }
    onSave(d, again, box);
  };
  useEffect(() => {
    if (!shake) return;
    const t = setTimeout(() => setShake(undefined), 500);
    return () => clearTimeout(t);
  }, [shake]);
  // A fresh card, or a change of type, starts at its first field.
  const wanted = useRef(true);
  useLayoutEffect(() => {
    if (!wanted.current && !turn) return;
    wanted.current = false;
    (d.kind === 'occlusion' || d.kind === 'audio'
      ? (field('.choose') ?? front.current)
      : front.current
    )?.focus({ preventScroll: true });
    if (editing && front.current)
      front.current.setSelectionRange(front.current.value.length, front.current.value.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as each card starts
  }, [turn]);
  useLayoutEffect(() => {
    if (!m || !from) return;
    const to = sheet.current!.getBoundingClientRect(),
      el = skin('skin under'),
      body = root.current!;
    sheet.current!.style.background = 'transparent';
    void el
      .animate(
        [
          { ...at(from), borderRadius: `${Math.min(26, from.height / 2)}px` },
          { ...at(to), borderRadius: '26px' },
        ],
        { duration: 320 * m, easing: 'cubic-bezier(.3, 1.2, .4, 1)' },
      )
      .finished.finally(() => {
        el.remove();
        if (sheet.current) sheet.current.style.background = '';
      });
    body.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 160 * m,
      delay: 120 * m,
      fill: 'backwards',
    });
    return () => el.remove();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it opens
  }, []);
  const choose = (list: Iterable<File> | null) => {
    const file = [...(list ?? [])][0];
    if (!file) return;
    const src = URL.createObjectURL(file);
    if (d.kind === 'audio') {
      if (file.type.startsWith('audio/')) {
        set({ sound: src });
        front.current?.focus();
      }
      return;
    }
    if (!file.type.startsWith('image/')) return;
    const img = new Image();
    img.onload = () => {
      set({ pic: { src, ratio: (img.naturalWidth || 4) / (img.naturalHeight || 3), parts: [] } });
      setTimeout(() => field('.covers')?.focus());
    };
    img.src = src;
  };
  const pick = (key: number, label = false) => {
    setOn(key);
    if (label) setTimeout(() => field(`[data-label="${key}"]`)?.focus());
  };
  const seen = (part: 'front' | 'back') =>
    part === 'front' && d.kind === 'cloze'
      ? d.front.includes('{{') && (
          <CardContent
            card={{
              id: 'preview',
              type: 'cloze',
              front: d.front,
              back: '',
              sequenceItemId: undefined,
              occlusionRegionId: undefined,
            }}
            side="front"
            className="rich"
          />
        )
      : /[*_$`#[]/.test(d[part]) && <Rich text={d[part]} />;
  const text = (part: 'front' | 'back', label: string, placeholder?: string) => (
    <div
      className={`field-of${shake === part ? ' shake-field' : ''}`}
      onMouseDown={(e) => {
        if (!(e.target as HTMLElement).closest('textarea, button, input, a, label, .see')) {
          e.preventDefault();
          reach(part)?.focus();
        }
      }}
    >
      <MarkdownEditor
        key={`${part}${turn}`}
        compactToolbar
        hidePreview
        minRows={1}
        label={label}
        placeholder={placeholder}
        value={d[part]}
        onChange={(v) => set({ [part]: v })}
        inputRef={part === 'front' ? front : back}
        allowCloze={d.kind === 'cloze'}
        onTabForward={() =>
          (part === 'front' && a
            ? reach('back')
            : part === 'front' && d.kind === 'occlusion'
              ? (field('.covers') ?? field('.choose'))
              : first.current
          )?.focus()
        }
        onTabBackward={part === 'back' ? () => front.current?.focus() : undefined}
      />
      {seen(part) && (
        <div className="see" aria-label="Preview" role="group">
          {seen(part)}
        </div>
      )}
    </div>
  );
  const typing = !['working', 'sequence', 'numeric'].includes(d.kind);
  return (
    <div
      ref={root}
      className="maker"
      onPaste={(e) => {
        if (d.kind === 'occlusion' && e.clipboardData.files.length) {
          e.preventDefault();
          choose(e.clipboardData.files);
        }
      }}
      onDragOver={(e) => {
        if (d.kind === 'occlusion' || d.kind === 'audio') e.preventDefault();
      }}
      onDrop={(e) => {
        if (d.kind === 'occlusion' || d.kind === 'audio') {
          e.preventDefault();
          choose(e.dataTransfer.files);
        }
      }}
      onKeyDown={(e) => {
        if (e.defaultPrevented || e.nativeEvent.isComposing) return;
        const mod = e.metaKey || e.ctrlKey;
        if (mod && e.key === 'Enter') save(!editing);
        else if (e.key === 'Escape') onLeave(sheet.current!.getBoundingClientRect());
        else if (mod && e.shiftKey && e.key.toLowerCase() === 'c' && d.kind === 'cloze')
          field('[title="Cloze deletion"]')?.click();
        else return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <SegmentedPills
        className={`kinds${more ? ' all' : ''}`}
        label="Card type"
        size="sm"
        value={d.kind}
        options={types.map(([value, label]) => ({ value, label }))}
        onChange={(kind) => set({ kind })}
        onMore={more ? undefined : () => setMore(true)}
        moreLabel="More card types"
      />
      <div className="desk">
        <div className="sheet" ref={sheet}>
          {d.kind === 'audio' && (
            <div className={`give${shake === 'sound' ? ' shake-field' : ''}`}>
              {d.sound && <audio controls src={d.sound} />}
              <Button
                variant="secondary"
                size="sm"
                className="choose"
                onClick={() => files.current!.click()}
              >
                {d.sound ? 'Change sound' : 'Choose a sound'}
              </Button>
            </div>
          )}
          {d.kind === 'occlusion' && (
            <div
              className={`give${d.pic ? ' beside' : ''}${shake === 'pic' ? ' shake-field' : ''}`}
            >
              {d.pic ? (
                <Covers
                  pic={d.pic}
                  on={on}
                  onPick={pick}
                  onChange={(parts) => set({ pic: { ...d.pic!, parts } })}
                />
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  className="choose"
                  onClick={() => files.current!.click()}
                >
                  Choose a picture
                </Button>
              )}
              {d.pic && (
                <div className="labels">
                  {d.pic?.parts.length
                    ? d.pic.parts.map((x, i) => (
                        <input
                          key={x.key}
                          data-label={x.key}
                          data-on={x.key === on || undefined}
                          className={shake === 'label' && !x.label.trim() ? 'shake-field' : ''}
                          aria-label={`Answer for part ${i + 1}`}
                          placeholder="Answer"
                          value={x.label}
                          onFocus={() => setOn(x.key)}
                          onChange={(e) =>
                            set({
                              pic: {
                                ...d.pic!,
                                parts: d.pic!.parts.map((p) =>
                                  p === x ? { ...p, label: e.target.value } : p,
                                ),
                              },
                            })
                          }
                          onKeyDown={(e) => {
                            const go = e.key === 'Enter' && !e.metaKey && !e.ctrlKey;
                            if (
                              go ||
                              (e.key === 'Tab' && !e.shiftKey && i === d.pic!.parts.length - 1)
                            ) {
                              e.preventDefault();
                              const next = d.pic!.parts[i + 1];
                              if (next) pick(next.key, true);
                              else first.current?.focus();
                            }
                          }}
                        />
                      ))
                    : d.pic && <p>Drag to hide a part</p>}
                </div>
              )}
            </div>
          )}
          {text('front', q, hint)}
          {d.kind === 'numeric' ? (
            <div className={`number${shake === 'back' ? ' shake-field' : ''}`}>
              <label>
                Answer
                <input
                  inputMode="decimal"
                  placeholder="4.2"
                  value={d.back}
                  onChange={(e) => set({ back: e.target.value })}
                />
              </label>
              <label>
                Give or take
                <input
                  inputMode="decimal"
                  placeholder="0"
                  value={d.within}
                  onChange={(e) => set({ within: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === 'Tab' && !e.shiftKey) {
                      e.preventDefault();
                      first.current?.focus();
                    }
                  }}
                />
              </label>
            </div>
          ) : (
            a && text('back', a, hintA)
          )}
          <div className="options">
            {typing && (
              <Toggle
                label="Type the answer"
                checked={d.typed}
                onChange={(typed) => set({ typed })}
              />
            )}
            {typing && d.typed && (
              <Toggle
                label="Exact spelling"
                checked={d.exact}
                onChange={(exact) => set({ exact })}
              />
            )}
            <TagInput tags={d.tags} onChange={(tags) => set({ tags })} placeholder="Add tags" />
            {!need && twin(d) && <p role="status">Card already exists</p>}
          </div>
        </div>
      </div>
      <span className="sr-only" role="status">
        {added ? `${added} added` : ''}
      </span>
      <input
        ref={files}
        type="file"
        hidden
        accept={d.kind === 'audio' ? 'audio/*' : 'image/*'}
        onChange={(e) => {
          choose(e.target.files);
          e.target.value = '';
        }}
      />
      <div className="last act two">
        {editing ? (
          <Button ref={first} variant="primary" size="lg" onClick={() => save(false)}>
            Save changes
          </Button>
        ) : (
          <>
            <Button ref={first} variant="primary" size="lg" onClick={() => save(true)}>
              Save &amp; add another
            </Button>
            <Button variant="secondary" size="lg" onClick={() => save(false)}>
              Add card
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
