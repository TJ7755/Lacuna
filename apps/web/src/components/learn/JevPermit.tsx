import { useEffect, useId, useLayoutEffect, useRef } from 'react';
import { JEV_PROVIDER } from '@lacuna/core/jev/types';
import { Button } from '../ui/Button';
import './JevPermit.css';

const TERMS = [
  ['Does', 'Marks answers, picks multiple-choice options and sorts techniques.'],
  ['Sends', `Your answers and study text, to ${JEV_PROVIDER.name} in the ${JEV_PROVIDER.region}.`],
  ['Keeps', `Nothing. ${JEV_PROVIDER.name} says it doesn’t train on what you send.`],
  ['You', 'Should leave out personal details. You can correct marks or switch off AI marking.'],
];
const SPRING = 'cubic-bezier(.3, 1.2, .4, 1)';

/**
 * Permission for AI marking. It grows out of whatever handed the answer in, and nothing is sent
 * until someone agrees. The key that handed the answer in must not also agree, so neither button
 * starts focused.
 */
export function JevPermit({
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
  const id = useId();
  const root = useRef<HTMLDivElement>(null);
  const plane = useRef<HTMLSpanElement>(null);
  const body = useRef<HTMLDivElement>(null);

  useEffect(() => {
    root.current?.focus({ preventScroll: true });
  }, []);

  // Only if the panel would cover the answer, the words above give up some of the space over them.
  useLayoutEffect(() => {
    const words = root.current!.parentElement?.querySelector<HTMLElement>('.study-words');
    const said = words?.querySelector('.study-asked');
    if (!words || !said) return;
    const room = parseFloat(getComputedStyle(words).paddingTop);
    const short = Math.min(
      room - 8,
      said.getBoundingClientRect().bottom + 14 - root.current!.getBoundingClientRect().top,
    );
    if (short <= 0) return;
    const slide = (by: number) => {
      if (m === 0) return;
      words
        .querySelector('.study-question')
        ?.animate([{ transform: `translateY(${by}px)` }, { transform: 'none' }], {
          duration: 320 * m,
          easing: SPRING,
        });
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
    if (m === 0) return;
    const to = root.current!.getBoundingClientRect();
    if (from)
      plane.current!.animate(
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
        { duration: 320 * m, easing: SPRING },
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
    const box = root.current!.getBoundingClientRect();
    onChoose(agreed);
    if (from) close(box, agreed, m);
  };

  return (
    <div
      ref={root}
      className="jev-permit"
      role="group"
      aria-labelledby={id}
      aria-describedby={`${id}-terms`}
      tabIndex={-1}
      onKeyDown={(event) => {
        const onPanel =
          event.target === root.current && (event.key === ' ' || event.key === 'Enter');
        if (event.key !== 'Escape' && !onPanel) return;
        event.preventDefault();
        event.stopPropagation();
        if (event.key === 'Escape') choose(false);
      }}
    >
      <span ref={plane} className="jev-permit-plane" aria-hidden="true" />
      <div ref={body} className="jev-permit-body">
        <div className="jev-permit-head">
          <h2 id={id}>{title}</h2>
          <a href={JEV_PROVIDER.privacyPolicyUrl} target="_blank" rel="noreferrer">
            Privacy policy
          </a>
        </div>
        <dl id={`${id}-terms`}>
          {TERMS.map(([name, text]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
        <div className="jev-permit-choose">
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

/** The panel draws in to the marking dot, or back into the controls it covered. */
function close(from: DOMRect, agreed: boolean, m: number) {
  if (m === 0) return;
  const width = agreed ? 54 : Math.min(450, from.width);
  const height = agreed ? 54 : 48;
  const plane = document.createElement('div');
  plane.className = 'jev-permit-plane jev-permit-closing';
  plane.setAttribute('aria-hidden', 'true');
  document.body.append(plane);
  const at = (box: { left: number; top: number; width: number; height: number }) => ({
    left: `${box.left}px`,
    top: `${box.top}px`,
    width: `${box.width}px`,
    height: `${box.height}px`,
  });
  void plane
    .animate(
      [
        { ...at(from), borderRadius: '26px', opacity: 1 },
        {
          ...at({
            left: from.left + (from.width - width) / 2,
            top: from.bottom - height,
            width,
            height,
          }),
          borderRadius: '18px',
          opacity: 0,
        },
      ],
      { duration: 200 * m, easing: 'cubic-bezier(.4, 0, .2, 1)', fill: 'forwards' },
    )
    .finished.finally(() => plane.remove());
}
