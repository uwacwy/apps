import type { ZodType } from 'zod';

import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  type HealthResponse,
  healthResponseSchema,
} from '@donate/shared/api';
import {
  type AuthConfig,
  authConfigSchema,
  type EmployeeSession,
  employeeSessionSchema,
  type Me,
  meSchema,
  type OrgSignIn,
  orgSignInSchema,
} from '@donate/shared/auth';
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

  getAuthConfig(): Observable<AuthConfig> {
    return this.get('/api/auth/config', authConfigSchema);
  }

  getBrand(): Observable<PublicBrand> {
    return this.get('/api/brand', publicBrandSchema);
  }

  /** Requires an employee of `slug` to be signed in. */
  getEmployeeSession(slug: string): Observable<EmployeeSession> {
    return this.get(
      `${orgUrl(slug)}/employee/session`,
      employeeSessionSchema,
    );
  }

  getHealth(): Observable<HealthResponse> {
    return this.get('/api/health', healthResponseSchema);
  }

  /** Records the sign-in and returns what the user may manage. */
  getMe(): Observable<Me> {
    return this.get('/api/me', meSchema);
  }

  getOrgLanding(
    slug: string,
    locale: string,
  ): Observable<OrgLanding> {
    return this.get(
      `${orgUrl(slug)}/landing`,
      orgLandingSchema,
      { locale },
    );
  }

  getOrgSignIn(slug: string): Observable<OrgSignIn> {
    return this.get(`${orgUrl(slug)}/sign-in`, orgSignInSchema);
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

function orgUrl(slug: string): string {
  return `/api/orgs/${encodeURIComponent(slug)}`;
}
