import { useState } from 'react';
import { Modal } from './ui/Modal';
import { apaCitation, singleBibTeX } from '@/lib/export';
import { useToast } from './ui/Toast';
import { CopyIcon } from './ui/icons';
import type { Paper } from '@/db/types';

function CopyBlock({ label, text }: { label: string; text: string }) {
  const toast = useToast();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      toast.success(`${label} copied to clipboard.`);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      toast.error('Could not copy — select and copy manually.');
    }
  }

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-sm font-semibold text-slate-700">{label}</span>
        <button className="btn-secondary py-1 text-xs" onClick={copy}>
          <CopyIcon className="h-3.5 w-3.5" /> {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-3 font-mono text-xs text-slate-700">
        {text}
      </pre>
    </div>
  );
}

export function CitationModal({
  open,
  onClose,
  paper,
}: {
  open: boolean;
  onClose: () => void;
  paper: Paper | null;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Cite this paper" size="max-w-xl">
      {paper && (
        <div className="space-y-4">
          <CopyBlock label="APA" text={apaCitation(paper)} />
          <CopyBlock label="BibTeX" text={singleBibTeX(paper)} />
        </div>
      )}
    </Modal>
  );
}
