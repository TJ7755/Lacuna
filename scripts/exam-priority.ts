// Run with bun scripts/exam-priority.ts. No learner data or production policy changes.
import type { Card, ExamObjective } from '@lacuna/core/db/types';
import { worthwhileAssessmentPractice } from '@lacuna/core/fsrs/assessmentTiming';
import { applyReview } from '@lacuna/core/fsrs/fsrs';
import { rAtExam } from '@lacuna/core/fsrs/forwardSim';
import {
  isObjectiveComplete,
  makeObjectiveContext,
  scoreCard,
  type ObjectiveContext,
} from '@lacuna/core/fsrs/objective';
import { defaultFsrsParameters, MASTERY_R, MS_PER_DAY } from '@lacuna/core/fsrs/params';

const start = Date.UTC(2026, 5, 1, 12);
const firstDay = 7;
const size = 32;
const at = (day: number) => start + day * MS_PER_DAY;
export const policies = ['earliest', 'linear', 'exponential', 'delayCost'] as const;
type Policy = (typeof policies)[number];
export interface Scenario {
  gap: number;
  shared: number;
  budget: number;
  missed: boolean;
  established: boolean;
  seed: number;
}

// Key each draw to a card and day so changing the order never shifts the random stream.
function draw(seed: number, card: number, day: number) {
  let x = Math.imul(seed, 0x9e3779b1) ^ Math.imul(card + 1, 0x85ebca6b) ^ day;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 2 ** 32;
}

function initialCard(i: number, scenario: Scenario, oc: ObjectiveContext): Card {
  const age = 1 + Math.floor(30 * draw(scenario.seed, i, -1));
  const card: Card = {
    id: String(i),
    conceptId: String(i),
    schedulingUnitId: 'course',
    type: 'front_back',
    front: '',
    back: '',
    createdAt: at(-60),
    updatedAt: at(-60),
    history: [],
    state: 0,
    reps: 0,
    lapses: 0,
    scheduledDays: 0,
    learningSteps: 0,
    due: null,
    lastReviewed: null,
    stability: null,
    stabilityFast: null,
    difficulty: null,
  };
  const review = (day: number) =>
    Object.assign(card, applyReview(oc.ctx.fsrs, card, 3, at(day)).memory);
  if (scenario.established) review(-age - 7);
  review(-age);
  return card;
}

function measure(cards: Card[], now: number, oc: ObjectiveContext) {
  const recalls = cards.map((card) => rAtExam(card, now, now, oc.ctx.model)!);
  return {
    expectedMarks: recalls.reduce((a, b) => a + b, 0) / cards.length,
    securedTopics: recalls.filter((r) => r >= MASTERY_R).length / cards.length,
  };
}

// Strip the scheduler's band offset. A below-threshold projection is useful
// for breaking ties but contributes no immediate probability of crossing.
function gain(score: number, objective: ExamObjective) {
  return objective === 'securedTopics' ? Math.max(0, score - 1) : Math.max(0, score);
}

// One day beyond the longest simulated horizon, fixed across both paper gaps.
export function linearWeight(days: number) {
  return Math.max(0, 1 - days / 18);
}

export function simulate(s: Scenario, objective: ExamObjective, policy: Policy) {
  const lastDay = firstDay + s.gap;
  const context = (day: number) =>
    makeObjectiveContext({
      id: 'course',
      examDate: at(day),
      examObjective: objective,
      fsrsParameters: { ...defaultFsrsParameters(), enable_fuzz: false },
    });
  const first = context(firstDay);
  const second = context(lastDay);
  const cards = Array.from({ length: 2 * size - s.shared }, (_, i) => initialCard(i, s, first));
  let reviews = 0;
  const study = (day: number) => {
    if (s.missed && day % 3 === 2) return;
    const now = at(day);
    const candidates = cards.flatMap((card, i) => {
      const early = i < size && day < firstDay;
      if (!early && i < size - s.shared) return [];
      const oc = early ? first : second;
      const deadline = early ? firstDay : lastDay;
      if (!worthwhileAssessmentPractice(card, at(deadline), now, oc.ctx)) return [];
      const score = scoreCard(card, oc, now);
      const value = gain(score, objective);
      const days = deadline - day;
      let priority: number;
      switch (policy) {
        case 'earliest':
          priority = -days;
          break;
        case 'linear':
          priority = value * linearWeight(days);
          break;
        case 'exponential':
          priority = value * 2 ** (-days / 3);
          break;
        case 'delayCost': {
          const tomorrow = days === 1 ? 0 : gain(scoreCard(card, oc, at(day + 1)), objective);
          priority = value - tomorrow;
          break;
        }
      }
      return [{ card, i, oc, score, priority, tie: draw(s.seed, i, day + 100) }];
    });
    candidates.sort((a, b) => b.priority - a.priority || b.score - a.score || a.tie - b.tie);
    // A single daily pass, with no same-day retries. Stop when all remaining
    // candidates meet the objective, just as a captured session does.
    let end = candidates.length;
    while (end > 0) {
      const { card, oc } = candidates[end - 1];
      if (!isObjectiveComplete([card], oc, now)) break;
      end--;
    }
    for (const { card, i, oc } of candidates.slice(0, Math.min(end, s.budget))) {
      const recall = rAtExam(card, now, now, oc.ctx.model)!;
      const grade = draw(s.seed, i, day) < recall ? 3 : 1;
      Object.assign(card, applyReview(oc.ctx.fsrs, card, grade, now).memory);
      reviews++;
    }
  };
  for (let day = 0; day < firstDay; day++) study(day);
  const paper1 = measure(cards.slice(0, size), at(firstDay), first);
  // The exam itself supplies no feedback. Shared cards retain their memory.
  for (let day = firstDay; day < lastDay; day++) study(day);
  const paper2 = measure(cards.slice(size - s.shared), at(lastDay), second);
  return { paper1, paper2, reviews };
}

function* scenarios(gap: number) {
  for (const shared of [0, size / 2]) {
    for (const budget of [4, 12]) {
      for (const missed of [false, true]) {
        for (const established of [false, true]) {
          for (let seed = 1; seed <= 20; seed++)
            yield { gap, shared, budget, missed, established, seed };
        }
      }
    }
  }
}

if (import.meta.main) {
  const raw = process.argv.includes('--raw');
  const rows = [];
  for (const objective of ['expectedMarks', 'securedTopics'] as const) {
    for (const gap of [2, 10]) {
      for (const policy of policies) {
        let first = 0;
        let second = 0;
        let reviews = 0;
        let runs = 0;
        for (const scenario of scenarios(gap)) {
          const result = simulate(scenario, objective, policy);
          if (raw) console.log(JSON.stringify({ objective, policy, ...scenario, ...result }));
          first += result.paper1[objective];
          second += result.paper2[objective];
          reviews += result.reviews;
          runs++;
        }
        rows.push({
          objective,
          gap,
          policy,
          runs,
          paper1: ((100 * first) / runs).toFixed(2),
          paper2: ((100 * second) / runs).toFixed(2),
          mean: ((50 * (first + second)) / runs).toFixed(2),
          reviews: (reviews / runs).toFixed(1),
        });
      }
    }
  }
  if (!raw) console.table(rows);
}
