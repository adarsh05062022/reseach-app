import { supabase } from './supabase';
import { uid, now } from './utils';
import type { Paper, PaperStatus, Priority } from '@/db/types';

export interface PaperInput {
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
}

export function emptyPaperInput(workspaceId: string): PaperInput {
  return {
    workspace_id: workspaceId,
    title: '',
    authors: [],
    year: null,
    venue: '',
    doi: '',
    url: '',
    abstract: '',
    status: 'to_read',
    priority: 'medium',
  };
}

export async function createPaper(userId: string, input: PaperInput): Promise<Paper> {
  const paper: Paper = {
    id: uid(),
    user_id: userId,
    pdf_path: null,
    added_at: now(),
    updated_at: now(),
    ...input,
    title: input.title.trim(),
  };
  const { error } = await supabase.from('papers').insert(paper);
  if (error) throw new Error(error.message);
  return paper;
}

export async function updatePaper(id: string, patch: Partial<PaperInput>): Promise<void> {
  const { error } = await supabase
    .from('papers')
    .update({ ...patch, updated_at: now() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function setStatus(id: string, status: PaperStatus): Promise<void> {
  const { error } = await supabase
    .from('papers')
    .update({ status, updated_at: now() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function movePaper(id: string, workspaceId: string): Promise<void> {
  const { error } = await supabase
    .from('papers')
    .update({ workspace_id: workspaceId, updated_at: now() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

/** Delete a paper and all its attachments. */
export async function deletePaper(paper: Paper): Promise<void> {
  // Remove the PDF from Storage if one is attached.
  if (paper.pdf_path) {
    await supabase.storage.from('pdfs').remove([paper.pdf_path]);
  }
  // The cascade on the DB handles notes, paper_tags, annotations.
  const { error } = await supabase.from('papers').delete().eq('id', paper.id);
  if (error) throw new Error(error.message);
}

/** Upload a PDF to Supabase Storage and link it to the paper. */
export async function attachPdf(userId: string, paper: Paper, file: File): Promise<void> {
  // Remove the previous PDF if any.
  if (paper.pdf_path) {
    await supabase.storage.from('pdfs').remove([paper.pdf_path]);
  }
  const path = `${userId}/${uid()}.pdf`;
  const { error: upErr } = await supabase.storage
    .from('pdfs')
    .upload(path, file, { contentType: 'application/pdf', upsert: false });
  if (upErr) throw new Error(upErr.message);

  const { error } = await supabase
    .from('papers')
    .update({ pdf_path: path, pdf_name: file.name, updated_at: now() })
    .eq('id', paper.id);
  if (error) throw new Error(error.message);
}

export async function removePdf(paper: Paper): Promise<void> {
  if (!paper.pdf_path) return;
  await supabase.storage.from('pdfs').remove([paper.pdf_path]);
  const { error } = await supabase
    .from('papers')
    .update({ pdf_path: null, pdf_name: null, updated_at: now() })
    .eq('id', paper.id);
  if (error) throw new Error(error.message);
}

/** Download a PDF from Storage and return it as a Blob. */
export async function getPdfBlob(pdfPath: string): Promise<Blob | null> {
  const { data, error } = await supabase.storage.from('pdfs').download(pdfPath);
  if (error || !data) return null;
  return data;
}
