import { describe, expect, it } from 'vitest';

import { slugProblem } from '../links';
import {
  assessScanRisk,
  qrQuerySchema,
  qrTargetUrl,
} from './index';

describe('slugProblem', () => {
  it.each(['give', 'Spring_2026', 'a-b-c'])(
    'accepts %s',
    (slug) => {
      expect(slugProblem(slug)).toBeNull();
    },
  );

  it.each([
    'ab',
    'has space',
    'a/b',
    'x'.repeat(65),
    'QR',
    'Api',
  ])('rejects %s', (slug) => {
    expect(slugProblem(slug)).not.toBeNull();
  });
});

describe('qrQuerySchema', () => {
  it('defaults to black on white with medium correction', () => {
    expect(qrQuerySchema.parse({})).toMatchObject({
      bg: '#ffffff',
      ecc: 'M',
      fg: '#000000',
      margin: 4,
    });
  });

  it('clamps margin and size', () => {
    const parsed = qrQuerySchema.parse({
      margin: '0',
      size: '99999',
    });
    expect(parsed.margin).toBe(4);
    expect(parsed.size).toBe(2048);
  });

  it('rejects invalid colors', () => {
    expect(qrQuerySchema.safeParse({ fg: 'red;' }).success).toBe(
      false,
    );
  });
});

describe('assessScanRisk', () => {
  it('rates black on white as good', () => {
    expect(assessScanRisk('#000000', '#ffffff').risk).toBe(
      'good',
    );
  });

  it('warns on low contrast', () => {
    const result = assessScanRisk('#aaaaaa', '#ffffff');
    expect(result.risk).toBe('poor');
    expect(result.warnings.length).toBeGreaterThan(0);
  });

  it('warns on inverted codes even with high contrast', () => {
    expect(assessScanRisk('#ffffff', '#000000').risk).toBe(
      'warning',
    );
  });
});

describe('qrTargetUrl', () => {
  it('uses the /qr/ form without double slashes', () => {
    expect(qrTargetUrl('https://s.uwacwy.org/', 'give')).toBe(
      'https://s.uwacwy.org/qr/give',
    );
  });
});
