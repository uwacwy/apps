import {
  type BrandConfig,
  brandConfigSchema,
  type PublicBrand,
} from '@donate/shared/brand';
import { readFile, stat } from 'node:fs/promises';
import { join } from 'node:path';

import { renderMarkdown } from '../content/markdown';
import { writeFileAtomic } from '../data-dir';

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
  get(): Promise<PublicBrand>;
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

  return {
    async get() {
      const stylesPath = options.publicDir
        ? join(options.publicDir, 'brand', 'styles.css')
        : null;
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
  };
}
