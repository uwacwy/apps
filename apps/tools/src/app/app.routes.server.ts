import { RenderMode, type ServerRoute } from '@angular/ssr';

/**
 * Every page depends on the browser's OIDC session, so the server only
 * sends the application shell.
 */
export const serverRoutes: ServerRoute[] = [
  { path: '**', renderMode: RenderMode.Client },
];
