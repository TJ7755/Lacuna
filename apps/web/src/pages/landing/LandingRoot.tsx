import { lazy, Suspense, useEffect, useState } from 'react';
import { Landing } from '../Landing';
import {
  BEGIN_EVENT,
  type LandingTransitionDetail,
} from '../../components/layout/landingTransitionEvents';

/**
 * The standalone landing tree served at `/`. Both the build-time prerender
 * (entry-server) and the browser hydration (entry-client) use this component
 * so crawlers and visitors see the same markup. It deliberately skips app
 * initialisation: no database, seed, router, motion runtime or service worker.
 * Any navigation into an in-app hash route hands over to the full study app.
 */
const LazyLandingTransitionOverlay = lazy(
  () => import('../../components/layout/LandingTransitionOverlay'),
);

export function LandingRoot() {
  const [pendingTransition, setPendingTransition] = useState<LandingTransitionDetail | null>(null);

  useEffect(() => {
    const onBegin = (event: Event) => {
      setPendingTransition((event as CustomEvent<LandingTransitionDetail>).detail);
    };
    window.addEventListener(BEGIN_EVENT, onBegin, { once: true });
    return () => window.removeEventListener(BEGIN_EVENT, onBegin);
  }, []);

  return (
    <>
      <Landing />
      {pendingTransition && (
        <Suspense fallback={null}>
          <LazyLandingTransitionOverlay initialDetail={pendingTransition} />
        </Suspense>
      )}
    </>
  );
}
