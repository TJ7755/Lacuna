import { useRef, useState, type RefObject } from 'react';
import { StudyControls } from '../../pages/learn/StudyControls';
import type { StudyGradeFeedback } from '../../pages/learn/StudyGradeButton';
import { FLIGHT_MS, flightPath, wordsBox } from '../../pages/learn/wordsFlight';
import { CARDS } from './sample';
import { N, type Done } from './scenes';

/** Expected recall after Again, Hard, Good and Easy. */
const GRADES = [0.12, 0.6, 0.94, 0.99];
const COMMIT_MS = 60;

/** A graded question condenses into its own bar, as it does in the app. */
function condense(
  words: HTMLElement,
  bar: Pick<DOMRect, 'left' | 'width' | 'bottom'>,
  right: boolean,
  m: number,
) {
  if (m === 0 || !words.animate) return;
  const box = words.getBoundingClientRect(),
    text = wordsBox(words),
    copy = words.cloneNode(true) as HTMLElement;
  copy.className = 'landing-flight';
  copy.setAttribute('aria-hidden', 'true');
  Object.assign(copy.style, {
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    font: getComputedStyle(words).font,
    letterSpacing: getComputedStyle(words).letterSpacing,
    transformOrigin: `${text.left + text.width / 2 - box.left}px ${text.top + text.height / 2 - box.top}px`,
    transitionDuration: `${200 * m}ms`,
  });
  document.body.append(copy);
  if (right) requestAnimationFrame(() => copy.setAttribute('data-correct', ''));
  void copy
    .animate(flightPath(text, bar), { duration: FLIGHT_MS * m, fill: 'forwards' })
    .finished.finally(() => copy.remove());
}

/** Today's cards, studied with the app's own controls. Each grade changes that card's bar in `strip`. */
export function LandingStudy({
  done,
  onGrade,
  strip,
  m,
}: {
  done: Done;
  onGrade: (card: number, recall: number) => void;
  strip: RefObject<HTMLDivElement | null>;
  m: number;
}) {
  const now = CARDS.findIndex((_, j) => done[j] === undefined),
    card = CARDS[now];
  const [shown, setShown] = useState(false),
    [feedback, setFeedback] = useState<StudyGradeFeedback>(),
    field = useRef<HTMLInputElement>(null),
    box = useRef<HTMLDivElement>(null),
    words = useRef<HTMLHeadingElement>(null),
    busy = useRef(false);
  const show = () => {
    setShown(true);
    box.current?.focus({ preventScroll: true });
  };
  const grade = (g: number) => {
    if (!shown || !card || busy.current) return;
    busy.current = true;
    setFeedback({ input: (g + 1) as 1 | 2 | 3 | 4, serial: now + 1 });
    setTimeout(() => {
      busy.current = false;
      if (!strip.current || !words.current) return;
      const r = strip.current.getBoundingClientRect(),
        width = r.width / N;
      condense(words.current, { left: r.left + now * width, width, bottom: r.bottom }, g > 1, m);
      setShown(false);
      setFeedback(undefined);
      onGrade(now, GRADES[g]!);
      box.current?.focus({ preventScroll: true });
    }, COMMIT_MS * m);
  };
  return (
    <div
      className="landing-try"
      ref={box}
      role="group"
      aria-label="Try some cards"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.metaKey || e.ctrlKey || e.altKey || !card) return;
        if (e.key === ' ' && !shown) show();
        else if (shown && /^[1-4]$/.test(e.key)) grade(Number(e.key) - 1);
        else if (e.key !== ' ' || e.target !== box.current) return;
        e.preventDefault();
      }}
    >
      {card ? (
        <>
          <div className="landing-card">
            <h3 key={now} ref={words}>
              {card[0]}
            </h3>
            {shown && <p>{card[1]}</p>}
          </div>
          <StudyControls
            key={now}
            phase={shown ? 'answer' : 'question'}
            feedback={feedback}
            isTypingCard={false}
            isTouchMode={false}
            gradingMode="manual"
            typedAnswer=""
            typingInputRef={field}
            onTypedAnswer={() => {}}
            onReveal={show}
            onAnswer={(g) => grade(Number(g) - 1)}
            m={m}
          />
        </>
      ) : (
        <div className="landing-card">
          <h3>That’s everything due today</h3>
        </div>
      )}
    </div>
  );
}
