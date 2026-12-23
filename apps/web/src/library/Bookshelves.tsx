import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from 'react';
import { m as motion } from 'motion/react';
import { OTHER_SUBJECT_HUE, SUBJECT_HUES } from '../components/public/subjects';
import { scaledSpring } from '../components/ui/motion';
import { SegmentedPills } from '../components/ui/SegmentedPills';
import { speedMultiplier, useMotionSpeed } from '../state/motionSpeed';
import { BookDetails } from './BookDetails';
import { courseCodes, type LibraryCourse } from './catalogue';
import { arrangeShelves, type Arrangement, type Place } from './shelves';
import './library.css';

const count = new Intl.NumberFormat('en-GB');

function matches(course: LibraryCourse, query: string) {
  const text = [
    course.subject,
    course.board,
    course.qualification,
    courseCodes(course),
    ...course.topics,
  ]
    .join(' ')
    .toLocaleLowerCase('en-GB');
  return query
    .toLocaleLowerCase('en-GB')
    .split(/\s+/)
    .every((term) => text.includes(term));
}

/** The board is already on the shelf or on the book, so the qualification needn't repeat it. */
function level(course: LibraryCourse) {
  return course.qualification
    .replace(course.board, '')
    .trim()
    .replace('9–1', '9\u2060–\u20601')
    .replace(' (', '\u00a0(');
}

