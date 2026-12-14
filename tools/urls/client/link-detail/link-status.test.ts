import { describe, expect, it } from 'vitest';

import { linkStatus } from './link-status';

describe('linkStatus', () => {
  const now = Date.parse('2026-06-01T00:00:00Z');

  it.each([
    [{ disabled: true, expiresAt: null }, 'inactive'],
    [{ disabled: false, expiresAt: null }, 'ok'],
    [
      { disabled: false, expiresAt: '2026-07-01T00:00:00Z' },
      'warning',
    ],
    [
      { disabled: false, expiresAt: '2026-06-01T00:00:00Z' },
      'error',
    ],
    [
      { disabled: true, expiresAt: '2026-05-01T00:00:00Z' },
      'inactive',
    ],
  ] as const)('%o is %s', (link, tone) => {
    expect(linkStatus(link, now)).toBe(tone);
  });
});
