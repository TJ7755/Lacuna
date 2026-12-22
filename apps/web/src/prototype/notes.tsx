// PROTOTYPE, throwaway. A lesson's notes: the page you read is the page you write.
import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { type Lesson } from './lessons';
import {
  before,
  every,
  length,
  read,
  replace,
  split,
  style,
  textOf,
  type At,
  type Block,
} from './text';

/** Some words travel into a bar's foot, and the bar answers. */
function pour(
  words: string,
  at: DOMRect,
  colour: string,
  bar: DOMRect,
  foot: number,
  m: number,
  delay = 0,
) {
  if (m === 0) return;
  const ghost = document.createElement('div');
  ghost.className = 'ghost phrase';
  ghost.textContent = words;
  ghost.setAttribute('aria-hidden', 'true');
  Object.assign(ghost.style, { left: `${at.left}px`, top: `${at.top}px`, color: colour });
  document.body.append(ghost);
  const w = ghost.offsetWidth,
    dx = bar.left + bar.width / 2 - at.left - w / 2,
    dy = foot - at.top - at.height / 2,
    end = Math.min(0.12, (bar.width * 2) / w);
  const frames = Array.from({ length: 13 }, (_, k) => {
    const t = k / 12,
      p = t * t * (3 - 2 * t);
    return {
      transform: `translate(${dx * p ** 1.5}px, ${dy * p}px) scale(${1 + (end - 1) * p})`,
      opacity: t > 0.8 ? 1 - (t - 0.8) * 4 : 1,
    };
  });
  void ghost
    .animate(frames, { duration: 420 * m, delay: delay * m, fill: 'both' })
    .finished.finally(() => ghost.remove());
}
export const spring = (bar: Element, m: number, delay: number, from = 0.06) => {
  if (m)
    bar.animate(
      [
        { transform: `scaleY(${from})` },
        { transform: 'scaleY(.5)', offset: 0.4 },
        { transform: 'scaleY(.06)' },
      ],
      { duration: 420 * m, delay: delay * m, easing: 'ease-out', fill: 'backwards' },
    );
};
/** The phrases that cards ask about leave the notes, each becoming its card's bar. */
export function gather(l: Lesson, m: number) {
  const strip = document.querySelector('.strip.live'),
    bars = strip?.querySelectorAll('i');
  if (!strip || !bars || m === 0) return;
  l.keys.forEach((key, i) => {
    const el = document.querySelector<HTMLElement>(`.notes [data-key="${key}"]`),
      from = el?.getClientRects()[0],
      bar = bars[l.rest.length + i];
    if (!el || !from || !bar) return;
    pour(
      el.textContent!,
      from,
      getComputedStyle(el).caretColor,
      bar.getBoundingClientRect(),
      strip.getBoundingClientRect().bottom,
      m,
      45 * i,
    );
    spring(bar, m, 390 + 45 * i);
  });
}

function draw(b: Block) {
  if (b.kind === 'pic') {
    const el = document.createElement('figure'),
      img = document.createElement('img');
    el.className = 'pic';
    el.contentEditable = 'false';
    el.tabIndex = 0;
    el.setAttribute('role', 'group');
    el.setAttribute('aria-label', 'Picture');
    el.style.aspectRatio = `${b.ratio}`;
    el.style.setProperty('--ratio', `${b.ratio}`);
    img.src = b.src!;
    img.alt = '';
    img.draggable = false;
    el.append(img);
    return el;
  }
  const el = document.createElement(b.kind === 'h' ? 'h3' : 'p');
  if (b.kind === 'li') el.className = 'li';
  for (const r of b.runs) {
    let node: Node = document.createTextNode(r.text);
    for (const [on, tag] of [
      [r.b, 'strong'],
      [r.i, 'em'],
    ] as const)
      if (on) {
        const wrap = document.createElement(tag);
        wrap.append(node);
        node = wrap;
      }
    if (r.key !== undefined) {
      const near = el.lastElementChild as HTMLElement | null;
      if (near?.dataset.key === `${r.key}` && el.lastChild === near) {
        near.append(node);
        continue;
      }
      const wrap = document.createElement('span');
      wrap.className = 'key';
      wrap.dataset.key = `${r.key}`;
      wrap.append(node);
      node = wrap;
    }
    el.append(node);
  }
  if (!b.runs.length) el.append(document.createElement('br'));
  return el;
}

