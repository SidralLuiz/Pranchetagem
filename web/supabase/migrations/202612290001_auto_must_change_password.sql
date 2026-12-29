create or replace function public.set_default_must_change_password()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.raw_user_meta_data ? 'must_change_password') then
    return new;
  end if;

  -- Self-signup via username-auth uses placeholder/bootstrap domains and the user already chose a password.
  if coalesce(new.email, '') like '%@bootstrap.pranchetagem.invalid'
     or coalesce(new.email, '') like '%@accounts.pranchetagem.invalid' then
    return new;
  end if;

  new.raw_user_meta_data :=
    coalesce(new.raw_user_meta_data, '{}'::jsonb) || '{"must_change_password": true}'::jsonb;
  return new;
end;
$$;

revoke all on function public.set_default_must_change_password() from public, anon, authenticated;

drop trigger if exists on_auth_user_default_must_change_password on auth.users;
create trigger on_auth_user_default_must_change_password
  before insert on auth.users
  for each row
  execute function public.set_default_must_change_password();
