import type { ComponentProps, ReactNode, Ref } from 'react';
import { AppLink } from '../ui/AppLink';
import { ChevronLeftIcon } from '../ui/icons';
import { cn } from '../ui/cn';
import '../course/coursePage.css';
import './editor.css';

/** An editor's heading: the way back, what is being made, and what else can be done with it. */
export function EditorHead({
  title,
  backLabel,
  link,
  onBack,
  titleRef,
  linkRef,
  children,
  className,
  ...rest
}: {
  title: ReactNode;
  backLabel: string;
  link?: Pick<ComponentProps<typeof AppLink>, 'to' | 'onClick'>;
  linkRef?: Ref<HTMLAnchorElement>;
  /** Used in place of a link when going back stays on the same page. */
  onBack?: () => void;
  /** Set when the heading should be able to take focus. */
  titleRef?: Ref<HTMLHeadingElement>;
  children?: ReactNode;
} & Omit<ComponentProps<'header'>, 'title'>) {
  const inside = (
    <>
      <ChevronLeftIcon width={16} height={16} aria-hidden="true" />
      <span>{backLabel}</span>
    </>
  );
  return (
    <header className={cn('course-head editor-head', className)} {...rest}>
      <div className="editor-title">
        {link ? (
          <AppLink {...link} ref={linkRef}>
            {inside}
          </AppLink>
        ) : (
          <button type="button" onClick={onBack}>
            {inside}
          </button>
        )}
        <h1 ref={titleRef} tabIndex={titleRef ? -1 : undefined}>
          {title}
        </h1>
      </div>
      {children && <div className="editor-more">{children}</div>}
    </header>
  );
}
