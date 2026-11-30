import type { RequestHandler } from 'express';
import { AppError } from '../app-error';

export const notFound: RequestHandler = () => {
  throw new AppError(404, 'NOT_FOUND', 'The requested resource was not found.');
};
