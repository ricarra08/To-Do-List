import type { Task } from '@todo/contracts';
import { describe, expect, it } from 'vitest';
import { buildTask } from '../../test/task-handlers';
import { moveAfter } from './task-order';

const first = buildTask('First');
const second = buildTask('Second');
const third = buildTask('Third');
const tasks = [first, second, third];

const titles = (list: Task[]) => list.map((task) => task.title);

describe('moveAfter', () => {
  it.each([
    ['to the top', third, null, ['Third', 'First', 'Second']],
    ['to the middle', third, first, ['First', 'Third', 'Second']],
    ['to the bottom', first, third, ['Second', 'Third', 'First']],
    ['where it already is', second, first, ['First', 'Second', 'Third']],
  ])('puts a task %s', (_label, task, after, expected) => {
    expect(titles(moveAfter(tasks, task.id, after?.id ?? null))).toEqual(expected);
  });

  it('leaves the list it was given untouched', () => {
    moveAfter(tasks, third.id, null);

    expect(tasks).toEqual([first, second, third]);
  });
});
