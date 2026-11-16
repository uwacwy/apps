import * as z from 'zod';

export const apiErrorSchema = z.object({
  error: z.string(),
  message: z.string(),
  statusCode: z.number().int(),
});

export type ApiError = z.infer<typeof apiErrorSchema>;
