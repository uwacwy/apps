import type { ResolveFn } from '@angular/router';

import { HttpErrorResponse } from '@angular/common/http';
import { inject, LOCALE_ID, TransferState } from '@angular/core';
import { type OrgLanding } from '@donate/shared/org';
import { firstValueFrom } from 'rxjs';

import { ApiClient } from '../../api/api-client';
import {
  injectSsrContext,
  transferData,
} from '../../core/ssr-data';

/** Resolves the published landing page, or null when not found. */
export const orgLandingResolver: ResolveFn<null | OrgLanding> = (
  route,
) => {
  const slug = (route.paramMap.get('slug') ?? '').toLowerCase();
  const locale = inject(LOCALE_ID);
  const api = inject(ApiClient);
  return transferData<null | OrgLanding>(
    `org-landing:${slug}:${locale}`,
    (ctx) => ctx.getOrgLanding(slug),
    async () => {
      try {
        return await firstValueFrom(
          api.getOrgLanding(slug, locale),
        );
      } catch (error: unknown) {
        if (
          error instanceof HttpErrorResponse &&
          (error.status === 404 || error.status === 400)
        ) {
          return null;
        }
        throw error;
      }
    },
    { ctx: injectSsrContext(), state: inject(TransferState) },
  );
};
