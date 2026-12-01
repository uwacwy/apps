import { DEFAULT_THEME } from '@donate/shared/theme';
import { describe, expect, it } from 'vitest';

import {
  MAX_STYLES_BYTES,
  readThemeOverrides,
  StylesValidationError,
  validateThemeStyles,
} from './org-styles';

function issues(css: string): string[] {
  try {
    validateThemeStyles(css);
    return [];
  } catch (error) {
    if (error instanceof StylesValidationError)
      return error.issues;
    throw error;
  }
}

describe('validateThemeStyles', () => {
  it('accepts accessible custom property overrides', () => {
    const css = ':root { --color-primary: #492f24; }';
    expect(validateThemeStyles(css)).toContain(
      '--color-primary',
    );
  });

  it('rejects selectors other than :root', () => {
    expect(issues('body { color: red; }')).not.toHaveLength(0);
  });

  it('rejects regular properties and remote resources', () => {
    expect(issues(':root { color: red; }')).not.toHaveLength(0);
    expect(
      issues(':root { --bg: url(https://evil.example/x.png); }'),
    ).not.toHaveLength(0);
    expect(
      issues('@import "https://evil.example/x.css";'),
    ).not.toHaveLength(0);
  });

  it('rejects overrides that fail WCAG AA contrast', () => {
    const found = issues(':root { --color-primary: #a7d2ff; }');
    expect(found.join(' ')).toMatch(/contrast/i);
  });

  it('allows bright button colors with readable button text', () => {
    const css = `:root {
      --color-primary: #94cc45;
      --color-primary-strong: #a5dd56;
      --color-on-primary: #333f48;
    }`;
    expect(validateThemeStyles(css)).toContain('#94cc45');
  });

  it('rejects oversized stylesheets', () => {
    const css = `:root { --x: "${'a'.repeat(MAX_STYLES_BYTES)}"; }`;
    expect(issues(css)).not.toHaveLength(0);
  });

  it('checks contrast against the supplied base theme', () => {
    const base = {
      ...DEFAULT_THEME,
      '--color-surface': '#000000',
    };
    // Dark text is fine on the default white surface...
    expect(() =>
      validateThemeStyles(':root { --color-text: #111111; }'),
    ).not.toThrow();
    // ...but not on a platform that made the surface black.
    expect(() =>
      validateThemeStyles(
        ':root { --color-text: #111111; }',
        base,
      ),
    ).toThrow(/--color-text on --color-surface/);
  });
});

describe('readThemeOverrides', () => {
  it('reads :root custom properties only', () => {
    expect(
      readThemeOverrides(
        ':root { --Color-Primary: #123456; color: red; } a { --x: 1; }',
      ),
    ).toEqual({ '--color-primary': '#123456' });
  });

  it('tolerates missing or broken stylesheets', () => {
    expect(readThemeOverrides(null)).toEqual({});
    expect(readThemeOverrides(':root {')).toEqual({});
  });
});
