import type { ReactNode } from 'react';
import { AppLink } from '../ui/AppLink';
import { buttonClassName } from '../ui/buttonStyles';
import './coursePage.css';
import './courseRows.css';

export function MissingRecord({
  message,
  to,
  children,
}: {
  message: string;
  to: string;
  children: ReactNode;
}) {
  return (
    <div className="missing-record">
      <h1 className="course-empty">{message}</h1>
      <AppLink to={to} className={buttonClassName('secondary', 'sm')}>
        {children}
      </AppLink>
    </div>
  );
}
