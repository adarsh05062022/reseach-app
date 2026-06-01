import { useEffect, useRef, useState } from 'react';
import { TextLayer } from 'pdfjs-dist';
import type { PdfDoc } from '@/lib/pdf';
import type { Annotation, NormPoint, NormRect } from '@/db/types';

export type Tool = 'hand' | 'highlight' | 'pen' | 'eraser';

interface Props {
  doc: PdfDoc;
  pageNumber: number;
  baseWidth: number; // page width at scale 1 (CSS px)
  baseHeight: number;
  scale: number;
  tool: Tool;
  color: string;
  annotations: Annotation[];
  onAddHighlight: (page: number, rects: NormRect[], text: string) => void;
  onAddInk: (page: number, path: NormPoint[], color: string) => void;
  onErase: (id: string) => void;
  onVisible: (page: number) => void;
}

export function PdfPage({
  doc,
  pageNumber,
  baseWidth,
  baseHeight,
  scale,
  tool,
  color,
  annotations,
  onAddHighlight,
  onAddInk,
  onErase,
  onVisible,
}: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const renderedScale = useRef(0);
  const renderTaskRef = useRef<{ cancel: () => void } | null>(null);
  const drawing = useRef(false);
  const [visible, setVisible] = useState(false);
  const [draft, setDraft] = useState<NormPoint[] | null>(null);

  const width = baseWidth * scale;
  const height = baseHeight * scale;

  // Render only when the page scrolls near the viewport (keeps large PDFs fast).
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            setVisible(true);
            onVisible(pageNumber);
          }
        }
      },
      { rootMargin: '700px 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [pageNumber, onVisible]);

  // Render the canvas + selectable text layer (re-render when scale changes).
  useEffect(() => {
    if (!visible) return;
    if (renderedScale.current === scale) return;
    let cancelled = false;
    (async () => {
      const page = await doc.getPage(pageNumber);
      if (cancelled) return;
      const dpr = window.devicePixelRatio || 1;
      const viewport = page.getViewport({ scale });
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;
      // Cancel any render still in flight on this canvas (rapid zoom changes).
      renderTaskRef.current?.cancel();
      const task = page.render({
        canvasContext: ctx,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
      });
      renderTaskRef.current = task;
      try {
        await task.promise;
      } catch {
        return; // render was cancelled/superseded
      }
      if (cancelled) return;

      const textDiv = textRef.current;
      if (textDiv) {
        textDiv.replaceChildren();
        textDiv.style.width = `${viewport.width}px`;
        textDiv.style.height = `${viewport.height}px`;
        textDiv.style.setProperty('--scale-factor', String(scale));
        textDiv.style.setProperty('--total-scale-factor', String(scale));
        const textContent = await page.getTextContent();
        if (cancelled) return;
        const layer = new TextLayer({
          textContentSource: textContent,
          container: textDiv,
          viewport,
        });
        await layer.render();
      }
      renderedScale.current = scale;
    })();
    return () => {
      cancelled = true;
      renderTaskRef.current?.cancel();
    };
  }, [visible, scale, pageNumber, doc]);

  function toNorm(e: { clientX: number; clientY: number }): NormPoint {
    const r = wrapRef.current!.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)),
      y: Math.min(1, Math.max(0, (e.clientY - r.top) / r.height)),
    };
  }

  // Highlight: convert the current text selection (within this page) to rects.
  function handleMouseUp() {
    if (tool !== 'highlight') return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!wrapRef.current?.contains(range.commonAncestorContainer)) return;
    const r = wrapRef.current.getBoundingClientRect();
    const rects: NormRect[] = [];
    for (const cr of Array.from(range.getClientRects())) {
      if (cr.width < 1 || cr.height < 1) continue;
      rects.push({
        x: (cr.left - r.left) / r.width,
        y: (cr.top - r.top) / r.height,
        w: cr.width / r.width,
        h: cr.height / r.height,
      });
    }
    if (rects.length) onAddHighlight(pageNumber, rects, sel.toString());
    sel.removeAllRanges();
  }

  function eraseAt(pt: NormPoint) {
    for (const a of annotations) {
      if (a.type === 'ink') {
        for (const path of a.paths ?? []) {
          for (const p of path) {
            if (Math.hypot(p.x - pt.x, p.y - pt.y) < 0.012) return onErase(a.id);
          }
        }
      } else {
        for (const rc of a.rects ?? []) {
          if (
            pt.x >= rc.x &&
            pt.x <= rc.x + rc.w &&
            pt.y >= rc.y &&
            pt.y <= rc.y + rc.h
          )
            return onErase(a.id);
        }
      }
    }
  }

  function onPointerDown(e: React.PointerEvent) {
    if (tool === 'pen') {
      drawing.current = true;
      (e.target as Element).setPointerCapture(e.pointerId);
      setDraft([toNorm(e)]);
    } else if (tool === 'eraser') {
      eraseAt(toNorm(e));
    }
  }
  function onPointerMove(e: React.PointerEvent) {
    if (tool === 'pen' && drawing.current) {
      setDraft((d) => (d ? [...d, toNorm(e)] : [toNorm(e)]));
    } else if (tool === 'eraser' && e.buttons) {
      eraseAt(toNorm(e));
    }
  }
  function onPointerUp() {
    if (tool === 'pen' && drawing.current) {
      drawing.current = false;
      const d = draft;
      setDraft(null);
      if (d && d.length > 1) onAddInk(pageNumber, d, color);
    }
  }

  const drawingTool = tool === 'pen' || tool === 'eraser';

  return (
    <div
      ref={wrapRef}
      className="relative mx-auto bg-white shadow-md"
      style={{ width, height }}
      onMouseUp={handleMouseUp}
      data-page={pageNumber}
    >
      <canvas ref={canvasRef} className="absolute inset-0" style={{ zIndex: 0 }} />
      <div
        ref={textRef}
        className="textLayer"
        style={{ pointerEvents: drawingTool ? 'none' : 'auto' }}
      />
      <svg
        viewBox="0 0 1 1"
        preserveAspectRatio="none"
        className="absolute inset-0 h-full w-full"
        style={{
          zIndex: 2,
          pointerEvents: drawingTool ? 'auto' : 'none',
          touchAction: drawingTool ? 'none' : 'auto',
          cursor: tool === 'pen' ? 'crosshair' : tool === 'eraser' ? 'cell' : 'default',
        }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
      >
        {annotations.map((a) =>
          a.type === 'highlight'
            ? (a.rects ?? []).map((rc, i) => (
                <rect
                  key={`${a.id}-${i}`}
                  x={rc.x}
                  y={rc.y}
                  width={rc.w}
                  height={rc.h}
                  fill={a.color}
                  fillOpacity={0.4}
                />
              ))
            : (a.paths ?? []).map((path, i) => (
                <polyline
                  key={`${a.id}-${i}`}
                  points={path.map((p) => `${p.x},${p.y}`).join(' ')}
                  fill="none"
                  stroke={a.color}
                  strokeWidth={2.2}
                  vectorEffect="non-scaling-stroke"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )),
        )}
        {draft && draft.length > 1 && (
          <polyline
            points={draft.map((p) => `${p.x},${p.y}`).join(' ')}
            fill="none"
            stroke={color}
            strokeWidth={2.2}
            vectorEffect="non-scaling-stroke"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}
      </svg>

      {!visible && (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-slate-400">
          {pageNumber}
        </div>
      )}
    </div>
  );
}
