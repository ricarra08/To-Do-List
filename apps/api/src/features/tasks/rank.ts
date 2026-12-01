import { generateKeyBetween } from 'fractional-indexing';
import { AppError } from '../../app-error';

const MAX_RANK_LENGTH = 128;

export function rankBetween(before: string | null, after: string | null): string {
  const rank = generateKeyBetween(before, after);

  if (rank.length > MAX_RANK_LENGTH) {
    throw new AppError(
      409,
      'RANK_LIMIT',
      'There is no room left between these two tasks. Move the task to a different position.',
    );
  }

  return rank;
}
