import type { Routes } from '@angular/router';

const loadLinkForm = () =>
  import('./link-form/link-form').then((m) => m.LinkForm);

export const urlsRoutes: Routes = [
  {
    loadComponent: () =>
      import('./link-list/link-list').then((m) => m.LinkList),
    path: '',
    pathMatch: 'full',
  },
  {
    loadComponent: loadLinkForm,
    path: 'new',
  },
  {
    loadComponent: loadLinkForm,
    path: ':id/edit',
  },
  {
    loadComponent: () =>
      import('./link-detail/link-detail').then(
        (m) => m.LinkDetail,
      ),
    path: ':id',
  },
];
