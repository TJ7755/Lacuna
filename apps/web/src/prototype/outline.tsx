// PROTOTYPE, throwaway. A course's lessons, in the order they are learnt. Drag a row, or use its menu, to change them.
import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { Menu } from '../components/ui/Menu';
import { MoreIcon } from '../components/ui/icons';
import type { Lesson } from './lessons';

const SETTLE = 'cubic-bezier(.3, 1.2, .4, 1)';
export interface Bar {
  k: string;
  kind: string;
  tall: number;
}
export interface Row {
  l: Lesson;
  known: boolean;
  bars: Bar[];
}
/** Call `mark` before a change made from outside, so that it can be animated from where everything stood. */
export interface Outline {
  mark: (then?: string) => void;
}
interface Was {
  rows: Map<string, number>;
  bars: Map<string, { r: DOMRect; row: string; colour: string }>;
  /** The row to focus afterwards. */ then?: string;
}

/** Rows glide from where they were. Those out of sight are left alone. */
export function glide(
  els: Iterable<HTMLElement>,
  was: (el: HTMLElement) => number | undefined,
  m: number,
) {
  if (!m) return;
  // Every measurement comes before the first animation, so nothing is laid out twice.
  const moves = [...els].map((el) => {
    const from = was(el),
      r = el.getBoundingClientRect();
    return {
      el,
      by: from === undefined ? 0 : from - r.top,
      seen: r.bottom > -200 && r.top < innerHeight + 200,
    };
  });
  for (const { el, by, seen } of moves)
    if (seen && Math.abs(by) > 1)
      el.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], {
        duration: 280 * m,
        easing: SETTLE,
      });
}
/** Bars that have been deleted sink out of sight where they stood. */
export function sinkFrom(list: { r: DOMRect; colour: string }[], m: number) {
  if (!m) return;
  list.forEach(({ r, colour }, i) => {
    const el = document.createElement('i');
    el.className = 'sunk';
    el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, {
      left: `${r.left}px`,
      top: `${r.top}px`,
      width: `${r.width}px`,
      height: `${r.height}px`,
      background: colour,
    });
    document.body.append(el);
    void el
      .animate([{ transform: 'none' }, { transform: 'scaleY(0)' }], {
        duration: 220 * m,
        delay: (80 * i * m) / list.length,
        easing: 'cubic-bezier(.5, 0, .8, .4)',
        fill: 'forwards',
      })
      .finished.finally(() => el.remove());
  });
}
/** A menu in a list that scrolls is followed as it grows. */
export function follow(box: HTMLElement, target: Element) {
  const menu = target.closest('[data-expanding-action]'),
    end = performance.now() + 450;
  if (!menu) return;
  const step = () => {
    if (!menu.isConnected || !menu.querySelector('[aria-expanded="true"]')) return;
    const over = menu.getBoundingClientRect().bottom + 8 - box.getBoundingClientRect().bottom;
    if (over > 0) box.scrollTop += over;
    if (performance.now() < end) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

export function LessonList({
  rows,
  next,
  m,
  api,
  onOpen,
  onMove,
  onDelete,
}: {
  rows: Row[];
  /** The lesson to learn next. */ next?: string;
  m: number;
  api: RefObject<Outline | null>;
  onOpen: (i: number, row: Element) => void;
  onMove: (i: number, to: number) => void;
  onDelete: (i: number, keep: boolean) => void;
}) {
  const root = useRef<HTMLDivElement>(null),
    was = useRef<Was>(undefined),
    dragged = useRef(false),
    many = rows.length > 8;
  const list = () => [...root.current!.querySelectorAll<HTMLElement>(':scope > [data-row]')],
    real = rows.filter((r) => !r.l.loose).length;
  const mark = (then?: string) => {
    const view = root.current?.getBoundingClientRect();
    if (!view) return;
    was.current = {
      then,
      rows: new Map(list().map((el) => [el.dataset.row!, el.getBoundingClientRect().top])),
      bars: new Map(
        m
          ? [...root.current!.querySelectorAll<HTMLElement>('[data-k]')].map((el) => {
              const r = el.getBoundingClientRect();
              return [
                el.dataset.k!,
                {
                  r,
                  row: el.closest<HTMLElement>('[data-row]')!.dataset.row!,
                  colour:
                    r.bottom > view.top && r.top < view.bottom
                      ? getComputedStyle(el).backgroundColor
                      : '',
                },
              ];
            })
          : [],
      ),
    };
  };
  useImperativeHandle(api, () => ({ mark }));
  useLayoutEffect(() => {
    const before = was.current;
    was.current = undefined;
    if (!before) return;
    const els = list();
    if (before.then) {
      const to = els.find((el) => el.dataset.row === before.then);
      to?.querySelector<HTMLElement>('.row')!.focus({ preventScroll: true });
      to?.scrollIntoView({ block: 'nearest' });
    }
    if (!m) return;
    const here = new Set<string>(),
      bars: { el: HTMLElement; frames: Keyframe[]; part: number }[] = [],
      into = new Set<HTMLElement>(),
      names: { el: HTMLElement; by?: number }[] = [];
    for (const row of els) {
      const id = row.dataset.row!,
        top = before.rows.get(id),
        mine = [...row.querySelectorAll<HTMLElement>('[data-k]')],
        joins = mine.some((el) => before.bars.get(el.dataset.k!)?.row !== id);
      mine.forEach((el) => here.add(el.dataset.k!));
      if (top !== undefined && !joins) continue;
      // Bars have come here from another row, so each flies from where it was. They pass behind the words.
      into.add(row);
      names.push({
        el: row.querySelector<HTMLElement>('.name')!,
        by: top === undefined ? undefined : top - row.getBoundingClientRect().top,
      });
      mine.forEach((el, n) => {
        const from = before.bars.get(el.dataset.k!)?.r,
          to = el.getBoundingClientRect(),
          rest = el.style.transform,
          tall = Number(/[\d.]+/.exec(rest)?.[0] ?? 1);
        bars.push({
          el,
          part: n / mine.length,
          frames: from
            ? [
                {
                  transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px, ${from.bottom - to.bottom}px) scale(${from.width / Math.max(0.1, to.width)}, ${(tall * from.height) / Math.max(0.1, to.height)})`,
                },
                { transform: `translate(0, 0) scale(1, ${tall})` },
              ]
            : [{ transform: 'scaleY(0)' }, { transform: rest }],
        });
      });
    }
    glide(
      els.filter((el) => !into.has(el)),
      (el) => before.rows.get(el.dataset.row!),
      m,
    );
    names.forEach(({ el, by }) =>
      el.animate(
        by === undefined
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [{ transform: `translateY(${by}px)` }, { transform: 'none' }],
        { duration: 280 * m, easing: by === undefined ? 'ease-out' : SETTLE },
      ),
    );
    into.forEach((row) => {
      row.dataset.into = '';
      setTimeout(() => {
        delete row.dataset.into;
      }, 480 * m);
    });
    bars.forEach(({ el, frames, part }) =>
      el.animate(frames, {
        duration: 360 * m,
        delay: 110 * part * m,
        easing: 'cubic-bezier(.3, 1.1, .4, 1)',
        fill: 'backwards',
      }),
    );
    sinkFrom(
      [...before.bars].flatMap(([k, x]) => (!here.has(k) && x.colour ? [x] : [])),
      m,
    );
  });
  // A long course opens at the lesson to learn next.
  useLayoutEffect(() => {
    if (many && next && !root.current!.contains(document.activeElement))
      root.current!.querySelector(`[data-row="${next}"]`)?.scrollIntoView({ block: 'center' });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it opens
  }, []);

  const move = (i: number, to: number) => {
    if (to < 0 || to >= real || to === i || rows[i]!.l.loose) return;
    mark(rows[i]!.l.id);
    onMove(i, to);
  };
  const drop = (i: number, keep: boolean) => {
    if (rows[i]!.l.loose) return;
    mark((rows[i + 1] ?? rows[i - 1])?.l.id);
    onDelete(i, keep);
  };
  /** A row follows the pointer once it has moved a little, and its neighbours make room. A click still opens it. */
  const grab = (e: PointerEvent<HTMLButtonElement>, i: number) => {
    dragged.current = false;
    if (e.button || rows[i]!.l.loose || e.pointerType === 'touch') return;
    const knob = e.currentTarget,
      box = root.current!,
      at = (el: HTMLElement) => {
        const r = el.getBoundingClientRect();
        return {
          el,
          top: r.top + box.scrollTop,
          bottom: r.bottom + box.scrollTop,
          mid: (r.top + r.bottom) / 2 + box.scrollTop,
        };
      };
    const blocks = list().slice(0, real).map(at),
      me = blocks[i]!,
      tall = real > 1 ? blocks[1]!.top - blocks[0]!.top : 0,
      y0 = e.clientY + box.scrollTop;
    let y = e.clientY,
      to = i,
      live = false,
      frame = 0;
    const draw = () => {
      const view = box.getBoundingClientRect(),
        pull =
          y < view.top + 40 ? y - view.top - 40 : y > view.bottom - 40 ? y - view.bottom + 40 : 0;
      if (pull) box.scrollTop += Math.max(-14, Math.min(14, pull / 5));
      const by = Math.max(
        blocks[0]!.top - me.top,
        Math.min(blocks.at(-1)!.bottom - me.bottom, y + box.scrollTop - y0),
      );
      to = blocks.filter(
        (b, k) => k !== i && (k < i ? me.top + by > b.mid : me.bottom + by > b.mid),
      ).length;
      blocks.forEach((b, k) => {
        const shift = k === i ? by : k > i && k <= to ? -tall : k < i && k >= to ? tall : 0;
        b.el.style.transform = shift ? `translateY(${shift}px)` : '';
      });
      frame = requestAnimationFrame(draw);
    };
    const over = new AbortController(),
      s = { signal: over.signal };
    const end = (keep: boolean) => {
      over.abort();
      cancelAnimationFrame(frame);
      if (!live) return;
      mark(keep ? rows[i]!.l.id : undefined);
      delete box.dataset.drag;
      delete me.el.dataset.held;
      blocks.forEach((b) => {
        b.el.style.transform = '';
      });
      if (keep && to !== i) onMove(i, to);
      else {
        const from = was.current!.rows;
        was.current = undefined;
        glide(
          blocks.map((b) => b.el),
          (el) => from.get(el.dataset.row!),
          m,
        );
      }
    };
    addEventListener(
      'pointermove',
      (p) => {
        y = p.clientY;
        if (live || Math.abs(y - e.clientY) < 5) return;
        live = true;
        dragged.current = true;
        knob.setPointerCapture(e.pointerId);
        knob.focus({ preventScroll: true });
        box.dataset.drag = '';
        me.el.dataset.held = '';
        draw();
      },
      s,
    );
    addEventListener('pointerup', () => end(true), s);
    addEventListener('pointercancel', () => end(false), s);
    addEventListener('blur', () => end(false), s);
    addEventListener(
      'keydown',
      (x) => {
        if (!live) return;
        x.preventDefault();
        x.stopPropagation();
        if (x.key === 'Escape') end(false);
      },
      { ...s, capture: true },
    );
  };
  const press = (e: KeyboardEvent, i: number) => {
    if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown'))
      move(i, i + (e.key === 'ArrowDown' ? 1 : -1));
    else if ((e.key === 'Delete' || e.key === 'Backspace') && !e.repeat && !e.metaKey && !e.ctrlKey)
      drop(i, true);
    else return;
    e.preventDefault();
    e.stopPropagation();
  };
  return (
    <div
      ref={root}
      className="lessons"
      data-many={many || undefined}
      data-list=""
      onClick={(e: MouseEvent) => follow(root.current!, e.target as Element)}
    >
      {rows.map(({ l, known, bars }, i) => (
        <div
          key={l.id}
          data-row={l.id}
          data-loose={l.loose || undefined}
          style={{ '--n': bars.length } as CSSProperties}
        >
          <button
            className="row"
            data-press="none"
            aria-label={`${l.name}, ${bars.length} card${bars.length === 1 ? '' : 's'}${known ? '' : ', new'}`}
            aria-keyshortcuts={l.loose ? undefined : 'Alt+ArrowUp Alt+ArrowDown Delete'}
            onPointerDown={(e) => grab(e, i)}
            onKeyDown={(e) => press(e, i)}
            onClick={(e) => {
              if (dragged.current) {
                dragged.current = false;
                return;
              }
              onOpen(i, e.currentTarget);
            }}
          >
            <span className="name">{l.name}</span>
            <span className="strip" aria-hidden="true">
              {bars.map((b) => (
                <i
                  key={b.k}
                  data-k={b.k}
                  className={b.kind}
                  style={{ transform: `scaleY(${b.tall})` }}
                />
              ))}
            </span>
          </button>
          {!l.loose && (
            <Menu
              label={`${l.name} options`}
              triggerWidth={36}
              triggerTabIndex={-1}
              className="more"
              items={[
                { label: 'Move up', disabled: !i, onSelect: () => move(i, i - 1) },
                { label: 'Move down', disabled: i === real - 1, onSelect: () => move(i, i + 1) },
                ...(bars.length
                  ? [
                      { label: 'Delete lesson, keep cards', onSelect: () => drop(i, true) },
                      { label: 'Delete lesson and cards', onSelect: () => drop(i, false) },
                    ]
                  : [{ label: 'Delete', onSelect: () => drop(i, true) }]),
              ]}
            >
              <MoreIcon width={18} height={18} />
            </Menu>
          )}
        </div>
      ))}
    </div>
  );
}
