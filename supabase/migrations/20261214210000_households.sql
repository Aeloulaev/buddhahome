-- 0.1.5: çok-haneli yapı.
-- Her veri satırı bir haneye (household) aittir; kullanıcı sadece üyesi olduğu hanelerin verisini görür.
-- Bir kullanıcı birden çok haneye üye olabilir. is_private = true olan satırı sadece oluşturan (by) görür.
-- Geriye uyumlu: household_id'nin varsayılanı kullanıcının seçili hanesi; eski sürüm household_id göndermeden yazabilir.

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Evimiz' check (length(name) between 1 and 80),
  created_by uuid default auth.uid() references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index household_members_user on public.household_members(user_id);

-- yardımcı fonksiyonlar (RLS içinde kullanılır; security definer, kendi RLS'ine takılmaz)
create or replace function private.in_household(h uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.household_members where household_id = h and user_id = auth.uid());
$$;
create or replace function private.is_household_owner(h uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.household_members where household_id = h and user_id = auth.uid() and role = 'owner');
$$;
create or replace function private.household_users(h uuid) returns uuid[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(user_id), '{}') from public.household_members where household_id = h;
$$;
create or replace function private.shares_household(u uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.household_members a join public.household_members b using (household_id)
                 where a.user_id = auth.uid() and b.user_id = u);
$$;
-- seçili hane: members.prefs.household (üyesiysen), yoksa en eski üyeliğin
create or replace function private.default_household() returns uuid
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select hm.household_id from public.members m join public.household_members hm
       on hm.user_id = m.id
      and hm.household_id::text = m.prefs->>'household'
     where m.id = auth.uid()),
    (select household_id from public.household_members where user_id = auth.uid() order by created_at, household_id limit 1));
$$;
-- eski kural "herhangi bir haneye üye mi" anlamına gelir (finance_tick vb. için)
create or replace function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.household_members where user_id = auth.uid());
$$;
revoke execute on function private.in_household(uuid), private.is_household_owner(uuid), private.household_users(uuid),
  private.shares_household(uuid), private.default_household() from public, anon;
grant execute on function private.in_household(uuid), private.is_household_owner(uuid), private.household_users(uuid),
  private.shares_household(uuid), private.default_household() to authenticated;

