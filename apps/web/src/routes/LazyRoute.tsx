import type { ReactNode } from 'react';
import { PageLoadingBoundary } from '../components/ui/PageLoadingBoundary';

export function LazyRoute({
  children,
  wholePage = false,
}: {
  children: ReactNode;
  /** Pages that fill the window and arrive in their own way. */
  wholePage?: boolean;
}) {
  return (
    <PageLoadingBoundary animateArrival={!wholePage} className={wholePage ? 'h-full' : undefined}>
      {children}
    </PageLoadingBoundary>
  );
}
