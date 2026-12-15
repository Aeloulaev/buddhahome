## Çalışma kuralları (herkes için, insan ya da yapay zekâ)

1. **İşe başlamadan önce depodan son hali al.** Bu depoda birden fazla kişi çalışıyor. Her işten önce `git pull origin main` çalıştır (ya da GitHub Desktop'ta "Fetch/Pull"). Kendi dalında çalışıyorsan ana daldaki yenilikleri de dalına al.
2. **Önce test, sonra canlı.** Her değişiklik önce test adresine (`test/` klasörü, https://aeloulaev.github.io/buddhahome/test/) gider. Canlıya yalnızca Deniz "pushla" dediğinde, söylediği değişiklikler geçer.
3. **Ana dala (main) doğrudan yazılmaz.** Değişiklik ayrı bir dalda yapılır ve Pull Request ile gelir.
4. **Veri kaybı ya da uygulamanın açılmaması riski varsa önce haber ver.** Geriye uyumlu ilerle; canlı veritabanı şeması sadece eklemeyle değişir.
5. **Sürüm:** her küçük güncellemede patch +1 (0.1.6 → 0.1.7). Ana sürümleri Deniz belirler.

## Agent skills

### Issue tracker

Issues are tracked in GitHub Issues (Aeloulaev/buddhahome) via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default five-label vocabulary (needs-triage, needs-info, ready-for-agent, ready-for-human, wontfix). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` + `docs/adr/` at the repo root. See `docs/agents/domain.md`.
