import type { Routes } from '@angular/router';

export const urlsRoutes: Routes = [
  {
    loadComponent: () =>
      import('./link-list').then((m) => m.LinkList),
    path: '',
    pathMatch: 'full',
  },
  {
    loadComponent: () =>
      import('./link-form').then((m) => m.LinkForm),
    path: 'new',
  },
  {
    loadComponent: () =>
      import('./link-form').then((m) => m.LinkForm),
    path: ':id/edit',
  },
  {
    loadComponent: () =>
      import('./link-detail').then((m) => m.LinkDetail),
    path: ':id',
  },
];
