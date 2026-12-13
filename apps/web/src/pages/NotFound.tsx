import { AppLink as Link } from '../components/ui/AppLink';
import './NotFound.css';

// Matches the standalone static public/404.html so unknown hash routes and
// missing server paths present the same full-screen recovery page.
export function NotFound() {
  return (
    <div className="not-found-page">
      <header className="not-found-header">
        <img src="/icon.svg" width={26} height={26} alt="" />
        Lacuna
      </header>
      <svg
        className="not-found-flock"
        viewBox="0 0 1440 900"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <path id="not-found-bird" d="M0 0Q13-2 20 7Q27-5 43-5Q26 0 21 12Q15 4 0 0" />
        </defs>
        <g fill="#173d4f">
          <use href="#not-found-bird" transform="translate(935 238) rotate(-9) scale(.8)" />
          <use href="#not-found-bird" transform="translate(990 167) rotate(12) scale(1.12)" />
          <use href="#not-found-bird" transform="translate(1040 210) rotate(-4) scale(.56)" />
          <use href="#not-found-bird" transform="translate(1080 144) rotate(-13) scale(.4)" />
          <use href="#not-found-bird" transform="translate(452 363) rotate(8) scale(.48)" />
          <use href="#not-found-bird" transform="translate(411 337) rotate(-7) scale(.68)" />
        </g>
      </svg>
      <main className="not-found-main">
        <h1 className="not-found-heading">
          <span className="not-found-code">404</span> Page not found
        </h1>
        <Link to="/" className="not-found-home">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" aria-hidden="true">
            <path d="M16 9H2m6-6L2 9l6 6" stroke="currentColor" strokeWidth="1.6" />
          </svg>
          Back to Lacuna
        </Link>
      </main>
    </div>
  );
}
