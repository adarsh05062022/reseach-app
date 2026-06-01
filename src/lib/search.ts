import type { Paper, PaperStatus, Priority, Tag } from '@/db/types';

export type SortKey =
  | 'added_desc'
  | 'added_asc'
  | 'year_desc'
  | 'year_asc'
  | 'title_asc'
  | 'priority_desc';

export const SORT_LABELS: Record<SortKey, string> = {
  added_desc: 'Newest added',
  added_asc: 'Oldest added',
  year_desc: 'Year (newest)',
  year_asc: 'Year (oldest)',
  title_asc: 'Title (A–Z)',
  priority_desc: 'Priority (high first)',
};

export interface FilterState {
  query: string;
  statuses: PaperStatus[]; // empty = all
  tagIds: string[]; // empty = all; matches papers having ANY selected tag
  priorities: Priority[]; // empty = all
  yearMin: number | null;
  yearMax: number | null;
  sort: SortKey;
}

export function emptyFilters(): FilterState {
  return {
    query: '',
    statuses: [],
    tagIds: [],
    priorities: [],
    yearMin: null,
    yearMax: null,
    sort: 'added_desc',
  };
}

export function filtersActive(f: FilterState): boolean {
  return (
    f.query.trim() !== '' ||
    f.statuses.length > 0 ||
    f.tagIds.length > 0 ||
    f.priorities.length > 0 ||
    f.yearMin !== null ||
    f.yearMax !== null
  );
}

const PRIORITY_RANK: Record<Priority, number> = { high: 0, medium: 1, low: 2 };

export interface SearchIndex {
  /** tag ids attached to each paper */
  tagsByPaper: Map<string, string[]>;
  /** Tag lookup for resolving names in the search haystack */
  tagsById: Map<string, Tag>;
  /** concatenated note text per paper, lower-cased */
  noteTextByPaper: Map<string, string>;
}

function haystack(paper: Paper, index: SearchIndex): string {
  const tagNames = (index.tagsByPaper.get(paper.id) ?? [])
    .map((id) => index.tagsById.get(id)?.name ?? '')
    .join(' ');
  return [
    paper.title,
    paper.authors.join(' '),
    paper.abstract,
    paper.venue,
    paper.doi,
    tagNames,
    index.noteTextByPaper.get(paper.id) ?? '',
  ]
    .join(' ')
    .toLowerCase();
}

export function filterAndSort(
  papers: Paper[],
  filters: FilterState,
  index: SearchIndex,
): Paper[] {
  const tokens = filters.query.trim().toLowerCase().split(/\s+/).filter(Boolean);

  const filtered = papers.filter((p) => {
    if (filters.statuses.length && !filters.statuses.includes(p.status)) return false;
    if (filters.priorities.length && !filters.priorities.includes(p.priority))
      return false;
    if (filters.yearMin !== null && (p.year ?? -Infinity) < filters.yearMin)
      return false;
    if (filters.yearMax !== null && (p.year ?? Infinity) > filters.yearMax)
      return false;
    if (filters.tagIds.length) {
      const paperTags = index.tagsByPaper.get(p.id) ?? [];
      if (!filters.tagIds.some((t) => paperTags.includes(t))) return false;
    }
    if (tokens.length) {
      const hay = haystack(p, index);
      if (!tokens.every((t) => hay.includes(t))) return false;
    }
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    switch (filters.sort) {
      case 'added_asc':
        return a.added_at.localeCompare(b.added_at);
      case 'year_desc':
        return (b.year ?? -Infinity) - (a.year ?? -Infinity);
      case 'year_asc':
        return (a.year ?? Infinity) - (b.year ?? Infinity);
      case 'title_asc':
        return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
      case 'priority_desc':
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      case 'added_desc':
      default:
        return b.added_at.localeCompare(a.added_at);
    }
  });
  return sorted;
}
