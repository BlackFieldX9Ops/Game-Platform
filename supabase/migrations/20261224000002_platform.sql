-- Recursos do Supabase: baldes de arquivos e tarefas agendadas. (Os testes locais pulam este arquivo.)
insert into storage.buckets (id, name, public, file_size_limit) values
  ('media', 'media', true, 5242880),
  ('games', 'games', false, 20971520),
  ('backups', 'backups', false, 52428800)
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit;

create extension if not exists pg_cron;
create extension if not exists pg_net with schema extensions;

-- Endereço da função; a senha das tarefas fica em gp.secrets e nunca sai do banco.
insert into gp.secrets values ('api_url', 'https://blyrykwbgfyhsqicfiuf.supabase.co/functions/v1/api')
on conflict (key) do update set value = excluded.value;

create or replace function gp.tick() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform net.http_post(
    url := (select value from gp.secrets where key = 'api_url') || '/cron',
    headers := jsonb_build_object('content-type', 'application/json', 'x-cron', (select value from gp.secrets where key = 'cron')),
    body := '{}'::jsonb, timeout_milliseconds := 60000);
end $$;
revoke all on function gp.tick() from public, anon, authenticated;

-- A cada 5 minutos: notificações agendadas, faxina, backup do dia e versão nova do APK.
select cron.schedule('gp-tick', '*/5 * * * *', 'select gp.tick()');
select cron.schedule('gp-cron-log', '17 4 * * *', $$delete from cron.job_run_details where end_time < now() - interval '3 days'$$);
