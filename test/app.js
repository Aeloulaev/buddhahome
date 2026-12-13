{
const VERSION = '0.1.4-test1';
const SB_URL = 'https://ufvgktwbnwuuckmyyrib.supabase.co';
const SB_KEY = 'sb_publishable_nJA_HbTQNMyEl1eV2yjSQA__nWhROtm';
const VAPID_PUB = 'BAn0XGtFtdaZQobit-vqqHgjJCuvEDPe5kKn52hcsr_-mB_72JKLzNLKiErghudolyrVmOQ6GqW_7_1IHo0D5nI';

const sb = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true } });

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pad = n => String(n).padStart(2, '0');
const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
const parseD = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
const GUN = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const tl0 = n => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 0 }).format(Math.round(+n || 0));
const tl = n => new Intl.NumberFormat('tr-TR', { style: 'currency', currency: 'TRY', maximumFractionDigits: 2 }).format(+n || 0);
const trDate = s => { const d = parseD(s); return d.getDate() + ' ' + AY[d.getMonth()] + ' ' + ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'][d.getDay()]; };
const ts = s => s ? new Date(s).getTime() : 0;
const ls = { get(k, d) { try { const v = localStorage.getItem('evimiz.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }, set(k, v) { try { localStorage.setItem('evimiz.' + k, JSON.stringify(v)); } catch (e) {} } };
$('ver').textContent = 'v' + VERSION; $('ver2').textContent = VERSION;

const S = { me: null, members: {}, events: [], tasks: [], shop: [], shop_lists: [], notes: [], tx: [], ready: false };
const CATS_OUT = ['Market', 'Faturalar', 'Kira', 'Ulaşım', 'Sağlık', 'Çocuk', 'Eğlence', 'Giyim', 'Yemek', 'Diğer'];
const CATS_IN = ['Maaş', 'Ek gelir', 'Diğer'];

/* ---------- service worker ---------- */
let swReg = null;
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(r => { swReg = r; refreshPushState(); }).catch(e => console.error(e));
  let reloaded = false; const hadCtrl = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtrl && !reloaded) { reloaded = true; location.reload(); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && swReg) swReg.update().catch(() => {}); });
}

/* ---------- toast ---------- */
let tt;
function toast(msg) { const t = $('toast'); t.textContent = msg; t.style.display = 'block'; clearTimeout(tt); tt = setTimeout(() => t.style.display = 'none', 5000); }
let actx;
function beep() { try { actx = actx || new AudioContext(); const o = actx.createOscillator(), g = actx.createGain(); o.frequency.value = 880; g.gain.setValueAtTime(.2, actx.currentTime); g.gain.exponentialRampToValueAtTime(.001, actx.currentTime + .5); o.connect(g).connect(actx.destination); o.start(); o.stop(actx.currentTime + .5); } catch (e) {} }

/* ---------- login ---------- */
let signUp = false;
function setMode(up) {
  signUp = up; $('lgH').textContent = up ? 'Kayıt ol' : 'Giriş yap'; $('lgB').textContent = up ? 'Kayıt ol' : 'Giriş yap';
  $('lgNameBox').hidden = !up; $('lgName').required = up; $('lgP').autocomplete = up ? 'new-password' : 'current-password';
  $('lgSw').textContent = up ? 'Zaten hesabın var mı? Giriş yap' : 'Hesabın yok mu? Kayıt ol'; $('lgMsg').textContent = '';
}
$('lgSw').onclick = () => setMode(!signUp);
$('lgF').onsubmit = async e => {
  e.preventDefault(); const email = $('lgE').value.trim(), password = $('lgP').value; $('lgB').disabled = true; $('lgMsg').className = 'msg'; $('lgMsg').textContent = 'Bekle…';
  try {
    if (signUp) {
      const { data, error } = await sb.auth.signUp({ email, password, options: { data: { name: $('lgName').value.trim() }, emailRedirectTo: location.origin + location.pathname } });
      if (error) throw error;
      if (!data.session) { setMode(false); $('lgMsg').textContent = 'Kayıt tamam. E-postana gelen onay bağlantısına tıkla, sonra buradan giriş yap.'; }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
  } catch (err) {
    $('lgMsg').className = 'msg err';
    const m = String(err.message || err);
    $('lgMsg').textContent = /Invalid login/i.test(m) ? 'E-posta ya da şifre yanlış.' : /not confirmed/i.test(m) ? 'Önce e-postandaki onay bağlantısına tıkla.' : /already registered/i.test(m) ? 'Bu e-posta zaten kayıtlı, giriş yap.' : /Password should/i.test(m) ? 'Şifre en az 6 karakter olmalı.' : 'Olmadı: ' + m;
  } finally { $('lgB').disabled = false; }
};
$('logout').onclick = async () => { $('setDlg').close(); await sb.auth.signOut(); location.reload(); };

/* ---------- names ---------- */
function nameOf(id) { if (!id) return 'Biri'; if (id === 'ortak') return 'Ortak'; const m = S.members[id]; return (m && m.name) || (id === S.me ? 'Ben' : 'Eşim'); }
function partner() { return Object.keys(S.members).find(k => k !== S.me) || null; }
function whoOpts(sel, withShared) { const opts = []; if (withShared) opts.push(['ortak', 'Ortak (ikimiz)']); if (S.me) opts.push([S.me, nameOf(S.me) + ' (ben)']); const p = partner(); if (p) opts.push([p, nameOf(p)]); sel.innerHTML = opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join(''); }
function whoKeep(sel, sh, def) { const v = sel.value; whoOpts(sel, sh); sel.value = v && [...sel.options].some(o => o.value === v) ? v : def || ''; }

/* ---------- nav ---------- */
const ICON = {
  takvim: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  gorevler: '<path d="M4 12l5 5L20 6"/>',
  alisveris: '<path d="M5 7h14l-1.5 12h-11z"/><path d="M9 7a3 3 0 016 0"/>',
  butce: '<rect x="3" y="6" width="18" height="13" rx="3"/><path d="M16 12h2"/>',
  notlar: '<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h5"/>'
};
const VIEWS = [['takvim', 'Takvim'], ['gorevler', 'Görevler'], ['alisveris', 'Alışveriş'], ['butce', 'Bütçe'], ['notlar', 'Notlar']];
$('nav').innerHTML = VIEWS.map(([k, l]) => `<a href="#${k}" data-v="${k}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>${l}<span class="badge" hidden></span></a>`).join('');
function route() {
  const v = (location.hash || '#takvim').slice(1); const ok = VIEWS.some(x => x[0] === v) ? v : 'takvim';
  VIEWS.forEach(([k]) => { $('v-' + k).hidden = k !== ok; const a = $('nav').querySelector(`[data-v="${k}"]`); if (k === ok) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  if (ok === 'gorevler') markTasksSeen();
}
addEventListener('hashchange', route);

/* ---------- data helpers ---------- */
function fail(e) { console.error(e); toast('Kaydedilemedi: ' + (e.message || 'bağlantını kontrol et')); }
async function ins(t, row) { const { error } = await sb.from(t).insert(row); if (error) fail(error); else await reload(t); return !error; }
async function upd(t, id, row) { const { error } = await sb.from(t).update(row).eq('id', id); if (error) fail(error); else await reload(t); }
async function del(t, id) { const { error } = await sb.from(t).delete().eq('id', id); if (error) fail(error); else await reload(t); }
const TABLES = { events: 'date', tasks: 'created_at', shop: 'created_at', shop_lists: 'sort', tx: 'date', notes: 'updated_at' };
async function reload(t) {
  if (t === 'members') { const { data } = await sb.from('members').select('*'); if (data) { S.members = Object.fromEntries(data.map(m => [m.id, m])); const mp = S.members[S.me]?.prefs; if (mp && !$('setDlg').open) { applyPrefs(mp); ls.set('prefs', mp); } } }
  else { const { data, error } = await sb.from(t).select('*').order(TABLES[t], { ascending: false }).limit(2000); if (error) { console.error(error); return; } const prev = S[t]; S[t] = data; if (t === 'tasks') checkNewTasks(prev, data); }
  renderAll();
}

/* ---------- calendar ---------- */
let calM = new Date(); calM.setDate(1); let selDay = ymd(new Date());
function evsOn(day) { return S.events.filter(e => e.date === day).sort((a, b) => (a.time || '').localeCompare(b.time || '')); }
function evLi(e, showDate) { const w = e.who === 'ortak' ? '<span class="pill o">Ortak</span>' : `<span class="pill">${esc(nameOf(e.who))}</span>`; return `<li><div class="t"><b>${esc(e.title)}</b><div class="s">${showDate ? esc(trDate(e.date)) + ' · ' : ''}${e.time ? esc(e.time) : 'Tüm gün'}${e.note ? ' · ' + esc(e.note) : ''}</div></div>${w}<button class="icon" data-ed="${esc(e.id)}" aria-label="Düzenle">✎</button></li>`; }
function renderCal() {
  $('mon').textContent = AY[calM.getMonth()] + ' ' + calM.getFullYear();
  const start = new Date(calM); start.setDate(1 - ((calM.getDay() + 6) % 7));
  const today = ymd(new Date()); let h = GUN.map(g => `<div class="h">${g}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i); const k = ymd(d); const ev = evsOn(k);
    h += `<button data-d="${k}" class="${d.getMonth() !== calM.getMonth() ? 'x ' : ''}${k === today ? 'today ' : ''}${k === selDay ? 'sel' : ''}" aria-label="${esc(trDate(k))}, ${ev.length} etkinlik">${d.getDate()}<span class="dots">${ev.slice(0, 3).map(e => `<i class="${e.who === 'ortak' ? '' : 'p'}"></i>`).join('')}</span></button>`;
  }
  $('cal').innerHTML = h;
  $('dayT').textContent = trDate(selDay);
  const de = evsOn(selDay); $('dayL').innerHTML = de.length ? de.map(e => evLi(e)).join('') : '<li class="empty">Bu gün için etkinlik yok.</li>';
  const up = S.events.filter(e => e.date >= today).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(0, 8);
  $('upL').innerHTML = up.length ? up.map(e => evLi(e, true)).join('') : '<li class="empty">Yaklaşan etkinlik yok.</li>';
}
$('cal').onclick = e => { const b = e.target.closest('[data-d]'); if (!b) return; selDay = b.dataset.d; const d = parseD(selDay); if (d.getMonth() !== calM.getMonth()) calM = new Date(d.getFullYear(), d.getMonth(), 1); renderCal(); };
$('pm').onclick = () => { calM.setMonth(calM.getMonth() - 1); renderCal(); };
$('nm').onclick = () => { calM.setMonth(calM.getMonth() + 1); renderCal(); };
$('tod').onclick = () => { calM = new Date(); calM.setDate(1); selDay = ymd(new Date()); renderCal(); };
let evEdit = null;
function openEv(e) { evEdit = e ? e.id : null; $('evH').textContent = e ? 'Etkinliği düzenle' : 'Yeni etkinlik'; whoOpts($('evW'), true); $('evT').value = e?.title || ''; $('evD').value = e?.date || selDay; $('evTm').value = e?.time || ''; $('evW').value = e?.who || 'ortak'; $('evR').value = String(e?.remind ?? 60); $('evN').value = e?.note || ''; $('evDel').hidden = !e; $('evDlg').showModal(); }
$('evAdd').onclick = () => openEv(null);
document.addEventListener('click', e => { const b = e.target.closest('[data-ed]'); if (b) openEv(S.events.find(x => x.id === b.dataset.ed)); });
$('evX').onclick = () => $('evDlg').close();
function remindAt(date, time, remind) {
  if (remind < 0) return null; const t = parseD(date);
  if (time) { const [h, m] = time.split(':').map(Number); t.setHours(h, m); } else t.setHours(9, 0);
  return new Date(t.getTime() - remind * 60000).toISOString();
}
$('evF').onsubmit = async ev => {
  ev.preventDefault();
  const d = { title: $('evT').value.trim(), date: $('evD').value, time: $('evTm').value, who: $('evW').value, remind: Number($('evR').value), note: $('evN').value.trim() };
  if (!d.title || !d.date) return;
  d.remind_at = remindAt(d.date, d.time, d.remind); d.reminded = d.remind_at ? new Date(d.remind_at) < new Date(Date.now() - 60000) : false;
  $('evDlg').close(); selDay = d.date;
  if (evEdit) await upd('events', evEdit, d); else await ins('events', d);
  toast('Etkinlik kaydedildi');
};
$('evDel').onclick = async () => { if (!evEdit) return; $('evDlg').close(); await del('events', evEdit); toast('Etkinlik silindi'); };

/* ---------- tasks ---------- */
let tkF = 'bana';
$('tkSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; tkF = b.dataset.f; [...$('tkSeg').children].forEach(x => x.classList.toggle('on', x === b)); renderTasks(); };
const seenTasks = () => ls.get('seenTasks', []);
function markTasksSeen() { ls.set('seenTasks', S.tasks.filter(t => t.to_user === S.me).map(t => t.id).slice(0, 500)); if (S.ready) renderTasks(); }
function checkNewTasks(prev, next) {
  if (!S.ready) return; const old = new Set(prev.map(t => t.id));
  next.filter(t => !old.has(t.id) && t.to_user === S.me && t.from_user !== S.me && !t.done).forEach(t => { toast(nameOf(t.from_user) + ' sana görev gönderdi: ' + t.text); beep(); });
}
function renderTasks() {
  whoKeep($('tkTo'), false, partner() || S.me);
  let l = S.tasks.slice(); if (tkF === 'bana') l = l.filter(t => t.to_user === S.me); if (tkF === 'benden') l = l.filter(t => t.from_user === S.me);
  l.sort((a, b) => (a.done - b.done) || (ts(b.created_at) - ts(a.created_at)));
  $('tkL').innerHTML = l.length ? l.map(t => `<li class="${t.done ? 'done' : ''}"><input type="checkbox" class="chk" data-tk="${esc(t.id)}" ${t.done ? 'checked' : ''} aria-label="Tamamlandı"><div class="t"><span>${esc(t.text)}</span><div class="s">${esc(nameOf(t.from_user))} → ${esc(nameOf(t.to_user))}${t.due ? ' · son gün ' + esc(trDate(t.due)) : ''}${t.done ? ' · tamamlandı' : ''}</div></div><button class="icon" data-tkdel="${esc(t.id)}" aria-label="Sil">✕</button></li>`).join('') : '<li class="empty">Burada görev yok.</li>';
  const seen = seenTasks(); const open = S.tasks.filter(t => t.to_user === S.me && !t.done && !seen.includes(t.id)).length;
  const b = $('nav').querySelector('[data-v="gorevler"] .badge'); b.hidden = !open; b.textContent = open;
  if (navigator.setAppBadge) { (open ? navigator.setAppBadge(open) : navigator.clearAppBadge()).catch(() => {}); }
}
$('tkF').onsubmit = async e => {
  e.preventDefault(); const text = $('tkT').value.trim(); if (!text) return; const to = $('tkTo').value || S.me;
  $('tkT').value = ''; const ok = await ins('tasks', { text, to_user: to, due: $('tkD').value || null }); $('tkD').value = '';
  if (ok) toast(to === S.me ? 'Görev eklendi' : 'Görev ' + nameOf(to) + ' kişisine gönderildi');
};
$('tkL').onchange = e => { const c = e.target.closest('[data-tk]'); if (c) upd('tasks', c.dataset.tk, { done: c.checked }); };
$('tkL').onclick = e => { const b = e.target.closest('[data-tkdel]'); if (b) del('tasks', b.dataset.tkdel); };

/* ---------- shopping ---------- */
let curList = ls.get('curList', null);
const lists = () => S.shop_lists.slice().sort((a, b) => (a.sort - b.sort) || (ts(a.created_at) - ts(b.created_at)));
const firstList = () => lists()[0]?.id || null;
const listOf = s => s.list_id || firstList();
function renderShop() {
  const L = lists(); if (!L.some(l => l.id === curList)) curList = L[0]?.id || null;
  const cnt = id => S.shop.filter(s => !s.done && listOf(s) === id).length;
  $('slTabs').innerHTML = L.map(l => { const n = cnt(l.id); return `<button role="tab" aria-selected="${l.id === curList}" class="${l.id === curList ? 'on' : ''}" data-sl="${esc(l.id)}">${esc(l.name)}${n ? `<span class="n">${n}</span>` : ''}</button>`; }).join('') + '<button class="add" id="slAdd">+ Yeni liste</button>';
  const cur = L.find(l => l.id === curList); $('slName').textContent = cur ? cur.name : 'Liste yok'; $('slEdit').hidden = !cur; $('shF').hidden = !cur;
  const l = S.shop.filter(s => listOf(s) === curList).sort((a, b) => (a.done - b.done) || (ts(b.created_at) - ts(a.created_at)));
  $('shL').innerHTML = !cur ? '<li class="empty">Önce “+ Yeni liste” ile bir liste oluştur.</li>' : l.length ? l.map(s => `<li class="${s.done ? 'done' : ''}"><input type="checkbox" class="chk" data-sh="${esc(s.id)}" ${s.done ? 'checked' : ''} aria-label="Alındı"><div class="t"><button type="button" class="itn" data-it="${esc(s.id)}">${esc(s.name)}</button>${s.qty ? ` <span class="pill">${esc(s.qty)}</span>` : ''}<div class="s">${esc(nameOf(s.by))} ekledi${s.note ? ' · ' + esc(s.note) : ''}</div></div><button type="button" class="lk${(s.links || []).length ? ' has' : ''}" data-it="${esc(s.id)}" aria-label="Linkler (${(s.links || []).length})"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1"/><path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/></svg>${(s.links || []).length || ''}</button><button class="icon" data-shdel="${esc(s.id)}" aria-label="Sil">✕</button></li>`).join('') : '<li class="empty">Bu liste boş. Eksik olanı yukarıya yaz.</li>';
  $('shClr').hidden = !l.some(s => s.done);
  const n = S.shop.filter(s => !s.done).length; const b = $('nav').querySelector('[data-v="alisveris"] .badge'); b.hidden = !n; b.textContent = n;
}
$('slTabs').onclick = e => {
  if (e.target.closest('#slAdd')) { openList(null); return; }
  const b = e.target.closest('[data-sl]'); if (!b) return; curList = b.dataset.sl; ls.set('curList', curList); renderShop();
};
let slEdit = null;
function openList(l) { slEdit = l ? l.id : null; $('slH').textContent = l ? 'Listeyi düzenle' : 'Yeni liste'; $('slN').value = l?.name || ''; $('slDel').hidden = !l; $('slWarn').hidden = !l; $('slDlg').showModal(); }
$('slEdit').onclick = () => openList(S.shop_lists.find(l => l.id === curList));
$('slX').onclick = () => $('slDlg').close();
$('slF').onsubmit = async e => {
  e.preventDefault(); const name = $('slN').value.trim(); if (!name) return; $('slDlg').close();
  if (slEdit) { await upd('shop_lists', slEdit, { name }); return; }
  const sort = Math.max(-1, ...S.shop_lists.map(l => l.sort)) + 1;
  const { data, error } = await sb.from('shop_lists').insert({ name, sort }).select().single();
  if (error) { fail(error); return; } curList = data.id; ls.set('curList', curList); await reload('shop_lists'); toast('“' + name + '” listesi oluşturuldu');
};
$('slDel').onclick = async () => {
  if (!slEdit) return; const id = slEdit; $('slDlg').close();
  const wasFirst = id === firstList();
  if (wasFirst) { const ids = S.shop.filter(s => !s.list_id).map(s => s.id); if (ids.length) await sb.from('shop').delete().in('id', ids); }
  await del('shop_lists', id); await reload('shop'); toast('Liste silindi');
};
$('shF').onsubmit = async e => { e.preventDefault(); const name = $('shN').value.trim(); if (!name || !curList) return; const qty = $('shQ').value.trim(); $('shN').value = ''; $('shQ').value = ''; $('shN').focus(); await ins('shop', { name, qty, list_id: curList }); };
$('shL').onchange = e => { const c = e.target.closest('[data-sh]'); if (c) upd('shop', c.dataset.sh, { done: c.checked }); };
$('shL').onclick = e => { const it = e.target.closest('[data-it]'); if (it) { openItem(S.shop.find(x => x.id === it.dataset.it)); return; } const b = e.target.closest('[data-shdel]'); if (b) del('shop', b.dataset.shdel); };
/* item details: note + links */
let itEdit = null, itLinks = [];
function normUrl(u) { u = u.trim(); if (!u) return null; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; try { const x = new URL(u); return /^https?:$/.test(x.protocol) ? x.href : null; } catch (e) { return null; } }
function hostOf(u) { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } }
function renderItLinks() {
  $('itLinks').innerHTML = itLinks.length ? itLinks.map((l, i) => `<div class="linkrow"><a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer">${esc(l.label || hostOf(l.url))}</a><button type="button" class="icon" data-ldel="${i}" aria-label="Linki sil">✕</button></div>`).join('') : '<p class="empty">Henüz link yok. Aşağıya yapıştırıp “Ekle”ye bas.</p>';
}
function openItem(it) { if (!it) return; itEdit = it.id; $('itN').value = it.name; $('itQ').value = it.qty || ''; $('itNote').value = it.note || ''; itLinks = (it.links || []).map(l => ({ url: String(l.url || ''), label: String(l.label || '') })).filter(l => /^https?:/i.test(l.url)); $('itU').value = ''; $('itL').value = ''; renderItLinks(); $('itDlg').showModal(); }
$('itLinks').onclick = e => { const b = e.target.closest('[data-ldel]'); if (b) { itLinks.splice(+b.dataset.ldel, 1); renderItLinks(); } };
function addLinkFromInputs() { const u = normUrl($('itU').value); if (!u) { if ($('itU').value.trim()) toast('Bu bir link gibi görünmüyor'); return false; } itLinks.push({ url: u, label: $('itL').value.trim() }); $('itU').value = ''; $('itL').value = ''; renderItLinks(); return true; }
$('itAddL').onclick = addLinkFromInputs;
$('itU').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addLinkFromInputs(); } };
$('itX').onclick = () => $('itDlg').close();
$('itF').onsubmit = async e => { e.preventDefault(); if ($('itU').value.trim()) addLinkFromInputs(); const name = $('itN').value.trim(); if (!name) return; $('itDlg').close(); await upd('shop', itEdit, { name, qty: $('itQ').value.trim(), note: $('itNote').value.trim(), links: itLinks }); toast('Ürün kaydedildi'); };
$('shClr').onclick = async () => { const ids = S.shop.filter(s => s.done && listOf(s) === curList).map(s => s.id); if (!ids.length) return; const { error } = await sb.from('shop').delete().in('id', ids); if (error) fail(error); else reload('shop'); };

/* ---------- budget ---------- */
let bM = new Date(); bM.setDate(1); let txKind = 'gider';
function setCats() { const c = txKind === 'gider' ? CATS_OUT : CATS_IN; $('txC').innerHTML = c.map(x => `<option>${esc(x)}</option>`).join(''); }
$('txK').onclick = e => { const b = e.target.closest('button'); if (!b) return; txKind = b.dataset.k; [...$('txK').children].forEach(x => x.classList.toggle('on', x === b)); setCats(); };
setCats(); $('txD').value = ymd(new Date());
function renderBudget() {
  const pre = bM.getFullYear() + '-' + pad(bM.getMonth() + 1); $('bmon').textContent = AY[bM.getMonth()] + ' ' + bM.getFullYear();
  const l = S.tx.filter(t => (t.date || '').startsWith(pre)).sort((a, b) => b.date.localeCompare(a.date) || (ts(b.created_at) - ts(a.created_at)));
  const inn = l.filter(t => t.kind === 'gelir').reduce((s, t) => s + (+t.amount || 0), 0), out = l.filter(t => t.kind === 'gider').reduce((s, t) => s + (+t.amount || 0), 0);
  $('sIn').textContent = tl0(inn); $('sOut').textContent = tl0(out); $('sNet').textContent = tl0(inn - out); $('sNet').className = inn - out < 0 ? 'minus' : 'plus';
  const by = {}; l.filter(t => t.kind === 'gider').forEach(t => by[t.cat] = (by[t.cat] || 0) + (+t.amount || 0)); const ks = Object.entries(by).sort((a, b) => b[1] - a[1]); const mx = ks[0]?.[1] || 1;
  $('bars').innerHTML = ks.length ? ks.map(([k, v]) => `<div class="bar"><span>${esc(k)}</span><span class="f" style="width:${Math.max(2, v / mx * 100)}%"></span><span>${esc(tl(v))}</span></div>`).join('') : '<p class="empty">Bu ay gider yok.</p>';
  $('txL').innerHTML = l.length ? l.map(t => `<li><div class="t"><b>${esc(t.cat)}</b>${t.note ? ' · ' + esc(t.note) : ''}<div class="s">${esc(trDate(t.date))} · ${esc(nameOf(t.by))}</div></div><span class="${t.kind === 'gelir' ? 'plus' : 'minus'}">${t.kind === 'gelir' ? '+' : '−'}${esc(tl(t.amount))}</span><button class="icon" data-txdel="${esc(t.id)}" aria-label="Sil">✕</button></li>`).join('') : '<li class="empty">Bu ay kayıt yok.</li>';
}
$('bpm').onclick = () => { bM.setMonth(bM.getMonth() - 1); renderBudget(); };
$('bnm').onclick = () => { bM.setMonth(bM.getMonth() + 1); renderBudget(); };
$('txF').onsubmit = async e => {
  e.preventDefault(); const amount = Math.round(parseFloat(String($('txA').value).replace(',', '.')) * 100) / 100; if (!(amount > 0)) return;
  const d = { kind: txKind, amount, cat: $('txC').value, date: $('txD').value || ymd(new Date()), note: $('txN').value.trim() };
  $('txA').value = ''; $('txN').value = ''; if (await ins('tx', d)) toast('Kaydedildi: ' + tl(amount));
};
$('txL').onclick = e => { const b = e.target.closest('[data-txdel]'); if (b) del('tx', b.dataset.txdel); };

/* ---------- budget accordion + monthly reports ---------- */
let rY = new Date().getFullYear();
function setAcc(which) {
  const b = which === 'b'; $('accBh').setAttribute('aria-expanded', b); $('accBb').hidden = !b; $('accRh').setAttribute('aria-expanded', !b); $('accRb').hidden = b; ls.set('acc', which);
  if (!b) renderReports();
}
$('accBh').onclick = () => setAcc($('accBb').hidden ? 'b' : 'r');
$('accRh').onclick = () => setAcc($('accRb').hidden ? 'r' : 'b');
setAcc(ls.get('acc', 'b') === 'r' ? 'r' : 'b');
$('rpy').onclick = () => { rY--; renderReports(); };
$('rny').onclick = () => { rY++; renderReports(); };
function renderReports() {
  if ($('accRb').hidden) return;
  $('ryear').textContent = rY;
  const yl = S.tx.filter(t => (t.date || '').startsWith(rY + '-'));
  const sum = (l, k) => l.filter(t => t.kind === k).reduce((a, t) => a + (+t.amount || 0), 0);
  const yin = sum(yl, 'gelir'), yout = sum(yl, 'gider');
  $('yIn').textContent = tl0(yin); $('yOut').textContent = tl0(yout); $('yNet').textContent = tl0(yin - yout); $('yNet').className = yin - yout < 0 ? 'minus' : 'plus';
  const months = [];
  for (let m = 11; m >= 0; m--) { const pre = rY + '-' + pad(m + 1); const l = yl.filter(t => t.date.startsWith(pre)); if (l.length) months.push({ m, l, i: sum(l, 'gelir'), o: sum(l, 'gider') }); }
  $('yAvg').textContent = months.length ? `${months.length} ayda kayıt var · aylık ortalama gider ${tl(yout / months.length)}` : '';
  const mx = Math.max(1, ...months.map(x => Math.max(x.i, x.o)));
  const openM = new Set([...$('rpL').querySelectorAll('details[open]')].map(d => d.dataset.m));
  $('rpL').innerHTML = months.length ? months.map(x => {
    const by = {}; x.l.filter(t => t.kind === 'gider').forEach(t => by[t.cat] = (by[t.cat] || 0) + (+t.amount || 0));
    const ks = Object.entries(by).sort((a, b) => b[1] - a[1]); const cm = ks[0]?.[1] || 1;
    const inc = {}; x.l.filter(t => t.kind === 'gelir').forEach(t => inc[t.cat] = (inc[t.cat] || 0) + (+t.amount || 0));
    return `<details class="mrow" data-m="${rY}-${x.m}" ${openM.has(rY + '-' + x.m) ? 'open' : ''}><summary><span class="mn">${AY[x.m]}</span><span class="mb" aria-hidden="true"><span class="i" style="width:${Math.max(1, x.i / mx * 100)}%"></span><span class="o" style="width:${Math.max(1, x.o / mx * 100)}%"></span></span><span class="mt"><span class="plus">+${esc(tl(x.i))}</span><br><span class="minus">−${esc(tl(x.o))}</span><br><b class="${x.i - x.o < 0 ? 'minus' : 'plus'}">${esc(tl(x.i - x.o))}</b></span></summary>
      <div class="det">${ks.length ? '<h3 style="margin-top:0">Giderler</h3>' + ks.map(([k, v]) => `<div class="bar"><span>${esc(k)}</span><span class="f" style="width:${Math.max(2, v / cm * 100)}%"></span><span>${esc(tl(v))}</span></div>`).join('') : '<p class="empty">Bu ay gider yok.</p>'}
      ${Object.keys(inc).length ? '<h3>Gelirler</h3>' + Object.entries(inc).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<div class="bar"><span>${esc(k)}</span><span class="f" style="width:${Math.max(2, v / Math.max(1, x.i) * 100)}%;background:var(--ok)"></span><span>${esc(tl(v))}</span></div>`).join('') : ''}
      <p class="msg">${x.l.length} kayıt · <button type="button" class="link" data-gom="${x.m}">Bu ayın hareketlerini aç</button></p></div></details>`;
  }).join('') : '<p class="empty">Bu yıl için kayıt yok.</p>';
}
$('rpL').onclick = e => { const b = e.target.closest('[data-gom]'); if (!b) return; bM = new Date(rY, +b.dataset.gom, 1); renderBudget(); setAcc('b'); $('accB').scrollIntoView({ behavior: 'smooth' }); };

/* ---------- notes (rich) ---------- */
const PURIFY = { ALLOWED_TAGS: ['h1', 'h2', 'h3', 'p', 'div', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'img', 'span', 'a'], ALLOWED_ATTR: ['class', 'data-c', 'src', 'alt', 'href'], ALLOWED_URI_REGEXP: /^(?:https?:|data:image\/(?:png|jpeg|webp);)/i };
const clean = h => window.DOMPurify ? DOMPurify.sanitize(h || '', PURIFY) : esc(h || '');
const textOf = n => { if (n.html) { const h = clean(n.html).replace(/<\/(h1|h2|h3|p|div|li|tr|table|ul|ol)>|<br\s*\/?>/gi, '$&\n').replace(/<\/(td|th)>/gi, '$& '); const d = new DOMParser().parseFromString(h, 'text/html'); return (d.body.textContent || '').replace(/\n{3,}/g, '\n\n').trim(); } return n.body || ''; };
const plainToHtml = t => (t || '').split('\n').map(l => `<p>${esc(l) || '<br>'}</p>`).join('');
let ntEdit = null, ntPinned = false, ntTimer = null, ntDirty = false, ntQ = '';
function renderNotes() {
  const q = ntQ.toLocaleLowerCase('tr');
  const l = S.notes.filter(n => !q || ((n.title || '') + ' ' + textOf(n)).toLocaleLowerCase('tr').includes(q)).sort((a, b) => (b.pinned - a.pinned) || (ts(b.updated_at) - ts(a.updated_at)));
  $('ntL').innerHTML = l.length ? l.map(n => { const img = n.html && /<img[^>]+src="(data:image\/[^"]+)"/.exec(clean(n.html)); return `<button class="note" data-nt="${esc(n.id)}">${n.pinned ? '<span class="pin">Sabit</span>' : ''}<b>${esc(n.title || 'Başlıksız')}</b><p>${esc(textOf(n).slice(0, 300))}</p>${img ? `<img class="thumb" alt="" src="${esc(img[1])}">` : ''}<span class="s" style="font-size:12px;color:var(--mut)">${esc(nameOf(n.by))} · ${esc(new Date(n.updated_at).toLocaleDateString('tr-TR'))}</span></button>`; }).join('') : `<p class="empty">${q ? 'Aramaya uyan not yok.' : 'Henüz not yok.'}</p>`;
}
$('ntQ').oninput = e => { ntQ = e.target.value.trim(); renderNotes(); };
function setPin(v) { ntPinned = v; $('ntPin').textContent = v ? 'Sabitlendi' : 'Sabitle'; $('ntPin').setAttribute('aria-pressed', v); $('ntPin').classList.toggle('on', v); }
function openNote(n) {
  ntEdit = n ? n.id : null; ntDirty = false; $('ntT').value = n?.title || ''; setPin(!!n?.pinned);
  $('ed').innerHTML = n ? (n.html ? clean(n.html) : plainToHtml(n.body)) : ''; $('ntDel').hidden = !n; $('ntSt').textContent = '';
  $('ntDlg').showModal(); if (!n) setTimeout(() => $('ntT').focus(), 50);
}
$('ntAdd').onclick = () => openNote(null);
$('ntL').onclick = e => { const b = e.target.closest('[data-nt]'); if (b) openNote(S.notes.find(n => n.id === b.dataset.nt)); };
$('ntPin').onclick = () => { setPin(!ntPinned); dirty(); };
function dirty() { ntDirty = true; $('ntSt').textContent = 'Kaydediliyor…'; clearTimeout(ntTimer); ntTimer = setTimeout(saveNote, 1200); }
let saving = null;
async function saveNote() {
  clearTimeout(ntTimer); if (!ntDirty) return; if (saving) { await saving; if (!ntDirty) return; }
  ntDirty = false; const html = clean($('ed').innerHTML), title = $('ntT').value.trim();
  const body = textOf({ html }).slice(0, 20000);
  if (!ntEdit && !title && !body.trim() && !/<img/.test(html)) { $('ntSt').textContent = ''; return; }
  const row = { title, html, body, pinned: ntPinned, updated_at: new Date().toISOString() };
  saving = (async () => {
    if (ntEdit) { const { error } = await sb.from('notes').update(row).eq('id', ntEdit); if (error) throw error; }
    else { const { data, error } = await sb.from('notes').insert(row).select().single(); if (error) throw error; ntEdit = data.id; $('ntDel').hidden = false; }
  })();
  try { await saving; $('ntSt').textContent = 'Kaydedildi ✓'; reload('notes'); } catch (e) { ntDirty = true; fail(e); $('ntSt').textContent = 'Kaydedilemedi'; } finally { saving = null; }
}
$('ed').addEventListener('input', dirty); $('ntT').addEventListener('input', dirty);
$('ntX').onclick = async () => { await saveNote(); $('ntDlg').close(); };
$('ntDlg').addEventListener('cancel', e => { e.preventDefault(); $('ntX').click(); });
$('ntF').onsubmit = e => e.preventDefault();
$('ntDel').onclick = async () => { const id = ntEdit; ntDirty = false; clearTimeout(ntTimer); $('ntDlg').close(); if (id) { await del('notes', id); toast('Not silindi'); } };
/* checklist taps */
$('ed').addEventListener('click', e => { const li = e.target.closest('ul.cl > li'); if (!li) return; const r = li.getBoundingClientRect(); if (e.clientX - r.left < 32) { li.dataset.c = li.dataset.c === '1' ? '0' : '1'; dirty(); } });
/* toolbar */
let savedRange = null;
function keepSel() { const s = getSelection(); if (s.rangeCount && $('ed').contains(s.anchorNode)) savedRange = s.getRangeAt(0).cloneRange(); }
function tbState() {
  if (!$('ntDlg').open) return; const sel = getSelection(); const n = sel.anchorNode; if (!n || !$('ed').contains(n)) return;
  const el = n.nodeType === 1 ? n : n.parentElement; const q = c => { try { return document.queryCommandState(c); } catch (e) { return false; } };
  const blk = el.closest('h1,h2,h3,p,div,li'); const tag = el.closest('h1') ? 'h1' : el.closest('h2') ? 'h2' : 'p';
  const ul = el.closest('ul'), ol = el.closest('ol'), cell = el.closest('td,th');
  const st = { h1: tag === 'h1', h2: tag === 'h2', p: tag === 'p' && !ul && !ol && !cell, bold: q('bold') || !!el.closest('b,strong'), italic: q('italic') || !!el.closest('i,em'), ul: !!ul && !ul.classList.contains('cl'), ol: !!ol, cl: !!(ul && ul.classList.contains('cl')), table: !!cell };
  $('tb').querySelectorAll('[data-cmd]').forEach(b => { const on = !!st[b.dataset.cmd]; b.classList.toggle('on', on); if (b.dataset.cmd in st) b.setAttribute('aria-pressed', on); });
  $('tb').querySelector('[data-cmd=row]').disabled = !cell; $('tb').querySelector('[data-cmd=col]').disabled = !cell;
}
document.addEventListener('selectionchange', () => { keepSel(); tbState(); });
function restoreSel() { $('ed').focus(); if (savedRange) { const s = getSelection(); s.removeAllRanges(); s.addRange(savedRange); } }
const cellAt = () => { const s = getSelection(); const n = s.anchorNode; return n && $('ed').contains(n) ? (n.nodeType === 1 ? n : n.parentElement).closest('td,th') : null; };
$('tb').addEventListener('mousedown', e => { if (e.target.closest('button')) e.preventDefault(); });
$('tb').onclick = e => {
  const b = e.target.closest('[data-cmd]'); if (!b) return; const c = b.dataset.cmd;
  if (c === 'draw') { openDraw(); return; }
  restoreSel();
  if (c === 'h1' || c === 'h2' || c === 'p') document.execCommand('formatBlock', false, '<' + c + '>');
  else if (c === 'bold' || c === 'italic') document.execCommand(c);
  else if (c === 'ul' || c === 'cl') {
    document.execCommand('insertUnorderedList'); const s = getSelection(); const n = s.anchorNode; const ul = n && (n.nodeType === 1 ? n : n.parentElement).closest('ul');
    if (ul) { if (c === 'cl') { ul.classList.add('cl'); ul.querySelectorAll('li').forEach(li => { if (!li.dataset.c) li.dataset.c = '0'; }); } else ul.classList.remove('cl'); }
  }
  else if (c === 'ol') document.execCommand('insertOrderedList');
  else if (c === 'table') document.execCommand('insertHTML', false, '<table><tbody>' + '<tr><td><br></td><td><br></td><td><br></td></tr>'.repeat(3) + '</tbody></table><p><br></p>');
  else if (c === 'row' || c === 'col') {
    const td = cellAt(); if (!td) { toast('Önce tablonun içine dokun'); return; }
    if (c === 'row') { const tr = td.parentElement; const nr = tr.cloneNode(true); nr.querySelectorAll('td,th').forEach(x => x.innerHTML = '<br>'); tr.after(nr); }
    else { const i = td.cellIndex; td.closest('table').querySelectorAll('tr').forEach(tr => { const ref = tr.cells[i]; const nc = document.createElement(ref ? ref.tagName.toLowerCase() : 'td'); nc.innerHTML = '<br>'; if (ref) ref.after(nc); else tr.appendChild(nc); }); }
  }
  dirty(); tbState();
};
/* drawing with pen / finger */
const drC = $('drC'); let drCtx, strokes = [], cur = null, drCol = '#15101a', drEraser = false;
function sizeCanvas() { const r = drC.getBoundingClientRect(), d = devicePixelRatio || 1; drC.width = Math.round(r.width * d); drC.height = Math.round(r.height * d); drCtx = drC.getContext("2d"); drCtx.setTransform(d, 0, 0, d, 0, 0); redraw(); }
function drawStroke(s) { const c = drCtx; c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = s.er ? '#ffffff' : s.col; for (let i = 1; i < s.pts.length; i++) { const a = s.pts[i - 1], b = s.pts[i]; c.lineWidth = (s.er ? 22 : 1.5 + 4.5 * (b[2] || .5)); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.stroke(); } if (s.pts.length === 1) { const p = s.pts[0]; c.fillStyle = c.strokeStyle; c.beginPath(); c.arc(p[0], p[1], 2, 0, 7); c.fill(); } }
function redraw() { if (!drCtx) return; drCtx.fillStyle = '#fff'; drCtx.fillRect(0, 0, drC.width, drC.height); strokes.forEach(drawStroke); }
function pt(e) { const r = drC.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top, e.pointerType === 'pen' ? (e.pressure || .5) : .5]; }
drC.addEventListener('pointerdown', e => { e.preventDefault(); drC.setPointerCapture(e.pointerId); cur = { col: drCol, er: drEraser, pts: [pt(e)] }; strokes.push(cur); drawStroke(cur); });
drC.addEventListener('pointermove', e => { if (!cur) return; e.preventDefault(); const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; evs.forEach(x => cur.pts.push(pt(x))); const s = { ...cur, pts: cur.pts.slice(-evs.length - 1) }; drawStroke(s); });
['pointerup', 'pointercancel'].forEach(t => drC.addEventListener(t, () => { cur = null; }));
function openDraw() { keepSel(); strokes = []; drEraser = false; $('drEr').classList.remove('on'); $('drDlg').showModal(); requestAnimationFrame(sizeCanvas); }
$('drTools').onclick = e => { const sw = e.target.closest('[data-col]'); if (sw) { drCol = sw.dataset.col; drEraser = false; $('drEr').classList.remove('on'); document.querySelectorAll('#drTools .sw').forEach(x => x.classList.toggle('on', x === sw)); } };
$('drEr').onclick = () => { drEraser = !drEraser; $('drEr').classList.toggle('on', drEraser); };
$('drUndo').onclick = () => { strokes.pop(); redraw(); };
$('drClr').onclick = () => { strokes = []; redraw(); };
$('drX').onclick = () => $('drDlg').close();
$('drOk').onclick = () => {
  if (!strokes.length) { $('drDlg').close(); return; }
  const out = document.createElement('canvas'); const r = drC.getBoundingClientRect(); const k = Math.min(1, 1000 / r.width); out.width = Math.round(r.width * k); out.height = Math.round(r.height * k);
  const c = out.getContext('2d'); c.drawImage(drC, 0, 0, out.width, out.height);
  const url = out.toDataURL('image/webp', .8).startsWith('data:image/webp') ? out.toDataURL('image/webp', .8) : out.toDataURL('image/png');
  $('drDlg').close(); restoreSel();
  const an = getSelection().anchorNode; const box = an && $('ed').contains(an) ? (an.nodeType === 1 ? an : an.parentElement).closest('ul,ol,table') : null;
  if (box && $('ed').contains(box)) { const img = document.createElement('img'); img.alt = 'Çizim'; img.src = url; const pEl = document.createElement('p'); pEl.innerHTML = '<br>'; box.after(img, pEl); const r = document.createRange(); r.setStart(pEl, 0); getSelection().removeAllRanges(); getSelection().addRange(r); }
  else document.execCommand('insertHTML', false, `<img alt="Çizim" src="${url}"><p><br></p>`);
  dirty();
};
addEventListener('resize', () => { if ($('drDlg').open) sizeCanvas(); });

/* ---------- push notifications ---------- */
const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function b64u(s) { const p = '='.repeat((4 - s.length % 4) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); }
async function refreshPushState() {
  const st = $('pushState'); $('iosHint').hidden = !(isIOS && !standalone);
  if (!('PushManager' in window) || !('Notification' in window)) { st.textContent = isIOS && !standalone ? 'Bu cihazda bildirim için uygulamayı önce ana ekrana eklemelisin.' : 'Bu tarayıcı bildirim desteklemiyor.'; $('pushOn').hidden = true; $('pushTest').hidden = true; return; }
  if (Notification.permission === 'denied') { st.textContent = 'Bildirimler bu cihazda engellenmiş. Telefon/tarayıcı ayarlarından Buddhaome için bildirimlere izin ver.'; $('pushOn').hidden = true; $('pushTest').hidden = true; return; }
  const sub = swReg ? await swReg.pushManager.getSubscription().catch(() => null) : null;
  st.textContent = sub && Notification.permission === 'granted' ? 'Bu cihazda bildirimler açık ✓' : 'Bu cihazda bildirimler kapalı.';
  $('pushOn').hidden = !!(sub && Notification.permission === 'granted'); $('pushTest').hidden = !sub;
}
async function enablePush() {
  try {
    if (!swReg) swReg = await navigator.serviceWorker.ready;
    const perm = await Notification.requestPermission(); if (perm !== 'granted') { refreshPushState(); return; }
    let sub = await swReg.pushManager.getSubscription();
    if (!sub) sub = await swReg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID_PUB) });
    const j = sub.toJSON();
    const { error } = await sb.from('push_subs').upsert({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, user_id: S.me }, { onConflict: 'endpoint' });
    if (error) throw error;
    toast('Bildirimler açıldı'); ls.set('pushAsked', true);
  } catch (e) { console.error(e); toast('Bildirim açılamadı: ' + (e.message || e)); }
  refreshPushState();
}
$('pushOn').onclick = enablePush;
$('pushTest').onclick = async () => { await ins('tasks', { text: 'Deneme bildirimi (silebilirsin)', to_user: S.me, from_user: null }); toast('Deneme görevi eklendi, birkaç saniye içinde bildirim gelmeli.'); };

/* ---------- release notes ---------- */
const NOTES = [
  ['0.1.4', 'Aylık raporlar ve doğru logo', [
    'Uygulamanın adı ve logosu düzeltildi: Buddhaome.',
    'Bütçe sayfasının altında Aylık raporlar bölümü: yıllık toplamlar, her ayın geliri, gideri ve kalanı.',
    'Bir aya dokununca o ayın kategorilere göre giderleri açılır.',
    'Bütçe ve Aylık raporlar kutuları sırayla açılır: biri açılınca diğeri kapanır.'
  ]],
  ['0.1.3', 'Buddhaome: yeni logo ve renkler', [
    'Uygulamanın yeni adı ve logosu: Buddhaome.',
    'Renkler logoya uygun koyu yeşil tonlarına geçti.',
    'Ana ekrandaki uygulama simgesi de yeni logo oldu (simgeyi yenilemek için ana ekrandan silip tekrar eklemeniz gerekebilir).',
    'Yeni sürüm çıktığında uygulama kendini otomatik yeniler; eski parçaların takılı kalması sorunu giderildi.'
  ]],
  ['0.1.2', 'Küçük düzeltmeler', [
    'Üstte çıkan bildirim yazıları artık beyaz ve okunaklı.',
    'Yenilikler penceresi her güncellemeden sonra her kişiye yalnızca bir kez çıkar.',
    'Üst paneldeki gazete simgesine dokunarak yeniliklere istediğin zaman bakabilirsin.'
  ]],
  ['0.1.1', 'Yeni görünüm ve özellikler', [
    'Uygulamanın görünümü artık koyu.',
    'Alışverişte birden çok liste: Market, Pazar, İleride alacaklarımız ve kendi açtığınız listeler.',
    'Ürünlere not ve birden çok link ekleyebilirsiniz; link simgesine dokunun.',
    'Notlar yenilendi: başlık, alt başlık, kalın, italik, madde, numaralı ve tikli listeler, tablo, sabitleme ve arama.',
    'iPad’de kalemle el yazısı (Karalama) ve ✎ Çizim ile notun içine çizim.',
    'Ayarlar > Görünüm’den herkes kendi yazı tipini ve yazı boyutunu seçebilir.'
  ]]
];
function showNotes(all) {
  const list = all ? NOTES : NOTES.filter(n => n[0] === VERSION.replace(/-.*/, ''));
  if (!list.length) return;
  $('wnH').textContent = all ? 'Yenilikler' : 'Yenilikler · ' + list[0][0];
  $('wnB').innerHTML = list.map(([v, t, items]) => `<h3>${esc(t)} <span class="pill">${esc(v)}</span></h3><ul>${items.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`).join('');
  $('wnDlg').showModal();
}
$('wnX').onclick = () => $('wnDlg').close();
$('wnOpen').onclick = () => { $('setDlg').close(); showNotes(true); };
$('newsBtn').onclick = () => { showNotes(true); markSeen(); };
const baseVer = () => VERSION.replace(/-.*/, '');
function newsDot() { $('newsDot').hidden = (S.members[S.me]?.prefs?.seenVersion || ls.get('seenVersion', null)) === baseVer(); }
async function markSeen() { const v = baseVer(); ls.set('seenVersion', v); const prefs = { ...(S.members[S.me]?.prefs || {}), seenVersion: v }; if (S.members[S.me]) S.members[S.me].prefs = prefs; newsDot(); const { error } = await sb.from('members').update({ prefs }).eq('id', S.me); if (error) console.error(error); }
function maybeShowNotes() { const seen = S.members[S.me]?.prefs?.seenVersion; newsDot(); if (seen !== baseVer()) { setTimeout(() => { showNotes(false); markSeen(); }, 600); } }

/* ---------- appearance prefs ---------- */
const FONTS = [['Roboto', 'Roboto'], ['Poppins', 'Poppins'], ['Inter', 'Inter'], ['Nunito', 'Nunito (yuvarlak)'], ['Comfortaa', 'Comfortaa (yumuşak)'], ['Atkinson Hyperlegible', 'Atkinson (çok okunaklı)'], ['Lora', 'Lora (tırnaklı)'], ['Merriweather', 'Merriweather (tırnaklı)'], ['system', 'Cihazın yazı tipi']];
const DEF_PREFS = { body: 'Roboto', head: 'Poppins', size: 16 };
const fam = f => f === 'system' ? 'system-ui,-apple-system,sans-serif' : `"${f}",system-ui,sans-serif`;
function applyPrefs(p) { p = { ...DEF_PREFS, ...(p || {}) }; if (!FONTS.some(f => f[0] === p.body)) p.body = DEF_PREFS.body; if (!FONTS.some(f => f[0] === p.head)) p.head = DEF_PREFS.head; if (![14, 16, 18, 20].includes(+p.size)) p.size = 16; const r = document.documentElement.style; r.setProperty('--bf', fam(p.body)); r.setProperty('--hf', fam(p.head)); r.setProperty('--fs', p.size + 'px'); return p; }
applyPrefs(ls.get('prefs', null));
let pfDraft = null;
['pfBody', 'pfHead'].forEach(id => { $(id).innerHTML = FONTS.map(([v, l]) => `<option value="${esc(v)}" style="font-family:${esc(fam(v))}">${esc(l)}</option>`).join(''); });
function showPf() { $('pfBody').value = pfDraft.body; $('pfHead').value = pfDraft.head; [...$('pfSize').children].forEach(b => { const on = +b.dataset.s === +pfDraft.size; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); }); applyPrefs(pfDraft); }
$('pfBody').onchange = e => { pfDraft.body = e.target.value; showPf(); };
$('pfHead').onchange = e => { pfDraft.head = e.target.value; showPf(); };
$('pfSize').onclick = e => { const b = e.target.closest('[data-s]'); if (b) { pfDraft.size = +b.dataset.s; showPf(); } };

/* ---------- settings ---------- */
$('setOpen').onclick = () => { $('nick').value = S.members[S.me]?.name || ''; pfDraft = applyPrefs(S.members[S.me]?.prefs); showPf(); refreshPushState(); $('setDlg').showModal(); };
$('setX').onclick = () => { applyPrefs(S.members[S.me]?.prefs); $('setDlg').close(); };
$('setDlg').addEventListener('cancel', () => applyPrefs(S.members[S.me]?.prefs));
$('setS').onclick = async () => { const name = $('nick').value.trim().slice(0, 30); const prefs = { ...pfDraft }; $('setDlg').close(); ls.set('prefs', prefs); applyPrefs(prefs); const { error } = await sb.from('members').update({ name, prefs }).eq('id', S.me); if (error) fail(error); else { reload('members'); toast('Ayarlar kaydedildi'); } };

/* ---------- start ---------- */
function renderAll() { if (!S.me) return; renderCal(); renderTasks(); renderShop(); renderBudget(); renderReports(); renderNotes(); $('who').textContent = 'Merhaba ' + nameOf(S.me); }
let channel = null;
async function start(session) {
  S.me = session.user.id;
  $('login').hidden = true; $('appWrap').hidden = false; $('setOpen').hidden = false; $('status').textContent = 'Yükleniyor…';
  const { data: me } = await sb.from('members').select('*').eq('id', S.me).maybeSingle();
  if (!me) { $('status').textContent = ''; $('appWrap').hidden = true; $('login').hidden = false; $('lgMsg').className = 'msg err'; $('lgMsg').textContent = 'Bu hesap Buddhaome ailesine ekli değil (uygulama iki kişiliktir).'; return; }
  await reload('members');
  await Promise.all(Object.keys(TABLES).map(reload));
  S.ready = true; $('status').textContent = ''; route(); renderAll(); maybeShowNotes();
  if (!channel) {
    channel = sb.channel('evimiz');
    ['members', ...Object.keys(TABLES)].forEach(t => channel.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => reload(t)));
    channel.subscribe();
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && S.ready) { ['members', ...Object.keys(TABLES)].forEach(reload); } });
  if (!ls.get('pushAsked', false) && 'Notification' in window && Notification.permission === 'default' && (!isIOS || standalone)) {
    setTimeout(() => toast('İpucu: Ayarlar > “Bu cihazda bildirimleri aç” ile görev ve hatırlatma bildirimi alabilirsin.'), 2000);
  }
}
route();
let started = false;
sb.auth.onAuthStateChange((ev, session) => {
  if (session && !started) { started = true; setTimeout(() => start(session), 0); }
  if (!session) { started = false; $('appWrap').hidden = true; $('setOpen').hidden = true; $('login').hidden = false; $('who').textContent = ''; }
});
sb.auth.getSession().then(({ data }) => { if (!data.session) { $('login').hidden = false; } });
}
