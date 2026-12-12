import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import './LandingFeatures.css';

const LandingPractice = lazy(() => import('./LandingPractice'));

export function LandingFeatures() {
  const stage = useRef<HTMLDivElement>(null);
  const [nearViewport, setNearViewport] = useState(false);
  const entry = useRef<HTMLButtonElement>(null);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => {
    if (document.activeElement === entry.current) {
      stage.current
        ?.querySelector<HTMLButtonElement>('[role="radio"][aria-checked="true"]')
        ?.focus({ preventScroll: true });
    }
    setReady(true);
  }, []);
  useEffect(() => {
    const target = stage.current;
    if (!target) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        setNearViewport(true);
      },
      { rootMargin: '600px' },
    );
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  return (
    <section className="landing-feature" aria-labelledby="practice-title">
      <div className="landing-feature-copy">
        <h2 id="practice-title">From memory to marks.</h2>
        <p>
          Recall a fact with a flashcard, then use it in an exam question. Lacuna schedules both for
          your revision, giving you peace of mind for your exams.
        </p>
      </div>
      <div className="landing-practice">
        <div className="landing-feature-visual" aria-hidden="true" />
        <div className="landing-practice-content" ref={stage}>
          {!ready && (
            <button
              ref={entry}
              type="button"
              className="landing-open-practice"
              onFocus={() => setNearViewport(true)}
              onClick={() => setNearViewport(true)}
            >
              Try practice
            </button>
          )}
          {nearViewport && (
            <Suspense fallback={null}>
              <LandingPractice onReady={onReady} />
            </Suspense>
          )}
        </div>
      </div>
    </section>
  );
}
