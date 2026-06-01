# Research Desk

A personal **local-first** research workspace — manage papers, PDFs, reading
progress, tags and notes, all stored privately in your browser. No account, no
server, no setup required.

Built with React + Vite + TypeScript + Tailwind, with **Dexie (IndexedDB)** as
the local database. See [SPEC.md](SPEC.md) for the full product spec and
[CLAUDE.md](CLAUDE.md) for architecture/conventions.

## Quick start

```bash
npm install
npm run dev          # → http://localhost:5173
```

Create an account on the sign-in screen (it's stored locally in your browser),
then start adding papers. To try it fast: click **Add paper** and either paste
the paper's **title** (e.g. *Attention Is All You Need*), a **DOI**
(`10.1145/3292500`) or arXiv link and hit **Auto-fill** — or just **drop the
PDF** and it reads the details out of the file.

## Features

- **Accounts & sessions** — email/password (hashed locally) + optional Google
  sign-in. Stay signed in across reloads. All data is scoped to your account.
- **Workspaces** — separate research efforts with a color + paper count in the
  sidebar, plus an **All Papers** view. Create / rename / recolor / archive /
  delete. Deleting a workspace moves its papers to **Unsorted** (nothing is lost).
- **Papers** — add/edit/delete with full metadata; **auto-fill by pasting a
  title, DOI, arXiv id or link** (CrossRef/arXiv), or **just drop the PDF and it
  reads the DOI/arXiv id out of the file** and fills everything; **upload a PDF**
  (drag-and-drop), preview it in-app and download it; move between workspaces.
- **Reading status & progress** — one-tap To Read → Reading → Read; per-workspace
  "X of Y read" progress bar.
- **Tags** — reusable across workspaces; assign many per paper; filter by tag.
- **Search & filter** — full-text across title, authors, abstract, tags and note
  bodies; filter by status, tag, priority and year range; sort several ways.
  (Press `/` to focus search, `n` to add a paper.)
- **Notes** — multiple markdown notes per paper, each optionally tied to a page.
- **Export** — a workspace or the whole library to **BibTeX / CSV / JSON**, plus
  one-click **APA + BibTeX** citations for any single paper.
- **Responsive & accessible** — sidebar collapses to a drawer on mobile; keyboard
  navigation, focus states and labelled inputs throughout. Large libraries are
  paginated to stay fast.

## Google sign-in (optional)

1. Create an OAuth 2.0 **Web application** client at
   <https://console.cloud.google.com/apis/credentials>.
2. Add `http://localhost:5173` to **Authorized JavaScript origins**.
3. Copy `.env.example` → `.env` and set `VITE_GOOGLE_CLIENT_ID=...`, then restart
   `npm run dev`. If left blank, the Google button is simply hidden.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Type-check + production build to `dist/` |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | Type-check only |

## Where is my data?

Everything is in your browser's IndexedDB (database `research-desk`), including
PDF files. It does **not** sync across devices yet — that would require a backend
(the spec recommends Supabase). The data layer is isolated in `src/lib/` and
`src/db/` so a hosted backend can be added later without rewriting the UI.

> Clearing your browser site data will erase your library. Use the export
> feature to back up.
