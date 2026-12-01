import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';

import { apiErrorSchema } from '@donate/shared/api';
import {
  employeeSessionSchema,
  orgSignInSchema,
} from '@donate/shared/auth';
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

  /**
   * How to sign in to an organization (also for drafts, so invited org
   * admins can sign in before the page is published).
   */
  app.get(
    '/:slug/sign-in',
    {
      schema: {
        params: orgSlugParamsSchema,
        querystring: z.object({
          locale: localeSchema.default(DEFAULT_LOCALE),
        }),
        response: { 200: orgSignInSchema, 404: apiErrorSchema },
      },
    },
    async (request, reply) => {
      const org = await services.orgs
        .get(request.params.slug)
        .catch(() => null);
      const idp =
        org && org.status !== 'archived'
          ? await services.idp.getPublic(org.id)
          : null;
      if (!org || !idp) throw notFound('Sign-in');
      const label = await services.orgs
        .getContent(org.slug, request.query.locale)
        .then((c) => c.signInLabel)
        .catch(() => null);
      void reply.header('cache-control', 'no-cache');
      return { ...idp, label };
    },
  );

  /** "Signed in as …" for employees of the organization. */
  app.get(
    '/:slug/employee/session',
    {
      schema: {
        params: orgSlugParamsSchema,
        response: {
          200: employeeSessionSchema,
          401: apiErrorSchema,
          403: apiErrorSchema,
          404: apiErrorSchema,
        },
      },
    },
    async (request, reply) => {
      const { identity, org } =
        await services.auth.requireEmployee(
          request,
          request.params.slug,
        );
      void reply.header('cache-control', 'no-store');
      return {
        org: { id: org.id, name: org.name, slug: org.slug },
        user: {
          email: identity.email,
          name: identity.name,
          subject: identity.subject,
        },
      };
    },
  );

  done();
};
