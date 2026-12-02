import type { Provider } from '@angular/core';
import type { UrlsPublicConfig } from '@urls/shared';

import { InjectionToken } from '@angular/core';

export interface UrlsHost {
  loadConfig(): Promise<UrlsPublicConfig>;
  setPageTitle(title: string): void;
}

export const URLS_HOST = new InjectionToken<UrlsHost>(
  'URLs host',
);

export function provideUrlsHost(
  factory: () => UrlsHost,
): Provider {
  return { provide: URLS_HOST, useFactory: factory };
}
