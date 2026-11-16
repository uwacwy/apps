import { Component, effect, inject } from '@angular/core';

import { BrandService } from '../../core/brand.service';
import { SeoService } from '../../core/seo.service';

@Component({
  selector: 'app-home',
  styleUrl: './home.scss',
  templateUrl: './home.html',
})
export class Home {
  protected readonly brand = inject(BrandService).brand;

  constructor() {
    const seo = inject(SeoService);
    effect(() => {
      const brand = this.brand();
      seo.update({
        description: brand.seo.description ?? null,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'NGO',
          name: brand.legalName ?? brand.name,
          ...(brand.homepageUrl
            ? { url: brand.homepageUrl }
            : {}),
        },
        path: '/',
        title: brand.seo.title ?? brand.name,
      });
    });
  }
}
