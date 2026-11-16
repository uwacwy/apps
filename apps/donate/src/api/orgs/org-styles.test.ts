import { describe, expect, it } from 'vitest';

import {
  MAX_STYLES_BYTES,
  StylesValidationError,
  validateOrgStyles,
} from './org-styles';

function issues(css: string): string[] {
  try {
    validateOrgStyles(css);
    return [];
  } catch (error) {
    if (error instanceof StylesValidationError)
      return error.issues;
    throw error;
  }
}

describe('validateOrgStyles', () => {
  it('accepts accessible custom property overrides', () => {
    const css = ':root { --color-primary: #492f24; }';
    expect(validateOrgStyles(css)).toContain('--color-primary');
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

  it('rejects oversized stylesheets', () => {
    const css = `:root { --x: "${'a'.repeat(MAX_STYLES_BYTES)}"; }`;
    expect(issues(css)).not.toHaveLength(0);
  });
});
