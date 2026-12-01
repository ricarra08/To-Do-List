import type { ErrorCode } from '@todo/contracts';
import { HttpResponse } from 'msw/http';

export const errorResponse = (status: number, code: ErrorCode, message: string) =>
  HttpResponse.json({ error: { code, message } }, { status });
