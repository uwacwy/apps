import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';

import { apiErrorSchema } from '@donate/shared/api';
import {
  createOrgRequestSchema,
  orgContentParamsSchema,
  orgContentRequestSchema,
  orgContentSchema,
  orgListSchema,
  orgManifestSchema,
  orgSchema,
  orgSlugParamsSchema,
  updateOrgRequestSchema,
} from '@donate/shared/org';
import multipart from '@fastify/multipart';
import * as z from 'zod';

import type { ApiOptions } from '../../index';

import { forbidden } from '../../auth/auth.guards';
import { badRequest, HttpError } from '../../http-error';
import { MAX_LOGO_BYTES } from '../../orgs/org-logo';
import { MAX_STYLES_BYTES } from '../../orgs/org-styles';
import { actorOf, useAdminGuard } from './guard';

export const adminErrors = {
  400: apiErrorSchema,
  401: apiErrorSchema,
  403: apiErrorSchema,
  404: apiErrorSchema,
};
const errors = adminErrors;

/**
 * Organization administration. Platform admins manage every
 * organization; org admins only their own (and cannot create
 * organizations or change their status).
 */
export const adminOrgRoutes: FastifyPluginAsyncZod<
  ApiOptions
> = async (app, { services }) => {
  useAdminGuard(app, services);

  await app.register(multipart, {
    limits: { fields: 4, files: 1, fileSize: MAX_LOGO_BYTES },
  });
  app.addContentTypeParser(
    'text/css',
    { bodyLimit: MAX_STYLES_BYTES, parseAs: 'string' },
    (_request, body, done) => {
      done(null, body);
    },
  );

  app.get(
    '/',
    { schema: { response: { 200: orgListSchema, ...errors } } },
    async (request) => {
      const access = await services.auth.access(request);
      return access.platformAdmin
        ? services.orgs.list()
        : services.orgs.listByIds([...access.orgIds]);
    },
  );

  app.post(
    '/',
    {
      schema: {
        body: createOrgRequestSchema,
        response: {
          201: orgSchema,
          409: apiErrorSchema,
          ...errors,
        },
      },
    },
    async (request, reply) => {
      const { actor } =
        await services.auth.requirePlatformAdmin(request);
      const org = await services.orgs.create(
        request.body,
        actor,
      );
      return reply.code(201).send(org);
    },
  );

  app.get(
    '/:slug',
    {
      schema: {
        params: orgSlugParamsSchema,
        response: { 200: orgSchema, ...errors },
      },
    },
    (request) => services.orgs.get(request.params.slug),
  );

  app.patch(
    '/:slug',
    {
      schema: {
        body: updateOrgRequestSchema,
        params: orgSlugParamsSchema,
        response: { 200: orgSchema, ...errors },
      },
    },
    async (request) => {
      if (request.body.status !== undefined) {
        const access = await services.auth.access(request);
        if (!access.platformAdmin) throw forbidden();
      }
      return services.orgs.update(
        request.params.slug,
        request.body,
        await actorOf(services, request),
      );
    },
  );

  app.get(
    '/:slug/manifest',
    {
      schema: {
        params: orgSlugParamsSchema,
        response: { 200: orgManifestSchema, ...errors },
      },
    },
    async (request) =>
      services.orgs.getManifest(
        await services.orgs.get(request.params.slug),
      ),
  );

  app.get(
    '/:slug/content/:locale',
    {
      schema: {
        params: orgContentParamsSchema,
        response: { 200: orgContentSchema, ...errors },
      },
    },
    (request) =>
      services.orgs.getContent(
        request.params.slug,
        request.params.locale,
      ),
  );

  app.put(
    '/:slug/content/:locale',
    {
      schema: {
        body: orgContentRequestSchema,
        params: orgContentParamsSchema,
        response: { 200: orgContentSchema, ...errors },
      },
    },
    async (request) =>
      services.orgs.putContent(
        request.params.slug,
        request.params.locale,
        request.body,
        await actorOf(services, request),
      ),
  );

  app.put(
    '/:slug/logo',
    {
      schema: {
        params: orgSlugParamsSchema,
        response: { 200: orgManifestSchema, ...errors },
      },
    },
    async (request) => {
      if (!request.isMultipart()) {
        throw badRequest(
          'Send multipart/form-data with "alt" and "file" fields.',
        );
      }
      let alt = '';
      let file: Buffer | undefined;
      for await (const part of request.parts()) {
        if (part.type === 'file' && part.fieldname === 'file') {
          file = await part.toBuffer();
        } else if (part.type === 'file') {
          part.file.resume();
        } else if (part.fieldname === 'alt') {
          alt = String(part.value);
        }
      }
      if (!file) {
        throw badRequest(
          'A logo image is required in the "file" field.',
        );
      }
      return services.orgs.putLogo(
        request.params.slug,
        file,
        alt,
        await actorOf(services, request),
      );
    },
  );

  app.delete(
    '/:slug/logo',
    {
      schema: {
        params: orgSlugParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      await services.orgs.deleteLogo(
        request.params.slug,
        await actorOf(services, request),
      );
      return reply.code(204).send(null);
    },
  );

  app.get(
    '/:slug/styles',
    {
      schema: {
        params: orgSlugParamsSchema,
        response: { 200: z.string(), ...errors },
      },
    },
    async (request, reply) => {
      const css = await services.orgs.getStyles(
        request.params.slug,
      );
      if (css === null) {
        throw new HttpError(404, 'No stylesheet');
      }
      return reply.type('text/css; charset=utf-8').send(css);
    },
  );

  app.put(
    '/:slug/styles',
    {
      schema: {
        body: z.string(),
        params: orgSlugParamsSchema,
        response: { 200: orgManifestSchema, ...errors },
      },
    },
    async (request) =>
      services.orgs.putStyles(
        request.params.slug,
        request.body,
        await actorOf(services, request),
      ),
  );

  app.delete(
    '/:slug/styles',
    {
      schema: {
        params: orgSlugParamsSchema,
        response: { 204: z.null(), ...errors },
      },
    },
    async (request, reply) => {
      await services.orgs.deleteStyles(
        request.params.slug,
        await actorOf(services, request),
      );
      return reply.code(204).send(null);
    },
  );
};
