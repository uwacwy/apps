import { Marked } from 'marked';
import sanitizeHtml from 'sanitize-html';

const marked = new Marked({
  async: false,
  breaks: false,
  gfm: true,
});

/**
 * Page templates own the single <h1>, so markdown `#` becomes <h2>.
 * Other levels are kept so `##` follows the page <h1> without a gap.
 */
const HEADING_SHIFT: Record<string, string> = { h1: 'h2' };

const SANITIZE_OPTIONS: sanitizeHtml.IOptions = {
  allowedAttributes: {
    a: ['href', 'title', 'rel', 'target'],
    abbr: ['title'],
    td: ['align'],
    th: ['align', 'scope'],
  },
  allowedSchemes: ['https', 'http', 'mailto', 'tel'],
  allowedTags: [
    'a',
    'abbr',
    'blockquote',
    'br',
    'code',
    'em',
    'h2',
    'h3',
    'h4',
    'h5',
    'h6',
    'hr',
    'li',
    'ol',
    'p',
    'pre',
    'strong',
    'table',
    'tbody',
    'td',
    'th',
    'thead',
    'tr',
    'ul',
  ],
  transformTags: {
    ...Object.fromEntries(
      Object.entries(HEADING_SHIFT).map(([from, to]) => [
        from,
        sanitizeHtml.simpleTransform(to, {}),
      ]),
    ),
    a: (tagName, attribs) => {
      const href = attribs['href'] ?? '';
      const external = /^https?:\/\//i.test(href);
      return {
        attribs: external
          ? { ...attribs, rel: 'noopener noreferrer' }
          : attribs,
        tagName,
      };
    },
    th: (tagName, attribs) => ({
      attribs: { scope: 'col', ...attribs },
      tagName,
    }),
  },
};

/** Renders untrusted markdown to a sanitized HTML fragment. */
export function renderMarkdown(markdown: string): string {
  const html = marked.parse(markdown) as string;
  return sanitizeHtml(html, SANITIZE_OPTIONS).trim();
}
