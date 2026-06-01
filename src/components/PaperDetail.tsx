import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { usePaperTagIds } from '@/lib/hooks';
import { Modal } from './ui/Modal';
import { StatusControl, PriorityBadge } from './badges';
import { TagPicker } from './TagPicker';
import { NotesPanel } from './NotesPanel';
import { CitationModal } from './CitationModal';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { useToast } from './ui/Toast';
import { useWorkspaces } from '@/lib/hooks';
import {
  attachPdf,
  deletePaper,
  getPdfBlob,
  movePaper,
  setStatus,
} from '@/lib/papers';
import { setPaperTags } from '@/lib/tags';
import {
  EditIcon,
  TrashIcon,
  FileIcon,
  DownloadIcon,
  UploadIcon,
  ExternalIcon,
  CopyIcon,
  MoveIcon,
} from './ui/icons';
import type { Paper } from '@/db/types';

export function PaperDetail({
  paper,
  userId,
  onClose,
  onEdit,
}: {
  paper: Paper | null;
  userId: string;
  onClose: () => void;
  onEdit: (paper: Paper) => void;
}) {
  const toast = useToast();
  const navigate = useNavigate();
  const workspaces = useWorkspaces();
  const fileRef = useRef<HTMLInputElement>(null);
  const [citeOpen, setCiteOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Live tag ids for this paper so the picker reflects external changes.
  const tagIds = usePaperTagIds(paper?.id);

  if (!paper) return null;

  async function downloadPdf() {
    if (!paper?.pdf_path) return;
    const blob = await getPdfBlob(paper.pdf_path);
    if (!blob) return toast.error('PDF not found.');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = paper.pdf_name ?? 'paper.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function onPickPdf(file: File | null) {
    if (!file || !paper) return;
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      return toast.error('Please choose a PDF file.');
    }
    try {
      await attachPdf(userId, paper, file);
      toast.success('PDF attached.');
    } catch {
      toast.error('Could not attach PDF.');
    }
  }

  const meta = [
    paper.year ? String(paper.year) : null,
    paper.venue || null,
  ].filter(Boolean);

  return (
    <>
      <Modal
        open={!!paper}
        onClose={onClose}
        size="max-w-3xl"
        title={
          <div className="flex items-center gap-2 pr-2">
            <StatusControl
              status={paper.status}
              size="md"
              onChange={(s) => setStatus(paper.id, s)}
            />
            <PriorityBadge priority={paper.priority} />
          </div>
        }
      >
        <div className="space-y-5">
          {/* Header */}
          <div>
            <h1 className="text-xl font-bold leading-snug text-slate-900">
              {paper.title || 'Untitled'}
            </h1>
            {paper.authors.length > 0 && (
              <p className="mt-1 text-sm text-slate-600">{paper.authors.join(', ')}</p>
            )}
            {meta.length > 0 && (
              <p className="mt-0.5 text-sm text-slate-500">{meta.join(' · ')}</p>
            )}
          </div>

          {/* Action bar */}
          <div className="flex flex-wrap gap-2">
            {paper.pdf_path ? (
              <>
                <button
                  className="btn-primary"
                  onClick={() => {
                    onClose();
                    navigate(`/read/${paper.id}`);
                  }}
                >
                  <FileIcon className="h-4 w-4" /> Open PDF
                </button>
                <button className="btn-secondary" onClick={downloadPdf}>
                  <DownloadIcon className="h-4 w-4" /> Download
                </button>
              </>
            ) : (
              <button
                className="btn-secondary"
                onClick={() => fileRef.current?.click()}
              >
                <UploadIcon className="h-4 w-4" /> Attach PDF
              </button>
            )}
            {paper.url && (
              <a
                className="btn-secondary"
                href={paper.url}
                target="_blank"
                rel="noopener noreferrer"
              >
                <ExternalIcon className="h-4 w-4" /> Source
              </a>
            )}
            <button className="btn-secondary" onClick={() => setCiteOpen(true)}>
              <CopyIcon className="h-4 w-4" /> Cite
            </button>
            <div className="flex-1" />
            <button className="btn-ghost" onClick={() => onEdit(paper)}>
              <EditIcon className="h-4 w-4" /> Edit
            </button>
            <button
              className="btn-ghost text-red-600 hover:bg-red-50"
              onClick={() => setConfirmDelete(true)}
            >
              <TrashIcon className="h-4 w-4" /> Delete
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,.pdf"
              className="hidden"
              onChange={(e) => onPickPdf(e.target.files?.[0] ?? null)}
            />
          </div>

          {/* Workspace move + identifiers */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <span className="label flex items-center gap-1.5">
                <MoveIcon className="h-4 w-4 text-slate-400" /> Workspace
              </span>
              <select
                className="input"
                value={paper.workspace_id}
                onChange={async (e) => {
                  await movePaper(paper.id, e.target.value);
                  toast.success('Moved to another workspace.');
                }}
              >
                {(workspaces ?? []).map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="text-sm">
              <span className="label">Identifiers</span>
              <div className="space-y-1 text-slate-600">
                {paper.doi ? (
                  <a
                    className="block truncate text-brand-600 hover:underline"
                    href={`https://doi.org/${paper.doi.replace(/^https?:\/\/doi\.org\//, '')}`}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    DOI: {paper.doi}
                  </a>
                ) : (
                  <span className="text-slate-400">No DOI</span>
                )}
              </div>
            </div>
          </div>

          {/* Tags (editable inline) */}
          <div>
            <span className="label">Tags</span>
            <TagPicker
              selected={tagIds}
              onChange={(ids) => setPaperTags(paper.id, ids)}
            />
          </div>

          {/* Abstract */}
          {paper.abstract && (
            <div>
              <span className="label">Abstract</span>
              <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600">
                {paper.abstract}
              </p>
            </div>
          )}

          {/* Notes */}
          <div>
            <h2 className="mb-2 text-sm font-semibold text-slate-800">Notes</h2>
            <NotesPanel paperId={paper.id} userId={userId} />
          </div>
        </div>
      </Modal>

      <CitationModal open={citeOpen} onClose={() => setCiteOpen(false)} paper={paper} />
      <ConfirmDialog
        open={confirmDelete}
        title="Delete paper?"
        danger
        confirmLabel="Delete paper"
        message={
          <>
            <strong>{paper.title || 'This paper'}</strong> and its notes
            {paper.pdf_path ? ' and attached PDF' : ''} will be permanently deleted.
          </>
        }
        onConfirm={async () => {
          await deletePaper(paper);
          toast.success('Paper deleted.');
          setConfirmDelete(false);
          onClose();
        }}
        onCancel={() => setConfirmDelete(false)}
      />
    </>
  );
}
