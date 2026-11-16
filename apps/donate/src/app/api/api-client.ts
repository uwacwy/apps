import type { ZodType } from 'zod';

import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  type HealthResponse,
  healthResponseSchema,
} from '@donate/shared/api';
import {
  type PublicBrand,
  publicBrandSchema,
} from '@donate/shared/brand';
import {
  type OrgLanding,
  orgLandingSchema,
} from '@donate/shared/org';
import { map, type Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);

  getBrand(): Observable<PublicBrand> {
    return this.get('/api/brand', publicBrandSchema);
  }

  getHealth(): Observable<HealthResponse> {
    return this.get('/api/health', healthResponseSchema);
  }

  getOrgLanding(
    slug: string,
    locale: string,
  ): Observable<OrgLanding> {
    return this.get(
      `/api/orgs/${encodeURIComponent(slug)}/landing`,
      orgLandingSchema,
      { locale },
    );
  }

  // Responses are validated at runtime against the shared schema.
  private get<T>(
    url: string,
    schema: ZodType<T>,
    params?: Record<string, string>,
  ): Observable<T> {
    return this.http
      .get<unknown>(url, params ? { params } : {})
      .pipe(map((body) => schema.parse(body)));
  }
}
