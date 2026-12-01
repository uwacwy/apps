import { effect, inject } from '@angular/core';
import { Router } from '@angular/router';

import { SeoService } from '../../core/seo.service';

/** Sets the document title for an admin page (never indexed). */
export function adminTitle(title: () => null | string): void {
  const seo = inject(SeoService);
  const router = inject(Router);
  effect(() => {
    const value = title();
    if (value) {
      seo.update({
        noindex: true,
        path: router.url,
        title: value,
      });
    }
  });
}

export const ORG_STATUS_LABELS = {
  archived: $localize`:@@orgStatusArchived:Archived`,
  draft: $localize`:@@orgStatusDraft:Draft`,
  published: $localize`:@@orgStatusPublished:Published`,
} as const;
