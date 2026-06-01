import type { Paper } from '@/db/types';

// Export helpers: BibTeX, CSV, JSON for a set of papers, plus single-paper
// citations (APA + BibTeX).

function lastName(author: string): string {
  const parts = author.trim().split(/\s+/);
  return parts.length ? parts[parts.length - 1] : author;
}

function firstTitleWord(title: string): string {
  const w = title.split(/\s+/).find((x) => /[a-z0-9]/i.test(x)) ?? 'untitled';
  return w.replace(/[^a-z0-9]/gi, '').toLowerCase();
}

/** A stable, human-readable BibTeX cite key, e.g. smith2021attention. */
export function bibtexKey(paper: Paper): string {
  const author = paper.authors[0] ? lastName(paper.authors[0]) : 'anon';
  const year = paper.year ?? 'n.d.';
  return `${author.replace(/[^a-z0-9]/gi, '').toLowerCase()}${year}${firstTitleWord(
    paper.title,
  )}`;
}

function bibField(name: string, value: string | number | undefined): string | null {
  if (value === undefined || value === '' || value === null) return null;
  return `  ${name} = {${String(value).replace(/[{}]/g, '')}}`;
}

export function toBibTeX(papers: Paper[]): string {
  return papers
    .map((p) => {
      const type = p.venue ? 'article' : 'misc';
      const fields = [
        bibField('title', p.title),
        bibField('author', p.authors.join(' and ')),
        bibField('year', p.year ?? undefined),
        bibField(type === 'article' ? 'journal' : 'howpublished', p.venue),
        bibField('doi', p.doi),
        bibField('url', p.url),
        bibField('abstract', p.abstract),
      ].filter(Boolean);
      return `@${type}{${bibtexKey(p)},\n${fields.join(',\n')}\n}`;
    })
    .join('\n\n');
}

function csvCell(value: string | number | null): string {
  const s = value === null ? '' : String(value);
  if (/[",\n]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCSV(papers: Paper[]): string {
  const headers = [
    'title',
    'authors',
    'year',
    'venue',
    'doi',
    'url',
    'status',
    'priority',
    'abstract',
  ];
  const rows = papers.map((p) =>
    [
      p.title,
      p.authors.join('; '),
      p.year,
      p.venue,
      p.doi,
      p.url,
      p.status,
      p.priority,
      p.abstract,
    ]
      .map(csvCell)
      .join(','),
  );
  return [headers.join(','), ...rows].join('\n');
}

export function toJSON(papers: Paper[]): string {
  return JSON.stringify(
    papers.map((p) => ({
      title: p.title,
      authors: p.authors,
      year: p.year,
      venue: p.venue,
      doi: p.doi,
      url: p.url,
      status: p.status,
      priority: p.priority,
      abstract: p.abstract,
    })),
    null,
    2,
  );
}

/** APA-style author list: "Smith, J., & Doe, A." (best-effort from full names). */
function apaAuthors(authors: string[]): string {
  if (authors.length === 0) return '';
  const formatted = authors.map((a) => {
    const parts = a.trim().split(/\s+/);
    if (parts.length === 1) return parts[0];
    const family = parts[parts.length - 1];
    const initials = parts
      .slice(0, -1)
      .map((p) => p[0].toUpperCase() + '.')
      .join(' ');
    return `${family}, ${initials}`;
  });
  if (formatted.length === 1) return formatted[0];
  return formatted.slice(0, -1).join(', ') + ', & ' + formatted[formatted.length - 1];
}

export function apaCitation(paper: Paper): string {
  const authors = apaAuthors(paper.authors);
  const year = paper.year ? `(${paper.year}).` : '(n.d.).';
  const title = paper.title ? `${paper.title}.` : '';
  const venue = paper.venue ? ` ${paper.venue}.` : '';
  const link = paper.doi
    ? ` https://doi.org/${paper.doi.replace(/^https?:\/\/doi\.org\//, '')}`
    : paper.url
      ? ` ${paper.url}`
      : '';
  return [authors, year, title].filter(Boolean).join(' ') + venue + link;
}

export function singleBibTeX(paper: Paper): string {
  return toBibTeX([paper]);
}

/** Trigger a browser download of a text payload. */
export function downloadText(
  filename: string,
  text: string,
  mime = 'text/plain',
): void {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'export'
  );
}
