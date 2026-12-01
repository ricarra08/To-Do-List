import type { Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../app-error';

type BodyHandler<Body> = (body: Body, req: Request, res: Response) => void | Promise<void>;

export function validateBody<Body>(
  schema: z.ZodType<Body>,
  handler: BodyHandler<Body>,
): RequestHandler {
  return async (req, res) => {
    if (!req.is('application/json')) {
      throw new AppError(
        415,
        'UNSUPPORTED_MEDIA_TYPE',
        'Send the request body as application/json.',
      );
    }

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      throw new AppError(400, 'VALIDATION_ERROR', 'The request is not valid.', {
        details: z.flattenError(parsed.error),
      });
    }

    await handler(parsed.data, req, res);
  };
}
