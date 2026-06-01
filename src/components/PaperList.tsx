import { useEffect, useState } from 'react';
import { PaperCard } from './PaperCard';
import type { Paper, PaperStatus, Tag, Workspace } from '@/db/types';

const PAGE_SIZE = 40;

/**
 * Renders papers as cards, paginated so very large libraries (1,000+) stay
 * responsive — only one page of cards is in the DOM at a time.
 */
export function PaperList({
  papers,
  tagsByPaper,
  workspacesById,
  showWorkspace,
  signature,
  onOpen,
  onStatusChange,
}: {
  papers: Paper[];
  tagsByPaper: Map<string, Tag[]>;
  workspacesById: Map<string, Workspace>;
  showWorkspace?: boolean;
  /** When this changes (filters/sort/scope), pagination resets to page 1. */
  signature: string;
  onOpen: (paper: Paper) => void;
  onStatusChange: (paper: Paper, status: PaperStatus) => void;
}) {
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
  }, [signature]);

  const totalPages = Math.max(1, Math.ceil(papers.length / PAGE_SIZE));
  const current = Math.min(page, totalPages - 1);
  const start = current * PAGE_SIZE;
  const slice = papers.slice(start, start + PAGE_SIZE);

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-1 gap-3 lg:grid-cols-2 xl:grid-cols-3">
        {slice.map((p) => (
          <PaperCard
            key={p.id}
            paper={p}
            tags={tagsByPaper.get(p.id) ?? []}
            workspace={workspacesById.get(p.workspace_id)}
            showWorkspace={showWorkspace}
            onOpen={() => onOpen(p)}
            onStatusChange={(s) => onStatusChange(p, s)}
          />
        ))}
      </div>

      {totalPages > 1 && (
        <div className="flex items-center justify-between border-t border-slate-200 pt-3 text-sm text-slate-500">
          <span>
            Showing {start + 1}–{Math.min(start + PAGE_SIZE, papers.length)} of{' '}
            {papers.length}
          </span>
          <div className="flex items-center gap-2">
            <button
              className="btn-secondary py-1.5"
              onClick={() => setPage(current - 1)}
              disabled={current === 0}
            >
              Previous
            </button>
            <span className="px-1">
              Page {current + 1} / {totalPages}
            </span>
            <button
              className="btn-secondary py-1.5"
              onClick={() => setPage(current + 1)}
              disabled={current >= totalPages - 1}
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
