import type { QrOptions } from '@urls/shared';

import QRCode from 'qrcode';
import sharp from 'sharp';

/**
 * PNG at a whole number of pixels per module, so edges stay sharp.
 * The image is the closest multiple at or below `size`, never smaller
 * than one pixel per module.
 */
export function renderQrPng(
  text: string,
  options: QrOptions,
): Promise<Buffer> {
  const qr = QRCode.create(text, {
    errorCorrectionLevel: options.ecc,
  });
  const modules = qr.modules.size + options.margin * 2;
  const scale = Math.max(1, Math.floor(options.size / modules));
  return QRCode.toBuffer(text, {
    color: { dark: options.fg, light: options.bg },
    errorCorrectionLevel: options.ecc,
    margin: options.margin,
    scale,
    type: 'png',
  }).then((buffer) =>
    sharp(buffer).png({ compressionLevel: 9 }).toBuffer(),
  );
}

/** Renders crisp, square-module SVG with an exact quiet zone. */
export function renderQrSvg(
  text: string,
  options: QrOptions,
): Promise<string> {
  return QRCode.toString(text, {
    color: { dark: options.fg, light: options.bg },
    errorCorrectionLevel: options.ecc,
    margin: options.margin,
    type: 'svg',
    width: options.size,
  });
}
