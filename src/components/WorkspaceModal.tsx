import { useEffect, useState } from 'react';
import { Modal } from './ui/Modal';
import { PALETTE } from '@/db/db';
import { useAuth } from '@/lib/auth';
import { useToast } from './ui/Toast';
import { createWorkspace, updateWorkspace } from '@/lib/workspaces';
import type { Workspace } from '@/db/types';

interface Props {
  open: boolean;
  onClose: () => void;
  /** When provided, the modal edits this workspace instead of creating one. */
  workspace?: Workspace | null;
  onSaved?: (id: string) => void;
}

export function WorkspaceModal({ open, onClose, workspace, onSaved }: Props) {
  const { user } = useAuth();
  const toast = useToast();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [color, setColor] = useState(PALETTE[0]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      setName(workspace?.name ?? '');
      setDescription(workspace?.description ?? '');
      setColor(workspace?.color ?? PALETTE[Math.floor(Math.random() * PALETTE.length)]);
    }
  }, [open, workspace]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!user || !name.trim()) return;
    setBusy(true);
    try {
      if (workspace) {
        await updateWorkspace(workspace.id, { name, description, color });
        toast.success('Workspace updated.');
        onSaved?.(workspace.id);
      } else {
        const ws = await createWorkspace(user.id, { name, description, color });
        toast.success('Workspace created.');
        onSaved?.(ws.id);
      }
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save workspace.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={workspace ? 'Edit workspace' : 'New workspace'}
      size="max-w-lg"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button
            className="btn-primary"
            onClick={onSubmit}
            disabled={busy || !name.trim()}
          >
            {busy ? 'Saving…' : workspace ? 'Save changes' : 'Create'}
          </button>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        <div>
          <label className="label" htmlFor="ws-name">
            Name
          </label>
          <input
            id="ws-name"
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Diffusion models"
            autoFocus
          />
        </div>
        <div>
          <label className="label" htmlFor="ws-desc">
            Description <span className="font-normal text-slate-400">(optional)</span>
          </label>
          <textarea
            id="ws-desc"
            className="input min-h-[72px] resize-y"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What is this research effort about?"
          />
        </div>
        <div>
          <span className="label">Color</span>
          <div className="flex flex-wrap gap-2">
            {PALETTE.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => setColor(c)}
                className={`h-7 w-7 rounded-full ring-2 ring-offset-2 transition ${
                  color === c ? 'ring-slate-900' : 'ring-transparent hover:ring-slate-300'
                }`}
                style={{ backgroundColor: c }}
                aria-label={`Use color ${c}`}
                aria-pressed={color === c}
              />
            ))}
          </div>
        </div>
      </form>
    </Modal>
  );
}
