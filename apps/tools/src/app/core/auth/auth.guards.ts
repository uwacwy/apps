import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';

import { AuthService } from './auth.service';

/**
 * Tool pages need a signed-in user with a tools role. Everyone else
 * lands on the sign-in page, which also explains a missing role or an
 * unavailable service.
 */
export const toolsGuard: CanActivateFn = async (
  _route,
  state,
) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const signIn = (error?: string) =>
    router.createUrlTree(['/sign-in'], {
      queryParams: { error, returnTo: state.url },
    });
  try {
    const me = auth.me() ?? (await auth.loadMe());
    if (!me) return signIn();
    if (!me.role) return signIn('no-access');
    return true;
  } catch (error: unknown) {
    console.error('Unable to load the signed-in user', error);
    return signIn('unavailable');
  }
};
