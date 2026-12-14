create table public.shop_lists (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  sort int not null default 0,
  by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
alter table public.shop_lists enable row level security;
create policy "household all" on public.shop_lists for all to authenticated using ((select private.is_member())) with check ((select private.is_member()));
grant select, insert, update, delete on public.shop_lists to authenticated;
alter publication supabase_realtime add table public.shop_lists;
alter table public.shop add column list_id uuid references public.shop_lists(id) on delete cascade;
create index on public.shop(list_id);
insert into public.shop_lists(name, sort, by) values ('Market',0,null),('Pazar',1,null),('İleride alacaklarımız',2,null);
