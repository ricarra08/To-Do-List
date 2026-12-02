import { describe, expect, it } from 'vitest';
import {
  createTaskSchema,
  moveTaskSchema,
  taskFiltersSchema,
  taskSchema,
  updateTaskSchema,
} from './tasks';

const USER_ID = '7b1e9c2d-4a5f-4c3b-8d2e-1f0a9b8c7d6e';

const TASK = {
  id: '3f0c1f3e-6f0a-4d5e-9c1b-2a7d8e9f0a1b',
  title: 'Buy milk',
  description: '',
  priority: 'none',
  completed: false,
  rank: 'a0',
  version: 1,
  createdAt: '2026-11-30T12:00:00.000Z',
  updatedAt: '2026-11-30T12:00:00.000Z',
};

describe('taskSchema', () => {
  it('accepts the nine public fields', () => {
    expect(taskSchema.parse(TASK)).toEqual(TASK);
  });

  it.each([
    ['an owner field', { ...TASK, userId: USER_ID }],
    ['a version of zero', { ...TASK, version: 0 }],
    ['a fractional version', { ...TASK, version: 1.5 }],
    ['an unknown priority', { ...TASK, priority: 'urgent' }],
    ['a timestamp that is not ISO 8601', { ...TASK, createdAt: 'yesterday' }],
    ['a timestamp with a local offset', { ...TASK, updatedAt: '2026-11-30T12:00:00+01:00' }],
  ])('rejects %s', (_label, task) => {
    expect(taskSchema.safeParse(task).success).toBe(false);
  });
});

describe('createTaskSchema', () => {
  it('trims the title and applies the defaults', () => {
    expect(createTaskSchema.parse({ title: '  Buy milk ' })).toEqual({
      title: 'Buy milk',
      description: '',
      priority: 'none',
    });
  });

  it('keeps the description exactly as sent, and the priority', () => {
    const task = { title: 'Buy milk', description: '  two litres\n', priority: 'high' };

    expect(createTaskSchema.parse(task)).toEqual(task);
  });

  it('accepts a title of 200 characters and a description of 5,000', () => {
    const task = { title: 'x'.repeat(200), description: 'x'.repeat(5000) };

    expect(createTaskSchema.safeParse(task).success).toBe(true);
  });

  it.each([
    ['a missing title', {}],
    ['an empty title', { title: '' }],
    ['a title of only spaces', { title: '   ' }],
    ['a title over 200 characters', { title: 'x'.repeat(201) }],
    ['a description over 5,000 characters', { title: 'Buy milk', description: 'x'.repeat(5001) }],
    ['an unknown priority', { title: 'Buy milk', priority: 'urgent' }],
    ['a rank', { title: 'Buy milk', rank: 'a0' }],
    ['an owner', { title: 'Buy milk', userId: USER_ID }],
    ['a completed flag', { title: 'Buy milk', completed: true }],
  ])('rejects %s', (_label, task) => {
    expect(createTaskSchema.safeParse(task).success).toBe(false);
  });
});

describe('updateTaskSchema', () => {
  it.each([
    ['a title', { title: 'Buy oat milk' }],
    ['a description', { description: 'two litres' }],
    ['an emptied description', { description: '' }],
    ['a priority', { priority: 'low' }],
    ['a completed flag', { completed: false }],
  ])('accepts a version with %s', (_label, change) => {
    expect(updateTaskSchema.parse({ version: 3, ...change })).toEqual({ version: 3, ...change });
  });

  it('trims a new title', () => {
    expect(updateTaskSchema.parse({ version: 1, title: ' Buy oat milk ' })).toEqual({
      version: 1,
      title: 'Buy oat milk',
    });
  });

  it.each([
    ['a missing version', { completed: true }],
    ['a version of zero', { version: 0, completed: true }],
    ['a fractional version', { version: 1.5, completed: true }],
    ['a version sent as text', { version: '1', completed: true }],
    ['no field to change', { version: 1 }],
    ['a title of only spaces', { version: 1, title: '  ' }],
    ['a title over 200 characters', { version: 1, title: 'x'.repeat(201) }],
    ['a description over 5,000 characters', { version: 1, description: 'x'.repeat(5001) }],
    ['an unknown priority', { version: 1, priority: 'urgent' }],
    ['a rank', { version: 1, completed: true, rank: 'a0' }],
    ['an owner', { version: 1, completed: true, userId: USER_ID }],
  ])('rejects %s', (_label, change) => {
    expect(updateTaskSchema.safeParse(change).success).toBe(false);
  });
});

describe('moveTaskSchema', () => {
  it.each([
    ['the task to follow', { afterId: TASK.id }],
    ['null, for the top', { afterId: null }],
  ])('accepts %s', (_label, position) => {
    expect(moveTaskSchema.parse(position)).toEqual(position);
  });

  it.each([
    ['no afterId', {}],
    ['a malformed id', { afterId: 'first' }],
    ['a rank', { afterId: null, rank: 'a0' }],
    ['an owner', { afterId: null, userId: USER_ID }],
  ])('rejects %s', (_label, position) => {
    expect(moveTaskSchema.safeParse(position).success).toBe(false);
  });
});

describe('taskFiltersSchema', () => {
  it.each([
    ['no filter', {}],
    ['a search', { q: 'milk' }],
    ['a search of 200 characters', { q: 'x'.repeat(200) }],
    ['a status', { status: 'active' }],
    ['a priority', { priority: 'high' }],
    ['all three', { q: 'milk', status: 'completed', priority: 'none' }],
  ])('accepts %s', (_label, filters) => {
    expect(taskFiltersSchema.parse(filters)).toEqual(filters);
  });

  it('trims the search, and drops one that is empty', () => {
    expect(taskFiltersSchema.parse({ q: '  milk ' })).toEqual({ q: 'milk' });
    expect(taskFiltersSchema.parse({ q: '   ', status: 'active' })).toEqual({ status: 'active' });
  });

  it.each([
    ['a search over 200 characters', { q: 'x'.repeat(201) }],
    ['an unknown status', { status: 'done' }],
    ['an unknown priority', { priority: 'urgent' }],
    ['an unknown field', { sort: 'title' }],
    ['a repeated search', { q: ['milk', 'bread'] }],
  ])('rejects %s', (_label, filters) => {
    expect(taskFiltersSchema.safeParse(filters).success).toBe(false);
  });
});
