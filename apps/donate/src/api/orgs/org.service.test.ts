import { DEFAULT_THEME } from '@donate/shared/theme';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  afterAll,
  beforeAll,
  describe,
  expect,
  it,
} from 'vitest';

import type { Database } from '../db/client';

import * as schema from '../db/schema';
import { HttpError } from '../http-error';
import {
  createOrgService,
  type OrgService,
} from './org.service';

const migrationsFolder = fileURLToPath(
  new URL('../../../drizzle', import.meta.url),
);

describe('OrgService', () => {
  let client: PGlite;
  let publicDir: string;
  let orgs: OrgService;
  let baseTheme: Record<string, string> = { ...DEFAULT_THEME };

  beforeAll(async () => {
    client = new PGlite();
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder });
    publicDir = await mkdtemp(join(tmpdir(), 'donate-public-'));
    // PGlite and node-postgres share drizzle's Postgres query builder.
    orgs = createOrgService({
      baseTheme: () => Promise.resolve(baseTheme),
      db: db as unknown as Database,
      publicDir,
    });
  });

  afterAll(async () => {
    await client.close();
    await rm(publicDir, { force: true, recursive: true });
  });

  it('validates org colours against the platform theme', async () => {
    await orgs.create(
      { name: 'Base Theme Org', slug: 'base-theme' },
      'test',
    );
    const css = ':root { --color-text: #111111; }';
    baseTheme = {
      ...DEFAULT_THEME,
      '--color-surface': '#000000',
    };
    try {
      await expect(
        orgs.putStyles('base-theme', css, 'test'),
      ).rejects.toMatchObject({ statusCode: 400 });
    } finally {
      baseTheme = { ...DEFAULT_THEME };
    }
    await expect(
      orgs.putStyles('base-theme', css, 'test'),
    ).resolves.toMatchObject({ slug: 'base-theme' });
  });

  it('creates organizations as drafts with unique slugs', async () => {
    const org = await orgs.create(
      { name: 'University of Wyoming', slug: 'uwyo' },
      'test',
    );
    expect(org.status).toBe('draft');
    await expect(
      orgs.create({ name: 'Duplicate', slug: 'uwyo' }, 'test'),
    ).rejects.toMatchObject({ statusCode: 409 });
  });

  it('hides landing pages until published', async () => {
    await orgs.putContent(
      'uwyo',
      'en-US',
      {
        appealMarkdown: '# Give today',
        seoDescription: null,
        seoTitle: null,
      },
      'test',
    );
    expect(await orgs.getLanding('uwyo', 'en-US')).toBeNull();

    await orgs.update('uwyo', { status: 'published' }, 'test');
    const landing = await orgs.getLanding('uwyo', 'en-US');
    expect(landing?.manifest.name).toBe('University of Wyoming');
    expect(landing?.appealHtml).toContain('<h2>Give today</h2>');
    expect(await orgs.listPublished()).toHaveLength(1);
  });

  it('falls back to en-US content for other locales', async () => {
    const landing = await orgs.getLanding('uwyo', 'es-US');
    expect(landing?.locale).toBe('en-US');
  });

  it('treats an empty update as a no-op', async () => {
    const org = await orgs.update('uwyo', {}, 'test');
    expect(org.slug).toBe('uwyo');
  });

  it('reports logo and styles in the manifest', async () => {
    const png = await sharp({
      create: {
        background: '#ffffff',
        channels: 3,
        height: 40,
        width: 120,
      },
    })
      .png()
      .toBuffer();
    await orgs.putLogo(
      'uwyo',
      png,
      'University of Wyoming',
      'test',
    );
    await orgs.putStyles(
      'uwyo',
      ':root { --color-primary: #492f24; }',
      'test',
    );
    const manifest = await orgs.getPublishedManifest('uwyo');
    expect(manifest?.assets.logo).toMatchObject({
      alt: 'University of Wyoming',
      height: 40,
      includesName: false,
      width: 120,
    });

    const org = await orgs.update(
      'uwyo',
      { logoIncludesName: true },
      'test',
    );
    expect(org.logoIncludesName).toBe(true);
    const named = await orgs.getPublishedManifest('uwyo');
    expect(named?.assets.logo?.includesName).toBe(true);
    await orgs.update(
      'uwyo',
      { logoIncludesName: false },
      'test',
    );
    expect(manifest?.assets.styles).toMatch(
      /^\/orgs\/uwyo\/styles\.css\?v=/,
    );

    await orgs.deleteLogo('uwyo', 'test');
    await orgs.deleteStyles('uwyo', 'test');
    const cleared = await orgs.getPublishedManifest('uwyo');
    expect(cleared?.assets).toEqual({
      logo: null,
      styles: null,
    });
  });

  it('inlines SVG logos on the landing page only', async () => {
    await orgs.putLogo(
      'uwyo',
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 30 10"><path id="p" fill="currentColor" d="M0 0h30v10H0z"/></svg>',
      ),
      'University of Wyoming',
      'test',
    );
    const landing = await orgs.getLanding('uwyo', 'en-US');
    expect(landing?.logoSvg).toMatch(/^<svg[^>]*id="org-logo"/);
    expect(landing?.logoSvg).toContain('id="org-logo-p"');

    const png = await sharp({
      create: {
        background: '#ffffff',
        channels: 3,
        height: 10,
        width: 30,
      },
    })
      .png()
      .toBuffer();
    await orgs.putLogo('uwyo', png, 'UW', 'test');
    const raster = await orgs.getLanding('uwyo', 'en-US');
    expect(raster?.logoSvg).toBeNull();
    await orgs.deleteLogo('uwyo', 'test');
  });

  it('requires alt text for logos', async () => {
    await expect(
      orgs.putLogo('uwyo', Buffer.from(''), ' ', 'test'),
    ).rejects.toBeInstanceOf(HttpError);
  });

  it('returns 404 for unknown organizations', async () => {
    await expect(orgs.get('nope')).rejects.toMatchObject({
      statusCode: 404,
    });
  });
});
