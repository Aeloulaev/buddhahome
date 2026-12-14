"""Copy the test/ app to the live root. Usage: python3 tools/promote.py 0.1.1"""
import re, sys, shutil, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
t = root / 'test'
ver = sys.argv[1]
# Canlı Supabase projesi (evimiz, ufvgktwbnwuuckmyyrib). Bunlar gizli değil; tarayıcıya zaten gidiyorlar.
LIVE = {
    'SB_URL': 'https://ufvgktwbnwuuckmyyrib.supabase.co',
    'SB_KEY': 'sb_publishable_nJA_HbTQNMyEl1eV2yjSQA__nWhROtm',
    'VAPID_PUB': 'BAn0XGtFtdaZQobit-vqqHgjJCuvEDPe5kKn52hcsr_-mB_72JKLzNLKiErghudolyrVmOQ6GqW_7_1IHo0D5nI',
}
h = (t / 'index.html').read_text()
h = re.sub(r'<div class="testbar">.*?</div>\n', '', h, flags=re.S)
h = h.replace('Buddhahome Test', 'Buddhahome').replace('../', '')
h = re.sub(r'src="app\.js\?v=[^"]*"', f'src="app.js?v={ver}"', h)
(root / 'index.html').write_text(h)
a = (t / 'app.js').read_text()
a = re.sub(r"const VERSION = '[^']*';", f"const VERSION = '{ver}';", a)
# test/app.js test veritabanına bağlı; canlıya giderken canlı veritabanının adresi ve anahtarları konur.
for name, val in LIVE.items():
    a, n = re.subn(rf"const {name} = '[^']*';", f"const {name} = '{val}';", a)
    if n != 1: sys.exit(f'HATA: test/app.js içinde {name} bulunamadı, canlıya alınmadı.')
a = re.sub(r"^// TEST veritabanı.*\n", '', a, flags=re.M)
(root / 'app.js').write_text(a)
w = (t / 'sw.js').read_text().replace('../', '')
w = re.sub(r"const CACHE = '[^']*';", f"const CACHE = 'buddhahome-{ver}';", w)
w = w.replace("k.startsWith('evimiz-test-') && k !== CACHE", "!k.startsWith('evimiz-test-') && k !== CACHE")
w = w.replace("'./manifest.webmanifest', './purify.min.js'", "'./manifest.webmanifest', './purify.min.js', './supabase.js', './icon-192.png', './icon-512.png', './apple-touch-icon.png'")
(root / 'sw.js').write_text(w)
m = (t / 'manifest.webmanifest').read_text().replace('Buddhahome Test', 'Buddhahome').replace('../', '')
(root / 'manifest.webmanifest').write_text(m)
shutil.copy(t / 'purify.min.js', root / 'purify.min.js')
for png in t.glob('*.png'):
    shutil.copy(png, root / png.name)
print('promoted', ver)
