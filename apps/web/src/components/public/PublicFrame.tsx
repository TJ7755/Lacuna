import type { CSSProperties, ReactNode } from 'react';
import { HOSTED_SERVICE_ORIGIN, LIBRARY_ORIGIN } from '../../config/origins';
import { cn } from '../ui/cn';
import { LacunaIcon } from '../ui/icons';
import './public.css';

export type PublicPage = 'library' | 'download' | 'privacy' | 'terms';

/**
 * The header and footer around every public page. Links are plain, so the Library can use them
 * without a router. `standalone` is for pages served away from the app's own address.
 */
export function PublicFrame({
  page,
  standalone = false,
  home = '',
  tools,
  skip,
  className,
  style,
  children,
}: {
  page?: PublicPage;
  standalone?: boolean;
  /** The app's address, for pages on the same site that are not part of it. */
  home?: string;
  tools?: ReactNode;
  /** A link past the opening, first in the tab order. */
  skip?: ReactNode;
  className?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  const desktop = typeof window !== 'undefined' && !!window.electronAPI?.isElectron;
  const app = standalone ? `${HOSTED_SERVICE_ORIGIN}/` : home;
  const site = standalone || desktop ? HOSTED_SERVICE_ORIGIN : '';
  const current = (name: PublicPage) => (page === name ? 'page' : undefined);
  const brand = (
    <a href={`${app}#/welcome`} className="public-brand" aria-label="Lacuna home">
      <LacunaIcon aria-hidden="true" />
      Lacuna
    </a>
  );
  return (
    <div className={cn('public-page', className)} style={style}>
      {skip}
      <header className="public-hold public-head">
        {brand}
        <nav aria-label="Main navigation">
          <a href={LIBRARY_ORIGIN} aria-current={current('library')}>
            Library
          </a>
          {!desktop && (
            <a href={`${app}#/download`} aria-current={current('download')}>
              Download
            </a>
          )}
          <a href={`${app}#/`}>Open Lacuna</a>
          {tools}
        </nav>
      </header>
      <main id="public-content" tabIndex={-1}>
        {children}
      </main>
      <footer className="public-hold public-foot">
        {brand}
        <nav aria-label="More about Lacuna">
          <a href={`${app}#/privacy`} aria-current={current('privacy')}>
            Privacy
          </a>
          <a href={`${app}#/terms`} aria-current={current('terms')}>
            Terms
          </a>
          <a href="https://github.com/TJ7755/Lacuna">GitHub</a>
          <a href={`${site}/courses/`}>Courses</a>
          <a href={`${site}/compare/quizlet/`}>Lacuna vs Quizlet</a>
        </nav>
      </footer>
    </div>
  );
}
