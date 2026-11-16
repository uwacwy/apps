import { DOCUMENT } from '@angular/common';
import { inject, Injectable, REQUEST } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';

import { BrandService } from './brand.service';

export interface PageSeo {
  description?: null | string;
  /** Absolute or root-relative image for social cards. */
  image?: null | string;
  jsonLd?: null | Record<string, unknown>;
  /** Exclude the page from search engines. */
  noindex?: boolean;
  /** Root-relative canonical path, e.g. `/uwyo`. */
  path: string;
  /** Page title without the brand suffix. */
  title: string;
}

/** Title, meta description, canonical URL, Open Graph and JSON-LD. */
@Injectable({ providedIn: 'root' })
export class SeoService {
  private readonly brand = inject(BrandService).brand;
  private readonly document = inject(DOCUMENT);
  private readonly meta = inject(Meta);
  private readonly request = inject(REQUEST, { optional: true });
  private readonly title = inject(Title);

  absoluteUrl(path: string): string {
    if (/^https?:\/\//.test(path)) return path;
    return `${this.origin()}${path}`;
  }

  update(page: PageSeo): void {
    const brand = this.brand();
    const fullTitle =
      page.title === brand.name
        ? page.title
        : `${page.title} | ${brand.shortName}`;
    const description =
      page.description ?? brand.seo.description ?? null;
    const url = this.absoluteUrl(page.path);

    this.title.setTitle(fullTitle);
    this.setMeta('name', 'description', description);
    this.setMeta(
      'name',
      'robots',
      page.noindex ? 'noindex, nofollow' : null,
    );
    this.setMeta('property', 'og:title', fullTitle);
    this.setMeta('property', 'og:description', description);
    this.setMeta('property', 'og:type', 'website');
    this.setMeta('property', 'og:url', url);
    this.setMeta('property', 'og:site_name', brand.name);
    this.setMeta(
      'property',
      'og:image',
      page.image ? this.absoluteUrl(page.image) : null,
    );
    this.setMeta('name', 'twitter:card', 'summary');
    this.setCanonical(page.noindex ? null : url);
    this.setJsonLd(page.jsonLd ?? null);
  }

  private origin(): string {
    const configured = this.brand().siteUrl;
    if (configured) return configured.replace(/\/+$/, '');
    if (this.request) return new URL(this.request.url).origin;
    return this.document.location.origin;
  }

  private setCanonical(href: null | string): void {
    const head = this.document.head;
    let link = head.querySelector<HTMLLinkElement>(
      'link[rel="canonical"]',
    );
    if (!href) {
      link?.remove();
      return;
    }
    if (!link) {
      link = this.document.createElement('link');
      link.rel = 'canonical';
      head.appendChild(link);
    }
    link.href = href;
  }

  private setJsonLd(data: null | Record<string, unknown>): void {
    const head = this.document.head;
    let script = head.querySelector<HTMLScriptElement>(
      'script[type="application/ld+json"]',
    );
    if (!data) {
      script?.remove();
      return;
    }
    if (!script) {
      script = this.document.createElement('script');
      script.type = 'application/ld+json';
      head.appendChild(script);
    }
    // Escape "<" so content can never close the script element.
    script.textContent = JSON.stringify(data).replace(
      /</g,
      '\\u003c',
    );
  }

  private setMeta(
    attr: 'name' | 'property',
    key: string,
    content: null | string,
  ): void {
    const selector = `${attr}="${key}"`;
    if (content === null) {
      this.meta.removeTag(selector);
    } else {
      this.meta.updateTag({ [attr]: key, content }, selector);
    }
  }
}
