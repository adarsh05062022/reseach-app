import { useState } from 'react';
import { toBibTeX, toCSV, toJSON, downloadText, slugify } from '@/lib/export';
import { useToast } from './ui/Toast';
import { ExportIcon, ChevronDownIcon } from './ui/icons';
import type { Paper } from '@/db/types';

/** Export the given papers (already scoped to a workspace or the whole library). */
export function ExportMenu({
  papers,
  name,
}: {
  papers: Paper[];
  name: string;
}) {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const base = slugify(name);

  function run(kind: 'bib' | 'csv' | 'json') {
    setOpen(false);
    if (papers.length === 0) {
      toast.error('Nothing to export — this view has no papers.');
      return;
    }
    if (kind === 'bib') downloadText(`${base}.bib`, toBibTeX(papers), 'application/x-bibtex');
    if (kind === 'csv') downloadText(`${base}.csv`, toCSV(papers), 'text/csv');
    if (kind === 'json') downloadText(`${base}.json`, toJSON(papers), 'application/json');
    toast.success(`Exported ${papers.length} paper(s) as ${kind.toUpperCase()}.`);
  }

  return (
    <div className="relative">
      <button className="btn-secondary" onClick={() => setOpen((o) => !o)} aria-haspopup="menu" aria-expanded={open}>
        <ExportIcon className="h-4 w-4" /> Export
        <ChevronDownIcon className="h-3.5 w-3.5" />
      </button>
      {open && (
        <>
          <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
          <div
            role="menu"
            className="absolute right-0 z-20 mt-1 w-44 overflow-hidden rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg"
          >
            <button role="menuitem" className="block w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100" onClick={() => run('bib')}>
              BibTeX (.bib)
            </button>
            <button role="menuitem" className="block w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100" onClick={() => run('csv')}>
              CSV (.csv)
            </button>
            <button role="menuitem" className="block w-full px-3 py-1.5 text-left text-slate-700 hover:bg-slate-100" onClick={() => run('json')}>
              JSON (.json)
            </button>
          </div>
        </>
      )}
    </div>
  );
}
