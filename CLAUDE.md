# Research Desk — Project Guide

A personal **local-first** research workspace for managing papers, PDFs, reading
progress, tags and notes. Full product spec is in [SPEC.md](SPEC.md).

## Stack & architecture (settled decisions)

- **Frontend:** React 18 + Vite + TypeScript, Tailwind CSS, React Router v6.
- **Data:** **Local-first** — everything lives in the browser's IndexedDB via
  **Dexie**. No backend, no network needed. Reactivity comes from
  `dexie-react-hooks` (`useLiveQuery`), not TanStack Query.
- **Why local-first (not Supabase):** chosen so the app runs immediately with no
  account or keys. The data layer is isolated in `src/lib/*` + `src/db/*`, so a
  Supabase backend can be swapped in later behind the same function signatures.
- **Auth:** local accounts (email + PBKDF2-hashed password in IndexedDB) plus
  optional **Google Sign-In** (client-side GIS; needs `VITE_GOOGLE_CLIENT_ID`).
  Session id persisted in `localStorage` under `research-desk.session`.
- **Files:** PDFs are stored as `Blob`s in the Dexie `pdfs` table. `paper.pdf_path`
  holds the pdf row id (not the bytes). Preview = native browser render via blob URL.

## Settled product decisions

- **UI copy:** say **"Workspace"**, never "Project".
- **Workspace delete:** papers are **moved to the user's "Unsorted" workspace**,
  never deleted. The Unsorted workspace (`is_default: true`) cannot be deleted.
- **Multi-user scoping:** every row carries `user_id`; all queries filter by the
  signed-in user (the local-first stand-in for row-level security).

## Data model

Tables (`src/db/db.ts`, types in `src/db/types.ts`): `users`, `workspaces`,
`papers`, `tags`, `paperTags` (M:N join), `notes`, `pdfs`. UUID ids
(`crypto.randomUUID`), ISO `created_at`/`updated_at`. Status enum
`to_read|reading|read`; priority `low|medium|high`.

## Where things live

- `src/db/` — Dexie schema (`db.ts`) and domain `types.ts`.
- `src/lib/` — all data ops + logic, **no JSX except `auth.tsx`**:
  - `auth.tsx` (context), `hash.ts` (PBKDF2), `hooks.ts` (live-query hooks),
    `workspaces.ts`, `papers.ts`, `tags.ts`, `notes.ts`,
    `crossref.ts` (auto-fill: DOI / arXiv / **title search** / link; sources are
    **CrossRef + OpenAlex** — both CORS-enabled. arXiv's own API is *not* CORS-safe,
    so arXiv ids resolve via OpenAlex; title search ranks results by an
    exact/prefix tier then F1 token overlap),
    `pdf.ts` (lazy pdf.js text extraction → DOI/arXiv auto-detect on PDF upload),
    `search.ts` (filter/sort/full-text),
    `export.ts` (BibTeX/CSV/JSON + APA/BibTeX citations), `useUnsavedWarning.ts`.
  - `pdf.ts` is only ever loaded via dynamic `import()` so pdf.js stays out of
    the initial bundle (separate chunk, ~loads on first PDF drop).
- `src/components/` — UI. Primitives in `components/ui/` (`Modal`, `Toast`,
  `ConfirmDialog`, `Spinner`, `icons`).
- `src/pages/` — `Login.tsx`, `LibraryView.tsx` (the main screen, used for both
  the "All Papers" and per-workspace routes), `Reader.tsx` (full-screen PDF
  reading mode with an optional side-by-side notes panel).
- Routes: `/login`, `/all`, `/w/:workspaceId` (under a protected `AppLayout`);
  `/read/:paperId` is a standalone full-screen route (no sidebar). PDFs render in
  a blob-URL `<iframe>` (native browser viewer); there is no separate modal viewer.

## Conventions

- Import via the `@/` alias (→ `src/`).
- Data mutations go through `src/lib/*` functions; components don't write to
  Dexie directly (the one live-read exception is small `useLiveQuery` calls).
- Every async/network action is wrapped in try/catch and surfaces a friendly
  message through `useToast()`. DOI/arXiv lookups fail gracefully.
- Accessibility: label every input, keep visible focus rings (global in
  `index.css`), modals trap focus and close on Escape.

## Commands

```bash
npm run dev        # start the app (opens http://localhost:5173)
npm run build      # type-check (tsc --noEmit) + production build
npm run typecheck  # type-check only
npm run preview    # preview the production build
```

## Env

Copy `.env.example` → `.env`. Only var is `VITE_GOOGLE_CLIENT_ID` (optional;
blank = Google button hidden, email/password still works). Keep `.env` out of git.

## Notes for future work

- Data is **per-browser**. "Cross-device sync" from the spec is the main thing
  local-first does not provide yet; migrating the `src/lib/*` repos to Supabase
  (Postgres + Storage + Auth) is the intended path — keep those signatures stable.
- §7 "what to add next" ideas (annotations, lit-review matrix, citation graph,
  AI assist) are not built yet.
