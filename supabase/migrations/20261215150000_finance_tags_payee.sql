-- 0.1.7 (1. aşama): işlemlere etiket ve "kime / nereye" (karşı taraf: mağaza, kişi, kurum).
-- Sadece ekleme: eski sürüm bu sütunları göndermeden yazmaya devam eder.
alter table public.tx
  add column tags text[] not null default '{}',
  add column payee text not null default '' check (length(payee) <= 80);
create index tx_tags on public.tx using gin (tags);
create index tx_household_payee on public.tx (household_id, payee) where payee <> '';
