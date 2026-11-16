import { describe, expect, it } from 'vitest';

import { renderMarkdown } from './markdown';

describe('renderMarkdown', () => {
  it('reserves <h1> for the page and keeps other levels', () => {
    const html = renderMarkdown('# Title\n\n## Section');
    expect(html).toContain('<h2>Title</h2>');
    expect(html).toContain('<h2>Section</h2>');
    expect(html).not.toContain('<h1');
  });

  it('removes scripts, event handlers and unsafe URLs', () => {
    const html = renderMarkdown(
      '<script>alert(1)</script><img src=x onerror=alert(1)>' +
        '[x](javascript:alert(1)) <a href="#" onclick="x()">y</a>',
    );
    expect(html).not.toMatch(/<script|<img|onerror|onclick/i);
    expect(html).not.toMatch(/href="javascript:/i);
  });

  it('marks external links noopener', () => {
    const html = renderMarkdown('[UW](https://example.org)');
    expect(html).toMatch(/<a [^>]*rel="noopener[^"]*"/);
  });

  it('gives table headers a scope', () => {
    const html = renderMarkdown(
      '| A | B |\n| - | - |\n| 1 | 2 |',
    );
    expect(html).toContain('scope="col"');
  });
});
