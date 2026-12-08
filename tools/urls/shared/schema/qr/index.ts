import {
  contrastRatio,
  parseHexColor,
  relativeLuminance,
} from '@uwacwy/ui/contrast';
import * as z from 'zod';

export const QR_ECC_LEVELS = ['L', 'M', 'Q', 'H'] as const;
export type QrEcc = (typeof QR_ECC_LEVELS)[number];

/** Black on white, a 4-module quiet zone, and medium error correction. */
export const QR_DEFAULTS = {
  bg: '#ffffff',
  ecc: 'M' as QrEcc,
  fg: '#000000',
  margin: 4,
  scale: 4,
  size: 512,
} as const;

export const QR_MIN_MARGIN = 0;
export const QR_MAX_MARGIN = 16;
/** Pixels per module, when set explicitly instead of fitting `size`. */
export const QR_MIN_SCALE = 1;
export const QR_MAX_SCALE = 10;
export const QR_MIN_SIZE = 128;
export const QR_MAX_SIZE = 2048;

const HEX_COLOR = /^#?(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** `fff`, `#fff`, `FFFFFF` and `#ffffff` become `#rrggbb`. */
export function normalizeHexColor(value: string): null | string {
  const trimmed = value.trim();
  if (!HEX_COLOR.test(trimmed)) {
    return null;
  }
  const digits = trimmed.replace(/^#/, '').toLowerCase();
  const full =
    digits.length === 3 ? digits.replace(/./g, '$&$&') : digits;
  return `#${full}`;
}

/** Treats a blank parameter as absent instead of coercing it to zero. */
const blankAsUndefined = (value: unknown) =>
  typeof value === 'string' && value.trim() === ''
    ? undefined
    : value;

const colorParam = z.string().transform((value, ctx) => {
  const color = normalizeHexColor(value);
  if (!color) {
    ctx.addIssue({
      code: 'custom',
      message: 'Use a hex color such as 0044b5 or #0044b5.',
    });
    return z.NEVER;
  }
  return color;
});

/** Query parameters accepted by `/:slug.qr.svg` and `/:slug.qr.png`. */
export const qrQuerySchema = z.object({
  bg: colorParam.default(QR_DEFAULTS.bg),
  // `1` asks the browser to download instead of display.
  dl: z.enum(['0', '1']).optional(),
  ecc: z
    .string()
    .transform((v) => v.toUpperCase())
    .pipe(z.enum(QR_ECC_LEVELS))
    .default(QR_DEFAULTS.ecc),
  fg: colorParam.default(QR_DEFAULTS.fg),
  margin: z.preprocess(
    blankAsUndefined,
    z.coerce
      .number()
      .int()
      .transform((v) =>
        Math.min(QR_MAX_MARGIN, Math.max(QR_MIN_MARGIN, v)),
      )
      .default(QR_DEFAULTS.margin),
  ),
  // Overrides `size`: the image is exactly this many pixels per module.
  scale: z.preprocess(
    blankAsUndefined,
    z.coerce
      .number()
      .int()
      .transform((v) =>
        Math.min(QR_MAX_SCALE, Math.max(QR_MIN_SCALE, v)),
      )
      .optional(),
  ),
  size: z.coerce
    .number()
    .int()
    .transform((v) =>
      Math.min(QR_MAX_SIZE, Math.max(QR_MIN_SIZE, v)),
    )
    .default(QR_DEFAULTS.size),
});
export type QrOptions = z.output<typeof qrQuerySchema>;

export interface ScanAssessment {
  /** WCAG contrast ratio between the two colors, or null if invalid. */
  ratio: null | number;
  risk: ScanRisk;
  /** Plain-language findings for the person designing the code. */
  warnings: string[];
}

export type ScanRisk = 'good' | 'poor' | 'warning';

/** Contrast at or above this reads reliably on most devices. */
export const GOOD_CONTRAST = 7;
/** Below this, many phones will fail to scan the code. */
export const POOR_CONTRAST = 4;

/**
 * Scannability of a color pair. Scanners expect dark modules on a light
 * background, so a high-contrast but inverted pair is still flagged.
 */
export function assessScanRisk(
  fg: string,
  bg: string,
): ScanAssessment {
  const ratio = contrastRatio(fg, bg);
  const fgRgb = parseHexColor(fg);
  const bgRgb = parseHexColor(bg);
  if (ratio === null || !fgRgb || !bgRgb) {
    return {
      ratio: null,
      risk: 'poor',
      warnings: [
        'Enter both colors as hex values like #000000.',
      ],
    };
  }
  const warnings: string[] = [];
  let risk: ScanRisk = 'good';
  if (ratio < POOR_CONTRAST) {
    risk = 'poor';
    warnings.push(
      `Contrast is ${ratio.toFixed(1)}:1. Many phones will not scan this code. Aim for at least ${String(GOOD_CONTRAST)}:1.`,
    );
  } else if (ratio < GOOD_CONTRAST) {
    risk = 'warning';
    warnings.push(
      `Contrast is ${ratio.toFixed(1)}:1. It may not scan in dim light or on older phones. Aim for at least ${String(GOOD_CONTRAST)}:1.`,
    );
  }
  if (relativeLuminance(fgRgb) > relativeLuminance(bgRgb)) {
    if (risk === 'good') {
      risk = 'warning';
    }
    warnings.push(
      'The code is lighter than its background. Some scanners cannot read inverted codes; use dark modules on a light background.',
    );
  }
  return { ratio, risk, warnings };
}

/** The address a QR code encodes: the `/qr/` form attributes scans. */
export function qrTargetUrl(shortBaseUrl: string, slug: string) {
  return `${shortBaseUrl.replace(/\/+$/, '')}/qr/${slug}`;
}
