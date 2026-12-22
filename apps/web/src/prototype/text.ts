// PROTOTYPE, throwaway. Notes as blocks of styled text. A run with a `key` is the answer to a card.
export interface Run {
  text: string;
  key?: number;
  b?: boolean;
  i?: boolean;
}
/** A picture has no runs. There is always a text block after one, for the caret. */
export interface Block {
  kind: 'p' | 'h' | 'li' | 'pic';
  runs: Run[];
  src?: string;
  ratio?: number;
}
/** A position: which block, and how many characters in. */
export type At = [number, number];

type Char = Omit<Run, 'text'> & { c: string };
export const length = (b: Block) => b.runs.reduce((n, r) => n + r.text.length, 0);
export const textOf = (b: Block) => b.runs.map((r) => r.text).join('');
const chars = (b: Block): Char[] =>
  b.runs.flatMap(({ text, ...style }) => text.split('').map((c) => ({ ...style, c })));
const like = (a: Omit<Run, 'text'>, b: Omit<Run, 'text'>) =>
  a.key === b.key && !a.b === !b.b && !a.i === !b.i;
const block = (kind: Block['kind'], list: Char[]): Block => {
  const runs: Run[] = [];
  for (const { c, ...style } of list) {
    const last = runs.at(-1);
    if (last && like(last, style)) last.text += c;
    else runs.push({ ...style, text: c });
  }
  return { kind, runs };
};
export const before = (a: At, b: At) => a[0] < b[0] || (a[0] === b[0] && a[1] < b[1]);

/** Replaces what lies between two positions. `text` may hold several blocks. */
export function replace(doc: Block[], from: At, to: At, text: Block[]): { doc: Block[]; at: At } {
  if (from[0] === to[0] && doc[from[0]]!.kind === 'pic') {
    const i = from[0] + 1;
    if (doc[i]?.kind === 'p' && !length(doc[i])) return replace(doc, [i, 0], [i, 0], text);
    return replace(
      [...doc.slice(0, i), { kind: 'p', runs: [] }, ...doc.slice(i)],
      [i, 0],
      [i, 0],
      text,
    );
  }
  // A selection that only touches the top of a picture leaves it alone; one that starts at a picture takes it.
  if (doc[to[0]]!.kind === 'pic')
    return replace(doc, from, [to[0] - 1, length(doc[to[0] - 1]!)], text);
  if (doc[from[0]]!.kind === 'pic')
    return replace(doc.with(from[0], { kind: 'p', runs: [] }), from, to, text);
  const first = chars(doc[from[0]]!),
    last = chars(doc[to[0]]!),
    head = first.slice(0, from[1]),
    tail = last.slice(to[1]);
  const gone = from[0] === to[0] ? first.slice(from[1], to[1]) : [],
    near: Partial<Char> = gone[0] ?? head.at(-1) ?? {};
  // Typing inside an answer extends it; typing just after one does not. Typing over all of one keeps the card.
  const key = gone.length
    ? gone.every((c) => c.key === gone[0]!.key)
      ? gone[0]!.key
      : undefined
    : head.at(-1)?.key === tail[0]?.key
      ? head.at(-1)?.key
      : undefined;
  const added = text.map((b) => ({
    kind: b.kind,
    list: chars(b).map((c): Char =>
      text.length === 1 && c.key === undefined
        ? { ...c, key, b: c.b ?? near.b, i: c.i ?? near.i }
        : c,
    ),
  }));
  if (added.length < 2) {
    const mid = added[0]?.list ?? [],
      kind =
        !head.length && !doc[from[0]]!.runs.length && added[0] ? added[0].kind : doc[from[0]]!.kind;
    return {
      doc: [
        ...doc.slice(0, from[0]),
        block(added[0]?.kind === 'p' ? doc[from[0]]!.kind : kind, [...head, ...mid, ...tail]),
        ...doc.slice(to[0] + 1),
      ],
      at: [from[0], head.length + mid.length],
    };
  }
  const end = added.at(-1)!,
    start = added[0]!;
  const made = [
    block(head.length ? doc[from[0]]!.kind : start.kind, [...head, ...start.list]),
    ...added.slice(1, -1).map((x) => block(x.kind, x.list)),
    block(end.kind, [...end.list, ...tail]),
  ];
  return {
    doc: once([...doc.slice(0, from[0]), ...made, ...doc.slice(to[0] + 1)]),
    at: [from[0] + made.length - 1, end.list.length],
  };
}
/** An answer split across two blocks stays with the first. */
function once(doc: Block[]) {
  const seen = new Set<number>();
  return doc.map((b) => {
    const mine = new Set(b.runs.flatMap((r) => (r.key === undefined ? [] : [r.key]))),
      again = [...mine].filter((k) => seen.has(k));
    mine.forEach((k) => seen.add(k));
    return again.length
      ? block(
          b.kind,
          chars(b).map((c) => (again.includes(c.key!) ? { ...c, key: undefined } : c)),
        )
      : b;
  });
}
export function split(doc: Block[], [i, at]: At): { doc: Block[]; at: At } {
  const b = doc[i]!,
    list = chars(b);
  if (b.kind !== 'p' && !list.length) return { doc: doc.with(i, { ...b, kind: 'p' }), at: [i, 0] };
  const rest = b.kind === 'h' && at === list.length ? 'p' : b.kind;
  return {
    doc: once([
      ...doc.slice(0, i),
      block(b.kind, list.slice(0, at)),
      block(rest, list.slice(at)),
      ...doc.slice(i + 1),
    ]),
    at: [i + 1, 0],
  };
}
export const style = (doc: Block[], from: At, to: At, part: Partial<Omit<Run, 'text'>>) =>
  doc.map((b, i) =>
    i < from[0] || i > to[0] || b.kind === 'pic'
      ? b
      : block(
          b.kind,
          chars(b).map((c, j) =>
            (i > from[0] || j >= from[1]) && (i < to[0] || j < to[1]) ? { ...c, ...part } : c,
          ),
        ),
  );
