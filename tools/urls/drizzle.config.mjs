import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      'postgres://tools:tools@localhost:5433/tools',
  },
  dialect: 'postgresql',
  out: './tools/urls/server-shared/db/migrations',
  schema: './tools/urls/server-shared/db/schema.ts',
  strict: true,
  verbose: true,
});
