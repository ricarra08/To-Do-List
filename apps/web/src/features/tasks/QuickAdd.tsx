import Button from '@mui/material/Button';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import { createTaskSchema } from '@todo/contracts';
import { useRef, useState, type SubmitEvent } from 'react';
import { z } from 'zod';
import { useCreateTask, type ReportFailure } from './use-tasks';

export function QuickAdd({ onWriteFailed }: { onWriteFailed: ReportFailure }) {
  const [title, setTitle] = useState('');
  const [titleError, setTitleError] = useState<string>();
  const titleInput = useRef<HTMLInputElement>(null);
  const create = useCreateTask(onWriteFailed);

  const handleSubmit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();

    const parsed = createTaskSchema.safeParse({ title });
    if (!parsed.success) {
      setTitleError(z.flattenError(parsed.error).fieldErrors.title?.[0]);
      return;
    }

    create.mutate(
      { title: parsed.data.title },
      {
        onSuccess: () => {
          setTitle('');
          titleInput.current?.focus();
        },
      },
    );
  };

  return (
    <Stack
      component="form"
      direction="row"
      noValidate
      onSubmit={handleSubmit}
      sx={{ alignItems: 'flex-start', gap: 1, mb: 2 }}
    >
      <TextField
        label="New task"
        name="title"
        autoComplete="off"
        value={title}
        onChange={(event) => {
          setTitle(event.target.value);
          setTitleError(undefined);
        }}
        error={Boolean(titleError)}
        helperText={titleError}
        inputRef={titleInput}
        fullWidth
      />
      <Button type="submit" variant="contained" disabled={create.isPending} sx={{ height: 56 }}>
        Add
      </Button>
    </Stack>
  );
}
