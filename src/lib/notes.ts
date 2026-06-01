import { supabase } from './supabase';
import { uid, now } from './utils';
import type { Note } from '@/db/types';

export async function createNote(
  userId: string,
  paperId: string,
  body: string,
  page: number | null,
): Promise<Note> {
  const note: Note = {
    id: uid(),
    user_id: userId,
    paper_id: paperId,
    body,
    page,
    created_at: now(),
    updated_at: now(),
  };
  const { error } = await supabase.from('notes').insert(note);
  if (error) throw new Error(error.message);
  return note;
}

export async function updateNote(
  id: string,
  patch: Partial<Pick<Note, 'body' | 'page'>>,
): Promise<void> {
  const { error } = await supabase
    .from('notes')
    .update({ ...patch, updated_at: now() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteNote(id: string): Promise<void> {
  const { error } = await supabase.from('notes').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
