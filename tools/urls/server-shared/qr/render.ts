import type { QrOptions } from '@urls/shared';

import QRCode, { GeneratedQRCodeSegment } from 'qrcode';

const qr = (
  text: string,
  errorCorrectionLevel: QRCode.QRCodeErrorCorrectionLevel,
) => {
  return QRCode.create(text, {
    errorCorrectionLevel,
  });
};

const segments = (
  generatedSegments: GeneratedQRCodeSegment[],
): { data: Uint8Array }[] =>
  generatedSegments
    .map((s) => s.data)
    .map((strOrBuffer) => ({
      data:
        typeof strOrBuffer === 'string'
          ? Uint8Array.from(strOrBuffer)
          : strOrBuffer,
    }));

const qrToSvg = (qr: QRCode.QRCode, options: QrOptions) =>
  QRCode.toString(segments(qr.segments), {
    color: { dark: options.fg, light: options.bg },
    margin: options.margin,
    scale: options.scale,
    type: 'svg',
    width: qr.modules.size * (options.scale || 1),
  });

const qrToPng = (qr: QRCode.QRCode, options: QrOptions) =>
  QRCode.toBuffer(segments(qr.segments), {
    color: { dark: options.fg, light: options.bg },
    errorCorrectionLevel: options.ecc,
    margin: options.margin,
    scale: options.scale,
    type: 'png',
    width: qr.modules.size * (options.scale || 1),
  });

/** PNG at a whole number of pixels per module, so edges stay sharp. */
export function renderQrPng(
  text: string,
  options: QrOptions,
): Promise<Buffer> {
  return qrToPng(qr(text, options.ecc), options);
}

/**
 * Renders crisp, square-module SVG with an exact quiet zone. With
 * `scale`, its intrinsic size matches the PNG's pixel dimensions.
 */
export function renderQrSvg(
  text: string,
  options: QrOptions,
): Promise<string> {
  return qrToSvg(qr(text, options.ecc), options);
}
