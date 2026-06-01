import { useEffect, useRef, useState } from 'react';
import { Modal } from './ui/Modal';
import { TagPicker } from './TagPicker';
import { useToast } from './ui/Toast';
import { useWorkspaces } from '@/lib/hooks';
import { maybeCompressPdf, UPLOAD_LIMIT } from '@/lib/pdfCompress';
import {
  attachPdf,
  createPaper,
  emptyPaperInput,
  removePdf,
  updatePaper,
  type PaperInput,
} from '@/lib/papers';
import { setPaperTags, getTagIdsForPaper } from '@/lib/tags';
import { fetchMetadata, type FetchedMetadata } from '@/lib/crossref';
import type { Paper, PaperStatus, Priority } from '@/db/types';
import { STATUSES, PRIORITIES, STATUS_LABEL, PRIORITY_LABEL } from '@/db/types';
import { SparkIcon, UploadIcon, FileIcon, TrashIcon } from './ui/icons';

interface Props {
  open: boolean;
  onClose: () => void;
  userId: string;
  /** Workspace to default a new paper into. */
  defaultWorkspaceId: string;
  /** When set, edit this paper instead of creating one. */
  paper?: Paper | null;
  onSaved?: (paperId: string) => void;
}

function authorsToText(authors: string[]): string {
  return authors.join('\n');
}
function textToAuthors(text: string): string[] {
  return text
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function PaperForm({
  open,
  onClose,
  userId,
  defaultWorkspaceId,
  paper,
  onSaved,
}: Props) {
  const toast = useToast();
  const workspaces = useWorkspaces();
  const fileRef = useRef<HTMLInputElement>(null);

  const [form, setForm] = useState<PaperInput>(emptyPaperInput(defaultWorkspaceId));
  const [authorsText, setAuthorsText] = useState('');
  const [tagIds, setTagIds] = useState<string[]>([]);
  const [lookup, setLookup] = useState('');
  const [lookupBusy, setLookupBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [removeExistingPdf, setRemoveExistingPdf] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [extracting, setExtracting] = useState(false);
  const [compressProgress, setCompressProgress] = useState<{ cur: number; total: number } | null>(null);

  // Initialize the form when opened (either blank or from the edited paper).
  useEffect(() => {
    if (!open) return;
    setPendingFile(null);
    setRemoveExistingPdf(false);
    setLookup('');
    if (paper) {
      setForm({
        workspace_id: paper.workspace_id,
        title: paper.title,
        authors: paper.authors,
        year: paper.year,
        venue: paper.venue,
        doi: paper.doi,
        url: paper.url,
        abstract: paper.abstract,
        status: paper.status,
        priority: paper.priority,
      });
      setAuthorsText(authorsToText(paper.authors));
      getTagIdsForPaper(paper.id).then(setTagIds);
    } else {
      setForm(emptyPaperInput(defaultWorkspaceId));
      setAuthorsText('');
      setTagIds([]);
    }
  }, [open, paper, defaultWorkspaceId]);

  function set<K extends keyof PaperInput>(key: K, value: PaperInput[K]) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  function applyMetadata(m: FetchedMetadata) {
    setForm((f) => ({
      ...f,
      title: m.title || f.title,
      authors: m.authors.length ? m.authors : f.authors,
      year: m.year ?? f.year,
      venue: m.venue || f.venue,
      doi: m.doi || f.doi,
      url: m.url || f.url,
      abstract: m.abstract || f.abstract,
    }));
    if (m.authors.length) setAuthorsText(authorsToText(m.authors));
  }

  async function runLookup() {
    const q = lookup.trim();
    if (!q) return;
    setLookupBusy(true);
    try {
      const m = await fetchMetadata(q);
      applyMetadata(m);
      toast.success('Details filled in. Review and edit as needed.');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Lookup failed.');
    } finally {
      setLookupBusy(false);
    }
  }

  async function pickFile(raw: File | null) {
    if (!raw) return;
    if (raw.type !== 'application/pdf' && !raw.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Please choose a PDF file.');
      return;
    }
    setRemoveExistingPdf(false);

    // ── Step 1: compress if needed ────────────────────────────────────────
    let file = raw;
    if (raw.size > UPLOAD_LIMIT) {
      setCompressProgress({ cur: 0, total: 0 });
      try {
        const result = await maybeCompressPdf(raw, (cur, total) =>
          setCompressProgress({ cur, total }),
        );
        file = result.file;
        if (result.compressed) {
          if (result.lossless) {
            toast.success(
              `PDF optimised: ${result.originalMB} MB → ${result.finalMB} MB — text fully selectable.`,
            );
          } else {
            toast.success(
              `PDF compressed: ${result.originalMB} MB → ${result.finalMB} MB — text selectable (240 DPI searchable PDF).`,
            );
          }
        }
      } catch (err) {
        toast.error(
          err instanceof Error
            ? `Compression failed: ${err.message}`
            : 'Could not compress the PDF.',
        );
        setCompressProgress(null);
        return;
      } finally {
        setCompressProgress(null);
      }
    }

    setPendingFile(file);

    // ── Step 2: auto-fill metadata if title is empty ───────────────────────
    if (!form.title.trim()) {
      setExtracting(true);
      try {
        const { extractPdfMeta } = await import('@/lib/pdf');
        // Use the original file for metadata extraction (uncompressed has text layer).
        const { identifier, title } = await extractPdfMeta(raw);
        if (identifier) {
          const m = await fetchMetadata(identifier);
          applyMetadata(m);
          toast.success('Auto-filled details from the PDF.');
        } else if (title) {
          setForm((f) => ({ ...f, title: f.title || title }));
          try {
            applyMetadata(await fetchMetadata(title));
            toast.success('Auto-filled details from the PDF.');
          } catch {
            toast.notify(
              'Added the title from the PDF — fill in the rest, or paste a DOI above.',
              'info',
            );
          }
        } else {
          toast.notify(
            "Couldn't read text from this PDF — paste the title or DOI above.",
            'info',
          );
        }
      } catch (err) {
        console.warn('PDF auto-detect failed:', err);
      } finally {
        setExtracting(false);
      }
    }
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.title.trim()) {
      toast.error('A title is required.');
      return;
    }
    setBusy(true);
    try {
      const input: PaperInput = { ...form, authors: textToAuthors(authorsText) };
      let paperId: string;
      if (paper) {
        await updatePaper(paper.id, input);
        paperId = paper.id;
        if (removeExistingPdf && paper.pdf_path) await removePdf(paper);
        if (pendingFile) await attachPdf(userId, paper, pendingFile);
        await setPaperTags(paperId, tagIds);
        toast.success('Paper updated.');
      } else {
        const created = await createPaper(userId, input);
        paperId = created.id;
        if (pendingFile) await attachPdf(userId, created, pendingFile);
        await setPaperTags(paperId, tagIds);
        toast.success('Paper added.');
      }
      onSaved?.(paperId);
      onClose();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save paper.');
    } finally {
      setBusy(false);
    }
  }

  const hasPdf = (paper?.pdf_path && !removeExistingPdf) || pendingFile;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={paper ? 'Edit paper' : 'Add paper'}
      size="max-w-2xl"
      footer={
        <>
          <button className="btn-secondary" onClick={onClose} disabled={busy || !!compressProgress}>
            Cancel
          </button>
          <button className="btn-primary" onClick={onSubmit} disabled={busy || !!compressProgress || extracting}>
            {busy ? 'Saving…' : compressProgress ? 'Compressing…' : paper ? 'Save changes' : 'Add paper'}
          </button>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4">
        {/* DOI / arXiv auto-fill */}
        <div className="rounded-lg border border-brand-100 bg-brand-50/60 p-3">
          <label className="label flex items-center gap-1.5 text-brand-800" htmlFor="lookup">
            <SparkIcon className="h-4 w-4" /> Auto-fill — paste a title, DOI, arXiv id or link
          </label>
          <div className="flex gap-2">
            <input
              id="lookup"
              className="input"
              placeholder={'e.g. "Attention Is All You Need"  ·  10.1145/3292500  ·  arxiv.org/abs/2401.12345'}
              value={lookup}
              onChange={(e) => setLookup(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  runLookup();
                }
              }}
            />
            <button
              type="button"
              className="btn-primary shrink-0"
              onClick={runLookup}
              disabled={lookupBusy || !lookup.trim()}
            >
              {lookupBusy ? 'Finding…' : 'Auto-fill'}
            </button>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Finds the paper on CrossRef/arXiv and fills in title, authors, year,
            venue and abstract — or just drop the PDF below and it'll read the
            details automatically. Everything stays editable.
          </p>
        </div>

        <div>
          <label className="label" htmlFor="p-title">
            Title <span className="text-red-500">*</span>
          </label>
          <input
            id="p-title"
            className="input"
            value={form.title}
            onChange={(e) => set('title', e.target.value)}
            required
          />
        </div>

        <div>
          <label className="label" htmlFor="p-authors">
            Authors <span className="font-normal text-slate-400">(one per line)</span>
          </label>
          <textarea
            id="p-authors"
            className="input min-h-[64px] resize-y"
            value={authorsText}
            onChange={(e) => setAuthorsText(e.target.value)}
            placeholder={'Jane Smith\nJohn Doe'}
          />
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div>
            <label className="label" htmlFor="p-year">
              Year
            </label>
            <input
              id="p-year"
              type="number"
              className="input"
              value={form.year ?? ''}
              onChange={(e) =>
                set('year', e.target.value ? Number(e.target.value) : null)
              }
              placeholder="2024"
            />
          </div>
          <div className="col-span-1 sm:col-span-3">
            <label className="label" htmlFor="p-venue">
              Venue
            </label>
            <input
              id="p-venue"
              className="input"
              value={form.venue}
              onChange={(e) => set('venue', e.target.value)}
              placeholder="Journal or conference"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="p-doi">
              DOI
            </label>
            <input
              id="p-doi"
              className="input"
              value={form.doi}
              onChange={(e) => set('doi', e.target.value)}
              placeholder="10.xxxx/xxxxx"
            />
          </div>
          <div>
            <label className="label" htmlFor="p-url">
              URL
            </label>
            <input
              id="p-url"
              className="input"
              value={form.url}
              onChange={(e) => set('url', e.target.value)}
              placeholder="https://…"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="p-workspace">
              Workspace
            </label>
            <select
              id="p-workspace"
              className="input"
              value={form.workspace_id}
              onChange={(e) => set('workspace_id', e.target.value)}
            >
              {(workspaces ?? []).map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="p-status">
              Status
            </label>
            <select
              id="p-status"
              className="input"
              value={form.status}
              onChange={(e) => set('status', e.target.value as PaperStatus)}
            >
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="p-priority">
              Priority
            </label>
            <select
              id="p-priority"
              className="input"
              value={form.priority}
              onChange={(e) => set('priority', e.target.value as Priority)}
            >
              {PRIORITIES.map((s) => (
                <option key={s} value={s}>
                  {PRIORITY_LABEL[s]}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="label" htmlFor="p-abstract">
            Abstract
          </label>
          <textarea
            id="p-abstract"
            className="input min-h-[96px] resize-y"
            value={form.abstract}
            onChange={(e) => set('abstract', e.target.value)}
          />
        </div>

        <div>
          <span className="label">Tags</span>
          <TagPicker selected={tagIds} onChange={setTagIds} />
        </div>

        {/* PDF upload */}
        <div>
          <span className="label">PDF</span>
          {hasPdf ? (
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5">
              <FileIcon className="h-5 w-5 text-brand-600" />
              <span className="flex-1 truncate text-sm text-slate-700">
                {pendingFile?.name ?? paper?.pdf_name ?? 'Attached PDF'}
                {extracting ? (
                  <span className="ml-2 text-xs text-brand-600">· reading details…</span>
                ) : pendingFile ? (
                  <span className="ml-2 text-xs text-emerald-600">(new)</span>
                ) : null}
              </span>
              <button
                type="button"
                className="btn-ghost p-1.5 text-red-500"
                onClick={() => {
                  setPendingFile(null);
                  setRemoveExistingPdf(true);
                  if (fileRef.current) fileRef.current.value = '';
                }}
                aria-label="Remove PDF"
              >
                <TrashIcon className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                pickFile(e.dataTransfer.files[0] ?? null);
              }}
              className={`flex w-full flex-col items-center gap-1.5 rounded-lg border-2 border-dashed px-4 py-6 text-sm transition ${
                dragOver
                  ? 'border-brand-400 bg-brand-50 text-brand-700'
                  : 'border-slate-300 text-slate-500 hover:border-brand-300 hover:bg-slate-50'
              }`}
            >
              <UploadIcon className="h-6 w-6" />
              <span>
                <span className="font-medium text-brand-700">Click to upload</span> or drag
                a PDF here
              </span>
            </button>
          )}
          {compressProgress && (
            <div className="mt-2 rounded-lg border border-brand-200 bg-brand-50 px-3 py-2.5">
              <p className="mb-1.5 text-sm font-medium text-brand-800">
                {compressProgress.total === 0
                  ? 'Starting second pass…'
                  : `Compressing… page ${compressProgress.cur} of ${compressProgress.total}`}
              </p>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-brand-100">
                <div
                  className="h-full rounded-full bg-brand-600 transition-all"
                  style={{
                    width:
                      compressProgress.total > 0
                        ? `${(compressProgress.cur / compressProgress.total) * 100}%`
                        : '100%',
                  }}
                />
              </div>
              <p className="mt-1 text-xs text-brand-600">
                Rendering at 240 DPI + adding invisible text layer so text stays selectable…
              </p>
            </div>
          )}

          <input
            ref={fileRef}
            type="file"
            accept="application/pdf,.pdf"
            className="hidden"
            onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
          />
        </div>
      </form>
    </Modal>
  );
}
