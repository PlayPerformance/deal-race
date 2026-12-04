-- PLAY PERFORMANCE DEAL RACE: database
create table if not exists public.deals (
  id text primary key,            -- "<month>:<dealId>" or "test-<ts>"
  month text not null,            -- YYYY-MM, Brisbane time
  deal_id text not null,
  rep text not null check (rep in ('ryan','timmy','bailey','lior','preston')),
  stage text not null,
  at bigint not null,             -- ms since epoch, when it moved into the stage
  test boolean not null default false
);
create index if not exists deals_month on public.deals(month);

create table if not exists public.settings (
  id int primary key default 1 check (id = 1),
  target int not null default 50,
  secs int not null default 20,
  sound boolean not null default true,
  photos jsonb not null default '{}'::jsonb,
  last_sync bigint,
  last_poll bigint,
  last_error text
);
insert into public.settings (id) values (1) on conflict do nothing;

-- private: sync bookkeeping
create table if not exists public.checked (deal_id text primary key, mdate text, ver int not null default 1);

-- the board is public to read; nothing is writable from the browser
alter table public.deals enable row level security;
alter table public.settings enable row level security;
alter table public.checked enable row level security;
drop policy if exists "read deals" on public.deals;
create policy "read deals" on public.deals for select to anon, authenticated using (true);
drop policy if exists "read settings" on public.settings;
create policy "read settings" on public.settings for select to anon, authenticated using (true);

-- live updates on the TVs
do $$ begin
  alter publication supabase_realtime add table public.deals, public.settings;
exception when others then null; end $$;

-- rep photos
insert into storage.buckets (id, name, public) values ('photos', 'photos', true) on conflict (id) do nothing;
