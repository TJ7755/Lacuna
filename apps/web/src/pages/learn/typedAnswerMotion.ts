/** The typing box's text size against the marked line's. */
const LIFT_SCALE = 18 / 22;
const LIFT = 'typed-answer-lift';

export interface TypedWord {
  word: string;
  x: number;
  y: number;
}

const plain = (word: string) => word.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

export const submittedLine = (answer: Element | null | undefined) =>
  answer?.querySelector<HTMLElement>('[aria-label="Submitted response"]');

/** A typed answer rises from its box to the line where it is marked. */
export function liftTypedAnswer(line: HTMLElement, box: DOMRect, m: number): void {
  if (m === 0) return;
  const to = line.getBoundingClientRect();
  line.style.transformOrigin = 'left top';
  line.animate(
    [
      {
        transform: `translate(${box.left + 21 - to.left}px, ${
          box.top + (box.height - to.height * LIFT_SCALE) / 2 - to.top
        }px) scale(${LIFT_SCALE})`,
      },
      { transform: 'none' },
    ],
    { id: LIFT, duration: 440 * m, easing: 'cubic-bezier(.3, 1.2, .4, 1)' },
  );
}

export const isLift = (animation: Animation) => animation.id === LIFT;

/** Where each submitted word sits at rest. */
export function typedWords(line: HTMLElement): TypedWord[] {
  const words: TypedWord[] = [];
  const range = document.createRange();
  for (const node of textNodes(line)) {
    for (const match of node.data.matchAll(/\S+/g)) {
      range.setStart(node, match.index);
      range.setEnd(node, match.index + match[0].length);
      const { left, top } = range.getBoundingClientRect();
      words.push({ word: plain(match[0]), x: left, y: top });
    }
  }
  return words;
}

function textNodes(root: Element): Text[] {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const nodes: Text[] = [];
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    if (!node.parentElement?.closest('.katex, pre, svg')) nodes.push(node);
  }
  return nodes;
}

/**
 * The learner's words travel into the model answer, then what they missed fills the gaps.
 * The answer's words are only separate elements while they move.
 */
export function settleTypedAnswer(answer: HTMLElement, from: TypedWord[], m: number): () => void {
  if (m === 0) return () => {};
  const spans: HTMLSpanElement[] = [];
  for (const node of textNodes(answer)) {
    const parts = node.data.split(/(\s+)/);
    node.replaceWith(
      ...parts.filter(Boolean).map((part) => {
        if (/^\s/.test(part)) return part;
        const span = document.createElement('span');
        span.style.display = 'inline-block';
        span.textContent = part;
        spans.push(span);
        return span;
      }),
    );
  }
  const spare = [...from];
  // Read every place first, so starting one word's movement never makes the next one measure again.
  const places = spans.map((span) => span.getBoundingClientRect());
  let gap = 0;
  const animations = spans.map((span, index) => {
    const missed = span.closest('mark') !== null;
    const word = plain(span.textContent ?? '');
    const match = missed || !word ? -1 : spare.findIndex((candidate) => candidate.word === word);
    if (match < 0) {
      return span.animate([{ opacity: 0 }, { opacity: 1 }], {
        duration: 220 * m,
        delay: (missed ? 340 + 70 * gap++ : 180) * m,
        fill: 'backwards',
      });
    }
    const [{ x, y }] = spare.splice(match, 1);
    const dx = x - places[index].left;
    const dy = y - places[index].top;
    // Words heading left pass over those heading right, so a reordered answer never tangles.
    const arc = Math.sign(-dx) * Math.min(20, Math.abs(dx) * 0.2);
    return span.animate(
      Array.from({ length: 13 }, (_, step) => {
        const t = step / 12;
        const eased = 1 - (1 - t) ** 3;
        return {
          transform: `translate(${dx * (1 - eased)}px, ${
            dy * (1 - eased) + arc * Math.sin(Math.PI * eased)
          }px)`,
        };
      }),
      { duration: 460 * m },
    );
  });
  answer.querySelectorAll('mark').forEach((mark, index) => {
    mark.style.animation = 'none';
    mark.animate([{ backgroundColor: 'transparent' }, {}], {
      duration: 300 * m,
      delay: (340 + 70 * index) * m,
      fill: 'backwards',
    });
  });
  const restore = () => {
    for (const animation of animations) animation.cancel();
    for (const span of spans) {
      if (!span.isConnected) continue;
      const parent = span.parentNode;
      span.replaceWith(span.textContent ?? '');
      parent?.normalize();
    }
    spans.length = 0;
  };
  void Promise.all(animations.map((animation) => animation.finished)).then(restore, () => {});
  return restore;
}
