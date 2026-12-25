import { Fragment, isValidElement, type ReactNode } from 'react';

const VOID_ELEMENTS = new Set([
  'area',
  'base',
  'br',
  'col',
  'embed',
  'hr',
  'img',
  'input',
  'link',
  'meta',
  'param',
  'source',
  'track',
  'wbr',
]);

const BOOLEAN_ATTRIBUTES = new Set([
  'allowfullscreen',
  'async',
  'autofocus',
  'autoplay',
  'checked',
  'controls',
  'default',
  'defer',
  'disabled',
  'hidden',
  'ismap',
  'itemscope',
  'loop',
  'multiple',
  'muted',
  'novalidate',
  'open',
  'playsinline',
  'readonly',
  'required',
  'reversed',
  'selected',
]);

const UNITLESS_CSS = new Set([
  'animation-iteration-count',
  'aspect-ratio',
  'column-count',
  'fill-opacity',
  'flex',
  'flex-grow',
  'flex-shrink',
  'font-weight',
  'line-height',
  'opacity',
  'order',
  'orphans',
  'stroke-opacity',
  'widows',
  'z-index',
  'zoom',
]);

const ATTRIBUTE_ALIASES: Record<string, string> = {
  className: 'class',
  htmlFor: 'for',
  httpEquiv: 'http-equiv',
  acceptCharset: 'accept-charset',
  xlinkHref: 'xlink:href',
  xmlLang: 'xml:lang',
  xmlSpace: 'xml:space',
  xmlnsXlink: 'xmlns:xlink',
};

const SVG_PRESERVE_CASE = new Set([
  'viewBox',
  'preserveAspectRatio',
  'gradientUnits',
  'gradientTransform',
  'patternUnits',
  'patternContentUnits',
  'patternTransform',
  'clipPathUnits',
  'maskUnits',
  'filterUnits',
  'primitiveUnits',
  'stdDeviation',
  'baseFrequency',
  'numOctaves',
  'tableValues',
  'surfaceScale',
  'specularConstant',
  'specularExponent',
  'markerWidth',
  'markerHeight',
  'markerUnits',
  'refX',
  'refY',
  'pathLength',
  'textLength',
  'lengthAdjust',
  'startOffset',
  'spreadMethod',
  'definitionURL',
]);

const SVG_HYPHENATED = new Set([
  'clipPath',
  'clipRule',
  'colorInterpolationFilters',
  'dominantBaseline',
  'fillOpacity',
  'fillRule',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'shapeRendering',
  'stopColor',
  'stopOpacity',
  'strokeDasharray',
  'strokeDashoffset',
  'strokeLinecap',
  'strokeLinejoin',
  'strokeMiterlimit',
  'strokeOpacity',
  'strokeWidth',
  'textAnchor',
  'vectorEffect',
]);

const VALID_NAME_RE = /^[a-zA-Z][a-zA-Z0-9:_-]*$/;

export function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#x27;';
    }
  });
}

function toKebabCase(name: string): string {
  if (name.startsWith('--')) return name;
  return name.replace(/[A-Z]/g, (ch) => `-${ch.toLowerCase()}`);
}

function serialiseStyle(style: Record<string, unknown>): string {
  let out = '';
  for (const [key, raw] of Object.entries(style)) {
    if (raw === null || raw === undefined || raw === '' || typeof raw === 'boolean') continue;
    const cssKey = toKebabCase(key);
    const val =
      typeof raw === 'number' && raw !== 0 && !UNITLESS_CSS.has(cssKey) ? `${raw}px` : String(raw);
    if (out) out += ';';
    out += `${cssKey}:${val}`;
  }
  return out;
}

function mapAttributeName(prop: string): string | null {
  if (
    prop === 'children' ||
    prop === 'key' ||
    prop === 'ref' ||
    prop === 'dangerouslySetInnerHTML' ||
    prop === 'suppressContentEditableWarning' ||
    prop === 'suppressHydrationWarning' ||
    prop.startsWith('on')
  ) {
    return null;
  }
  if (prop in ATTRIBUTE_ALIASES) return ATTRIBUTE_ALIASES[prop];
  if (SVG_PRESERVE_CASE.has(prop)) return prop;
  if (SVG_HYPHENATED.has(prop)) return toKebabCase(prop);
  if (prop.startsWith('aria-') || prop.startsWith('data-')) return prop;
  const lowered = prop.toLowerCase();
  return VALID_NAME_RE.test(lowered) ? lowered : null;
}

/**
 * Serialise a synchronous React element tree (as produced by ReactMarkdown) directly
 * to static HTML without pulling `react-dom/server` into the browser bundle.
 */
export function renderStaticNodeToHtml(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string') return escapeHtml(node);
  if (typeof node === 'number') return String(node);
  if (Array.isArray(node)) {
    let out = '';
    for (let i = 0; i < node.length; i += 1) {
      out += renderStaticNodeToHtml(node[i]);
    }
    return out;
  }
  if (!isValidElement(node)) return '';

  const props = (node.props ?? {}) as Record<string, unknown>;
  if (node.type === Fragment) {
    return renderStaticNodeToHtml(props.children as ReactNode);
  }
  if (typeof node.type === 'function') {
    const rendered = (node.type as (p: Record<string, unknown>) => ReactNode)(props);
    return renderStaticNodeToHtml(rendered);
  }
  if (typeof node.type !== 'string' || !VALID_NAME_RE.test(node.type)) return '';

  const tag = node.type;
  let attrs = '';
  for (const [key, value] of Object.entries(props)) {
    if (value === null || value === undefined || typeof value === 'function') continue;
    if (key === 'style' && typeof value === 'object') {
      const css = serialiseStyle(value as Record<string, unknown>);
      if (css) attrs += ` style="${escapeHtml(css)}"`;
      continue;
    }
    const attrName = mapAttributeName(key);
    if (!attrName) continue;
    if (typeof value === 'boolean') {
      if (BOOLEAN_ATTRIBUTES.has(attrName)) {
        if (value) attrs += ` ${attrName}=""`;
      } else if (attrName.startsWith('aria-') || attrName.startsWith('data-')) {
        attrs += ` ${attrName}="${value ? 'true' : 'false'}"`;
      } else if (value) {
        attrs += ` ${attrName}=""`;
      }
      continue;
    }
    attrs += ` ${attrName}="${escapeHtml(String(value))}"`;
  }

  if (VOID_ELEMENTS.has(tag)) {
    return `<${tag}${attrs}/>`;
  }

  const rawHtml = props.dangerouslySetInnerHTML as { __html?: string } | undefined;
  const inner =
    rawHtml && typeof rawHtml.__html === 'string'
      ? rawHtml.__html
      : renderStaticNodeToHtml(props.children as ReactNode);
  return `<${tag}${attrs}>${inner}</${tag}>`;
}
