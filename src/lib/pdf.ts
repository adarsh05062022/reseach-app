// PDF auto-detect: read a DOI/arXiv id AND a best-guess title out of an
// uploaded PDF, so dropping a file fills the form even for manuscripts with no
// DOI. Pulls in pdf.js, so it's only ever loaded via dynamic import() (see
// PaperForm) to keep it out of the initial bundle.
import * as pdfjs from 'pdfjs-dist';
// Vite's `?worker` import gives a real (module) Worker constructor — more
// reliable than `?url` for pdf.js v4's ESM worker.
import PdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?worker';
import { findIdentifierInText } from './crossref';

pdfjs.GlobalWorkerOptions.workerPort = new PdfjsWorker();

export type PdfDoc = Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>;
export type PdfPageProxy = Awaited<ReturnType<PdfDoc['getPage']>>;

/** Load a PDF blob into a pdf.js document for rendering. */
export async function loadPdfDocument(blob: Blob): Promise<PdfDoc> {
  const data = await blob.arrayBuffer();
  return pdfjs.getDocument({ data }).promise;
}

export interface PdfMeta {
  identifier: string | null; // DOI or arXiv id, if found
  title: string | null; // best-guess title from the page or metadata
}

interface TextItemLike {
  str?: string;
  transform?: number[];
  height?: number;
}

/** Approximate on-page font size of a text run. */
function fontSize(it: TextItemLike): number {
  const fromTransform = it.transform ? Math.abs(it.transform[3] ?? 0) : 0;
  return Math.max(fromTransform, it.height ?? 0);
}

/**
 * Heuristic: an academic paper's title is the largest block of text in the top
 * portion of page 1. Collect the runs at (near) the biggest font size and join
 * them in reading order.
 */
function guessTitle(items: TextItemLike[], pageHeight: number): string | null {
  const good = items.filter((it) => (it.str ?? '').trim().length > 0);
  if (good.length === 0) return null;

  // Prefer the top ~55% of the page (titles sit near the top).
  const topCut = pageHeight * 0.45; // y measured from the bottom
  const top = good.filter((it) => (it.transform?.[5] ?? 0) >= topCut);
  const pool = top.length >= 1 ? top : good;

  const maxFs = Math.max(...pool.map(fontSize));
  if (maxFs <= 0) return null;

  const titleItems = pool
    .filter((it) => fontSize(it) >= maxFs * 0.85)
    .sort(
      (a, b) =>
        (b.transform?.[5] ?? 0) - (a.transform?.[5] ?? 0) || // top first
        (a.transform?.[4] ?? 0) - (b.transform?.[4] ?? 0), // then left→right
    );

  const title = titleItems
    .map((it) => it.str ?? '')
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (title.length < 4) return null;
  return title.length > 300 ? title.slice(0, 300) : title;
}

async function metadataTitle(
  doc: Awaited<ReturnType<typeof pdfjs.getDocument>['promise']>,
): Promise<string | null> {
  try {
    const md = await doc.getMetadata();
    const info = md.info as { Title?: string } | undefined;
    const t = (info?.Title ?? '').trim();
    if (t.length >= 4 && !/^(untitled|microsoft word|.*\.(docx?|tex|pdf))$/i.test(t)) {
      return t;
    }
  } catch {
    /* ignore */
  }
  return null;
}

/** Read the first pages of a PDF and return any identifier + a title guess. */
export async function extractPdfMeta(file: File): Promise<PdfMeta> {
  const data = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data }).promise;
  try {
    let text = '';
    let page1Items: TextItemLike[] = [];
    let page1Height = 0;
    const pages = Math.min(3, doc.numPages);
    for (let i = 1; i <= pages; i++) {
      const page = await doc.getPage(i);
      if (i === 1) page1Height = page.getViewport({ scale: 1 }).height;
      const content = await page.getTextContent();
      if (i === 1) page1Items = content.items as TextItemLike[];
      text +=
        content.items.map((it) => ('str' in it ? it.str : '')).join(' ') + '\n';
    }
    const identifier = findIdentifierInText(text);
    const title = guessTitle(page1Items, page1Height) ?? (await metadataTitle(doc));
    return { identifier, title };
  } finally {
    await doc.destroy();
  }
}
