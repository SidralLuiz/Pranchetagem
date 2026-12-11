alter table public.profiles
  add column username text,
  add constraint profiles_username_format
    check (username is null or username ~ '^[a-z0-9][a-z0-9._-]{2,31}$');

create unique index profiles_username_unique
  on public.profiles (username)
  where username is not null;

grant select on table public.profiles to service_role;
revoke insert, update on table public.profiles from authenticated;
revoke insert (id, display_name, username), update (id, display_name, username)
  on table public.profiles from authenticated;
grant insert (id, display_name) on table public.profiles to authenticated;
grant update (display_name) on table public.profiles to authenticated;

create table public.username_auth_rate_limits (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz not null,
  request_count integer not null check (request_count > 0)
);

alter table public.username_auth_rate_limits enable row level security;
revoke all on table public.username_auth_rate_limits from public, anon, authenticated;
grant select, insert, update, delete on table public.username_auth_rate_limits to service_role;

create index username_auth_rate_limits_window_started_at_idx
  on public.username_auth_rate_limits (window_started_at);

create or replace function public.consume_username_auth_rate_limit(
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

  insert into public.username_auth_rate_limits as limits (key_hash, window_started_at, request_count)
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

  delete from public.username_auth_rate_limits
  where window_started_at < pg_catalog.now() - interval '1 day';

  return current_count <= p_limit;
end;
$$;

revoke all on function public.consume_username_auth_rate_limit(text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_username_auth_rate_limit(text, integer, integer) to service_role;

create or replace function public.handle_new_user_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  requested_username text;
begin
  if pg_catalog.lower(coalesce(new.email, '')) like '%@accounts.pranchetagem.invalid'
    and coalesce(new.raw_app_meta_data ->> 'username_auth', '') <> 'true' then
    raise exception 'reserved username authentication email domain';
  end if;

  requested_username := null;
  if new.raw_app_meta_data ->> 'username_auth' = 'true' then
    requested_username := pg_catalog.lower(pg_catalog.btrim(new.raw_user_meta_data ->> 'username'));
    if requested_username !~ '^[a-z0-9][a-z0-9._-]{2,31}$' then
      raise exception 'invalid username authentication metadata';
    end if;
  end if;

  insert into public.profiles (id, display_name, username)
  values (
    new.id,
    pg_catalog.left(
      coalesce(
        nullif(pg_catalog.btrim(new.raw_user_meta_data ->> 'display_name'), ''),
        pg_catalog.split_part(coalesce(new.email, ''), '@', 1)
      ),
      40
    ),
    requested_username
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
