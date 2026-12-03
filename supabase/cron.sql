-- Run this ONCE in the Supabase SQL editor after deploying the functions.
-- Replace YOUR-PROJECT-REF and YOUR-CRON-SECRET (the same value you set as the CRON_SECRET function secret).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select vault.create_secret('YOUR-CRON-SECRET', 'deal_race_cron_secret');
select cron.schedule('deal-race-sync', '* * * * *', $$
  select net.http_post(
    url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/sync',
    headers := jsonb_build_object('x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'deal_race_cron_secret')),
    timeout_milliseconds := 150000
  );
$$);
