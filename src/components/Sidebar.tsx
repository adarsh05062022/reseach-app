import { useMemo, useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '@/lib/auth';
import { useAllPapers, useWorkspaces } from '@/lib/hooks';
import { deleteWorkspace, updateWorkspace } from '@/lib/workspaces';
import { useToast } from './ui/Toast';
import { WorkspaceModal } from './WorkspaceModal';
import { ConfirmDialog } from './ui/ConfirmDialog';
import {
  ArchiveIcon,
  BookIcon,
  ChevronDownIcon,
  EditIcon,
  LayersIcon,
  PlusIcon,
  TrashIcon,
} from './ui/icons';
import type { Workspace } from '@/db/types';

function RowMenu({
  workspace,
  onEdit,
  onArchiveToggle,
  onDelete,
}: {
  workspace: Workspace;
  onEdit: () => void;
  onArchiveToggle: () => void;
  onDelete: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative">
      <button
        className="rounded p-1 text-slate-400 opacity-0 hover:bg-slate-200 hover:text-slate-700 focus-visible:opacity-100 group-hover:opacity-100"
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setOpen((o) => !o);
        }}
        aria-label={`Actions for ${workspace.name}`}
        aria-haspopup="menu"
      >
        <span className="text-lg leading-none">⋯</span>
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div
            role="menu"
            className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg"
          >
            <button
              role="menuitem"
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100"
              onClick={(e) => {
                e.preventDefault();
                setOpen(false);
                onEdit();
              }}
            >
              <EditIcon className="h-4 w-4" /> Edit
            </button>
            <button
              role="menuitem"
              className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100"
              onClick={(e) => {
                e.preventDefault();
                setOpen(false);
                onArchiveToggle();
              }}
            >
              <ArchiveIcon className="h-4 w-4" />
              {workspace.archived ? 'Unarchive' : 'Archive'}
            </button>
            {!workspace.is_default && (
              <button
                role="menuitem"
                className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-red-600 hover:bg-red-50"
                onClick={(e) => {
                  e.preventDefault();
                  setOpen(false);
                  onDelete();
                }}
              >
                <TrashIcon className="h-4 w-4" /> Delete
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/**
 * One workspace row: the NavLink and the actions menu are siblings (the menu is
 * NOT nested inside the anchor) so the markup stays valid and accessible.
 */
function WorkspaceRow({
  workspace,
  count,
  onNavigate,
  onEdit,
  onArchiveToggle,
  onDelete,
}: {
  workspace: Workspace;
  count: number;
  onNavigate?: () => void;
  onEdit: () => void;
  onArchiveToggle: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="group relative">
      <NavLink
        to={`/w/${workspace.id}`}
        onClick={onNavigate}
        className={({ isActive }) =>
          `flex items-center gap-2.5 rounded-lg py-2 pl-2.5 pr-9 text-sm transition ${
            isActive
              ? 'bg-brand-50 font-medium text-brand-800'
              : 'text-slate-700 hover:bg-slate-100'
          }`
        }
      >
        <span
          className={`h-2.5 w-2.5 shrink-0 rounded-full ${workspace.archived ? 'opacity-50' : ''}`}
          style={{ backgroundColor: workspace.color }}
          aria-hidden
        />
        <span
          className={`flex-1 truncate ${workspace.archived ? 'text-slate-500' : ''}`}
        >
          {workspace.name}
        </span>
        <span className="text-xs text-slate-400 group-hover:opacity-0">{count}</span>
      </NavLink>
      <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
        <RowMenu
          workspace={workspace}
          onEdit={onEdit}
          onArchiveToggle={onArchiveToggle}
          onDelete={onDelete}
        />
      </div>
    </div>
  );
}

export function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const workspaces = useWorkspaces();
  const papers = useAllPapers();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Workspace | null>(null);
  const [deleting, setDeleting] = useState<Workspace | null>(null);
  const [showArchived, setShowArchived] = useState(false);

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of papers ?? []) {
      map.set(p.workspace_id, (map.get(p.workspace_id) ?? 0) + 1);
    }
    return map;
  }, [papers]);

  const active = (workspaces ?? []).filter((w) => !w.archived);
  const archived = (workspaces ?? []).filter((w) => w.archived);

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition ${
      isActive
        ? 'bg-brand-50 font-medium text-brand-800'
        : 'text-slate-700 hover:bg-slate-100'
    }`;

  return (
    <aside className="flex h-full w-72 flex-col bg-white">
      <div className="flex items-center gap-2 px-4 py-4">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-white">
          <BookIcon className="h-5 w-5" />
        </div>
        <span className="text-base font-semibold text-slate-900">Research Desk</span>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-3">
        <NavLink to="/all" className={linkClass} onClick={onNavigate} end>
          <LayersIcon className="h-4 w-4 text-slate-400" />
          <span className="flex-1">All Papers</span>
          <span className="text-xs text-slate-400">{papers?.length ?? 0}</span>
        </NavLink>

        <div className="mb-1 mt-5 flex items-center justify-between px-2.5">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Workspaces
          </span>
          <button
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
            className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="New workspace"
            title="New workspace"
          >
            <PlusIcon className="h-4 w-4" />
          </button>
        </div>

        <nav className="space-y-0.5">
          {active.map((w) => (
            <WorkspaceRow
              key={w.id}
              workspace={w}
              count={counts.get(w.id) ?? 0}
              onNavigate={onNavigate}
              onEdit={() => {
                setEditing(w);
                setModalOpen(true);
              }}
              onArchiveToggle={async () => {
                await updateWorkspace(w.id, { archived: !w.archived });
                toast.success(w.archived ? 'Workspace unarchived.' : 'Workspace archived.');
              }}
              onDelete={() => setDeleting(w)}
            />
          ))}
          {active.length === 0 && workspaces && (
            <p className="px-2.5 py-2 text-xs text-slate-400">No workspaces yet.</p>
          )}
        </nav>

        {archived.length > 0 && (
          <div className="mt-4">
            <button
              onClick={() => setShowArchived((s) => !s)}
              className="flex w-full items-center gap-1.5 px-2.5 py-1 text-xs font-semibold uppercase tracking-wide text-slate-400 hover:text-slate-600"
            >
              <ChevronDownIcon
                className={`h-3.5 w-3.5 transition ${showArchived ? '' : '-rotate-90'}`}
              />
              Archived ({archived.length})
            </button>
            {showArchived && (
              <nav className="mt-1 space-y-0.5">
                {archived.map((w) => (
                  <WorkspaceRow
                    key={w.id}
                    workspace={w}
                    count={counts.get(w.id) ?? 0}
                    onNavigate={onNavigate}
                    onEdit={() => {
                      setEditing(w);
                      setModalOpen(true);
                    }}
                    onArchiveToggle={async () => {
                      await updateWorkspace(w.id, { archived: false });
                      toast.success('Workspace unarchived.');
                    }}
                    onDelete={() => setDeleting(w)}
                  />
                ))}
              </nav>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-slate-200 p-3">
        <div className="flex items-center gap-2.5 rounded-lg px-2 py-1.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-700">
            {(user?.name?.[0] ?? user?.email?.[0] ?? '?').toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium text-slate-800">{user?.name}</p>
            <p className="truncate text-xs text-slate-400">{user?.email}</p>
          </div>
          <button
            onClick={() => {
              signOut();
              navigate('/login');
            }}
            className="rounded px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            Sign out
          </button>
        </div>
      </div>

      <WorkspaceModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        workspace={editing}
        onSaved={(id) => {
          if (!editing) navigate(`/w/${id}`);
        }}
      />

      <ConfirmDialog
        open={!!deleting}
        title={`Delete "${deleting?.name}"?`}
        danger
        confirmLabel="Delete workspace"
        message={
          <>
            This workspace will be deleted. Its{' '}
            <strong>{deleting ? (counts.get(deleting.id) ?? 0) : 0} paper(s)</strong> will{' '}
            <strong>not</strong> be deleted — they’ll be moved to your{' '}
            <strong>Unsorted</strong> workspace so nothing is lost.
          </>
        }
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await deleteWorkspace(deleting);
            toast.success('Workspace deleted; papers moved to Unsorted.');
            navigate('/all');
          } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Could not delete.');
          } finally {
            setDeleting(null);
          }
        }}
        onCancel={() => setDeleting(null)}
      />
    </aside>
  );
}
