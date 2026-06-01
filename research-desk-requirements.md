# Research Desk — Build Specification

A personal research workspace for managing papers and research projects across devices.
This document is the build spec. Hand it to Claude Code (save it as `SPEC.md` in your repo,
or paste the relevant phase into the prompt). Build it phase by phase, not all at once.

---

## 1. Goal

A single app where a researcher can:

- Store research papers (metadata **and** the actual PDF files) in one place.
- Access everything from any device — laptop, phone, lab machine — with the same data.
- Keep different research efforts in **separate workspaces** so unrelated work doesn't mix.
- Track what they're reading, what they've read, and what's next.
- Take notes on each paper and find anything quickly by search.

The two hard requirements driving the architecture are **cross-device sync** and **storing real PDF files**.
Both require a backend with authentication, a database, and file storage. Plan for that from the start.

---

## 2. Recommended Tech Stack

Primary recommendation (fastest path to a working cross-device app with file storage and a free tier):

- **Frontend:** React + Vite + TypeScript, styled with Tailwind CSS.
- **Backend / data:** Supabase — gives you Postgres (database), Auth (email + Google sign-in), and
  Storage (PDF files) in one service, with a usable free tier and a client SDK so you may not need
  to write a separate server.
- **Routing:** React Router.
- **State / data fetching:** TanStack Query (React Query) over the Supabase client.

Why this stack: cross-device sync and PDF storage are solved by Supabase out of the box (one account =
same data everywhere), so Claude Code can focus on the UI and logic instead of building infrastructure.

