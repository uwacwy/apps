import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  dbCredentials: {
    url:
      process.env.DATABASE_URL ??
      'postgres://donate:donate@localhost:5432/donate',
  },
  dialect: 'postgresql',
  out: './apps/donate/drizzle',
  schema: './apps/donate/src/api/db/schema.ts',
  strict: true,
  verbose: true,
});
