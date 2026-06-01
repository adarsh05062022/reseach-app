import { useEffect, useMemo, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useUserId } from '@/lib/auth';
import {
  useAllPapers,
  useNotesForUser,
  usePaperTags,
  useTags,
  useWorkspaces,
} from '@/lib/hooks';
import { setStatus } from '@/lib/papers';
import {
  emptyFilters,
  filterAndSort,
  filtersActive,
  type FilterState,
  type SearchIndex,
} from '@/lib/search';
import type { Paper, PaperStatus, Tag } from '@/db/types';
import { FilterBar } from '@/components/FilterBar';
import { PaperList } from '@/components/PaperList';
import { PaperForm } from '@/components/PaperForm';
import { PaperDetail } from '@/components/PaperDetail';
import { ExportMenu } from '@/components/ExportMenu';
import { ProgressBar, countByStatus } from '@/components/ProgressBar';
import { Spinner } from '@/components/ui/Spinner';
import { PlusIcon, BookIcon, ArchiveIcon } from '@/components/ui/icons';

export default function LibraryView({ scope }: { scope: 'all' | 'workspace' }) {
  const userId = useUserId();
  const { workspaceId } = useParams();
  const workspaces = useWorkspaces();
  const allPapers = useAllPapers();
  const tags = useTags();
  const paperTags = usePaperTags();
  const notes = useNotesForUser();

  const [filters, setFilters] = useState<FilterState>(emptyFilters());
  const [formOpen, setFormOpen] = useState(false);
  const [editingPaper, setEditingPaper] = useState<Paper | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const currentWorkspace =
    scope === 'workspace' ? workspaces?.find((w) => w.id === workspaceId) : undefined;

  // Reset transient UI when navigating between workspaces.
  useEffect(() => {
    setFilters(emptyFilters());
    setSelectedId(null);
  }, [scope, workspaceId]);

  // Keyboard shortcuts: "/" focuses search, "n" adds a paper.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement;
      const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable;
      if (typing) return;
      if (e.key === '/') {
        e.preventDefault();
        searchRef.current?.focus();
      } else if (e.key === 'n') {
        e.preventDefault();
        setEditingPaper(null);
        setFormOpen(true);
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const scopedPapers = useMemo(() => {
    if (!allPapers) return undefined;
    if (scope === 'all') return allPapers;
    return allPapers.filter((p) => p.workspace_id === workspaceId);
  }, [allPapers, scope, workspaceId]);

  // Build lookup maps for tags and note search text.
  const { tagsById, tagIdsByPaper, resolvedTagsByPaper, noteTextByPaper } = useMemo(() => {
    const tagsById = new Map<string, Tag>((tags ?? []).map((t) => [t.id, t]));
    const tagIdsByPaper = new Map<string, string[]>();
    for (const link of paperTags ?? []) {
      const arr = tagIdsByPaper.get(link.paper_id) ?? [];
      arr.push(link.tag_id);
      tagIdsByPaper.set(link.paper_id, arr);
    }
    const resolvedTagsByPaper = new Map<string, Tag[]>();
    for (const [pid, ids] of tagIdsByPaper) {
      resolvedTagsByPaper.set(
        pid,
        ids.map((id) => tagsById.get(id)).filter((t): t is Tag => !!t),
      );
    }
    const noteTextByPaper = new Map<string, string>();
    for (const n of notes ?? []) {
      noteTextByPaper.set(
        n.paper_id,
        (noteTextByPaper.get(n.paper_id) ?? '') + ' ' + n.body.toLowerCase(),
      );
    }
    return { tagsById, tagIdsByPaper, resolvedTagsByPaper, noteTextByPaper };
  }, [tags, paperTags, notes]);

  const searchIndex: SearchIndex = {
    tagsByPaper: tagIdsByPaper,
    tagsById,
    noteTextByPaper,
  };

  const filtered = useMemo(() => {
    if (!scopedPapers) return [];
    return filterAndSort(scopedPapers, filters, searchIndex);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopedPapers, filters, tagIdsByPaper, tagsById, noteTextByPaper]);

  const workspacesById = useMemo(
    () => new Map((workspaces ?? []).map((w) => [w.id, w])),
    [workspaces],
  );

  const selectedPaper = selectedId
    ? (allPapers?.find((p) => p.id === selectedId) ?? null)
    : null;

  // If the selected paper disappears (deleted), close the detail view.
  useEffect(() => {
    if (selectedId && allPapers && !allPapers.find((p) => p.id === selectedId)) {
      setSelectedId(null);
    }
  }, [allPapers, selectedId]);

  const loading =
    !workspaces || !allPapers || !tags || !paperTags || !notes || !scopedPapers;

  // Guard against a workspace id that doesn't exist.
  if (scope === 'workspace' && workspaces && !currentWorkspace) {
    return (
      <div className="p-8 text-center">
        <p className="text-slate-500">This workspace no longer exists.</p>
      </div>
    );
  }

  const defaultWorkspaceId =
    currentWorkspace?.id ??
    workspaces?.find((w) => w.is_default)?.id ??
    workspaces?.[0]?.id ??
    '';

  const counts = scopedPapers ? countByStatus(scopedPapers) : undefined;

  return (
    <div className="mx-auto max-w-6xl px-4 py-5 sm:px-6 sm:py-6">
      {/* Header */}
      <div className="mb-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              {scope === 'all' ? (
                <BookIcon className="h-6 w-6 text-brand-600" />
              ) : (
                <span
                  className="h-4 w-4 shrink-0 rounded-full"
                  style={{ backgroundColor: currentWorkspace?.color }}
                />
              )}
              <h1 className="truncate text-2xl font-bold text-slate-900">
                {scope === 'all' ? 'All Papers' : currentWorkspace?.name}
              </h1>
              {currentWorkspace?.archived && (
                <span className="chip bg-slate-100 text-slate-500">
                  <ArchiveIcon className="h-3.5 w-3.5" /> Archived
                </span>
              )}
            </div>
            {scope === 'workspace' && currentWorkspace?.description && (
              <p className="mt-1 max-w-2xl text-sm text-slate-500">
                {currentWorkspace.description}
              </p>
            )}
            {scope === 'all' && (
              <p className="mt-1 text-sm text-slate-500">
                Every paper across all your workspaces.
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            <ExportMenu
              papers={filtered}
              name={scope === 'all' ? 'library' : (currentWorkspace?.name ?? 'workspace')}
            />
            <button
              className="btn-primary"
              onClick={() => {
                setEditingPaper(null);
                setFormOpen(true);
              }}
            >
              <PlusIcon className="h-4 w-4" /> Add paper
            </button>
          </div>
        </div>

        {counts && counts.total > 0 && (
          <div className="mt-4 max-w-md">
            <ProgressBar counts={counts} />
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="mb-4">
        <FilterBar filters={filters} onChange={setFilters} tags={tags ?? []} inputRef={searchRef} />
      </div>

      {/* Content */}
      {loading ? (
        <div className="flex justify-center py-20">
          <Spinner label="Loading papers…" />
        </div>
      ) : scopedPapers.length === 0 ? (
        <EmptyState
          onAdd={() => {
            setEditingPaper(null);
            setFormOpen(true);
          }}
        />
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 p-10 text-center">
          <p className="text-slate-500">No papers match your filters.</p>
          {filtersActive(filters) && (
            <button
              className="btn-secondary mt-3"
              onClick={() => setFilters(emptyFilters())}
            >
              Clear filters
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="mb-3 text-sm text-slate-400">
            {filtered.length} paper{filtered.length === 1 ? '' : 's'}
            {filtersActive(filters) && scopedPapers.length !== filtered.length
              ? ` of ${scopedPapers.length}`
              : ''}
          </p>
          <PaperList
            papers={filtered}
            tagsByPaper={resolvedTagsByPaper}
            workspacesById={workspacesById}
            showWorkspace={scope === 'all'}
            signature={`${scope}:${workspaceId ?? ''}:${JSON.stringify(filters)}`}
            onOpen={(p) => setSelectedId(p.id)}
            onStatusChange={(p, s: PaperStatus) => setStatus(p.id, s)}
          />
        </>
      )}

      {/* Modals */}
      <PaperForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        userId={userId}
        defaultWorkspaceId={editingPaper?.workspace_id ?? defaultWorkspaceId}
        paper={editingPaper}
        onSaved={(id) => {
          if (!editingPaper) setSelectedId(id);
        }}
      />

      <PaperDetail
        paper={selectedPaper}
        userId={userId}
        onClose={() => setSelectedId(null)}
        onEdit={(p) => {
          // Close the detail view before opening the edit form so the two
          // modals never stack (avoids Escape/scroll-lock conflicts).
          setSelectedId(null);
          setEditingPaper(p);
          setFormOpen(true);
        }}
      />
    </div>
  );
}

function EmptyState({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-16 text-center">
      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
        <BookIcon className="h-7 w-7" />
      </div>
      <h2 className="text-lg font-semibold text-slate-900">No papers yet</h2>
      <p className="mt-1 max-w-sm text-sm text-slate-500">
        Add your first paper manually, or paste a DOI / arXiv id to auto-fill the
        details and attach a PDF.
      </p>
      <button className="btn-primary mt-5" onClick={onAdd}>
        <PlusIcon className="h-4 w-4" /> Add your first paper
      </button>
    </div>
  );
}