export function Bookshelves({
  courses,
  openId,
  onOpen,
}: {
  courses: readonly LibraryCourse[];
  openId: string | undefined;
  onOpen: (id?: string) => void;
}) {
  const [speed] = useMotionSpeed();
  const m = speedMultiplier(speed);
  const [query, setQuery] = useState('');
  const [by, setBy] = useState<Arrangement>('subject');
  const [width, setWidth] = useState(0);
  const [panelHeight, setPanelHeight] = useState(360);
  const [helpOpen, setHelpOpen] = useState(false);
  const [settled, setSettled] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLInputElement>(null);
  /** Where each book last stood, so one that is filtered out sinks where it was. */
  const [stood, setStood] = useState<ReadonlyMap<string, Place>>(new Map());

  const shown = useMemo(
    () => courses.filter((course) => matches(course, query.trim())),
    [courses, query],
  );
  const chosen = shown.find((course) => course.id === openId);
  const shelves = useMemo(
    () => arrangeShelves(width || 1040, shown, by, chosen?.id, panelHeight),
    [width, shown, by, chosen, panelHeight],
  );
  // The arrow keys follow the shelves as they stand with nothing open.
  const closedOrder = useMemo(
    () => arrangeShelves(width || 1040, shown, by, undefined, 0).order,
    [width, shown, by],
  );
  const [lastPlaces, setLastPlaces] = useState(shelves.places);
  if (lastPlaces !== shelves.places) {
    setLastPlaces(shelves.places);
    setStood(new Map([...stood, ...lastPlaces]));
  }

  useLayoutEffect(() => {
    const element = stage.current;
    if (!element) return;
    const read = () => setWidth(element.clientWidth);
    const observer = new ResizeObserver(read);
    observer.observe(element);
    read();
    return () => observer.disconnect();
  }, []);
  useLayoutEffect(() => {
    const element = panel.current;
    if (!element) return;
    const read = () => setPanelHeight(element.offsetHeight);
    const observer = new ResizeObserver(read);
    observer.observe(element);
    read();
    return () => observer.disconnect();
  }, [chosen]);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), 700 * m);
    return () => clearTimeout(timer);
  }, [m]);

  const showOpenBook = useEffectEvent(() => {
    const place = chosen && shelves.places.get(chosen.id);
    if (!place || !shelves.panel || !stage.current) return;
    const top = stage.current.getBoundingClientRect().top + place.y;
    const foot = top + Math.max(place.h, shelves.panel.y - place.y + panelHeight);
    if (top >= 60 && foot <= window.innerHeight - 20) return;
    window.scrollBy({
      top: Math.min(top - 72, Math.max(foot - window.innerHeight + 40, top - 72)),
      behavior: m > 0 ? 'smooth' : 'auto',
    });
  });
  useEffect(() => showOpenBook(), [chosen?.id, by]);

  const focusBook = (id: string | undefined) =>
    stage.current?.querySelector<HTMLElement>(`[data-book="${id}"]`)?.focus();

  /** The book on the next shelf up or down that stands nearest. */
  const beside = (id: string, step: number) => {
    const from = shelves.places.get(id);
    if (!from) return undefined;
    const away = (other: string) => Math.abs(shelves.places.get(other)!.x - from.x);
    return closedOrder
      .filter((other) => shelves.places.get(other)?.line === from.line + step)
      .sort((a, b) => away(a) - away(b))[0];
  };

  const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
    if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
    const target = event.target as HTMLElement;
    const typing = target === field.current;
    const { key } = event;
    if (key === 'Escape') {
      if (chosen) {
        onOpen();
        requestAnimationFrame(() => focusBook(chosen.id));
      } else if (query) setQuery('');
      else return;
      event.preventDefault();
      return;
    }
    if (typing) {
      if (key === 'Enter' && closedOrder[0]) onOpen(closedOrder[0]);
      else if (key === 'ArrowDown') focusBook(closedOrder[0]);
      else return;
      event.preventDefault();
      return;
    }
    if (key.startsWith('Arrow')) {
      if (target.closest('[role=radiogroup]')) return;
      const held = target.dataset.book ?? chosen?.id;
      if (key === 'ArrowLeft' || key === 'ArrowRight') {
        const index = held ? closedOrder.indexOf(held) : -1;
        const step = key === 'ArrowLeft' ? -1 : 1;
        const next = closedOrder[Math.min(closedOrder.length - 1, Math.max(0, index + step))];
        if (!next) return;
        if (chosen) onOpen(next);
        focusBook(next);
      } else {
        if (!held || chosen) return;
        const next = beside(held, key === 'ArrowUp' ? -1 : 1);
        if (next) focusBook(next);
        else if (key === 'ArrowUp') field.current?.focus();
        else return;
      }
      event.preventDefault();
    } else if (key === '/') {
      field.current?.focus();
      event.preventDefault();
    } else if (/^[a-z0-9]$/i.test(key)) {
      // The letter itself lands in the field.
      field.current?.focus();
    }
  });
  useEffect(() => {
    const listen = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener('keydown', listen);
    return () => window.removeEventListener('keydown', listen);
  }, []);

  const spring = scaledSpring(m, 300, 30);
  const arrival = scaledSpring(m, 230, 22);

  return (
    <section
      className="public-hold public-section library"
      style={{ '--motion': m } as CSSProperties}
    >
      <h1>Find your exam course</h1>
      <p className="public-lead">Free cards, notes and exam questions for your syllabus.</p>
      {courses.length === 0 ? (
        <p className="library-none">Courses are on their way</p>
      ) : (
        <>
          <div className="library-find">
            <input
              ref={field}
              type="search"
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                if (openId) onOpen();
              }}
              placeholder="Subject, exam board or code"
              aria-label="Find a course"
              autoComplete="off"
              spellCheck={false}
            />
            <SegmentedPills
              label="Arrange by"
              value={by}
              options={[
                { value: 'subject', label: 'By subject' },
                { value: 'board', label: 'By exam board' },
              ]}
              motionMultiplier={m}
              onChange={setBy}
            />
          </div>
          <p className="library-none" role="status">
            {shown.length ? (
              <span className="sr-only">{count.format(shown.length)} courses</span>
            ) : (
              `No courses match “${query.trim()}”`
            )}
          </p>
          <div
            className="library-shelves"
            role="group"
            aria-label="Courses"
            ref={stage}
            style={{ height: shelves.height }}
          >
            {shelves.labels.map((label) => (
              <motion.h2
                key={label.name}
                initial={false}
                animate={{ x: label.x, y: label.y }}
                transition={spring}
              >
                {label.name}
              </motion.h2>
            ))}
            {shelves.rails.map((y, index) => (
              <motion.i
                key={index}
                className="library-plank"
                initial={false}
                animate={{ y }}
                transition={spring}
                aria-hidden="true"
              />
            ))}
            {width > 0 &&
              courses.map((course) => {
                const place = shelves.places.get(course.id);
                const was = stood.get(course.id) ?? { x: 0, y: 0, w: 0, h: 0 };
                const to = place ?? { x: was.x, y: was.y + was.h, w: was.w, h: 0 };
                const turn = Math.max(0, closedOrder.indexOf(course.id)) / courses.length;
                return (
                  <motion.button
                    key={course.id}
                    type="button"
                    data-book={course.id}
                    data-thin={place?.thin}
                    data-open={place?.open}
                    // The book itself moves when pressed, so it takes no press effect.
                    data-press="none"
                    className="library-book"
                    inert={!place}
                    aria-expanded={!!place?.open}
                    aria-label={`${course.subject}, ${course.qualification} ${courseCodes(course)}`}
                    style={
                      {
                        '--cover': SUBJECT_HUES[course.subject] ?? OTHER_SUBJECT_HUE,
                      } as CSSProperties
                    }
                    initial={m > 0 ? { x: to.x, y: to.y + to.h, width: to.w, height: 0 } : false}
                    animate={{ x: to.x, y: to.y, width: to.w, height: to.h }}
                    transition={
                      settled || m === 0 ? spring : { ...arrival, delay: 0.11 * m * turn }
                    }
                    onClick={() => onOpen(place?.open ? undefined : course.id)}
                  >
                    <span>
                      <b>{by === 'subject' ? course.board : course.subject}</b>
                      <span>{level(course)}</span>
                      <span className="library-code">
                        {courseCodes(course)}
                        {place?.open && course.revision !== undefined && (
                          <small>Revision {course.revision}</small>
                        )}
                      </span>
                    </span>
                  </motion.button>
                );
              })}
            {chosen && shelves.panel && (
              <div
                key={chosen.id}
                ref={panel}
                className="library-inside"
                style={{ left: shelves.panel.x, top: shelves.panel.y, width: shelves.panel.w }}
              >
                <BookDetails course={chosen} />
              </div>
            )}
          </div>
          <div className="library-unsure">
            <button type="button" aria-expanded={helpOpen} onClick={() => setHelpOpen(!helpOpen)}>
              Not sure which one is yours?
            </button>
            {helpOpen && (
              <div>
                <p>
                  GCSE and IGCSE are different qualifications. Check your school’s exam board and
                  the code on your exam timetable. If you can’t find the code, ask your teacher.
                </p>
                <p>Combined Science is separate from Biology, Chemistry and Physics.</p>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
}
