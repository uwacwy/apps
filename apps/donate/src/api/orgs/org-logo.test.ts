import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
} from 'vitest';

import {
  LogoValidationError,
  processLogo,
  readLogoInfo,
  removeLogo,
} from './org-logo';

const image = (
  width: number,
  height: number,
  format: 'png' | 'webp',
) =>
  sharp({
    create: {
      background: '#0044b5',
      channels: 3,
      height,
      width,
    },
  })
    .toFormat(format)
    .toBuffer();

describe('org logo processing', () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'donate-logo-'));
  });
  afterEach(async () => {
    await rm(dir, { force: true, recursive: true });
  });

  it('resizes into the bounding box and writes a webp copy', async () => {
    const result = await processLogo(
      await image(2000, 400, 'png'),
      dir,
    );
    expect(result.width).toBeLessThanOrEqual(960);
    expect(result.height).toBeLessThanOrEqual(320);
    expect((await readdir(dir)).sort()).toEqual([
      'logo.png',
      'logo.webp',
    ]);
    expect(await readLogoInfo(dir)).not.toBeNull();
  });

  it('stores webp uploads as png', async () => {
    const result = await processLogo(
      await image(100, 50, 'webp'),
      dir,
    );
    expect(result.type).toBe('image/png');
  });

  it('rejects files that are not images', async () => {
    await expect(
      processLogo(Buffer.from('hello, world'), dir),
    ).rejects.toBeInstanceOf(LogoValidationError);
  });

  it('sanitizes SVG logos and renders a PNG rendition', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="40" onload="alert(1)">' +
        '<script>alert(1)</script><rect width="120" height="40" fill="#0044b5"/></svg>',
    );
    const result = await processLogo(svg, dir);
    // Vector art is enlarged to fill the display box.
    expect(result).toEqual({
      ext: 'svg',
      height: 320,
      type: 'image/svg+xml',
      width: 960,
    });
    expect((await readdir(dir)).sort()).toEqual([
      'logo.png',
      'logo.svg',
    ]);
    const stored = await readFile(join(dir, 'logo.svg'), 'utf8');
    expect(stored).not.toMatch(/script|onload/);
    expect(stored).toContain('viewBox="0 0 120 40"');
    expect(await readLogoInfo(dir)).toMatchObject({
      ext: 'svg',
      height: 320,
      type: 'image/svg+xml',
      width: 960,
    });
  });

  it('replaces an SVG logo with a raster one', async () => {
    await processLogo(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>',
      ),
      dir,
    );
    await processLogo(await image(100, 50, 'png'), dir);
    expect((await readdir(dir)).sort()).toEqual([
      'logo.png',
      'logo.webp',
    ]);
    expect((await readLogoInfo(dir))?.ext).toBe('png');
  });

  it('rejects SVG with a DOCTYPE', async () => {
    await expect(
      processLogo(
        Buffer.from(
          '<?xml version="1.0"?><!DOCTYPE svg [<!ENTITY a "aaaa">]><svg xmlns="http://www.w3.org/2000/svg">&a;</svg>',
        ),
        dir,
      ),
    ).rejects.toThrow(/DOCTYPE/);
  });

  it('removes all logo variants', async () => {
    await processLogo(
      Buffer.from(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"/>',
      ),
      dir,
    );
    await removeLogo(dir);
    expect(await readdir(dir)).toEqual([]);
    await processLogo(await image(100, 50, 'png'), dir);
    await removeLogo(dir);
    expect(await readdir(dir)).toEqual([]);
  });
});
