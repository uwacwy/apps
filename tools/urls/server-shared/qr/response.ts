import type { FastifyReply, FastifyRequest } from 'fastify';

import { qrQuerySchema, qrTargetUrl } from '@urls/shared';

import type { LinkResolver } from '../resolution';

import { UrlsError } from '../errors';
import { renderQrPng, renderQrSvg } from './render';

export interface QrServices {
  resolver: LinkResolver;
  shortBaseUrl: string;
}

const QR_FILE = /^(.+)\.qr\.(svg|png)$/i;

export function parseQrFile(
  file: string,
): null | { format: 'png' | 'svg'; slug: string } {
  const match = QR_FILE.exec(file);
  const slug = match?.[1];
  const format = match?.[2]?.toLowerCase();
  if (!slug || (format !== 'png' && format !== 'svg')) {
    return null;
  }
  return { format, slug };
}

/**
 * Renders `<slug>.qr.svg|png`. The code encodes `<short>/qr/<slug>`, so
 * scans are attributed to QR codes; rendering itself is never counted.
 */
export async function sendQr(
  services: QrServices,
  request: FastifyRequest,
  reply: FastifyReply,
  file: string,
): Promise<FastifyReply> {
  const parsed = parseQrFile(file);
  if (!parsed) {
    throw new UrlsError(404, 'Not found');
  }
  const options = qrQuerySchema.safeParse(request.query);
  if (!options.success) {
    throw new UrlsError(
      400,
      options.error.issues
        .map((i) => `${i.path.join('.')}: ${i.message}`)
        .join('; '),
    );
  }
  const resolution = await services.resolver.resolve(
    parsed.slug,
  );
  if (resolution.kind !== 'redirect') {
    throw new UrlsError(404, 'Not found');
  }
  const text = qrTargetUrl(services.shortBaseUrl, parsed.slug);
  void reply
    .header('cache-control', 'public, max-age=300')
    .header('x-content-type-options', 'nosniff');
  if (options.data.dl === '1') {
    void reply.header(
      'content-disposition',
      `attachment; filename="${parsed.slug}.${parsed.format}"`,
    );
  }
  if (parsed.format === 'svg') {
    return reply
      .type('image/svg+xml')
      .header(
        'content-security-policy',
        "default-src 'none'; style-src 'unsafe-inline'",
      )
      .send(await renderQrSvg(text, options.data));
  }
  return reply
    .type('image/png')
    .send(await renderQrPng(text, options.data));
}
