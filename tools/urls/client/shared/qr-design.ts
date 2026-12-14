import {
  normalizeHexColor,
  QR_DEFAULTS,
  type QrEcc,
} from '@urls/shared';

/** What the designer form edits; numbers are null while blank. */
export interface QrDesign {
  bg: string;
  ecc: QrEcc;
  fg: string;
  format: QrFormat;
  margin: null | number;
  scale: null | number;
}

export type QrFormat = 'png' | 'svg';

/** A design with invalid entries already replaced by defaults. */
export interface QrRenderOptions {
  bg: string;
  ecc: QrEcc;
  fg: string;
  margin: number;
  scale: null | number;
}

export const INITIAL_QR_DESIGN: QrDesign = {
  bg: QR_DEFAULTS.bg,
  ecc: QR_DEFAULTS.ecc,
  fg: QR_DEFAULTS.fg,
  format: 'svg',
  margin: QR_DEFAULTS.margin,
  scale: null,
};

/**
 * Path of a rendered QR image. Only non-default options go in the
 * query string, so default codes share one cacheable URL. The public
 * host serves images at `/<slug>.qr.*`; the API under `/api/qr`.
 */
export function qrImagePath(
  slug: string,
  format: QrFormat,
  options: QrRenderOptions,
  { download = false, publicHost = false } = {},
): string {
  const params = new URLSearchParams();
  const fg = normalizeHexColor(options.fg);
  const bg = normalizeHexColor(options.bg);
  if (fg && fg !== QR_DEFAULTS.fg) {
    params.set('fg', fg);
  }
  if (bg && bg !== QR_DEFAULTS.bg) {
    params.set('bg', bg);
  }
  if (options.ecc !== QR_DEFAULTS.ecc) {
    params.set('ecc', options.ecc);
  }
  if (options.margin !== QR_DEFAULTS.margin) {
    params.set('margin', String(options.margin));
  }
  if (options.scale !== null) {
    params.set('scale', String(options.scale));
  }
  if (download) {
    params.set('dl', '1');
  }
  const query = params.size ? `?${params}` : '';
  const prefix = publicHost ? '' : '/api/qr';
  return `${prefix}/${encodeURIComponent(slug)}.qr.${format}${query}`;
}
