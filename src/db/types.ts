// Domain types for Research Desk. These mirror the data model in SPEC.md but
// are adapted for a local-first (IndexedDB / Dexie) store. PDFs are kept as
// Blobs in a dedicated table; papers reference them by `pdf_path` (the pdf id).

export type PaperStatus = 'to_read' | 'reading' | 'read';
export type Priority = 'low' | 'medium' | 'high';

export const STATUSES: PaperStatus[] = ['to_read', 'reading', 'read'];
export const PRIORITIES: Priority[] = ['low', 'medium', 'high'];

export const STATUS_LABEL: Record<PaperStatus, string> = {
  to_read: 'To Read',
  reading: 'Reading',
  read: 'Read',
};

export const PRIORITY_LABEL: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

/** A local account. Passwords are stored only as PBKDF2 hashes (see lib/hash.ts). */
export interface User {
  id: string;
  email: string;
  name: string;
  /** 'password' for local accounts, 'google' for Google Sign-In. */
  provider: 'password' | 'google';
  /** PBKDF2 hash, only present for password accounts. */
  passwordHash?: string;
  salt?: string;
  created_at: string;
}

export interface Workspace {
  id: string;
  user_id: string;
  name: string;
  description: string;
  color: string; // hex, for the sidebar dot
  archived: boolean;
  /** Marks the auto-created "Unsorted" workspace; it cannot be deleted. */
  is_default?: boolean;
  created_at: string;
  updated_at: string;
}

export interface Paper {
  id: string;
  user_id: string;
  workspace_id: string;
  title: string;
  authors: string[];
  year: number | null;
  venue: string;
  doi: string;
  url: string;
  abstract: string;
  status: PaperStatus;
  priority: Priority;
  /** id of a PdfFile row, or null when no PDF is attached. */
  pdf_path: string | null;
  pdf_name?: string;
  added_at: string;
  updated_at: string;
}

export interface Tag {
  id: string;
  user_id: string;
  name: string;
  color: string;
}

export interface PaperTag {
  id: string;
  paper_id: string;
  tag_id: string;
}

export interface Note {
  id: string;
  user_id: string;
  paper_id: string;
  body: string; // markdown
  page: number | null;
  created_at: string;
  updated_at: string;
}

export interface PdfFile {
  id: string;
  user_id: string;
  name: string;
  size: number;
  blob: Blob;
  created_at: string;
}

export type AnnotationType = 'highlight' | 'ink';

/** A rectangle in page-normalized coordinates (0..1), zoom-independent. */
export interface NormRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface NormPoint {
  x: number;
  y: number;
}

/** A highlight or freehand drawing on a specific PDF page. */
export interface Annotation {
  id: string;
  user_id: string;
  paper_id: string;
  page: number; // 1-based
  type: AnnotationType;
  color: string;
  /** highlight: one rect per text line (normalized). */
  rects?: NormRect[];
  /** ink: list of strokes, each a list of normalized points. */
  paths?: NormPoint[][];
  /** highlight: the selected text (for reference/search). */
  text?: string;
  created_at: string;
  updated_at: string;
}
