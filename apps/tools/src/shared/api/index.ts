import * as z from 'zod';

export const apiErrorSchema = z.object({
  error: z.string(),
  message: z.string(),
  statusCode: z.number().int(),
});
export type ApiError = z.infer<typeof apiErrorSchema>;

export const healthResponseSchema = z.object({
  checks: z.object({ database: z.boolean() }),
  status: z.enum(['ok', 'degraded']),
  timestamp: z.iso.datetime(),
});
export type HealthResponse = z.infer<
  typeof healthResponseSchema
>;
