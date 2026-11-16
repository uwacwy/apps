import { inject, RESPONSE_INIT } from '@angular/core';

/** Returns a setter for the SSR HTTP status (no-op in the browser). */
export function injectResponseStatus(): (
  status: number,
) => void {
  const init = inject(RESPONSE_INIT, { optional: true });
  return (status) => {
    if (init) init.status = status;
  };
}
