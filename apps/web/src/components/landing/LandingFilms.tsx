import { landingFilms as films } from './films';
import './LandingFilms.css';

function FilmStill({ film }: { film: keyof typeof films }) {
  const content = films[film];
  return (
    <img
      className="landing-film"
      src={content.poster}
      width={1920}
      height={1080}
      loading="lazy"
      alt={content.description}
    />
  );
}

export function LandingStudentFilm() {
  return (
    <section
      id="how-it-works"
      tabIndex={-1}
      className="landing-student-film"
      aria-labelledby="student-film-title"
    >
      <h2 id="student-film-title">Scheduled for your exam rather than forever.</h2>
      <p>
        Lacuna picks the cards most likely to improve your recall on exam day. A forecast of 88%
        means you’re expected to remember 88 out of every 100 cards.
      </p>
      <FilmStill film="student" />
    </section>
  );
}

export function LandingTeacherFilm() {
  return (
    <section
      id="for-teachers"
      className="landing-teacher-film"
      aria-labelledby="teacher-film-title"
    >
      <div>
        <h2 id="teacher-film-title">See where your class is.</h2>
        <p>
          Gaps shows how each pupil answered each question. Pick a topic to revise together, and
          focus your lesson. Plus, exam-question practice and spaced repetition flashcards, all
          bundled in one app.
        </p>
        <a className="landing-teacher-cta" href="https://gaps.getlacuna.app">
          Open Gaps <span aria-hidden="true">↗</span>
        </a>
      </div>
      <FilmStill film="gaps" />
    </section>
  );
}
