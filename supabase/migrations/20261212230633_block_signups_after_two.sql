create or replace function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.members) >= 2 then
    raise exception 'Evimiz kayda kapalı';
  end if;
  insert into public.members(id, name) values (new.id, coalesce(new.raw_user_meta_data->>'name',''));
  return new;
end $$;
revoke execute on function private.on_new_user() from public, anon, authenticated;
