import type { Card } from '@lacuna/core/db/types';
import type { GradingMode } from '../../state/gradingMode';

/** Every answer after the first can be worked out by looking at the screen. */
const QUESTIONS: readonly [front: string, back: string][] = [
  ['How long does sunlight take to reach Earth?', 'About 8 minutes.'],
  [
    'That question became the first bar at the top. What does a bar’s height show?',
    'How well you remember that card. It sinks as you forget, and a review lifts it again.',
  ],
  [
    'The bars at the top are in two colours. Which ones still need you?',
    'The blue ones. Lime ones are done for today.',
  ],
  [
    'You have forgotten an answer. Which button do you press?',
    'Again. That card comes back sooner, and you lose nothing by being honest.',
  ],
  ['What does each bar stand for?', 'One card.'],
];

export const TYPED_ID = 'intro-4';
/** The first to be asked about the strip, which shows what forgetting looks like. */
export const SINKING_ID = 'intro-1';

export function introAnswerMatches(answer: string): boolean {
  return /card|question|flash/i.test(answer);
}

/** Built in rather than stored: answering them leaves no course and no history. */
export function introCards(grading: GradingMode): Card[] {
  return QUESTIONS.map(([front, back], index) => ({
    id: `intro-${index}`,
    conceptId: `intro-${index}`,
    deckId: 'intro',
    courseId: 'intro',
    schedulingUnitId: 'intro',
    type: 'front_back',
    front,
    back: grading === 'manual' ? back : back.replace(/^Again\./, 'No.'),
    stability: null,
    stabilityFast: null,
    difficulty: null,
    lastReviewed: null,
    reps: 0,
    lapses: 0,
    state: 0,
    due: null,
    scheduledDays: 0,
    learningSteps: 0,
    history: [],
    tags: [],
    createdAt: 0,
    updatedAt: 0,
  }));
}
