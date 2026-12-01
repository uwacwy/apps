import type { BrandSettings } from '@donate/shared/admin';

import {
  type BrandConfig,
  brandConfigSchema,
  type PublicBrand,
} from '@donate/shared/brand';
import { DEFAULT_THEME } from '@donate/shared/theme';
import { readFile, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { renderMarkdown } from '../content/markdown';
import { writeFileAtomic } from '../data-dir';
import { badRequest, unavailable } from '../http-error';
import {
  readThemeOverrides,
  StylesValidationError,
  type ThemeTokens,
  validateThemeStyles,
} from '../orgs/org-styles';

/** Generic, operator-neutral defaults used until app.json is edited. */
export const DEFAULT_BRAND: BrandConfig = {
  name: 'Workplace Giving',
  seo: {
    description:
      'Give to your community through convenient payroll deduction.',
  },
};

/** BRAND_* environment variables that override app.json values. */
const ENV_OVERRIDES = {
  BRAND_HOMEPAGE_URL: 'homepageUrl',
  BRAND_LEGAL_NAME: 'legalName',
  BRAND_NAME: 'name',
  BRAND_PRIVACY_URL: 'privacyUrl',
  BRAND_SHORT_NAME: 'shortName',
  BRAND_SITE_URL: 'siteUrl',
  BRAND_SUPPORT_EMAIL: 'supportEmail',
  BRAND_SUPPORT_PHONE: 'supportPhone',
  BRAND_TAX_ID: 'taxId',
  BRAND_TERMS_URL: 'termsUrl',
} as const satisfies Record<string, keyof BrandConfig>;

export interface BrandStore {
  /** Removes the platform theme stylesheet, if any. */
  deleteStyles(): Promise<void>;
  get(): Promise<PublicBrand>;
  /** `app.json` as stored, plus keys locked by BRAND_* env vars. */
  getSettings(): Promise<BrandSettings>;
  /** The platform theme stylesheet, or null when none is set. */
  getStyles(): Promise<null | string>;
  /** Default tokens merged with the platform theme overrides. */
  getTheme(): Promise<ThemeTokens>;
  /** Replaces `app.json`; env-locked keys keep their file values. */
  putConfig(config: BrandConfig): Promise<BrandSettings>;
  /** Validates and stores the platform theme stylesheet. */
  putStyles(css: string): Promise<PublicBrand>;
}

export function applyEnvOverrides(
  config: BrandConfig,
  env: NodeJS.ProcessEnv,
): BrandConfig {
  const merged: Record<string, unknown> = {
    ...config,
    seo: { ...config.seo },
  };
  for (const [variable, key] of Object.entries(ENV_OVERRIDES)) {
    const value = env[variable]?.trim();
    if (value) {
      merged[key] = value;
    }
  }
  const seo = merged['seo'] as Record<string, unknown>;
  if (env['BRAND_SEO_TITLE']?.trim()) {
    seo['title'] = env['BRAND_SEO_TITLE'].trim();
  }
  if (env['BRAND_SEO_DESCRIPTION']?.trim()) {
    seo['description'] = env['BRAND_SEO_DESCRIPTION'].trim();
  }
  return brandConfigSchema.parse(merged);
}

/**
 * Reads `${dataDir}/app.json` (creating it from defaults on first use),
 * applies env overrides and caches the result until the file changes.
 */
export function createBrandStore(options: {
  dataDir: string;
  env?: NodeJS.ProcessEnv;
  publicDir: null | string;
}): BrandStore {
  const file = join(options.dataDir, 'app.json');
  const env = options.env ?? process.env;
  let cache: undefined | { key: string; value: PublicBrand };
  const stylesPath = options.publicDir
    ? join(options.publicDir, 'brand', 'styles.css')
    : null;

  function requireStylesPath(): string {
    if (!stylesPath) {
      throw unavailable(
        'Asset storage is unavailable: DATA_DIR/public is not a directory.',
      );
    }
    return stylesPath;
  }

  async function readStyles(): Promise<null | string> {
    if (!stylesPath) {
      return null;
    }
    try {
      return await readFile(stylesPath, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        return null;
      }
      throw error;
    }
  }

  async function fileVersion(
    path: string,
  ): Promise<null | string> {
    try {
      const info = await stat(path);
      return info.isFile()
        ? `${String(info.mtimeMs)}:${String(info.size)}`
        : null;
    } catch {
      return null;
    }
  }

  async function readConfig(): Promise<BrandConfig> {
    try {
      return brandConfigSchema.parse(
        JSON.parse(await readFile(file, 'utf8')),
      );
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        await writeFileAtomic(
          file,
          `${JSON.stringify(DEFAULT_BRAND, null, 2)}\n`,
        );
        return DEFAULT_BRAND;
      }
      throw new Error(`Invalid ${file}`, { cause: error });
    }
  }

  const store: BrandStore = {
    async deleteStyles() {
      await rm(requireStylesPath(), { force: true });
      cache = undefined;
    },

    async get() {
      const [configVersion, stylesVersion] = await Promise.all([
        fileVersion(file),
        stylesPath ? fileVersion(stylesPath) : null,
      ]);
      const key = `${String(configVersion)}|${String(stylesVersion)}`;
      if (cache?.key === key) {
        return cache.value;
      }

      const config = applyEnvOverrides(await readConfig(), env);
      const { footerMarkdown, ...rest } = config;
      const value: PublicBrand = {
        ...rest,
        footerHtml: footerMarkdown
          ? renderMarkdown(footerMarkdown)
          : null,
        shortName: config.shortName ?? config.name,
        styles: stylesVersion
          ? `/brand/styles.css?v=${encodeURIComponent(stylesVersion)}`
          : null,
      };
      cache = { key, value };
      return value;
    },

    async getSettings() {
      return {
        config: await readConfig(),
        locked: lockedKeys(env),
      };
    },

    getStyles: readStyles,

    async getTheme() {
      return {
        ...DEFAULT_THEME,
        ...readThemeOverrides(await readStyles()),
      };
    },

    async putConfig(config) {
      const current = await readConfig();
      const next: Record<string, unknown> = {
        ...brandConfigSchema.parse(config),
      };
      const seo = { ...(next['seo'] as BrandConfig['seo']) };
      for (const key of lockedKeys(env)) {
        if (key.startsWith('seo.')) {
          const name = key.slice(4) as keyof BrandConfig['seo'];
          seo[name] = current.seo[name];
        } else {
          next[key] = current[key as keyof BrandConfig];
        }
      }
      next['seo'] = seo;
      const value = brandConfigSchema.parse(
        JSON.parse(JSON.stringify(next)),
      );
      await writeFileAtomic(
        file,
        `${JSON.stringify(value, null, 2)}\n`,
      );
      cache = undefined;
      return { config: value, locked: lockedKeys(env) };
    },

    async putStyles(css) {
      const path = requireStylesPath();
      let clean: string;
      try {
        clean = validateThemeStyles(css);
      } catch (error) {
        if (error instanceof StylesValidationError) {
          throw badRequest(error.message);
        }
        throw error;
      }
      await writeFileAtomic(path, clean);
      cache = undefined;
      return store.get();
    },
  };
  return store;
}

/** Dotted brand keys overridden by the environment. */
export function lockedKeys(env: NodeJS.ProcessEnv): string[] {
  const keys: string[] = Object.entries(ENV_OVERRIDES)
    .filter(([variable]) => env[variable]?.trim())
    .map(([, key]) => key);
  if (env['BRAND_SEO_TITLE']?.trim()) keys.push('seo.title');
  if (env['BRAND_SEO_DESCRIPTION']?.trim()) {
    keys.push('seo.description');
  }
  return keys.sort();
}
