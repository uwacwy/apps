import type { Routes } from '@angular/router';

import { orgLandingResolver } from './features/org-landing/org-landing.resolver';

export const routes: Routes = [
  {
    loadComponent: () =>
      import('./features/home/home').then((m) => m.Home),
    path: '',
    pathMatch: 'full',
  },
  {
    loadComponent: () =>
      import('./features/auth/callback').then(
        (m) => m.AuthCallbackPage,
      ),
    path: 'auth/callback',
  },
  {
    loadChildren: () =>
      import('./features/admin/admin.routes').then(
        (m) => m.adminRoutes,
      ),
    path: 'admin',
  },
  {
    loadComponent: () =>
      import('./features/org-landing/org-landing').then(
        (m) => m.OrgLandingPage,
      ),
    path: ':slug',
    resolve: { landing: orgLandingResolver },
  },
  {
    loadComponent: () =>
      import('./features/enroll/enroll').then(
        (m) => m.EnrollPage,
      ),
    path: ':slug/enroll',
  },
  {
    loadComponent: () =>
      import('./features/not-found/not-found').then(
        (m) => m.NotFound,
      ),
    path: '**',
  },
];
