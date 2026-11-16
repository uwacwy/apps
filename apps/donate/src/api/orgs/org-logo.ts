import type { LogoAsset } from '@donate/shared/org';

import { readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';

import { writeFileAtomic } from '../data-dir';

export const MAX_LOGO_BYTES = 5 * 1024 * 1024;
/** Stored at 2× the largest display size for high-density screens. */
const MAX_WIDTH = 960;
const MAX_HEIGHT = 320;

const FORMATS = {
  gif: { ext: 'gif', type: 'image/gif' },
  jpeg: { ext: 'jpg', type: 'image/jpeg' },
  png: { ext: 'png', type: 'image/png' },
  // WebP uploads are stored as PNG so a non-WebP fallback always exists.
  webp: { ext: 'png', type: 'image/png' },
} as const;

export type LogoType = LogoAsset['type'];
type SupportedFormat = keyof typeof FORMATS;

const LOGO_FILE = /^logo\.(png|jpg|gif|webp)$/;

export interface LogoFileInfo {
  ext: ProcessedLogo['ext'];
  height: number;
  type: LogoType;
  version: string;
  width: number;
}

export interface ProcessedLogo {
  ext: 'gif' | 'jpg' | 'png';
  height: number;
  type: LogoType;
  width: number;
}

export class LogoValidationError extends Error {}

/**
 * Normalizes an uploaded logo: verifies the real format, strips metadata,
 * flattens animation to the first frame, resizes to fit and writes
 * `logo.<ext>` plus a `logo.webp` variant into `orgDir`.
 */
export async function processLogo(
  input: Buffer,
  orgDir: string,
): Promise<ProcessedLogo> {
  if (input.byteLength > MAX_LOGO_BYTES) {
    throw new LogoValidationError('Logo must be at most 5 MB.');
  }
  let format: string | undefined;
  try {
    ({ format } = await sharp(input).metadata());
  } catch {
    throw new LogoValidationError(
      'File is not a readable image.',
    );
  }
  if (!format || !(format in FORMATS)) {
    throw new LogoValidationError(
      'Logo must be a PNG, JPEG, GIF or WebP image.',
    );
  }
  const target = FORMATS[format as SupportedFormat];

  const base = sharp(input, { pages: 1 }).rotate().resize({
    fit: 'inside',
    height: MAX_HEIGHT,
    width: MAX_WIDTH,
    withoutEnlargement: true,
  });

  const primary = await (
    target.ext === 'jpg'
      ? base.clone().jpeg({ mozjpeg: true, quality: 85 })
      : target.ext === 'gif'
        ? base.clone().gif()
        : base.clone().png({ compressionLevel: 9 })
  ).toBuffer({ resolveWithObject: true });
  const webp = await base
    .clone()
    .webp({ quality: 90 })
    .toBuffer();

  await removeLogo(orgDir);
  await writeFileAtomic(
    join(orgDir, `logo.${target.ext}`),
    primary.data,
  );
  await writeFileAtomic(join(orgDir, 'logo.webp'), webp);

  return {
    ext: target.ext,
    height: primary.info.height,
    type: target.type,
    width: primary.info.width,
  };
}

export async function removeLogo(orgDir: string): Promise<void> {
  let entries: string[];
  try {
    entries = await readdir(orgDir);
  } catch {
    return;
  }
  await Promise.all(
    entries
      .filter((name) => LOGO_FILE.test(name))
      .map((name) => rm(join(orgDir, name), { force: true })),
  );
}

const metadataCache = new Map<
  string,
  { info: LogoFileInfo; version: string }
>();

/** Finds the current logo in `orgDir`, if any. */
export async function readLogoInfo(
  orgDir: string,
): Promise<LogoFileInfo | null> {
  for (const ext of ['png', 'jpg', 'gif'] as const) {
    const path = join(orgDir, `logo.${ext}`);
    let version: string;
    try {
      const info = await stat(path);
      if (!info.isFile()) continue;
      version = `${String(Math.trunc(info.mtimeMs))}-${String(info.size)}`;
    } catch {
      continue;
    }
    const cached = metadataCache.get(path);
    if (cached?.version === version) {
      return cached.info;
    }
    const meta = await sharp(path).metadata();
    const result: LogoFileInfo = {
      ext,
      height: meta.height,
      type:
        ext === 'jpg'
          ? 'image/jpeg'
          : ext === 'gif'
            ? 'image/gif'
            : 'image/png',
      version,
      width: meta.width,
    };
    metadataCache.set(path, { info: result, version });
    return result;
  }
  return null;
}
