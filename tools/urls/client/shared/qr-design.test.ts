import { QR_DEFAULTS } from '@urls/shared';
import { describe, expect, it } from 'vitest';

import { qrImagePath, type QrRenderOptions } from './qr-design';

const defaults: QrRenderOptions = {
  bg: QR_DEFAULTS.bg,
  ecc: QR_DEFAULTS.ecc,
  fg: QR_DEFAULTS.fg,
  margin: QR_DEFAULTS.margin,
  scale: null,
};

describe('qrImagePath', () => {
  it('omits default options so default codes share a URL', () => {
    expect(qrImagePath('promo', 'svg', defaults)).toBe(
      '/api/qr/promo.qr.svg',
    );
  });

  it('adds only the options that differ from the defaults', () => {
    expect(
      qrImagePath(
        'a b',
        'png',
        {
          ...defaults,
          ecc: 'H',
          fg: '#FF0000',
          margin: 0,
          scale: 3,
        },
        { download: true, publicHost: true },
      ),
    ).toBe(
      '/a%20b.qr.png?fg=%23ff0000&ecc=H&margin=0&scale=3&dl=1',
    );
  });

  it('skips colors that are not valid hex', () => {
    expect(
      qrImagePath('x', 'svg', { ...defaults, bg: 'nope' }),
    ).toBe('/api/qr/x.qr.svg');
  });
});
