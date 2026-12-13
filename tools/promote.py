"""Copy the test/ app to the live root. Usage: python3 tools/promote.py 0.1.1"""
import re, sys, shutil, pathlib
root = pathlib.Path(__file__).resolve().parent.parent
t = root / 'test'
ver = sys.argv[1]
h = (t / 'index.html').read_text()
h = re.sub(r'<div class="testbar">.*?</div>\n', '', h, flags=re.S)
h = h.replace('Buddhahome Test', 'Buddhahome').replace('../', '')
h = re.sub(r'src="app\.js\?v=[^"]*"', f'src="app.js?v={ver}"', h)
(root / 'index.html').write_text(h)
a = (t / 'app.js').read_text()
a = re.sub(r"const VERSION = '[^']*';", f"const VERSION = '{ver}';", a)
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