export interface Pen {
  picture: () => void;
  write: () => void;
}
export function Notes({
  lesson,
  pen,
  hover,
  onHover,
  onWrite,
  onCard,
}: {
  lesson: Lesson;
  pen: RefObject<Pen | undefined>;
  hover: number | undefined;
  onHover: (key: number | undefined) => void;
  onWrite: (notes: Block[]) => void;
  onCard: () => void;
}) {
  const root = useRef<HTMLDivElement>(null),
    files = useRef<HTMLInputElement>(null);
  const doc = useRef(lesson.notes),
    drawn = useRef<Block[]>([]);
  const past = useRef<{ doc: Block[]; from: At; to: At }[]>([]),
    next = useRef<typeof past.current>([]),
    typing = useRef(0),
    composing = useRef<Block[]>(undefined);
  const last = useRef<At>(undefined);

  /** Only blocks that changed are drawn again. */
  const paint = () => {
    const box = root.current!,
      was = drawn.current,
      now = doc.current;
    let top = 0,
      end = 0;
    while (top < Math.min(was.length, now.length) && was[top] === now[top]) top++;
    while (
      end < Math.min(was.length, now.length) - top &&
      was[was.length - 1 - end] === now[now.length - 1 - end]
    )
      end++;
    for (let i = was.length - end - 1; i >= top; i--) box.children[i]!.remove();
    const mark = box.children[top] ?? null;
    for (const b of now.slice(top, now.length - end)) box.insertBefore(draw(b), mark);
    drawn.current = now;
    box.toggleAttribute('data-empty', now.length === 1 && !length(now[0]!));
  };
  const where = (node: Node, offset: number): At => {
    const box = root.current!;
    if (node === box)
      return offset < box.children.length
        ? [offset, 0]
        : [box.children.length - 1, length(doc.current.at(-1)!)];
    let el = node;
    while (el.parentNode !== box) el = el.parentNode!;
    if ((el as Element).matches('figure')) return [[...box.children].indexOf(el as Element), 0];
    const range = document.createRange();
    range.setStart(el, 0);
    range.setEnd(node, offset);
    return [[...box.children].indexOf(el as Element), range.toString().length];
  };
  /** The place of the picture that has the focus. */
  const figure = () => {
    const el = document.activeElement?.closest<HTMLElement>('.notes figure');
    return el && root.current!.contains(el) ? [...root.current!.children].indexOf(el) : undefined;
  };
  const chosen = (): [At, At] | undefined => {
    const pic = figure();
    if (pic !== undefined)
      return [
        [pic, 0],
        [pic, 0],
      ];
    const now = getSelection();
    if (!now?.rangeCount || !root.current!.contains(now.anchorNode)) return;
    const r = now.getRangeAt(0);
    return [where(r.startContainer, r.startOffset), where(r.endContainer, r.endOffset)];
  };
  const point = ([i, at]: At): [Node, number] => {
    const el = root.current!.children[i]!,
      walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let left = at,
      last: Node | null = null;
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      if (left <= n.textContent!.length) return [n, left];
      left -= n.textContent!.length;
      last = n;
    }
    return last ? [last, last.textContent!.length] : [el, 0];
  };
  const put = (from: At, to = from) => {
    const block = root.current!.children[to[0]] as HTMLElement,
      page = root.current!.parentElement!;
    if (block.tagName === 'FIGURE') {
      block.focus({ preventScroll: true });
      block.scrollIntoView({ block: 'nearest' });
      return;
    }
    root.current!.focus({ preventScroll: true });
    getSelection()!.setBaseAndExtent(...point(from), ...point(to));
    const [node, at] = point(to),
      r = document.createRange();
    r.setStart(node, at);
    const spot = r.getBoundingClientRect(),
      box = page.getBoundingClientRect(),
      y = spot.height ? spot : block.getBoundingClientRect();
    if (y.bottom > box.bottom - 24) page.scrollTop += y.bottom - box.bottom + 24;
    else if (y.top < box.top + 8) page.scrollTop -= box.top + 8 - y.top;
  };
  /** Every change comes through here, undo included. */
  const apply = (to: Block[], from: At, end = from) => {
    doc.current = to;
    paint();
    put(from, end);
    onWrite(to);
  };
  const keep = (merge = false) => {
    const at =
        chosen() ??
        ([
          [0, 0],
          [0, 0],
        ] as [At, At]),
      now = performance.now();
    if (!merge || now - typing.current > 700 || !past.current.length)
      past.current.push({ doc: doc.current, from: at[0], to: at[1] });
    typing.current = merge ? now : 0;
    next.current = [];
  };
  const travel = (from: typeof past, to: typeof past) => {
    const last = from.current.pop();
    if (!last) return;
    const at = chosen() ?? [last.from, last.to];
    to.current.push({ doc: doc.current, from: at[0], to: at[1] });
    typing.current = 0;
    apply(last.doc, last.from, last.to);
  };

  const addPicture = (
    list: Iterable<File>,
    at: At = last.current ?? [doc.current.length - 1, 0],
  ) => {
    const file = [...list].find((f) => f.type.startsWith('image/'));
    if (!file) return;
    const src = URL.createObjectURL(file),
      img = new Image();
    img.onload = () => {
      if (!root.current) return;
      const i = Math.min(at[0], doc.current.length - 1),
        b = doc.current[i]!,
        blank = b.kind !== 'pic' && !length(b),
        place = blank ? i : i + 1,
        rest = doc.current.slice(i + 1);
      keep();
      apply(
        [
          ...doc.current.slice(0, place),
          { kind: 'pic', runs: [], src, ratio: (img.naturalWidth || 4) / (img.naturalHeight || 3) },
          ...(!rest.length || rest[0]!.kind === 'pic' ? [{ kind: 'p' as const, runs: [] }] : []),
          ...rest,
        ],
        [place, 0],
      );
    };
    img.src = src;
  };
  /** The picture an arrow or a deletion would run into. */
  const beside = (back: boolean, line = false) => {
    const at = chosen();
    if (!at || before(...at) || figure() !== undefined) return;
    const [i, n] = at[0],
      to = i + (back ? -1 : 1);
    if (doc.current[to]?.kind !== 'pic') return;
    if (line) {
      const r = getSelection()!.getRangeAt(0).getClientRects()[0],
        box = root.current!.children[i]!.getBoundingClientRect();
      if (r && (back ? r.top - box.top > r.height : box.bottom - r.bottom > r.height)) return;
    } else if (n !== (back ? 0 : length(doc.current[i]!))) return;
    return [to, 0] as At;
  };
  pen.current = {
    picture: () => files.current!.click(),
    write: () => {
      const i = doc.current.length - 1;
      put([i, length(doc.current[i]!)]);
    },
  };

  const latest = useRef<(e: InputEvent) => void>(undefined);
  latest.current = (e) => {
    if (e.isComposing || e.inputType === 'insertCompositionText') return;
    e.preventDefault();
    const target = e.getTargetRanges()[0],
      now = chosen();
    if (!now) return;
    const range: [At, At] =
        before(...now) || !target
          ? now
          : [
              where(target.startContainer, target.startOffset),
              where(target.endContainer, target.endOffset),
            ],
      kind = e.inputType;
    const text = e.data ?? e.dataTransfer?.getData('text/plain') ?? '';
    if (kind === 'insertText' || kind === 'insertReplacementText') {
      keep(kind === 'insertText' && !before(...now));
      const done = replace(
          doc.current,
          kind === 'insertText' ? now[0] : range[0],
          kind === 'insertText' ? now[1] : range[1],
          [{ kind: 'p', runs: [{ text }] }],
        ),
        i = done.at[0],
        b = done.doc[i]!,
        mark = text === ' ' && b.kind === 'p' && /^(#{1,3}|[-*]) /.exec(textOf(b));
      if (mark && mark[0].length === done.at[1]) {
        const clean = replace(done.doc, [i, 0], done.at, []);
        apply(clean.doc.with(i, { ...clean.doc[i]!, kind: mark[1]![0] === '#' ? 'h' : 'li' }), [
          i,
          0,
        ]);
      } else apply(done.doc, done.at);
    } else if (kind === 'insertParagraph' || kind === 'insertLineBreak') {
      keep();
      const cut = before(...now)
          ? replace(doc.current, ...now, [])
          : { doc: doc.current, at: now[0] },
        done = split(cut.doc, cut.at);
      apply(done.doc, done.at);
    } else if (kind.startsWith('delete') && kind !== 'deleteByDrag') {
      const [i, at] = now[0],
        pic = beside(kind.endsWith('Backward'));
      if (pic) {
        put(pic);
        return;
      }
      if (kind.endsWith('Backward') && !before(...now) && !at && doc.current[i]!.kind !== 'p') {
        keep();
        apply(doc.current.with(i, { ...doc.current[i]!, kind: 'p' }), now[0]);
        return;
      }
      if (!before(...range)) return;
      keep(kind === 'deleteContentBackward' && !before(...now));
      const done = replace(doc.current, ...range, []);
      apply(done.doc, done.at);
    } else if (kind === 'formatBold' || kind === 'formatItalic')
      bold(kind === 'formatBold' ? 'b' : 'i');
  };
  const bold = (part: 'b' | 'i') => {
    const at = chosen();
    if (!at || !before(...at)) return;
    keep();
    apply(style(doc.current, ...at, { [part]: !every(doc.current, ...at, part) }), ...at);
  };
  useLayoutEffect(() => {
    paint();
    const box = root.current!,
      input = (e: InputEvent) => latest.current!(e),
      seen = () => {
        if (box.contains(document.activeElement) && !composing.current)
          last.current = chosen()?.[1] ?? last.current;
      };
    box.addEventListener('beforeinput', input);
    document.addEventListener('selectionchange', seen);
    return () => {
      box.removeEventListener('beforeinput', input);
      document.removeEventListener('selectionchange', seen);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once; the handlers read the latest text
  }, []);
  // After every render, since drawing replaces the phrases.
  useEffect(() => {
    root.current!.querySelectorAll<HTMLElement>('[data-key]').forEach((el) => {
      el.toggleAttribute('data-on', Number(el.dataset.key) === hover);
    });
  });
  return (
    <>
      <div
        ref={root}
        className="notes"
        role="textbox"
        aria-multiline="true"
        aria-label={`${lesson.name || 'Lesson'} notes`}
        contentEditable
        suppressContentEditableWarning
        spellCheck
        tabIndex={0}
        onPointerOver={(e) => {
          const key = (e.target as HTMLElement).closest<HTMLElement>('[data-key]')?.dataset.key;
          onHover(key ? Number(key) : undefined);
        }}
        onPointerLeave={() => onHover(undefined)}
        onMouseDown={(e) => {
          const pic = (e.target as HTMLElement).closest('figure');
          if (pic) {
            e.preventDefault();
            pic.focus({ preventScroll: true });
          }
        }}
        onCompositionStart={() => {
          keep(true);
          composing.current = doc.current;
        }}
        onCompositionEnd={() => {
          // The browser has already drawn this one, so read it back and take over again.
          const box = root.current!,
            i = chosen()?.[0][0] ?? 0,
            b = composing.current![i]!,
            old = textOf(b),
            now = box.children[i]!.textContent!,
            at = chosen()![0];
          let a = 0,
            z = 0;
          while (a < Math.min(old.length, now.length) && old[a] === now[a]) a++;
          while (z < Math.min(old.length, now.length) - a && old.at(-1 - z) === now.at(-1 - z)) z++;
          const done = replace(
            composing.current!,
            [i, a],
            [i, old.length - z],
            now.length - z > a
              ? [{ kind: 'p', runs: [{ text: now.slice(a, now.length - z) }] }]
              : [],
          );
          composing.current = undefined;
          drawn.current = drawn.current.with(i, { ...b });
          apply(done.doc, at);
        }}
        onPaste={(e) => {
          e.preventDefault();
          if (e.clipboardData.files.length) {
            addPicture(e.clipboardData.files);
            return;
          }
          const at = chosen(),
            text = e.clipboardData.getData('text/plain');
          if (!at || !text.trim()) return;
          keep();
          const blocks = read(text),
            lead =
              /^\s/.test(text) && blocks.length === 1 && at[0][1]
                ? [{ kind: 'p' as const, runs: [{ text: ' ' }, ...blocks[0]!.runs] }]
                : blocks,
            done = replace(doc.current, ...at, lead);
          apply(done.doc, done.at);
        }}
        onDragOver={(e) => {
          if (e.dataTransfer.types.includes('Files')) e.preventDefault();
        }}
        onDrop={(e) => {
          e.preventDefault();
          if (!e.dataTransfer.files.length) return;
          const under = [...root.current!.children].findIndex(
            (x) => e.clientY < x.getBoundingClientRect().bottom,
          );
          addPicture(e.dataTransfer.files, [under < 0 ? doc.current.length - 1 : under, 0]);
        }}
        onKeyDown={(e) => {
          if (e.nativeEvent.isComposing) return;
          const mod = e.metaKey || e.ctrlKey,
            k = e.key.toLowerCase(),
            pic = figure();
          const near =
            !mod &&
            !e.shiftKey &&
            !e.altKey &&
            /^Arrow/.test(e.key) &&
            beside(
              e.key === 'ArrowLeft' || e.key === 'ArrowUp',
              e.key === 'ArrowUp' || e.key === 'ArrowDown',
            );
          if (e.key === 'Escape') {
            (document.activeElement as HTMLElement).blur();
            getSelection()?.removeAllRanges();
          } else if (mod && e.key === 'Enter') onCard();
          else if (mod && k === 'z') {
            if (e.shiftKey) travel(next, past);
            else travel(past, next);
          } else if (mod && k === 'y') travel(next, past);
          else if (mod && (k === 'b' || k === 'i')) bold(k);
          else if (pic !== undefined && !mod) {
            const to = pic + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1);
            if (e.key === 'Tab') return;
            if (/^Arrow/.test(e.key)) {
              if (doc.current[to]) put([to, to < pic ? length(doc.current[to]) : 0]);
            } else if (e.key === 'Backspace' || e.key === 'Delete') {
              keep();
              apply(doc.current.toSpliced(pic, 1), [pic, 0]);
            } else if (e.key === 'Enter') {
              keep();
              const blank = { kind: 'p' as const, runs: [] };
              apply(doc.current.toSpliced(pic + 1, 0, blank), [pic + 1, 0]);
            }
          } else if (near) put(near);
          else return;
          e.preventDefault();
          e.stopPropagation();
        }}
      />
      <input
        ref={files}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          addPicture(e.target.files ?? []);
          e.target.value = '';
        }}
      />
    </>
  );
}
