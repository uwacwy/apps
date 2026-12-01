import { readFile } from 'node:fs/promises';
import postcss, { type AtRule, type Rule } from 'postcss';
import sanitizeHtml from 'sanitize-html';

import { sanitizeSvg } from './svg';

/** Larger logos are served as an `<img>` instead of inlined. */
export const INLINE_SVG_MAX_BYTES = 64 * 1024;

/** At-rules whose nested rules are kept (and scoped). */
const NESTING_AT_RULES = new Set(['media', 'supports']);

const ID_SELECTOR = /#(-?[_a-zA-Z][\w-]*)/g;
const URL_REF = /url\(\s*(['"]?)#([^'")\s]+)\1\s*\)/g;

/**
 * Reads and inlines `path` when it is small enough, otherwise (or
 * when it is unreadable or invalid) returns null. Results are cached
 * per `version` so landing pages do not re-sanitize on every render.
 */
export function createInlineSvgReader(): (
  path: string,
  version: string,
  idPrefix: string,
) => Promise<null | string> {
  const cache = new Map<
    string,
    { markup: null | string; version: string }
  >();
  return async (path, version, idPrefix) => {
    const key = `${path}\0${idPrefix}`;
    const cached = cache.get(key);
    if (cached?.version === version) return cached.markup;
    let markup: null | string = null;
    try {
      const source = await readFile(path);
      if (source.length <= INLINE_SVG_MAX_BYTES) {
        markup = inlineSvg(source, idPrefix);
      }
    } catch {
      markup = null;
    }
    cache.set(key, { markup, version });
    return markup;
  };
}

/**
 * Prepares a stored SVG logo for inlining into an HTML page, so the
 * logo can inherit `currentColor` and the page's CSS variables.
 *
 * The file is sanitized again (it may have been placed in the data
 * directory by hand), then made safe to share a document with page
 * markup:
 * - every `id` and `#ref` gets the `idPrefix` so it cannot clash
 *   with ids elsewhere on the page;
 * - `<style>` rules are scoped beneath the root `<svg>` (given the
 *   id `idPrefix`) and only `@media`/`@supports` at-rules survive;
 * - `<title>`/`<desc>` are dropped and the root is `aria-hidden`
 *   because the page supplies the accessible name;
 * - the root fills its container (`width`/`height` 100%).
 */
export function inlineSvg(
  source: Buffer,
  idPrefix: string,
): string {
  const clean = sanitizeSvg(source).toString('utf8');
  let root = 0;
  const markup = sanitizeHtml(clean, {
    allowedAttributes: false,
    allowedTags: false,
    allowVulnerableTags: true,
    exclusiveFilter: (frame) =>
      frame.tag === 'title' || frame.tag === 'desc',
    parser: {
      lowerCaseAttributeNames: false,
      lowerCaseTags: false,
      xmlMode: true,
    },
    selfClosing: [],
    transformTags: {
      '*': (tagName, attribs) => {
        const attributes = prefixAttributes(attribs, idPrefix);
        if (tagName === 'svg' && root++ === 0) {
          delete attributes['xml:space'];
          attributes['aria-hidden'] = 'true';
          attributes['focusable'] = 'false';
          attributes['height'] = '100%';
          attributes['id'] = idPrefix;
          attributes['style'] = 'display:block';
          attributes['width'] = '100%';
        }
        return { attribs: attributes, tagName };
      },
    },
  })
    .replace(/^<\?xml[^>]*\?>\s*/, '')
    .trim();
  return markup.replace(
    /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/g,
    (_, open: string, css: string, close: string) =>
      `${open}${scopeCss(css, idPrefix)}${close}`,
  );
}

function prefixAttributes(
  attribs: sanitizeHtml.Attributes,
  idPrefix: string,
): sanitizeHtml.Attributes {
  const result: sanitizeHtml.Attributes = {};
  for (const [name, value] of Object.entries(attribs)) {
    if (name === 'id') {
      result[name] = `${idPrefix}-${value}`;
    } else if (
      (name === 'href' || name === 'xlink:href') &&
      value.startsWith('#')
    ) {
      result[name] = `#${idPrefix}-${value.slice(1)}`;
    } else {
      result[name] = value.replace(
        URL_REF,
        (_, quote: string, id: string) =>
          `url(${quote}#${idPrefix}-${id}${quote})`,
      );
    }
  }
  return result;
}

/**
 * Scopes every selector beneath `#idPrefix`, renames id selectors and
 * `url(#…)` references, and drops at-rules other than `@media` and
 * `@supports`. Characters that HTML would treat as markup are escaped
 * because inline SVG `<style>` content is parsed as markup.
 */
function scopeCss(source: string, idPrefix: string): string {
  const css = source.replace(/<!\[CDATA\[|\]\]>/g, '');
  let parsed: postcss.Root;
  try {
    parsed = postcss.parse(css);
  } catch {
    return '';
  }
  parsed.walkAtRules((rule: AtRule) => {
    if (!NESTING_AT_RULES.has(rule.name.toLowerCase())) {
      rule.remove();
    }
  });
  parsed.walkRules((rule: Rule) => {
    rule.selectors = rule.selectors.map(
      (selector) =>
        `#${idPrefix} ${selector.replace(
          ID_SELECTOR,
          (_, id: string) => `#${idPrefix}-${id}`,
        )}`,
    );
  });
  parsed.walkDecls((decl) => {
    decl.value = decl.value.replace(
      URL_REF,
      (_, quote: string, id: string) =>
        `url(${quote}#${idPrefix}-${id}${quote})`,
    );
  });
  return parsed
    .toString()
    .replace(/</g, '\\3c ')
    .replace(/&/g, '\\26 ');
}
