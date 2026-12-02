import MoreVert from '@mui/icons-material/MoreVert';
import IconButton from '@mui/material/IconButton';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import { useState } from 'react';

export type Reorder = { onMoveUp?: () => void; onMoveDown?: () => void };

type TaskRowMenuProps = {
  title: string;
  reorder?: Reorder;
  onDelete: () => void;
};

export function TaskRowMenu({ title, reorder, onDelete }: TaskRowMenuProps) {
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);

  const choose = (action?: () => void) => () => {
    setAnchor(null);
    action?.();
  };

  return (
    <>
      <IconButton
        aria-label={`Actions for ${title}`}
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        onClick={(event) => {
          setAnchor(event.currentTarget);
        }}
        sx={{ color: 'text.secondary', mr: -1.25 }}
      >
        <MoreVert />
      </IconButton>
      <Menu anchorEl={anchor} open={anchor !== null} onClose={choose()}>
        {reorder && (
          <MenuItem disabled={!reorder.onMoveUp} onClick={choose(reorder.onMoveUp)}>
            Move up
          </MenuItem>
        )}
        {reorder && (
          <MenuItem disabled={!reorder.onMoveDown} onClick={choose(reorder.onMoveDown)}>
            Move down
          </MenuItem>
        )}
        {!reorder && (
          <MenuItem
            disabled
            sx={{
              typography: 'caption',
              color: 'text.secondary',
              '&.Mui-disabled': { opacity: 1 },
            }}
          >
            Show all tasks to reorder them.
          </MenuItem>
        )}
        <MenuItem onClick={choose(onDelete)} sx={{ color: 'error.main' }}>
          Delete
        </MenuItem>
      </Menu>
    </>
  );
}
