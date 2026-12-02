import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import List from '@mui/material/List';
import Typography from '@mui/material/Typography';
import type { Task } from '@todo/contracts';
import { useState } from 'react';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import { TaskRow } from './TaskRow';
import { useTaskFilters } from './use-task-filters';
import { useDeleteTask, useTasks, useToggleTask, type ReportFailure } from './use-tasks';

export function TaskList({ onWriteFailed }: { onWriteFailed: ReportFailure }) {
  const { filters } = useTaskFilters();
  const tasks = useTasks(filters);
  const toggle = useToggleTask(onWriteFailed);
  const remove = useDeleteTask(onWriteFailed);
  const [taskToDelete, setTaskToDelete] = useState<Task>();
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  if (!tasks.data) {
    if (tasks.isError && !tasks.isFetching) {
      return (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => void tasks.refetch()}>
              Try again
            </Button>
          }
        >
          Your tasks could not be loaded.
        </Alert>
      );
    }

    return (
      <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}>
        <CircularProgress aria-label="Loading tasks" />
      </Box>
    );
  }

  return (
    <>
      {tasks.data.length === 0 ? (
        <Typography color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
          {Object.values(filters).some(Boolean)
            ? 'No tasks match.'
            : 'No tasks yet. Add your first one above.'}
        </Typography>
      ) : (
        <List disablePadding>
          {tasks.data.map((task) => (
            <TaskRow
              key={task.id}
              task={task}
              onToggle={() => {
                toggle.mutate(task.id);
              }}
              onDelete={() => {
                setTaskToDelete(task);
                setConfirmingDelete(true);
              }}
            />
          ))}
        </List>
      )}
      {taskToDelete && (
        <ConfirmDialog
          open={confirmingDelete}
          title="Delete this task?"
          confirmLabel="Delete"
          pending={remove.isPending}
          onCancel={() => {
            setConfirmingDelete(false);
          }}
          onConfirm={() => {
            remove.mutate(taskToDelete.id, {
              onSettled: () => {
                setConfirmingDelete(false);
              },
            });
          }}
        >
          {taskToDelete.title}
        </ConfirmDialog>
      )}
    </>
  );
}
