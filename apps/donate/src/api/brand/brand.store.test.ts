import { describe, expect, it } from 'vitest';

import { applyEnvOverrides, DEFAULT_BRAND } from './brand.store';

describe('applyEnvOverrides', () => {
  it('prefers BRAND_* environment variables over app.json', () => {
    const brand = applyEnvOverrides(
      { ...DEFAULT_BRAND, name: 'From file' },
      {
        BRAND_NAME: 'United Way of Albany County',
        BRAND_SEO_TITLE: 'Workplace giving',
        BRAND_SITE_URL: 'https://donate.example.org',
      },
    );
    expect(brand.name).toBe('United Way of Albany County');
    expect(brand.seo.title).toBe('Workplace giving');
    expect(brand.siteUrl).toBe('https://donate.example.org');
  });

  it('ignores blank variables and validates values', () => {
    expect(
      applyEnvOverrides(DEFAULT_BRAND, { BRAND_NAME: '  ' })
        .name,
    ).toBe(DEFAULT_BRAND.name);
    expect(() =>
      applyEnvOverrides(DEFAULT_BRAND, {
        BRAND_SITE_URL: 'nope',
      }),
    ).toThrow();
  });
});
