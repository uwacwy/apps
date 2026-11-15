import type { ZodType } from 'zod';

import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
  type HealthResponse,
  healthResponseSchema,
} from '@donate/shared/api';
import { map, type Observable } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);

  getHealth(): Observable<HealthResponse> {
    return this.get('/api/health', healthResponseSchema);
  }

  // Responses are validated at runtime against the shared schema.
  private get<T>(
    url: string,
    schema: ZodType<T>,
  ): Observable<T> {
    return this.http
      .get<unknown>(url)
      .pipe(map((body) => schema.parse(body)));
  }
}
