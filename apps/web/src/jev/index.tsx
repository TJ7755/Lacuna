/** Stable boundary consumed by the study and settings UI. */
import { useSyncExternalStore } from 'react';
import { jevEngine } from './engine';
import type { JevController } from '@lacuna/core/jev/types';
export * from '@lacuna/core/jev/types';
export * from './protocol';
export { createJevEngine, JEV_SETTINGS_STORAGE_KEY } from './engine';
export function useJevSettings() {
  return useSyncExternalStore(jevEngine.subscribe, jevEngine.settings);
}
export function useJevStatus() {
  return useSyncExternalStore(jevEngine.subscribe, jevEngine.status);
}
export function useJevController(): JevController {
  return jevEngine;
}
export function useJevTypedMarker() {
  useJevSettings();
  useJevStatus();
  return jevEngine.marker();
}
export { useJevPartMarking, useJevEvidence, markJevAttempt } from './attempts';
export { useLessonDistractors } from './lessonDistractors';
export { splitJevExpectedAnswer, type JevExpectedAnswerPart } from './answerParts';
/** Technique classification is an explicit authoring action, never a background request. */
export const classifyTechniques: typeof jevEngine.classifyTechniques = (request, signal) =>
  jevEngine.classifyTechniques(request, signal);
