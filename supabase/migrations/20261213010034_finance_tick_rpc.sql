create or replace function public.finance_tick() returns void
language plpgsql security definer set search_path = public, private as $$
begin
  if not private.is_member() then raise exception 'not allowed'; end if;
  perform private.run_finance();
end $$;
revoke execute on function public.finance_tick() from public, anon;
grant execute on function public.finance_tick() to authenticated;
