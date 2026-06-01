import { useEffect, useMemo, useRef, useState } from 'react';
import { useAnnotationsForPaper } from '@/lib/hooks';
import { loadPdfDocument, type PdfDoc } from '@/lib/pdf';
import { addHighlight, addInk, deleteAnnotation } from '@/lib/annotations';
import { PdfPage, type Tool } from './PdfPage';
import { Spinner } from '@/components/ui/Spinner';
import {
  HandIcon,
  HighlighterIcon,
  PenIcon,
  EraserIcon,
  ZoomInIcon,
  ZoomOutIcon,
} from '@/components/ui/icons';
import type { Annotation, NormPoint, NormRect } from '@/db/types';

const HL_COLORS = ['#fde047', '#86efac', '#93c5fd', '#fca5a5', '#d8b4fe'];
const PEN_COLORS = ['#ef4444', '#2563eb', '#111827', '#16a34a', '#f59e0b'];

const TOOLS: { id: Tool; label: string; Icon: typeof HandIcon }[] = [
  { id: 'hand', label: 'Browse / select text', Icon: HandIcon },
  { id: 'highlight', label: 'Highlight text', Icon: HighlighterIcon },
  { id: 'pen', label: 'Draw', Icon: PenIcon },
  { id: 'eraser', label: 'Erase annotations', Icon: EraserIcon },
];

export default function PdfReader({
  blob,
  paperId,
  userId,
}: {
  blob: Blob;
  paperId: string;
  userId: string;
}) {
  const [doc, setDoc] = useState<PdfDoc | null>(null);
  const [sizes, setSizes] = useState<{ w: number; h: number }[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [scale, setScale] = useState(1.2);
  const [tool, setTool] = useState<Tool>('hand');
  const [hlColor, setHlColor] = useState(HL_COLORS[0]);
  const [penColor, setPenColor] = useState(PEN_COLORS[0]);
  const [current, setCurrent] = useState(1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const didFit = useRef(false);

  const annotations = useAnnotationsForPaper(paperId);

  const byPage = useMemo(() => {
    const m = new Map<number, Annotation[]>();
    for (const a of annotations) {
      const arr = m.get(a.page) ?? [];
      arr.push(a);
      m.set(a.page, arr);
    }
    return m;
  }, [annotations]);

  // Load the document and measure each page (at scale 1).
  useEffect(() => {
    let cancelled = false;
    setDoc(null);
    setError(null);
    didFit.current = false;
    (async () => {
      try {
        const d = await loadPdfDocument(blob);
        if (cancelled) return;
        const measured: { w: number; h: number }[] = [];
        for (let i = 1; i <= d.numPages; i++) {
          const page = await d.getPage(i);
          const v = page.getViewport({ scale: 1 });
          measured.push({ w: v.width, h: v.height });
        }
        if (cancelled) return;
        setSizes(measured);
        setDoc(d);
      } catch (e) {
        if (!cancelled) {
          console.error(e);
          setError('Could not open this PDF.');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [blob]);

  // Destroy the document when it changes/unmounts.
  useEffect(() => {
    return () => {
      doc?.destroy();
    };
  }, [doc]);

  // Default to fit-width once on load.
  useEffect(() => {
    if (doc && sizes.length && scrollRef.current && !didFit.current) {
      didFit.current = true;
      const avail = scrollRef.current.clientWidth - 48;
      const maxW = Math.max(...sizes.map((s) => s.w));
      if (maxW > 0) setScale(Math.min(1.8, Math.max(0.5, avail / maxW)));
    }
  }, [doc, sizes]);

  function gotoPage(n: number) {
    const target = Math.min(Math.max(1, n), sizes.length);
    scrollRef.current
      ?.querySelector(`[data-page="${target}"]`)
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const activeColor = tool === 'pen' ? penColor : hlColor;

  if (error) {
    return (
      <div className="flex h-full items-center justify-center text-sm text-red-600">
        {error}
      </div>
    );
  }
  if (!doc) {
    return (
      <div className="flex h-full items-center justify-center">
        <Spinner label="Rendering PDF…" />
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col bg-slate-200">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-300 bg-white px-2 py-1.5">
        <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
          {TOOLS.map(({ id, label, Icon }) => (
            <button
              key={id}
              onClick={() => setTool(id)}
              className={`rounded-md p-1.5 transition ${
                tool === id
                  ? 'bg-white text-brand-700 shadow-sm'
                  : 'text-slate-500 hover:text-slate-800'
              }`}
              title={label}
              aria-label={label}
              aria-pressed={tool === id}
            >
              <Icon className="h-4 w-4" />
            </button>
          ))}
        </div>

        {/* Color swatches (highlight or pen) */}
        {(tool === 'highlight' || tool === 'pen') && (
          <div className="flex items-center gap-1">
            {(tool === 'pen' ? PEN_COLORS : HL_COLORS).map((c) => {
              const selected = activeColor === c;
              return (
                <button
                  key={c}
                  onClick={() => (tool === 'pen' ? setPenColor(c) : setHlColor(c))}
                  className={`h-5 w-5 rounded-full ring-2 ring-offset-1 transition ${
                    selected ? 'ring-slate-700' : 'ring-transparent hover:ring-slate-300'
                  }`}
                  style={{ backgroundColor: c }}
                  aria-label={`Color ${c}`}
                  aria-pressed={selected}
                />
              );
            })}
          </div>
        )}

        <div className="flex-1" />

        {/* Page nav */}
        <div className="flex items-center gap-1 text-sm text-slate-600">
          <input
            type="number"
            className="input h-8 w-14 py-1 text-center"
            value={current}
            min={1}
            max={sizes.length}
            onChange={(e) => setCurrent(Number(e.target.value) || 1)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') gotoPage(Number((e.target as HTMLInputElement).value));
            }}
            aria-label="Page number"
          />
          <span className="text-slate-400">/ {sizes.length}</span>
        </div>

        {/* Zoom */}
        <div className="flex items-center gap-0.5">
          <button
            className="btn-ghost p-1.5"
            onClick={() => setScale((s) => Math.max(0.4, +(s - 0.2).toFixed(2)))}
            aria-label="Zoom out"
            title="Zoom out"
          >
            <ZoomOutIcon className="h-4 w-4" />
          </button>
          <span className="w-12 text-center text-xs tabular-nums text-slate-500">
            {Math.round(scale * 100)}%
          </span>
          <button
            className="btn-ghost p-1.5"
            onClick={() => setScale((s) => Math.min(3, +(s + 0.2).toFixed(2)))}
            aria-label="Zoom in"
            title="Zoom in"
          >
            <ZoomInIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Pages */}
      <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto px-3 py-4">
        <div className="flex flex-col items-center gap-4">
          {sizes.map((s, i) => (
            <div key={i} data-page={i + 1} className="w-full">
              <PdfPage
                doc={doc}
                pageNumber={i + 1}
                baseWidth={s.w}
                baseHeight={s.h}
                scale={scale}
                tool={tool}
                color={activeColor}
                annotations={byPage.get(i + 1) ?? []}
                onAddHighlight={(page, rects: NormRect[], text) =>
                  addHighlight(userId, paperId, page, hlColor, rects, text).catch(
                    console.error,
                  )
                }
                onAddInk={(page, path: NormPoint[], c) =>
                  addInk(userId, paperId, page, c, path).catch(console.error)
                }
                onErase={(id) => deleteAnnotation(id).catch(console.error)}
                onVisible={setCurrent}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
