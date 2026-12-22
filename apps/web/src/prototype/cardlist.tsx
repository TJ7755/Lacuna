// PROTOTYPE, throwaway. Every card in a course. Find some, pick some, and move or delete them together.
import {
  memo,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type RefObject,
} from 'react';
import { Button } from '../components/ui/Button';
import { SearchIcon } from '../components/ui/icons';
import { flat } from './cards';
import { glide, type Bar } from './outline';

/** `id` is also the row's own number: a card's key, or for a sample deck its number below zero. Cards made together share a `group`. */
export interface Entry {
  id: number;
  group: number;
  q: string;
  a: string;
  /** What finds it, besides its words. */ also: string;
  bar?: Bar;
}
export interface Part {
  id: string;
  name: string;
  cards: Entry[];
}
/** The words as they read, ready to be searched. */
export const entry = (
  id: number,
  group: number,
  q: string,
  a: string,
  also: string[] = [],
): Entry => ({
  id,
  group,
  q: flat(q),
  a: flat(a),
  also: [...also, /œ/.test(q + a) ? `${q} ${a}`.replace(/œ/g, 'oe') : ''].join(' '),
});

/** Searches ignore capitals and accents, so “etre” finds “être”. Each letter keeps its place. */
const bare = (s: string) =>
  [...s]
    .map((c) => (c.length > 1 ? c : c.normalize('NFD')[0]!.toLowerCase()))
    .join('')
    .replace(/’/g, "'");
const Found = ({ text, find }: { text: string; find: string }) => {
  const i = find ? bare(text).indexOf(find) : -1;
  return i < 0 ? (
    text
  ) : (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + find.length)}</mark>
      {text.slice(i + find.length)}
    </>
  );
};
const Line = memo(function Line({
  c,
  find,
  on,
  picked,
  act,
}: {
  c: Entry;
  find: string;
  on: boolean;
  picked: boolean;
  act: RefObject<
    (
      e: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean },
      id: number,
      dot: boolean,
      row: Element,
    ) => void
  >;
}) {
  return (
    <div data-id={c.id} data-on={on || undefined} data-picked={picked || undefined}>
      <button
        data-press="none"
        data-card={c.id}
        onClick={(e) => act.current(e, c.id, false, e.currentTarget)}
      >
        <span>
          <Found text={c.q} find={find} />
        </span>
        <span>
          <Found text={c.a} find={find} />
        </span>
      </button>
      <button
        data-press="none"
        className="dot"
        role="checkbox"
        tabIndex={-1}
        aria-checked={picked}
        aria-label={`Select ${c.q}`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={(e) => act.current(e, c.id, true, e.currentTarget)}
      />
    </div>
  );
});

