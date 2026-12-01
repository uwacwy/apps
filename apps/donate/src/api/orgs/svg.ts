import sanitizeHtml from 'sanitize-html';

/** Thrown when an upload is not an acceptable SVG document. */
export class SvgValidationError extends Error {}

const SVG_START =
  /^\uFEFF?\s*(?:<\?xml[^>]*\?>\s*)?(?:(?:<!--[\s\S]*?-->|<!DOCTYPE[^>[]*(?:\[[\s\S]*?\])?\s*>)\s*)*<svg[\s>/]/i;

const ELEMENTS = [
  'circle',
  'clipPath',
  'defs',
  'desc',
  'ellipse',
  'feBlend',
  'feColorMatrix',
  'feComponentTransfer',
  'feComposite',
  'feDropShadow',
  'feFlood',
  'feFuncA',
  'feFuncB',
  'feFuncG',
  'feFuncR',
  'feGaussianBlur',
  'feMerge',
  'feMergeNode',
  'feMorphology',
  'feOffset',
  'filter',
  'g',
  'image',
  'line',
  'linearGradient',
  'mask',
  'path',
  'pattern',
  'polygon',
  'polyline',
  'radialGradient',
  'rect',
  'stop',
  'style',
  'svg',
  'symbol',
  'text',
  'textPath',
  'title',
  'tspan',
  'use',
];

const ATTRIBUTES = [
  'class',
  'clip-path',
  'clip-rule',
  'clipPathUnits',
  'color',
  'color-interpolation-filters',
  'cx',
  'cy',
  'd',
  'dominant-baseline',
  'dx',
  'dy',
  'fill',
  'fill-opacity',
  'fill-rule',
  'filter',
  'filterUnits',
  'flood-color',
  'flood-opacity',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'fr',
  'fx',
  'fy',
  'gradientTransform',
  'gradientUnits',
  'height',
  'href',
  'id',
  'in',
  'in2',
  'letter-spacing',
  'mask',
  'maskContentUnits',
  'maskUnits',
  'mode',
  'offset',
  'opacity',
  'operator',
  'patternContentUnits',
  'patternTransform',
  'patternUnits',
  'points',
  'preserveAspectRatio',
  'r',
  'radius',
  'result',
  'rx',
  'ry',
  'spreadMethod',
  'stdDeviation',
  'stop-color',
  'stop-opacity',
  'stroke',
  'stroke-dasharray',
  'stroke-dashoffset',
  'stroke-linecap',
  'stroke-linejoin',
  'stroke-miterlimit',
  'stroke-opacity',
  'stroke-width',
  'style',
  'text-anchor',
  'transform',
  'type',
  'values',
  'version',
  'viewBox',
  'visibility',
  'width',
  'x',
  'x1',
  'x2',
  'xlink:href',
  'xml:space',
  'xmlns',
  'xmlns:xlink',
  'y',
  'y1',
  'y2',
];

const SVG_NS = 'http://www.w3.org/2000/svg';
const XLINK_NS = 'http://www.w3.org/1999/xlink';
const EMBEDDED_IMAGE =
  /^data:image\/(?:png|jpeg|gif|webp);base64,[a-z0-9+/=\s]+$/i;
/** `url(...)` that is not a same-document reference such as `url(#a)`. */
const EXTERNAL_URL = /url\s*\(\s*(?!['"]?#)/i;

/** True when the bytes look like an SVG document (not a raster image). */
export function looksLikeSvg(input: Buffer): boolean {
  return SVG_START.test(
    input.subarray(0, 4096).toString('utf8'),
  );
}

/**
 * Reduces an uploaded SVG to an allowlist of drawing elements and
 * attributes: no scripts, event handlers, `foreignObject`, external
 * references or DTDs. Links may only point within the document, and
 * embedded raster images must be `data:` URIs. Adds a `viewBox` when
 * only `width`/`height` are present so the logo scales.
 */
export function sanitizeSvg(input: Buffer): Buffer {
  const source = input.toString('utf8');
  if (/<!DOCTYPE|<!ENTITY/i.test(source)) {
    throw new SvgValidationError(
      'SVG files with a DOCTYPE or entities are not supported.',
    );
  }
  let root = 0;
  const clean = sanitizeHtml(source, {
    allowedAttributes: { '*': ATTRIBUTES },
    allowedSchemes: [],
    allowedSchemesAppliedToAttributes: [],
    allowedTags: ELEMENTS,
    allowProtocolRelative: false,
    allowVulnerableTags: true,
    exclusiveFilter: (frame) =>
      frame.tag === 'style' && EXTERNAL_URL.test(frame.text),
    nonTextTags: [
      'foreignObject',
      'noscript',
      'script',
      'textarea',
    ],
    parser: {
      lowerCaseAttributeNames: false,
      lowerCaseTags: false,
      xmlMode: true,
    },
    // Every element gets an explicit end tag, which is valid XML.
    selfClosing: [],
    transformTags: {
      '*': (tagName, attribs) => {
        const attributes = safeAttributes(tagName, attribs);
        if (tagName === 'svg' && root++ === 0) {
          attributes['xmlns'] = SVG_NS;
          if (/\bxlink:/.test(source)) {
            attributes['xmlns:xlink'] = XLINK_NS;
          }
          addViewBox(attributes);
        }
        return { attribs: attributes, tagName };
      },
    },
  }).trim();

  if (!/^<svg[\s>]/.test(clean) || root === 0) {
    throw new SvgValidationError(
      'The file is not an SVG image.',
    );
  }
  return Buffer.from(
    `<?xml version="1.0" encoding="UTF-8"?>\n${clean}\n`,
  );
}

function addViewBox(attributes: sanitizeHtml.Attributes): void {
  if (attributes['viewBox']) return;
  const width = userUnits(attributes['width']);
  const height = userUnits(attributes['height']);
  if (width && height) {
    attributes['viewBox'] =
      `0 0 ${String(width)} ${String(height)}`;
  }
}

function safeAttributes(
  tagName: string,
  attribs: sanitizeHtml.Attributes,
): sanitizeHtml.Attributes {
  const result: sanitizeHtml.Attributes = {};
  for (const [name, value] of Object.entries(attribs)) {
    if (name === 'href' || name === 'xlink:href') {
      const target = value.trim();
      const allowed =
        target.startsWith('#') ||
        (tagName === 'image' && EMBEDDED_IMAGE.test(target));
      if (allowed) result[name] = target;
    } else if (!EXTERNAL_URL.test(value)) {
      result[name] = value;
    }
  }
  return result;
}

/** Parses unitless or `px` lengths; other units cannot form a viewBox. */
function userUnits(value: string | undefined): null | number {
  const match = /^\s*(\d+(?:\.\d+)?)(?:px)?\s*$/.exec(
    value ?? '',
  );
  const parsed = match?.[1] ? Number(match[1]) : 0;
  return parsed > 0 ? parsed : null;
}
