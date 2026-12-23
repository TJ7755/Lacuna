import { useLayoutEffect } from 'react';

/** A phone keyboard can resize and pan the visual viewport without changing 100dvh. */
export function useVisibleViewport() {
  useLayoutEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const root = document.documentElement;
    let frame = 0;
    const revealField = () => {
      if (!root.hasAttribute('data-keyboard')) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const field = document.activeElement;
        if (
          root.hasAttribute('data-keyboard') &&
          field?.matches('main :is(input, textarea, [contenteditable=true])')
        ) {
          field.scrollIntoView({ block: 'center', inline: 'nearest' });
        }
      });
    };
    const reset = () => {
      root.style.removeProperty('--visible-height');
      root.style.removeProperty('--visible-top');
      root.removeAttribute('data-keyboard');
    };
    const measure = () => {
      // Leave pinch zoom and ordinary browser toolbar changes to the browser.
      if (viewport.scale !== 1 || window.innerHeight - viewport.height < 1) {
        reset();
        return;
      }
      // A toolbar can also obscure the bottom of the layout viewport.
      const editing = document.activeElement?.matches('input, textarea, [contenteditable=true]');
      root.toggleAttribute(
        'data-keyboard',
        Boolean(editing) && window.innerHeight - viewport.height > 100,
      );
      if (root.style.getPropertyValue('--visible-height') !== `${viewport.height}px`) revealField();
      root.style.setProperty('--visible-height', `${viewport.height}px`);
      root.style.setProperty('--visible-top', `${Math.max(0, viewport.offsetTop)}px`);
    };
    measure();
    document.addEventListener('focusin', revealField);
    viewport.addEventListener('resize', measure);
    viewport.addEventListener('scroll', measure);
    window.addEventListener('resize', measure);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener('focusin', revealField);
      viewport.removeEventListener('resize', measure);
      viewport.removeEventListener('scroll', measure);
      window.removeEventListener('resize', measure);
      reset();
    };
  }, []);
}
