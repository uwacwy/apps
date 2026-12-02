import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      'postgres://tools:tools@localhost:5433/tools',
  },
  dialect: 'postgresql',
  out: './apps/tools/drizzle',
  schema: './apps/tools/src/api/db/schema.ts',
  strict: true,
  verbose: true,
});
