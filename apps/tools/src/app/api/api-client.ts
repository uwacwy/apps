import type { ZodType } from 'zod';

import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  type AuthConfig,
  authConfigSchema,
  type Me,
  meSchema,
} from '@tools/shared/auth';
import {
  type CreateLink,
  type Link,
  type LinkList,
  type LinkListQuery,
  linkListSchema,
  linkSchema,
  type LinkStats,
  linkStatsSchema,
  type SlugAvailability,
  slugAvailabilitySchema,
  type UpdateLink,
} from '@tools/shared/links';
import { map, type Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);

  checkSlug(
    slug: string,
    excludeId?: number,
  ): Observable<SlugAvailability> {
    return this.get(
      '/api/links/slug-available',
      slugAvailabilitySchema,
      {
        slug,
        ...(excludeId === undefined
          ? {}
          : { exclude: String(excludeId) }),
      },
    );
  }

  createLink(
    input: Partial<CreateLink> & Pick<CreateLink, 'targetUrl'>,
  ) {
    return this.http
      .post<unknown>('/api/links', input)
      .pipe(map((body) => linkSchema.parse(body)));
  }

  deleteLink(id: number): Observable<unknown> {
    return this.http.delete(`/api/links/${id}`);
  }

  getAuthConfig(): Observable<AuthConfig> {
    return this.get('/api/auth/config', authConfigSchema);
  }

  getLink(id: number): Observable<Link> {
    return this.get(`/api/links/${id}`, linkSchema);
  }

  getMe(): Observable<Me> {
    return this.get('/api/me', meSchema);
  }

  getStats(id: number, days: number): Observable<LinkStats> {
    return this.get(`/api/links/${id}/stats`, linkStatsSchema, {
      days: String(days),
    });
  }

  listLinks(
    query: Partial<LinkListQuery>,
  ): Observable<LinkList> {
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') {
        params[key] = String(value);
      }
    }
    return this.get('/api/links', linkListSchema, params);
  }

  updateLink(id: number, input: UpdateLink): Observable<Link> {
    return this.http
      .patch<unknown>(`/api/links/${id}`, input)
      .pipe(map((body) => linkSchema.parse(body)));
  }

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
