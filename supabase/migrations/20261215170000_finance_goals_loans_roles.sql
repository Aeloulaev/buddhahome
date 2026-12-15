-- 0.1.7 (3. aşama): hesaba bağlı birikim hedefleri ve geçmişi, otomatik aylık birikim, kredi hesapları,
-- işlem anındaki kur, mutabakat (ekstreyle kontrol), banka ekstresi içe aktarma, hane içi yetkiler.
-- Sadece ekleme: mevcut kurallar ve sütunlar değişmez; yetkiler ek (kısıtlayıcı) kurallarla gelir.

-- ===== birikim hedefleri =====
alter table public.goals
  add column account_id uuid references public.accounts(id) on delete set null,
  add column monthly numeric(14,2) check (monthly >= 0),
  add column auto_day int check (auto_day between 1 and 28),
  add column last_auto text;
create table public.goal_events (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default private.default_household() references public.households(id) on delete cascade,
  goal_id uuid not null references public.goals(id) on delete cascade,
  amount numeric(14,2) not null,
  date date not null default current_date,
  note text not null default '' check (length(note) <= 140),
  auto boolean not null default false,
  by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.goal_events(household_id);
create index on public.goal_events(goal_id);
alter table public.goal_events enable row level security;
-- hedefi görebilen, hareketini de görür (özel hedefin hareketleri de özel)
create policy "household rows" on public.goal_events for all to authenticated
  using ((select private.in_household(household_id)) and exists (select 1 from public.goals g where g.id = goal_id))
  with check ((select private.in_household(household_id)) and exists (select 1 from public.goals g where g.id = goal_id and g.household_id = goal_events.household_id));
grant select, insert, update, delete on public.goal_events to authenticated;
alter publication supabase_realtime add table public.goal_events;

-- ===== hesaplar: kredi türü, faiz, mutabakat =====
alter table public.accounts drop constraint if exists accounts_type_check;
alter table public.accounts add constraint accounts_type_check check (type in ('nakit','banka','kart','birikim','kredi'));
alter table public.accounts
  add column interest numeric(7,4) check (interest >= 0),
  add column interest_period text check (interest_period in ('aylik','yillik')),
  add column loan_amount numeric(16,2) check (loan_amount >= 0),
  add column term_months int check (term_months between 1 and 600),
  add column pay_day int check (pay_day between 1 and 31),
  add column reconciled_at date,
  add column reconciled_balance numeric(16,4);

-- ===== işlem: o günkü kur, mutabakat, içe aktarma kimliği =====
alter table public.tx
  add column rate_try numeric(16,6) check (rate_try > 0),
  add column reconciled boolean not null default false,
  add column ext_id text check (length(ext_id) <= 120);
create unique index tx_household_ext_id on public.tx(household_id, ext_id);

-- ===== hane içi yetkiler =====
-- owner: yönetici, member: tam üye, entry: sadece kayıt girer (kendi kayıtlarını düzenler), viewer: sadece görür
alter table public.household_members drop constraint if exists household_members_role_check;
alter table public.household_members add constraint household_members_role_check check (role in ('owner','member','entry','viewer'));
create or replace function private.hh_role(h uuid) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.household_members where household_id = h and user_id = auth.uid();
$$;
revoke execute on function private.hh_role(uuid) from public, anon;
grant execute on function private.hh_role(uuid) to authenticated;

do $$
declare t text; own text;
begin
  -- tam yetki gerektiren tablolar
  foreach t in array array['accounts','categories','recurring','bills','debts','goals','goal_events','rules','budgets','budget_limits','shop_lists'] loop
    execute format($f$create policy "role insert" on public.%I as restrictive for insert to authenticated with check ((select private.hh_role(household_id)) in ('owner','member'))$f$, t);
    execute format($f$create policy "role update" on public.%I as restrictive for update to authenticated using ((select private.hh_role(household_id)) in ('owner','member'))$f$, t);
    execute format($f$create policy "role delete" on public.%I as restrictive for delete to authenticated using ((select private.hh_role(household_id)) in ('owner','member'))$f$, t);
  end loop;
  -- "sadece kayıt girer" üyenin ekleyebildiği, kendi eklediğini düzenleyip silebildiği tablolar
  foreach t in array array['tx','shop','events','notes','tasks'] loop
    -- kendi kaydı: görevde gönderen ya da alan; alışverişte herkes ürünü "alındı" işaretleyebilir
    own := case t when 'tasks' then '(from_user = (select auth.uid()) or to_user = (select auth.uid()))' when 'shop' then 'true' else '(by = (select auth.uid()))' end;
    execute format($f$create policy "role insert" on public.%I as restrictive for insert to authenticated with check ((select private.hh_role(household_id)) in ('owner','member','entry'))$f$, t);
    execute format($f$create policy "role update" on public.%I as restrictive for update to authenticated using ((select private.hh_role(household_id)) in ('owner','member') or ((select private.hh_role(household_id)) = 'entry' and %s))$f$, t, own);
    execute format($f$create policy "role delete" on public.%I as restrictive for delete to authenticated using ((select private.hh_role(household_id)) in ('owner','member') or ((select private.hh_role(household_id)) = 'entry' and %s))$f$, t, own);
  end loop;
end $$;
-- fiş dosyaları: izleyici ekleyip silemez
create or replace function private.path_role(p text) returns text
language sql stable security definer set search_path = '' as $$
  select role from public.household_members where user_id = auth.uid() and household_id::text = split_part(p, '/', 1);
$$;
revoke execute on function private.path_role(text) from public, anon;
grant execute on function private.path_role(text) to authenticated;
create policy "receipts role add" on storage.objects as restrictive for insert to authenticated
  with check (bucket_id <> 'receipts' or (select private.path_role(name)) in ('owner','member','entry'));
create policy "receipts role remove" on storage.objects as restrictive for delete to authenticated
  using (bucket_id <> 'receipts' or (select private.path_role(name)) in ('owner','member','entry'));

-- yöneticinin üye yetkisini değiştirmesi (son yönetici yönetici kalır)
create or replace function public.set_member_role(p_household uuid, p_user uuid, p_role text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_household_owner(p_household) then raise exception 'not allowed' using errcode = '42501'; end if;
  if p_role not in ('owner','member','entry','viewer') then raise exception 'bad role'; end if;
  if p_role <> 'owner' and (select role from public.household_members where household_id = p_household and user_id = p_user) = 'owner'
     and (select count(*) from public.household_members where household_id = p_household and role = 'owner') <= 1 then
    raise exception 'Hanede en az bir yönetici kalmalı';
  end if;
  update public.household_members set role = p_role where household_id = p_household and user_id = p_user;
  if not found then raise exception 'not a member'; end if;
end $$;
revoke execute on function public.set_member_role(uuid, uuid, text) from public, anon;
grant execute on function public.set_member_role(uuid, uuid, text) to authenticated;

-- ===== otomatik aylık birikim (run_finance'ten çağrılır) =====
create or replace function private.run_goals() returns void
language plpgsql security definer set search_path = '' as $$
declare g record; today date := (now() at time zone 'Europe/Istanbul')::date; per text := to_char(today, 'YYYY-MM');
begin
  for g in select * from public.goals where not done and monthly > 0 and auto_day is not null
    and extract(day from today) >= auto_day and (last_auto is null or last_auto < per) for update skip locked loop
    insert into public.goal_events(household_id, goal_id, amount, date, note, auto, by) values (g.household_id, g.id, g.monthly, today, 'Otomatik aylık birikim', true, g.by);
    update public.goals set saved = saved + g.monthly, done = saved + g.monthly >= target, last_auto = per where id = g.id;
  end loop;
end $$;
revoke execute on function private.run_goals() from public, anon, authenticated;
select cron.schedule('buddhahome-goals', '7 * * * *', 'select private.run_goals()');
