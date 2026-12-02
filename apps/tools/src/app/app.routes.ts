import type { Routes } from '@angular/router';

import { toolsGuard } from './core/auth/auth.guards';

export const routes: Routes = [
  {
    canActivate: [toolsGuard],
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
    loadComponent: () =>
      import('./features/auth/sign-in').then(
        (m) => m.SignInPage,
      ),
    path: 'sign-in',
  },
  {
    canActivate: [toolsGuard],
    loadChildren: () =>
      import('./features/urls/urls.routes').then(
        (m) => m.urlsRoutes,
      ),
    path: 'urls',
  },
  {
    loadComponent: () =>
      import('./features/not-found/not-found').then(
        (m) => m.NotFound,
      ),
    path: '**',
  },
];
