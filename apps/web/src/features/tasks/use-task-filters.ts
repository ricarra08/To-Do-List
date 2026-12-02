import { taskFiltersSchema, type TaskFilters } from '@todo/contracts';
import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

const { q, status, priority } = taskFiltersSchema.shape;

export function useTaskFilters() {
  const [params, setParams] = useSearchParams();

  const filters: TaskFilters = {
    q: q.safeParse(params.get('q') ?? undefined).data,
    status: status.safeParse(params.get('status') ?? undefined).data,
    priority: priority.safeParse(params.get('priority') ?? undefined).data,
  };

  const setFilter = useCallback(
    (name: keyof TaskFilters, value: string | undefined) => {
      setParams(
        (current) => {
          const next = new URLSearchParams(current);
          if (value) next.set(name, value);
          else next.delete(name);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  return { filters, setFilter };
}
