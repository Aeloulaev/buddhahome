create extension if not exists pg_net;
create extension if not exists pg_cron;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create table private.config (key text primary key, value text not null);

-- household members: first two accounts that sign up
create table public.members (
  id uuid primary key references auth.users(id) on delete cascade,
  name text not null default '',
  created_at timestamptz not null default now()
);

create or replace function private.is_member() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.members where id = auth.uid());
$$;
grant usage on schema private to authenticated;
grant execute on function private.is_member() to authenticated;

create or replace function private.on_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.members) < 2 then
    insert into public.members(id, name) values (new.id, coalesce(new.raw_user_meta_data->>'name',''));
  end if;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.on_new_user();

create table public.events (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  date date not null,
  time text not null default '',
  who text not null default 'ortak',
  remind int not null default -1,
  remind_at timestamptz,
  reminded boolean not null default false,
  note text not null default '',
  by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  text text not null,
  to_user uuid not null,
  from_user uuid default auth.uid(),
  due date,
  done boolean not null default false,
  created_at timestamptz not null default now()
);
create table public.shop (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  qty text not null default '',
  done boolean not null default false,
  by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create table public.tx (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('gelir','gider')),
  amount numeric(14,2) not null check (amount >= 0),
  cat text not null default 'Diğer',
  date date not null default current_date,
  note text not null default '',
  by uuid default auth.uid(),
  created_at timestamptz not null default now()
);
create table public.notes (
  id uuid primary key default gen_random_uuid(),
  title text not null default '',
  body text not null default '',
  by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table public.push_subs (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

alter table public.members enable row level security;
alter table public.events enable row level security;
alter table public.tasks enable row level security;
alter table public.shop enable row level security;
alter table public.tx enable row level security;
alter table public.notes enable row level security;
alter table public.push_subs enable row level security;

create policy "members read" on public.members for select to authenticated using ((select private.is_member()));
create policy "members update self" on public.members for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));

do $$
declare t text;
begin
  foreach t in array array['events','tasks','shop','tx','notes'] loop
    execute format('create policy "household all" on public.%I for all to authenticated using ((select private.is_member())) with check ((select private.is_member()))', t);
  end loop;
end $$;

create policy "own subs" on public.push_subs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()) and (select private.is_member()));

grant select, update on public.members to authenticated;
grant select, insert, update, delete on public.events, public.tasks, public.shop, public.tx, public.notes, public.push_subs to authenticated;

alter publication supabase_realtime add table public.members, public.events, public.tasks, public.shop, public.tx, public.notes;

-- push sending
create or replace function private.send_push(p_users uuid[], p_title text, p_body text, p_tag text)
returns void language plpgsql security definer set search_path = '' as $$
declare subs jsonb;
begin
  select coalesce(jsonb_agg(jsonb_build_object('endpoint',endpoint,'keys',jsonb_build_object('p256dh',p256dh,'auth',auth))),'[]'::jsonb)
    into subs from public.push_subs where user_id = any(p_users);
  if jsonb_array_length(subs) = 0 then return; end if;
  perform net.http_post(
    url := (select value from private.config where key='fn_url'),
    headers := jsonb_build_object('Content-Type','application/json','x-evimiz-secret',(select value from private.config where key='secret')),
    body := jsonb_build_object(
      'vapid', jsonb_build_object('pub',(select value from private.config where key='vapid_pub'),'priv',(select value from private.config where key='vapid_priv')),
      'subs', subs, 'title', p_title, 'body', p_body, 'tag', p_tag),
    timeout_milliseconds := 10000);
end $$;

create or replace function private.on_task_insert() returns trigger
language plpgsql security definer set search_path = '' as $$
declare sender text;
begin
  if new.to_user is distinct from new.from_user then
    select nullif(name,'') into sender from public.members where id = new.from_user;
    perform private.send_push(array[new.to_user], 'Yeni görev', coalesce(sender,'Eşin') || ': ' || left(new.text,200), 'task-' || new.id);
  end if;
  return new;
end $$;
create trigger tasks_notify after insert on public.tasks for each row execute function private.on_task_insert();

create or replace function private.run_reminders() returns void
language plpgsql security definer set search_path = '' as $$
declare e record; users uuid[];
begin
  for e in select * from public.events
    where reminded = false and remind_at is not null and remind_at <= now() and remind_at > now() - interval '6 hours'
    for update skip locked
  loop
    if e.who = 'ortak' then select array_agg(id) into users from public.members;
    else users := array[e.who::uuid]; end if;
    perform private.send_push(users, 'Hatırlatma', e.title || case when e.time <> '' then ' (' || e.time || ')' else '' end, 'ev-' || e.id);
    update public.events set reminded = true where id = e.id;
  end loop;
end $$;

select cron.schedule('evimiz-reminders', '* * * * *', 'select private.run_reminders()');
