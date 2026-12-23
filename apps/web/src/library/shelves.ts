import type { LibraryCourse } from './catalogue';

export type Arrangement = 'subject' | 'board';

/** Where one book stands. `line` counts the shelves downwards, for the arrow keys. */
export interface Place {
  x: number;
  y: number;
  w: number;
  h: number;
  line: number;
  thin?: boolean;
  open?: boolean;
}

export interface Shelves {
  places: Map<string, Place>;
  labels: { name: string; x: number; y: number }[];
  rails: number[];
  /** Where the open book's details go. */
  panel?: { x: number; y: number; w: number };
  height: number;
  /** Course ids in reading order. */
  order: string[];
}

const SMALL = 760;
const FULL = 1040;
const GAP = 4;
const GROUP_GAP = 36;
const OPEN_WIDTH = 264;
const OPEN_HEIGHT_SMALL = 132;
const THIN = 38;

/**
 * Where every book stands. Thickness follows cards and height follows marks of practice. Groups
 * share a shelf when they fit. An open book moves to the start of its shelf, and the others on it
 * stand thin at the far end.
 */
export function arrangeShelves(
  width: number,
  courses: readonly LibraryCourse[],
  by: Arrangement,
  openId: string | undefined,
  panelHeight: number,
): Shelves {
  const small = width < SMALL;
  const scale = small ? Math.min(1, width / 460) : width / FULL;
  const headHeight = small ? 40 : 52;
  const between = small ? 26 : 44;
  const marks = courses.map((course) => course.stats?.practiceMarks ?? 0);
  const least = Math.min(...marks);
  const spread = Math.max(1, Math.max(...marks) - least);
  const thickness = (course: LibraryCourse) => (98 + (course.stats?.cards ?? 0) * 0.022) * scale;
  const heightOf = (course: LibraryCourse) =>
    (small ? 126 : 142) + 54 * (((course.stats?.practiceMarks ?? 0) - least) / spread);

  const places = new Map<string, Place>();
  const labels: Shelves['labels'] = [];
  const rails: number[] = [];
  let panel: Shelves['panel'];
  let y = 0;
  let line = 0;

  const sizes = new Map<string, number>();
  for (const course of courses) sizes.set(course[by], (sizes.get(course[by]) ?? 0) + 1);
  const single = (name: string) => (sizes.get(name)! > 1 ? 0 : 1);
  const then = by === 'subject' ? 'board' : 'subject';
  const groups = [...sizes.keys()]
    .sort((a, b) => single(a) - single(b) || a.localeCompare(b))
    .map((name) => {
      const own = courses
        .filter((course) => course[by] === name)
        .sort((a, b) => a[then].localeCompare(b[then]) || a.code.localeCompare(b.code));
      const books = own.reduce((total, course) => total + thickness(course) + GAP, -GAP);
      return { name, own, w: Math.max(name.length * (small ? 11 : 15), books) };
    });

  const shelves: (typeof groups)[] = [];
  for (const group of groups) {
    const last = shelves.at(-1);
    const used = last?.reduce((total, other) => total + other.w + GROUP_GAP, 0) ?? 0;
    if (last && used + group.w <= width) last.push(group);
    else shelves.push([group]);
  }

  /** Stands books side by side, starting another line when one is full. */
  const stand = (own: LibraryCourse[]) => {
    let x = 0;
    let row: { course: LibraryCourse; x: number; w: number }[] = [];
    const settle = () => {
      if (!row.length) return;
      const foot = y + Math.max(...row.map(({ course }) => heightOf(course)));
      for (const { course, x: left, w } of row) {
        const h = heightOf(course);
        places.set(course.id, { x: left, y: foot - h, w, h, line });
      }
      rails.push(foot);
      y = foot + 10;
      row = [];
      line++;
    };
    for (const course of own) {
      const w = thickness(course);
      if (x > 0 && x + w > width + 1) {
        settle();
        x = 0;
      }
      row.push({ course, x, w });
      x += w + GAP;
    }
    settle();
    y -= 10;
  };

  for (const shelf of shelves) {
    const all = shelf.flatMap((group) => group.own);
    const chosen = all.find((course) => course.id === openId);
    const top = y;
    y += headHeight;
    if (chosen) {
      const rest = all.filter((course) => course !== chosen);
      labels.push({ name: chosen[by], x: 0, y: top });
      if (small) {
        places.set(chosen.id, { x: 0, y, w: width, h: OPEN_HEIGHT_SMALL, open: true, line });
        panel = { x: 0, y: y + OPEN_HEIGHT_SMALL + 24, w: width };
        y += OPEN_HEIGHT_SMALL + 24 + panelHeight + 24;
        line++;
        rails.push(y - 12);
        if (rest.length) stand(rest);
        else y -= 12;
      } else {
        const side = rest.length * (THIN + GAP);
        const h = Math.max(360, panelHeight);
        const foot = y + h;
        places.set(chosen.id, { x: 0, y, w: OPEN_WIDTH, h, open: true, line });
        rest.forEach((course, index) => {
          const own = heightOf(course);
          places.set(course.id, {
            x: width - side + GAP + index * (THIN + GAP),
            y: foot - own,
            w: THIN,
            h: own,
            thin: true,
            line,
          });
        });
        panel = { x: OPEN_WIDTH + 40, y, w: width - OPEN_WIDTH - 40 - (side ? side + 40 : 0) };
        y = foot;
        line++;
        rails.push(foot);
      }
    } else if (shelf.length === 1) {
      labels.push({ name: shelf[0].name, x: 0, y: top });
      stand(shelf[0].own);
    } else {
      let x = 0;
      const foot = y + Math.max(...all.map(heightOf));
      for (const group of shelf) {
        labels.push({ name: group.name, x, y: top });
        let left = x;
        for (const course of group.own) {
          const w = thickness(course);
          const h = heightOf(course);
          places.set(course.id, { x: left, y: foot - h, w, h, line });
          left += w + GAP;
        }
        x += group.w + GROUP_GAP;
      }
      y = foot;
      line++;
      rails.push(foot);
    }
    y += between;
  }
  return {
    places,
    labels,
    rails,
    panel,
    height: Math.max(0, y - between + 2),
    order: [...places]
      .sort(([, a], [, b]) => a.line - b.line || a.x - b.x)
      .map(([courseId]) => courseId),
  };
}
