alter table public.shop add column links jsonb not null default '[]'::jsonb, add column note text not null default '';
alter table public.notes add column html text, add column pinned boolean not null default false;
