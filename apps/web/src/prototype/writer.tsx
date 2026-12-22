// PROTOTYPE, throwaway. A set of exam questions on one sheet. The keys are the ones Lacuna's question editor already has.
import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type ComponentProps,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type Ref,
} from 'react';
import { Button } from '../components/ui/Button';
import { Menu } from '../components/ui/Menu';
import { MoreIcon } from '../components/ui/icons';
import { Rich } from './maker';
import { Photo } from './question';
import {
  blankLine,
  blankMark,
  endOf,
  fullLabel,
  hasParts,
  isEmpty,
  labelOf,
  moveTo,
  peers,
  worth,
  type Line,
  type QSet,
} from './sets';

export interface Quill {
  undo: () => void;
  focus: () => void;
}
interface Snap {
  sets: QSet[];
  field?: string;
  caret: number;
}
const SETTLE = 'cubic-bezier(.3, 1.2, .4, 1)';
const sizes = CSS.supports('field-sizing', 'content');
function Grow(props: ComponentProps<'textarea'>) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    if (sizes) return;
    const el = ref.current!;
    el.style.height = '0';
    el.style.height = `${el.scrollHeight}px`;
  }, [props.value]);
  return <textarea rows={1} {...props} ref={ref} />;
}

export function Writer({
  sets,
  at,
  start,
  m,
  api,
  onSets,
  onDropped,
  onLeave,
}: {
  /** Every set in the course, so a question can move between them. */ sets: QSet[];
  at: string;
  /** The question to begin on. */ start?: number;
  m: number;
  api: Ref<Quill>;
  onSets: (sets: QSet[]) => void;
  /** Whether there is a deleted question to put back. */ onDropped: (can: boolean) => void;
  onLeave: () => void;
}) {
  const lines = sets.find((s) => s.id === at)!.lines,
    [on, setOn] = useState<number | undefined>(start);
  const root = useRef<HTMLDivElement>(null),
    paper = useRef<HTMLDivElement>(null),
    foot = useRef<HTMLButtonElement>(null),
    files = useRef<HTMLInputElement>(null),
    wants = useRef<number>(undefined);
  const want = useRef<[string, number?]>(undefined),
    was = useRef<Map<string, number>>(undefined),
    fresh = useRef<number>(undefined);
  const past = useRef<{ back: Snap[]; on: Snap[]; tag?: string; time: number }>({
    back: [],
    on: [],
    time: 0,
  });
  const field = (name: string) =>
    root.current?.querySelector<HTMLTextAreaElement>(`[data-f="${name}"]`);
  const focus = (name: string, caret?: number) => {
    const el = field(name);
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(caret ?? el.value.length, caret ?? el.value.length);
    el.closest('li, .ask')!.scrollIntoView({ block: 'nearest' });
  };
  const here = (): Pick<Snap, 'field' | 'caret'> => {
    const el = document.activeElement as HTMLTextAreaElement | null;
    return { field: el?.dataset?.f, caret: el?.selectionStart ?? 0 };
  };
  const tops = () =>
    new Map(
      [...root.current!.querySelectorAll<HTMLElement>('[data-row]')].map((el) => [
        el.dataset.row!,
        el.getBoundingClientRect().top,
      ]),
    );
  /** Everything goes through here. A `tag` marks typing, so a run of it is undone in one go. */
  const apply = (next: QSet[], to?: string, caret?: number, tag?: string) => {
    const p = past.current,
      now = performance.now();
    if (!tag || p.tag !== tag || now - p.time > 900) p.back.push({ sets, ...here() });
    p.on = [];
    p.tag = tag;
    p.time = now;
    if (to) want.current = [to, caret];
    if (!tag) was.current ??= tops();
    onDropped(false);
    onSets(next);
  };
  const change = (next: Line[], to?: string, caret?: number, tag?: string) =>
    apply(
      sets.map((s) =>
        s.id === at
          ? {
              ...s,
              lines: next.map((l, i) =>
                l.marks.length || hasParts(next, i) ? l : { ...l, marks: [blankMark()] },
              ),
            }
          : s,
      ),
      to,
      caret,
      tag,
    );
  const patch = (i: number, part: Partial<Line>, to?: string, caret?: number, tag?: string) =>
    change(
      lines.map((l, k) => (k === i ? { ...l, ...part } : l)),
      to,
      caret,
      tag,
    );
  const travel = (back: boolean) => {
    const p = past.current,
      snap = (back ? p.back : p.on).pop();
    if (!snap) return;
    (back ? p.on : p.back).push({ sets, ...here() });
    p.tag = undefined;
    want.current = snap.field ? [snap.field, snap.caret] : [`q${on}`];
    was.current = tops();
    // The name is typed elsewhere, so it is not part of this.
    onDropped(false);
    onSets(snap.sets.map((s) => ({ ...s, name: sets.find((x) => x.id === s.id)?.name ?? s.name })));
  };
  useImperativeHandle(api, () => ({
    undo: () => travel(true),
    focus: () => focus(`q${lines[0]!.key}`),
  }));

  const settle = (from: Map<string, number>) => {
    if (m)
      root.current!.querySelectorAll<HTMLElement>('[data-row]').forEach((el) => {
        const a = from.get(el.dataset.row!),
          by = a === undefined ? 0 : a - el.getBoundingClientRect().top;
        if (Math.abs(by) > 1)
          el.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], {
            duration: 280 * m,
            easing: SETTLE,
          });
      });
  };
  useLayoutEffect(() => {
    const to = want.current,
      from = was.current,
      bud = fresh.current;
    want.current = undefined;
    was.current = undefined;
    fresh.current = undefined;
    if (to) {
      if (field(to[0])) focus(...to);
      else focus(`q${lines.at(-1)!.key}`);
    }
    if (from) settle(from);
    // A new mark's dot drops out of the one above it.
    const dot =
        bud !== undefined && m
          ? root.current!.querySelector<HTMLElement>(`[data-dot="${bud}"]`)
          : undefined,
      over = dot?.closest('li')?.previousElementSibling?.querySelector('.bead');
    if (dot && over) {
      const by = over.getBoundingClientRect().top - dot.getBoundingClientRect().top;
      dot.animate(
        [
          { transform: `translateY(${by}px)` },
          { transform: `translateY(${by * 0.45}px) scale(.8, 1.35)`, offset: 0.4 },
          { transform: 'none' },
        ],
        { duration: 240 * m, easing: 'ease-out' },
      );
    }
  });
  useLayoutEffect(() => {
    if (start !== undefined) {
      focus(`q${start}`);
      field(`q${start}`)?.closest('.ask')?.scrollIntoView({ block: 'nearest' });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it opens
  }, []);

  const q = (l: Line) => `q${l.key}`,
    lastMark = (i: number) =>
      hasParts(lines, i) ? q(lines[i]!) : `m${lines[i]!.marks.at(-1)?.key}`;
  const insert = (i: number, base = lines) => {
    const l = blankLine(base[i]!.depth),
      z = endOf(base, i);
    change([...base.slice(0, z), l, ...base.slice(z)], q(l));
  };
  const move = (i: number, by: number) => {
    const to = peers(lines, i).indexOf(i) + by,
      next = moveTo(lines, i, to);
    if (next !== lines) {
      const at = here();
      change(next, at.field ?? q(lines[i]!), at.field ? at.caret : undefined);
    }
  };
  const drop = (i: number) => {
    const z = endOf(lines, i),
      next = [...lines.slice(0, i), ...lines.slice(z)],
      blank = isEmpty(lines, i),
      after = next[Math.max(0, i - 1)];
    if (!after) {
      const l = blankLine();
      change([l], q(l));
    } else
      change(
        next,
        blank
          ? hasParts(next, Math.max(0, i - 1))
            ? q(after)
            : `m${after.marks.at(-1)?.key ?? ''}`
          : q(next[Math.min(i, next.length - 1)]!),
      );
    if (!blank) onDropped(true);
  };
  /** An empty question under another becomes its first part, and takes the mark scheme that is no longer the parent's. */
  const indent = (i: number) => {
    const l = lines[i]!,
      before = lines[i - 1];
    if (!before || l.depth >= 2 || before.depth < l.depth) return false;
    const takes = before.depth === l.depth && before.marks.some((x) => x.text.trim());
    change(
      lines.map((x, k) =>
        k === i
          ? {
              ...x,
              depth: l.depth + 1,
              ...(takes && { marks: before.marks, choice: before.choice, sample: before.sample }),
            }
          : takes && k === i - 1
            ? { ...x, marks: [], choice: undefined, sample: undefined }
            : x,
      ),
      q(l),
    );
    return true;
  };
  const outdent = (i: number) => {
    const l = lines[i]!;
    let up = i;
    while (lines[up]!.depth >= l.depth) up--;
    const z = endOf(lines, up);
    change(
      [
        ...lines.slice(0, i),
        ...lines.slice(i + 1, z),
        { ...l, depth: l.depth - 1 },
        ...lines.slice(z),
      ],
      q(l),
    );
  };
  const another = () => {
    const end = lines.length - 1;
    if (!lines[end]!.depth && isEmpty(lines, end)) {
      focus(q(lines[end]!));
      return;
    }
    const l = blankLine();
    change([...lines, l], q(l));
  };
  const part = () => {
    const i = Math.max(
        0,
        lines.findIndex((l) => l.key === on),
      ),
      l = lines[i]!;
    if (l.depth) {
      if (isEmpty(lines, i)) focus(q(l));
      else insert(i);
      return;
    }
    const z = endOf(lines, i),
      first = z === i + 1;
    if (!first && isEmpty(lines, z - 1)) {
      focus(q(lines[z - 1]!));
      return;
    }
    const one: Line = first
      ? { ...blankLine(1), marks: l.marks, choice: l.choice, sample: l.sample }
      : blankLine(1);
    change(
      [
        ...lines.slice(0, i),
        first ? { ...l, marks: [], choice: undefined, sample: undefined } : l,
        ...lines.slice(i + 1, z),
        one,
        ...lines.slice(z),
      ],
      q(first && !l.q.trim() ? l : one),
    );
  };

  const press = (e: KeyboardEvent<HTMLTextAreaElement>, i: number, j?: number) => {
    if (e.defaultPrevented || e.nativeEvent.isComposing || e.metaKey || e.ctrlKey) return;
    const l = lines[i]!,
      el = e.currentTarget,
      a = el.selectionStart,
      z = el.selectionEnd,
      text = el.value,
      mark = j === undefined ? undefined : l.marks[j]!;
    const step = (by: number) => {
      const all = [...root.current!.querySelectorAll<HTMLTextAreaElement>('textarea')],
        to = all[all.indexOf(el) + by];
      if (to) focus(to.dataset.f!, by > 0 ? 0 : undefined);
      return !!to;
    };
    const did = (() => {
      if (e.altKey) {
        if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return false;
        move(i, e.key === 'ArrowUp' ? -1 : 1);
        return true;
      }
      if (e.key === 'Tab' && !mark) {
        if (isEmpty(lines, i) && (e.shiftKey ? l.depth > 0 : true)) {
          if (e.shiftKey) {
            outdent(i);
            return true;
          }
          if (indent(i)) return true;
        }
        if (e.shiftKey) {
          if (!i) return false;
          focus(lastMark(i - 1));
          return true;
        }
        focus(hasParts(lines, i) ? q(lines[i + 1]!) : lastMark(i));
        return true;
      }
      if (e.key === 'Tab') {
        if (e.shiftKey) focus(q(l));
        else if (lines[i + 1]) focus(q(lines[i + 1]!));
        else if (isEmpty(lines, i)) foot.current?.focus();
        else insert(i);
        return true;
      }
      if (e.key === 'Enter' && mark) {
        if (!text.trim() && j === l.marks.length - 1) {
          if (isEmpty(lines, i)) return true;
          insert(
            i,
            j ? lines.map((x) => (x === l ? { ...x, marks: x.marks.slice(0, -1) } : x)) : lines,
          );
          return true;
        }
        const one = { ...blankMark(), text: text.slice(z).trimStart() };
        fresh.current = one.key;
        patch(
          i,
          {
            marks: l.marks.flatMap((x) =>
              x === mark ? [{ ...x, text: text.slice(0, a) }, one] : [x],
            ),
          },
          `m${one.key}`,
          0,
        );
        return true;
      }
      if (e.key === 'Backspace' && !a && !z) {
        if (isEmpty(lines, i) && (!mark || !j)) {
          if (mark) focus(q(l));
          else if (lines.length > 1) drop(i);
          return true;
        }
        if (!mark) return false;
        if (j) {
          const over = l.marks[j - 1]!;
          patch(
            i,
            {
              marks: l.marks
                .filter((x) => x !== mark)
                .map((x) => (x === over ? { ...x, text: over.text + text } : x)),
            },
            `m${over.key}`,
            over.text.length,
          );
          return true;
        }
        if (!text) {
          focus(q(l));
          return true;
        }
      }
      if (e.shiftKey) return false;
      if (e.key === 'ArrowLeft' && mark && l.choice && !a && !z) {
        root.current!.querySelector<HTMLElement>(`[data-dot="${mark.key}"]`)?.focus();
        return true;
      }
      const one = el.clientHeight < Number.parseFloat(getComputedStyle(el).lineHeight) * 1.9;
      if (e.key === 'ArrowDown' && (one || z === text.length)) return step(1);
      if (e.key === 'ArrowUp' && (one || a === 0)) return step(-1);
      return false;
    })();
    if (did) {
      e.preventDefault();
      e.stopPropagation();
    }
  };
  const paste = (e: ClipboardEvent<HTMLTextAreaElement>, i: number, j?: number) => {
    const file = [...e.clipboardData.files].find((f) => f.type.startsWith('image/'));
    if (file) {
      e.preventDefault();
      picture(file, lines[i]!.key);
      return;
    }
    const bits = e.clipboardData
      .getData('text')
      .split(/\r?\n/)
      .map((x) => x.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
      .filter(Boolean);
    if (j === undefined || bits.length < 2) return;
    // A pasted mark scheme arrives as one mark for each of its lines.
    e.preventDefault();
    const l = lines[i]!,
      el = e.currentTarget,
      head = el.value.slice(0, el.selectionStart),
      tail = el.value.slice(el.selectionEnd),
      made = bits.map((text, k) => ({
        ...(k ? blankMark() : l.marks[j]!),
        text: `${k ? '' : head}${text}${k === bits.length - 1 ? tail : ''}`,
      }));
    patch(
      i,
      { marks: [...l.marks.slice(0, j), ...made, ...l.marks.slice(j + 1)] },
      `m${made.at(-1)!.key}`,
    );
  };
  const latest = useRef(patch),
    rows = useRef(lines);
  latest.current = patch;
  rows.current = lines;
  const picture = (file: File, key: number) => {
    const src = URL.createObjectURL(file),
      img = new Image();
    img.onload = () => {
      const i = rows.current.findIndex((l) => l.key === key);
      if (i >= 0)
        latest.current(
          i,
          { pic: { src, ratio: (img.naturalWidth || 4) / (img.naturalHeight || 3) } },
          `q${key}`,
        );
    };
    img.src = src;
  };

  /** A menu may hang below a short sheet. On a long one, the sheet follows the menu as it grows. */
  const reveal = (e: MouseEvent<HTMLDivElement>) => {
    const box = paper.current!,
      menu = (e.target as Element).closest('[data-expanding-action]');
    if (!menu) return;
    const end = performance.now() + 450,
      items = 60 + 44 * 8;
    if (
      box.scrollHeight <= box.clientHeight + 1 &&
      menu.getBoundingClientRect().top + items < innerHeight
    ) {
      box.dataset.open = '';
      return;
    }
    delete box.dataset.open;
    const follow = () => {
      if (!menu.isConnected || !menu.querySelector('[aria-expanded="true"]')) return;
      const over = menu.getBoundingClientRect().bottom + 8 - box.getBoundingClientRect().bottom;
      if (over > 0) box.scrollTop += over;
      if (performance.now() < end) requestAnimationFrame(follow);
    };
    requestAnimationFrame(follow);
  };

  /** Dragging a number carries its question, with its parts, past its neighbours. */
  const grab = (e: PointerEvent<HTMLButtonElement>, i: number) => {
    if (e.button) return;
    e.preventDefault();
    const knob = e.currentTarget,
      box = paper.current!,
      els = [...root.current!.querySelectorAll<HTMLElement>('[data-row]')],
      all = peers(lines, i),
      mine = all.indexOf(i);
    const blocks = all.map((k) => {
      const list = els.slice(k, endOf(lines, k)),
        top = list[0]!.getBoundingClientRect().top + box.scrollTop,
        bottom = list.at(-1)!.getBoundingClientRect().bottom + box.scrollTop;
      return { list, top, bottom, mid: (top + bottom) / 2 };
    });
    const me = blocks[mine]!,
      tall = me.bottom - me.top,
      y0 = e.clientY + box.scrollTop;
    let y = e.clientY,
      to = mine,
      live = false,
      frame = 0;
    knob.setPointerCapture(e.pointerId);
    const draw = () => {
      const view = box.getBoundingClientRect(),
        pull =
          y < view.top + 40 ? y - view.top - 40 : y > view.bottom - 40 ? y - view.bottom + 40 : 0;
      if (live && pull) box.scrollTop += pull / 5;
      const by = Math.max(
        blocks[0]!.top - me.top,
        Math.min(blocks.at(-1)!.bottom - me.bottom, y + box.scrollTop - y0),
      );
      if (!live && Math.abs(by) > 4) {
        live = true;
        box.dataset.drag = '';
        me.list.forEach((el) => {
          el.dataset.held = '';
        });
      }
      if (live) {
        to = blocks.filter(
          (b, k) => k !== mine && (k < mine ? me.top + by > b.mid : me.bottom + by > b.mid),
        ).length;
        blocks.forEach((b, k) => {
          const shift =
            k === mine ? by : k > mine && k <= to ? -tall : k < mine && k >= to ? tall : 0;
          b.list.forEach((el) => {
            el.style.transform = shift ? `translateY(${shift}px)` : '';
          });
        });
      }
      frame = requestAnimationFrame(draw);
    };
    const end = (keep: boolean) => {
      cancelAnimationFrame(frame);
      knob.removeEventListener('pointermove', go);
      knob.removeEventListener('pointerup', up);
      knob.removeEventListener('pointercancel', off);
      removeEventListener('keydown', esc, true);
      const from = tops();
      delete box.dataset.drag;
      blocks.forEach((b) =>
        b.list.forEach((el) => {
          el.style.transform = '';
          delete el.dataset.held;
        }),
      );
      if (!live) {
        if (keep) focus(q(lines[i]!));
        return;
      }
      const next = keep ? moveTo(lines, i, to) : lines;
      if (next === lines) settle(from);
      else {
        was.current = from;
        change(next, q(lines[i]!));
      }
    };
    const go = (x: globalThis.PointerEvent) => {
        y = x.clientY;
      },
      up = () => end(true),
      off = () => end(false),
      esc = (x: globalThis.KeyboardEvent) => {
        x.preventDefault();
        x.stopPropagation();
        if (x.key === 'Escape') end(false);
      };
    knob.addEventListener('pointermove', go);
    knob.addEventListener('pointerup', up);
    knob.addEventListener('pointercancel', off);
    addEventListener('keydown', esc, true);
    draw();
  };

  const see = (text: string) =>
    /\*\S|\$[^$]+\$|`/.test(text) && (
      <div className="see" role="group" aria-label="Preview">
        <Rich text={text} />
      </div>
    );
  return (
    <div
      ref={root}
      className="writer"
      onKeyDown={(e) => {
        if (e.defaultPrevented || e.nativeEvent.isComposing) return;
        const mod = e.metaKey || e.ctrlKey,
          k = e.key.toLowerCase();
        if (mod && (k === 'z' || k === 'y')) travel(k === 'z' && !e.shiftKey);
        else if (e.key === 'Escape' || (mod && e.key === 'Enter')) onLeave();
        else return;
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <div className="paper" ref={paper} onClick={reveal}>
        {lines.map((l, i) => {
          const parent = hasParts(lines, i),
            name = `Question ${fullLabel(lines, i)}`,
            active = on === l.key,
            all = peers(lines, i),
            nth = all.indexOf(i),
            none = l.marks.every((x) => !x.text.trim()),
            some = l.q.trim() || l.pic;
          return (
            <div
              key={l.key}
              className="ask"
              data-row={l.key}
              data-depth={l.depth}
              data-on={active || undefined}
              onFocus={() => setOn(l.key)}
            >
              <button
                type="button"
                className="num"
                tabIndex={-1}
                data-press="none"
                aria-label={`Move ${name.toLowerCase()}`}
                title="Drag to move"
                onPointerDown={(e) => grab(e, i)}
              >
                {labelOf(lines, i)}
              </button>
              <div
                className="q"
                onPointerDown={(e) => {
                  if (e.target === e.currentTarget) {
                    e.preventDefault();
                    focus(q(l));
                  }
                }}
              >
                <Grow
                  data-f={q(l)}
                  aria-label={name}
                  placeholder={
                    parent
                      ? 'Shared introduction'
                      : !active && !none
                        ? 'Add a question'
                        : l.depth
                          ? 'Part of the question'
                          : 'Question'
                  }
                  value={l.q}
                  onChange={(e) => patch(i, { q: e.target.value }, undefined, undefined, q(l))}
                  onKeyDown={(e) => press(e, i)}
                  onPaste={(e) => paste(e, i)}
                />
                {see(l.q)}
                {l.pic && <Photo pic={l.pic} />}
              </div>
              <Menu
                label={`${name} options`}
                triggerWidth={36}
                triggerTabIndex={-1}
                className="more"
                items={[
                  l.pic
                    ? {
                        label: 'Remove picture',
                        onSelect: () => patch(i, { pic: undefined }, q(l)),
                      }
                    : {
                        label: 'Add picture',
                        onSelect: () => {
                          wants.current = l.key;
                          files.current!.click();
                        },
                      },
                  ...(parent
                    ? []
                    : [
                        {
                          label: l.choice ? 'Written answer' : 'Multiple choice',
                          onSelect: () => patch(i, { choice: !l.choice }, q(l)),
                        },
                      ]),
                  { label: 'Move up', disabled: !nth, onSelect: () => move(i, -1) },
                  {
                    label: 'Move down',
                    disabled: nth === all.length - 1,
                    onSelect: () => move(i, 1),
                  },
                  ...(l.depth
                    ? []
                    : sets
                        .filter((s) => s.id !== at)
                        .map((s) => ({
                          label: `Move to ${s.name || 'New set'}`,
                          onSelect: () => {
                            const z = endOf(lines, i),
                              rest = [...lines.slice(0, i), ...lines.slice(z)],
                              left = rest.length ? rest : [blankLine()];
                            apply(
                              sets.map((x) =>
                                x.id === at
                                  ? { ...x, lines: left }
                                  : x.id === s.id
                                    ? { ...x, lines: [...x.lines, ...lines.slice(i, z)] }
                                    : x,
                              ),
                              q(left[Math.min(i, left.length - 1)]!),
                            );
                            onDropped(true);
                          },
                        }))),
                  { label: 'Delete', onSelect: () => drop(i) },
                ]}
              >
                <MoreIcon width={18} height={18} />
              </Menu>
              {!parent && (
                <ul aria-label={l.choice ? `${name} options` : `${name} mark scheme`}>
                  {l.marks.map((x, j) => {
                    const n = l.choice ? 1 : worth(x.text)[1],
                      blank = !x.text.trim();
                    return (
                      <li key={x.key}>
                        {l.choice ? (
                          <button
                            type="button"
                            data-dot={x.key}
                            className={`bead${x.right ? ' won' : ''}`}
                            data-soft={blank || undefined}
                            data-press="none"
                            tabIndex={-1}
                            role="checkbox"
                            aria-checked={!!x.right}
                            aria-label={`Right answer: ${x.text || `option ${j + 1}`}`}
                            onClick={() =>
                              patch(i, {
                                marks: l.marks.map((y) =>
                                  y === x ? { ...y, right: !y.right || undefined } : y,
                                ),
                              })
                            }
                            onKeyDown={(e) => {
                              if (e.key === 'ArrowRight' || e.key === 'Tab') {
                                e.preventDefault();
                                e.stopPropagation();
                                focus(`m${x.key}`, 0);
                              }
                            }}
                          />
                        ) : (
                          <span
                            data-dot={x.key}
                            className="bead"
                            data-soft={blank || undefined}
                            aria-hidden="true"
                          >
                            {n > 1 && n}
                          </span>
                        )}
                        <div>
                          <Grow
                            data-f={`m${x.key}`}
                            aria-label={l.choice ? `Option ${j + 1}` : `Mark ${j + 1}`}
                            placeholder={
                              l.choice
                                ? j
                                  ? 'Another option'
                                  : 'First option'
                                : j
                                  ? 'Another mark'
                                  : !active && some
                                    ? 'Add a mark scheme'
                                    : 'Mark scheme, one mark per line'
                            }
                            value={x.text}
                            onChange={(e) =>
                              patch(
                                i,
                                {
                                  marks: l.marks.map((y) =>
                                    y === x
                                      ? { ...y, text: e.target.value.replace(/\n/g, ' ') }
                                      : y,
                                  ),
                                },
                                undefined,
                                undefined,
                                `m${x.key}`,
                              )
                            }
                            onKeyDown={(e) => press(e, i, j)}
                            onPaste={(e) => paste(e, i, j)}
                          />
                          {see(x.text)}
                        </div>
                      </li>
                    );
                  })}
                  {l.choice && !none && !l.marks.some((x) => x.right) && (
                    <li className="tell" role="status">
                      Select each correct answer.
                    </li>
                  )}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      <input
        ref={files}
        type="file"
        hidden
        accept="image/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && wants.current !== undefined) picture(file, wants.current);
          e.target.value = '';
        }}
      />
      <div className="last act two">
        <Button ref={foot} variant="primary" size="lg" onClick={another}>
          New question
        </Button>
        <Button variant="secondary" size="lg" onClick={part}>
          Add part
        </Button>
      </div>
    </div>
  );
}
