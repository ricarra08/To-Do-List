import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import Checkbox from '@mui/material/Checkbox';
import IconButton from '@mui/material/IconButton';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import type { Task } from '@todo/contracts';
import { useId } from 'react';

const PRIORITY_LABELS: Record<Exclude<Task['priority'], 'none'>, string> = {
  low: 'Low priority',
  medium: 'Medium priority',
  high: 'High priority',
};

type TaskRowProps = {
  task: Task;
  onToggle: () => void;
  onDelete: () => void;
};

export function TaskRow({ task, onToggle, onDelete }: TaskRowProps) {
  const titleId = useId();

  return (
    <ListItem
      disableGutters
      secondaryAction={
        <IconButton aria-label={`Delete ${task.title}`} onClick={onDelete}>
          <DeleteOutlined />
        </IconButton>
      }
    >
      <Checkbox
        edge="start"
        checked={task.completed}
        onChange={onToggle}
        slotProps={{ input: { 'aria-labelledby': titleId } }}
      />
      <ListItemText
        primary={task.title}
        secondary={task.priority === 'none' ? undefined : PRIORITY_LABELS[task.priority]}
        slotProps={{
          primary: {
            id: titleId,
            sx: {
              overflowWrap: 'anywhere',
              ...(task.completed && { color: 'text.secondary', textDecoration: 'line-through' }),
            },
          },
        }}
      />
    </ListItem>
  );
}
