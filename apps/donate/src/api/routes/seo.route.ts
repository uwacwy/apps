import type { FastifyPluginCallback } from 'fastify';

import type { Services } from '../services';

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function origin(
  siteUrl: string | undefined,
  fallback: { host: string; protocol: string },
): string {
  return (
    siteUrl ?? `${fallback.protocol}://${fallback.host}`
  ).replace(/\/+$/, '');
}

/** `/sitemap.xml` and `/robots.txt`, served at the site root. */
export const seoRoutes: FastifyPluginCallback<{
  services: Services;
}> = (app, { services }, done) => {
  app.get('/robots.txt', async (request, reply) => {
    const brand = await services.brand.get();
    const base = origin(brand.siteUrl, request);
    return reply
      .type('text/plain; charset=utf-8')
      .header('cache-control', 'public, max-age=3600')
      .send(
        [
          'User-agent: *',
          'Disallow: /admin',
          'Disallow: /api/',
          'Disallow: /auth/',
          'Disallow: /*/enroll',
          `Sitemap: ${base}/sitemap.xml`,
          '',
        ].join('\n'),
      );
  });

  app.get('/sitemap.xml', async (request, reply) => {
    const brand = await services.brand.get();
    const base = origin(brand.siteUrl, request);
    const orgs = await services.orgs.listPublished();
    const urls = [
      `  <url><loc>${escapeXml(`${base}/`)}</loc></url>`,
      ...orgs.map(
        (org) =>
          `  <url><loc>${escapeXml(`${base}/${org.slug}`)}</loc><lastmod>${org.updatedAt.toISOString()}</lastmod></url>`,
      ),
    ];
    return reply
      .type('application/xml; charset=utf-8')
      .header('cache-control', 'public, max-age=600')
      .send(
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
      );
  });

  done();
};
