import '../components/course/coursePage.css';
import { buttonClassName } from '../components/ui/buttonStyles';
import { useLayoutEffect, useRef } from 'react';
import { useIsPresent } from 'motion/react';
import { useLocation, useNavigate, useParams } from 'react-router-dom';
import { AppLink as Link } from '../components/ui/AppLink';
import { ShareLinkImport } from '../components/import/ShareLinkImport';

/**
 * Student entry point for teacher share links (`/#/s/<code>`). `ShareLinkImport` fetches the
 * published course and carries course-file support statically, for offline first use.
 */
export function ShareLinkPage() {
  const { code } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const present = useIsPresent();
  const activeImportRoute = useRef<string | null>(null);

  useLayoutEffect(() => {
    activeImportRoute.current = present ? location.key : null;
    return () => {
      activeImportRoute.current = null;
    };
  }, [location.key, present]);

  return (
    <div className="course-column course-body">
      <ShareLinkImport
        code={code ?? ''}
        renderHeading={(courseName, joined) => (
          <header className="course-head">
            <h1>{courseName || 'Shared course'}</h1>
            {!joined && (
              <Link to="/" className={buttonClassName('ghost')}>
                Not now
              </Link>
            )}
          </header>
        )}
        isCurrent={() => activeImportRoute.current === location.key}
        onOpenCourse={(courseId) => {
          const pathname = `/course/${encodeURIComponent(courseId)}`;
          void navigate(pathname);
          focusImportedCourseHeading(pathname);
        }}
        alternative={(shortCode) =>
          shortCode ? (
            <Link to="/?import=1&join=1" className={buttonClassName('ghost')}>
              Enter another class code
            </Link>
          ) : (
            <Link to="/share" className={buttonClassName('ghost')}>
              Back to Share
            </Link>
          )
        }
      />
    </div>
  );
}

/** The course route can still be loading after the share page has unmounted. */
function focusImportedCourseHeading(pathname: string) {
  const previousFocus = document.activeElement;
  const previousPage = document.querySelector('[data-route-content]:not([inert])');
  const observer = new MutationObserver(focusHeading);
  let frame = 0;
  const timeout = window.setTimeout(stop, 10_000);
  function stop() {
    observer.disconnect();
    window.clearTimeout(timeout);
    window.cancelAnimationFrame(frame);
  }
  function focusHeading() {
    window.cancelAnimationFrame(frame);
    const page = document.querySelector('[data-route-content]:not([inert])');
    if (page && page !== previousPage && page.getAttribute('data-route-content') !== pathname) {
      stop();
      return;
    }
    if (page?.getAttribute('data-route-content') !== pathname) return;
    // A course's name heads its pages from outside them, blank until the course loads.
    const heading = [...document.querySelectorAll<HTMLElement>('h1')].find(
      (title) =>
        !title.closest('[inert]') &&
        [page, null].includes(title.closest('[data-route-content]')) &&
        title.textContent?.trim(),
    );
    if (!heading) return;
    const active = document.activeElement;
    if (
      active &&
      active !== document.body &&
      active !== previousFocus &&
      !active.closest('[inert]')
    ) {
      stop();
      return;
    }
    heading.tabIndex = -1;
    heading.focus();
    if (document.activeElement === heading) stop();
    else frame = window.requestAnimationFrame(focusHeading);
  }
  observer.observe(document.body, { childList: true, subtree: true });
  focusHeading();
}
