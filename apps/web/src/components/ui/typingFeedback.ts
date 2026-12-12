import { speedMultiplier } from '../../state/motionSpeed';

// Text-entry controls only; choices such as checkboxes and sliders have their own states.
const TYPEABLE =
  'textarea, [contenteditable=""], [contenteditable="true"], ' +
  'input:not([type]), input[type="text"], input[type="search"], input[type="email"], ' +
  'input[type="url"], input[type="tel"], input[type="password"], input[type="number"]';

const GLOW = '0 0 0 3px hsl(var(--accent) / 0.28)';
const GLOW_GONE = '0 0 0 3px hsl(var(--accent) / 0)';
const TRANSPARENT_COLOR =
  /^(?:transparent|(?:rgba|hsla)\([^,]+,[^,]+,[^,]+,\s*0(?:\.0+)?\s*\)|(?:rgba?|hsla?|okl(?:ab|ch)|color)\([^)]*\/\s*0(?:\.0+)?%?\s*\))$/i;

function isTransparentColor(value: string): boolean {
  const trimmed = value.trim();
  return trimmed === '' || TRANSPARENT_COLOR.test(trimmed);
}

function splitShadowLayers(boxShadow: string): string[] {
  const layers: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < boxShadow.length; i += 1) {
    const ch = boxShadow[i];
    if (ch === '(') depth += 1;
    else if (ch === ')' && depth > 0) depth -= 1;
    else if (ch === ',' && depth === 0) {
      layers.push(boxShadow.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = boxShadow.slice(start).trim();
  if (tail) layers.push(tail);
  return layers;
}

function hasVisibleBoxShadow(boxShadow: string): boolean {
  if (!boxShadow || boxShadow === 'none') return false;
  return splitShadowLayers(boxShadow).some((layer) => {
    const colorMatch = layer.match(/(?:rgba?|hsla?|okl(?:ab|ch)|color)\([^)]*\)|\btransparent\b/i);
    if (colorMatch && isTransparentColor(colorMatch[0])) return false;
    return true;
  });
}

function hasVisibleBorder(style: CSSStyleDeclaration): boolean {
  const sides = ['Top', 'Right', 'Bottom', 'Left'] as const;
  return sides.some((side) => {
    const borderStyle = style[`border${side}Style`];
    const width = Number.parseFloat(style[`border${side}Width`]);
    const color = style[`border${side}Color`];
    return (
      borderStyle !== 'none' &&
      borderStyle !== 'hidden' &&
      Number.isFinite(width) &&
      width > 0 &&
      !isTransparentColor(color)
    );
  });
}

/**
 * Chromeless inputs (transparent background, no border, no visible shadow — such as
 * the command palette or a field nested inside a framed wrapper) have no box of their
 * own, so a typing glow would draw a ring directly around the text itself.
 */
function hasVisibleFrame(style: CSSStyleDeclaration): boolean {
  if (!style.backgroundColor && !style.borderTopWidth && !style.boxShadow) return true;
  if (!isTransparentColor(style.backgroundColor)) return true;
  if (hasVisibleBorder(style)) return true;
  return hasVisibleBoxShadow(style.boxShadow);
}

/**
 * Acknowledge typing with a soft accent glow around the focused field that fades back
 * to its resting style. Only the box shadow animates, so text, caret and layout never
 * move. The glow is layered over the field's own shadows, so its focus ring holds steady
 * underneath rather than being replaced while the glow runs. A burst of typing shares
 * one glow rather than stacking a glow per keystroke, and it follows the motion-speed
 * setting (none when motion is off).
 */
export function installTypingFeedback(root: Document = document): () => void {
  const glowing = new WeakMap<Element, Animation>();

  const onInput = (event: Event) => {
    const target =
      event.target instanceof Element ? event.target.closest<HTMLElement>(TYPEABLE) : null;
    if (!target || target.hasAttribute('data-no-typing-feedback')) return;
    const multiplier = speedMultiplier();
    if (multiplier <= 0 || typeof target.animate !== 'function') return;
    const current = glowing.get(target);
    if (current && current.playState === 'running') return;
    const style = getComputedStyle(target);
    if (!hasVisibleFrame(style)) return;
    const resting = style.boxShadow;
    const under = resting && resting !== 'none' ? `, ${resting}` : '';
    glowing.set(
      target,
      target.animate([{ boxShadow: GLOW + under }, { boxShadow: GLOW_GONE + under }], {
        duration: 420 * multiplier,
        easing: 'ease-out',
      }),
    );
  };

  root.addEventListener('input', onInput, true);
  return () => root.removeEventListener('input', onInput, true);
}
