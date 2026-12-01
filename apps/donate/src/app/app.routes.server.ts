import { RenderMode, type ServerRoute } from '@angular/ssr';

/**
 * Every public page is server-rendered on request rather than prerendered
 * at build time: brand and organization content are runtime data (database
 * and DATA_DIR) that administrators change without redeploying. Responses
 * carry `Cache-Control: public, max-age=60, stale-while-revalidate=600`, so
 * a CDN gets prerender-like performance while pages stay crawlable.
 */
export const serverRoutes: ServerRoute[] = [
  // Signed-in pages depend on the browser's session; render them only
  // in the browser (the server sends the application shell).
  { path: 'admin/**', renderMode: RenderMode.Client },
  { path: 'admin', renderMode: RenderMode.Client },
  { path: 'auth/**', renderMode: RenderMode.Client },
  { path: ':slug/enroll', renderMode: RenderMode.Client },
  { path: '**', renderMode: RenderMode.Server },
];
