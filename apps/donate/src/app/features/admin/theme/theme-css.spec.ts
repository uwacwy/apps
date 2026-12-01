import {
  buildThemeCss,
  parseThemeCss,
  resolveTheme,
  shiftHex,
  toSixDigitHex,
} from './theme-css';

describe('theme CSS helpers', () => {
  it('parses custom properties from a stylesheet', () => {
    expect(
      parseThemeCss(
        ':root {\n  --color-primary: #123456;\n  --Radius: 4px\n}',
      ),
    ).toEqual({
      '--color-primary': '#123456',
      '--radius': '4px',
    });
    expect(parseThemeCss(null)).toEqual({});
  });

  it('expands short hex colors for color inputs', () => {
    expect(toSixDigitHex('#abc')).toBe('#aabbcc');
    expect(toSixDigitHex('#A1B2C3')).toBe('#a1b2c3');
    expect(toSixDigitHex('blue')).toBeNull();
  });

  it('writes only overridden colors plus preserved properties', () => {
    expect(
      buildThemeCss(
        {
          '--color-primary': '#0044B5',
          '--color-text': '#111111',
        },
        { '--radius': '4px' },
      ),
    ).toBe(
      ':root {\n  --color-text: #111111;\n  --radius: 4px;\n}\n',
    );
  });

  it('returns null when nothing differs from the defaults', () => {
    expect(
      buildThemeCss({ '--color-primary': '#0044b5' }, {}),
    ).toBeNull();
  });

  it('compares against an inherited base theme', () => {
    const base = {
      '--color-primary': '#492f24',
      '--color-text': '#111111',
    };
    expect(
      buildThemeCss(
        {
          '--color-primary': '#0044b5',
          '--color-text': '#111111',
        },
        {},
        base,
      ),
    ).toBe(':root {\n  --color-primary: #0044b5;\n}\n');
  });

  it('resolves defaults overlaid with stylesheet colors', () => {
    const theme = resolveTheme(
      ':root { --color-primary: #492f24; --radius: 0; }',
    );
    expect(theme['--color-primary']).toBe('#492f24');
    expect(theme['--color-text']).toBe('#221e1f');
    expect(theme).not.toHaveProperty('--radius');
  });

  it('darkens and lightens by #111111, clamped per channel', () => {
    expect(shiftHex('#0044b5', -0x11)).toBe('#0033a4');
    expect(shiftHex('#0044b5', 0x11)).toBe('#1155c6');
    expect(shiftHex('#08f8ff', -0x11)).toBe('#00e7ee');
    expect(shiftHex('#08f8ff', 0x11)).toBe('#19ffff');
    expect(shiftHex('#abc', 0x11)).toBe('#bbccdd');
    expect(shiftHex('nope', 0x11)).toBeNull();
  });
});
