-- 0.1.7 (2. aşama): kurallar, bütçeler (devretme), bölünmüş / bağlantılı kayıt, konum, fiş ekleri,
-- esnek düzenli ödemeler (günlük, haftalık, ayın n. günü, yıllık, hafta sonu kuralı, tekrar sayısı),
-- fatura tutar aralığı, gecikme ve bitiş bildirimleri. Sadece ekleme: eski sürüm aynen çalışır.

-- ===== kurallar =====
create table public.rules (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default private.default_household() references public.households(id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  active boolean not null default true,
  match_all boolean not null default true,
  conditions jsonb not null default '[]' check (jsonb_typeof(conditions) = 'array'),
  actions jsonb not null default '[]' check (jsonb_typeof(actions) = 'array'),
  stop boolean not null default false,
  sort int not null default 0,
  by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.rules(household_id);

-- ===== bütçeler =====
create table public.budgets (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default private.default_household() references public.households(id) on delete cascade,
  name text not null check (length(name) between 1 and 60),
  color text not null default '#6cbe92',
  cats text[] not null default '{}',
  amount numeric(14,2) not null default 0 check (amount >= 0),
  mode text not null default 'reset' check (mode in ('reset','rollover','adjust')),
  start_month text not null default to_char(current_date, 'YYYY-MM') check (start_month ~ '^\d{4}-\d{2}$'),
  sort int not null default 0,
  archived boolean not null default false,
  by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create index on public.budgets(household_id);
create table public.budget_limits (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null default private.default_household() references public.households(id) on delete cascade,
  budget_id uuid not null references public.budgets(id) on delete cascade,
  month text not null check (month ~ '^\d{4}-\d{2}$'),
  amount numeric(14,2) not null check (amount >= 0),
  unique (budget_id, month)
);
create index on public.budget_limits(household_id);

do $$
declare t text;
begin
  foreach t in array array['rules','budgets','budget_limits'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format($f$create policy "household rows" on public.%I for all to authenticated
      using ((select private.in_household(household_id))) with check ((select private.in_household(household_id)))$f$, t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
-- bütçe sınırı, bütçesiyle aynı hanede olmalı
create or replace function private.budget_limit_check() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.budgets b where b.id = new.budget_id and b.household_id = new.household_id) then
    raise exception 'budget not in household';
  end if;
  return new;
end $$;
revoke execute on function private.budget_limit_check() from public, anon, authenticated;
create trigger budget_limit_check before insert or update on public.budget_limits for each row execute function private.budget_limit_check();
alter publication supabase_realtime add table public.rules, public.budgets, public.budget_limits;

-- ===== işlem: bölünmüş, bağlantılı, konum, ekler =====
alter table public.tx
  add column split_id uuid,
  add column link_id uuid references public.tx(id) on delete set null,
  add column lat double precision check (lat between -90 and 90),
  add column lng double precision check (lng between -180 and 180),
  add column place text not null default '' check (length(place) <= 120),
  add column files jsonb not null default '[]' check (jsonb_typeof(files) = 'array');
create index on public.tx(split_id) where split_id is not null;

-- ===== fiş / belge dosyaları (gizli depo; yol: <hane id>/<kayıt id>/<dosya>) =====
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 5242880, array['image/jpeg','image/png','image/webp','image/heic','application/pdf'])
on conflict (id) do nothing;
create or replace function private.in_household_path(p text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.household_members where user_id = auth.uid() and household_id::text = split_part(p, '/', 1));
$$;
revoke execute on function private.in_household_path(text) from public, anon;
grant execute on function private.in_household_path(text) to authenticated;
create policy "receipts read" on storage.objects for select to authenticated using (bucket_id = 'receipts' and (select private.in_household_path(name)));
create policy "receipts add" on storage.objects for insert to authenticated with check (bucket_id = 'receipts' and (select private.in_household_path(name)));
create policy "receipts remove" on storage.objects for delete to authenticated using (bucket_id = 'receipts' and (select private.in_household_path(name)));

-- ===== esnek düzenli ödemeler =====
alter table public.recurring
  add column freq text not null default 'monthly' check (freq in ('daily','weekly','monthly','ndom','yearly')),
  add column every int not null default 1 check (every between 1 and 99),
  add column weekday int check (weekday between 1 and 7),
  add column nth int check (nth between 1 and 5),
  add column month int check (month between 1 and 12),
  add column weekend text not null default 'none' check (weekend in ('none','skip','friday','monday')),
  add column max_count int check (max_count > 0),
  add column last_date date,
  add column amount_max numeric(14,2) check (amount_max >= 0),
  add column payee text not null default '' check (length(payee) <= 80),
  add column tags text[] not null default '{}',
  add column end_notified boolean not null default false;
alter table public.bills
  add column amount_max numeric(14,2) check (amount_max >= 0),
  add column payee text not null default '' check (length(payee) <= 80),
  add column late_notified boolean not null default false;

-- bir tarih düzenli ödemenin tekrar gününe denk geliyor mu (hafta sonu kaydırmasından önce)
create or replace function private.month_no(d date) returns int language sql immutable set search_path = '' as $$
  select extract(year from d)::int * 12 + extract(month from d)::int $$;
create or replace function private.rec_match(r public.recurring, d date) returns boolean
language sql stable set search_path = '' as $$
  select d >= r.start_date and case r.freq
    when 'daily' then (d - r.start_date) % r.every = 0
    when 'weekly' then extract(isodow from d) = coalesce(r.weekday, extract(isodow from r.start_date))
      and ((date_trunc('week', d)::date - date_trunc('week', r.start_date)::date) / 7) % r.every = 0
    when 'monthly' then extract(day from d) = least(r.day, extract(day from (date_trunc('month', d) + interval '1 month - 1 day')))
      and (private.month_no(d) - private.month_no(r.start_date)) % r.every = 0
    when 'ndom' then extract(isodow from d) = coalesce(r.weekday, 1)
      and case when coalesce(r.nth, 1) = 5 then (d + 7) > (date_trunc('month', d) + interval '1 month - 1 day')::date
               else (extract(day from d)::int - 1) / 7 + 1 = coalesce(r.nth, 1) end
      and (private.month_no(d) - private.month_no(r.start_date)) % r.every = 0
    when 'yearly' then extract(month from d) = coalesce(r.month, extract(month from r.start_date))
      and extract(day from d) = least(r.day, extract(day from (date_trunc('month', d) + interval '1 month - 1 day')))
      and (extract(year from d)::int - extract(year from r.start_date)::int) % r.every = 0
    else false end $$;
revoke execute on function private.rec_match(public.recurring, date), private.month_no(date) from public, anon, authenticated;

create or replace function private.run_finance() returns void
language plpgsql security definer set search_path = '' as $$
declare r public.recurring; today date := (now() at time zone 'Europe/Istanbul')::date; mstart date := date_trunc('month', today)::date;
  mend date := (date_trunc('month', today) + interval '1 month - 1 day')::date;
  d date; sd date; dto date; n int; lastd date; b record; dow int;
begin
  for r in select * from public.recurring where active and start_date <= greatest(today + 7, mend) and (end_date is null or end_date >= mstart - 7) loop
    -- daha önce işlenen günden sonrası; ilk kez işleniyorsa bu ayın başından (günlük/haftalıkta son 7 günden)
    d := greatest(r.start_date, coalesce(r.last_date + 1, case when r.freq in ('daily','weekly') then today - 6 else mstart end));
    dto := case when r.is_bill then greatest(mend, today + 7) else today + 2 end;
    if r.end_date is not null then dto := least(dto, r.end_date); end if;
    n := case when r.max_count is null then 0 else
      (select count(*) from public.tx where recurring_id = r.id) + (select count(*) from public.bills where recurring_id = r.id) end;
    lastd := null;
    while d <= dto loop
      exit when r.max_count is not null and n >= r.max_count;
      if private.rec_match(r, d) then
        dow := extract(isodow from d)::int;
        sd := case when dow < 6 or r.weekend = 'none' then d when r.weekend = 'skip' then null
                   when r.weekend = 'friday' then d - (dow - 5) else d + (8 - dow) end;
        if sd is not null then
          if r.is_bill then
            insert into public.bills(recurring_id,title,amount,amount_max,cat,account_id,due_date,note,payee,by,household_id,is_private)
              values (r.id,r.title,r.amount,r.amount_max,r.cat,r.account_id,sd,r.note,r.payee,r."by",r.household_id,r.is_private) on conflict do nothing;
          else
            exit when sd > today;  -- henüz günü gelmedi
            insert into public.tx(kind,amount,cat,date,note,payee,tags,by,account_id,recurring_id,period,household_id,is_private)
              values (r.kind,r.amount,r.cat,sd,case when r.note<>'' then r.title||' · '||r.note else r.title end,r.payee,r.tags,r."by",r.account_id,r.id,
                      case when r.freq in ('daily','weekly') then to_char(d,'YYYY-MM-DD') else to_char(d,'YYYY-MM') end,r.household_id,r.is_private)
              on conflict do nothing;
          end if;
          n := n + 1;
        end if;
        lastd := d;
      end if;
      d := d + 1;
    end loop;
    if lastd is not null then update public.recurring set last_date = lastd where id = r.id; end if;
    -- düzenli ödeme / abonelik bitiyor: bitişe 7 gün kala bir kez
    if r.end_date is not null and not r.end_notified and r.end_date - 7 <= today and r.end_date >= today then
      perform private.send_push(case when r.is_private then array[r."by"] else private.household_users(r.household_id) end,
        'Düzenli ödeme bitiyor', r.title || ' · son tarih ' || to_char(r.end_date,'DD.MM.YYYY') || '. Yenilemek istersen düzenle.', 'recend-' || r.id);
      update public.recurring set end_notified = true where id = r.id;
    end if;
  end loop;
  -- yaklaşan faturalar (son güne 3 gün kala)
  for b in select * from public.bills where not paid and not notified and due_date - 3 <= today for update skip locked loop
    perform private.send_push(case when b.is_private then array[b.by] else private.household_users(b.household_id) end,
      'Fatura yaklaşıyor', b.title || ' · son gün ' || to_char(b.due_date,'DD.MM'), 'bill-' || b.id);
    update public.bills set notified = true where id = b.id;
  end loop;
  -- gecikmiş faturalar (son gün geçti, hâlâ ödenmedi)
  for b in select * from public.bills where not paid and not late_notified and due_date < today and due_date >= today - 3 for update skip locked loop
    perform private.send_push(case when b.is_private then array[b.by] else private.household_users(b.household_id) end,
      'Fatura gecikti', b.title || ' · son gün ' || to_char(b.due_date,'DD.MM') || ' idi', 'billlate-' || b.id);
    update public.bills set late_notified = true where id = b.id;
  end loop;
end $$;
revoke execute on function private.run_finance() from public, anon, authenticated;
