import { qrQuerySchema } from '@urls/shared';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';

import { renderQrPng, renderQrSvg } from './render';

const TEXT = 'https://example.org/qr/demo';
const MODULES =
  QRCode.create(TEXT, { errorCorrectionLevel: 'M' }).modules
    .size +
  2 * 4;

describe('QR scale', () => {
  it('renders exactly `scale` pixels per module', async () => {
    const options = qrQuerySchema.parse({ scale: '3' });
    const png = await sharp(
      await renderQrPng(TEXT, options),
    ).metadata();
    expect(png.width).toBe(MODULES * 3);
    expect(await renderQrSvg(TEXT, options)).toContain(
      `width="${String(MODULES * 3)}"`,
    );
  });

  it('fits `size` when no scale is given', async () => {
    const options = qrQuerySchema.parse({});
    const png = await sharp(
      await renderQrPng(TEXT, options),
    ).metadata();
    expect(png.width).toBe(MODULES * Math.floor(512 / MODULES));
    expect(await renderQrSvg(TEXT, options)).toContain(
      'width="512"',
    );
  });
});
