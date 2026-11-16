import { DOCUMENT } from '@angular/common';
import { inject, Injectable } from '@angular/core';

/** Manages `<link rel="stylesheet">` overrides in the document head. */
@Injectable({ providedIn: 'root' })
export class HeadLinks {
  private readonly document = inject(DOCUMENT);

  /** Sets (or removes, when `href` is null) the stylesheet for `id`. */
  setStylesheet(id: string, href: null | string): void {
    const selector = `link[data-theme="${id}"]`;
    let link =
      this.document.head.querySelector<HTMLLinkElement>(
        selector,
      );
    if (!href) {
      link?.remove();
      return;
    }
    if (!link) {
      link = this.document.createElement('link');
      link.rel = 'stylesheet';
      link.setAttribute('data-theme', id);
      // Runtime files: SSR critical-CSS inlining can't read them.
      link.setAttribute('data-beasties-skip', '');
      this.document.head.appendChild(link);
    }
    if (link.getAttribute('href') !== href) {
      link.setAttribute('href', href);
    }
  }
}
