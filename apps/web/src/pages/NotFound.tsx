import { AppLink as Link } from '../components/ui/AppLink';
import { buttonClassName } from '../components/ui/buttonStyles';
import './NotFound.css';

const HEIGHTS = [
  0.62, 0.78, 0.7, 0.9, 0.84, 0.66, 0.74, 0.95, 0.88, 0.72, 0.8, 1, 0.92, 0.76, 0.68, 0.86, 0.94,
  0.82, 0.7, 0.6,
];
/** The bar that is missing, until someone goes to leave. */
const GAP = 12;

// Matches the standalone static public/404.html so unknown hash routes and
// missing server paths present the same full-screen recovery page.
export function NotFound() {
  return (
    <main className="not-found">
      <div className="not-found-bars" aria-hidden="true">
        {HEIGHTS.map((height, i) => (
          <i key={i} data-gap={i === GAP || undefined} style={{ height: `${height * 100}%` }} />
        ))}
      </div>
      <h1>Page not found</h1>
      <Link to="/" className={buttonClassName('primary', 'lg')}>
        Back to Lacuna
      </Link>
    </main>
  );
}
