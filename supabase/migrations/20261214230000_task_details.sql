-- 0.1.6: görevlere not, mekan ve saat (sadece ekleme; eski sürüm etkilenmez)
alter table public.tasks
  add column note text not null default '',
  add column place text not null default '',
  add column due_time text not null default '';

-- takvim içe aktarma: dışarıdan gelen etkinliğin kimliği (aynı dosya iki kez aktarılınca tekrar eklenmesin)
alter table public.events add column ext_uid text;
create unique index events_household_ext_uid on public.events(household_id, ext_uid) where ext_uid is not null;

-- takvim aboneliği: her kişinin gizli bağlantı anahtarı (Google/iCloud/Outlook bu adresten okur)
create table public.calendar_feeds (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  token text not null unique default encode(extensions.gen_random_bytes(24), 'hex'),
  created_at timestamptz not null default now()
);
alter table public.calendar_feeds enable row level security;
create policy "own feed" on public.calendar_feeds for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
grant select, insert, delete on public.calendar_feeds to authenticated;

-- abonelik içeriği: anahtar sahibinin hanelerindeki etkinlikler (özel olanlardan sadece kendininkiler) + ona verilen tarihli görevler.
-- Sadece Edge Function (service_role) çağırır.
create or replace function public.calendar_feed(p_token text) returns jsonb
language sql stable security definer set search_path = '' as $$
  with u as (select user_id from public.calendar_feeds where token = p_token),
  hh as (select household_id from public.household_members where user_id = (select user_id from u))
  select case when not exists (select 1 from u) then null else jsonb_build_object(
    'events', coalesce((select jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'date', e.date, 'time', e.time, 'note', e.note, 'who', e.who, 'updated', e.created_at))
       from public.events e where e.household_id in (select household_id from hh)
        and (not e.is_private or e.by = (select user_id from u))), '[]'::jsonb),
    'tasks', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'title', t.text, 'date', t.due, 'time', t.due_time, 'note', t.note, 'place', t.place, 'updated', t.created_at))
       from public.tasks t where t.to_user = (select user_id from u) and t.due is not null and not t.done
        and t.household_id in (select household_id from hh)), '[]'::jsonb)) end;
$$;
revoke execute on function public.calendar_feed(text) from public, anon, authenticated;
grant execute on function public.calendar_feed(text) to service_role;
