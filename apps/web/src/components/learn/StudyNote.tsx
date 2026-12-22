import { useRef, type ReactNode } from 'react';
import { useUnclaimedFocus } from '../../hooks/useUnclaimedFocus';
import { StudyEntrance } from './StudyEntrance';

/** Words in place of a question, with the way on where its answer button would be. */
export function StudyNote({
  title,
  detail,
  children,
  more,
  ready = true,
}: {
  title: ReactNode;
  detail?: ReactNode;
  /** The main action. */
  children?: ReactNode;
  more?: ReactNode;
  ready?: boolean;
}) {
  const actions = useRef<HTMLDivElement>(null);
  useUnclaimedFocus(actions, ready);
  return (
    <StudyEntrance className="h-full min-h-0">
      <section className="study-note" data-study-main aria-label="Study">
        <div>
          <h2 className="study-line">{title}</h2>
          {detail && <p>{detail}</p>}
        </div>
        <div ref={actions} className="study-note-actions">
          {children}
          {more && <div className="study-note-more">{more}</div>}
        </div>
      </section>
    </StudyEntrance>
  );
}
