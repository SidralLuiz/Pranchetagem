create table if not exists public.live_match_shares (
  id uuid primary key default gen_random_uuid(),
  match_id text not null,
  reader_token_hash text not null unique check (reader_token_hash ~ '^[0-9a-f]{64}$'),
  writer_token_hash text not null unique check (writer_token_hash ~ '^[0-9a-f]{64}$'),
  snapshot jsonb not null check (jsonb_typeof(snapshot) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  expires_at timestamptz not null
);

create index if not exists live_match_shares_expires_at_idx
  on public.live_match_shares (expires_at);

alter table public.live_match_shares enable row level security;
revoke all on table public.live_match_shares from public, anon, authenticated;
grant select, insert, update, delete on table public.live_match_shares to service_role;

create table if not exists public.live_match_share_rate_limits (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);

alter table public.live_match_share_rate_limits enable row level security;
revoke all on table public.live_match_share_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.live_match_share_rate_limits to service_role;

create index if not exists live_match_share_rate_limits_window_started_at_idx
  on public.live_match_share_rate_limits (window_started_at);

create or replace function public.consume_live_match_share_rate_limit(
  p_key_hash text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_count integer;
begin
  if p_key_hash !~ '^[0-9a-f]{64}$' or p_limit < 1 or p_limit > 120 or p_window_seconds < 1 or p_window_seconds > 3600 then
    raise exception 'invalid rate limit parameters';
  end if;

  insert into public.live_match_share_rate_limits as limits (key_hash, window_started_at, request_count)
  values (p_key_hash, pg_catalog.now(), 1)
  on conflict (key_hash) do update
  set window_started_at = case
        when limits.window_started_at <= pg_catalog.now() - (p_window_seconds * interval '1 second')
          then pg_catalog.now()
        else limits.window_started_at
      end,
      request_count = case
        when limits.window_started_at <= pg_catalog.now() - (p_window_seconds * interval '1 second')
          then 1
        else limits.request_count + 1
      end
  returning request_count into current_count;

  delete from public.live_match_share_rate_limits
  where window_started_at < pg_catalog.now() - interval '1 day';

  return current_count <= p_limit;
end;
$$;

revoke all on function public.consume_live_match_share_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_live_match_share_rate_limit(text, integer, integer) to service_role;