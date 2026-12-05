import { forwardRef, type ComponentPropsWithoutRef, type MouseEvent } from 'react';
import { cn } from './cn';

type WebLinkProps = ComponentPropsWithoutRef<'a'> & { href: string };

/** The browser previews a hovered href. Give it the destination only on activation. */
export const WebLink = forwardRef<HTMLAnchorElement, WebLinkProps>(function WebLink(
  {
    href,
    target,
    rel,
    download,
    referrerPolicy,
    ping,
    onClick,
    onAuxClick,
    onKeyDown,
    className,
    ...props
  },
  ref,
) {
  function follow(event: MouseEvent<HTMLAnchorElement>) {
    if (event.defaultPrevented) return;
    const destination = event.currentTarget.ownerDocument.createElement('a');
    destination.href = href;
    destination.target =
      event.button === 1 || event.metaKey || event.ctrlKey || event.shiftKey
        ? '_blank'
        : (target ?? '');
    destination.rel = rel ?? '';
    if (referrerPolicy) destination.referrerPolicy = referrerPolicy;
    if (ping) destination.ping = ping;
    if (download === true || typeof download === 'string') {
      destination.download = download === true ? '' : download;
    }
    destination.click();
  }

  return (
    <a
      role="link"
      tabIndex={0}
      {...props}
      ref={ref}
      data-href={href}
      target={target}
      rel={rel}
      className={cn('cursor-pointer', className)}
      onClick={(event) => {
        onClick?.(event);
        follow(event);
      }}
      onAuxClick={(event) => {
        onAuxClick?.(event);
        if (event.button === 1 && !event.defaultPrevented) {
          follow(event);
          event.preventDefault();
        }
      }}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (event.key === 'Enter' && !event.defaultPrevented) {
          event.preventDefault();
          event.currentTarget.dispatchEvent(
            new MouseEvent('click', {
              bubbles: true,
              cancelable: true,
              altKey: event.altKey,
              ctrlKey: event.ctrlKey,
              metaKey: event.metaKey,
              shiftKey: event.shiftKey,
            }),
          );
        }
      }}
    />
  );
});
