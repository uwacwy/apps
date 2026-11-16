import { mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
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
  orgPublicDir,
  preparePublicDir,
  safeJoin,
} from './data-dir';

describe('preparePublicDir', () => {
  let dataDir: string;

  beforeEach(async () => {
    dataDir = await mkdtemp(join(tmpdir(), 'donate-data-'));
  });
  afterEach(async () => {
    await rm(dataDir, { force: true, recursive: true });
  });

  it('creates the directory when missing', async () => {
    const result = await preparePublicDir(dataDir);
    expect(result.status).toBe('created');
    expect((await stat(result.path)).isDirectory()).toBe(true);
  });

  it('uses an existing directory', async () => {
    await preparePublicDir(dataDir);
    expect((await preparePublicDir(dataDir)).status).toBe(
      'existing',
    );
  });

  it('ignores a file in place of the directory', async () => {
    await writeFile(join(dataDir, 'public'), 'not a directory');
    const result = await preparePublicDir(dataDir);
    expect(result.status).toBe('ignored');
    expect((await stat(result.path)).isFile()).toBe(true);
  });
});

describe('safeJoin', () => {
  it('rejects paths that escape the root', () => {
    expect(() =>
      safeJoin('/data/public', '../app.json'),
    ).toThrow();
    expect(() =>
      orgPublicDir('/data/public', '../../etc'),
    ).toThrow();
  });

  it('joins paths inside the root', () => {
    expect(safeJoin('/data/public', 'orgs', 'uwyo')).toBe(
      '/data/public/orgs/uwyo',
    );
  });
});
