import { z } from 'zod';

export const prioritySchema = z.enum(['none', 'low', 'medium', 'high']);

export type Priority = z.infer<typeof prioritySchema>;

const title = z
  .string()
  .trim()
  .min(1, 'Enter a title.')
  .max(200, 'Use 200 characters or fewer for the title.');

const description = z.string().max(5000, 'Use 5,000 characters or fewer for the description.');

const version = z.int().positive();

export const taskSchema = z.strictObject({
  id: z.uuid(),
  title: z.string(),
  description: z.string(),
  priority: prioritySchema,
  completed: z.boolean(),
  rank: z.string(),
  version,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
});

export type Task = z.infer<typeof taskSchema>;

export const createTaskSchema = z.strictObject({
  title,
  description: description.default(''),
  priority: prioritySchema.default('none'),
});

export type CreateTaskInput = z.input<typeof createTaskSchema>;
export type CreateTaskRequest = z.infer<typeof createTaskSchema>;

export const updateTaskSchema = z
  .strictObject({
    version,
    title: title.optional(),
    description: description.optional(),
    priority: prioritySchema.optional(),
    completed: z.boolean().optional(),
  })
  .refine(
    (update) =>
      update.title !== undefined ||
      update.description !== undefined ||
      update.priority !== undefined ||
      update.completed !== undefined,
    { error: 'Send at least one field to change.' },
  );

export type UpdateTaskRequest = z.infer<typeof updateTaskSchema>;

export const moveTaskSchema = z.strictObject({ afterId: z.uuid().nullable() });

export type MoveTaskRequest = z.infer<typeof moveTaskSchema>;

export const taskFiltersSchema = z.strictObject({
  q: z
    .string()
    .trim()
    .max(200)
    .transform((q) => q || undefined)
    .optional(),
  status: z.enum(['active', 'completed']).optional(),
  priority: prioritySchema.optional(),
});

export type TaskFilters = z.infer<typeof taskFiltersSchema>;
