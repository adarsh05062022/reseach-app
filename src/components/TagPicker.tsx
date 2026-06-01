import { useState } from 'react';
import { useAuth } from '@/lib/auth';
import { useTags } from '@/lib/hooks';
import { createTag } from '@/lib/tags';
import { randomColor } from '@/db/db';
import { useToast } from './ui/Toast';
import { CheckIcon, PlusIcon } from './ui/icons';

/**
 * Select/deselect tags for a paper and create new tags inline. Tags are shared
 * across all workspaces (reusable per the spec).
 */
export function TagPicker({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (ids: string[]) => void;
}) {
  const { user } = useAuth();
  const tags = useTags();
  const toast = useToast();
  const [newName, setNewName] = useState('');

  function toggle(id: string) {
    onChange(
      selected.includes(id) ? selected.filter((t) => t !== id) : [...selected, id],
    );
  }

  async function addTag() {
    const name = newName.trim();
    if (!name || !user) return;
    try {
      const tag = await createTag(user.id, name, randomColor());
      if (!selected.includes(tag.id)) onChange([...selected, tag.id]);
      setNewName('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not create tag.');
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-1.5">
        {(tags ?? []).map((t) => {
          const on = selected.includes(t.id);
          return (
            <button
              type="button"
              key={t.id}
              onClick={() => toggle(t.id)}
              className={`chip border transition ${
                on
                  ? 'border-transparent text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
              style={on ? { backgroundColor: t.color } : undefined}
              aria-pressed={on}
            >
              {on && <CheckIcon className="h-3 w-3" />}
              {t.name}
            </button>
          );
        })}
        {tags && tags.length === 0 && (
          <span className="text-xs text-slate-400">No tags yet — create one below.</span>
        )}
      </div>
      <div className="mt-2 flex gap-2">
        <input
          className="input h-9 flex-1 py-1.5 text-sm"
          placeholder="New tag name"
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addTag();
            }
          }}
        />
        <button
          type="button"
          className="btn-secondary h-9 py-1.5"
          onClick={addTag}
          disabled={!newName.trim()}
        >
          <PlusIcon className="h-4 w-4" /> Add
        </button>
      </div>
    </div>
  );
}
