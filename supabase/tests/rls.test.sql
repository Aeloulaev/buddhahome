-- Güvenlik testi: bir hane başka bir hanenin verisini göremez, değiştiremez.
-- Çalıştırma: supabase db start && supabase test db   (GitHub Actions bunu her PR'da otomatik yapar)
begin;
select plan(50);

-- kurulum (postgres olarak): kayıt kapısını aç, 3 kullanıcı ve 2 hane
insert into private.config(key, value) values ('signups', 'open') on conflict (key) do update set value = 'open';
insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-0000000000a1', 'a1@test.local'),
  ('00000000-0000-0000-0000-0000000000a2', 'a2@test.local'),
  ('00000000-0000-0000-0000-0000000000b1', 'b1@test.local');
insert into public.households (id, name) values
  ('00000000-0000-0000-0000-00000000000a', 'A hanesi'),
  ('00000000-0000-0000-0000-00000000000b', 'B hanesi');
insert into public.household_members (household_id, user_id, role) values
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', 'owner'),
  ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a2', 'member'),
  ('00000000-0000-0000-0000-00000000000b', '00000000-0000-0000-0000-0000000000b1', 'owner');

-- A hanesinin her tablosunda bir satır
insert into public.events (title, date, household_id, by) values ('A etkinlik', current_date, '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1');
insert into public.tasks (text, to_user, from_user, household_id) values ('A görev', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-0000000000a1', '00000000-0000-0000-0000-00000000000a');
insert into public.shop_lists (id, name, household_id, by) values ('00000000-0000-0000-0000-0000000000c1', 'A liste', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1');
insert into public.shop (name, list_id, household_id, by) values ('A ürün', '00000000-0000-0000-0000-0000000000c1', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1');
insert into public.tx (kind, amount, household_id, by) values ('gider', 10, '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1');
insert into public.notes (title, household_id, by) values ('A not', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1');
insert into public.accounts (name, household_id, by) values ('A hesap', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1');
insert into public.categories (name, household_id) values ('A kategori', '00000000-0000-0000-0000-00000000000a');
insert into public.recurring (title, amount, household_id, by) values ('A kira', 100, '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1');
insert into public.bills (title, due_date, household_id, by) values ('A fatura', current_date, '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1');
insert into public.debts (person, direction, amount, household_id, by) values ('X', 'borc', 5, '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1');
insert into public.goals (name, target, household_id, by) values ('A hedef', 100, '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1');
-- a1'in özel notu ve özel listesi
insert into public.notes (title, household_id, by, is_private) values ('A1 özel not', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', true);
insert into public.shop_lists (id, name, household_id, by, is_private) values ('00000000-0000-0000-0000-0000000000c2', 'A1 özel liste', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1', true);
insert into public.shop (name, list_id, household_id, by) values ('A1 özel ürün', '00000000-0000-0000-0000-0000000000c2', '00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000a1');

select ok((select count(*) from public.members) = 3, 'kayıt tetikleyicisi profilleri açtı');

-- ===== B hanesinin kullanıcısı (b1) =====
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000b1","role":"authenticated"}', true);
set local role authenticated;

select is((select count(*)::int from public.events), 0, 'b1 A etkinliklerini göremez');
select is((select count(*)::int from public.tasks), 0, 'b1 A görevlerini göremez');
select is((select count(*)::int from public.shop), 0, 'b1 A ürünlerini göremez');
select is((select count(*)::int from public.shop_lists), 0, 'b1 A listelerini göremez');
select is((select count(*)::int from public.tx), 0, 'b1 A harcamalarını göremez');
select is((select count(*)::int from public.notes), 0, 'b1 A notlarını göremez');
select is((select count(*)::int from public.accounts), 0, 'b1 A hesaplarını göremez');
select is((select count(*)::int from public.categories), 0, 'b1 A kategorilerini göremez');
select is((select count(*)::int from public.recurring), 0, 'b1 A düzenli ödemelerini göremez');
select is((select count(*)::int from public.bills), 0, 'b1 A faturalarını göremez');
select is((select count(*)::int from public.debts), 0, 'b1 A borçlarını göremez');
select is((select count(*)::int from public.goals), 0, 'b1 A hedeflerini göremez');
select is((select count(*)::int from public.households), 1, 'b1 sadece kendi hanesini görür');
select is((select count(*)::int from public.household_members), 1, 'b1 A üyeliklerini göremez');
select is((select count(*)::int from public.members), 1, 'b1 A kişilerinin profilini göremez');

select throws_ok($$insert into public.notes (title, household_id) values ('sızma', '00000000-0000-0000-0000-00000000000a')$$,
  '42501', null, 'b1 A hanesine not yazamaz');
select throws_ok($$insert into public.tx (kind, amount, household_id) values ('gider', 1, '00000000-0000-0000-0000-00000000000a')$$,
  '42501', null, 'b1 A hanesine harcama yazamaz');
select throws_ok($$insert into public.tasks (text, to_user) values ('sızma', '00000000-0000-0000-0000-0000000000a1')$$,
  '42501', null, 'b1 A kişisine görev gönderemez');
select throws_ok($$insert into public.shop (name, list_id) values ('sızma', '00000000-0000-0000-0000-0000000000c1')$$,
  '42501', null, 'b1 A listesine ürün ekleyemez');
select is_empty($$update public.notes set title = 'değişti' returning id$$, 'b1 A notlarını değiştiremez');
select is_empty($$delete from public.tx returning id$$, 'b1 A harcamalarını silemez');
select is_empty($$update public.households set name = 'ele geçirildi' where id = '00000000-0000-0000-0000-00000000000a' returning id$$, 'b1 A hanesinin adını değiştiremez');
select is_empty($$delete from public.household_members where household_id = '00000000-0000-0000-0000-00000000000a' returning user_id$$, 'b1 A üyelerini çıkaramaz');
select throws_ok($$insert into public.household_members (household_id, user_id) values ('00000000-0000-0000-0000-00000000000a', '00000000-0000-0000-0000-0000000000b1')$$,
  '42501', null, 'b1 kendini A hanesine ekleyemez');
-- b1 kendi hanesine household_id vermeden yazar: varsayılan kendi hanesi
select lives_ok($$insert into public.notes (title) values ('B not')$$, 'b1 kendi hanesine yazabilir');
select is((select household_id from public.notes where title = 'B not'), '00000000-0000-0000-0000-00000000000b'::uuid, 'varsayılan hane doğru');
-- seçili haneyi A yapmaya çalışsa bile varsayılan A olmaz
update public.members set prefs = '{"household":"00000000-0000-0000-0000-00000000000a"}' where id = '00000000-0000-0000-0000-0000000000b1';
select is((select private.default_household()), '00000000-0000-0000-0000-00000000000b'::uuid, 'üyesi olmadığı hane seçilemez');

-- ===== A hanesinin üyesi (a2) =====
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a2","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.notes), 1, 'a2 ortak notu görür, a1 özel notunu görmez');
select is((select count(*)::int from public.shop_lists), 1, 'a2 a1 özel listesini görmez');
select is((select count(*)::int from public.shop), 1, 'a2 özel listedeki ürünü görmez');
select is((select count(*)::int from public.members), 2, 'a2 hanesindeki profilleri görür');
select is_empty($$update public.households set name = 'x' returning id$$, 'a2 (üye) hane adını değiştiremez');
select throws_ok($$insert into public.notes (title, is_private, by) values ('sahte özel', true, '00000000-0000-0000-0000-0000000000a1')$$,
  '42501', null, 'a2 başkası adına özel not yazamaz');
select lives_ok($$insert into public.tasks (text, to_user) values ('a1e görev', '00000000-0000-0000-0000-0000000000a1')$$, 'a2 hanesindekine görev gönderir');

-- ===== A hanesinin yöneticisi (a1) =====
reset role;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-0000000000a1","role":"authenticated"}', true);
set local role authenticated;
select is((select count(*)::int from public.notes), 2, 'a1 kendi özel notunu da görür');
select isnt_empty($$update public.households set name = 'Yeni ad' where id = '00000000-0000-0000-0000-00000000000a' returning id$$, 'a1 (yönetici) hane adını değiştirir');
select lives_ok($$select public.create_household('İkinci ev')$$, 'a1 yeni hane oluşturur');
select is((select count(*)::int from public.households), 2, 'a1 iki haneye üye');
select is((select count(*)::int from public.categories c join public.households h on h.id = c.household_id where h.name = 'İkinci ev'), 13, 'yeni haneye başlangıç kategorileri eklendi');

select lives_ok($$insert into public.calendar_feeds default values$$, 'a1 takvim abonelik bağlantısı oluşturur');
select throws_ok($$insert into public.calendar_feeds (user_id) values ('00000000-0000-0000-0000-0000000000a2')$$, '42501', null, 'a1 başkası adına abonelik oluşturamaz');
select is((select count(*)::int from public.calendar_feeds), 1, 'a1 sadece kendi bağlantısını görür');
select throws_ok($$select public.calendar_feed('x')$$, '42501', null, 'abonelik içeriği uygulamadan okunamaz (sadece sunucu)');
reset role;
select isnt((select public.calendar_feed(token) from public.calendar_feeds where user_id = '00000000-0000-0000-0000-0000000000a1'), null, 'sunucu anahtarla abonelik içeriğini okur');

-- ===== giriş yapmamış ziyaretçi =====
reset role;
set local role anon;
select throws_ok($$select count(*) from public.notes$$, '42501', null, 'ziyaretçi notlara erişemez');
select throws_ok($$select count(*) from public.households$$, '42501', null, 'ziyaretçi hanelere erişemez');
select throws_ok($$select public.create_household('x')$$, '42501', null, 'ziyaretçi hane oluşturamaz');
select throws_ok($$select count(*) from public.calendar_feeds$$, '42501', null, 'ziyaretçi abonelik bağlantılarını göremez');
reset role;

-- kayıt kapısı kapalıyken 3'ten fazla profil açılamaz
update private.config set value = 'closed' where key = 'signups';
select throws_ok($$insert into auth.users (id, email) values ('00000000-0000-0000-0000-0000000000c1', 'c1@test.local')$$,
  'P0001', null, 'kayıt kapalıyken yeni hesap açılamaz');

select * from finish();
rollback;
