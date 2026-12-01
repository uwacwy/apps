import { NgOptimizedImage } from '@angular/common';
import {
  Component,
  computed,
  effect,
  inject,
  input,
} from '@angular/core';
import {
  DomSanitizer,
  type SafeHtml,
} from '@angular/platform-browser';
import { type OrgLanding } from '@donate/shared/org';

import { BrandService } from '../../core/brand.service';
import { HeadLinks } from '../../core/head-links';
import { SeoService } from '../../core/seo.service';
import { SignInButton } from '../enroll/sign-in-button';
import { NotFound } from '../not-found/not-found';

@Component({
  host: { '[attr.lang]': 'landing()?.locale' },
  imports: [NgOptimizedImage, NotFound, SignInButton],
  selector: 'app-org-landing',
  styleUrl: './org-landing.scss',
  templateUrl: './org-landing.html',
})
export class OrgLandingPage {
  /** Bound from the route resolver (`withComponentInputBinding`). */
  readonly landing = input.required<null | OrgLanding>();
  protected readonly brand = inject(BrandService).brand;
  protected readonly logo = computed(
    () => this.landing()?.manifest.assets.logo ?? null,
  );
  private readonly sanitizer = inject(DomSanitizer);
  /**
   * Trusted because the API sanitizes the SVG to an allowlist and
   * scopes its ids and styles (`src/api/orgs/inline-svg.ts`).
   * Angular's HTML sanitizer would otherwise strip SVG entirely.
   */
  protected readonly logoSvg = computed((): null | SafeHtml => {
    const svg = this.landing()?.logoSvg;
    return svg
      ? this.sanitizer.bypassSecurityTrustHtml(svg)
      : null;
  });

  constructor() {
    const seo = inject(SeoService);
    const headLinks = inject(HeadLinks);
    effect((onCleanup) => {
      const landing = this.landing();
      headLinks.setStylesheet(
        'org',
        landing?.manifest.assets.styles ?? null,
      );
      onCleanup(() => {
        headLinks.setStylesheet('org', null);
      });
      if (!landing) return;
      const { manifest } = landing;
      const brand = this.brand();
      const title =
        landing.seo.title ??
        $localize`:@@orgLandingTitle:${manifest.name}:orgName: employee giving`;
      seo.update({
        description:
          landing.seo.description ??
          $localize`:@@orgLandingDescription:${manifest.name}:orgName: employees can give to ${brand.name}:brandName: through payroll deduction using their workplace sign-in.`,
        image: manifest.assets.logo?.raster ?? null,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'WebPage',
          about: {
            '@type': 'Organization',
            name: manifest.name,
          },
          name: title,
          publisher: {
            '@type': 'NGO',
            name: brand.legalName ?? brand.name,
          },
          url: seo.absoluteUrl(`/${manifest.slug}`),
        },
        path: `/${manifest.slug}`,
        title,
      });
    });
  }
}
