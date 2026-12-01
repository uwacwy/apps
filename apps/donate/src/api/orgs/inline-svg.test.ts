import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import {
  createInlineSvgReader,
  INLINE_SVG_MAX_BYTES,
  inlineSvg,
} from './inline-svg';

const inline = (svg: string) =>
  inlineSvg(Buffer.from(svg), 'org-logo');

describe('inlineSvg', () => {
  it('fills its container and hides from assistive tech', () => {
    const out = inline(
      '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg" id="Layer_1" width="30" height="10" viewBox="0 0 30 10"><title>Layer_1</title><desc>x</desc><rect width="30" height="10"/></svg>',
    );
    expect(out).toMatch(/^<svg /);
    expect(out).toContain('id="org-logo"');
    expect(out).toContain('aria-hidden="true"');
    expect(out).toContain('focusable="false"');
    expect(out).toContain('width="100%"');
    expect(out).toContain('height="100%"');
    expect(out).not.toMatch(/<title|<desc|<\?xml/);
  });

  it('prefixes ids and every same-document reference', () => {
    const out = inline(
      '<svg viewBox="0 0 10 10"><defs><linearGradient id="g"/><rect id="r"/></defs><use href="#r"/><use xlink:href="#r" xmlns:xlink="http://www.w3.org/1999/xlink"/><rect fill="url(#g)" style="clip-path:url(\'#g\')"/></svg>',
    );
    expect(out).toContain('id="org-logo-g"');
    expect(out).toContain('href="#org-logo-r"');
    expect(out).toContain('xlink:href="#org-logo-r"');
    expect(out).toContain('fill="url(#org-logo-g)"');
    expect(out).toContain("clip-path:url('#org-logo-g')");
  });

  it('scopes style rules to the logo and drops other at-rules', () => {
    const out = inline(
      '<svg viewBox="0 0 10 10"><style><![CDATA[@import "x.css"; @font-face { font-family: x } body, .a > .b, #r { fill: url(#g) } @media (prefers-color-scheme: dark) { .a { fill: currentColor } }]]></style><rect id="r" class="a"/></svg>',
    );
    expect(out).not.toMatch(/@import|@font-face|CDATA/);
    expect(out).toContain(
      '#org-logo body, #org-logo .a > .b, #org-logo #org-logo-r',
    );
    expect(out).toContain('url(#org-logo-g)');
    expect(out).toMatch(/@media[^{]+\{\s*#org-logo \.a/);
  });

  it('escapes markup characters inside styles', () => {
    const out = inline(
      '<svg viewBox="0 0 10 10"><style>.a { font-family: "&lt;/style&gt;&lt;script&gt;" }</style></svg>',
    );
    const css = /<style>([\s\S]*)<\/style>/.exec(out)?.[1] ?? '';
    expect(css).not.toMatch(/[<&]/);
    expect(out.match(/<script/g)).toBeNull();
  });

  it('still strips scripts and handlers', () => {
    const out = inline(
      '<svg viewBox="0 0 10 10" onload="alert(1)"><script>alert(1)</script><a href="javascript:alert(1)"><rect/></a></svg>',
    );
    expect(out).not.toMatch(/onload|script|javascript/);
  });
});

describe('createInlineSvgReader', () => {
  it('skips large or invalid files and caches by version', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'inline-svg-'));
    try {
      const read = createInlineSvgReader();
      const path = join(dir, 'logo.svg');
      await writeFile(
        path,
        '<svg viewBox="0 0 1 1"><rect/></svg>',
      );
      expect(await read(path, '1', 'p')).toContain('id="p"');

      await writeFile(path, 'not svg');
      expect(await read(path, '1', 'p')).toContain('id="p"');
      expect(await read(path, '2', 'p')).toBeNull();

      await writeFile(
        path,
        `<svg viewBox="0 0 1 1"><desc>${'x'.repeat(INLINE_SVG_MAX_BYTES)}</desc></svg>`,
      );
      expect(await read(path, '3', 'p')).toBeNull();
      expect(
        await read(join(dir, 'missing.svg'), '1', 'p'),
      ).toBeNull();
    } finally {
      await rm(dir, { force: true, recursive: true });
    }
  });
});
