import { z } from 'zod';

export const errorCodeSchema = z.enum(['NOT_FOUND', 'INTERNAL_ERROR', 'SERVICE_UNAVAILABLE']);

export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const errorEnvelopeSchema = z.strictObject({
  error: z.strictObject({
    code: errorCodeSchema,
    message: z.string(),
    details: z.record(z.string(), z.unknown()).optional(),
  }),
});

export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>;
