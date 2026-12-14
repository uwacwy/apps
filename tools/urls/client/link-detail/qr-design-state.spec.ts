import { TestBed } from '@angular/core/testing';
import { QR_DEFAULTS } from '@urls/shared';

import { QrDesignState } from './qr-design-state';

describe('QrDesignState', () => {
  let qr: QrDesignState;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [QrDesignState],
    });
    qr = TestBed.inject(QrDesignState);
  });

  it('renders with defaults while margin or scale are invalid', () => {
    qr.form.margin().value.set(99);
    qr.form.scale().value.set(2.5);
    expect(qr.options().margin).toBe(QR_DEFAULTS.margin);
    expect(qr.options().scale).toBeNull();
    expect(qr.path('promo', 'png')).toBe('/api/qr/promo.qr.png');
  });

  it('uses valid margin and scale in image paths', () => {
    qr.setMargin(0);
    qr.form.scale().value.set(4);
    expect(qr.path('promo', 'png')).toBe(
      '/api/qr/promo.qr.png?margin=0&scale=4',
    );
  });

  it('resets colors and error correction but keeps sizing', () => {
    qr.form.fg().value.set('#123456');
    qr.form.ecc().value.set('H');
    qr.setMargin(2);
    qr.resetColors();
    expect(qr.options()).toMatchObject({
      ecc: QR_DEFAULTS.ecc,
      fg: QR_DEFAULTS.fg,
      margin: 2,
    });
  });
});
