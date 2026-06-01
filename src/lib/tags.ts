import { supabase } from './supabase';
import { uid } from './utils';
import type { Tag } from '@/db/types';

export async function createTag(userId: string, name: string, color: string): Promise<Tag> {
  const clean = name.trim();
  if (!clean) throw new Error('Tag name is required.');
  // Deduplicate case-insensitively.
  const { data: existing } = await supabase
    .from('tags')
    .select('*')
    .eq('user_id', userId)
    .ilike('name', clean)
    .maybeSingle();
  if (existing) return existing as Tag;

  const tag: Tag = { id: uid(), user_id: userId, name: clean, color };
  const { error } = await supabase.from('tags').insert(tag);
  if (error) throw new Error(error.message);
  return tag;
}

export async function renameTag(id: string, name: string): Promise<void> {
  const { error } = await supabase.from('tags').update({ name: name.trim() }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function recolorTag(id: string, color: string): Promise<void> {
  const { error } = await supabase.from('tags').update({ color }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteTag(id: string): Promise<void> {
  const { error } = await supabase.from('tags').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export async function getTagIdsForPaper(paperId: string): Promise<string[]> {
  const { data } = await supabase
    .from('paper_tags')
    .select('tag_id')
    .eq('paper_id', paperId);
  return (data ?? []).map((r: { tag_id: string }) => r.tag_id);
}

export async function addTagToPaper(paperId: string, tagId: string): Promise<void> {
  const { error } = await supabase
    .from('paper_tags')
    .upsert({ id: uid(), paper_id: paperId, tag_id: tagId }, { onConflict: 'paper_id,tag_id' });
  if (error) throw new Error(error.message);
}

export async function removeTagFromPaper(paperId: string, tagId: string): Promise<void> {
  const { error } = await supabase
    .from('paper_tags')
    .delete()
    .eq('paper_id', paperId)
    .eq('tag_id', tagId);
  if (error) throw new Error(error.message);
}

export async function setPaperTags(paperId: string, tagIds: string[]): Promise<void> {
  // Delete all existing links for this paper, then insert the new set.
  const { error: delErr } = await supabase
    .from('paper_tags')
    .delete()
    .eq('paper_id', paperId);
  if (delErr) throw new Error(delErr.message);
  if (tagIds.length === 0) return;
  const rows = tagIds.map((tag_id) => ({ id: uid(), paper_id: paperId, tag_id }));
  const { error } = await supabase.from('paper_tags').insert(rows);
  if (error) throw new Error(error.message);
}