export interface Find {
  text: string;
  top: number;
}
export function CardIndex({
  parts,
  find,
  onFind,
  m,
  keys,
  start,
  onOpen,
  onNew,
  onMove,
  onDelete,
  back,
}: {
  parts: Part[];
  find: RefObject<Find>;
  onFind: () => void;
  m: number;
  keys: RefObject<((k: string) => boolean) | undefined>;
  /** A lesson to begin at. */ start: RefObject<string | undefined>;
  onOpen: (id: number, row: Element) => void;
  onNew: (el: Element) => void;
  onMove: (ids: number[], from: DOMRect, done: () => void) => void;
  onDelete: (ids: number[]) => void;
  back?: { label: string; run: () => void };
}) {
  const root = useRef<HTMLDivElement>(null),
    field = useRef<HTMLInputElement>(null),
    chart = useRef<HTMLDivElement>(null),
    span = useRef<HTMLElement>(null);
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set()),
    [on, setOn] = useState<number>(),
    anchor = useRef<number>(undefined),
    base = useRef<ReadonlySet<number>>(new Set()),
    was = useRef<Map<string, number>>(undefined);
  const text = find.current.text,
    wanted = bare(text.trim());
  const shown = useMemo(
    () =>
      (wanted
        ? parts.map((p) => ({
            ...p,
            cards: p.cards.filter((c) =>
              [c.q, c.a, p.name, c.also].some((x) => bare(x).includes(wanted)),
            ),
          }))
        : parts
      ).filter((p) => p.cards.length),
    [parts, wanted],
  );
  const every = useMemo(() => parts.flatMap((p) => p.cards), [parts]),
    list = useMemo(() => shown.flatMap((p) => p.cards), [shown]),
    seen = useMemo(() => new Set(list.map((c) => c.id)), [list]);
  // Only cards that still exist count.
  const mine = useMemo(
      () => every.filter((c) => picked.has(c.id)).map((c) => c.id),
      [every, picked],
    ),
    picking = mine.length > 0,
    charted = every.length > 0 && every.every((c) => c.bar);
  const rowOf = (id: number) => root.current!.querySelector<HTMLElement>(`[data-card="${id}"]`);
  const search = (to: string) => {
    find.current = { text: to, top: 0 };
    if (root.current) root.current.scrollTop = 0;
    setOn(undefined);
    onFind();
  };
  /** Cards made together, such as both directions of one, go together. */
  const whole = (ids: number[]) => {
    const groups = new Set(every.filter((c) => ids.includes(c.id)).map((c) => c.group));
    return every.filter((c) => groups.has(c.group)).map((c) => c.id);
  };
  const pick = (next: Iterable<number>, from?: number) => {
    const all = new Set(next);
    base.current = all;
    anchor.current = from;
    setPicked(all);
  };
  const toggle = (id: number) => {
    const ids = whole([id]),
      next = new Set(mine);
    ids.forEach((x) => (picked.has(id) ? next.delete(x) : next.add(x)));
    pick(next, id);
  };
  /** Everything between the last one chosen and this one. It grows and shrinks as it is dragged out. */
  const reach = (id: number) => {
    const a = list.findIndex((c) => c.id === anchor.current),
      z = list.findIndex((c) => c.id === id);
    if (a < 0) {
      toggle(id);
      return;
    }
    setPicked(
      new Set([
        ...base.current,
        ...whole(list.slice(Math.min(a, z), Math.max(a, z) + 1).map((c) => c.id)),
      ]),
    );
  };
  const act = useRef<
    (
      e: { shiftKey: boolean; metaKey: boolean; ctrlKey: boolean },
      id: number,
      dot: boolean,
      row: Element,
    ) => void
  >(() => {});
  act.current = (e, id, dot, row) => {
    if (e.shiftKey) reach(id);
    else if (dot || picking || e.metaKey || e.ctrlKey) toggle(id);
    else onOpen(id, row);
  };

  // Rows close up, or make room, when cards leave or come back.
  const mark = () => {
    const box = root.current!,
      view = box.getBoundingClientRect();
    was.current = new Map(
      [...box.querySelectorAll<HTMLElement>('[data-id]')].flatMap((el) => {
        const r = el.getBoundingClientRect();
        return r.bottom > view.top - 100 && r.top < view.bottom + 100
          ? [[el.dataset.id!, r.top] as const]
          : [];
      }),
    );
  };
  useLayoutEffect(() => {
    const from = was.current;
    was.current = undefined;
    if (from)
      glide(
        root.current!.querySelectorAll<HTMLElement>('[data-id]'),
        (el) => from.get(el.dataset.id!),
        m,
      );
  });
  const drop = () => {
    if (!picking) return;
    const i = list.findIndex((c) => picked.has(c.id)),
      rest = list.filter((c) => !picked.has(c.id)),
      to = rest[Math.min(Math.max(i, 0), rest.length - 1)];
    mark();
    pick([]);
    onDelete(mine);
    if (to) requestAnimationFrame(() => rowOf(to.id)?.focus({ preventScroll: true }));
  };
  const shift = (el: Element) => {
    if (picking) onMove(mine, el.getBoundingClientRect(), () => pick([]));
  };

  const walk = (d: number, far: boolean) => {
    const rows = [...root.current!.querySelectorAll<HTMLElement>('[data-card]')],
      i = rows.indexOf(document.activeElement as HTMLElement),
      to = rows[i < 0 ? 0 : i + d];
    if (i === 0 && d < 0) {
      field.current?.focus();
      return;
    }
    if (!to) return;
    if (far && i >= 0) {
      const here = Number(rows[i]!.dataset.card);
      if (anchor.current === undefined || !picked.has(here)) pick(mine, here);
      reach(Number(to.dataset.card));
    }
    to.focus({ preventScroll: true });
    to.scrollIntoView({ block: 'nearest' });
  };
  keys.current = (k) => {
    if (k === 'find') {
      field.current?.focus();
      field.current?.select();
    } else if (k === 'all') pick([...mine, ...whole(list.map((c) => c.id))]);
    else if (k === 'ArrowDown' || k === 'ArrowUp') walk(k === 'ArrowDown' ? 1 : -1, false);
    else if (k === 'Escape' && picking) pick([]);
    else if (k === 'Escape' && text) search('');
    else return false;
    return true;
  };
  const press = (e: KeyboardEvent) => {
    const id = Number((e.target as HTMLElement).dataset.card);
    if (Number.isNaN(id) || e.altKey || e.metaKey || e.ctrlKey) return;
    if (e.key === ' ') {
      if (e.type === 'keydown' && !e.repeat) {
        if (e.shiftKey) reach(id);
        else toggle(id);
      }
    } else if (e.type === 'keyup') return;
    else if (e.shiftKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp'))
      walk(e.key === 'ArrowDown' ? 1 : -1, true);
    else if (e.key === 'Enter') {
      e.preventDefault();
      e.stopPropagation();
      onOpen(id, e.target as Element);
      return;
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && picking) drop();
    else return;
    e.preventDefault();
    e.stopPropagation();
  };

  // A line under the chart shows which stretch of it is on screen.
  const follow = useRef(() => {});
  follow.current = () => {
    const box = root.current,
      line = span.current;
    if (!box || !line || !chart.current) return;
    const rows = box.querySelectorAll<HTMLElement>('[data-id]'),
      view = box.getBoundingClientRect();
    const first = (y: number) => {
      let a = 0,
        z = rows.length;
      while (a < z) {
        const mid = (a + z) >> 1;
        if (rows[mid]!.getBoundingClientRect().bottom <= y) a = mid + 1;
        else z = mid;
      }
      return a;
    };
    const a = first(view.top + 30),
      z = Math.min(rows.length - 1, first(view.bottom - 12)),
      bars = chart.current.querySelectorAll<HTMLElement>('.strip i');
    const bar = (i: number) =>
        bars[every.findIndex((c) => `${c.id}` === rows[i]?.dataset.id)]?.getBoundingClientRect(),
      from = bar(a),
      to = bar(z),
      left = chart.current.getBoundingClientRect().left;
    line.style.opacity =
      from && to && (rows.length < every.length || box.scrollHeight > box.clientHeight + 1)
        ? '1'
        : '0';
    if (from && to) {
      line.style.left = `${from.left - left}px`;
      line.style.width = `${Math.max(4, to.right - from.left)}px`;
    }
  };
  useLayoutEffect(() => {
    follow.current();
  });
  useEffect(() => {
    const box = root.current;
    if (!box) return;
    let raf = 0;
    const on1 = () => {
        find.current.top = box.scrollTop;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => follow.current());
      },
      o = new ResizeObserver(on1);
    box.addEventListener('scroll', on1, { passive: true });
    o.observe(box);
    return () => {
      cancelAnimationFrame(raf);
      box.removeEventListener('scroll', on1);
      o.disconnect();
    };
  }, [find]);
  // Leaving to edit a card comes back to the same place.
  useLayoutEffect(() => {
    const box = root.current,
      to = start.current;
    if (!box) return;
    start.current = undefined;
    if (to) box.querySelector(`[data-part="${to}"]`)?.scrollIntoView({ block: 'start' });
    else box.scrollTop = find.current.top;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it opens
  }, []);

  const scrub = (e: PointerEvent) => {
    if (e.type === 'pointerdown') {
      if (e.button) return;
      e.preventDefault();
      e.currentTarget.setPointerCapture(e.pointerId);
    } else if (!e.buttons) return;
    const bars = [...chart.current!.querySelectorAll<HTMLElement>('.strip i')];
    let best: number | undefined,
      near = Infinity;
    bars.forEach((el, i) => {
      const id = every[i]?.id;
      if (id === undefined || !seen.has(id)) return;
      const r = el.getBoundingClientRect(),
        d = Math.abs(e.clientX - r.left - r.width / 2);
      if (d < near) {
        near = d;
        best = id;
      }
    });
    if (best === undefined || best === on) return;
    rowOf(best)?.scrollIntoView({ block: 'center' });
    setOn(best);
  };
  const faded = (id: number) => (wanted && !seen.has(id)) || (picking && !picked.has(id));
  return (
    <>
      {charted && (
        <div
          ref={chart}
          className="chart index"
          data-many={every.length > 250 || undefined}
          onPointerDown={scrub}
          onPointerMove={scrub}
        >
          <span className="strip live" aria-hidden="true">
            {parts.flatMap((p) =>
              p.cards.map((c, i) => (
                <i
                  key={c.id}
                  data-k={c.bar!.k}
                  className={c.bar!.kind}
                  data-first={i === 0 && c !== every[0] ? '' : undefined}
                  data-faded={faded(c.id) || undefined}
                  style={{ transform: `scaleY(${c.bar!.tall})` }}
                />
              )),
            )}
          </span>
          <i ref={span} className="span" aria-hidden="true" />
        </div>
      )}
      {every.length > 8 && (
        <div className="find">
          <SearchIcon width={18} height={18} />
          <input
            ref={field}
            aria-label="Find a card"
            placeholder="Find a card"
            spellCheck={false}
            autoComplete="off"
            value={text}
            onChange={(e) => search(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown' || e.key === 'Enter') {
                root.current!.querySelector<HTMLElement>('[data-card]')?.focus();
              } else if (e.key === 'Escape') {
                if (text) search('');
                else e.currentTarget.blur();
              } else return;
              e.preventDefault();
              e.stopPropagation();
            }}
          />
          <span role="status">
            {picking
              ? `${mine.length} selected`
              : wanted && !list.length
                ? 'Nothing matches'
                : `${list.length} card${list.length === 1 ? '' : 's'}`}
          </span>
        </div>
      )}
      {every.length ? (
        <div
          ref={root}
          className="page all"
          data-picking={picking || undefined}
          onKeyDown={press}
          onKeyUp={press}
        >
          {shown.map((p) => (
            <section key={p.id} data-part={p.id}>
              {p.name && <h2>{p.name}</h2>}
              <div className="rows">
                {p.cards.map((c) => (
                  <Line
                    key={c.id}
                    c={c}
                    find={wanted}
                    on={c.id === on}
                    picked={picked.has(c.id)}
                    act={act}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="words">
          <h2>No cards yet</h2>
        </div>
      )}
      <div className="last act two">
        {picking ? (
          <>
            <Button variant="primary" size="lg" onClick={(e) => shift(e.currentTarget)}>
              Move {mine.length} card{mine.length === 1 ? '' : 's'}
            </Button>
            <Button variant="ghost" onClick={drop}>
              Delete
            </Button>
            <Button variant="ghost" onClick={() => pick([])}>
              Cancel
            </Button>
          </>
        ) : (
          <>
            <Button variant="primary" size="lg" onClick={(e) => onNew(e.currentTarget)}>
              New card
            </Button>
            {back && (
              <Button
                variant="ghost"
                onClick={() => {
                  if (root.current) mark();
                  back.run();
                }}
              >
                {back.label}
              </Button>
            )}
          </>
        )}
      </div>
    </>
  );
}
