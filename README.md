# Buddhahome

Aileler için ortak yaşam uygulaması (PWA): takvim, görevler, alışveriş listeleri, bütçe ve notlar.
Bugün tek bir aile kullanıyor; hedef dünya genelinde birçok ailenin kullanması. Bu yüzden veri **hane** (household) bazlıdır:
her satır bir haneye aittir, kullanıcı sadece üyesi olduğu hanelerin verisini görür, bir kişi birden çok haneye üye olabilir,
hane içinde `is_private` satırları sadece oluşturan kişi görür. Kurallar veritabanında (RLS) zorunludur ve
`supabase/tests/` altındaki güvenlik testleri her PR'da GitHub Actions ile otomatik çalışır.

- Canlı: https://aeloulaev.github.io/buddhahome/
- Test: https://aeloulaev.github.io/buddhahome/test/ (her değişiklik önce burada denenir)
- Canlıya alma: `python3 tools/promote.py <sürüm>` test/ klasörünü köke kopyalar, sürümü ve önbellek adını ayarlar.
- Yeni sürümde `test/app.js` içindeki `NOTES` listesine yenilik notları eklenir; uygulama ilk açılışta gösterir.
- Günlük yedek: `.github/workflows/backup.yml` (şifreli, 30 gün).
- Veri ve bildirimler: Supabase (giriş, veritabanı, push bildirim fonksiyonu). Test ve canlı **ayrı** veritabanı kullanır; ayrıntı `supabase/README.md`.
