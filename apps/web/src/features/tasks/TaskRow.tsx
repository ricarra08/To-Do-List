import DeleteOutlined from '@mui/icons-material/DeleteOutlined';
import Checkbox from '@mui/material/Checkbox';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import type { Task } from '@todo/contracts';
import { useId } from 'react';
import { Link as RouterLink, useLocation } from 'react-router';
import { openedFromList, taskUrl } from './task-links';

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
  const { search } = useLocation();

  return (
    <ListItem
      disableGutters
      divider
      secondaryAction={
        <IconButton
          aria-label={`Delete ${task.title}`}
          onClick={onDelete}
          sx={{ color: 'text.secondary', mr: -1.25 }}
        >
          <DeleteOutlined />
        </IconButton>
      }
    >
      <Checkbox
        checked={task.completed}
        onChange={onToggle}
        slotProps={{ input: { 'aria-labelledby': titleId } }}
        sx={{ ml: -1.25, mr: 0.5 }}
      />
      <ListItemText
        primary={
          <Link
            component={RouterLink}
            to={taskUrl(task.id)}
            state={openedFromList(search)}
            color="inherit"
            underline="hover"
            sx={{ '&::after': { content: '""', position: 'absolute', inset: 0 } }}
          >
            {task.title}
          </Link>
        }
        secondary={task.priority === 'none' ? undefined : PRIORITY_LABELS[task.priority]}
        sx={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          minHeight: 44,
          my: 0,
        }}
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
