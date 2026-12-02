import Search from '@mui/icons-material/Search';
import Box from '@mui/material/Box';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import TextField from '@mui/material/TextField';
import { useEffect, useState } from 'react';
import { useTaskFilters } from './use-task-filters';

const SEARCH_DELAY_MS = 300;
const SEARCH_MAX_LENGTH = 200;

const STATUS_TABS = [
  { value: 'all', label: 'All' },
  { value: 'active', label: 'Active' },
  { value: 'completed', label: 'Completed' },
] as const;

type StatusTab = (typeof STATUS_TABS)[number]['value'];

export function TaskFilters() {
  const { filters, setFilter } = useTaskFilters();
  const [search, setSearch] = useState(filters.q ?? '');
  const [searching, setSearching] = useState(search !== '');

  useEffect(() => {
    const q = search.trim();
    if (q === (filters.q ?? '')) return;

    const timer = setTimeout(() => {
      setFilter('q', q);
    }, SEARCH_DELAY_MS);
    return () => {
      clearTimeout(timer);
    };
  }, [search, filters.q, setFilter]);

  const toggleSearch = () => {
    if (searching) {
      setSearch('');
      setFilter('q', undefined);
    }
    setSearching(!searching);
  };

  return (
    <Box sx={{ mb: 1 }}>
      <Stack direction="row" sx={{ alignItems: 'center', gap: 1 }}>
        <Tabs
          aria-label="Show tasks by status"
          value={filters.status ?? 'all'}
          onChange={(_event, tab: StatusTab) => {
            setFilter('status', tab === 'all' ? undefined : tab);
          }}
          sx={{ flexGrow: 1, minWidth: 0 }}
        >
          {STATUS_TABS.map(({ value, label }) => (
            <Tab key={value} value={value} label={label} sx={{ minWidth: 44, px: 1.5 }} />
          ))}
        </Tabs>
        <IconButton
          aria-label="Search tasks"
          aria-expanded={searching}
          color={searching ? 'primary' : 'default'}
          onClick={toggleSearch}
          sx={{ mr: -1.25 }}
        >
          <Search />
        </IconButton>
      </Stack>
      {searching && (
        <TextField
          label="Search tasks"
          name="q"
          type="search"
          autoComplete="off"
          // A field that opens empty was just opened by the user; one that arrives with a search
          // from the URL must not take the focus.
          autoFocus={search === ''}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
          }}
          slotProps={{ htmlInput: { maxLength: SEARCH_MAX_LENGTH } }}
          fullWidth
          sx={{ mt: 1.5 }}
        />
      )}
    </Box>
  );
}
