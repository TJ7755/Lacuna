import { useEffect, useSyncExternalStore } from 'react';
import { getLoadedJevEngine, hasStoredJevEnabled, subscribeLoadedJevEngine } from './engineRef';

function subscribe(listener: () => void): () => void {
  const engine = getLoadedJevEngine();
  if (engine) return engine.subscribe(listener);
  let unsubEngine: (() => void) | undefined;
  const unsubRef = subscribeLoadedJevEngine(() => {
    const loaded = getLoadedJevEngine();
    if (loaded && !unsubEngine) unsubEngine = loaded.subscribe(listener);
    listener();
  });
  return () => {
    unsubRef();
    unsubEngine?.();
  };
}

function getMarker() {
  return getLoadedJevEngine()?.marker() ?? null;
}

/**
 * Subscribe to the Jev typed-answer marker without eagerly downloading the Jev
 * runtime and Zod schemas when automatic marking is turned off.
 */
export function useJevTypedMarker() {
  const marker = useSyncExternalStore(subscribe, getMarker, getMarker);

  useEffect(() => {
    if (getLoadedJevEngine()) return;
    const maybeLoad = () => {
      if (!getLoadedJevEngine() && hasStoredJevEnabled()) {
        void import('./engine').catch(() => {});
      }
    };
    maybeLoad();
    window.addEventListener('storage', maybeLoad);
    return () => window.removeEventListener('storage', maybeLoad);
  }, []);

  return marker;
}
