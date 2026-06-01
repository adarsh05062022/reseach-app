import { useState } from 'react';
import { useNotesForPaper } from '@/lib/hooks';
import { createNote, deleteNote, updateNote } from '@/lib/notes';
import { useUnsavedWarning } from '@/lib/useUnsavedWarning';
import { useToast } from './ui/Toast';
import { Markdown } from './Markdown';
import { ConfirmDialog } from './ui/ConfirmDialog';
import { EditIcon, TrashIcon, PlusIcon, CheckIcon, CloseIcon } from './ui/icons';
import type { Note } from '@/db/types';

function NoteEditorRow({
  initialBody,
  initialPage,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initialBody: string;
  initialPage: number | null;
  submitLabel: string;
  onSubmit: (body: string, page: number | null) => Promise<void>;
  onCancel?: () => void;
}) {
  const [body, setBody] = useState(initialBody);
  const [page, setPage] = useState<string>(initialPage ? String(initialPage) : '');
  const [busy, setBusy] = useState(false);
  const dirty = body.trim() !== initialBody.trim();
  useUnsavedWarning(dirty);

  async function submit() {
    if (!body.trim()) return;
    setBusy(true);
    try {
      await onSubmit(body.trim(), page ? Number(page) : null);
      if (!onCancel) setBody(''); // adding mode: clear after save
      setPage('');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      <textarea
        className="input min-h-[90px] resize-y font-mono text-[13px]"
        placeholder="Write a note in markdown…  **bold**, - lists, `code`"
        value={body}
        onChange={(e) => setBody(e.target.value)}
      />
      <div className="mt-2 flex items-center gap-2">
        <label className="flex items-center gap-1.5 text-xs text-slate-500">
          Page
          <input
            type="number"
            className="input h-8 w-20 py-1 text-sm"
            value={page}
            onChange={(e) => setPage(e.target.value)}
            placeholder="—"
          />
        </label>
        <div className="flex-1" />
        {onCancel && (
          <button className="btn-ghost py-1.5" onClick={onCancel} disabled={busy}>
            <CloseIcon className="h-4 w-4" /> Cancel
          </button>
        )}
        <button
          className="btn-primary py-1.5"
          onClick={submit}
          disabled={busy || !body.trim()}
        >
          {onCancel ? <CheckIcon className="h-4 w-4" /> : <PlusIcon className="h-4 w-4" />}
          {busy ? 'Saving…' : submitLabel}
        </button>
      </div>
    </div>
  );
}

function NoteItem({ note }: { note: Note }) {
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3">
      {editing ? (
        <NoteEditorRow
          initialBody={note.body}
          initialPage={note.page}
          submitLabel="Save"
          onCancel={() => setEditing(false)}
          onSubmit={async (body, page) => {
            await updateNote(note.id, { body, page });
            toast.success('Note updated.');
            setEditing(false);
          }}
        />
      ) : (
        <>
          <div className="mb-1.5 flex items-center gap-2">
            {note.page != null && (
              <span className="chip bg-brand-50 text-brand-700">p. {note.page}</span>
            )}
            <span className="text-xs text-slate-400">
              {new Date(note.updated_at).toLocaleDateString()}
            </span>
            <div className="flex-1" />
            <button
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              onClick={() => setEditing(true)}
              aria-label="Edit note"
            >
              <EditIcon className="h-4 w-4" />
            </button>
            <button
              className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-600"
              onClick={() => setConfirming(true)}
              aria-label="Delete note"
            >
              <TrashIcon className="h-4 w-4" />
            </button>
          </div>
          <Markdown>{note.body}</Markdown>
        </>
      )}
      <ConfirmDialog
        open={confirming}
        title="Delete note?"
        danger
        confirmLabel="Delete"
        message="This note will be permanently removed."
        onConfirm={async () => {
          await deleteNote(note.id);
          toast.success('Note deleted.');
          setConfirming(false);
        }}
        onCancel={() => setConfirming(false)}
      />
    </div>
  );
}

export function NotesPanel({
  paperId,
  userId,
}: {
  paperId: string;
  userId: string;
}) {
  const notes = useNotesForPaper(paperId);
  const toast = useToast();

  return (
    <div className="space-y-3">
      <NoteEditorRow
        initialBody=""
        initialPage={null}
        submitLabel="Add note"
        onSubmit={async (body, page) => {
          await createNote(userId, paperId, body, page);
          toast.success('Note added.');
        }}
      />
      {notes === undefined ? (
        <p className="text-sm text-slate-400">Loading notes…</p>
      ) : notes.length === 0 ? (
        <p className="py-2 text-center text-sm text-slate-400">
          No notes yet. Jot down your first thought above.
        </p>
      ) : (
        notes.map((n) => <NoteItem key={n.id} note={n} />)
      )}
    </div>
  );
}
