# Supabase: veritabanı yapısı

İki ayrı Supabase projesi var (ikisi de aynı organizasyonda, ücretsiz plan):

| | Proje | Ref | Kullanan |
|---|---|---|---|
| Canlı | `evimiz` | `ufvgktwbnwuuckmyyrib` | kökteki uygulama (https://aeloulaev.github.io/buddhahome/) |
| Test | `buddhahome-test` | `zjryxujdneliabzkzvbv` | `test/` (https://aeloulaev.github.io/buddhahome/test/) |

`test/app.js` en üstteki `SB_URL`, `SB_KEY`, `VAPID_PUB` test projesini gösterir. `tools/promote.py` canlıya kopyalarken bu üçünü canlı değerlerle değiştirir.

## Klasörler

- `migrations/`: veritabanı değişiklikleri, sırayla (tarih adlı). Canlıya uygulanmış olanlarla birebir aynı.
- `functions/push/`: bildirim gönderen Edge Function. Gizli anahtar repoda **yok**; `PUSH_SECRET` ortam değişkeninden okunur.

## Yeni bir veritabanı değişikliği nasıl yapılır

1. `migrations/` içine yeni dosya: `YYYYMMDDHHMMSS_kisa_ad.sql`.
2. Önce **test** projesine uygula (Supabase MCP `apply_migration`, proje `zjryxujdneliabzkzvbv`), test adresinde dene.
3. Çalışıyorsa ve Deniz "pushla" dediyse aynı dosyayı **canlı** projeye uygula (`ufvgktwbnwuuckmyyrib`), sonra `promote.py`.
4. Canlıda değişiklik yine **sadece eklemeli** olur (sütun/tablo silme, ad değiştirme yok): telefonlarda eski sürüm açık kalabilir.

## Projeye özel ayarlar (repoda tutulmaz)

Her projede `private.config` tablosunda dört satır olmalı: `fn_url` (o projenin `/functions/v1/push` adresi), `secret` (Edge Function'daki gizli anahtarla aynı), `vapid_pub`, `vapid_priv` (bildirim anahtar çifti; `vapid_pub` `app.js`'teki `VAPID_PUB` ile aynı). Test ve canlının anahtarları farklıdır.

Not: canlıdaki `push` fonksiyonu bu dosyanın eski hâliyle (anahtar kodun içinde) çalışıyor. Canlıya bu dosyayı yeniden yüklemeden önce canlı projede `PUSH_SECRET` adlı Edge Function secret'ı `private.config`'teki `secret` ile aynı değerle ayarlanmalı, yoksa bildirimler durur.

## Test kullanıcıları

Test projesinde iki hesap var: `deniz@buddhahome.test` ve `ozge@buddhahome.test` (şifreler proje sohbetinde). Kayıt, 2 üyeden sonra kapalı.
