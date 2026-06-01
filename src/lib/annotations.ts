import { supabase } from './supabase';
import { uid, now } from './utils';
import type { Annotation, NormPoint, NormRect } from '@/db/types';

export async function addHighlight(
  userId: string,
  paperId: string,
  page: number,
  color: string,
  rects: NormRect[],
  text: string,
): Promise<Annotation> {
  const a: Annotation = {
    id: uid(),
    user_id: userId,
    paper_id: paperId,
    page,
    type: 'highlight',
    color,
    rects,
    text,
    created_at: now(),
    updated_at: now(),
  };
  const { error } = await supabase.from('annotations').insert(a);
  if (error) throw new Error(error.message);
  return a;
}

export async function addInk(
  userId: string,
  paperId: string,
  page: number,
  color: string,
  path: NormPoint[],
): Promise<Annotation> {
  const a: Annotation = {
    id: uid(),
    user_id: userId,
    paper_id: paperId,
    page,
    type: 'ink',
    color,
    paths: [path],
    created_at: now(),
    updated_at: now(),
  };
  const { error } = await supabase.from('annotations').insert(a);
  if (error) throw new Error(error.message);
  return a;
}

export async function deleteAnnotation(id: string): Promise<void> {
  const { error } = await supabase.from('annotations').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function clearPaperAnnotations(paperId: string): Promise<void> {
  const { error } = await supabase
    .from('annotations')
    .delete()
    .eq('paper_id', paperId);
  if (error) throw new Error(error.message);
}