export const every = (doc: Block[], from: At, to: At, part: 'b' | 'i') =>
  doc.every(
    (b, i) =>
      i < from[0] ||
      i > to[0] ||
      chars(b).every(
        (c, j) => (i === from[0] && j < from[1]) || (i === to[0] && j >= to[1]) || c[part],
      ),
  );
export const unkey = (doc: Block[], key: number) =>
  doc.map((b) =>
    b.runs.some((r) => r.key === key)
      ? block(
          b.kind,
          chars(b).map((c) => (c.key === key ? { ...c, key: undefined } : c)),
        )
      : b,
  );

/** Reads the Markdown people paste. Lacuna's own {{c1::answer}} is pasted as its words. */
export function read(source: string): Block[] {
  return source
    .replace(/\r/g, '')
    .replace(/\{\{c\d+::(.+?)(?:::.*?)?\}\}/g, '$1')
    .split(/\n+/)
    .filter((l) => l.trim())
    .map((line) => {
      const [, mark = '', text = ''] = /^\s*(#{1,6}\s+|[-*•]\s+)?(.*)$/.exec(line)!,
        runs: Run[] = [];
      for (const bit of text.split(/(\*\*.+?\*\*|(?<![\w*])[*_][^*_\s][^*_]*[*_](?!\w))/)) {
        if (!bit) continue;
        if (/^\*\*.+\*\*$/.test(bit)) runs.push({ text: bit.slice(2, -2), b: true });
        else if (/^[*_].+[*_]$/.test(bit)) runs.push({ text: bit.slice(1, -1), i: true });
        else runs.push({ text: bit });
      }
      return { kind: mark[0] === '#' ? 'h' : mark ? 'li' : 'p', runs };
    });
}
