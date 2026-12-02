import {
  createTaskSchema,
  moveTaskSchema,
  taskFiltersSchema,
  updateTaskSchema,
} from '@todo/contracts';
import { Router, type Request } from 'express';
import { z } from 'zod';
import { parseParams, parseQuery, validateBody } from '../../middleware/validate';
import type { AuthService } from '../auth/auth.service';
import { requireSession, sessionUser } from '../auth/session.middleware';
import type { TasksService } from './tasks.service';

const taskParamsSchema = z.strictObject({ id: z.uuid() });

const taskId = (req: Request) => parseParams(taskParamsSchema, req).id;

export function tasksRoutes(tasks: TasksService, auth: AuthService) {
  const router = Router();

  router.use(requireSession(auth));

  router.get('/', async (req, res) => {
    res.json(await tasks.list(sessionUser(req).id, parseQuery(taskFiltersSchema, req)));
  });

  router.post(
    '/',
    validateBody(createTaskSchema, async (input, req, res) => {
      const task = await tasks.create(sessionUser(req).id, input);
      res.status(201).location(`/api/tasks/${task.id}`).json(task);
    }),
  );

  router.get('/:id', async (req, res) => {
    res.json(await tasks.get(sessionUser(req).id, taskId(req)));
  });

  router.patch(
    '/:id',
    validateBody(updateTaskSchema, async (update, req, res) => {
      res.json(await tasks.update(sessionUser(req).id, taskId(req), update));
    }),
  );

  router.put(
    '/:id/position',
    validateBody(moveTaskSchema, async (position, req, res) => {
      res.json(await tasks.move(sessionUser(req).id, taskId(req), position));
    }),
  );

  router.delete('/:id', async (req, res) => {
    await tasks.remove(sessionUser(req).id, taskId(req));
    res.sendStatus(204);
  });

  return router;
}
