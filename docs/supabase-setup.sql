-- FuelSense crowdsourced queue reports schema for Supabase
-- Run this script in the Supabase SQL Editor.

create table if not exists public.queue_reports (
  id bigint generated always as identity primary key,
  station_id text not null,
  vehicles_waiting integer not null check (vehicles_waiting >= 0 and vehicles_waiting <= 60),
  active_bays integer not null check (active_bays >= 1 and active_bays <= 12),
  reported_at timestamptz not null default now(),
  reporter uuid not null default auth.uid()
);

-- Index for fast lookup by station and report time
create index if not exists idx_queue_reports_station_time
  on public.queue_reports (station_id, reported_at desc);

-- Enable Row Level Security
alter table public.queue_reports enable row level security;

-- Explicit API grants (automatic grants are disabled)
grant usage on schema public to anon, authenticated;
grant select on table public.queue_reports to anon, authenticated;
grant insert on table public.queue_reports to authenticated;

-- Anyone can read reports from the last 2 hours
create policy "Read recent queue reports"
  on public.queue_reports
  for select
  to anon, authenticated
  using (reported_at >= now() - interval '2 hours');

-- Signed-in users can insert only as themselves and at most once per station every 5 minutes
create policy "Insert own queue report with 5m cooldown"
  on public.queue_reports
  for insert
  to authenticated
  with check (
    reporter = auth.uid()
    and not exists (
      select 1
      from public.queue_reports existing
      where existing.reporter = auth.uid()
        and existing.station_id = queue_reports.station_id
        and existing.reported_at >= now() - interval '5 minutes'
    )
  );

-- No update or delete policies are defined, so updates and deletes are denied through the app.

-- Scheduled cleanup: deletes reports older than 24 hours.
-- To enable pg_cron in Supabase:
--   1. Open Dashboard -> Database -> Extensions
--   2. Search for "pg_cron" and enable it
--   3. Re-run this block (or schedule the job in SQL Editor)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule(
      'cleanup-old-queue-reports',
      '0 * * * *',
      $job$delete from public.queue_reports where reported_at < now() - interval '24 hours';$job$
    );
  end if;
end
$$;
