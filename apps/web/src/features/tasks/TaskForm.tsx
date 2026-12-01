import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { prioritySchema, updateTaskSchema, type Task } from '@todo/contracts';
import { useState, type Dispatch, type SubmitEvent, type SetStateAction } from 'react';
import { z } from 'zod';
import { ConfirmDialog } from '../../components/ConfirmDialog';
import {
  changedElsewhere,
  editDraft,
  isBehind,
  rebaseDraft,
  shownValues,
  unsavedEdits,
  type TaskDraft,
  type TaskValues,
} from './task-draft';
import { useDeleteTask, useSaveTask } from './use-tasks';

type FieldErrors = Partial<Record<keyof TaskValues, string[]>>;

type TaskFormProps = {
  task: Task;
  draft: TaskDraft | null;
  onDraftChange: Dispatch<SetStateAction<TaskDraft | null>>;
  gone: boolean;
  onDeleted: () => void;
};

const PRIORITY_NAMES: Record<Task['priority'], string> = {
  none: 'None',
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export function TaskForm({ task, draft, onDraftChange, gone, onDeleted }: TaskFormProps) {
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const [failure, setFailure] = useState<string>();
  const [saved, setSaved] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const save = useSaveTask(task.id, setFailure);
  const remove = useDeleteTask(setFailure);

  const values = shownValues(draft, task);
  const unsaved = unsavedEdits(draft, task);
  const behind = isBehind(draft, task);
  const changedThere = changedElsewhere(draft, task);
  const canSave = Object.keys(unsaved).length > 0 && !save.isPending && !behind && !gone;

  const edit = (change: Partial<TaskValues>) => {
    onDraftChange((current) => editDraft(current, task, change));
    setFieldErrors((errors) =>
      Object.fromEntries(Object.entries(errors).filter(([field]) => !(field in change))),
    );
    setFailure(undefined);
    setSaved(false);
  };

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft) return;

    const parsed = updateTaskSchema.safeParse({ version: draft.base.version, ...unsaved });
    if (!parsed.success) {
      setFieldErrors(z.flattenError(parsed.error).fieldErrors);
      return;
    }

    setFailure(undefined);
    save.mutate(parsed.data, {
      onSuccess: () => {
        onDraftChange(null);
        setSaved(true);
      },
    });
  };

  return (
    <>
      <Stack component="form" noValidate onSubmit={handleSubmit} sx={{ gap: 2 }}>
        <TextField
          label="Title"
          name="title"
          autoComplete="off"
          value={values.title}
          onChange={(event) => {
            edit({ title: event.target.value });
          }}
          error={Boolean(fieldErrors.title)}
          helperText={fieldErrors.title?.[0]}
          fullWidth
        />
        <TextField
          label="Description"
          name="description"
          multiline
          minRows={4}
          value={values.description}
          onChange={(event) => {
            edit({ description: event.target.value });
          }}
          error={Boolean(fieldErrors.description)}
          helperText={fieldErrors.description?.[0]}
          fullWidth
        />
        <TextField
          label="Priority"
          name="priority"
          select
          slotProps={{ select: { native: true } }}
          value={values.priority}
          onChange={(event) => {
            edit({ priority: prioritySchema.parse(event.target.value) });
          }}
          fullWidth
        >
          {prioritySchema.options.map((priority) => (
            <option key={priority} value={priority}>
              {PRIORITY_NAMES[priority]}
            </option>
          ))}
        </TextField>
        <FormControlLabel
          label="Completed"
          control={
            <Checkbox
              name="completed"
              checked={values.completed}
              onChange={(_event, checked) => {
                edit({ completed: checked });
              }}
            />
          }
        />
        {gone && (
          <Alert severity="error">
            This task no longer exists, so your changes cannot be saved.
          </Alert>
        )}
        {!gone && behind && (
          <Alert severity="warning">
            <Box sx={{ mb: 1 }}>
              This task was changed somewhere else
              {changedThere.length > 0 && ` (${changedThere.join(', ')})`}. Load the latest version
              to keep your edits and save them.
            </Box>
            <Button
              color="inherit"
              variant="outlined"
              size="small"
              onClick={() => {
                onDraftChange((current) => current && rebaseDraft(current, task));
                setFailure(undefined);
              }}
            >
              Load the latest version
            </Button>
          </Alert>
        )}
        {!gone && !behind && failure && <Alert severity="error">{failure}</Alert>}
        {saved && (
          <Alert severity="success" role="status">
            Changes saved.
          </Alert>
        )}
        <Stack direction="row" sx={{ justifyContent: 'space-between', gap: 2 }}>
          <Button type="submit" variant="contained" disabled={!canSave}>
            Save
          </Button>
          {!gone && (
            <Button
              color="error"
              onClick={() => {
                setConfirmingDelete(true);
              }}
            >
              Delete
            </Button>
          )}
        </Stack>
      </Stack>
      <ConfirmDialog
        open={confirmingDelete}
        title="Delete this task?"
        confirmLabel="Delete"
        pending={remove.isPending}
        onCancel={() => {
          setConfirmingDelete(false);
        }}
        onConfirm={() => {
          remove.mutate(task.id, {
            onSuccess: onDeleted,
            onSettled: () => {
              setConfirmingDelete(false);
            },
          });
        }}
      >
        {task.title}
      </ConfirmDialog>
    </>
  );
}
