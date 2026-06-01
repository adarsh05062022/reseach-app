// Live-data hooks backed by Supabase Realtime. Each hook fetches its data on
// mount then subscribes to table-level changes so the UI updates automatically
// when any device writes to the database.

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { useUserId } from './auth';
import type { Annotation, Note, Paper, PaperTag, Tag, Workspace } from '@/db/types';

// ─────────────────────────────────────────────────────────────────────────────
// Generic helper
// ─────────────────────────────────────────────────────────────────────────────

/**
 * Fetch a Supabase query on mount and re-run it whenever any row in `table`
 * changes. Returns `undefined` while the first fetch is in flight.
 *
 * Channel names must be unique per subscription — we append a random suffix so
 * React StrictMode's double-invoke never tries to call .on() on an already-
 * subscribed channel (which throws).
 */
function useRealtimeQuery<T>(
  table: string,
  fetcher: () => Promise<T | null>,
  deps: unknown[],
): T | undefined {
  const [data, setData] = useState<T | undefined>(undefined);

  useEffect(() => {
    let mounted = true;
    // Unique name per effect invocation — avoids StrictMode channel reuse.
    const channelName = `${table}-${Math.random().toString(36).slice(2)}`;

    async function run() {
      const result = await fetcher();
      if (mounted && result !== null) setData(result);
    }

    run();

    const ch = supabase
      .channel(channelName)
      .on('postgres_changes', { event: '*', schema: 'public', table }, run)
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  return data;
}

// ─────────────────────────────────────────────────────────────────────────────
// Workspaces
// ─────────────────────────────────────────────────────────────────────────────

export function useWorkspaces(): Workspace[] | undefined {
  const userId = useUserId();
  return useRealtimeQuery<Workspace[]>(
    'workspaces',
    async () => {
      const { data } = await supabase
        .from('workspaces')
        .select('*')
        .eq('user_id', userId);
      if (!data) return null;
      return data.sort((a: Workspace, b: Workspace) => {
        if (a.is_default && !b.is_default) return -1;
        if (b.is_default && !a.is_default) return 1;
        return a.name.localeCompare(b.name);
      });
    },
    [userId],
  );
}

export function useWorkspace(id: string | null): Workspace | undefined {
  const userId = useUserId();
  return useRealtimeQuery<Workspace>(
    'workspaces',
    async () => {
      if (!id) return null;
      const { data } = await supabase
        .from('workspaces')
        .select('*')
        .eq('id', id)
        .eq('user_id', userId)
        .maybeSingle();
      return data ?? null;
    },
    [id, userId],
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Papers
// ─────────────────────────────────────────────────────────────────────────────

export function useAllPapers(): Paper[] | undefined {
  const userId = useUserId();
  return useRealtimeQuery<Paper[]>(
    'papers',
    async () => {
      const { data } = await supabase
        .from('papers')
        .select('*')
        .eq('user_id', userId);
      return data ?? null;
    },
    [userId],
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Tags
// ─────────────────────────────────────────────────────────────────────────────

export function useTags(): Tag[] | undefined {
  const userId = useUserId();
  return useRealtimeQuery<Tag[]>(
    'tags',
    async () => {
      const { data } = await supabase
        .from('tags')
        .select('*')
        .eq('user_id', userId)
        .order('name');
      return data ?? null;
    },
    [userId],
  );
}

export function usePaperTags(): PaperTag[] | undefined {
  const userId = useUserId();
  return useRealtimeQuery<PaperTag[]>(
    'paper_tags',
    async () => {
      // paper_tags has no user_id — join through papers to scope to this user.
      const { data } = await supabase
        .from('paper_tags')
        .select('id, paper_id, tag_id, papers!inner(user_id)')
        .eq('papers.user_id', userId);
      if (!data) return null;
      return data.map(({ id, paper_id, tag_id }: { id: string; paper_id: string; tag_id: string }) => ({
        id,
        paper_id,
        tag_id,
      }));
    },
    [userId],
  );
}

export function usePaperTagIds(paperId: string | null | undefined): string[] {
  const userId = useUserId();
  return (
    useRealtimeQuery<string[]>(
      'paper_tags',
      async () => {
        if (!paperId) return [];
        const { data } = await supabase
          .from('paper_tags')
          .select('tag_id')
          .eq('paper_id', paperId);
        return data ? data.map((r: { tag_id: string }) => r.tag_id) : [];
      },
      [paperId, userId],
    ) ?? []
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Notes
// ─────────────────────────────────────────────────────────────────────────────

export function useNotesForUser(): Note[] | undefined {
  const userId = useUserId();
  return useRealtimeQuery<Note[]>(
    'notes',
    async () => {
      const { data } = await supabase
        .from('notes')
        .select('*')
        .eq('user_id', userId);
      return data ?? null;
    },
    [userId],
  );
}

export function useNotesForPaper(paperId: string | null): Note[] | undefined {
  const userId = useUserId();
  return useRealtimeQuery<Note[]>(
    'notes',
    async () => {
      if (!paperId) return [];
      const { data } = await supabase
        .from('notes')
        .select('*')
        .eq('paper_id', paperId)
        .eq('user_id', userId)
        .order('created_at', { ascending: false });
      return data ?? null;
    },
    [paperId, userId],
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Annotations
// ─────────────────────────────────────────────────────────────────────────────

export function useAnnotationsForPaper(paperId: string): Annotation[] {
  const userId = useUserId();
  return (
    useRealtimeQuery<Annotation[]>(
      'annotations',
      async () => {
        const { data } = await supabase
          .from('annotations')
          .select('*')
          .eq('paper_id', paperId)
          .eq('user_id', userId);
        if (!data) return null;
        return data.map((a) => ({
          ...a,
          rects: a.rects ?? undefined,
          paths: a.paths ?? undefined,
        }));
      },
      [paperId, userId],
    ) ?? []
  );
}
