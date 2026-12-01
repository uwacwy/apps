import { DEFAULT_THEME } from '@donate/shared/theme';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

import {
  applyEnvOverrides,
  createBrandStore,
  DEFAULT_BRAND,
} from './brand.store';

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

describe('platform theme styles', () => {
  let dataDir: string;

  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), 'brand-'));
  });

  afterEach(async () => {
    await rm(dataDir, { force: true, recursive: true });
  });

  function store(
    publicDir: null | string = join(dataDir, 'public'),
  ) {
    return createBrandStore({ dataDir, env: {}, publicDir });
  }

  it('stores, exposes and removes validated styles', async () => {
    const brand = store();
    expect(await brand.getStyles()).toBeNull();
    expect(await brand.getTheme()).toEqual(DEFAULT_THEME);

    const updated = await brand.putStyles(
      ':root { --color-primary: #492f24; }',
    );
    expect(updated.styles).toMatch(/^\/brand\/styles\.css\?v=/);
    expect(
      await readFile(
        join(dataDir, 'public', 'brand', 'styles.css'),
        'utf8',
      ),
    ).toContain('#492f24');
    expect((await brand.getTheme())['--color-primary']).toBe(
      '#492f24',
    );

    await brand.deleteStyles();
    expect(await brand.getStyles()).toBeNull();
    expect((await brand.get()).styles).toBeNull();
  });

  it('rejects inaccessible or unsafe styles', async () => {
    await expect(
      store().putStyles(':root { --color-primary: #eeeeee; }'),
    ).rejects.toMatchObject({ statusCode: 400 });
    await expect(
      store().putStyles('body { background: url(x) }'),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('reports unavailable storage without a public dir', async () => {
    const brand = store(null);
    expect(await brand.getStyles()).toBeNull();
    await expect(
      brand.putStyles(':root { --color-primary: #492f24; }'),
    ).rejects.toMatchObject({ statusCode: 503 });
  });
});
