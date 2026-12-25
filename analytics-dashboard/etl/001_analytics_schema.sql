-- Analytics aggregates inside the existing rinan-commons-os project, isolated from operations data.
-- Idempotent: safe to re-run. Nothing here touches the public or os_private schemas' tables.
-- Access: anon/authenticated have no grants and RLS is on with no policies; only service_role
-- (GitHub Actions ETL, server-side dashboard) can reach the data, through the functions below.

create schema if not exists analytics;
revoke all on schema analytics from public, anon, authenticated;
grant usage on schema analytics to service_role;

create table if not exists analytics.daily_facts (
  project_id    text not null default 'rinan_official',
  source_id     text not null,
  metric_key    text not null,
  metric_date   date not null,                      -- Asia/Taipei calendar date
  dimension_key text not null default '__all__',
  metric_value  double precision,                   -- null = not measured; 0 = measured zero
  status        text not null check (status in ('LIVE','CACHED','ZERO_VERIFIED','API_ERROR','AUTH_EXPIRED','NOT_CONFIGURED')),
  synced_at     timestamptz not null default now(),
  primary key (project_id, source_id, metric_key, metric_date, dimension_key)
);

create table if not exists analytics.sync_runs (
  run_id          bigint generated always as identity primary key,
  source_id       text not null,
  started_at      timestamptz not null,
  finished_at     timestamptz not null default now(),
  date_from       date,
  date_to         date,
  rows_upserted   integer not null default 0,
  bytes_processed bigint,
  status          text not null check (status in ('LIVE','NO_NEW_DATA','API_ERROR','AUTH_EXPIRED','NOT_CONFIGURED')),
  error_code      text
);
create index if not exists sync_runs_recent on analytics.sync_runs (source_id, started_at desc);

alter table analytics.daily_facts enable row level security;
alter table analytics.sync_runs   enable row level security;
revoke all on all tables in schema analytics from public, anon, authenticated;
grant select, insert, update on all tables in schema analytics to service_role;

-- Write path for the ETL. Upserts by the composite key, so re-running a day never duplicates rows.
create or replace function public.analytics_ingest_daily(facts jsonb, run jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  affected integer := 0;
begin
  if jsonb_typeof(facts) <> 'array' or jsonb_array_length(facts) > 5000 then
    raise exception 'analytics_ingest_daily: facts must be an array of at most 5000 items';
  end if;

  insert into analytics.daily_facts (project_id, source_id, metric_key, metric_date, dimension_key, metric_value, status, synced_at)
  select coalesce(f->>'project_id', 'rinan_official'),
         f->>'source_id',
         f->>'metric_key',
         (f->>'metric_date')::date,
         coalesce(f->>'dimension_key', '__all__'),
         (f->>'metric_value')::double precision,
         f->>'status',
         now()
  from jsonb_array_elements(facts) as f
  on conflict (project_id, source_id, metric_key, metric_date, dimension_key)
  do update set metric_value = excluded.metric_value,
                status       = excluded.status,
                synced_at    = excluded.synced_at;
  get diagnostics affected = row_count;

  insert into analytics.sync_runs (source_id, started_at, date_from, date_to, rows_upserted, bytes_processed, status, error_code)
  values (run->>'source_id',
          (run->>'started_at')::timestamptz,
          (run->>'date_from')::date,
          (run->>'date_to')::date,
          affected,
          (run->>'bytes_processed')::bigint,
          run->>'status',
          left(run->>'error_code', 40));

  return affected;
end;
$$;

revoke all on function public.analytics_ingest_daily(jsonb, jsonb) from public, anon, authenticated;
grant execute on function public.analytics_ingest_daily(jsonb, jsonb) to service_role;
