import { slugSchema } from '@donate/shared/org';
import { randomUUID } from 'node:crypto';
import {
  mkdir,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import {
  dirname,
  join,
  relative,
  resolve,
  sep,
} from 'node:path';

export type PublicDirStatus =
  | { path: string; reason: string; status: 'ignored' }
  | { path: string; status: 'created' | 'existing' };

/** `${publicDir}/orgs/<slug>`; the slug is re-validated defensively. */
export function orgPublicDir(
  publicDir: string,
  slug: string,
): string {
  return safeJoin(publicDir, 'orgs', slugSchema.parse(slug));
}

/**
 * Ensures `${dataDir}/public` is usable as a static root.
 * - exists and is a directory → served
 * - exists but is not a directory → ignored (never replaced)
 * - missing → created, then served
 */
export async function preparePublicDir(
  dataDir: string,
): Promise<PublicDirStatus> {
  const path = join(dataDir, 'public');
  try {
    const info = await stat(path);
    return info.isDirectory()
      ? { path, status: 'existing' }
      : {
          path,
          reason: 'exists but is not a directory',
          status: 'ignored',
        };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
      throw error;
    }
  }
  await mkdir(path, { recursive: true });
  return { path, status: 'created' };
}

/** Resolves `segments` under `root`, refusing anything that escapes it. */
export function safeJoin(
  root: string,
  ...segments: string[]
): string {
  const base = resolve(root);
  const target = resolve(base, ...segments);
  const rel = relative(base, target);
  if (
    rel === '' ||
    rel.startsWith('..') ||
    rel.includes(`..${sep}`)
  ) {
    throw new Error(`Path escapes data directory: ${target}`);
  }
  return target;
}

/** Writes via a temp file + rename so readers never see partial files. */
export async function writeFileAtomic(
  path: string,
  data: string | Uint8Array,
): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temp = `${path}.${randomUUID()}.tmp`;
  try {
    await writeFile(temp, data);
    await rename(temp, path);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}
