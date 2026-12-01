import type { FastifyPluginCallbackZod } from 'fastify-type-provider-zod';

import {
  brandSettingsSchema,
  markdownPreviewRequestSchema,
  markdownPreviewSchema,
} from '@donate/shared/admin';
import {
  brandConfigSchema,
  publicBrandSchema,
} from '@donate/shared/brand';
import * as z from 'zod';

import type { ApiOptions } from '../../index';

import { renderMarkdown } from '../../content/markdown';
import { HttpError } from '../../http-error';
import { MAX_STYLES_BYTES } from '../../orgs/org-styles';
import { adminErrors } from './orgs.route';

/** Platform brand (`app.json`) and editor helpers. */
export const adminPlatformRoutes: FastifyPluginCallbackZod<
  ApiOptions
> = (app, { services }, done) => {
  app.addHook('onRequest', async (request) => {
    await services.auth.requireAdmin(request);
  });
  app.addContentTypeParser(
    'text/css',
    { bodyLimit: MAX_STYLES_BYTES, parseAs: 'string' },
    (_request, body, done) => {
      done(null, body);
    },
  );

  app.get(
    '/brand',
    {
      schema: {
        response: { 200: brandSettingsSchema, ...adminErrors },
      },
    },
    async (request) => {
      await services.auth.requirePlatformAdmin(request);
      return services.brand.getSettings();
    },
  );

  app.put(
    '/brand',
    {
      schema: {
        body: brandConfigSchema,
        response: { 200: brandSettingsSchema, ...adminErrors },
      },
    },
    async (request) => {
      const { actor } =
        await services.auth.requirePlatformAdmin(request);
      const settings = await services.brand.putConfig(
        request.body,
      );
      await services.access.audit(actor, 'brand.put', null, {});
      return settings;
    },
  );

  /**
   * Platform theme stylesheet. Any admin may read it because
   * organization colours are edited and validated against it.
   */
  app.get(
    '/brand/styles',
    {
      schema: {
        response: { 200: z.string(), ...adminErrors },
      },
    },
    async (_request, reply) => {
      const css = await services.brand.getStyles();
      if (css === null) {
        throw new HttpError(404, 'No stylesheet');
      }
      return reply.type('text/css; charset=utf-8').send(css);
    },
  );

  app.put(
    '/brand/styles',
    {
      schema: {
        body: z.string(),
        response: { 200: publicBrandSchema, ...adminErrors },
      },
    },
    async (request) => {
      const { actor } =
        await services.auth.requirePlatformAdmin(request);
      const brand = await services.brand.putStyles(request.body);
      await services.access.audit(
        actor,
        'brand.styles.put',
        null,
        {},
      );
      return brand;
    },
  );

  app.delete(
    '/brand/styles',
    {
      schema: {
        response: { 204: z.null(), ...adminErrors },
      },
    },
    async (request, reply) => {
      const { actor } =
        await services.auth.requirePlatformAdmin(request);
      await services.brand.deleteStyles();
      await services.access.audit(
        actor,
        'brand.styles.delete',
        null,
        {},
      );
      return reply.code(204).send(null);
    },
  );

  /** Renders markdown exactly as the public pages will. */
  app.post(
    '/preview/markdown',
    {
      bodyLimit: 64 * 1024,
      schema: {
        body: markdownPreviewRequestSchema,
        response: { 200: markdownPreviewSchema, ...adminErrors },
      },
    },
    (request) => ({
      html: renderMarkdown(request.body.markdown),
    }),
  );
  done();
};
