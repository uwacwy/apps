import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { sendQr } from '@urls/server-shared';
import {
  createLinkSchema,
  linkListQuerySchema,
  linkListSchema,
  linkSchema,
  linkStatsQuerySchema,
  linkStatsSchema,
  slugAvailabilitySchema,
  updateLinkSchema,
} from '@urls/shared';
import * as z from 'zod';

import type { UrlsRuntime } from './runtime';
import type { Actor } from './services/links';

export interface UrlsApiOptions {
  authorize: (request: FastifyRequest) => Promise<Actor>;
  errorSchema: z.ZodType<{
    error: string;
    message: string;
    statusCode: number;
  }>;
  services: Pick<UrlsRuntime, 'links' | 'qr'>;
}

const idParams = z.object({
  id: z.coerce.number().int().positive(),
});

export const urlsApiPlugin: FastifyPluginAsyncZod<
  UrlsApiOptions
> = (app, { authorize, errorSchema, services }) => {
  const errors = {
    400: errorSchema,
    401: errorSchema,
    403: errorSchema,
    404: errorSchema,
  };
  app.get(
    '/qr/:file',
    {
      schema: {
        params: z.object({ file: z.string().max(256) }),
      },
    },
    (request, reply) =>
      sendQr(services.qr, request, reply, request.params.file),
  );
  app.get(
    '/links',
    {
      schema: {
        querystring: linkListQuerySchema,
        response: { 200: linkListSchema, ...errors },
      },
    },
    async (request) =>
      services.links.list(
        await authorize(request),
        request.query,
      ),
  );
  app.get(
    '/links/slug-available',
    {
      schema: {
        querystring: z.object({
          exclude: z.coerce.number().int().optional(),
          slug: z.string().max(64),
        }),
        response: { 200: slugAvailabilitySchema, ...errors },
      },
    },
    async (request) => {
      await authorize(request);
      return services.links.checkSlug(
        request.query.slug,
        request.query.exclude,
      );
    },
  );
  app.post(
    '/links',
    {
      schema: {
        body: createLinkSchema,
        response: {
          201: linkSchema,
          409: errorSchema,
          ...errors,
        },
      },
    },
    async (request, reply) => {
      const link = await services.links.create(
        await authorize(request),
        request.body,
      );
      return reply.code(201).send(link);
    },
  );
  app.get(
    '/links/:id',
    {
      schema: {
        params: idParams,
        response: { 200: linkSchema, ...errors },
      },
    },
    async (request) =>
      services.links.get(
        await authorize(request),
        request.params.id,
      ),
  );
  app.patch(
    '/links/:id',
    {
      schema: {
        body: updateLinkSchema,
        params: idParams,
        response: { 200: linkSchema, ...errors },
      },
    },
    async (request) =>
      services.links.update(
        await authorize(request),
        request.params.id,
        request.body,
      ),
  );
  app.delete(
    '/links/:id',
    {
      schema: {
        params: idParams,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      await services.links.remove(
        await authorize(request),
        request.params.id,
      );
      return reply.code(204).send(null);
    },
  );
  app.get(
    '/links/:id/stats',
    {
      schema: {
        params: idParams,
        querystring: linkStatsQuerySchema,
        response: { 200: linkStatsSchema, ...errors },
      },
    },
    async (request) => {
      await authorize(request);
      return services.links.stats(
        request.params.id,
        request.query.days,
      );
    },
  );
  return Promise.resolve();
};
