import type { JevController, JevTypedAnswerRequest, JevTypedVerdict } from '@lacuna/core/jev/types';

type JevTypedMarkerFn = (request: JevTypedAnswerRequest) => Promise<JevTypedVerdict>;

export type LoadedJevEngine = JevController & {
  marker(): JevTypedMarkerFn | null;
  subscribe(listener: () => void): () => void;
};

let loadedEngine: LoadedJevEngine | null = null;
const listeners = new Set<() => void>();

export function registerLoadedJevEngine(engine: LoadedJevEngine): void {
  loadedEngine = engine;
  for (const listener of listeners) listener();
}

export function getLoadedJevEngine(): LoadedJevEngine | null {
  return loadedEngine;
}

export function subscribeLoadedJevEngine(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function hasStoredJevEnabled(): boolean {
  try {
    const raw = window.localStorage?.getItem('lacuna.jevSettings');
    if (!raw) return false;
    return JSON.parse(raw)?.enabled === true;
  } catch {
    return false;
  }
}
