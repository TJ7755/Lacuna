import { forwardRef, useContext } from 'react';
import { RoutePrefetchContext } from '../../routes/RoutePrefetchContext';
import {
  useHref,
  useLinkClickHandler,
  useLocation,
  useResolvedPath,
  type LinkProps,
  type NavLinkProps,
} from 'react-router-dom';
import { WebLink } from './WebLink';

/** Internal destinations warm on intent and use router navigation on activation. */
export const AppLink = forwardRef<HTMLAnchorElement, LinkProps>(function AppLink(
  {
    to,
    relative,
    reloadDocument,
    replace,
    state,
    preventScrollReset,
    viewTransition,
    discover: _discover,
    prefetch: _prefetch,
    mask,
    defaultShouldRevalidate,
    onClick,
    onFocus,
    onPointerEnter,
    onPointerDown,
    ...props
  },
  ref,
) {
  const prefetchRoute = useContext(RoutePrefetchContext);
  const resolved = useResolvedPath(to, { relative });
  const href = useHref(mask ?? to, { relative });
  const navigate = useLinkClickHandler(to, {
    target: props.target,
    relative,
    replace,
    state,
    preventScrollReset,
    viewTransition,
    mask,
    defaultShouldRevalidate,
  });
  const absolute = typeof to === 'string' && /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(to);
  const downloads = props.download === true || typeof props.download === 'string';
  const internal = !absolute && !reloadDocument && !downloads;
  const prefetch = internal && !props.target;
  return (
    <WebLink
      {...props}
      ref={ref}
      href={absolute ? to : href}
      onClick={(event) => {
        onClick?.(event);
        if (internal && !event.defaultPrevented) navigate(event);
      }}
      onFocus={(event) => {
        onFocus?.(event);
        if (prefetch && !event.defaultPrevented) prefetchRoute(resolved.pathname);
      }}
      onPointerEnter={(event) => {
        onPointerEnter?.(event);
        if (prefetch && !event.defaultPrevented) prefetchRoute(resolved.pathname);
      }}
      onPointerDown={(event) => {
        onPointerDown?.(event);
        if (prefetch && !event.defaultPrevented && event.button === 0)
          prefetchRoute(resolved.pathname);
      }}
    />
  );
});

export const AppNavLink = forwardRef<HTMLAnchorElement, NavLinkProps & { active?: boolean }>(
  function AppNavLink(
    { active, to, end = false, caseSensitive = false, className, style, children, ...props },
    ref,
  ) {
    const resolved = useResolvedPath(to, { relative: props.relative });
    const location = useLocation();
    const pathname = caseSensitive ? location.pathname : location.pathname.toLowerCase();
    const destination = caseSensitive ? resolved.pathname : resolved.pathname.toLowerCase();
    const boundary = destination.endsWith('/') ? destination.length - 1 : destination.length;
    const isActive =
      active ??
      (pathname === destination ||
        (!end && pathname.startsWith(destination) && pathname.charAt(boundary) === '/'));
    const status = { isActive, isPending: false, isTransitioning: false };
    return (
      <AppLink
        {...props}
        ref={ref}
        to={to}
        aria-current={isActive ? (props['aria-current'] ?? 'page') : undefined}
        className={typeof className === 'function' ? className(status) : className}
        style={typeof style === 'function' ? style(status) : style}
      >
        {typeof children === 'function' ? children(status) : children}
      </AppLink>
    );
  },
);
