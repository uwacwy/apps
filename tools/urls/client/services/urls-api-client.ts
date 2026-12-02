import type { ZodType } from 'zod';

import { HttpClient } from '@angular/common/http';
import { inject, Service } from '@angular/core';
import {
  type CreateLink,
  type LinkListQuery,
  linkListSchema,
  linkSchema,
  linkStatsSchema,
  slugAvailabilitySchema,
  type UpdateLink,
} from '@urls/shared';
import { map } from 'rxjs';

@Service()
export class UrlsApiClient {
  private readonly http = inject(HttpClient);

  checkSlug(slug: string, excludeId?: number) {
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

  deleteLink(id: number) {
    return this.http.delete<unknown>(`/api/links/${String(id)}`);
  }

  getLink(id: number) {
    return this.get(`/api/links/${String(id)}`, linkSchema);
  }

  getStats(id: number, days: number) {
    return this.get(
      `/api/links/${String(id)}/stats`,
      linkStatsSchema,
      {
        days: String(days),
      },
    );
  }

  listLinks(query: Partial<LinkListQuery>) {
    const params: Record<string, string> = {};
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== '') {
        params[key] = String(value);
      }
    }
    return this.get('/api/links', linkListSchema, params);
  }

  updateLink(id: number, input: UpdateLink) {
    return this.http
      .patch<unknown>(`/api/links/${String(id)}`, input)
      .pipe(map((body) => linkSchema.parse(body)));
  }

  private get<T>(
    url: string,
    schema: ZodType<T>,
    params?: Record<string, string>,
  ) {
    return this.http
      .get<unknown>(url, params ? { params } : {})
      .pipe(map((body) => schema.parse(body)));
  }
}
