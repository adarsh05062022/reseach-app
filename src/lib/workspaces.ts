import { supabase } from './supabase';
import { uid, now } from './utils';
import type { Workspace } from '@/db/types';

export const UNSORTED_NAME = 'Unsorted';

export async function ensureDefaultWorkspace(userId: string): Promise<Workspace> {
  const { data: existing } = await supabase
    .from('workspaces')
    .select('*')
    .eq('user_id', userId)
    .eq('is_default', true)
    .maybeSingle();
  if (existing) return existing as Workspace;

  const ws: Workspace = {
    id: uid(),
    user_id: userId,
    name: UNSORTED_NAME,
    description: 'Papers not assigned to a specific workspace.',
    color: '#64748b',
    archived: false,
    is_default: true,
    created_at: now(),
    updated_at: now(),
  };
  const { error } = await supabase.from('workspaces').insert(ws);
  if (error) throw new Error(error.message);
  return ws;
}

export async function createWorkspace(
  userId: string,
  data: { name: string; description?: string; color: string },
): Promise<Workspace> {
  const ws: Workspace = {
    id: uid(),
    user_id: userId,
    name: data.name.trim(),
    description: data.description?.trim() ?? '',
    color: data.color,
    archived: false,
    is_default: false,
    created_at: now(),
    updated_at: now(),
  };
  const { error } = await supabase.from('workspaces').insert(ws);
  if (error) throw new Error(error.message);
  return ws;
}

export async function updateWorkspace(
  id: string,
  patch: Partial<Pick<Workspace, 'name' | 'description' | 'color' | 'archived'>>,
): Promise<void> {
  const { error } = await supabase
    .from('workspaces')
    .update({ ...patch, updated_at: now() })
    .eq('id', id);
  if (error) throw new Error(error.message);
}

export async function deleteWorkspace(workspace: Workspace): Promise<void> {
  if (workspace.is_default) throw new Error('The Unsorted workspace cannot be deleted.');
  const unsorted = await ensureDefaultWorkspace(workspace.user_id);
  const { error: moveErr } = await supabase
    .from('papers')
    .update({ workspace_id: unsorted.id, updated_at: now() })
    .eq('workspace_id', workspace.id);
  if (moveErr) throw new Error(moveErr.message);
  const { error } = await supabase.from('workspaces').delete().eq('id', workspace.id);
  if (error) throw new Error(error.message);
}
