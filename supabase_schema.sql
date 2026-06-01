-- Research Desk — Supabase schema
-- Run this once in the Supabase SQL Editor (supabase.com → your project → SQL Editor).

-- ─────────────────────────────────────────
-- Tables
-- ─────────────────────────────────────────

create table if not exists workspaces (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references auth.users(id) on delete cascade not null,
  name        text not null,
  description text default '',
  color       text default '#64748b',
  archived    boolean default false,
  is_default  boolean default false,
  created_at  timestamptz default now(),
  updated_at  timestamptz default now()
);

create table if not exists papers (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references auth.users(id) on delete cascade not null,
  workspace_id uuid references workspaces(id) on delete set null,
  title        text not null default '',
  authors      text[] default '{}',
  year         integer,
  venue        text default '',
  doi          text default '',
  url          text default '',
  abstract     text default '',
  status       text default 'to_read' check (status in ('to_read','reading','read')),
  priority     text default 'medium'  check (priority in ('low','medium','high')),
  pdf_path     text,
  pdf_name     text,
  added_at     timestamptz default now(),
  updated_at   timestamptz default now()
);

create table if not exists tags (
  id      uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  name    text not null,
  color   text default '#64748b',
  unique(user_id, name)
);

create table if not exists paper_tags (
  id       uuid primary key default gen_random_uuid(),
  paper_id uuid references papers(id) on delete cascade not null,
  tag_id   uuid references tags(id)   on delete cascade not null,
  unique(paper_id, tag_id)
);

create table if not exists notes (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users(id) on delete cascade not null,
  paper_id   uuid references papers(id)     on delete cascade not null,
  body       text default '',
  page       integer,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists annotations (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users(id) on delete cascade not null,
  paper_id   uuid references papers(id)     on delete cascade not null,
  page       integer not null,
  type       text not null check (type in ('highlight','ink')),
  color      text not null,
  rects      jsonb,
  paths      jsonb,
  text       text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

-- ─────────────────────────────────────────
-- Row-Level Security (every user sees only their own rows)
-- ─────────────────────────────────────────

alter table workspaces  enable row level security;
alter table papers      enable row level security;
alter table tags        enable row level security;
alter table paper_tags  enable row level security;
alter table notes       enable row level security;
alter table annotations enable row level security;

create policy "own workspaces"  on workspaces  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own papers"      on papers      for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own tags"        on tags        for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own notes"       on notes       for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own annotations" on annotations for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

create policy "own paper_tags" on paper_tags for all
  using  (exists (select 1 from papers where id = paper_tags.paper_id and user_id = auth.uid()))
  with check (exists (select 1 from papers where id = paper_tags.paper_id and user_id = auth.uid()));

-- ─────────────────────────────────────────
-- Realtime (lets the client get live updates)
-- ─────────────────────────────────────────

alter publication supabase_realtime add table workspaces;
alter publication supabase_realtime add table papers;
alter publication supabase_realtime add table tags;
alter publication supabase_realtime add table paper_tags;
alter publication supabase_realtime add table notes;
alter publication supabase_realtime add table annotations;

-- ─────────────────────────────────────────
-- Storage bucket for PDFs
-- ─────────────────────────────────────────

insert into storage.buckets (id, name, public)
  values ('pdfs', 'pdfs', false)
  on conflict do nothing;

-- Each user can only access files under their own uid/ prefix.
create policy "own pdf uploads" on storage.objects for all
  using  (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'pdfs' and (storage.foldername(name))[1] = auth.uid()::text);
