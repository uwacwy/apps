import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { authConfigSchema, meSchema } from '@tools/shared/auth';
import { map } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ApiClient {
  private readonly http = inject(HttpClient);

  getAuthConfig() {
    return this.http
      .get<unknown>('/api/auth/config')
      .pipe(map((body) => authConfigSchema.parse(body)));
  }

  getMe() {
    return this.http
      .get<unknown>('/api/me')
      .pipe(map((body) => meSchema.parse(body)));
  }
}
