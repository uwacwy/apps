import type {
  FastifyPluginAsync,
  FastifyReply,
  FastifyRequest,
} from 'fastify';

import fastifyRateLimit from '@fastify/rate-limit';
import {
  type HitSource,
  parseQrFile,
  type QrServices,
  sendQr,
} from '@urls/server-shared';

export interface RedirectServices {
  qr: QrServices;
  record(linkId: number, source: HitSource): Promise<void>;
  rootRedirect: string | undefined;
  shortHosts: string[];
}

const NOT_FOUND = 'This link does not exist.';
const GONE = 'This link is no longer active.';

/**
 * The public redirector on the short host. No cookies, no auth, and no
 * visitor data is kept; only a link/qr tally is recorded.
 */
export const redirectRoutes: FastifyPluginAsync<{
  services: RedirectServices;
}> = async (app, { services }) => {
  const host = hostPattern(services.shortHosts);
  const constraints = { host };

  await app.register(fastifyRateLimit, {
    max: 300,
    timeWindow: '1 minute',
  });

  app.setErrorHandler((error, request, reply) => {
    const status = errorStatus(error);
    if (status >= 500) {
      request.log.error(error);
    }
    return reply
      .code(status)
      .type('text/plain; charset=utf-8')
      .send(
        status >= 500 || !(error instanceof Error)
          ? 'Something went wrong.'
          : error.message,
      );
  });

  async function follow(
    slug: string,
    source: 'link' | 'qr',
    request: FastifyRequest,
    reply: FastifyReply,
  ) {
    const resolution = await services.qr.resolver.resolve(slug);
    if (resolution.kind === 'missing') {
      return reply
        .code(404)
        .header('cache-control', 'no-store')
        .type('text/plain; charset=utf-8')
        .send(NOT_FOUND);
    }
    if (resolution.kind === 'gone') {
      return reply
        .code(410)
        .header('cache-control', 'no-store')
        .type('text/plain; charset=utf-8')
        .send(GONE);
    }
    // The tally must never delay or break the redirect.
    services
      .record(resolution.id, source)
      .catch((error: unknown) => {
        request.log.error(error);
      });
    return reply
      .code(302)
      .header('cache-control', 'no-store')
      .header('referrer-policy', 'no-referrer')
      .redirect(resolution.targetUrl, 302);
  }

  app.get('/robots.txt', { constraints }, (_request, reply) =>
    reply
      .type('text/plain; charset=utf-8')
      .send('User-agent: *\nDisallow: /\n'),
  );
  app.get('/', { constraints }, (_request, reply) => {
    const { rootRedirect } = services;
    if (!rootRedirect) {
      return reply
        .code(404)
        .type('text/plain; charset=utf-8')
        .send(NOT_FOUND);
    }
    return reply
      .header('cache-control', 'public, max-age=300')
      .redirect(rootRedirect, 302);
  });
  app.get('/health', { constraints }, () => ({ status: 'ok' }));

  app.get<{ Params: { slug: string } }>(
    '/qr/:slug',
    { constraints },
    (request, reply) =>
      follow(request.params.slug, 'qr', request, reply),
  );

  app.get<{ Params: { file: string } }>(
    '/:file',
    { constraints },
    (request, reply) => {
      const { file } = request.params;
      if (parseQrFile(file)) {
        return sendQr(services.qr, request, reply, file);
      }
      return follow(file, 'link', request, reply);
    },
  );
};

/** Matches the Host header (with or without a port) for these hosts. */
export function hostPattern(hosts: string[]): RegExp {
  const escaped = hosts.map((h) =>
    h.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  );
  return new RegExp(`^(?:${escaped.join('|')})(?::\\d+)?$`, 'i');
}

/** Keeps 4xx statuses (e.g. rate limiting) instead of masking them as 500. */
function errorStatus(error: unknown): number {
  const status =
    typeof error === 'object' &&
    error !== null &&
    'statusCode' in error
      ? Number(error.statusCode)
      : 500;
  return status >= 400 && status < 600 ? status : 500;
}
