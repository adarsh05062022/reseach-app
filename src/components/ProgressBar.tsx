import type { Paper } from '@/db/types';

export interface StatusCounts {
  to_read: number;
  reading: number;
  read: number;
  total: number;
}

export function countByStatus(papers: Paper[]): StatusCounts {
  const c: StatusCounts = { to_read: 0, reading: 0, read: 0, total: papers.length };
  for (const p of papers) c[p.status]++;
  return c;
}

/** "X of Y read" progress bar with a three-segment breakdown. */
export function ProgressBar({ counts }: { counts: StatusCounts }) {
  const { read, reading, total } = counts;
  const pct = (n: number) => (total ? (n / total) * 100 : 0);

  return (
    <div className="w-full">
      <div className="mb-1 flex items-center justify-between text-xs text-slate-500">
        <span>
          <strong className="text-slate-700">{read}</strong> of {total} read
        </span>
        <span className="hidden sm:inline">
          {counts.to_read} to read · {reading} reading · {read} read
        </span>
      </div>
      <div
        className="flex h-2 w-full overflow-hidden rounded-full bg-slate-100"
        role="progressbar"
        aria-valuenow={Math.round(pct(read))}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`${read} of ${total} papers read`}
      >
        <div className="bg-emerald-500" style={{ width: `${pct(read)}%` }} />
        <div className="bg-amber-400" style={{ width: `${pct(reading)}%` }} />
      </div>
    </div>
  );
}