-- mevcut veriler (ve önceki migration'ların başlangıç satırları) tek bir haneye; bugünkü tüm üyeler o hanenin sahibi
do $$
declare h uuid;
begin
  insert into public.households(name, created_by) values ('Evimiz', (select id from public.members order by created_at limit 1)) returning id into h;
  insert into public.household_members(household_id, user_id, role) select h, id, 'owner' from public.members;
end $$;

-- her veri tablosuna household_id
do $$
declare t text; h uuid := (select id from public.households order by created_at limit 1);
begin
  foreach t in array array['events','tasks','shop','shop_lists','tx','notes','accounts','categories','recurring','bills','debts','goals'] loop
    execute format('alter table public.%I add column household_id uuid references public.households(id) on delete cascade', t);
    if h is not null then execute format('update public.%I set household_id = %L', t, h); end if;
    execute format('alter table public.%I alter column household_id set default private.default_household()', t);
    execute format('alter table public.%I alter column household_id set not null', t);
    execute format('create index on public.%I(household_id)', t);
  end loop;
end $$;

-- hane içinde kişiye özel satırlar
do $$
declare t text;
begin
  foreach t in array array['events','shop_lists','tx','notes','accounts','recurring','bills','debts','goals'] loop
    execute format('alter table public.%I add column is_private boolean not null default false', t);
  end loop;
end $$;

-- eski "üye olan her şeyi görür" kurallarını kaldır, hane kurallarını koy
do $$
declare t text;
begin
  foreach t in array array['events','tasks','shop','shop_lists','tx','notes','accounts','categories','recurring','bills','debts','goals'] loop
    execute format('drop policy if exists "household all" on public.%I', t);
  end loop;
  -- özel olabilen tablolar
  foreach t in array array['events','shop_lists','tx','notes','accounts','recurring','bills','debts','goals'] loop
    execute format($f$create policy "household rows" on public.%I for all to authenticated
      using ((select private.in_household(household_id)) and (not is_private or by = (select auth.uid())))
      with check ((select private.in_household(household_id)) and (not is_private or by = (select auth.uid())))$f$, t);
  end loop;
  execute $f$create policy "household rows" on public.categories for all to authenticated
    using ((select private.in_household(household_id))) with check ((select private.in_household(household_id)))$f$;
end $$;
-- alışveriş ürünü: hanesinde olmalı ve listesi görülebilir olmalı (özel listenin ürünleri de özel)
create policy "household rows" on public.shop for all to authenticated
  using ((select private.in_household(household_id))
         and (list_id is null or exists (select 1 from public.shop_lists l where l.id = list_id)))
  with check ((select private.in_household(household_id))
         and (list_id is null or exists (select 1 from public.shop_lists l where l.id = list_id and l.household_id = shop.household_id)));
-- görev: gönderen ve alan aynı hanede olmalı
create policy "household rows" on public.tasks for all to authenticated
  using ((select private.in_household(household_id)))
  with check ((select private.in_household(household_id)) and to_user = any (private.household_users(household_id)));

-- haneler ve üyelikler
alter table public.households enable row level security;
alter table public.household_members enable row level security;
create policy "see my households" on public.households for select to authenticated using ((select private.in_household(id)));
create policy "owner renames" on public.households for update to authenticated
  using ((select private.is_household_owner(id))) with check ((select private.is_household_owner(id)));
create policy "see co-members" on public.household_members for select to authenticated using ((select private.in_household(household_id)));
create policy "owner removes" on public.household_members for delete to authenticated
  using ((select private.is_household_owner(household_id)) or user_id = (select auth.uid()));
grant select, update on public.households to authenticated;
grant select, delete on public.household_members to authenticated;
alter publication supabase_realtime add table public.households, public.household_members;

-- yeni hane oluşturma (oluşturan sahibi olur)
create or replace function public.create_household(p_name text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'not allowed'; end if;
  insert into public.households(name, created_by) values (coalesce(nullif(trim(p_name),''),'Evimiz'), auth.uid()) returning id into h;
  insert into public.household_members(household_id, user_id, role) values (h, auth.uid(), 'owner');
  -- başlangıç verileri: kategoriler, nakit hesabı, alışveriş listeleri
  insert into public.categories(name, kind, color, sort, household_id) values
   ('Market','gider','#6cbe92',0,h),('Faturalar','gider','#e8b04b',1,h),('Kira','gider','#e2725b',2,h),('Ulaşım','gider','#5b9bd5',3,h),
   ('Sağlık','gider','#d16ba5',4,h),('Çocuk','gider','#f2c94c',5,h),('Eğlence','gider','#9b7be0',6,h),('Giyim','gider','#4fc1c6',7,h),
   ('Yemek','gider','#f08a5d',8,h),('Diğer','gider','#93ab9d',9,h),
   ('Maaş','gelir','#6cbe92',0,h),('Ek gelir','gelir','#a9cdb8',1,h),('Diğer','gelir','#93ab9d',2,h);
  insert into public.accounts(name, type, sort, household_id, by) values ('Nakit','nakit',0,h,auth.uid());
  insert into public.shop_lists(name, sort, household_id, by) values ('Market',0,h,auth.uid()),('Pazar',1,h,auth.uid());
  return h;
end $$;
revoke execute on function public.create_household(text) from public, anon;
grant execute on function public.create_household(text) to authenticated;

-- profiller: kendin + aynı hanedekiler
drop policy if exists "members read" on public.members;
create policy "members read" on public.members for select to authenticated
  using (id = (select auth.uid()) or (select private.shares_household(id)));

-- bildirim aboneliği: sadece kendi
drop policy if exists "own subs" on public.push_subs;
create policy "own subs" on public.push_subs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- kurlar şimdilik ortak (tüm haneler); yazmak için bir haneye üye olmak gerekir
drop policy if exists "household all" on public.rates;
create policy "rates read" on public.rates for select to authenticated using (true);
create policy "rates write" on public.rates for insert to authenticated with check ((select private.is_member()));
create policy "rates update" on public.rates for update to authenticated using ((select private.is_member())) with check ((select private.is_member()));

-- kayıt: profil her zaman açılır; kayıt kapısı private.config 'signups' = 'open' olmadıkça 2 profilden sonra kapalı
create or replace function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if coalesce((select value from private.config where key = 'signups'), 'closed') <> 'open'
     and (select count(*) from public.members) >= 2 then
    raise exception 'Buddhahome şu an kayda kapalı';
  end if;
  insert into public.members(id, name) values (new.id, coalesce(new.raw_user_meta_data->>'name',''));
  return new;
end $$;

-- bildirimler hane bazlı
create or replace function private.run_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare e record; users uuid[];
begin
  for e in select * from public.events
    where reminded = false and remind_at is not null and remind_at <= now() and remind_at > now() - interval '6 hours'
    for update skip locked
  loop
    if e.is_private then users := array[e.by];
    elsif e.who = 'ortak' then users := private.household_users(e.household_id);
    else users := array(select u from unnest(private.household_users(e.household_id)) u where u::text = e.who); end if;
    perform private.send_push(users, 'Hatırlatma', e.title || case when e.time <> '' then ' (' || e.time || ')' else '' end, 'ev-' || e.id);
    update public.events set reminded = true where id = e.id;
  end loop;
end $$;

create or replace function private.on_task_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sender text;
begin
  if new.to_user is distinct from new.from_user and new.to_user = any (private.household_users(new.household_id)) then
    select nullif(name,'') into sender from public.members where id = new.from_user;
    perform private.send_push(array[new.to_user], 'Yeni görev', coalesce(sender,'Ev arkadaşın') || ': ' || left(new.text,200), 'task-' || new.id);
  end if;
  return new;
end $$;

create or replace function private.run_finance() returns void
language plpgsql security definer set search_path = '' as $$
declare r record; today date := (now() at time zone 'Europe/Istanbul')::date; per text := to_char(today,'YYYY-MM');
  mstart date := date_trunc('month', today)::date; mlen int; d date; b record;
begin
  mlen := extract(day from (date_trunc('month', today) + interval '1 month - 1 day'))::int;
  for r in select * from public.recurring where active and start_date <= today and (end_date is null or end_date >= mstart) loop
    d := mstart + (least(r.day, mlen) - 1);
    if r.is_bill then
      if d >= r.start_date and (r.end_date is null or d <= r.end_date) then
        insert into public.bills(recurring_id,title,amount,cat,account_id,due_date,note,by,household_id,is_private)
          values (r.id,r.title,r.amount,r.cat,r.account_id,d,r.note,r.by,r.household_id,r.is_private) on conflict do nothing;
      end if;
    elsif today >= d and d >= r.start_date then
      insert into public.tx(kind,amount,cat,date,note,by,account_id,recurring_id,period,household_id,is_private)
        values (r.kind,r.amount,r.cat,d,case when r.note<>'' then r.title||' · '||r.note else r.title end,r.by,r.account_id,r.id,per,r.household_id,r.is_private)
        on conflict do nothing;
    end if;
  end loop;
  for b in select * from public.bills where not paid and not notified and due_date - 3 <= today for update skip locked loop
    perform private.send_push(case when b.is_private then array[b.by] else private.household_users(b.household_id) end,
      'Fatura yaklaşıyor', b.title || ' · son gün ' || to_char(b.due_date,'DD.MM'), 'bill-' || b.id);
    update public.bills set notified = true where id = b.id;
  end loop;
end $$;
revoke execute on function private.run_reminders(), private.on_task_insert(), private.run_finance(), private.on_new_user() from public, anon, authenticated;

-- giriş yapmamış ziyaretçi (anon) hiçbir tabloya ve fonksiyona dokunamaz (RLS'e ek, ikinci kat koruma)
revoke all on all tables in schema public from anon;
revoke execute on all functions in schema public from anon;
alter default privileges in schema public revoke all on tables from anon;
alter default privileges in schema public revoke execute on functions from anon;
