import { inject } from '@angular/core';
import { type CanActivateFn, Router } from '@angular/router';

import { AuthService } from './auth.service';

/**
 * Admin pages require a signed-in user with at least one admin role.
 * Everyone else lands on the admin sign-in page, which also explains
 * a missing role or an unavailable service.
 */
export const adminGuard: CanActivateFn = async (
  _route,
  state,
) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const signIn = (error?: string) =>
    router.createUrlTree(['/admin/sign-in'], {
      queryParams: { error, returnTo: state.url },
    });
  try {
    const me = auth.me() ?? (await auth.loadMe());
    if (!me) return signIn();
    if (!me.isPlatformAdmin && me.memberships.length === 0) {
      return signIn('no-access');
    }
    return true;
  } catch (error: unknown) {
    console.error('Unable to load the signed-in user', error);
    return signIn('unavailable');
  }
};

/** Platform-wide settings are limited to platform administrators. */
export const platformAdminGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  return (
    auth.me()?.isPlatformAdmin === true ||
    inject(Router).createUrlTree(['/admin'])
  );
};
