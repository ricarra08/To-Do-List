import type { RequestHandler } from 'express';
import { notFoundError } from '../app-error';

export const notFound: RequestHandler = () => {
  throw notFoundError();
};
