# Buddhahome

İki kişilik aile uygulaması (PWA): takvim, görevler, alışveriş listeleri, bütçe ve notlar.

- Canlı: https://aeloulaev.github.io/buddhahome/
- Test: https://aeloulaev.github.io/buddhahome/test/ (her değişiklik önce burada denenir)
- Canlıya alma: `python3 tools/promote.py <sürüm>` test/ klasörünü köke kopyalar, sürümü ve önbellek adını ayarlar.
- Yeni sürümde `test/app.js` içindeki `NOTES` listesine yenilik notları eklenir; uygulama ilk açılışta gösterir.
- Veri ve bildirimler: Supabase (giriş, veritabanı, push bildirim fonksiyonu). Test ve canlı **ayrı** veritabanı kullanır; ayrıntı `supabase/README.md`.
