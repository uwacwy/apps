import type { Routes } from '@angular/router';

export const urlsRoutes: Routes = [
  {
    loadComponent: () =>
      import('./pages/link-list/link-list').then(
        (m) => m.LinkList,
      ),
    path: '',
    pathMatch: 'full',
  },
  {
    loadComponent: () =>
      import('./pages/link-form/link-form').then(
        (m) => m.LinkForm,
      ),
    path: 'new',
  },
  {
    loadComponent: () =>
      import('./pages/link-form/link-form').then(
        (m) => m.LinkForm,
      ),
    path: ':id/edit',
  },
  {
    loadComponent: () =>
      import('./pages/link-detail/link-detail').then(
        (m) => m.LinkDetail,
      ),
    path: ':id',
  },
];