Reasonable alternatives (pick one and tell Claude Code up front — don't mix):

- **Next.js (App Router) + Supabase** — if you want server-side rendering and a deploy-anywhere app.
- **Local-first:** IndexedDB (via Dexie) for storage + a sync layer. More private, more complex, and
  syncing PDFs across devices is the hard part — only choose this if offline-first is a top priority.

Deploy target: Vercel or Netlify for the frontend; Supabase is already hosted.

---

## 3. Architecture Overview

- **Auth:** users sign in (email/password or Google). All data is scoped to the signed-in user via
  row-level security so users only see their own records. This is what makes "same data on every
  device" work — log in anywhere, get your data.
- **Database:** Postgres tables for workspaces, papers, tags, and notes (schema below).
- **File storage:** a Supabase Storage bucket for PDFs, one folder per user. Store only the file path
  in the database, not the file itself.
- **Offline:** treat as a nice-to-have (see §7). The baseline is online sync.

---

## 4. Data Model

Use UUID primary keys and `created_at` / `updated_at` timestamps on every table. Enforce row-level
security so every row belongs to a `user_id`.

**workspace** (a separate research effort)
- `id`, `user_id`
- `name` (text, required)
- `description` (text)
- `color` (text — hex, for the sidebar dot)
- `archived` (boolean, default false)
- `created_at`, `updated_at`

**paper**
- `id`, `user_id`, `workspace_id` (FK)
- `title` (text, required)
- `authors` (text[] or text — list of author names)
- `year` (int)
- `venue` (text — journal or conference)
- `doi` (text)
- `url` (text — link to source)
- `abstract` (text)
- `status` (enum: `to_read`, `reading`, `read`)
- `priority` (enum: `low`, `medium`, `high`)
- `pdf_path` (text — path in the storage bucket, nullable)
- `added_at`, `updated_at`

**tag**
- `id`, `user_id`, `name` (unique per user), `color`

**paper_tag** (many-to-many join)
- `paper_id`, `tag_id`

**note**
- `id`, `user_id`, `paper_id` (FK)
- `body` (text — markdown)
- `page` (int, nullable — for "note on page X")
- `created_at`, `updated_at`

---

## 5. Functional Requirements (the core build)

### 5.1 Auth & sync
- Sign up, sign in, sign out. Email/password at minimum; add Google sign-in if quick.
- Persist the session so reopening the app doesn't require re-login.
- All reads/writes scoped to the current user.

### 5.2 Workspaces
- Create, rename, recolor, archive, and delete a workspace.
- Sidebar lists all workspaces with a color dot and a paper count.
- An "All Papers" view that spans every workspace.
- Deleting a workspace asks for confirmation and explains what happens to its papers
  (delete them, or move to "Unsorted" — pick one behavior and make it explicit).

### 5.3 Papers — CRUD & PDF
- Add a paper manually with all fields from the data model.
- **Auto-fill from DOI:** paste a DOI, fetch metadata from the CrossRef API
  (`https://api.crossref.org/works/{doi}`, free, no key) and populate title, authors, year, venue.
  Add arXiv support (`http://export.arxiv.org/api/query`) as a bonus. Always allow manual editing
  after fetch, and fail gracefully if the lookup returns nothing.
- **Upload a PDF** per paper (drag-and-drop or file picker), store it in the user's storage bucket,
  and let the user open/preview it in-app and download it.
- Edit and delete papers (delete also removes the stored PDF).
- Move a paper between workspaces.

### 5.4 Reading status & progress
- Each paper has a status: To Read / Reading / Read, togglable with one tap from the list.
- Each workspace shows progress: counts per status and a simple "X of Y read" bar.

### 5.5 Tags
- Create tags, assign multiple tags to a paper, filter the list by tag.
- Tags are reusable across workspaces.

### 5.6 Search & filter
- Full-text search across title, authors, abstract, tags, and note bodies.
- Filter by status, tag, year range, and priority. Filters combine with search.
- Sort by date added, year, title, or priority.

### 5.7 Notes
- Per-paper notes in markdown, multiple notes allowed, each optionally tied to a page number.
- Render markdown for reading; edit in a plain text box.

### 5.8 Export
- Export a workspace (or the whole library) to **BibTeX** (`.bib`) and to **CSV**/JSON.
- Generate a copy-able citation for a single paper (APA + BibTeX).

---

## 6. Non-Functional Requirements
- **Responsive:** works on phone and desktop. Sidebar collapses to a drawer on small screens.
- **Fast:** list of 1,000+ papers stays smooth (paginate or virtualize the list).
- **Resilient:** every network call wrapped in error handling with a visible, friendly message;
  never lose unsaved edits silently (autosave or warn on navigate-away).
- **Secure:** row-level security on every table; private storage bucket; never expose another
  user's data or files.
- **Accessible:** keyboard navigation, focus states, labels on inputs.

---

## 7. What to Add Next (and how)

Build §5 first. These are high-value additions once the core works:

- **PDF annotation & highlighting** — render PDFs with `pdf.js` (or `react-pdf`) and store highlights
  as coordinates + text in a new `annotation` table linked to the paper. Highest-effort, highest-value.
- **Literature-review matrix** — a table view comparing papers in a workspace across custom columns
  (method, dataset, findings, limitations). Store column definitions per workspace; great for writing
  related-work sections.
- **Citation graph** — let papers reference each other (a `paper_link` table) and visualize connections
  with a force-directed graph (`react-force-graph` or `d3`). Or auto-pull references via the Semantic
  Scholar API.
- **Reading queue & reminders** — a focused "what to read next" view sorted by priority and date, with
  optional spaced reminders.
- **Reference manager import** — import from Zotero or a `.bib` file so the user isn't starting empty.
- **Writing/drafts space** — a markdown editor per workspace for outlining a paper, with the ability to
  cite stored papers inline by key.
- **Offline support** — cache data in IndexedDB and sync on reconnect (a service worker / PWA). Big lift;
  only worth it if the user often works without internet.
- **AI assist** — summarize a paper's abstract, suggest tags, or answer "which of my papers discuss X"
  by calling the Claude API from a small backend function. Keep the API key server-side, never in the
  frontend.
- **Tablet/PDF reading mode** — full-screen reader with notes side-by-side.

---

## 8. Suggested Build Phases

Ask Claude Code to do these in order, committing after each so you have working checkpoints:

1. **Scaffold:** Vite + React + TS + Tailwind project; Supabase project connected; auth (sign up / in /
   out) working; protected routes.
2. **Schema + workspaces:** create the database tables and RLS policies; build the sidebar with
   workspace CRUD and the "All Papers" view.
3. **Papers core:** add/edit/delete papers manually; list view with cards; status toggle and progress.
4. **PDF upload + DOI auto-fill:** storage bucket, upload/preview/download, CrossRef lookup.
5. **Tags, search, filters, sort.**
6. **Notes** (markdown, per paper).
7. **Export** (BibTeX/CSV) + single-paper citations.
8. Polish: responsive drawer, empty states, loading/error states, keyboard nav.
9. Pick one item from §7 and build it.

---

## 9. Using This With Claude Code

- Put the durable facts (tech stack, data model, conventions, "use Workspace not Project in UI copy")
  into a `CLAUDE.md` at the repo root. Claude Code reads it at the start of every session, so you won't
  re-explain the project each time. Keep it focused — a couple hundred lines max; link out to this spec
  for detail.
- Drive the build one phase at a time. Paste the relevant phase from §8 and let it finish and commit
  before moving on, rather than asking for the whole app in one shot.
- After each phase, run it, click around, and report what's broken — iterating beats one giant prompt.
- Keep secrets (Supabase keys, any API keys) in `.env` and out of version control.

---

### Open decisions to settle before you start
- Which auth providers (email only, or add Google)?
- On workspace delete: delete its papers, or move them to "Unsorted"?
- Confirm the stack (Supabase vs. Next.js vs. local-first) so the foundation is consistent.
