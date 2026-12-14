alter table public.members add column prefs jsonb not null default '{}'::jsonb;
