import { describe, expect, it } from 'vitest';

import {
  looksLikeSvg,
  sanitizeSvg,
  SvgValidationError,
} from './svg';

const clean = (svg: string) =>
  sanitizeSvg(Buffer.from(svg)).toString();
const NS = 'xmlns="http://www.w3.org/2000/svg"';

describe('looksLikeSvg', () => {
  it.each([
    `<svg ${NS}/>`,
    `\uFEFF<?xml version="1.0"?>\n<!-- Illustrator --><svg ${NS}>`,
    '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "x.dtd"><svg>',
  ])('detects %s', (source) => {
    expect(looksLikeSvg(Buffer.from(source))).toBe(true);
  });

  it.each(['<html><svg/></html>', 'PNG', '<svgfoo>'])(
    'rejects %s',
    (source) => {
      expect(looksLikeSvg(Buffer.from(source))).toBe(false);
    },
  );
});

describe('sanitizeSvg', () => {
  it('keeps drawing content, case and namespaces', () => {
    const out = clean(
      `<svg ${NS} xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 10 10">` +
        '<defs><linearGradient id="g" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff"/></linearGradient></defs>' +
        '<style>.a{fill:url(#g)}</style>' +
        '<path class="a" d="M0 0h10" fill="url(#g)"/><use xlink:href="#g"/>' +
        '<text x="1" y="5">A &amp; B</text></svg>',
    );
    expect(out).toMatch(
      /^<\?xml version="1.0" encoding="UTF-8"\?>\n<svg /,
    );
    expect(out).toContain(NS);
    expect(out).toContain(
      'xmlns:xlink="http://www.w3.org/1999/xlink"',
    );
    expect(out).toContain(
      '<linearGradient id="g" gradientUnits="userSpaceOnUse">',
    );
    expect(out).toContain('<style>.a{fill:url(#g)}</style>');
    expect(out).toContain('fill="url(#g)"');
    expect(out).toContain('<use xlink:href="#g"></use>');
    expect(out).toContain('A &amp; B');
  });

  it('removes scripts, handlers and foreign content', () => {
    const out = clean(
      `<svg ${NS} onload="alert(1)"><script>alert(2)</script>` +
        '<foreignObject><div onclick="x()">html</div></foreignObject>' +
        '<a href="javascript:alert(3)"><rect onclick="alert(4)" width="1" height="1"/></a>' +
        '<animate attributeName="href" to="javascript:alert(5)"/>' +
        '<set attributeName="onload" to="alert(6)"/></svg>',
    );
    expect(out).not.toMatch(
      /alert|script|onload|onclick|foreignObject|html|<a|animate|<set/i,
    );
    expect(out).toContain('<rect width="1" height="1"></rect>');
  });

  it('drops external references', () => {
    const out = clean(
      `<svg ${NS} xmlns:xlink="http://www.w3.org/1999/xlink">` +
        '<use href="https://evil.example/x.svg#a"/><use xlink:href="/x.svg#a"/>' +
        '<image href="https://evil.example/track.png"/>' +
        '<rect fill="url(https://evil.example/p)" style="fill:url(//evil.example/p)"/>' +
        '<style>@import url(https://evil.example/a.css);</style></svg>',
    );
    expect(out).not.toContain('evil');
    expect(out).not.toContain('/x.svg');
    expect(out).not.toContain('<style');
  });

  it('allows embedded raster images as data URIs', () => {
    const data = 'data:image/png;base64,iVBORw0KGgo=';
    expect(
      clean(`<svg ${NS}><image href="${data}"/></svg>`),
    ).toContain(`href="${data}"`);
    expect(
      clean(
        `<svg ${NS}><image href="data:image/svg+xml;base64,PHN2Zz4="/></svg>`,
      ),
    ).not.toContain('data:');
  });

  it('adds a viewBox from pixel dimensions only', () => {
    expect(
      clean(`<svg ${NS} width="120px" height="40"/>`),
    ).toContain('viewBox="0 0 120 40"');
    expect(
      clean(`<svg ${NS} width="100%" height="40"/>`),
    ).not.toContain('viewBox');
    expect(
      clean(
        `<svg ${NS} width="10" height="10" viewBox="0 0 1 1"/>`,
      ),
    ).toContain('viewBox="0 0 1 1"');
  });

  it('adds the SVG namespace when missing', () => {
    expect(clean('<svg viewBox="0 0 1 1"/>')).toContain(NS);
  });

  it.each([
    '<!DOCTYPE svg><svg/>',
    '<svg><!ENTITY x "y"></svg>',
    '<div>not svg</div>',
  ])('rejects %s', (source) => {
    expect(() => clean(source)).toThrow(SvgValidationError);
  });
});
