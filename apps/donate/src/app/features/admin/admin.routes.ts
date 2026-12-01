import type { Routes } from '@angular/router';

import {
  adminGuard,
  platformAdminGuard,
} from '../../core/auth/auth.guards';

export const adminRoutes: Routes = [
  {
    loadComponent: () =>
      import('./sign-in/admin-sign-in').then(
        (m) => m.AdminSignInPage,
      ),
    path: 'sign-in',
  },
  {
    canActivate: [adminGuard],
    children: [
      {
        loadComponent: () =>
          import('./orgs/org-list').then((m) => m.OrgListPage),
        path: '',
        pathMatch: 'full',
      },
      {
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./orgs/org-create').then(
            (m) => m.OrgCreatePage,
          ),
        path: 'orgs/new',
      },
      {
        children: [
          {
            loadComponent: () =>
              import('./orgs/org-details').then(
                (m) => m.OrgDetailsPage,
              ),
            path: '',
            pathMatch: 'full',
          },
          {
            loadComponent: () =>
              import('./orgs/org-content').then(
                (m) => m.OrgContentPage,
              ),
            path: 'content',
          },
          {
            loadComponent: () =>
              import('./orgs/org-logo').then(
                (m) => m.OrgLogoPage,
              ),
            path: 'logo',
          },
          {
            loadComponent: () =>
              import('./orgs/org-theme').then(
                (m) => m.OrgThemePage,
              ),
            path: 'theme',
          },
          {
            loadComponent: () =>
              import('./orgs/org-idp').then((m) => m.OrgIdpPage),
            path: 'sign-in',
          },
          {
            loadComponent: () =>
              import('./admins/org-admins').then(
                (m) => m.OrgAdminsPage,
              ),
            path: 'admins',
          },
        ],
        loadComponent: () =>
          import('./orgs/org-shell').then((m) => m.OrgShell),
        path: 'orgs/:slug',
      },
      {
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./admins/platform-admins').then(
            (m) => m.PlatformAdminsPage,
          ),
        path: 'platform-admins',
      },
      {
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./brand/brand-settings').then(
            (m) => m.BrandSettingsPage,
          ),
        path: 'brand',
      },
      {
        canActivate: [platformAdminGuard],
        loadComponent: () =>
          import('./brand/platform-theme').then(
            (m) => m.PlatformThemePage,
          ),
        path: 'brand/colors',
      },
    ],
    loadComponent: () =>
      import('./admin-shell').then((m) => m.AdminShell),
    path: '',
  },
];
