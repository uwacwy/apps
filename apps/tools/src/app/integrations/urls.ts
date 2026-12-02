import { inject } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { type Routes } from '@angular/router';
import { provideUrlsHost, urlsRoutes } from '@urls/client';
import { firstValueFrom } from 'rxjs';

import { ApiClient } from '../api/api-client';
import { pageTitle } from '../page-title';

export const routes: Routes = [
  {
    children: urlsRoutes,
    path: '',
    providers: [
      provideUrlsHost(() => {
        const api = inject(ApiClient);
        const title = inject(Title);
        return {
          loadConfig: async () => {
            const { shortBaseUrl } = await firstValueFrom(
              api.getAuthConfig(),
            );
            return { shortBaseUrl };
          },
          setPageTitle: (value) => {
            pageTitle(value, title);
          },
        };
      }),
    ],
  },
];
