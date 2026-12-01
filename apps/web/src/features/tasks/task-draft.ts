import type { Task } from '@todo/contracts';

const TASK_FIELDS = ['title', 'description', 'priority', 'completed'] as const;

type TaskField = (typeof TASK_FIELDS)[number];

export type TaskValues = Pick<Task, TaskField>;

export type TaskDraft = { base: Task; edits: Partial<TaskValues> };

const comparable = (field: TaskField, value: TaskValues[TaskField]) =>
  field === 'title' && typeof value === 'string' ? value.trim() : value;

export function editDraft(
  draft: TaskDraft | null,
  task: Task,
  change: Partial<TaskValues>,
): TaskDraft | null {
  const base = draft?.base ?? task;
  const edits = { ...draft?.edits, ...change };

  for (const field of TASK_FIELDS) {
    if (edits[field] === base[field]) delete edits[field];
  }

  return Object.keys(edits).length > 0 ? { base, edits } : null;
}

export function shownValues(draft: TaskDraft | null, task: Task): TaskValues {
  const { title, description, priority, completed } = draft?.base ?? task;
  return { title, description, priority, completed, ...draft?.edits };
}

export function unsavedEdits(draft: TaskDraft | null, task: Task): Partial<TaskValues> {
  const unsaved = { ...draft?.edits };

  for (const field of TASK_FIELDS) {
    const edit = unsaved[field];
    if (edit !== undefined && comparable(field, edit) === comparable(field, task[field])) {
      delete unsaved[field];
    }
  }

  return unsaved;
}
