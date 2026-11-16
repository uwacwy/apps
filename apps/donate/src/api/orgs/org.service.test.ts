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

  beforeAll(async () => {
    client = new PGlite();
    const db = drizzle(client, { schema });
    await migrate(db, { migrationsFolder });
    publicDir = await mkdtemp(join(tmpdir(), 'donate-public-'));
    // PGlite and node-postgres share drizzle's Postgres query builder.
    orgs = createOrgService({
      db: db as unknown as Database,
      publicDir,
    });
  });

  afterAll(async () => {
    await client.close();
    await rm(publicDir, { force: true, recursive: true });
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
      width: 120,
    });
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
