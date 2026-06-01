// Metadata auto-fill. Accepts a DOI, an arXiv id/URL, any link containing one,
// OR a free-text title — so the user rarely has to type fields by hand.
//   - DOI            -> CrossRef works/{doi}
//   - arXiv id/URL   -> arXiv API
//   - plain title    -> CrossRef bibliographic search (best match)
// All free, no API key, CORS-enabled. Everything fails gracefully.

export interface FetchedMetadata {
  title: string;
  authors: string[];
  year: number | null;
  venue: string;
  doi: string;
  url: string;
  abstract: string;
}

/** Strip JATS/HTML tags that CrossRef sometimes includes in abstracts. */
function stripTags(input: string): string {
  return input
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanDoi(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, '')
    .replace(/^doi:/i, '')
    .trim();
}

/** Find a DOI embedded anywhere in a string (e.g. inside a publisher URL). */
function extractDoiAnywhere(raw: string): string | null {
  const m = raw.match(/10\.\d{4,9}\/[-._;()/:A-Za-z0-9]+/);
  return m ? m[0].replace(/[.,);]+$/, '') : null;
}

function extractArxivId(raw: string): string | null {
  const s = raw.trim();
  const urlMatch = s.match(/arxiv\.org\/(?:abs|pdf)\/([^\s?#]+?)(?:v\d+)?(?:\.pdf)?$/i);
  if (urlMatch) return urlMatch[1];
  const prefixMatch = s.match(/^arxiv:\s*([^\s]+)$/i);
  if (prefixMatch) return prefixMatch[1].replace(/v\d+$/i, '');
  if (/^\d{4}\.\d{4,5}(v\d+)?$/.test(s)) return s.replace(/v\d+$/i, '');
  if (/^[a-z-]+(\.[A-Z]{2})?\/\d{7}$/i.test(s)) return s;
  return null;
}

export type LookupKind = 'doi' | 'arxiv' | 'title';

export function detectLookupKind(raw: string): LookupKind | null {
  const s = raw.trim();
  if (!s) return null;
  if (extractArxivId(s)) return 'arxiv';
  if (/^10\.\d{4,9}\/\S+$/.test(cleanDoi(s)) || extractDoiAnywhere(s)) return 'doi';
  // Anything else with a few real characters is treated as a title to search.
  if (s.length >= 4 && /[a-z]/i.test(s)) return 'title';
  return null;
}

interface CrossrefAuthor {
  given?: string;
  family?: string;
  name?: string;
}
interface CrossrefItem {
  title?: string[] | string;
  author?: CrossrefAuthor[];
  issued?: { 'date-parts'?: number[][] };
  'published-print'?: { 'date-parts'?: number[][] };
  'published-online'?: { 'date-parts'?: number[][] };
  'container-title'?: string[] | string;
  DOI?: string;
  URL?: string;
  abstract?: string;
}

function firstYear(item: CrossrefItem): number | null {
  const y =
    item.issued?.['date-parts']?.[0]?.[0] ??
    item['published-print']?.['date-parts']?.[0]?.[0] ??
    item['published-online']?.['date-parts']?.[0]?.[0] ??
    null;
  return typeof y === 'number' ? y : y ? Number(y) : null;
}

function mapCrossrefItem(m: CrossrefItem): FetchedMetadata {
  const authors = Array.isArray(m.author)
    ? m.author.map((a) => a.name ?? [a.given, a.family].filter(Boolean).join(' '))
    : [];
  return {
    title: Array.isArray(m.title) ? (m.title[0] ?? '') : (m.title ?? ''),
    authors,
    year: firstYear(m),
    venue: Array.isArray(m['container-title'])
      ? (m['container-title'][0] ?? '')
      : (m['container-title'] ?? ''),
    doi: m.DOI ?? '',
    url: m.URL ?? (m.DOI ? `https://doi.org/${m.DOI}` : ''),
    abstract: m.abstract ? stripTags(m.abstract) : '',
  };
}

const CROSSREF_SELECT =
  'title,author,issued,published-print,published-online,container-title,DOI,URL,abstract';

async function fetchCrossref(doiRaw: string): Promise<FetchedMetadata> {
  const doi = cleanDoi(doiRaw);
  const res = await fetch(
    `https://api.crossref.org/works/${encodeURIComponent(doi)}`,
    { headers: { Accept: 'application/json' } },
  );
  if (!res.ok) {
    throw new Error(
      res.status === 404
        ? 'No metadata found for that DOI.'
        : `CrossRef request failed (${res.status}).`,
    );
  }
  const data = await res.json();
  return mapCrossrefItem(data.message ?? {});
}

// --- arXiv ---------------------------------------------------------------
// arXiv's own API does not send CORS headers, so a browser can't call it
// directly. arXiv mints DOIs as 10.48550/arXiv.<id>, so we resolve the paper
// through OpenAlex (which is CORS-enabled and indexes arXiv works).

async function fetchArxiv(raw: string): Promise<FetchedMetadata> {
  const id = extractArxivId(raw);
  if (!id) throw new Error('Could not parse that arXiv id.');
  const url =
    `https://api.openalex.org/works?select=${OPENALEX_SELECT}` +
    `&filter=doi:10.48550/arxiv.${encodeURIComponent(id)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (res.ok) {
    const data = await res.json();
    const work: OpenAlexWork | undefined = data.results?.[0];
    if (work) {
      const m = mapOpenAlexItem(work);
      if (!m.url) m.url = `https://arxiv.org/abs/${id}`;
      return m;
    }
  }
  throw new Error(
    `Couldn’t fetch arXiv:${id} automatically — paste the paper’s title above instead.`,
  );
}

// --- OpenAlex (covers preprints / unpublished / working papers) ----------

const OPENALEX_SELECT =
  'display_name,publication_year,doi,id,authorships,primary_location,abstract_inverted_index';

function abstractFromInverted(idx: Record<string, number[]> | null | undefined): string {
  if (!idx) return '';
  const words: string[] = [];
  for (const [word, positions] of Object.entries(idx)) {
    for (const p of positions) words[p] = word;
  }
  return words.join(' ').replace(/\s+/g, ' ').trim();
}

interface OpenAlexWork {
  display_name?: string;
  title?: string;
  publication_year?: number;
  doi?: string;
  id?: string;
  authorships?: { author?: { display_name?: string } }[];
  primary_location?: {
    source?: { display_name?: string };
    landing_page_url?: string;
  };
  abstract_inverted_index?: Record<string, number[]>;
}

function mapOpenAlexItem(w: OpenAlexWork): FetchedMetadata {
  const authors = (w.authorships ?? [])
    .map((a) => a.author?.display_name ?? '')
    .filter(Boolean);
  return {
    title: w.display_name ?? w.title ?? '',
    authors,
    year: typeof w.publication_year === 'number' ? w.publication_year : null,
    venue: w.primary_location?.source?.display_name ?? '',
    doi: w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//i, '') : '',
    url: w.doi ?? w.primary_location?.landing_page_url ?? w.id ?? '',
    abstract: abstractFromInverted(w.abstract_inverted_index),
  };
}

async function searchOpenAlex(query: string): Promise<FetchedMetadata[]> {
  const url =
    `https://api.openalex.org/works?per_page=5&select=${OPENALEX_SELECT}` +
    `&search=${encodeURIComponent(query.trim())}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) return [];
  const data = await res.json();
  const results: OpenAlexWork[] = Array.isArray(data.results) ? data.results : [];
  return results.map(mapOpenAlexItem).filter((c) => c.title);
}

async function searchCrossref(query: string): Promise<FetchedMetadata[]> {
  const url =
    `https://api.crossref.org/works?rows=5&select=${CROSSREF_SELECT}` +
    `&query.bibliographic=${encodeURIComponent(query.trim())}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) return [];
  const data = await res.json();
  const items: CrossrefItem[] = data.message?.items ?? [];
  return items.map(mapCrossrefItem).filter((c) => c.title);
}

// --- best-match scoring --------------------------------------------------

const STOPWORDS = new Set([
  'a', 'an', 'the', 'of', 'for', 'and', 'or', 'to', 'in', 'on', 'with', 'via',
  'by', 'at', 'from', 'is', 'are', 'be', 'as', 'into', 'using',
]);

function contentTokens(s: string): Set<string> {
  return new Set(
    s
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, ' ')
      .split(/\s+/)
      .filter((w) => w && !STOPWORDS.has(w)),
  );
}

/**
 * F1 overlap between the query title and a candidate title (0–1). Unlike plain
 * coverage, this penalizes candidates whose title has lots of *extra* words, so
 * a long unrelated paper that merely contains all the query words won't win.
 */
function titleScore(query: string, title: string): number {
  const q = contentTokens(query);
  const t = contentTokens(title);
  if (q.size === 0 || t.size === 0) return 0;
  let hits = 0;
  for (const w of q) if (t.has(w)) hits++;
  if (hits === 0) return 0;
  const precision = hits / t.size;
  const recall = hits / q.size;
  return (2 * precision * recall) / (precision + recall);
}

function richness(c: FetchedMetadata): number {
  return (
    (c.authors.length ? 1 : 0) +
    (c.abstract ? 1 : 0) +
    (c.year ? 1 : 0) +
    (c.venue ? 1 : 0)
  );
}

/** Order-sensitive title match: 2 = identical, 1 = one is a prefix of the other. */
function normFull(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}
function matchTier(query: string, title: string): number {
  const a = normFull(query);
  const b = normFull(title);
  if (!a || !b) return 0;
  if (a === b) return 2;
  const [short, long] = a.length <= b.length ? [a, b] : [b, a];
  if (long.startsWith(short + ' ') && short.length / long.length >= 0.5) return 1;
  return 0;
}

const SOURCE_RANK = { crossref: 2, openalex: 1 } as const;
type Source = keyof typeof SOURCE_RANK;

/**
 * Search several open catalogs in parallel — CrossRef (published), arXiv and
 * OpenAlex (preprints / unpublished / working papers) — and return the best
 * title match. Sources that fail (offline/CORS) are simply skipped. Only each
 * source's top few (relevance-ranked) hits are considered, to avoid deep junk.
 */
async function searchByTitle(query: string): Promise<FetchedMetadata> {
  const settled = await Promise.allSettled([
    searchCrossref(query),
    searchOpenAlex(query),
  ]);
  const sources: Source[] = ['crossref', 'openalex'];
  const candidates: { c: FetchedMetadata; source: Source }[] = [];
  settled.forEach((r, i) => {
    if (r.status === 'fulfilled') {
      for (const c of r.value.slice(0, 5)) candidates.push({ c, source: sources[i] });
    }
  });
  if (candidates.length === 0) {
    throw new Error(
      'No match found online — fill the title in by hand (it’ll still save).',
    );
  }

  const ranked = candidates
    .map(({ c, source }) => ({
      c,
      tier: matchTier(query, c.title),
      score: titleScore(query, c.title),
      source,
    }))
    .sort(
      (a, b) =>
        b.tier - a.tier ||
        b.score - a.score ||
        richness(b.c) - richness(a.c) ||
        // For same-title duplicates, prefer the earliest year (the original).
        (a.c.year ?? 9999) - (b.c.year ?? 9999) ||
        SOURCE_RANK[b.source] - SOURCE_RANK[a.source],
    );

  const best = ranked[0];
  // Accept an exact/prefix title match, or a strong fuzzy overlap.
  if (best.tier === 0 && best.score < 0.5) {
    throw new Error(
      'No close match found — check the title spelling, or fill the fields in by hand.',
    );
  }
  return best.c;
}

/**
 * Look up metadata for a DOI, arXiv id/URL, a link containing one, or a plain
 * title. Throws a friendly Error if nothing usable is found.
 */
export async function fetchMetadata(raw: string): Promise<FetchedMetadata> {
  const kind = detectLookupKind(raw);
  if (kind === 'arxiv') return fetchArxiv(raw);
  if (kind === 'doi') {
    const doi = cleanDoi(raw);
    const valid = /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : extractDoiAnywhere(raw);
    if (valid) return fetchCrossref(valid);
  }
  if (kind === 'title') return searchByTitle(raw);
  throw new Error('Type a DOI, an arXiv id/link, a URL, or the paper title.');
}

/** Find a DOI or arXiv id inside arbitrary text (used for PDF auto-detect). */
export function findIdentifierInText(text: string): string | null {
  const arxiv = text.match(/arXiv:\s*(\d{4}\.\d{4,5})/i);
  if (arxiv) return arxiv[1];
  return extractDoiAnywhere(text);
}
