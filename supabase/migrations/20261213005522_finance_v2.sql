create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  type text not null default 'nakit' check (type in ('nakit','banka','kart','birikim')),
  currency text not null default 'TRY',
  opening numeric(16,4) not null default 0,
  card_limit numeric(14,2),
  statement_day int check (statement_day between 1 and 31),
  due_day int check (due_day between 1 and 31),
  color text not null default '#2f7d57',
  sort int not null default 0,
  archived boolean not null default false,
  by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  kind text not null default 'gider' check (kind in ('gelir','gider')),
  color text not null default '#6cbe92',
  monthly_limit numeric(14,2),
  sort int not null default 0,
  archived boolean not null default false,
  created_at timestamptz not null default now()
);
alter table public.tx drop constraint tx_kind_check;
alter table public.tx add constraint tx_kind_check check (kind in ('gelir','gider','transfer'));
alter table public.tx
  add column account_id uuid references public.accounts(id) on delete set null,
  add column to_account_id uuid references public.accounts(id) on delete set null,
  add column to_amount numeric(16,4),
  add column group_id uuid,
  add column inst_no int,
  add column inst_total int,
  add column recurring_id uuid,
  add column period text;
alter table public.tx alter column amount type numeric(16,4);
create table public.recurring (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  kind text not null default 'gider' check (kind in ('gelir','gider')),
  amount numeric(14,2) not null check (amount >= 0),
  cat text not null default 'Diğer',
  account_id uuid references public.accounts(id) on delete set null,
  day int not null default 1 check (day between 1 and 31),
  start_date date not null default current_date,
  end_date date,
  is_bill boolean not null default false,
  active boolean not null default true,
  note text not null default '',
  by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index tx_recurring_period on public.tx(recurring_id, period) where recurring_id is not null;
create table public.bills (
  id uuid primary key default gen_random_uuid(),
  recurring_id uuid references public.recurring(id) on delete cascade,
  title text not null,
  amount numeric(14,2) not null default 0,
  cat text not null default 'Faturalar',
  account_id uuid references public.accounts(id) on delete set null,
  due_date date not null,
  paid boolean not null default false,
  paid_at timestamptz,
  tx_id uuid,
  notified boolean not null default false,
  note text not null default '',
  by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create unique index bills_recurring_due on public.bills(recurring_id, due_date) where recurring_id is not null;
create table public.debts (
  id uuid primary key default gen_random_uuid(),
  person text not null,
  direction text not null check (direction in ('borc','alacak')),
  amount numeric(14,2) not null check (amount >= 0),
  currency text not null default 'TRY',
  due_date date,
  note text not null default '',
  paid boolean not null default false,
  paid_at timestamptz,
  by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  target numeric(14,2) not null check (target > 0),
  saved numeric(14,2) not null default 0,
  due_date date,
  color text not null default '#a9cdb8',
  done boolean not null default false,
  by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create table public.rates (
  code text primary key,
  try_rate numeric(16,6) not null,
  updated_at timestamptz not null default now()
);

do $$
declare t text;
begin
  foreach t in array array['accounts','categories','recurring','bills','debts','goals','rates'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "household all" on public.%I for all to authenticated using ((select private.is_member())) with check ((select private.is_member()))', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
alter publication supabase_realtime add table public.accounts, public.categories, public.recurring, public.bills, public.debts, public.goals, public.rates;

insert into public.categories(name, kind, color, sort) values
 ('Market','gider','#6cbe92',0),('Faturalar','gider','#e8b04b',1),('Kira','gider','#e2725b',2),('Ulaşım','gider','#5b9bd5',3),('Sağlık','gider','#d16ba5',4),('Çocuk','gider','#f2c94c',5),('Eğlence','gider','#9b7be0',6),('Giyim','gider','#4fc1c6',7),('Yemek','gider','#f08a5d',8),('Diğer','gider','#93ab9d',9),
 ('Maaş','gelir','#6cbe92',0),('Ek gelir','gelir','#a9cdb8',1),('Diğer','gelir','#93ab9d',2);
insert into public.accounts(name, type, sort) values ('Nakit','nakit',0);
insert into public.rates(code, try_rate) values ('TRY',1);

create or replace function private.run_finance() returns void
language plpgsql security definer set search_path = '' as $$
declare r record; today date := (now() at time zone 'Europe/Istanbul')::date; per text := to_char(today,'YYYY-MM');
  mstart date := date_trunc('month', today)::date; mlen int; d date; users uuid[]; b record;
begin
  mlen := extract(day from (date_trunc('month', today) + interval '1 month - 1 day'))::int;
  for r in select * from public.recurring where active and start_date <= today and (end_date is null or end_date >= mstart) loop
    d := mstart + (least(r.day, mlen) - 1);
    if r.is_bill then
      if d >= r.start_date and (r.end_date is null or d <= r.end_date) then
        insert into public.bills(recurring_id,title,amount,cat,account_id,due_date,note,by)
          values (r.id,r.title,r.amount,r.cat,r.account_id,d,r.note,r.by) on conflict do nothing;
      end if;
    elsif today >= d and d >= r.start_date then
      insert into public.tx(kind,amount,cat,date,note,by,account_id,recurring_id,period)
        values (r.kind,r.amount,r.cat,d,case when r.note<>'' then r.title||' · '||r.note else r.title end,r.by,r.account_id,r.id,per)
        on conflict do nothing;
    end if;
  end loop;
  select array_agg(id) into users from public.members;
  for b in select * from public.bills where not paid and not notified and due_date - 3 <= today for update skip locked loop
    perform private.send_push(users, 'Fatura yaklaşıyor', b.title || ' · son gün ' || to_char(b.due_date,'DD.MM') , 'bill-' || b.id);
    update public.bills set notified = true where id = b.id;
  end loop;
end $$;
revoke execute on function private.run_finance() from public, anon, authenticated;
select cron.schedule('buddhahome-finance', '*/15 * * * *', 'select private.run_finance()');
