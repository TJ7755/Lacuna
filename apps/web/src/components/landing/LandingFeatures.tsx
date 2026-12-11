import { useState } from 'react';
import './LandingFeatures.css';

export function LandingFeatures() {
  const [exam, setExam] = useState(false);
  const [revealed, setRevealed] = useState(false);
  return (
    <section className="landing-feature" aria-labelledby="practice-title">
      <div className="landing-feature-copy">
        <h2 id="practice-title">From memory to marks.</h2>
        <p>
          Recall a fact with a flashcard, then use it in an exam question. Lacuna schedules both in
          your daily revision.
        </p>
      </div>
      <div className="landing-practice">
        <div className="landing-feature-visual" aria-hidden="true" />
        <div className="landing-example">
          <div className="landing-modes" role="group" aria-label="Practice example">
            <button aria-pressed={!exam} onClick={() => setExam(false)}>
              Flashcard
            </button>
            <button aria-pressed={exam} onClick={() => setExam(true)}>
              Exam question
            </button>
          </div>
          <div className="landing-prompt" aria-live="polite">
            {exam ? (
              <>
                <h3>Describe osmosis.</h3>
                <blockquote>
                  “Water molecules move through a partially permeable membrane.”
                </blockquote>
                <div className="landing-mark">
                  <strong>2 / 3 marks</strong>
                  <p>
                    For the last mark, give the direction of movement, from a dilute solution to a
                    more concentrated one.
                  </p>
                </div>
              </>
            ) : (
              <>
                <h3>What is osmosis?</h3>
                {revealed && (
                  <p>
                    The net movement of water molecules from a dilute solution to a more
                    concentrated solution through a partially permeable membrane.
                  </p>
                )}
                <button
                  className="landing-reveal"
                  aria-expanded={revealed}
                  onClick={() => setRevealed(!revealed)}
                >
                  {revealed ? 'Hide answer' : 'Reveal answer'}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
