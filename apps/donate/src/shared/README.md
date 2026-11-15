# shared

Zod schemas and inferred types used by both the Angular app and the
Fastify API. Import with `@donate/shared/...`.

Rules:

- Only depend on `zod`; no Angular, Node, or Fastify imports.
- Export a schema and its `z.infer` type together.
- Add new API contracts under `api/` and re-export from `api/index.ts`.
