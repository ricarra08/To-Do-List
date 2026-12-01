import { describe, expect, it } from 'vitest';
import { rankBetween } from './rank';

const errorFrom = (action: () => unknown): unknown => {
  try {
    action();
  } catch (error) {
    return error;
  }
  return undefined;
};

describe('rankBetween', () => {
  it('returns a key for an empty list', () => {
    expect(rankBetween(null, null)).toMatch(/^[0-9A-Za-z]+$/);
  });

  it('puts a key above the first one', () => {
    const first = rankBetween(null, null);

    expect(rankBetween(null, first) < first).toBe(true);
  });

  it('puts a key below the last one', () => {
    const last = rankBetween(null, null);

    expect(rankBetween(last, null) > last).toBe(true);
  });

  it('puts a key strictly between two neighbours', () => {
    const upper = rankBetween(null, null);
    const lower = rankBetween(upper, null);

    const middle = rankBetween(upper, lower);

    expect(upper < middle && middle < lower).toBe(true);
  });

  it('orders by character code, so an upper-case key sorts before a lower-case one', () => {
    const middle = rankBetween('Zz', 'a0');

    expect('Zz' < middle && middle < 'a0').toBe(true);
    expect(['a0', middle, 'Zz'].sort()).toEqual(['Zz', middle, 'a0']);
  });

  it('keeps a hundred insertions at the top unique and in order', () => {
    const newestFirst = Array.from({ length: 100 }).reduce<string[]>(
      (ranks) => [rankBetween(null, ranks[0] ?? null), ...ranks],
      [],
    );

    expect(new Set(newestFirst).size).toBe(100);
    expect(newestFirst).toEqual([...newestFirst].sort());
  });

  it('returns a key of exactly 128 characters', () => {
    const before = `a0${'V'.repeat(125)}`;
    const after = `a0${'V'.repeat(124)}W`;

    expect(rankBetween(before, after)).toHaveLength(128);
  });

  it('refuses a key longer than 128 characters with RANK_LIMIT', () => {
    const before = `a0${'V'.repeat(126)}`;
    const after = `a0${'V'.repeat(125)}W`;

    expect(errorFrom(() => rankBetween(before, after))).toMatchObject({
      status: 409,
      code: 'RANK_LIMIT',
    });
  });
});
