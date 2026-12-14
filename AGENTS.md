# Buddhahome: ortak çalışma kuralları

Bu dosya, bu depoda çalışan her yapay zekâ asistanı (Claude vb.) ve insan için yazıldı. İşe başlamadan önce baştan sona oku.

## Uygulama ne?

Buddhahome, Deniz ve eşi Özge için yapılmış **iki kişilik, özel bir aile uygulaması** (PWA): takvim, görevler, alışveriş listeleri, bütçe ve notlar. Yayına açık değil; yalnızca bu iki kişi kullanır.

- Canlı: https://aeloulaev.github.io/evim/
- Test: https://aeloulaev.github.io/evim/test/
- Barındırma: GitHub Pages (`main` dalı). Veri, giriş ve bildirimler: Supabase.

## Kullanıcılar kodlama bilmiyor

- **Türkçe konuş.**
- Her adımı sade ve adım adım anlat; teknik terimi kullanırsan bir cümleyle ne olduğunu söyle.
- Ne yaptığını ve kullanıcının ne yapması gerektiğini kısa ve net yaz.

## Dosya yapısı

| Yol | Ne işe yarar |
|---|---|
| `test/` | Test sürümü. **Bütün değişiklikler burada yapılır.** |
| `test/index.html` | Ekranlar ve stil |
| `test/app.js` | Uygulama kodu; en üstte `VERSION`, ayrıca yenilik notları `NOTES` |
| `test/sw.js` | Service worker: önbellek adı `CACHE` ve push bildirimleri |
| Kökteki `index.html`, `app.js`, `sw.js`, `manifest.webmanifest`, ikonlar | Canlı sürüm. **Elle düzenlenmez**, yalnızca aşağıdaki araçla güncellenir. |
| `supabase.js`, `purify.min.js` | Hazır kütüphaneler; test de kökteki `supabase.js`'i kullanır |
| `supabase/` | Veritabanı şeması (`migrations/`) ve bildirim fonksiyonu (`functions/push`) |
| `tools/promote.py` | Testi canlıya kopyalar: `python3 tools/promote.py <sürüm>` (sürümü ve `CACHE` adını ayarlar) |

## Supabase (veritabanı)

- **Test ve canlı ayrı veritabanları kullanır.** Test (`test/`) `buddhahome-test` projesine, canlı `evimiz` projesine bağlıdır. Testte yapılanlar gerçek veriyi etkilemez; `tools/promote.py` canlıya kopyalarken adresi ve anahtarı canlı değerlerle değiştirir.
- Şema değişiklikleri `supabase/migrations/` içine dosya olarak yazılır, önce test projesine uygulanır; canlıya ancak Deniz "pushla" deyince uygulanır.
- Canlıdaki şema değişiklikleri hâlâ **sadece eklemeli** olur: yeni tablo ya da yeni sütun eklenir; mevcut tablo, sütun veya veri silinmez, adı değiştirilmez. Canlıdaki eski sürüm de çalışmaya devam etmeli.
- Ayrıntılar: `supabase/README.md`.
- Her tabloda RLS (satır düzeyi güvenlik) açık kalır; yeni tabloya da üyelere özel kural eklenir.

## Kurallar

1. **Önce test.** Her değişiklik önce `test/` klasörüne yapılır ve test adresinde denenir.
2. **Canlıya yalnızca Deniz "pushla" deyince** alınır ve yalnızca Deniz'in söylediği değişiklikler gider (`tools/promote.py`).
3. **Sürüm:** Her küçük güncellemede son hane bir artar (0.1.4 → 0.1.5). 1.0.0 gibi ana sürümleri Deniz belirler; asistan önerebilir.
4. **Risk önceden söylenir.** Veri kaybı ya da uygulamanın açılmaması riski olan bir değişiklik yapılmadan önce kullanıcıya bildirilir. Geriye uyumlu ilerlenir.
5. **`main`'e doğrudan yazılmaz.** Herkes kendi adını taşıyan dalda çalışır (ör. `deniz/takvim-rengi`, `ozge/not-arama`), Pull Request (PR) açar; PR'ı **diğer kişi onaylar**, sonra birleştirilir.
6. **İşe başlarken güncel `main` çekilir** ve yeni dal ondan açılır (aşağıya bak).
7. **Aynı dosyada aynı anda çalışılmaz.** Kod çoğunlukla `test/app.js` ve `test/index.html`'de; ikiniz de bu dosyalara dokunacaksanız önce birbirinize haber verin, biri bitirip birleştirsin, sonra öteki başlasın.

## Neden "güncel main'i çekmek" gerekiyor?

Her bilgisayar ya da Claude oturumu, deponun **kendi kopyasında** çalışır. Bu kopya, en son indirildiği andaki hâlini tutar; kendiliğinden güncellenmez. Örneğin Özge'nin değişikliği sabah birleştirildiyse, Deniz'in dünden kalan kopyasında o değişiklik yoktur. Deniz eski kopyanın üstüne çalışırsa iki iş çakışır ya da biri ötekini ezer.

Bu yüzden her yeni işe başlarken:

```
git checkout main
git pull origin main
git checkout -b <ad>/<kısa-iş-adı>
```

Yeni açılan bir bulut oturumu depoyu zaten o anda indirir; o durumda da işe başlamadan `git pull origin main` çalıştırmak zararsız ve güvenlidir.

## Birleştirme ve test adresi

- PR birleştirilince değişiklik `main`'e girer ve birkaç dakika içinde **test adresinde** görünür (çünkü sadece `test/` klasörü değişti). Canlı etkilenmez.
- Canlıya alma ayrı bir adımdır: Deniz "pushla" deyince `tools/promote.py` çalıştırılır (gerekiyorsa yeni migration'lar da canlı veritabanına uygulanır), bu da kendi PR'ı ile gider.
