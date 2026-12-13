import { AppLink as Link } from '../components/ui/AppLink';

const NOT_FOUND_STYLES = `
.not-found-page {
  position: relative;
  isolation: isolate;
  margin: 0;
  min-height: max(100svh, 600px);
  background: #dce9e6 url('/landing/lake.svg') center / 100% 100% no-repeat;
  color: #102e3c;
  font-family: 'Instrument Sans', sans-serif;
}
.not-found-flock {
  position: absolute;
  inset: 0;
  width: 100%;
  height: max(100svh, 600px);
  pointer-events: none;
}
.not-found-header {
  position: absolute;
  inset: 4svh auto auto max(7vw, (100vw - 1200px) / 2);
  display: flex;
  align-items: center;
  gap: 10px;
  font: 25px 'Space Grotesk', sans-serif;
}
.not-found-main {
  position: relative;
  padding-top: max(78px, 12svh);
  text-align: center;
}
.not-found-heading {
  margin: 0;
  font: 500 clamp(32px, 5.2svh, 64px) / 1.1 Georgia, serif;
  letter-spacing: -0.045em;
}
.not-found-code {
  display: block;
  margin-bottom: 5svh;
  font-size: clamp(112px, min(26svh, 21vw), 320px);
  line-height: 0.9;
  letter-spacing: -0.06em;
  padding-right: 0.06em;
}
.not-found-home {
  display: inline-flex;
  align-items: center;
  gap: 12px;
  margin-top: max(24px, 3.6svh);
  padding: 0 26px;
  min-height: 50px;
  border-radius: 40px;
  background: #102e3c;
  color: white;
  font-size: 16px;
  font-weight: 550;
  text-decoration: none;
}
.not-found-home:hover {
  background: #285367;
}
.not-found-home:focus-visible {
  outline: 3px solid #102e3c;
  outline-offset: 5px;
}
`;

// Matches the standalone static public/404.html so unknown hash routes and
// missing server paths present the same full-screen recovery page.
export function NotFound() {
  return (
    <div className="not-found-page">
      <style>{NOT_FOUND_STYLES}</style>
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
