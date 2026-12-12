import type { Card } from '@lacuna/core/db/types';
import type { QuestionSet } from '@lacuna/core/questions/questionSets';

const definition =
  'The net movement of water molecules from a dilute solution to a more concentrated solution through a partially permeable membrane.';

export const osmosisCard: Card = {
  id: 'landing-osmosis-card',
  conceptId: 'landing-osmosis',
  deckId: 'landing-biology',
  schedulingUnitId: 'landing-biology',
  type: 'front_back',
  front: 'What is osmosis?',
  back: definition,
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
  createdAt: 0,
  updatedAt: 0,
};

export const osmosisPaper: QuestionSet = {
  id: 'landing-biology',
  courseId: 'landing-biology',
  title: 'Osmosis',
  lessonIds: [],
  assessmentIds: [],
  questions: [
    {
      id: 'landing-osmosis-question',
      prompt: 'Describe osmosis.',
      parts: [],
      answer: {
        response: { kind: 'written' },
        maxMarks: 3,
        prerequisiteConceptIds: [],
        allocations: [
          {
            id: 'landing-osmosis-criterion',
            criterion:
              'Award one mark for each point.\n\n- Net movement of water molecules\n- From a dilute solution to a more concentrated solution\n- Through a partially permeable membrane',
            maxMarks: 3,
            dimension: 'knowledge',
            targetConceptIds: [],
          },
        ],
      },
    },
  ],
};
