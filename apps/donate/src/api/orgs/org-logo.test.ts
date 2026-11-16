import { mkdtemp, readdir, rm } from 'node:fs/promises';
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
      processLogo(Buffer.from('<svg onload="x()"/>'), dir),
    ).rejects.toBeInstanceOf(LogoValidationError);
  });

  it('removes all logo variants', async () => {
    await processLogo(await image(100, 50, 'png'), dir);
    await removeLogo(dir);
    expect(await readdir(dir)).toEqual([]);
  });
});
