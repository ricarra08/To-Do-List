import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import DragIndicator from '@mui/icons-material/DragIndicator';
import Checkbox from '@mui/material/Checkbox';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import ListItem from '@mui/material/ListItem';
import ListItemText from '@mui/material/ListItemText';
import type { Task } from '@todo/contracts';
import { useId } from 'react';
import { Link as RouterLink, useLocation } from 'react-router';
import { openedFromList, taskUrl } from './task-links';
import { TaskRowMenu, type Reorder } from './TaskRowMenu';

const PRIORITY_LABELS: Record<Exclude<Task['priority'], 'none'>, string> = {
  low: 'Low priority',
  medium: 'Medium priority',
  high: 'High priority',
};

type TaskRowProps = {
  task: Task;
  onToggle: () => void;
  onDelete: () => void;
  reorder?: Reorder;
};

export function TaskRow({ task, onToggle, onDelete, reorder }: TaskRowProps) {
  const titleId = useId();
  const { search } = useLocation();
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: task.id, disabled: !reorder });

  return (
    <ListItem
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      disableGutters
      divider
      secondaryAction={<TaskRowMenu title={task.title} reorder={reorder} onDelete={onDelete} />}
      sx={isDragging ? { zIndex: 1, bgcolor: 'background.paper' } : undefined}
    >
      {reorder && (
        <IconButton
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Reorder ${task.title}`}
          sx={{ color: 'text.secondary', cursor: 'grab', touchAction: 'none', ml: -1.25 }}
        >
          <DragIndicator />
        </IconButton>
      )}
      <Checkbox
        checked={task.completed}
        onChange={onToggle}
        slotProps={{ input: { 'aria-labelledby': titleId } }}
        sx={{ ml: reorder ? -1.5 : -1.25, mr: 0.5 }}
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
