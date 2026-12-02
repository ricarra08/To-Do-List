import type { Request, RequestHandler, Response } from 'express';
import { z } from 'zod';
import { AppError } from '../app-error';

type BodyHandler<Body> = (body: Body, req: Request, res: Response) => void | Promise<void>;

function parse<T>(schema: z.ZodType<T>, input: unknown): T {
  const parsed = schema.safeParse(input);
  if (!parsed.success) {
    throw new AppError(400, 'VALIDATION_ERROR', 'The request is not valid.', {
      details: z.flattenError(parsed.error),
    });
  }
  return parsed.data;
}

export const parseParams = <Params>(schema: z.ZodType<Params>, req: Request): Params =>
  parse(schema, req.params);

export const parseQuery = <Query>(schema: z.ZodType<Query>, req: Request): Query =>
  parse(schema, req.query);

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

    await handler(parse(schema, req.body), req, res);
  };
}
