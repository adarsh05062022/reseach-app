import type { PaperStatus, Priority } from '@/db/types';
import { STATUS_LABEL, PRIORITY_LABEL } from '@/db/types';

const STATUS_STYLE: Record<PaperStatus, string> = {
  to_read: 'bg-slate-100 text-slate-600',
  reading: 'bg-amber-100 text-amber-700',
  read: 'bg-emerald-100 text-emerald-700',
};

const STATUS_DOT: Record<PaperStatus, string> = {
  to_read: 'bg-slate-400',
  reading: 'bg-amber-500',
  read: 'bg-emerald-500',
};

const NEXT: Record<PaperStatus, PaperStatus> = {
  to_read: 'reading',
  reading: 'read',
  read: 'to_read',
};

/** One-tap status control: clicking cycles To Read → Reading → Read. */
export function StatusControl({
  status,
  onChange,
  size = 'sm',
}: {
  status: PaperStatus;
  onChange: (next: PaperStatus) => void;
  size?: 'sm' | 'md';
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onChange(NEXT[status]);
      }}
      className={`chip ${STATUS_STYLE[status]} ${
        size === 'md' ? 'px-3 py-1 text-sm' : ''
      } hover:brightness-95`}
      title={`Status: ${STATUS_LABEL[status]} — click to mark as ${STATUS_LABEL[NEXT[status]]}`}
      aria-label={`Status ${STATUS_LABEL[status]}. Click to change to ${STATUS_LABEL[NEXT[status]]}.`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} aria-hidden />
      {STATUS_LABEL[status]}
    </button>
  );
}

export function StatusBadge({ status }: { status: PaperStatus }) {
  return (
    <span className={`chip ${STATUS_STYLE[status]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]}`} aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}

const PRIORITY_STYLE: Record<Priority, string> = {
  low: 'bg-slate-100 text-slate-500',
  medium: 'bg-sky-100 text-sky-700',
  high: 'bg-rose-100 text-rose-700',
};

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <span className={`chip ${PRIORITY_STYLE[priority]}`} title={`Priority: ${PRIORITY_LABEL[priority]}`}>
      {PRIORITY_LABEL[priority]}
    </span>
  );
}
