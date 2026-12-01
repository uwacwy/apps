import {
  type HttpErrorResponse,
  type HttpInterceptorFn,
} from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';

import { AuthService } from './auth.service';

const PUBLIC_PATHS = new Set(['/api/auth/config']);

/**
 * Adds the service worker's placeholder bearer token to same-origin
 * API calls once signed in; the worker substitutes the real token.
 * Waiting on `accessToken()` lets an expiring token renew first.
 */
export const authInterceptor: HttpInterceptorFn = (
  req,
  next,
) => {
  if (
    !req.url.startsWith('/api/') ||
    PUBLIC_PATHS.has(req.url)
  ) {
    return next(req);
  }
  const auth = inject(AuthService);
  return from(auth.accessToken()).pipe(
    switchMap((token) => {
      const authed = token
        ? req.clone({
            setHeaders: { Authorization: `Bearer ${token}` },
          })
        : req;
      return next(authed).pipe(
        catchError((error: HttpErrorResponse) => {
          if (token && error.status === 401) {
            return from(auth.handleUnauthorized()).pipe(
              switchMap(() => throwError(() => error)),
            );
          }
          return throwError(() => error);
        }),
      );
    }),
  );
};
