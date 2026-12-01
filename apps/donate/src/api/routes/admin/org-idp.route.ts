import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';

import {
  idpRequestSchema,
  idpSchema,
  idpStatusSchema,
  idpTestRequestSchema,
  idpTestResultSchema,
} from '@donate/shared/idp';
import { orgSlugParamsSchema } from '@donate/shared/org';
import * as z from 'zod';

import type { ApiOptions } from '../../index';

import { actorOf, useAdminGuard } from './guard';
import { adminErrors } from './orgs.route';

/** An organization's sign-in connector (managed in Dex). */
export const adminOrgIdpRoutes: FastifyPluginCallbackZod<
  ApiOptions
> = (app, { services }, done) => {
  useAdminGuard(app, services);

  const orgFor = (slug: string) => services.orgs.get(slug);

  app.get(
    '/:slug/idp',
    {
      schema: {
        params: orgSlugParamsSchema,
        response: { 200: idpStatusSchema, ...adminErrors },
      },
    },
    async (request) =>
      services.idp.get(await orgFor(request.params.slug)),
  );

  app.put(
    '/:slug/idp',
    {
      schema: {
        body: idpRequestSchema,
        params: orgSlugParamsSchema,
        response: {
          200: idpSchema,
          409: adminErrors[400],
          503: adminErrors[400],
          ...adminErrors,
        },
      },
    },
    async (request) =>
      services.idp.put(
        await orgFor(request.params.slug),
        request.body,
        await actorOf(services, request),
      ),
  );

  app.delete(
    '/:slug/idp',
    {
      schema: {
        params: orgSlugParamsSchema,
        response: {
          204: z.null(),
          503: adminErrors[400],
          ...adminErrors,
        },
      },
    },
    async (request, reply) => {
      await services.idp.delete(
        await orgFor(request.params.slug),
        await actorOf(services, request),
      );
      return reply.code(204).send(null);
    },
  );

  app.post(
    '/:slug/idp/test',
    {
      schema: {
        body: idpTestRequestSchema,
        params: orgSlugParamsSchema,
        response: { 200: idpTestResultSchema, ...adminErrors },
      },
    },
    async (request) =>
      services.idp.test(
        await orgFor(request.params.slug),
        request.body.issuer,
      ),
  );
  done();
};
