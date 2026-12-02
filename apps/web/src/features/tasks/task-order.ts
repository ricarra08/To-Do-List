import type { Task } from '@todo/contracts';

export function moveAfter(tasks: Task[], id: string, afterId: string | null): Task[] {
  const moving = tasks.find((task) => task.id === id);
  if (!moving) return tasks;

  const others = tasks.filter((task) => task !== moving);
  const anchorAt = others.findIndex((task) => task.id === afterId);
  return [...others.slice(0, anchorAt + 1), moving, ...others.slice(anchorAt + 1)];
}
