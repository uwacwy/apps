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

  it('uses the recommended margin for a blank value', () => {
    expect(qrQuerySchema.parse({ margin: '' }).margin).toBe(4);
  });

  it.each([0, 2, 16])(
    'accepts a margin of %i modules',
    (margin) => {
      expect(
        qrQuerySchema.parse({ margin: String(margin) }).margin,
      ).toBe(margin);
    },
  );

  it('clamps out-of-range margin and size values', () => {
    const parsed = qrQuerySchema.parse({
      margin: '-1',
      size: '99999',
    });
    expect(parsed.margin).toBe(0);
    expect(qrQuerySchema.parse({ margin: '17' }).margin).toBe(
      16,
    );
    expect(parsed.size).toBe(2048);
  });

  it('leaves scale unset unless given, and clamps it to 1-10', () => {
    expect(qrQuerySchema.parse({}).scale).toBeUndefined();
    expect(
      qrQuerySchema.parse({ scale: '' }).scale,
    ).toBeUndefined();
    expect(qrQuerySchema.parse({ scale: '6' }).scale).toBe(6);
    expect(qrQuerySchema.parse({ scale: '0' }).scale).toBe(1);
    expect(qrQuerySchema.parse({ scale: '11' }).scale).toBe(10);
    expect(
      qrQuerySchema.safeParse({ scale: '2.5' }).success,
    ).toBe(false);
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
