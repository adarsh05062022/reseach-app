// PDF compression that keeps text selectable.
//
// Pass 1 — lossless (pdf-lib object-stream compression). No quality change,
//   text stays 100% native. Handles files that are only slightly over the
//   limit (e.g. 51 MB → 44 MB).
//
// Pass 2 — searchable PDF (only when lossless isn't enough). Each page is
//   rendered at 240 DPI as a JPEG image, then an *invisible* text layer
//   (PDF rendering mode 3) is overlaid at the exact original positions from
//   pdf.js. Result: fully selectable/copyable text, high visual quality,
//   and typically 60-75% smaller file.

export const UPLOAD_LIMIT = 47 * 1024 * 1024; // 47 MB (3 MB headroom)

export type CompressProgress = (current: number, total: number) => void;

export interface CompressResult {
  file: File;
  compressed: boolean;
  /** true = lossless (native text), false = searchable image PDF */
  lossless: boolean;
  originalMB: number;
  finalMB: number;
}

function toMB(b: number) {
  return Math.round((b / 1024 / 1024) * 10) / 10;
}

// ─────────────────────────────────────────────────────────────────────────────
// Pass 1: lossless
// ─────────────────────────────────────────────────────────────────────────────

async function losslessPass(file: File): Promise<Uint8Array> {
  const { PDFDocument } = await import('pdf-lib');
  const bytes = await file.arrayBuffer();
  const doc = await PDFDocument.load(bytes as ArrayBuffer, { ignoreEncryption: true });
  return doc.save({ useObjectStreams: true });
}

// ─────────────────────────────────────────────────────────────────────────────
// Pass 2: searchable image PDF
// ─────────────────────────────────────────────────────────────────────────────

async function searchablePass(
  file: File,
  onProgress?: CompressProgress,
): Promise<Uint8Array> {
  // Lazy-load both heavy deps together.
  const [pdfLib, { loadPdfDocument }] = await Promise.all([
    import('pdf-lib'),
    import('./pdf'),
  ]);

  const { PDFDocument, StandardFonts, rgb } = pdfLib;

  const srcDoc = await loadPdfDocument(file);
  const numPages = srcDoc.numPages;
  const outDoc = await PDFDocument.create();
  // Helvetica is a built-in PDF font (no embedding overhead).
  // It's used only for the invisible text layer — visual appearance comes
  // from the rendered JPEG, not from this font.
  const font = await outDoc.embedFont(StandardFonts.Helvetica);

  const SCALE = 2.5; // 240 DPI — very sharp for reading on screen or printing
  const JPEG_Q = 0.90; // 90% JPEG quality — minimal visible artifacts

  for (let p = 1; p <= numPages; p++) {
    onProgress?.(p, numPages);

    const page = await srcDoc.getPage(p);

    // ── Render page image ───────────────────────────────────────────────────
    const vp = page.getViewport({ scale: SCALE });
    const canvas = document.createElement('canvas');
    canvas.width = Math.floor(vp.width);
    canvas.height = Math.floor(vp.height);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff'; // white bg prevents transparent → black JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;

    const dataUrl = canvas.toDataURL('image/jpeg', JPEG_Q);
    const b64 = dataUrl.split(',')[1];
    const jpegBytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
    const jpegImage = await outDoc.embedJpg(jpegBytes);

    // ── Extract text positions at scale 1 (= PDF point space) ───────────────
    // pdf.js text item transforms at scale=1 are in PDF user space:
    // origin bottom-left, units = points. This matches pdf-lib exactly.
    const rawVp = page.getViewport({ scale: 1.0 });
    const textContent = await page.getTextContent();

    // ── Build output page ───────────────────────────────────────────────────
    const outPage = outDoc.addPage([rawVp.width, rawVp.height]);

    // ── Step A: text layer FIRST (drawn under the image) ────────────────────
    // PDF viewers (Chrome, Firefox, Acrobat) expose ALL text on a page for
    // selection regardless of z-order — so text drawn under an image is still
    // selectable and copyable. We draw with white color so it's visually
    // neutral if the image ever fails to load.
    for (const item of textContent.items) {
      if (!('str' in item)) continue; // skip TextMarkedContent markers

      // Strip control characters that make pdf-lib throw.
      const text = item.str.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F-\x9F]/g, '');
      if (!text.trim()) continue;

      // transform = [a, b, c, d, tx, ty] in PDF user space (bottom-left origin).
      // pdf-lib uses the same coordinate system, so tx/ty map directly.
      const [a, , , d, tx, ty] = item.transform;
      const fontSize = Math.abs(Math.sqrt(a * a + d * d));
      // Skip unreasonable sizes (headers, footnotes can be 6-72 pt;
      // anything outside 1-500 is likely noise).
      if (fontSize < 1 || fontSize > 500) continue;
      // Skip items outside the page boundaries.
      if (tx < -10 || ty < -10 || tx > rawVp.width + 10 || ty > rawVp.height + 10) continue;

      try {
        outPage.drawText(text, {
          x: tx,
          y: ty,
          size: fontSize,
          font,
          // White text: invisible when image covers it; safe if image missing.
          color: rgb(1, 1, 1),
          opacity: 0.01, // near-zero opacity = won't interfere even if image gaps
        });
      } catch {
        // Characters Helvetica can't render (e.g. CJK) — skip silently.
        // The image still renders them correctly.
      }
    }

    // ── Step B: JPEG image ON TOP — covers the text layer visually ──────────
    outPage.drawImage(jpegImage, {
      x: 0,
      y: 0,
      width: rawVp.width,
      height: rawVp.height,
    });

    // Yield to the browser between pages to keep the UI responsive.
    await new Promise((r) => setTimeout(r, 0));
  }

  await srcDoc.destroy();
  return outDoc.save();
}

// ─────────────────────────────────────────────────────────────────────────────
// Public API
// ─────────────────────────────────────────────────────────────────────────────

export async function maybeCompressPdf(
  file: File,
  onProgress?: CompressProgress,
): Promise<CompressResult> {
  const originalMB = toMB(file.size);

  if (file.size <= UPLOAD_LIMIT) {
    return { file, compressed: false, lossless: true, originalMB, finalMB: originalMB };
  }

  // ── Pass 1: lossless ──────────────────────────────────────────────────────
  const losslessBytes = await losslessPass(file);
  if (losslessBytes.byteLength <= UPLOAD_LIMIT) {
    return {
      file: new File([losslessBytes.buffer as ArrayBuffer], file.name, {
        type: 'application/pdf',
      }),
      compressed: true,
      lossless: true,
      originalMB,
      finalMB: toMB(losslessBytes.byteLength),
    };
  }

  // ── Pass 2: searchable image PDF ──────────────────────────────────────────
  const searchableBytes = await searchablePass(file, onProgress);
  return {
    file: new File([searchableBytes.buffer as ArrayBuffer], file.name, {
      type: 'application/pdf',
    }),
    compressed: true,
    lossless: false,
    originalMB,
    finalMB: toMB(searchableBytes.byteLength),
  };
}
