import type { Paper, PaperStatus, Tag, Workspace } from '@/db/types';
import { StatusControl, PriorityBadge } from './badges';
import { FileIcon } from './ui/icons';

export function PaperCard({
  paper,
  tags,
  workspace,
  showWorkspace,
  onOpen,
  onStatusChange,
}: {
  paper: Paper;
  tags: Tag[];
  workspace?: Workspace;
  showWorkspace?: boolean;
  onOpen: () => void;
  onStatusChange: (status: PaperStatus) => void;
}) {
  const meta = [
    paper.authors.length
      ? paper.authors.slice(0, 4).join(', ') + (paper.authors.length > 4 ? ' et al.' : '')
      : null,
    paper.year ? String(paper.year) : null,
    paper.venue || null,
  ].filter(Boolean);

  return (
    <div
      className="card group cursor-pointer p-4 transition hover:border-brand-300 hover:shadow-md"
      onClick={onOpen}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center gap-2">
            <StatusControl status={paper.status} onChange={onStatusChange} />
            {showWorkspace && workspace && (
              <span className="inline-flex items-center gap-1 text-xs text-slate-400">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: workspace.color }}
                />
                {workspace.name}
              </span>
            )}
          </div>

          <button
            onClick={(e) => {
              e.stopPropagation();
              onOpen();
            }}
            className="block text-left"
          >
            <h3 className="line-clamp-2 font-semibold leading-snug text-slate-900 group-hover:text-brand-700">
              {paper.title || 'Untitled'}
            </h3>
          </button>

          {meta.length > 0 && (
            <p className="mt-0.5 line-clamp-1 text-sm text-slate-500">
              {meta.join(' · ')}
            </p>
          )}

          {tags.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {tags.map((t) => (
                <span
                  key={t.id}
                  className="chip text-white"
                  style={{ backgroundColor: t.color }}
                >
                  {t.name}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex shrink-0 flex-col items-end gap-2">
          <PriorityBadge priority={paper.priority} />
          {paper.pdf_path && (
            <span
              className="inline-flex items-center gap-1 text-xs text-slate-400"
              title="PDF attached"
            >
              <FileIcon className="h-3.5 w-3.5" /> PDF
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
