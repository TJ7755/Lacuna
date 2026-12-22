// PROTOTYPE, throwaway. Permission for AI marking, asked for when there is first an answer to mark.
import { useEffect, useLayoutEffect, useRef } from 'react';
import { JEV_PROVIDER } from '@lacuna/core/jev/types';
import { Button } from '../components/ui/Button';
import { fold } from './maker';

const TERMS = [
  ['Does', 'Marks answers, picks multiple-choice options and sorts techniques.'],
  ['Sends', `Your answers and study text, to ${JEV_PROVIDER.name} in the ${JEV_PROVIDER.region}.`],
  ['Keeps', `Nothing. ${JEV_PROVIDER.name} says it doesn’t train on what you send.`],
  ['You', 'Should leave out personal details. You can correct marks or switch off AI marking.'],
];

/** Grows out of whatever handed the answer in, and shrinks into the marking dot. Nothing is sent until someone agrees.
 * The key that handed the answer in must not also agree, so neither button starts focused. */
export function Permit({
  title,
  yes,
  no,
  from,
  m,
  onChoose,
}: {
  title: string;
  yes: string;
  no: string;
  from?: DOMRect;
  m: number;
  onChoose: (agreed: boolean) => void;
}) {
  const root = useRef<HTMLDivElement>(null),
    skin = useRef<HTMLSpanElement>(null),
    body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);
  // Only if the card would cover the answer, the words above use some of the space over them, and give it back afterwards.
  useLayoutEffect(() => {
    const words = root
        .current!.closest('.study:not(.question)')
        ?.querySelector<HTMLElement>('.words'),
      said = words?.querySelector('.yours');
    if (!words || !said) return;
    const room = parseFloat(getComputedStyle(words).paddingTop),
      short = Math.min(
        room - 8,
        said.getBoundingClientRect().bottom + 14 - root.current!.getBoundingClientRect().top,
      );
    if (short <= 0) return;
    const slide = (by: number) => {
      if (m)
        words.querySelectorAll('h2').forEach((el) =>
          el.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], {
            duration: 320 * m,
            easing: 'cubic-bezier(.3, 1.2, .4, 1)',
          }),
        );
    };
    words.style.paddingTop = `${room - short}px`;
    slide(short);
    return () => {
      words.style.paddingTop = '';
      slide(-short);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it opens
  }, []);
  useLayoutEffect(() => {
    if (!m) return;
    const to = root.current!.getBoundingClientRect();
    if (from)
      skin.current!.animate(
        [
          {
            left: `${from.left - to.left}px`,
            top: `${from.top - to.top}px`,
            width: `${from.width}px`,
            height: `${from.height}px`,
            borderRadius: '24px',
          },
          {
            left: 0,
            top: 0,
            width: `${to.width}px`,
            height: `${to.height}px`,
            borderRadius: '28px',
          },
        ],
        { duration: 320 * m, easing: 'cubic-bezier(.3, 1.2, .4, 1)' },
      );
    // The words wait for the rising answer to go by.
    body.current!.animate([{ opacity: 0 }, { opacity: 1 }], {
      duration: 180 * m,
      delay: (from ? 200 : 0) * m,
      fill: 'backwards',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, as it opens
  }, []);
  const choose = (agreed: boolean) => {
    const r = root.current!.getBoundingClientRect();
    onChoose(agreed);
    if (from)
      fold(
        r,
        agreed
          ? new DOMRect(r.left + r.width / 2 - 27, r.bottom - 54, 54, 54)
          : new DOMRect(r.left + r.width / 2 - 225, r.bottom - 48, 450, 48),
        m,
      );
  };
  return (
    <div
      ref={root}
      className="permit"
      role="group"
      aria-labelledby="permit"
      aria-describedby="permit-terms"
      tabIndex={-1}
      onKeyDown={(e) => {
        if (
          e.key !== 'Escape' &&
          !(e.target === root.current && (e.key === ' ' || e.key === 'Enter'))
        )
          return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Escape') choose(false);
      }}
    >
      <span ref={skin} className="plane" aria-hidden="true" />
      <div ref={body} className="inside">
        <header>
          <h3 id="permit">{title}</h3>
          <a href={JEV_PROVIDER.privacyPolicyUrl} target="_blank" rel="noreferrer">
            Privacy policy
          </a>
        </header>
        <dl id="permit-terms">
          {TERMS.map(([name, text]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <div className="choose">
          <Button variant="primary" size="lg" onClick={() => choose(true)}>
            {yes}
          </Button>
          <Button variant="secondary" size="lg" onClick={() => choose(false)}>
            {no}
          </Button>
        </div>
      </div>
    </div>
  );
}
