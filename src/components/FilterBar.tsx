import { useState } from 'react';
import {
  STATUSES,
  PRIORITIES,
  STATUS_LABEL,
  PRIORITY_LABEL,
} from '@/db/types';
import type { PaperStatus, Priority, Tag } from '@/db/types';
import {
  SORT_LABELS,
  filtersActive,
  type FilterState,
  type SortKey,
} from '@/lib/search';
import { SearchIcon, FilterIcon, CloseIcon } from './ui/icons';

function ToggleChip({
  active,
  onClick,
  children,
  color,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
  color?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`chip border transition ${
        active
          ? 'border-transparent text-white'
          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
      }`}
      style={active ? { backgroundColor: color ?? '#1f43f5' } : undefined}
    >
      {children}
    </button>
  );
}

export function FilterBar({
  filters,
  onChange,
  tags,
  inputRef,
}: {
  filters: FilterState;
  onChange: (f: FilterState) => void;
  tags: Tag[];
  inputRef?: React.RefObject<HTMLInputElement>;
}) {
  const [expanded, setExpanded] = useState(false);

  function toggleIn<T>(list: T[], value: T): T[] {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }

  const activeCount =
    filters.statuses.length +
    filters.priorities.length +
    filters.tagIds.length +
    (filters.yearMin !== null ? 1 : 0) +
    (filters.yearMax !== null ? 1 : 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            ref={inputRef}
            className="input pl-9"
            placeholder="Search title, authors, abstract, tags, notes…  ( / )"
            value={filters.query}
            onChange={(e) => onChange({ ...filters, query: e.target.value })}
            aria-label="Search papers"
          />
          {filters.query && (
            <button
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-1 text-slate-400 hover:bg-slate-100"
              onClick={() => onChange({ ...filters, query: '' })}
              aria-label="Clear search"
            >
              <CloseIcon className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          className={`btn-secondary relative ${expanded ? 'border-brand-400 text-brand-700' : ''}`}
          onClick={() => setExpanded((e) => !e)}
          aria-expanded={expanded}
        >
          <FilterIcon className="h-4 w-4" /> Filters
          {activeCount > 0 && (
            <span className="ml-1 rounded-full bg-brand-600 px-1.5 text-xs text-white">
              {activeCount}
            </span>
          )}
        </button>

        <select
          className="input h-[38px] w-auto py-1.5"
          value={filters.sort}
          onChange={(e) => onChange({ ...filters, sort: e.target.value as SortKey })}
          aria-label="Sort papers"
        >
          {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
            <option key={k} value={k}>
              {SORT_LABELS[k]}
            </option>
          ))}
        </select>
      </div>

      {expanded && (
        <div className="animate-fade-in space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400">
              Status
            </span>
            <div className="flex flex-wrap gap-1.5">
              {STATUSES.map((s) => (
                <ToggleChip
                  key={s}
                  active={filters.statuses.includes(s)}
                  onClick={() =>
                    onChange({ ...filters, statuses: toggleIn(filters.statuses, s) as PaperStatus[] })
                  }
                >
                  {STATUS_LABEL[s]}
                </ToggleChip>
              ))}
            </div>
          </div>

          <div>
            <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400">
              Priority
            </span>
            <div className="flex flex-wrap gap-1.5">
              {PRIORITIES.map((p) => (
                <ToggleChip
                  key={p}
                  active={filters.priorities.includes(p)}
                  onClick={() =>
                    onChange({ ...filters, priorities: toggleIn(filters.priorities, p) as Priority[] })
                  }
                >
                  {PRIORITY_LABEL[p]}
                </ToggleChip>
              ))}
            </div>
          </div>

          {tags.length > 0 && (
            <div>
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400">
                Tags
              </span>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <ToggleChip
                    key={t.id}
                    active={filters.tagIds.includes(t.id)}
                    color={t.color}
                    onClick={() =>
                      onChange({ ...filters, tagIds: toggleIn(filters.tagIds, t.id) })
                    }
                  >
                    {t.name}
                  </ToggleChip>
                ))}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-slate-400">
                Year range
              </span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  className="input h-9 w-24 py-1.5"
                  placeholder="From"
                  value={filters.yearMin ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...filters,
                      yearMin: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  aria-label="Year from"
                />
                <span className="text-slate-400">–</span>
                <input
                  type="number"
                  className="input h-9 w-24 py-1.5"
                  placeholder="To"
                  value={filters.yearMax ?? ''}
                  onChange={(e) =>
                    onChange({
                      ...filters,
                      yearMax: e.target.value ? Number(e.target.value) : null,
                    })
                  }
                  aria-label="Year to"
                />
              </div>
            </div>
            <div className="flex-1" />
            {filtersActive(filters) && (
              <button
                className="btn-ghost text-slate-500"
                onClick={() =>
                  onChange({
                    ...filters,
                    statuses: [],
                    priorities: [],
                    tagIds: [],
                    yearMin: null,
                    yearMax: null,
                    query: '',
                  })
                }
              >
                <CloseIcon className="h-4 w-4" /> Clear all
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
