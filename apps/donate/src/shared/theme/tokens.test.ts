import {
  AA_NORMAL_TEXT,
  contrastRatio,
  REQUIRED_CONTRAST_PAIRS,
} from '@uwacwy/ui/contrast';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { DEFAULT_THEME } from './tokens';

describe('DEFAULT_THEME', () => {
  it('matches projects/ui/styles/_tokens.scss', () => {
    const scss = readFileSync(
      new URL(
        '../../../../../projects/ui/styles/_tokens.scss',
        import.meta.url,
      ),
      'utf8',
    );
    const declared = Object.fromEntries(
      [
        ...scss.matchAll(
          /(--color-[\w-]+):\s*(#[0-9a-f]{3,8});/gi,
        ),
      ].map(([, name = '', value = '']) => [
        name,
        value.toLowerCase(),
      ]),
    );
    expect(declared).toEqual(DEFAULT_THEME);
  });

  it('meets WCAG AA for every required pair', () => {
    for (const [fg, bg] of REQUIRED_CONTRAST_PAIRS) {
      const ratio = contrastRatio(
        DEFAULT_THEME[fg] ?? '',
        DEFAULT_THEME[bg] ?? '',
      );
      expect(ratio, `${fg} on ${bg}`).toBeGreaterThanOrEqual(
        AA_NORMAL_TEXT,
      );
    }
  });
});
