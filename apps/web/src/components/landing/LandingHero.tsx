import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { LacunaIcon } from '../ui/icons';
import { LandingCta } from '../welcome/LandingCta';
import { speedMultiplier, useMotionSpeed } from '../../state/motionSpeed';
import { RevisionIllustrations } from './RevisionIllustrations';
import { LIBRARY_ORIGIN } from '../../config/origins';
import './LandingHero.css';

export function LandingHero() {
  const [paused, setPaused] = useState(false);
  const [speed] = useMotionSpeed();
  const multiplier = speedMultiplier(speed);
  return (
    <section
      className="motion-opening"
      aria-label="Revision around your exam"
      data-paused={paused || multiplier === 0}
      style={{ '--reel-duration': `${12 * (multiplier || 1)}s` } as CSSProperties}
    >
      <RevisionIllustrations />
      <div className="motion-opening-content">
        <h1>
          Your revision,
          <br /> built around <span>your exam.</span>
        </h1>
        <p>
          Lacuna plans around your exam date. Learn, and revise with a clear view of your progress
          and what’s next.
        </p>
        <div className="motion-opening-actions">
          <LandingCta>Start revising</LandingCta>
          <a
            className="motion-opening-discover"
            href="#how-it-works"
            onClick={(event) => {
              event.preventDefault();
              const product = document.getElementById('how-it-works');
              product?.focus({ preventScroll: true });
              product?.scrollIntoView({ behavior: multiplier === 0 ? 'instant' : 'smooth' });
            }}
          >
            See how it works <span aria-hidden="true">↓</span>
          </a>
        </div>
      </div>
      <button
        className="motion-opening-pause"
        aria-label={paused ? 'Play illustrations' : 'Pause illustrations'}
        onClick={() => setPaused(!paused)}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true">
          {paused ? <path d="m5 3 8 5-8 5z" /> : <path d="M4 3h2v10H4zm6 0h2v10h-2z" />}
        </svg>
      </button>
    </section>
  );
}

export function LandingHeader() {
  return (
    <nav className="landing-nav motion-header" aria-label="Landing navigation">
      <Link to="/welcome" className="landing-brand">
        <LacunaIcon />
        Lacuna
      </Link>
      <div className="motion-header-actions">
        <a
          className="motion-header-download"
          href={LIBRARY_ORIGIN}
          target="_blank"
          rel="noopener noreferrer"
        >
          Library
        </a>
        {!window.electronAPI?.isElectron && (
          <Link className="motion-header-download" to="/download">
            <span>
              Download<span className="desktop-label"> for desktop</span>
            </span>{' '}
            <span aria-hidden="true">↗</span>
          </Link>
        )}
      </div>
    </nav>
  );
}
