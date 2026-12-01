import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';

import {
  adminInviteSchema,
  adminListSchema,
  idParamsSchema,
  inviteRequestSchema,
} from '@donate/shared/admin';
import { orgSlugParamsSchema } from '@donate/shared/org';
import * as z from 'zod';

import type { ApiOptions } from '../../index';

import { actorOf, useAdminGuard } from './guard';
import { adminErrors } from './orgs.route';

const conflictError = { 409: adminErrors[400] };

/** Organization administrators and pending invitations. */
export const adminOrgAdminsRoutes: FastifyPluginCallbackZod<
  ApiOptions
> = (app, { services }, done) => {
  useAdminGuard(app, services);

  const orgId = async (slug: string) =>
    (await services.orgs.get(slug)).id;
  const slugParams = orgSlugParamsSchema;
  const itemParams = orgSlugParamsSchema.extend(
    idParamsSchema.shape,
  );

  app.get(
    '/:slug/admins',
    {
      schema: {
        params: slugParams,
        response: { 200: adminListSchema, ...adminErrors },
      },
    },
    async (request) =>
      services.access.listAdmins(
        await orgId(request.params.slug),
      ),
  );

  app.post(
    '/:slug/admins/invites',
    {
      schema: {
        body: inviteRequestSchema,
        params: slugParams,
        response: {
          201: adminInviteSchema,
          ...conflictError,
          ...adminErrors,
        },
      },
    },
    async (request, reply) => {
      const invite = await services.access.invite(
        await orgId(request.params.slug),
        request.body.email,
        await actorOf(services, request),
      );
      return reply.code(201).send(invite);
    },
  );

  app.delete(
    '/:slug/admins/invites/:id',
    {
      schema: {
        params: itemParams,
        response: { 204: z.null(), ...adminErrors },
      },
    },
    async (request, reply) => {
      await services.access.revokeInvite(
        await orgId(request.params.slug),
        request.params.id,
        await actorOf(services, request),
      );
      return reply.code(204).send(null);
    },
  );

  app.delete(
    '/:slug/admins/:id',
    {
      schema: {
        params: itemParams,
        response: { 204: z.null(), ...adminErrors },
      },
    },
    async (request, reply) => {
      await services.access.removeMember(
        await orgId(request.params.slug),
        request.params.id,
        await actorOf(services, request),
      );
      return reply.code(204).send(null);
    },
  );
  done();
};

/** Platform administrators (platform admins only). */
export const platformAdminsRoutes: FastifyPluginCallbackZod<
  ApiOptions
> = (app, { services }, done) => {
  app.addHook('onRequest', async (request) => {
    await services.auth.requirePlatformAdmin(request);
  });

  app.get(
    '/',
    {
      schema: {
        response: { 200: adminListSchema, ...adminErrors },
      },
    },
    () => services.access.listAdmins(null),
  );

  app.post(
    '/invites',
    {
      schema: {
        body: inviteRequestSchema,
        response: {
          201: adminInviteSchema,
          ...conflictError,
          ...adminErrors,
        },
      },
    },
    async (request, reply) => {
      const invite = await services.access.invite(
        null,
        request.body.email,
        await actorOf(services, request),
      );
      return reply.code(201).send(invite);
    },
  );

  app.delete(
    '/invites/:id',
    {
      schema: {
        params: idParamsSchema,
        response: { 204: z.null(), ...adminErrors },
      },
    },
    async (request, reply) => {
      await services.access.revokeInvite(
        null,
        request.params.id,
        await actorOf(services, request),
      );
      return reply.code(204).send(null);
    },
  );

  app.delete(
    '/:id',
    {
      schema: {
        params: idParamsSchema,
        response: {
          204: z.null(),
          ...conflictError,
          ...adminErrors,
        },
      },
    },
    async (request, reply) => {
      await services.access.removeMember(
        null,
        request.params.id,
        await actorOf(services, request),
      );
      return reply.code(204).send(null);
    },
  );
  done();
};
