import * as z from 'zod';

export const healthResponseSchema = z.object({
  checks: z.object({
    database: z.boolean(),
    publicDir: z.enum(['served', 'ignored']),
  }),
  status: z.enum(['ok', 'degraded']),
  timestamp: z.iso.datetime(),
});

export type HealthResponse = z.infer<
  typeof healthResponseSchema
>;
