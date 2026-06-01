import { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { supabase } from '@/lib/supabase';
import { useUserId } from '@/lib/auth';
import { getPdfBlob, setStatus } from '@/lib/papers';
import { NotesPanel } from '@/components/NotesPanel';
import { StatusControl } from '@/components/badges';
import { Spinner } from '@/components/ui/Spinner';
import {
  ArrowLeftIcon,
  DownloadIcon,
  ExternalIcon,
  NotesIcon,
} from '@/components/ui/icons';

// The reader pulls in pdf.js — lazy-load it so the chunk only downloads when a
// PDF is actually opened.
const PdfReader = lazy(() => import('@/components/reader/PdfReader'));

export default function Reader() {
  const { paperId } = useParams();
  const navigate = useNavigate();
  const userId = useUserId();

  // Fetch paper and keep it in sync via Supabase realtime.
  const [paper, setPaper] = useState<import('@/db/types').Paper | null | undefined>(
    undefined,
  );
  useEffect(() => {
    if (!paperId) { setPaper(null); return; }
    let mounted = true;
    const fetch = async () => {
      const { data } = await supabase
        .from('papers').select('*').eq('id', paperId).maybeSingle();
      if (mounted) setPaper(data ?? null);
    };
    fetch();
    const ch = supabase.channel(`reader-paper-${paperId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'papers' }, fetch)
      .subscribe();
    return () => { mounted = false; supabase.removeChannel(ch); };
  }, [paperId]);

  const [blob, setBlob] = useState<Blob | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNotes, setShowNotes] = useState(false);

  // Load the PDF blob for the reader.
  useEffect(() => {
    if (!paper?.pdf_path) return;
    let active = true;
    setBlob(null);
    setError(null);
    getPdfBlob(paper.pdf_path)
      .then((b) => {
        if (!active) return;
        if (!b) return setError('PDF not found.');
        setBlob(b);
      })
      .catch(() => active && setError('Could not load the PDF.'));
    return () => {
      active = false;
    };
  }, [paper?.pdf_path]);

  // Escape returns to the library.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') goBack();
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function goBack() {
    if (window.history.length > 1) navigate(-1);
    else navigate('/all');
  }

  function download() {
    if (!blob || !paper) return;
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = paper.pdf_name ?? 'paper.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  }

  if (paper === undefined) {
    return (
      <div className="flex h-[100dvh] items-center justify-center">
        <Spinner label="Opening…" />
      </div>
    );
  }
  if (paper === null) {
    return (
      <div className="flex h-[100dvh] flex-col items-center justify-center gap-3">
        <p className="text-slate-500">This paper no longer exists.</p>
        <button className="btn-secondary" onClick={() => navigate('/all')}>
          Back to library
        </button>
      </div>
    );
  }

  const meta = [
    paper.authors.slice(0, 3).join(', ') + (paper.authors.length > 3 ? ' et al.' : ''),
    paper.year ? String(paper.year) : '',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="flex h-[100dvh] flex-col bg-slate-100">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-slate-200 bg-white px-2 sm:px-3">
        <button
          className="btn-ghost shrink-0 p-2"
          onClick={goBack}
          aria-label="Back to library"
          title="Back (Esc)"
        >
          <ArrowLeftIcon />
        </button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-sm font-semibold text-slate-900 sm:text-base">
            {paper.title || 'Untitled'}
          </h1>
          {meta && <p className="truncate text-xs text-slate-500">{meta}</p>}
        </div>

        <div className="hidden sm:block">
          <StatusControl status={paper.status} onChange={(s) => setStatus(paper.id, s)} />
        </div>
        <button
          className={`btn-secondary shrink-0 py-1.5 ${showNotes ? 'border-brand-400 text-brand-700' : ''}`}
          onClick={() => setShowNotes((s) => !s)}
          aria-pressed={showNotes}
          title="Toggle notes"
        >
          <NotesIcon className="h-4 w-4" />
          <span className="hidden md:inline">Notes</span>
        </button>
        {paper.url && (
          <a
            className="btn-ghost shrink-0 p-2"
            href={paper.url}
            target="_blank"
            rel="noopener noreferrer"
            title="Open source link"
          >
            <ExternalIcon />
          </a>
        )}
        <button
          className="btn-ghost shrink-0 p-2"
          onClick={download}
          aria-label="Download PDF"
          title="Download"
          disabled={!blob}
        >
          <DownloadIcon />
        </button>
      </header>

      <div className="relative flex min-h-0 flex-1">
        <div className="min-w-0 flex-1">
          {error ? (
            <div className="flex h-full items-center justify-center text-sm text-red-600">
              {error}
            </div>
          ) : !paper.pdf_path ? (
            <div className="flex h-full items-center justify-center text-sm text-slate-500">
              No PDF is attached to this paper.
            </div>
          ) : blob ? (
            <Suspense
              fallback={
                <div className="flex h-full items-center justify-center">
                  <Spinner label="Loading reader…" />
                </div>
              }
            >
              <PdfReader blob={blob} paperId={paper.id} userId={userId} />
            </Suspense>
          ) : (
            <div className="flex h-full items-center justify-center">
              <Spinner label="Loading PDF…" />
            </div>
          )}
        </div>

        {showNotes && (
          <aside className="absolute inset-y-0 right-0 z-10 w-full overflow-y-auto border-l border-slate-200 bg-white p-4 shadow-xl sm:w-96 md:static md:z-0 md:shadow-none">
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-800">Notes</h2>
              <button
                className="btn-ghost p-1 md:hidden"
                onClick={() => setShowNotes(false)}
                aria-label="Hide notes"
              >
                <ArrowLeftIcon className="h-4 w-4 rotate-180" />
              </button>
            </div>
            <NotesPanel paperId={paper.id} userId={userId} />
          </aside>
        )}
      </div>
    </div>
  );
}
