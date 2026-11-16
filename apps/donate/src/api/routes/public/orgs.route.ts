import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';

import { apiErrorSchema } from '@donate/shared/api';
import {
  localeSchema,
  orgLandingSchema,
  orgManifestSchema,
  orgSlugParamsSchema,
} from '@donate/shared/org';
import * as z from 'zod';

import type { ApiOptions } from '../../index';

import { notFound } from '../../http-error';
import { DEFAULT_LOCALE } from '../../orgs/org.service';

const PUBLIC_CACHE =
  'public, max-age=60, stale-while-revalidate=600';

export const publicOrgRoutes: FastifyPluginCallbackZod<
  ApiOptions
> = (app, { services }, done) => {
  app.get(
    '/:slug/manifest',
    {
      schema: {
        params: orgSlugParamsSchema,
        response: {
          200: orgManifestSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const manifest = await services.orgs.getPublishedManifest(
        request.params.slug,
      );
      if (!manifest) throw notFound('Organization');
      void reply.header('cache-control', PUBLIC_CACHE);
      return manifest;
    },
  );

  app.get(
    '/:slug/landing',
    {
      schema: {
        params: orgSlugParamsSchema,
        querystring: z.object({
          locale: localeSchema.default(DEFAULT_LOCALE),
        }),
        response: { 200: orgLandingSchema, 404: apiErrorSchema },
      },
    },
    async (request, reply) => {
      const landing = await services.orgs.getLanding(
        request.params.slug,
        request.query.locale,
      );
      if (!landing) throw notFound('Organization');
      void reply.header('cache-control', PUBLIC_CACHE);
      return landing;
    },
  );

  done();
};
