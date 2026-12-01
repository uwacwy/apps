import { HttpErrorResponse } from '@angular/common/http';
import { apiErrorSchema } from '@donate/shared/api';

/**
 * A user-presentable message for a failed API call. Server messages
 * are written for end users; anything else gets a localized default.
 */
export function apiErrorMessage(error: unknown): string {
  const http = httpError(error);
  if (http) {
    if (http.status === 0) {
      return $localize`:@@apiErrorNetwork:We couldn't reach the server. Check your connection and try again.`;
    }
    const body = apiErrorSchema.safeParse(http.error);
    if (body.success && http.status !== 500) {
      return body.data.message;
    }
  }
  return $localize`:@@apiErrorGeneric:Something went wrong. Try again in a moment.`;
}

/** HTTP status of a failed request, or null for non-HTTP errors. */
export function apiErrorStatus(error: unknown): null | number {
  return httpError(error)?.status ?? null;
}

// `resource()` wraps non-Error rejections in an Error with `cause`.
function httpError(error: unknown): HttpErrorResponse | null {
  if (error instanceof HttpErrorResponse) return error;
  if (
    error instanceof Error &&
    error.cause instanceof HttpErrorResponse
  ) {
    return error.cause;
  }
  return null;
}
