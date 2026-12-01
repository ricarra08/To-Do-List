import ArrowBack from '@mui/icons-material/ArrowBack';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import { taskSchema } from '@todo/contracts';
import { useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate, useParams, type To } from 'react-router';
import { Page } from '../../components/Page';
import { ApiError } from '../../lib/api-client';
import { hasUnsavedEdits, type TaskDraft } from './task-draft';
import { listUrl } from './task-links';
import { TaskForm } from './TaskForm';
import { useTask } from './use-tasks';

const isNotFound = (error: Error | null) => error instanceof ApiError && error.code === 'NOT_FOUND';

function BackToTasks({ to }: { to: To }) {
  return (
    <Button component={RouterLink} to={to} startIcon={<ArrowBack />} sx={{ ml: -1 }}>
      Back to tasks
    </Button>
  );
}

function TaskNotFound() {
  return (
    <Page>
      <Typography component="h1" variant="h4" gutterBottom>
        Task not found
      </Typography>
      <Typography color="text.secondary" sx={{ mb: 2 }}>
        It may have been deleted.
      </Typography>
      <BackToTasks to="/tasks" />
    </Page>
  );
}

function TaskDetail({ id }: { id: string }) {
  const task = useTask(id);
  const [draft, setDraft] = useState<TaskDraft | null>(null);
  const navigate = useNavigate();
  const linkState: unknown = useLocation().state;
  const tasksUrl = listUrl(linkState);
  const gone = isNotFound(task.error);

  if (gone && !(task.data && hasUnsavedEdits(draft, task.data))) return <TaskNotFound />;

  return (
    <Page>
      <BackToTasks to={tasksUrl} />
      <Typography component="h1" variant="h4" sx={{ mt: 1, mb: 3 }}>
        Edit task
      </Typography>
      {task.data && (
        <TaskForm
          task={task.data}
          draft={draft}
          onDraftChange={setDraft}
          gone={gone}
          onDeleted={() => void navigate(tasksUrl, { replace: true })}
        />
      )}
      {!task.data && task.isError && !task.isFetching && (
        <Alert
          severity="error"
          action={
            <Button color="inherit" size="small" onClick={() => void task.refetch()}>
              Try again
            </Button>
          }
        >
          This task could not be loaded.
        </Alert>
      )}
      {!task.data && !(task.isError && !task.isFetching) && (
        <Box sx={{ display: 'grid', placeItems: 'center', py: 4 }}>
          <CircularProgress aria-label="Loading task" />
        </Box>
      )}
    </Page>
  );
}

export function TaskDetailPage() {
  const id = taskSchema.shape.id.safeParse(useParams().id);
  return id.success ? <TaskDetail key={id.data} id={id.data} /> : <TaskNotFound />;
}
