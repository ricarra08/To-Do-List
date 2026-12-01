import { taskSchema } from '@todo/contracts';
import { expect, it } from 'vitest';
import { toTaskDto } from './task.dto';

it('maps a row to the public task, with ISO timestamps and without the owner', () => {
  const row = {
    id: '3f0c1f3e-6f0a-4d5e-9c1b-2a7d8e9f0a1b',
    userId: '7b1e9c2d-4a5f-4c3b-8d2e-1f0a9b8c7d6e',
    title: 'Buy milk',
    description: 'two litres',
    priority: 'high' as const,
    completed: true,
    rank: 'a0',
    version: 3,
    createdAt: new Date('2026-11-30T12:00:00.000Z'),
    updatedAt: new Date('2026-12-01T08:30:00.000Z'),
  };

  const dto = toTaskDto(row);

  expect(taskSchema.parse(dto)).toEqual({
    id: row.id,
    title: 'Buy milk',
    description: 'two litres',
    priority: 'high',
    completed: true,
    rank: 'a0',
    version: 3,
    createdAt: '2026-11-30T12:00:00.000Z',
    updatedAt: '2026-12-01T08:30:00.000Z',
  });
});
