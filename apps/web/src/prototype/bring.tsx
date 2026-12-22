// PROTOTYPE, throwaway. Bringing cards in: paste or open them, and each line becomes a card and its bar as you watch.
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Button } from '../components/ui/Button';
import { Toggle } from '../components/ui/Toggle';
import type { Lesson } from './lessons';
import { Head, count, type PageKeys } from './side';

export interface Brought {
  q: string;
  a: string;
  /** How well it was known where it came from. */ known?: number;
}
const cells = (line: string, by: string): string[] =>
  by === ','
    ? [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(
        (x) => x[1]?.replaceAll('""', '"') ?? x[2] ?? '',
      )
    : line.split(by);
/** Whatever splits the most lines in two is what lies between the sides. */
export function read(text: string): { q: string; a: string }[] {
  const lines = text.split(/\r?\n/).filter((l) => l.trim()),
    by = ['\t', ' | ', ';', ' – ', ' - ', ' = ', ': ', ',']
      .map((x) => ({ x, n: lines.filter((l) => l.includes(x)).length }))
      .reduce((a, b) => (b.n > a.n ? b : a)).x;
  return lines.map((l) => {
    const [q = '', ...rest] = cells(l, by).map((x) => x.trim());
    return { q, a: (by === ',' || by === '\t' ? rest[0] : rest.join(by)) ?? '' };
  });
}
/** Stands in for a deck opened from Anki, which brings its own progress. */
const ANKI: Brought[] = [
  ['What is the powerhouse of the cell?', 'The mitochondrion.', 0.93],
  ['What do ribosomes make?', 'Proteins.', 0.9],
  ['What is diffusion?', 'The net movement of particles from a high to a low concentration.', 0.84],
  [
    'What is active transport?',
    'Movement against a concentration gradient, using energy from respiration.',
    0.71,
  ],
  ['Which cells carry oxygen?', 'Red blood cells.', 0.96],
  ['What is a stem cell?', 'An undifferentiated cell that can become other types.', 0.62],
  ['What is the role of the xylem?', 'It carries water and mineral ions up from the roots.', 0.55],
  ['What is translocation?', 'The movement of sugars through the phloem.', 0.38],
  ['What does a guard cell do?', 'Opens and closes a stoma.', 0.44],
].map(([q, a, known]) => ({ q, a, known }) as Brought);

export function Bring({
  lesson,
  lessons,
  bars,
  sample,
  onLesson,
  onAdd,
  onClose,
  keys,
  m,
}: {
  lesson: Lesson;
  lessons: Lesson[];
  bars: { k: string; tall: number }[];
  /** For the demonstration button. */ sample: number;
  onLesson: (id: string) => void;
  onAdd: (cards: Brought[]) => void;
  onClose: () => void;
  keys: PageKeys;
  m: number;
}) {
  const [text, setText] = useState(''),
    [deck, setDeck] = useState<Brought[]>(),
    [swap, setSwap] = useState(false),
    [both, setBoth] = useState(false),
    [keep, setKeep] = useState(true),
    [said, say] = useState('');
  const box = useRef<HTMLTextAreaElement>(null),
    file = useRef<HTMLInputElement>(null),
    chart = useRef<HTMLDivElement>(null),
    had = useRef(0);
  const lines = useMemo(
    (): Brought[] => (deck ?? read(text)).map((x) => (swap ? { ...x, q: x.a, a: x.q } : x)),
    [deck, text, swap],
  );
  const old = useMemo(
    () => new Set(lesson.keys.map((k) => lesson.asked[k]!.qa.slice(0, 2).join('\n').toLowerCase())),
    [lesson],
  );
  const twin = (x: Brought) => old.has(`${x.q}\n${x.a}`.toLowerCase()),
    good = lines.filter((x) => x.q && x.a && !twin(x)),
    half = lines.length - lines.filter((x) => x.q && x.a).length,
    twins = lines.filter(twin).length;
  const made = both ? good.flatMap((x) => [x, { ...x, q: x.a, a: x.q }]) : good;
  useEffect(() => {
    box.current?.focus({ preventScroll: true });
  }, []);
  useEffect(() => {
    if (sample) {
      setDeck(ANKI);
      say('');
    }
  }, [sample]);
  // Only bars that were not there before stand up, so typing never disturbs the rest.
  useLayoutEffect(() => {
    const fresh = [...chart.current!.querySelectorAll<HTMLElement>('[data-made]')],
      from = had.current;
    had.current = fresh.length;
    if (m)
      fresh.slice(from).forEach((el, i, all) =>
        el.animate([{ transform: 'scaleY(0)' }, { transform: el.style.transform }], {
          duration: 420 * m,
          delay: (110 * m * i) / all.length,
          easing: 'cubic-bezier(.3, 1.3, .4, 1)',
          fill: 'backwards',
        }),
      );
  }, [made.length, m]);
  const open = async (f?: File) => {
    if (!f) return;
    if (/\.apkg$/i.test(f.name)) {
      say('This prototype cannot read Anki files. The yellow button shows a sample deck');
      return;
    }
    setDeck(undefined);
    setText((await f.text()).trim());
    say('');
  };
  const add = () => {
    if (made.length) onAdd(made.map((x) => (deck && keep ? x : { q: x.q, a: x.a })));
  };
  keys.current = (k) => {
    if (k === ' ' && made.length) add();
    else return false;
    return true;
  };
  const notes = [
    half && `${count(half, 'line has', 'lines have')} only one side`,
    twins && `${count(twins, 'card is', 'cards are')} already in this lesson`,
  ]
    .filter(Boolean)
    .join('. ');
  return (
    <>
      <Head
        acts={
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        }
      >
        <span className="making">
          Import cards into{' '}
          <select aria-label="Lesson" value={lesson.id} onChange={(e) => onLesson(e.target.value)}>
            {lessons
              .filter((l) => !l.loose)
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name || 'New lesson'}
                </option>
              ))}
          </select>
        </span>
      </Head>
      <div className="chart" ref={chart}>
        <span
          className="strip live"
          data-many={bars.length + made.length > 250 || undefined}
          aria-hidden="true"
        >
          {bars.map((b) => (
            <i key={b.k} style={{ transform: `scaleY(${b.tall})` }} />
          ))}
          {made.map((x, i) => (
            <i
              key={`m${i}`}
              data-made=""
              className="due"
              style={{ transform: `scaleY(${deck && keep ? x.known : 0.12})` }}
            />
          ))}
        </span>
      </div>
      <div
        className="pour-in"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void open(e.dataTransfer.files[0]);
        }}
      >
        {deck ? (
          <div className="deck-in">
            <b>Sample deck from Anki</b>
            <Toggle label="Keep my Anki progress" checked={keep} onChange={setKeep} />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setDeck(undefined);
                requestAnimationFrame(() => box.current?.focus());
              }}
            >
              Paste instead
            </Button>
          </div>
        ) : (
          <textarea
            ref={box}
            aria-label="Cards to import, one per line"
            placeholder={
              'One card per line. Separate question and answer with a tab or comma.\nQuizlet: choose Export, then paste here.'
            }
            spellCheck={false}
            data-full={!lines.length || undefined}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              say('');
            }}
            onKeyDown={(e) => {
              if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') add();
              else if (e.key === 'Escape') {
                if (text) box.current!.blur();
                else onClose();
              } else return;
              e.preventDefault();
              e.stopPropagation();
            }}
          />
        )}
        {lines.length > 0 && (
          <>
            <div className="how-in">
              <Button variant="ghost" size="sm" onClick={() => setSwap(!swap)}>
                Swap sides
              </Button>
              <Toggle label="Ask both ways" checked={both} onChange={setBoth} />
              {notes && (
                <span className="aside" role="status">
                  {notes}
                </span>
              )}
            </div>
            <div className="page flat-rows">
              {lines.slice(0, 200).map((x, i) => (
                <div key={i} data-off={!x.q || !x.a || twin(x) || undefined}>
                  <span>{x.q || 'No question'}</span>
                  <span>{x.a || 'No answer'}</span>
                </div>
              ))}
              {lines.length > 200 && <p className="aside">And {lines.length - 200} more</p>}
            </div>
          </>
        )}
      </div>
      <div className="last sending">
        <input
          ref={file}
          type="file"
          hidden
          accept=".csv,.tsv,.txt,.apkg"
          onChange={(e) => {
            void open(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        {lines.length ? (
          <Button
            variant="primary"
            size="lg"
            className="w-full max-w-md"
            disabled={!made.length}
            onClick={add}
          >
            {made.length ? `Add ${count(made.length, 'card')}` : 'Nothing to add yet'}
          </Button>
        ) : (
          <Button
            variant="secondary"
            size="lg"
            className="w-full max-w-md"
            onClick={() => file.current!.click()}
          >
            Choose a file
          </Button>
        )}
        <p className="under" role="status">
          {lines.length ? '' : said || 'CSV, text or an Anki deck'}
        </p>
      </div>
    </>
  );
}
