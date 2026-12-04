-- The one-minute sync schedule (already applied to the live project).
create extension if not exists pg_cron;
create extension if not exists pg_net;
create table if not exists public.cron_key (id int primary key default 1 check (id = 1), k text not null);
alter table public.cron_key enable row level security;
insert into public.cron_key (id, k) values (1, encode(extensions.gen_random_bytes(32), 'hex')) on conflict do nothing;
select cron.schedule('deal-race-sync', '* * * * *', $$
  select net.http_post(
    url := 'https://vdcaeggsswkhsxgjnfjx.supabase.co/functions/v1/sync',
    headers := jsonb_build_object('x-cron-secret', (select k from public.cron_key where id = 1), 'content-type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 150000
  );
$$);
