import { isPlatformServer } from '@angular/common';
import {
  inject,
  Injectable,
  PLATFORM_ID,
  signal,
  TransferState,
} from '@angular/core';
import { type PublicBrand } from '@donate/shared/brand';
import { firstValueFrom } from 'rxjs';

import { ApiClient } from '../api/api-client';
import { HeadLinks } from './head-links';
import { injectSsrContext, transferData } from './ssr-data';

/** Used only when no server context exists (e.g. build-time route extraction). */
const FALLBACK_BRAND: PublicBrand = {
  footerHtml: null,
  name: 'Workplace Giving',
  seo: {},
  shortName: 'Workplace Giving',
  styles: null,
};

/** Operator brand (name, logo, links) configured in DATA_DIR/app.json. */
@Injectable({ providedIn: 'root' })
export class BrandService {
  readonly brand = signal<PublicBrand>(FALLBACK_BRAND);
  private readonly api = inject(ApiClient);
  private readonly ctx = injectSsrContext();
  private readonly headLinks = inject(HeadLinks);
  private readonly server = isPlatformServer(
    inject(PLATFORM_ID),
  );
  private readonly state = inject(TransferState);

  async load(): Promise<void> {
    // Server rendering without a request context only happens at build
    // time (route extraction); never call back into the API there.
    if (this.server && !this.ctx) return;
    try {
      const brand = await transferData(
        'brand',
        (ctx) => Promise.resolve(ctx.brand),
        () => firstValueFrom(this.api.getBrand()),
        { ctx: this.ctx, state: this.state },
      );
      this.brand.set(brand);
      this.headLinks.setStylesheet('brand', brand.styles);
    } catch (error: unknown) {
      console.error('Unable to load brand configuration', error);
    }
  }

  /** Refetches after an administrator changes the brand. */
  async reload(): Promise<void> {
    try {
      const brand = await firstValueFrom(this.api.getBrand());
      this.brand.set(brand);
      this.headLinks.setStylesheet('brand', brand.styles);
    } catch (error: unknown) {
      console.error(
        'Unable to reload brand configuration',
        error,
      );
    }
  }
}
