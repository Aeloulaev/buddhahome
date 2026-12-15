{
const VERSION = '0.1.6-test2';
// TEST veritabanı (buddhahome-test). tools/promote.py canlıya kopyalarken bu üç değeri canlınınkilerle değiştirir.
const SB_URL = 'https://zjryxujdneliabzkzvbv.supabase.co';
const SB_KEY = 'sb_publishable_jifAcac2eaarfs5gpPJ5WA_wFKJvuZE';
const VAPID_PUB = 'BLQMcmo_NUX7p5EtWewLSrMCUYolHdG2KmbxV83C7M7_yFWX4R_zEzh_slgaAsSViJI6i-MAbyfToc3e63gPmRc';

const sb = supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: true, autoRefreshToken: true } });
// Hane verisi: her yeni satıra seçili hanenin kimliği eklenir (veritabanı da varsayılanı aynı haneye koyar).
const HH_TABLES = new Set(['events', 'tasks', 'shop', 'shop_lists', 'tx', 'notes', 'accounts', 'categories', 'recurring', 'bills', 'debts', 'goals']);
{ const from0 = sb.from.bind(sb); sb.from = t => { const qb = from0(t); if (HH_TABLES.has(t)) { const ins0 = qb.insert.bind(qb); qb.insert = (rows, o) => ins0(Array.isArray(rows) ? rows.map(r => ({ household_id: S.hh, ...r })) : { household_id: S.hh, ...rows }, o); } return qb; }; }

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

const S = { me: null, hh: null, households: [], hhm: [], members: {}, events: [], tasks: [], shop: [], shop_lists: [], notes: [], tx: [], accounts: [], categories: [], recurring: [], bills: [], debts: [], goals: [], rates: [], ready: false };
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

/* ---------- pencereler: dışarı tıklayınca kapanır, değişiklik varsa sorar ---------- */
// class="confirm" olan pencereler (onay soruları, yeni şifre) dışarı tıklayınca kapanmaz.
function dlgSnap(d) {
  const vals = [...d.querySelectorAll('input,select,textarea')].filter(e => e.type !== 'file').map(e => e.type === 'checkbox' || e.type === 'radio' ? e.checked : e.value);
  return JSON.stringify(vals.concat([...d.querySelectorAll('[contenteditable="true"]')].map(e => e.innerHTML), [...d.querySelectorAll('.seg .on')].map(e => e.textContent)));
}
function resnap(d) { requestAnimationFrame(() => { d._snap = dlgSnap(d); d.dataset.dirty = ''; }); }
{ const show0 = HTMLDialogElement.prototype.showModal; HTMLDialogElement.prototype.showModal = function () { show0.call(this); resnap(this); }; }
const dlgDirty = d => !d.dataset.autosave && (d.dataset.dirty === '1' || (d._snap != null && dlgSnap(d) !== d._snap));
function confirmBox(text, yes = 'Tamam', title = 'Emin misin?') {
  return new Promise(res => {
    const d = $('cfDlg'); $('cfH').textContent = title; $('cfT').textContent = text; $('cfYes').textContent = yes;
    const done = v => { d.close(); $('cfYes').onclick = $('cfNo').onclick = null; res(v); };
    $('cfYes').onclick = () => done(true); $('cfNo').onclick = () => done(false); d.oncancel = e => { e.preventDefault(); done(false); };
    d.showModal();
  });
}
function dlgClose(d) { const x = d.querySelector('[data-close]'); if (x) x.click(); else d.close(); }
async function dlgTryClose(d) {
  if (d.classList.contains('confirm') || !d.open) return;
  if (dlgDirty(d) && !(await confirmBox('Yaptığın değişiklikler kaydedilmedi. Kapatırsan kaybolacak.', 'Kaydetmeden kapat', 'Kapatılsın mı?'))) return;
  dlgClose(d);
}
{
  let downOut = null;
  const outside = (d, e) => { const r = d.getBoundingClientRect(); return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom; };
  document.addEventListener('pointerdown', e => { downOut = e.target instanceof HTMLDialogElement && outside(e.target, e) ? e.target : null; });
  document.addEventListener('click', e => { const d = e.target; if (d instanceof HTMLDialogElement && d === downOut && outside(d, e)) dlgTryClose(d); downOut = null; });
  // Esc tuşu da aynı kurala uyar
  document.addEventListener('cancel', e => { const d = e.target; if (!(d instanceof HTMLDialogElement) || d.id === 'cfDlg') return; e.preventDefault(); dlgTryClose(d); }, true);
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
function nameOf(id) { if (!id) return 'Biri'; if (id === 'ortak') return 'Ortak'; const m = S.members[id]; return (m && m.name) || (id === S.me ? 'Ben' : 'Ev arkadaşı'); }
const hhUsers = () => S.hhm.filter(m => m.household_id === S.hh).map(m => m.user_id);
function partner() { return hhUsers().find(k => k !== S.me) || null; }
function whoOpts(sel, withShared) { const opts = []; if (withShared) opts.push(['ortak', hhUsers().length > 2 ? 'Ortak (hane)' : 'Ortak (ikimiz)']); if (S.me) opts.push([S.me, nameOf(S.me) + ' (ben)']); hhUsers().filter(u => u !== S.me).forEach(u => opts.push([u, nameOf(u)])); sel.innerHTML = opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join(''); }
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
const TABLES = { events: 'date', tasks: 'created_at', shop: 'created_at', shop_lists: 'sort', tx: 'date', notes: 'updated_at', accounts: 'sort', categories: 'sort', recurring: 'created_at', bills: 'due_date', debts: 'created_at', goals: 'created_at', rates: 'code' };
async function reload(t) {
  if (t === 'households' || t === 'household_members') { await loadHouseholds(); return renderAll(); }
  if (t === 'members') { const { data } = await sb.from('members').select('*'); if (data) { S.members = Object.fromEntries(data.map(m => [m.id, m])); const mp = S.members[S.me]?.prefs; if (mp && !$('setDlg').open) { applyPrefs(mp); ls.set('prefs', mp); } } }
  else { let qb = sb.from(t).select('*'); if (HH_TABLES.has(t)) qb = qb.eq('household_id', S.hh); const { data, error } = await qb.order(TABLES[t], { ascending: false }).limit(2000); if (error) { console.error(error); return; } const prev = S[t]; S[t] = data; if (t === 'tasks') checkNewTasks(prev, data); }
  renderAll();
}

/* ---------- households ---------- */
async function loadHouseholds() {
  const [h, m] = await Promise.all([sb.from('households').select('*').order('created_at'), sb.from('household_members').select('*')]);
  if (h.error || m.error) { console.error(h.error || m.error); return; }
  S.households = h.data; S.hhm = m.data;
  const want = S.members[S.me]?.prefs?.household || ls.get('hh', null);
  const prev = S.hh; S.hh = (S.households.find(x => x.id === want) || S.households[0] || {}).id || null; ls.set('hh', S.hh);
  if (prev && S.hh !== prev && S.ready) await Promise.all(Object.keys(TABLES).map(reload));
}
const curHH = () => S.households.find(x => x.id === S.hh);
const amOwner = () => S.hhm.some(m => m.household_id === S.hh && m.user_id === S.me && m.role === 'owner');
async function switchHH(id) {
  if (!id || id === S.hh) return; S.hh = id; ls.set('hh', id);
  const prefs = { ...(S.members[S.me]?.prefs || {}), household: id };
  const { error } = await sb.from('members').update({ prefs }).eq('id', S.me); if (error) return fail(error);
  if (S.members[S.me]) S.members[S.me].prefs = prefs;
  await Promise.all(Object.keys(TABLES).map(reload)); renderHH(); toast('Hane değişti: ' + (curHH()?.name || ''));
}
async function newHH() {
  const name = prompt('Yeni hanenin adı', 'Yeni hane'); if (name == null || !name.trim()) return;
  const { data, error } = await sb.rpc('create_household', { p_name: name.trim().slice(0, 80) }); if (error) return fail(error);
  await loadHouseholds(); await switchHH(data);
}
function renderHH() {
  const h = curHH(); if (!$('hhName')) return;
  $('hhName').value = h?.name || ''; $('hhName').disabled = !amOwner(); $('hhNameS').hidden = !amOwner();
  $('hhSel').innerHTML = S.households.map(x => `<option value="${esc(x.id)}" ${x.id === S.hh ? 'selected' : ''}>${esc(x.name)}</option>`).join('');
  $('hhSelBox').hidden = S.households.length < 2;
  $('hhMem').textContent = 'Üyeler: ' + hhUsers().map(u => nameOf(u) + (S.hhm.some(m => m.household_id === S.hh && m.user_id === u && m.role === 'owner') ? ' (yönetici)' : '')).join(', ');
}
$('hhSel').onchange = e => switchHH(e.target.value);
$('hhNew').onclick = newHH;
$('hhFirst').onclick = async () => { const { data, error } = await sb.rpc('create_household', { p_name: $('hhFirstName').value.trim() || 'Evimiz' }); if (error) return fail(error); $('noHH').hidden = true; start(await sb.auth.getSession().then(r => r.data.session)); };

/* ---------- calendar ---------- */
let calM = new Date(); calM.setDate(1); let selDay = ymd(new Date());
function evsOn(day) { return S.events.filter(e => e.date === day).sort((a, b) => (a.time || '').localeCompare(b.time || '')); }
function evLi(e, showDate) { const w = e.who === 'ortak' ? '<span class="pill o">Ortak</span>' : `<span class="pill">${esc(nameOf(e.who))}</span>`; return `<li><div class="t"><b>${esc(e.title)}</b><div class="s">${showDate ? esc(trDate(e.date)) + ' · ' : ''}${e.time ? esc(e.time) : 'Tüm gün'}${e.note ? ' · ' + esc(e.note) : ''}</div></div>${w}<button class="icon" data-ed="${esc(e.id)}" aria-label="Düzenle">✎</button></li>`; }
// Ödenmemiş, son günü 3 gün içinde ya da geçmiş faturalar: kendi gününde; gecikmişler ayrıca bugünde görünür.
function billsOn(day, today) { return calBills().filter(b => b.due_date === day || (day === today && b.due_date < today)); }
function renderCal() {
  $('mon').textContent = AY[calM.getMonth()] + ' ' + calM.getFullYear();
  const start = new Date(calM); start.setDate(1 - ((calM.getDay() + 6) % 7));
  const today = ymd(new Date()); let h = GUN.map(g => `<div class="h">${g}</div>`).join('');
  for (let i = 0; i < 42; i++) {
    const d = new Date(start); d.setDate(start.getDate() + i); const k = ymd(d); const ev = evsOn(k); const bn = billsOn(k, today).length; const tn = myTasksOn(k).length;
    h += `<button data-d="${k}" class="${d.getMonth() !== calM.getMonth() ? 'x ' : ''}${k === today ? 'today ' : ''}${k === selDay ? 'sel' : ''}" aria-label="${esc(trDate(k))}, ${ev.length} etkinlik${bn ? ', ' + bn + ' fatura' : ''}${tn ? ', ' + tn + ' görev' : ''}">${d.getDate()}<span class="dots">${bn ? '<i class="b"></i>' : ''}${tn ? '<i class="t"></i>' : ''}${ev.slice(0, 3 - !!bn - !!tn).map(e => `<i class="${e.who === 'ortak' ? '' : 'p'}"></i>`).join('')}</span></button>`;
  }
  $('cal').innerHTML = h;
  $('dayT').textContent = trDate(selDay);
  const de = evsOn(selDay), db = billsOn(selDay, today), dt = myTasksOn(selDay); $('dayL').innerHTML = de.length || db.length || dt.length ? db.map(b => billLine(b, true)).join('') + dt.map(t => tkLi(t)).join('') + de.map(e => evLi(e)).join('') : '<li class="empty">Bu gün için etkinlik yok.</li>';
  const up = S.events.filter(e => e.date >= today).sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || ''))).slice(0, 8);
  const ub = calBills().sort((a, b) => a.due_date.localeCompare(b.due_date));
  const ut = S.tasks.filter(t => t.to_user === S.me && !t.done && t.due && t.due >= today).sort((a, b) => (a.due + (a.due_time || '')).localeCompare(b.due + (b.due_time || ''))).slice(0, 5);
  $('upL').innerHTML = up.length || ub.length || ut.length ? ub.map(b => billLine(b, true)).join('') + ut.map(t => tkLi(t, true)).join('') + up.map(e => evLi(e, true)).join('') : '<li class="empty">Yaklaşan etkinlik yok.</li>';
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

/* ---------- takvim içe / dışa aktarma (.ics) ---------- */
const icsEsc = v => String(v ?? '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, c => '\\' + c);
const icsUn = v => String(v ?? '').replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
function icsFold(line) { const out = []; let cur = ''; for (const ch of line) { if (new TextEncoder().encode(cur + ch).length > (out.length ? 74 : 75)) { out.push(cur); cur = ''; } cur += ch; } out.push(cur); return out.join('\r\n '); }
const d8 = d => d.replace(/-/g, '');
function icsEvent(uid, title, date, time, note, place) {
  const l = ['BEGIN:VEVENT', 'UID:' + uid + '@buddhahome', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '')];
  if (/^\d{2}:\d{2}$/.test(time || '')) {
    const [h, m] = time.split(':').map(Number); const st = parseD(date); st.setHours(h, m); const en = new Date(st.getTime() + 3600000);
    l.push(`DTSTART;TZID=Europe/Istanbul:${d8(date)}T${time.replace(':', '')}00`, `DTEND;TZID=Europe/Istanbul:${d8(ymd(en))}T${pad(en.getHours())}${pad(en.getMinutes())}00`);
  } else l.push('DTSTART;VALUE=DATE:' + d8(date), 'DTEND;VALUE=DATE:' + d8(addDays(date, 1)));
  l.push('SUMMARY:' + icsEsc(title)); if (note) l.push('DESCRIPTION:' + icsEsc(note)); if (place) l.push('LOCATION:' + icsEsc(place)); l.push('END:VEVENT'); return l;
}
function buildIcs() {
  const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Buddhahome//Takvim//TR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Buddhahome', 'X-WR-TIMEZONE:Europe/Istanbul',
    'BEGIN:VTIMEZONE', 'TZID:Europe/Istanbul', 'BEGIN:STANDARD', 'DTSTART:19700101T000000', 'TZOFFSETFROM:+0300', 'TZOFFSETTO:+0300', 'TZNAME:+03', 'END:STANDARD', 'END:VTIMEZONE'];
  S.events.forEach(e => L.push(...icsEvent(e.ext_uid ? e.ext_uid.replace(/@buddhahome$/, '') : 'ev-' + e.id, e.title, e.date, e.time, e.note, '')));
  S.tasks.filter(t => t.to_user === S.me && t.due && !t.done).forEach(t => L.push(...icsEvent('tk-' + t.id, 'Görev: ' + t.text, t.due, t.due_time, t.note, t.place)));
  L.push('END:VCALENDAR'); return L.map(icsFold).join('\r\n') + '\r\n';
}
// RFC 5545 ayrıştırıcı (VEVENT'ler; tekrar kuralı varsa ilk tarih alınır)
function parseIcs(text) {
  const lines = text.replace(/\r\n[ \t]/g, '').replace(/\n[ \t]/g, '').split(/\r?\n/); const out = []; let ev = null, depth = 0;
  for (const raw of lines) {
    if (/^BEGIN:VEVENT/i.test(raw)) { ev = {}; depth = 0; continue; }
    if (!ev) continue;
    if (/^BEGIN:/i.test(raw)) { depth++; continue; } if (/^END:VEVENT/i.test(raw)) { out.push(ev); ev = null; continue; } if (/^END:/i.test(raw)) { depth--; continue; } if (depth > 0) continue;
    const i = raw.indexOf(':'); if (i < 0) continue; const head = raw.slice(0, i), val = raw.slice(i + 1); const [name, ...params] = head.split(';'); const P = Object.fromEntries(params.map(p => p.split('=')).map(([k, v]) => [k.toUpperCase(), (v || '').replace(/"/g, '')]));
    ev[name.toUpperCase()] = { val, P };
  }
  return out.map(e => {
    const st = e.DTSTART; if (!st || !e.SUMMARY && !e.DESCRIPTION) return null; let date, time = '';
    const v = st.val.trim();
    if (st.P.VALUE === 'DATE' || /^\d{8}$/.test(v)) date = v.slice(0, 4) + '-' + v.slice(4, 6) + '-' + v.slice(6, 8);
    else { const m = v.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})?(Z?)$/); if (!m) return null;
      if (m[7] === 'Z') { const d = new Date(Date.UTC(+m[1], m[2] - 1, +m[3], +m[4], +m[5])); date = ymd(d); time = pad(d.getHours()) + ':' + pad(d.getMinutes()); }
      else { date = `${m[1]}-${m[2]}-${m[3]}`; time = m[4] + ':' + m[5]; } }
    const note = [e.LOCATION ? '📍 ' + icsUn(e.LOCATION.val) : '', e.DESCRIPTION ? icsUn(e.DESCRIPTION.val) : ''].filter(Boolean).join('\n').slice(0, 1000);
    return { title: icsUn(e.SUMMARY?.val || 'Etkinlik').slice(0, 200), date, time, note, ext_uid: (e.UID?.val || '').slice(0, 300) || null, recurring: !!e.RRULE };
  }).filter(Boolean);
}
function download(name, text, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }
const feedUrl = tok => SB_URL + '/functions/v1/ical?t=' + tok;
async function showFeed() { const { data } = await sb.from('calendar_feeds').select('token').maybeSingle(); const tok = data?.token; $('icUrl').value = tok ? feedUrl(tok) : ''; $('icMake').hidden = !!tok; $('icCopy').hidden = $('icRenew').hidden = !tok; }
$('icOpen').onclick = () => { whoOpts($('icWho'), true); $('icWho').value = 'ortak'; $('icFile').value = ''; $('icMsg').textContent = ''; $('icMsg').className = 'msg'; $('icDlg').showModal(); showFeed(); };
$('icX').onclick = () => $('icDlg').close();
$('icExp').onclick = () => { download('buddhahome-takvim-' + todayS() + '.ics', buildIcs(), 'text/calendar'); toast('Takvim dosyası indirildi'); };
$('icMake').onclick = async () => { const { error } = await sb.from('calendar_feeds').insert({}); if (error) return fail(error); await showFeed(); toast('Abonelik bağlantısı hazır'); };
$('icRenew').onclick = async () => { if (!(await confirmBox('Eski bağlantıyı kullanan takvimler güncellenmeyi bırakır. Yeni bağlantıyı onlara tekrar eklemen gerekir.', 'Yenile'))) return; const d = await sb.from('calendar_feeds').delete().eq('user_id', S.me); if (d.error) return fail(d.error); const { error } = await sb.from('calendar_feeds').insert({}); if (error) return fail(error); await showFeed(); toast('Yeni bağlantı oluşturuldu'); };
$('icCopy').onclick = async () => { try { await navigator.clipboard.writeText($('icUrl').value); toast('Bağlantı kopyalandı'); } catch (e) { $('icUrl').select(); toast('Bağlantıyı seçip kopyala'); } };
$('icFile').onchange = async () => {
  const f = $('icFile').files[0]; if (!f) return; const m = $('icMsg'); m.className = 'msg'; m.textContent = 'Okunuyor…';
  try {
    if (f.size > 5e6) throw new Error('Dosya çok büyük (en fazla 5 MB).');
    const items = parseIcs(await f.text()); if (!items.length) throw new Error('Dosyada etkinlik bulunamadı.');
    const have = new Set(S.events.map(e => e.ext_uid).filter(Boolean)); const who = $('icWho').value || 'ortak';
    const seen = new Set(); const rows = items.filter(x => !x.ext_uid || (!have.has(x.ext_uid) && !seen.has(x.ext_uid) && seen.add(x.ext_uid))).map(x => ({ title: x.title, date: x.date, time: x.time, note: x.note, ext_uid: x.ext_uid, who, remind: -1 }));
    const skipped = items.length - rows.length, rec = items.filter(x => x.recurring).length;
    for (let i = 0; i < rows.length; i += 200) { const { error } = await sb.from('events').insert(rows.slice(i, i + 200)); if (error) throw error; }
    await reload('events');
    m.className = 'msg ok'; m.textContent = `${rows.length} etkinlik eklendi.` + (skipped ? ` ${skipped} tanesi zaten vardı.` : '') + (rec ? ` ${rec} tekrarlayan etkinliğin sadece ilk tarihi alındı.` : '');
  } catch (e) { m.className = 'msg err'; m.textContent = 'Aktarılamadı: ' + (e.message || e); }
  $('icFile').value = '';
};

/* ---------- tasks ---------- */
let tkF = 'bana';
$('tkSeg').onclick = e => { const b = e.target.closest('button'); if (!b) return; tkF = b.dataset.f; [...$('tkSeg').children].forEach(x => x.classList.toggle('on', x === b)); renderTasks(); };
const seenTasks = () => ls.get('seenTasks', []);
function markTasksSeen() { ls.set('seenTasks', S.tasks.filter(t => t.to_user === S.me).map(t => t.id).slice(0, 500)); if (S.ready) renderTasks(); }
function checkNewTasks(prev, next) {
  if (!S.ready) return; const old = new Set(prev.map(t => t.id));
  next.filter(t => !old.has(t.id) && t.to_user === S.me && t.from_user !== S.me && !t.done).forEach(t => { toast(nameOf(t.from_user) + ' sana görev gönderdi: ' + t.text); beep(); });
}
function tkMeta(t) { return [t.due ? trDate(t.due) + (t.due_time ? ' ' + t.due_time : '') : '', t.place ? '📍 ' + t.place : ''].filter(Boolean).join(' · '); }
function renderTasks() {
  let l = S.tasks.slice(); if (tkF === 'bana') l = l.filter(t => t.to_user === S.me); if (tkF === 'benden') l = l.filter(t => t.from_user === S.me);
  l.sort((a, b) => (a.done - b.done) || (ts(b.created_at) - ts(a.created_at)));
  $('tkL').innerHTML = l.length ? l.map(t => `<li class="${t.done ? 'done' : ''}"><input type="checkbox" class="chk" data-tk="${esc(t.id)}" ${t.done ? 'checked' : ''} aria-label="Tamamlandı"><div class="t" data-tkopen="${esc(t.id)}" style="cursor:pointer"><span>${esc(t.text)}</span><div class="s">${esc(nameOf(t.from_user))} → ${esc(nameOf(t.to_user))}${tkMeta(t) ? ' · ' + esc(tkMeta(t)) : ''}${t.done ? ' · tamamlandı' : ''}</div>${t.note ? `<div class="tkx">${esc(t.note)}</div>` : ''}</div><button class="icon" data-tkdel="${esc(t.id)}" aria-label="Sil">✕</button></li>`).join('') : '<li class="empty">Burada görev yok.</li>';
  const seen = seenTasks(); const open = S.tasks.filter(t => t.to_user === S.me && !t.done && !seen.includes(t.id)).length;
  const b = $('nav').querySelector('[data-v="gorevler"] .badge'); b.hidden = !open; b.textContent = open;
  if (navigator.setAppBadge) { (open ? navigator.setAppBadge(open) : navigator.clearAppBadge()).catch(() => {}); }
}
let tkEdit = null;
function openTask(t) {
  tkEdit = t ? t.id : null; $('tkH').textContent = t ? 'Görevi düzenle' : 'Yeni görev'; whoOpts($('tkTo'), false);
  $('tkT').value = t?.text || ''; $('tkTo').value = t?.to_user || partner() || S.me; $('tkN').value = t?.note || ''; $('tkP').value = t?.place || '';
  $('tkD').value = t?.due || ''; $('tkTm').value = t?.due_time || ''; $('tkErr').textContent = ''; $('tkDel').hidden = !t; $('tkDlg').showModal(); setTimeout(() => $('tkT').focus(), 50);
}
$('tkAdd').onclick = () => openTask(null);
$('tkX').onclick = () => $('tkDlg').close();
$('tkF').onsubmit = async e => {
  e.preventDefault(); const text = $('tkT').value.trim(); if (!text) { $('tkErr').textContent = 'Görevi yazman gerekiyor.'; $('tkT').focus(); return; }
  const to = $('tkTo').value || S.me; const row = { text, to_user: to, note: $('tkN').value.trim(), place: $('tkP').value.trim(), due: $('tkD').value || null, due_time: $('tkD').value ? $('tkTm').value : '' };
  $('tkDlg').close();
  if (tkEdit) { await upd('tasks', tkEdit, row); toast('Görev güncellendi'); }
  else if (await ins('tasks', row)) toast(to === S.me ? 'Görev eklendi' : 'Görev ' + nameOf(to) + ' kişisine gönderildi');
};
$('tkDel').onclick = async () => { if (!tkEdit) return; if (!(await confirmBox('Bu görev silinsin mi?', 'Sil'))) return; $('tkDlg').close(); await del('tasks', tkEdit); toast('Görev silindi'); };
$('tkL').onchange = e => { const c = e.target.closest('[data-tk]'); if (c) upd('tasks', c.dataset.tk, { done: c.checked }); };
$('tkL').onclick = e => { const b = e.target.closest('[data-tkdel]'); if (b) return del('tasks', b.dataset.tkdel); const o = e.target.closest('[data-tkopen]'); if (o) openTask(S.tasks.find(t => t.id === o.dataset.tkopen)); };
document.addEventListener('click', e => { const o = e.target.closest('[data-caltk]'); if (o) openTask(S.tasks.find(t => t.id === o.dataset.caltk)); });
// takvim: tarihli görevler sadece görevi alan kişiye
const myTasksOn = day => S.tasks.filter(t => t.to_user === S.me && !t.done && t.due === day).sort((a, b) => (a.due_time || '').localeCompare(b.due_time || ''));
function tkLi(t, showDate) { return `<li><div class="t" data-caltk="${esc(t.id)}" style="cursor:pointer"><b>${esc(t.text)}</b><div class="s">${showDate ? esc(trDate(t.due)) + ' · ' : ''}${t.due_time ? esc(t.due_time) : 'Tüm gün'}${t.place ? ' · 📍 ' + esc(t.place) : ''}${t.from_user && t.from_user !== S.me ? ' · ' + esc(nameOf(t.from_user)) + ' gönderdi' : ''}</div></div><span class="pill tk">Görev</span></li>`; }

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

/* ---------- finance: helpers ---------- */
const CUR = { TRY: '₺ Türk lirası', USD: '$ Dolar', EUR: '€ Euro', GBP: '£ Sterlin', XAU: 'Gram altın' };
const ACC_T = { nakit: 'Nakit', banka: 'Banka', kart: 'Kredi kartı', birikim: 'Birikim' };
const PALETTE = ['#6cbe92', '#a9cdb8', '#e8b04b', '#e2725b', '#5b9bd5', '#d16ba5', '#f2c94c', '#9b7be0', '#4fc1c6', '#f08a5d', '#93ab9d', '#c9d46c'];
const todayS = () => ymd(new Date());
function num(v) { let s = String(v ?? '').trim().replace(/\s|₺/g, ''); if (!s) return NaN; if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); return Number(s); }
function money(n, cur = 'TRY', dec = 2) { n = +n || 0; if (cur === 'XAU') return n.toLocaleString('tr-TR', { maximumFractionDigits: 3 }) + ' gr altın'; try { return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: cur, maximumFractionDigits: dec, minimumFractionDigits: dec ? undefined : 0 }).format(n); } catch (e) { return n.toFixed(2) + ' ' + cur; } }
const accById = id => S.accounts.find(a => a.id === id);
const curOf = t => accById(t.account_id)?.currency || 'TRY';
function rate(cur) { if (!cur || cur === 'TRY') return 1; const r = S.rates.find(x => x.code === cur); return r ? +r.try_rate : null; }
function toTRY(amount, cur) { const r = rate(cur); return r == null ? 0 : (+amount || 0) * r; }
const txTRY = t => toTRY(t.amount, curOf(t));
const cats = kind => S.categories.filter(c => c.kind === kind && !c.archived).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'tr'));
function catColor(name, kind) { const c = S.categories.find(x => x.name === name && x.kind === (kind || 'gider')); return c?.color || '#93ab9d'; }
const catNames = kind => { const l = cats(kind).map(c => c.name); return l.length ? l : (kind === 'gider' ? CATS_OUT : CATS_IN); };
const activeAccs = () => S.accounts.filter(a => !a.archived).sort((a, b) => a.sort - b.sort || ts(a.created_at) - ts(b.created_at));
const accOpts = (sel, withNone) => (withNone ? '<option value="">Hesap seçme</option>' : '') + activeAccs().map(a => `<option value="${esc(a.id)}" ${a.id === sel ? 'selected' : ''}>${esc(a.name)}${a.currency !== 'TRY' ? ' (' + esc(a.currency) + ')' : ''}</option>`).join('');
function addMonths(dateS, n) { const d = parseD(dateS); const day = d.getDate(); const t = new Date(d.getFullYear(), d.getMonth() + n, 1); const last = new Date(t.getFullYear(), t.getMonth() + 1, 0).getDate(); t.setDate(Math.min(day, last)); return ymd(t); }
async function tick() { try { await sb.rpc('finance_tick'); } catch (e) {} }

/* ---------- generic form dialog ---------- */
let fSave = null, fDelete = null;
function openForm(title, html, onSave, onDelete, okText) {
  $('fH').textContent = title; $('fBody').innerHTML = html; if ($('fDlg').open) resnap($('fDlg')); $('fErr').textContent = ''; fSave = onSave; fDelete = onDelete;
  $('fDel').hidden = !onDelete; $('fOk').hidden = !onSave; $('fOk').textContent = okText || 'Kaydet'; if (!$('fDlg').open) $('fDlg').showModal();
}
const fv = id => $(id)?.value ?? '';
$('fX').onclick = () => $('fDlg').close();
$('fF').onsubmit = async e => { e.preventDefault(); if (!fSave) return; try { const r = await fSave(); if (r !== false) $('fDlg').close(); } catch (err) { $('fErr').textContent = err.message || String(err); } };
$('fDel').onclick = async () => { if (!fDelete) return; const r = await fDelete(); if (r !== false) $('fDlg').close(); };
function need(cond, msg) { if (!cond) throw new Error(msg); }
async function q(p) { const { data, error } = await p; if (error) throw error; return data; }

/* ---------- accordion ---------- */
function setAcc(which) {
  document.querySelectorAll('#v-butce [data-acc]').forEach(sec => { const on = sec.dataset.acc === which; sec.querySelector('.acchead').setAttribute('aria-expanded', on); sec.querySelector('.accbody').hidden = !on; });
  ls.set('acc', which); renderFinance();
}
document.querySelectorAll('#v-butce [data-acc] .acchead').forEach(h => h.onclick = () => { const sec = h.closest('[data-acc]'); setAcc(sec.querySelector('.accbody').hidden ? sec.dataset.acc : ''); });
const isOpen = k => { const s = document.querySelector(`#v-butce [data-acc="${k}"] .accbody`); return s && !s.hidden; };

/* ---------- budget month ---------- */
let bM = new Date(); bM.setDate(1); let txKind = 'gider';
function setTxForm() {
  const tr = txKind === 'transfer';
  $('txC').hidden = tr; $('txC').innerHTML = tr ? '' : catNames(txKind).map(x => `<option>${esc(x)}</option>`).join('');
  const keepA = $('txAcc').value, keepT = $('txTo').value;
  $('txAcc').innerHTML = accOpts(keepA, !tr); $('txTo').innerHTML = accOpts(keepT, false);
  if (!keepA && activeAccs()[0] && tr) $('txAcc').value = activeAccs()[0].id;
  $('txAccL').textContent = tr ? 'Hangi hesaptan' : 'Hesap'; $('txToBox').hidden = !tr;
  const a = accById($('txAcc').value), b = accById($('txTo').value);
  $('txToAmtBox').hidden = !(tr && a && b && a.currency !== b.currency);
  const kart = txKind === 'gider' && a?.type === 'kart'; $('txInstBox').hidden = !kart;
  if (kart && $('txInst').options.length < 2) $('txInst').innerHTML = '<option value="1">Tek çekim</option>' + [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24].map(n => `<option value="${n}">${n} taksit</option>`).join('');
  $('txA').placeholder = 'Tutar' + (a && a.currency !== 'TRY' ? ' (' + a.currency + ')' : ' (₺)');
}
$('txK').onclick = e => { const b = e.target.closest('button'); if (!b) return; txKind = b.dataset.k; [...$('txK').children].forEach(x => x.classList.toggle('on', x === b)); setTxForm(); };
$('txAcc').onchange = setTxForm; $('txTo').onchange = setTxForm;
$('txD').value = todayS();
$('bpm').onclick = () => { bM.setMonth(bM.getMonth() - 1); renderBudget(); };
$('bnm').onclick = () => { bM.setMonth(bM.getMonth() + 1); renderBudget(); };
$('txF').onsubmit = async e => {
  e.preventDefault(); const amount = Math.round(num($('txA').value) * 100) / 100; if (!(amount > 0)) { toast('Geçerli bir tutar yaz'); return; }
  const date = $('txD').value || todayS(), note = $('txN').value.trim(), account_id = $('txAcc').value || null, payee = $('txP').value.trim().slice(0, 80), tags = parseTags($('txTg').value);
  try {
    if (txKind === 'transfer') {
      const to = $('txTo').value; if (!account_id || !to || to === account_id) { toast('İki farklı hesap seç'); return; }
      const toAmt = $('txToAmtBox').hidden ? null : num($('txToAmt').value); if (!$('txToAmtBox').hidden && !(toAmt > 0)) { toast('Karşı hesaba geçen tutarı yaz'); return; }
      await q(sb.from('tx').insert({ kind: 'transfer', amount, cat: 'Aktarım', date, note, payee, tags, account_id, to_account_id: to, to_amount: toAmt }));
    } else {
      const n = +($('txInstBox').hidden ? 1 : $('txInst').value) || 1;
      if (n > 1) {
        const g = crypto.randomUUID(); const per = Math.floor(amount / n * 100) / 100; const first = Math.round((amount - per * (n - 1)) * 100) / 100;
        await q(sb.from('tx').insert(Array.from({ length: n }, (_, i) => ({ kind: 'gider', amount: i ? per : first, cat: $('txC').value, date: addMonths(date, i), note: (note ? note + ' · ' : '') + `taksit ${i + 1}/${n}`, payee, tags, account_id, group_id: g, inst_no: i + 1, inst_total: n }))));
      } else await q(sb.from('tx').insert({ kind: txKind, amount, cat: $('txC').value, date, note, payee, tags, account_id }));
    }
    $('txA').value = ''; $('txN').value = ''; $('txP').value = ''; $('txTg').value = ''; $('txToAmt').value = ''; $('txInst').value = '1'; await reload('tx'); toast('Kaydedildi');
  } catch (err) { fail(err); }
};
function txLine(t, showDate) {
  const a = accById(t.account_id), b = accById(t.to_account_id), cur = curOf(t);
  const extra = (t.payee ? ' · ' + esc(t.payee) : '') + (t.note ? ' · ' + esc(t.note) : '') + (t.tags || []).map(x => `<span class="tag">#${esc(x)}</span>`).join('');
  if (t.kind === 'transfer') return `<li><div class="t" data-txed="${esc(t.id)}"><b>Aktarım</b> · ${esc(a?.name || '?')} → ${esc(b?.name || '?')}${extra}<div class="s">${esc(trDate(t.date))} · ${esc(nameOf(t.by))}</div></div><span>${esc(money(t.amount, cur))}</span><button class="icon" data-txdel="${esc(t.id)}" aria-label="Sil">✕</button></li>`;
  return `<li><div class="t" data-txed="${esc(t.id)}"><b><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${esc(catColor(t.cat, t.kind))};margin-inline-end:6px"></i>${esc(t.cat)}</b>${extra}<div class="s">${showDate !== false ? esc(trDate(t.date)) + ' · ' : ''}${esc(nameOf(t.by))}${a ? ' · ' + esc(a.name) : ''}${t.recurring_id ? ' · düzenli' : ''}</div></div><span class="${t.kind === 'gelir' ? 'plus' : 'minus'}">${t.kind === 'gelir' ? '+' : '−'}${esc(money(t.amount, cur))}</span><button class="icon" data-txdel="${esc(t.id)}" aria-label="Sil">✕</button></li>`;
}
function renderBudget() {
  if (!$('txAcc').options.length || $('txC').options.length === 0 && txKind !== 'transfer') setTxForm();
  const pre = bM.getFullYear() + '-' + pad(bM.getMonth() + 1); $('bmon').textContent = AY[bM.getMonth()] + ' ' + bM.getFullYear();
  const l = S.tx.filter(t => (t.date || '').startsWith(pre)).sort((a, b) => b.date.localeCompare(a.date) || (ts(b.created_at) - ts(a.created_at)));
  const inn = l.filter(t => t.kind === 'gelir').reduce((s, t) => s + txTRY(t), 0), out = l.filter(t => t.kind === 'gider').reduce((s, t) => s + txTRY(t), 0);
  $('sIn').textContent = tl0(inn); $('sOut').textContent = tl0(out); $('sNet').textContent = tl0(inn - out); $('sNet').className = inn - out < 0 ? 'minus' : 'plus';
  const by = {}; l.filter(t => t.kind === 'gider').forEach(t => by[t.cat] = (by[t.cat] || 0) + txTRY(t));
  const rows = cats('gider').filter(c => by[c.name] || c.monthly_limit).map(c => [c.name, by[c.name] || 0, +c.monthly_limit || 0, c.color]);
  Object.keys(by).filter(k => !rows.some(r => r[0] === k)).forEach(k => rows.push([k, by[k], 0, catColor(k)]));
  rows.sort((a, b) => b[1] - a[1]); const mx = Math.max(1, ...rows.map(r => r[1]));
  $('bars').innerHTML = rows.length ? rows.map(([k, v, lim, col]) => { const p = lim ? v / lim : v / mx; const cls = lim ? (p >= 1 ? 'over' : p >= .8 ? 'warn' : '') : ''; return `<div class="lim"><div class="h"><b><i style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${esc(col)};margin-inline-end:6px"></i>${esc(k)}</b><span>${esc(tl(v))}${lim ? ` / ${esc(tl0(lim))} <span class="tag">%${Math.round(p * 100)}</span>` : ''}</span></div><div class="prog ${cls}"><span style="width:${Math.min(100, Math.max(1, p * 100))}%;${lim ? '' : 'background:' + esc(col)}"></span></div></div>`; }).join('') : '<p class="empty">Bu ay gider yok. “Düzenle” ile kategorilere aylık limit koyabilirsin.</p>';
  $('txL').innerHTML = l.length ? l.map(t => txLine(t)).join('') : '<li class="empty">Bu ay kayıt yok.</li>';
  const now = new Date(), cur = bM.getFullYear() === now.getFullYear() && bM.getMonth() === now.getMonth();
  $('bDaily').hidden = !cur;
  if (cur) {
    const daysLeft = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1, left = inn - out;
    const lims = rows.filter(r => r[2]); const limLeft = lims.reduce((s, r) => s + Math.max(0, r[2] - r[1]), 0);
    $('bDaily').textContent = `Ay sonuna ${daysLeft} gün var. ` + (left > 0 ? `Bu ayın gelirinden kalanla günde ${tl0(left / daysLeft)} harcayabilirsiniz.` : inn ? 'Bu ay giderler geliri geçti.' : 'Bu ay için henüz gelir girilmedi.') + (lims.length ? ` Limit konan kategorilerde günde ${tl0(limLeft / daysLeft)} kaldı.` : '');
  }
  fillPayees();
}
async function delTx(id) {
  const t = S.tx.find(x => x.id === id); if (!t) return;
  if (t.group_id) { if (!(await confirmBox(`Bu alışverişin ${t.inst_total} taksitinin hepsi silinecek.`, 'Hepsini sil', 'Taksitli alışverişi sil'))) return false; try { await q(sb.from('tx').delete().eq('group_id', t.group_id)); await reload('tx'); toast('Taksitler silindi'); } catch (e) { fail(e); } return; }
  try { await q(sb.from('tx').delete().eq('id', id)); const b = S.bills.find(x => x.tx_id === id); if (b) await q(sb.from('bills').update({ paid: false, paid_at: null, tx_id: null }).eq('id', b.id)); await reload('tx'); } catch (e) { fail(e); }
}
document.addEventListener('click', e => { const b = e.target.closest('[data-txdel]'); if (b) return delTx(b.dataset.txdel); const ed = e.target.closest('[data-txed]'); if (ed) { const t = S.tx.find(x => x.id === ed.dataset.txed); if (t) txForm(t); } });

/* ---------- işlem düzenleme, kopyalama, etiketler, kime / nereye ---------- */
const parseTags = v => [...new Set(String(v || '').split(',').map(x => x.trim().replace(/^#/, '').slice(0, 40)).filter(Boolean))].slice(0, 12);
const allTags = () => { const c = {}; S.tx.forEach(t => (t.tags || []).forEach(x => c[x] = (c[x] || 0) + 1)); return Object.keys(c).sort((a, b) => c[b] - c[a] || a.localeCompare(b, 'tr')); };
const allPayees = () => { const c = {}; S.tx.forEach(t => { if (t.payee) c[t.payee] = (c[t.payee] || 0) + 1; }); return Object.keys(c).sort((a, b) => c[b] - c[a]); };
let payeeSig = '';
function fillPayees() { const l = allPayees().slice(0, 300); const sig = l.join('|'); if (sig === payeeSig) return; payeeSig = sig; $('payeeList').innerHTML = l.map(p => `<option value="${esc(p)}">`).join(''); }
// aynı yere daha önce yapılan son kaydın kategorisini öner
function lastFor(payee, kind) { const p = (payee || '').trim().toLocaleLowerCase('tr'); if (!p) return null; return S.tx.filter(t => t.kind === kind && (t.payee || '').toLocaleLowerCase('tr') === p).sort((a, b) => b.date.localeCompare(a.date))[0] || null; }
$('txP').addEventListener('change', () => { if (txKind === 'transfer') return; const t = lastFor($('txP').value, txKind); if (t && [...$('txC').options].some(o => o.value === t.cat)) $('txC').value = t.cat; if (t && !$('txTg').value.trim() && (t.tags || []).length) $('txTg').value = t.tags.join(', '); });
const KIND_T = { gider: 'Gider', gelir: 'Gelir', transfer: 'Aktarım' };
function txForm(t, copy) {
  const isNew = !t || copy; let kind = t?.kind || 'gider';
  const tagChips = () => allTags().slice(0, 24).map(x => `<button type="button" class="ghost" data-tg="${esc(x)}">#${esc(x)}</button>`).join('');
  openForm(copy ? 'Kaydın kopyası' : t ? 'Kaydı düzenle' : 'Yeni kayıt', `<div class="seg" id="fK">${Object.entries(KIND_T).map(([k, v]) => `<button type="button" data-k="${k}" class="${k === kind ? 'on' : ''}">${v}</button>`).join('')}</div>
    ${t?.group_id && !copy ? `<p class="msg">Bu, ${t.inst_total} taksitli bir alışverişin ${t.inst_no}. taksiti. Sadece bu taksit değişir.</p>` : ''}
    ${t?.recurring_id && !copy ? '<p class="msg">Bu kayıt düzenli ödemeden geldi. Burada yaptığın değişiklik sadece bu kaydı etkiler.</p>' : ''}
    <div class="row"><div><label for="fA">Tutar</label><input id="fA" inputmode="decimal" required value="${t ? esc(String(+t.amount).replace('.', ',')) : ''}"></div><div><label for="fD">Tarih</label><input id="fD" type="date" value="${esc(copy ? todayS() : t?.date || todayS())}"></div></div>
    <div class="row"><div id="fCBox"><label for="fC">Kategori</label><select id="fC"></select></div><div><label for="fAc" id="fAcL">Hesap</label><select id="fAc"></select></div><div id="fToBox"><label for="fTo">Hangi hesaba</label><select id="fTo"></select></div></div>
    <div id="fTABox"><label for="fTA">Karşı hesaba geçen tutar</label><input id="fTA" inputmode="decimal" value="${t?.to_amount != null ? esc(String(+t.to_amount).replace('.', ',')) : ''}"></div>
    <label for="fP">Kime / nereye</label><input id="fP" list="payeeList" maxlength="80" autocomplete="off" value="${esc(t?.payee || '')}" placeholder="ör. Migros, Ev sahibi, İşyeri">
    <label for="fNo">Açıklama</label><input id="fNo" maxlength="140" value="${esc(t?.note || '')}">
    <label for="fTg">Etiketler (virgülle ayır)</label><input id="fTg" autocomplete="off" value="${esc((t?.tags || []).join(', '))}" placeholder="ör. tatil, okul">
    <div class="chips" id="fTgS">${tagChips()}</div>
    ${t && !copy ? `<div class="right" style="justify-content:flex-start"><button type="button" class="ghost" id="fCopy">Kopyasını oluştur</button></div><p class="msg">${esc(nameOf(t.by))} ekledi · ${esc(new Date(t.created_at).toLocaleString('tr-TR'))}</p>` : ''}`,
    async () => {
      const amount = Math.round(num(fv('fA')) * 100) / 100; need(amount > 0, 'Geçerli bir tutar yaz');
      const tr = kind === 'transfer', account_id = fv('fAc') || null, to = tr ? fv('fTo') || null : null;
      if (tr) need(account_id && to && to !== account_id, 'İki farklı hesap seç');
      const toAmt = tr && !$('fTABox').hidden && fv('fTA').trim() ? num(fv('fTA')) : null; need(toAmt == null || toAmt > 0, 'Karşı tutar geçerli değil');
      const row = { kind, amount, date: fv('fD') || todayS(), cat: tr ? 'Aktarım' : fv('fC'), account_id, to_account_id: to, to_amount: toAmt, payee: fv('fP').trim().slice(0, 80), note: fv('fNo').trim().slice(0, 140), tags: parseTags(fv('fTg')) };
      if (isNew) await q(sb.from('tx').insert(row));
      else { await q(sb.from('tx').update(row).eq('id', t.id)); const b = S.bills.find(x => x.tx_id === t.id); if (b && +b.amount !== amount) { await q(sb.from('bills').update({ amount }).eq('id', b.id)); await reload('bills'); } }
      await reload('tx'); toast(isNew ? 'Kaydedildi' : 'Değişiklik kaydedildi');
    },
    t && !copy ? async () => { if (t.group_id) return await delTx(t.id); if (!(await confirmBox('Bu kayıt silinecek.', 'Sil'))) return false; await delTx(t.id); } : null);
  const sync = () => {
    const tr = kind === 'transfer'; $('fCBox').hidden = tr; $('fToBox').hidden = !tr; $('fAcL').textContent = tr ? 'Hangi hesaptan' : 'Hesap';
    const keepC = $('fC').value || t?.cat, keepA = $('fAc').value || t?.account_id || '', keepT = $('fTo').value || t?.to_account_id || '';
    $('fC').innerHTML = tr ? '' : catNames(kind).concat(t && t.kind === kind && !catNames(kind).includes(t.cat) ? [t.cat] : []).map(c => `<option ${c === keepC ? 'selected' : ''}>${esc(c)}</option>`).join('');
    $('fAc').innerHTML = accOpts(keepA, !tr); $('fTo').innerHTML = accOpts(keepT, false);
    const a = accById($('fAc').value), b = accById($('fTo').value); $('fTABox').hidden = !(tr && a && b && a.currency !== b.currency);
  };
  sync();
  $('fK').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; kind = b.dataset.k; [...$('fK').children].forEach(x => x.classList.toggle('on', x === b)); sync(); };
  $('fAc').onchange = sync; $('fTo').onchange = sync;
  $('fP').onchange = () => { if (kind === 'transfer' || !isNew) return; const p = lastFor(fv('fP'), kind); if (p && [...$('fC').options].some(o => o.value === p.cat)) $('fC').value = p.cat; };
  $('fTgS').onclick = e => { const b = e.target.closest('[data-tg]'); if (!b) return; const l = parseTags(fv('fTg')); if (!l.includes(b.dataset.tg)) l.push(b.dataset.tg); $('fTg').value = l.join(', '); };
  if ($('fCopy')) $('fCopy').onclick = () => txForm(t, true);
}

/* ---------- Excel / CSV indirme ---------- */
function csvDownload(list, name) {
  const cell = v => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = "'" + v; return /[";\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const n = v => v == null || v === '' ? '' : String(Math.round(+v * 100) / 100).replace('.', ',');
  const head = ['Tarih', 'Tür', 'Tutar', 'Para birimi', 'Tutar (₺)', 'Kategori', 'Kime / nereye', 'Açıklama', 'Etiketler', 'Hesap', 'Karşı hesap', 'Karşı tutar', 'Taksit', 'Ekleyen'];
  const rows = list.slice().sort((a, b) => a.date.localeCompare(b.date)).map(t => [t.date, KIND_T[t.kind] || t.kind, n(t.amount), curOf(t), n(txTRY(t)), t.kind === 'transfer' ? '' : t.cat, t.payee || '', t.note || '', (t.tags || []).join(', '), accById(t.account_id)?.name || '', accById(t.to_account_id)?.name || '', n(t.to_amount), t.inst_total ? t.inst_no + '/' + t.inst_total : '', nameOf(t.by)]);
  const txt = '\ufeff' + [head, ...rows].map(r => r.map((v, i) => [2, 4, 11].includes(i) ? v : cell(v)).join(';')).join('\r\n');
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'text/csv;charset=utf-8' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  toast(rows.length + ' kayıt indirildi');
}

/* ---------- categories ---------- */
let catKind = 'gider';
function catListForm() {
  const l = S.categories.filter(c => c.kind === catKind).sort((a, b) => a.archived - b.archived || a.sort - b.sort);
  openForm('Kategoriler', `<div class="seg" id="ckSeg"><button type="button" data-k="gider" class="${catKind === 'gider' ? 'on' : ''}">Gider</button><button type="button" data-k="gelir" class="${catKind === 'gelir' ? 'on' : ''}">Gelir</button></div>
    <ul class="list" style="margin-top:8px">${l.map(c => `<li><i style="width:14px;height:14px;border-radius:4px;background:${esc(c.color)};flex:none"></i><div class="t"><span>${esc(c.name)}</span>${c.archived ? '<span class="tag">gizli</span>' : ''}<div class="s">${c.monthly_limit ? 'Aylık limit ' + esc(tl0(c.monthly_limit)) : 'Limit yok'}</div></div><button type="button" class="ghost" data-cat="${esc(c.id)}">Düzenle</button></li>`).join('')}</ul>
    <div class="right"><button type="button" id="catNew">+ Yeni kategori</button></div>`, null, null);
  $('ckSeg').onclick = e => { const b = e.target.closest('[data-k]'); if (b) { catKind = b.dataset.k; catListForm(); } };
  $('fBody').querySelectorAll('[data-cat]').forEach(b => b.onclick = () => catForm(S.categories.find(c => c.id === b.dataset.cat)));
  $('catNew').onclick = () => catForm(null);
}
function colorPicker(sel) { return `<div class="clrs" id="clrs">${PALETTE.map(c => `<button type="button" data-c="${c}" class="${c === sel ? 'on' : ''}" style="background:${c}" aria-label="Renk ${c}"></button>`).join('')}</div><input type="hidden" id="fColor" value="${esc(sel)}">`; }
function bindColor() { $('clrs').onclick = e => { const b = e.target.closest('[data-c]'); if (!b) return; $('fColor').value = b.dataset.c; $('clrs').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); }; }
function catForm(c) {
  openForm(c ? 'Kategoriyi düzenle' : 'Yeni ' + (catKind === 'gider' ? 'gider' : 'gelir') + ' kategorisi', `<label for="fN">Ad</label><input id="fN" maxlength="40" value="${esc(c?.name || '')}" required>
    <label>Renk</label>${colorPicker(c?.color || PALETTE[S.categories.length % PALETTE.length])}
    ${(c?.kind || catKind) === 'gider' ? `<label for="fL">Aylık limit (₺, boş = limit yok)</label><input id="fL" inputmode="decimal" value="${c?.monthly_limit ? esc(String(+c.monthly_limit)) : ''}">` : ''}
    ${c ? `<label><input type="checkbox" id="fArc" ${c.archived ? 'checked' : ''} style="width:auto;min-height:auto"> Listelerde gizle (eski kayıtlar silinmez)</label>` : ''}`,
    async () => {
      const name = fv('fN').trim(); need(name, 'Bir ad yaz'); const lim = $('fL') && fv('fL').trim() ? num(fv('fL')) : null; need(lim == null || lim >= 0, 'Limit geçerli değil');
      const kind = c?.kind || catKind; need(!S.categories.some(x => x.kind === kind && x.name.toLocaleLowerCase('tr') === name.toLocaleLowerCase('tr') && x.id !== c?.id), 'Bu adda kategori zaten var');
      const row = { name, color: fv('fColor'), monthly_limit: lim, archived: !!$('fArc')?.checked };
      if (c) { await q(sb.from('categories').update(row).eq('id', c.id)); if (c.name !== name) { for (const t of ['tx', 'recurring', 'bills']) await q(sb.from(t).update({ cat: name }).eq('cat', c.name).eq(t === 'bills' ? 'cat' : 'kind', t === 'bills' ? c.name : kind)); } }
      else await q(sb.from('categories').insert({ ...row, kind, sort: 100 + S.categories.length }));
      await reload('categories'); if (c && c.name !== name) { await reload('tx'); await reload('recurring'); await reload('bills'); }
      setTimeout(catListForm, 0); return false;
    }, null);
  bindColor();
}
$('catEdit').onclick = () => { catKind = 'gider'; catListForm(); };

/* ---------- accounts ---------- */
function accStats(a) {
  const today = todayS(); let bal = +a.opening || 0, future = 0;
  for (const t of S.tx) {
    const past = t.date <= today;
    if (t.account_id === a.id) { const v = +t.amount || 0; if (t.kind === 'gelir') past && (bal += v); else if (t.kind === 'gider') past ? (bal -= v) : (future += v); else if (t.kind === 'transfer') past && (bal -= v); }
    if (t.kind === 'transfer' && t.to_account_id === a.id && past) bal += (t.to_amount != null ? +t.to_amount : +t.amount || 0);
  }
  const r = { bal, future };
  if (a.type === 'kart') {
    const d = new Date(); const sd = a.statement_day || 1; let start = new Date(d.getFullYear(), d.getMonth(), sd + 1); if (start > d) start = new Date(d.getFullYear(), d.getMonth() - 1, sd + 1);
    const ss = ymd(start); r.period = S.tx.filter(t => t.account_id === a.id && t.kind === 'gider' && t.date >= ss && t.date <= today).reduce((s, t) => s + (+t.amount || 0), 0);
    r.used = Math.max(0, -bal) + future;
    if (a.due_day) { let due = new Date(d.getFullYear(), d.getMonth(), a.due_day); if (ymd(due) < today) due = new Date(d.getFullYear(), d.getMonth() + 1, a.due_day); r.due = ymd(due); }
  }
  return r;
}
function renderAccounts() {
  let net = 0, card = 0;
  const html = activeAccs().map(a => {
    const st = accStats(a), tr = toTRY(st.bal, a.currency); net += tr; if (a.type === 'kart') card += Math.max(0, -tr) + toTRY(st.future, a.currency);
    const lim = +a.card_limit || 0, p = lim ? st.used / lim : 0;
    return `<button type="button" class="acard" data-acc-id="${esc(a.id)}" style="border-inline-start:5px solid ${esc(a.color)}"><span class="t"><b>${esc(a.name)}<span class="tag">${esc(ACC_T[a.type])}</span></b><span class="bal ${st.bal < 0 ? 'minus' : ''}">${esc(money(st.bal, a.currency))}</span></span>
      ${a.currency !== 'TRY' ? `<span class="s">≈ ${esc(tl0(tr))}${rate(a.currency) == null ? ' · kur girilmemiş' : ''}</span>` : ''}
      ${a.type === 'kart' ? `<span class="s">Bu dönem harcama ${esc(money(st.period, a.currency))}${st.future ? ' · gelecek taksitler ' + esc(money(st.future, a.currency)) : ''}${st.due ? ' · son ödeme ' + esc(trDate(st.due)) : ''}</span>${lim ? `<span class="s">Limit kullanımı ${esc(money(st.used, a.currency, 0))} / ${esc(money(lim, a.currency, 0))} · boş ${esc(money(Math.max(0, lim - st.used), a.currency, 0))}</span><span class="prog ${p >= 1 ? 'over' : p >= .8 ? 'warn' : ''}"><span style="width:${Math.min(100, p * 100)}%"></span></span>` : ''}` : ''}</button>`;
  }).join('');
  $('accL').innerHTML = html || '<p class="empty">Henüz hesap yok.</p>'; $('aNet').textContent = tl0(net); $('aCard').textContent = tl0(card);
}
$('accL').onclick = e => { const b = e.target.closest('[data-acc-id]'); if (b) accForm(accById(b.dataset.accId)); };
$('accAdd').onclick = () => accForm(null);
function accForm(a) {
  const t = a?.type || 'banka';
  openForm(a ? 'Hesabı düzenle' : 'Yeni hesap', `<label for="fN">Ad</label><input id="fN" maxlength="40" required value="${esc(a?.name || '')}" placeholder="ör. Ziraat, Bonus kart, Altın">
    <div class="row"><div><label for="fT">Tür</label><select id="fT">${Object.entries(ACC_T).map(([k, v]) => `<option value="${k}" ${k === t ? 'selected' : ''}>${v}</option>`).join('')}</select></div>
    <div><label for="fC">Para birimi</label><select id="fC">${Object.entries(CUR).map(([k, v]) => `<option value="${k}" ${k === (a?.currency || 'TRY') ? 'selected' : ''}>${v}</option>`).join('')}</select></div></div>
    <label for="fO">Açılış bakiyesi${t === 'kart' ? ' (kart borcu varsa eksi yaz, ör. -2500)' : ''}</label><input id="fO" inputmode="decimal" value="${a ? esc(String(+a.opening)) : '0'}">
    <div id="fCard" ${t === 'kart' ? '' : 'hidden'}><div class="row"><div><label for="fLim">Kart limiti</label><input id="fLim" inputmode="decimal" value="${a?.card_limit ? esc(String(+a.card_limit)) : ''}"></div><div><label for="fSd">Hesap kesim günü</label><input id="fSd" type="number" min="1" max="31" value="${a?.statement_day || ''}"></div><div><label for="fDd">Son ödeme günü</label><input id="fDd" type="number" min="1" max="31" value="${a?.due_day || ''}"></div></div></div>
    <label>Renk</label>${colorPicker(a?.color || PALETTE[S.accounts.length % PALETTE.length])}
    ${a ? `<label><input type="checkbox" id="fArc" ${a.archived ? 'checked' : ''} style="width:auto;min-height:auto"> Hesabı kapat (gizle, kayıtlar kalır)</label>` : ''}`,
    async () => {
      const name = fv('fN').trim(); need(name, 'Bir ad yaz'); const opening = num(fv('fO') || '0'); need(!isNaN(opening), 'Açılış bakiyesi geçerli değil');
      const type = fv('fT'); const row = { name, type, currency: fv('fC'), opening, color: fv('fColor'), archived: !!$('fArc')?.checked, card_limit: type === 'kart' && fv('fLim') ? num(fv('fLim')) : null, statement_day: type === 'kart' && fv('fSd') ? +fv('fSd') : null, due_day: type === 'kart' && fv('fDd') ? +fv('fDd') : null };
      if (a) await q(sb.from('accounts').update(row).eq('id', a.id)); else await q(sb.from('accounts').insert({ ...row, sort: S.accounts.length }));
      await reload('accounts'); setTxForm(); toast('Hesap kaydedildi');
    }, null);
  bindColor(); $('fT').onchange = () => { $('fCard').hidden = fv('fT') !== 'kart'; };
}
$('rateEdit').onclick = () => {
  const codes = ['USD', 'EUR', 'GBP', 'XAU']; const r = c => S.rates.find(x => x.code === c);
  openForm('Döviz ve altın kurları', `<p class="msg" style="margin-top:0">1 birimin kaç ₺ ettiği. Toplamlar bu kurlarla ₺'ye çevrilir.</p>${codes.map(c => `<label for="fr${c}">${CUR[c]}${r(c) ? ` <span class="s" style="font-weight:400;color:var(--mut)">· ${esc(new Date(r(c).updated_at).toLocaleString('tr-TR'))}</span>` : ''}</label><input id="fr${c}" inputmode="decimal" value="${r(c) ? esc(String(+r(c).try_rate)) : ''}">`).join('')}
    <div class="right" style="justify-content:flex-start"><button type="button" class="ghost" id="frNet">Dolar, euro, sterlini internetten al</button></div><p class="msg">Gram altın fiyatını kendin yazmalısın.</p>`,
    async () => { const rows = codes.filter(c => fv('fr' + c).trim()).map(c => ({ code: c, try_rate: num(fv('fr' + c)), updated_at: new Date().toISOString() })); need(rows.every(x => x.try_rate > 0), 'Kurlar geçerli değil'); if (rows.length) await q(sb.from('rates').upsert(rows)); await reload('rates'); toast('Kurlar kaydedildi'); }, null);
  $('frNet').onclick = async () => { try { for (const c of ['USD', 'EUR', 'GBP']) { const j = await (await fetch('https://api.frankfurter.app/latest?from=' + c + '&to=TRY')).json(); if (j?.rates?.TRY) $('fr' + c).value = String(j.rates.TRY).replace('.', ','); } toast('Kurlar alındı, kaydetmeyi unutma'); } catch (e) { toast('Kurlar alınamadı'); } };
};

/* ---------- reports ---------- */
let rpP = 'ay', rpRef = new Date(), rpK = 'gider', rpG = 'cat', pieSel = null, rpList = [];
$('rpG').onclick = e => { const b = e.target.closest('[data-g]'); if (!b) return; rpG = b.dataset.g; pieSel = null; [...$('rpG').children].forEach(x => x.classList.toggle('on', x === b)); renderReports(); };
const NO_PAYEE = '(belirtilmemiş)', NO_TAG = '(etiketsiz)';
const grpKeys = t => rpG === 'payee' ? [t.payee || NO_PAYEE] : rpG === 'tag' ? ((t.tags || []).length ? t.tags : [NO_TAG]) : [t.cat];
$('rpCsv').onclick = () => csvDownload(rpList, 'buddhahome-rapor-' + todayS() + '.csv');
$('allCsv').onclick = () => csvDownload(S.tx, 'buddhahome-tum-kayitlar-' + todayS() + '.csv');
['rpCat', 'rpWho', 'rpAcc', 'rpTag', 'rpQ', 'rpFrom', 'rpTo'].forEach(id => $(id).addEventListener('input', () => { pieSel = null; renderReports(); }));
$('rpP').onclick = e => { const b = e.target.closest('[data-p]'); if (!b) return; rpP = b.dataset.p; rpRef = new Date(); [...$('rpP').children].forEach(x => x.classList.toggle('on', x === b)); if (rpP === 'ozel' && !$('rpFrom').value) { const d = new Date(); $('rpTo').value = ymd(d); d.setDate(1); $('rpFrom').value = ymd(d); } renderReports(); };
$('rpK').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; rpK = b.dataset.k; pieSel = null; [...$('rpK').children].forEach(x => x.classList.toggle('on', x === b)); renderReports(); };
function shiftRp(n) { const d = new Date(rpRef); if (rpP === 'hafta') d.setDate(d.getDate() + 7 * n); else if (rpP === 'ay') d.setMonth(d.getMonth() + n, 1); else d.setFullYear(d.getFullYear() + n); rpRef = d; renderReports(); }
$('rpPrev').onclick = () => shiftRp(-1); $('rpNext').onclick = () => shiftRp(1);
function rpRange() {
  const d = new Date(rpRef);
  if (rpP === 'hafta') { const s = new Date(d); s.setDate(d.getDate() - ((d.getDay() + 6) % 7)); const e = new Date(s); e.setDate(s.getDate() + 6); return [ymd(s), ymd(e), s.getDate() + ' ' + AY[s.getMonth()] + ' – ' + e.getDate() + ' ' + AY[e.getMonth()]]; }
  if (rpP === 'ay') { const s = new Date(d.getFullYear(), d.getMonth(), 1), e = new Date(d.getFullYear(), d.getMonth() + 1, 0); return [ymd(s), ymd(e), AY[d.getMonth()] + ' ' + d.getFullYear()]; }
  if (rpP === 'yil') return [d.getFullYear() + '-01-01', d.getFullYear() + '-12-31', String(d.getFullYear())];
  return [$('rpFrom').value || '0000-01-01', $('rpTo').value || '9999-12-31', ''];
}
function pieSvg(parts) {
  const tot = parts.reduce((s, p) => s + p.v, 0); if (!tot) return '<circle cx="100" cy="100" r="70" fill="none" stroke="var(--line)" stroke-width="36"/><text x="100" y="106" text-anchor="middle" fill="var(--mut)" font-size="14">Kayıt yok</text>';
  let a0 = -Math.PI / 2, out = '';
  const arc = (a, r) => [100 + r * Math.cos(a), 100 + r * Math.sin(a)];
  for (const p of parts) {
    const frac = p.v / tot, a1 = a0 + frac * Math.PI * 2, big = frac > .5 ? 1 : 0, R = p.k === pieSel ? 96 : 90, r = 52;
    if (frac >= .9999) out += `<path data-sl="${esc(p.k)}" d="M100 ${100 - R}A${R} ${R} 0 1 1 99.99 ${100 - R}L99.99 ${100 - r}A${r} ${r} 0 1 0 100 ${100 - r}Z" fill="${esc(p.c)}"/>`;
    else { const [x0, y0] = arc(a0, R), [x1, y1] = arc(a1, R), [x2, y2] = arc(a1, r), [x3, y3] = arc(a0, r); out += `<path data-sl="${esc(p.k)}" class="${pieSel && pieSel !== p.k ? 'dim' : ''}" d="M${x0.toFixed(2)} ${y0.toFixed(2)}A${R} ${R} 0 ${big} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}L${x2.toFixed(2)} ${y2.toFixed(2)}A${r} ${r} 0 ${big} 0 ${x3.toFixed(2)} ${y3.toFixed(2)}Z" fill="${esc(p.c)}"><title>${esc(p.k)}</title></path>`; }
    a0 = a1;
  }
  const sel = parts.find(p => p.k === pieSel);
  out += `<text x="100" y="96" text-anchor="middle" fill="var(--mut)" font-size="12">${esc(sel ? sel.k : (rpK === 'gider' ? 'Toplam gider' : 'Toplam gelir'))}</text><text x="100" y="116" text-anchor="middle" fill="var(--ink)" font-size="16" font-weight="700">${esc(tl0(sel ? sel.v : tot))}</text>`;
  return out;
}
function renderReports() {
  if (!isOpen('r')) return;
  const [from, to, title] = rpRange(); $('rpT').textContent = title; $('rpNav').hidden = rpP === 'ozel'; $('rpRange').hidden = rpP !== 'ozel';
  const keep = (id, html) => { const v = $(id).value; $(id).innerHTML = html; if ([...$(id).options].some(o => o.value === v)) $(id).value = v; };
  keep('rpCat', '<option value="">Tüm kategoriler</option>' + [...new Set([...catNames('gider'), ...catNames('gelir'), ...S.tx.map(t => t.cat)])].filter(c => c && c !== 'Aktarım').map(c => `<option>${esc(c)}</option>`).join(''));
  keep('rpWho', `<option value="">Herkes</option>` + Object.keys(S.members).map(id => `<option value="${esc(id)}">${esc(nameOf(id))}</option>`).join(''));
  keep('rpAcc', '<option value="">Tüm hesaplar</option>' + S.accounts.map(a => `<option value="${esc(a.id)}">${esc(a.name)}</option>`).join(''));
  keep('rpTag', '<option value="">Tüm etiketler</option>' + allTags().map(x => `<option value="${esc(x)}">#${esc(x)}</option>`).join('')); $('rpTag').hidden = !allTags().length;
  const fc = $('rpCat').value, fw = $('rpWho').value, fa = $('rpAcc').value, ft = $('rpTag').value, fq = $('rpQ').value.trim().toLocaleLowerCase('tr');
  const l = S.tx.filter(t => t.kind !== 'transfer' && t.date >= from && t.date <= to && (!fc || t.cat === fc) && (!fw || t.by === fw) && (!fa || t.account_id === fa) && (!ft || (t.tags || []).includes(ft)) && (!fq || [t.note, t.cat, t.payee, ...(t.tags || [])].join(' ').toLocaleLowerCase('tr').includes(fq))).sort((a, b) => b.date.localeCompare(a.date));
  const inn = l.filter(t => t.kind === 'gelir').reduce((s, t) => s + txTRY(t), 0), out = l.filter(t => t.kind === 'gider').reduce((s, t) => s + txTRY(t), 0);
  $('rIn').textContent = tl0(inn); $('rOut').textContent = tl0(out); $('rNet').textContent = tl0(inn - out); $('rNet').className = inn - out < 0 ? 'minus' : 'plus';
  const by = {}; l.filter(t => t.kind === rpK).forEach(t => grpKeys(t).forEach(k => by[k] = (by[k] || 0) + txTRY(t)));
  const parts = Object.entries(by).sort((a, b) => b[1] - a[1]).map(([k, v], i) => ({ k, v, c: rpG === 'cat' ? catColor(k, rpK) : k === NO_PAYEE || k === NO_TAG ? '#93ab9d' : PALETTE[i % PALETTE.length] })); const tot = parts.reduce((s, p) => s + p.v, 0);
  $('pie').innerHTML = pieSvg(parts);
  $('pieLeg').innerHTML = parts.map(p => `<button type="button" class="leg ${p.k === pieSel ? 'on' : ''}" data-sl="${esc(p.k)}"><i style="background:${esc(p.c)}"></i><span>${esc(p.k)}</span><span>${esc(tl(p.v))}</span><span class="p">%${(p.v / tot * 100).toFixed(1).replace('.', ',')}</span></button>`).join('');
  if (rpP === 'yil') {
    const y = rpRef.getFullYear(); const ms = []; for (let m = 11; m >= 0; m--) { const pre = y + '-' + pad(m + 1); const ml = l.filter(t => t.date.startsWith(pre)); if (ml.length) ms.push({ m, i: ml.filter(t => t.kind === 'gelir').reduce((s, t) => s + txTRY(t), 0), o: ml.filter(t => t.kind === 'gider').reduce((s, t) => s + txTRY(t), 0) }); }
    const mx = Math.max(1, ...ms.map(x => Math.max(x.i, x.o)));
    $('rpMonths').innerHTML = ms.length ? '<h3>Aylar</h3>' + ms.map(x => `<button type="button" class="mrow" data-rm="${x.m}" style="display:grid;grid-template-columns:6.5em minmax(0,1fr) auto;gap:10px;align-items:center;width:100%;background:none;color:var(--ink);padding:10px 2px;border-radius:0;text-align:start;font-weight:400"><span class="mn">${AY[x.m]}</span><span class="mb"><span class="i" style="width:${Math.max(1, x.i / mx * 100)}%"></span><span class="o" style="width:${Math.max(1, x.o / mx * 100)}%"></span></span><span class="mt"><span class="plus">+${esc(tl0(x.i))}</span><br><span class="minus">−${esc(tl0(x.o))}</span></span></button>`).join('') : '';
  } else $('rpMonths').innerHTML = '';
  const shown = pieSel ? l.filter(t => grpKeys(t).includes(pieSel) && t.kind === rpK) : l; rpList = shown;
  $('rpL').innerHTML = shown.length ? shown.slice(0, 300).map(t => txLine(t)).join('') + (shown.length > 300 ? `<li class="empty">İlk 300 kayıt gösteriliyor (${shown.length}).</li>` : '') : '<li class="empty">Bu filtreye uyan kayıt yok.</li>';
}
$('pie').onclick = e => { const p = e.target.closest('[data-sl]'); pieSel = p && pieSel !== p.dataset.sl ? p.dataset.sl : null; renderReports(); };
$('pieLeg').onclick = e => { const p = e.target.closest('[data-sl]'); if (!p) return; pieSel = pieSel !== p.dataset.sl ? p.dataset.sl : null; renderReports(); };
$('rpMonths').onclick = e => { const b = e.target.closest('[data-rm]'); if (!b) return; rpP = 'ay'; rpRef = new Date(rpRef.getFullYear(), +b.dataset.rm, 1); [...$('rpP').children].forEach(x => x.classList.toggle('on', x.dataset.p === 'ay')); renderReports(); };

/* ---------- recurring + bills ---------- */
function renderRecurring() {
  const today = todayS(), pre = today.slice(0, 7);
  const bl = S.bills.filter(b => !b.paid || (b.due_date || '').startsWith(pre)).filter(b => b.due_date.slice(0, 7) <= pre || !b.paid && b.due_date <= addMonths(today, 1)).sort((a, b) => a.paid - b.paid || a.due_date.localeCompare(b.due_date));
  $('billL').innerHTML = bl.length ? bl.map(b => billLine(b)).join('') : '<li class="empty">Bu ay için fatura yok.</li>';
  const rl = S.recurring.slice().sort((a, b) => b.active - a.active || a.day - b.day);
  $('recL').innerHTML = rl.length ? rl.map(r => `<li><div class="t"><b>${esc(r.title)}</b>${r.is_bill ? '<span class="tag">fatura</span>' : ''}${r.active ? '' : '<span class="tag">durduruldu</span>'}<div class="s">Her ayın ${r.day}. günü · ${esc(r.cat)}${accById(r.account_id) ? ' · ' + esc(accById(r.account_id).name) : ''}${r.end_date ? ' · ' + esc(trDate(r.end_date)) + ' tarihine kadar' : ''}</div></div><span class="${r.kind === 'gelir' ? 'plus' : 'minus'}">${esc(tl(r.amount))}</span><button type="button" class="icon" data-rec="${esc(r.id)}" aria-label="Düzenle">✎</button></li>`).join('') : '<li class="empty">Henüz düzenli ödeme yok.</li>';
}
function billLine(b, cal) {
  const today = todayS(); const late = !b.paid && b.due_date < today; const soon = !b.paid && !late && b.due_date <= addDays(today, 3);
  return `<li class="${cal ? 'billcal' : ''}"><div class="t"><b>${esc(b.title)}</b>${late ? '<span class="tag" style="background:var(--bad);color:#fff">gecikti</span>' : soon ? '<span class="tag" style="background:#e8b04b;color:#10241a">yaklaşıyor</span>' : ''}${b.paid ? '<span class="tag">ödendi</span>' : ''}<div class="s">Fatura · son gün ${esc(trDate(b.due_date))}</div></div><span class="minus">${esc(tl(b.amount))}</span>${b.paid ? `<button type="button" class="ghost" data-bunpay="${esc(b.id)}">Geri al</button>` : `<button type="button" data-bpay="${esc(b.id)}">Ödendi</button>`}${cal ? '' : `<button type="button" class="icon" data-bedit="${esc(b.id)}" aria-label="Düzenle">✎</button>`}</li>`;
}
function addDays(s, n) { const d = parseD(s); d.setDate(d.getDate() + n); return ymd(d); }
document.addEventListener('click', e => {
  const p = e.target.closest('[data-bpay]'); if (p) payBill(S.bills.find(b => b.id === p.dataset.bpay));
  const u = e.target.closest('[data-bunpay]'); if (u) unpayBill(S.bills.find(b => b.id === u.dataset.bunpay));
  const ed = e.target.closest('[data-bedit]'); if (ed) billForm(S.bills.find(b => b.id === ed.dataset.bedit));
  const r = e.target.closest('[data-rec]'); if (r) recForm(S.recurring.find(x => x.id === r.dataset.rec));
});
function payBill(b) {
  if (!b) return;
  openForm('Fatura ödendi', `<p style="margin-top:0"><b>${esc(b.title)}</b> · son gün ${esc(trDate(b.due_date))}</p><div class="row"><div><label for="fA">Ödenen tutar (₺)</label><input id="fA" inputmode="decimal" value="${esc(String(+b.amount))}"></div><div><label for="fD">Tarih</label><input id="fD" type="date" value="${todayS()}"></div></div><label for="fAc">Hangi hesaptan</label><select id="fAc">${accOpts(b.account_id, true)}</select>`,
    async () => { const amount = num(fv('fA')); need(amount >= 0, 'Tutar geçerli değil'); const [t] = await q(sb.from('tx').insert({ kind: 'gider', amount, cat: b.cat, date: fv('fD') || todayS(), note: b.title, account_id: fv('fAc') || null }).select()); await q(sb.from('bills').update({ paid: true, paid_at: new Date().toISOString(), tx_id: t.id, amount }).eq('id', b.id)); await reload('bills'); await reload('tx'); toast('Ödendi olarak işaretlendi'); }, null, 'Ödendi');
}
async function unpayBill(b) { if (!b) return; try { if (b.tx_id) await q(sb.from('tx').delete().eq('id', b.tx_id)); await q(sb.from('bills').update({ paid: false, paid_at: null, tx_id: null }).eq('id', b.id)); await reload('bills'); await reload('tx'); } catch (e) { fail(e); } }
function recForm(r) {
  openForm(r ? 'Düzenli ödemeyi düzenle' : 'Yeni düzenli ödeme / fatura', `<label for="fN">Ad</label><input id="fN" maxlength="80" required value="${esc(r?.title || '')}" placeholder="ör. Kira, Elektrik, Netflix, Maaş">
    <div class="seg" id="fK" style="margin-top:10px"><button type="button" data-k="gider" class="${(r?.kind || 'gider') === 'gider' ? 'on' : ''}">Gider</button><button type="button" data-k="gelir" class="${r?.kind === 'gelir' ? 'on' : ''}">Gelir</button></div>
    <label id="fBillL"><input type="checkbox" id="fBill" ${r?.is_bill ? 'checked' : ''} style="width:auto;min-height:auto"> Bu bir fatura (otomatik eklenmesin; son ödeme gününe 3 gün kala ödenmediyse takvimde gösterilsin)</label>
    <div class="row"><div><label for="fA">Tutar (₺)</label><input id="fA" inputmode="decimal" value="${r ? esc(String(+r.amount)) : ''}" placeholder="Faturada tahmini tutar"></div><div><label for="fDay">Ayın kaçında</label><input id="fDay" type="number" min="1" max="31" value="${r?.day || new Date().getDate()}"></div></div>
    <div class="row"><div><label for="fC">Kategori</label><select id="fC"></select></div><div><label for="fAc">Hesap</label><select id="fAc">${accOpts(r?.account_id, true)}</select></div></div>
    <div class="row"><div><label for="fS">Başlangıç</label><input id="fS" type="date" value="${r?.start_date || todayS()}"></div><div><label for="fE">Bitiş (isteğe bağlı)</label><input id="fE" type="date" value="${r?.end_date || ''}"></div></div>
    <label for="fNo">Not</label><input id="fNo" maxlength="140" value="${esc(r?.note || '')}">
    ${r ? `<label><input type="checkbox" id="fAct" ${r.active ? 'checked' : ''} style="width:auto;min-height:auto"> Aktif</label>` : ''}`,
    async () => {
      const title = fv('fN').trim(); need(title, 'Bir ad yaz'); const amount = num(fv('fA') || '0'); need(amount >= 0, 'Tutar geçerli değil'); const day = +fv('fDay'); need(day >= 1 && day <= 31, 'Gün 1 ile 31 arasında olmalı');
      const kind = $('fK').querySelector('.on').dataset.k;
      const row = { title, kind, is_bill: kind === 'gider' && $('fBill').checked, amount, day, cat: fv('fC'), account_id: fv('fAc') || null, start_date: fv('fS') || todayS(), end_date: fv('fE') || null, note: fv('fNo').trim(), active: r ? $('fAct').checked : true };
      if (r) await q(sb.from('recurring').update(row).eq('id', r.id)); else await q(sb.from('recurring').insert(row));
      await tick(); await Promise.all(['recurring', 'bills', 'tx'].map(reload)); toast('Kaydedildi');
    }, r ? async () => { await q(sb.from('recurring').delete().eq('id', r.id)); await Promise.all(['recurring', 'bills'].map(reload)); toast('Silindi (eklenmiş kayıtlar duruyor)'); } : null);
  const setK = () => { const k = $('fK').querySelector('.on').dataset.k; $('fC').innerHTML = catNames(k).map(c => `<option ${c === (r?.cat || (k === 'gider' ? 'Faturalar' : 'Maaş')) ? 'selected' : ''}>${esc(c)}</option>`).join(''); $('fBillL').hidden = k !== 'gider'; };
  $('fK').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; [...$('fK').children].forEach(x => x.classList.toggle('on', x === b)); setK(); }; setK();
}
$('recAdd').onclick = () => recForm(null);
function billForm(b) {
  openForm(b ? 'Faturayı düzenle' : 'Tek seferlik fatura', `<label for="fN">Ad</label><input id="fN" maxlength="80" required value="${esc(b?.title || '')}" placeholder="ör. Doğalgaz Aralık">
    <div class="row"><div><label for="fA">Tutar (₺)</label><input id="fA" inputmode="decimal" value="${b ? esc(String(+b.amount)) : ''}"></div><div><label for="fD">Son ödeme günü</label><input id="fD" type="date" required value="${b?.due_date || ''}"></div></div>
    <div class="row"><div><label for="fC">Kategori</label><select id="fC">${catNames('gider').map(c => `<option ${c === (b?.cat || 'Faturalar') ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div><div><label for="fAc">Hesap</label><select id="fAc">${accOpts(b?.account_id, true)}</select></div></div>`,
    async () => { const title = fv('fN').trim(); need(title, 'Bir ad yaz'); need(fv('fD'), 'Son ödeme gününü seç'); const amount = num(fv('fA') || '0'); need(amount >= 0, 'Tutar geçerli değil'); const row = { title, amount, due_date: fv('fD'), cat: fv('fC'), account_id: fv('fAc') || null }; if (b) { if (b.due_date !== row.due_date) row.notified = false; await q(sb.from('bills').update(row).eq('id', b.id)); } else await q(sb.from('bills').insert(row)); await tick(); await reload('bills'); toast('Fatura kaydedildi'); },
    b ? async () => { await q(sb.from('bills').delete().eq('id', b.id)); await reload('bills'); } : null);
}
$('billAdd').onclick = () => billForm(null);
const calBills = () => { const lim = addDays(todayS(), 3); return S.bills.filter(b => !b.paid && b.due_date <= lim); };

/* ---------- debts ---------- */
function renderDebts() {
  const l = S.debts.slice().sort((a, b) => a.paid - b.paid || (a.due_date || '9').localeCompare(b.due_date || '9'));
  const tot = d => S.debts.filter(x => !x.paid && x.direction === d).reduce((s, x) => s + toTRY(x.amount, x.currency), 0);
  $('dB').textContent = tl0(tot('borc')); $('dA').textContent = tl0(tot('alacak'));
  $('debtL').innerHTML = l.length ? l.map(d => `<li class="${d.paid ? 'done' : ''}"><input type="checkbox" class="chk" data-dpaid="${esc(d.id)}" ${d.paid ? 'checked' : ''} aria-label="Ödendi"><div class="t"><span>${esc(d.person)}</span><span class="tag">${d.direction === 'borc' ? 'borcumuz' : 'alacağımız'}</span><div class="s">${d.due_date ? 'Son gün ' + esc(trDate(d.due_date)) + ' · ' : ''}${esc(d.note || '')}${d.paid ? ' · ödendi' : ''}</div></div><span class="${d.direction === 'borc' ? 'minus' : 'plus'}">${esc(money(d.amount, d.currency))}</span><button type="button" class="icon" data-debt="${esc(d.id)}" aria-label="Düzenle">✎</button></li>`).join('') : '<li class="empty">Kayıtlı borç ya da alacak yok.</li>';
}
$('debtL').onchange = async e => { const c = e.target.closest('[data-dpaid]'); if (!c) return; try { await q(sb.from('debts').update({ paid: c.checked, paid_at: c.checked ? new Date().toISOString() : null }).eq('id', c.dataset.dpaid)); await reload('debts'); } catch (err) { fail(err); } };
$('debtL').onclick = e => { const b = e.target.closest('[data-debt]'); if (b) debtForm(S.debts.find(d => d.id === b.dataset.debt)); };
$('debtAdd').onclick = () => debtForm(null);
function debtForm(d) {
  openForm(d ? 'Borç / alacağı düzenle' : 'Yeni borç / alacak', `<div class="seg" id="fDir"><button type="button" data-k="borc" class="${(d?.direction || 'borc') === 'borc' ? 'on' : ''}">Borcumuz</button><button type="button" data-k="alacak" class="${d?.direction === 'alacak' ? 'on' : ''}">Alacağımız</button></div>
    <label for="fN">Kişi / kurum</label><input id="fN" maxlength="80" required value="${esc(d?.person || '')}">
    <div class="row"><div><label for="fA">Tutar</label><input id="fA" inputmode="decimal" value="${d ? esc(String(+d.amount)) : ''}"></div><div><label for="fC">Birim</label><select id="fC">${Object.entries(CUR).map(([k, v]) => `<option value="${k}" ${k === (d?.currency || 'TRY') ? 'selected' : ''}>${v}</option>`).join('')}</select></div><div><label for="fD">Son gün</label><input id="fD" type="date" value="${d?.due_date || ''}"></div></div>
    <label for="fNo">Not</label><input id="fNo" maxlength="140" value="${esc(d?.note || '')}">`,
    async () => { const person = fv('fN').trim(); need(person, 'Kişi ya da kurum yaz'); const amount = num(fv('fA')); need(amount > 0, 'Tutar geçerli değil'); const row = { person, direction: $('fDir').querySelector('.on').dataset.k, amount, currency: fv('fC'), due_date: fv('fD') || null, note: fv('fNo').trim() }; if (d) await q(sb.from('debts').update(row).eq('id', d.id)); else await q(sb.from('debts').insert(row)); await reload('debts'); },
    d ? async () => { await q(sb.from('debts').delete().eq('id', d.id)); await reload('debts'); } : null);
  $('fDir').onclick = e => { const b = e.target.closest('[data-k]'); if (b) [...$('fDir').children].forEach(x => x.classList.toggle('on', x === b)); };
}

/* ---------- goals ---------- */
function renderGoals() {
  const l = S.goals.slice().sort((a, b) => a.done - b.done || ts(a.created_at) - ts(b.created_at));
  $('goalL').innerHTML = l.length ? l.map(g => { const p = Math.min(1, (+g.saved || 0) / (+g.target || 1)); return `<div class="acard" style="border-inline-start:5px solid ${esc(g.color)}"><span class="t"><b>${esc(g.name)}${p >= 1 ? ' ✓' : ''}</b><span class="bal">%${Math.round(p * 100)}</span></span><span class="s">${esc(tl0(g.saved))} / ${esc(tl0(g.target))}${g.due_date ? ' · hedef tarih ' + esc(trDate(g.due_date)) : ''}${p < 1 ? ' · kalan ' + esc(tl0(g.target - g.saved)) : ''}</span><span class="prog"><span style="width:${Math.max(1, p * 100)}%;background:${esc(g.color)}"></span></span><span class="right" style="margin-top:6px"><button type="button" class="ghost" data-gedit="${esc(g.id)}">Düzenle</button><button type="button" data-gadd="${esc(g.id)}">+ Para ekle</button></span></div>`; }).join('') : '<p class="empty">Henüz hedef yok. Örneğin “Tatil 30.000 ₺”.</p>';
}
$('goalL').onclick = e => { const a = e.target.closest('[data-gadd]'), ed = e.target.closest('[data-gedit]'); if (a) goalAdd(S.goals.find(g => g.id === a.dataset.gadd)); if (ed) goalForm(S.goals.find(g => g.id === ed.dataset.gedit)); };
$('goalAdd').onclick = () => goalForm(null);
function goalAdd(g) { openForm(g.name + ' için para ekle', `<label for="fA">Tutar (₺, çıkarmak için eksi yaz)</label><input id="fA" inputmode="decimal" autofocus>`, async () => { const v = num(fv('fA')); need(!isNaN(v) && v !== 0, 'Tutar geçerli değil'); const saved = Math.max(0, (+g.saved || 0) + v); await q(sb.from('goals').update({ saved, done: saved >= +g.target }).eq('id', g.id)); await reload('goals'); if (saved >= +g.target) toast('Tebrikler, hedefe ulaştınız!'); }, null, 'Ekle'); }
function goalForm(g) {
  openForm(g ? 'Hedefi düzenle' : 'Yeni birikim hedefi', `<label for="fN">Hedef</label><input id="fN" maxlength="60" required value="${esc(g?.name || '')}" placeholder="ör. Yaz tatili">
    <div class="row"><div><label for="fT">Hedef tutar (₺)</label><input id="fT" inputmode="decimal" value="${g ? esc(String(+g.target)) : ''}"></div><div><label for="fS">Şu an biriken (₺)</label><input id="fS" inputmode="decimal" value="${g ? esc(String(+g.saved)) : '0'}"></div><div><label for="fD">Hedef tarih</label><input id="fD" type="date" value="${g?.due_date || ''}"></div></div>
    <label>Renk</label>${colorPicker(g?.color || PALETTE[(S.goals.length + 1) % PALETTE.length])}`,
    async () => { const name = fv('fN').trim(); need(name, 'Bir ad yaz'); const target = num(fv('fT')); need(target > 0, 'Hedef tutar geçerli değil'); const saved = num(fv('fS') || '0'); need(saved >= 0, 'Biriken tutar geçerli değil'); const row = { name, target, saved, due_date: fv('fD') || null, color: fv('fColor'), done: saved >= target }; if (g) await q(sb.from('goals').update(row).eq('id', g.id)); else await q(sb.from('goals').insert(row)); await reload('goals'); },
    g ? async () => { await q(sb.from('goals').delete().eq('id', g.id)); await reload('goals'); } : null);
  bindColor();
}

function renderFinance() { renderBudget(); if (isOpen('h')) renderAccounts(); renderReports(); if (isOpen('d')) renderRecurring(); if (isOpen('o')) renderDebts(); if (isOpen('g')) renderGoals(); }
setAcc(ls.get('acc', 'b') || 'b');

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
drC.addEventListener('pointerdown', e => { e.preventDefault(); drC.setPointerCapture(e.pointerId); cur = { col: drCol, er: drEraser, pts: [pt(e)] }; strokes.push(cur); $('drDlg').dataset.dirty = '1'; drawStroke(cur); });
drC.addEventListener('pointermove', e => { if (!cur) return; e.preventDefault(); const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; evs.forEach(x => cur.pts.push(pt(x))); const s = { ...cur, pts: cur.pts.slice(-evs.length - 1) }; drawStroke(s); });
['pointerup', 'pointercancel'].forEach(t => drC.addEventListener(t, () => { cur = null; }));
function openDraw() { keepSel(); strokes = []; drEraser = false; $('drEr').classList.remove('on'); $('drDlg').showModal(); requestAnimationFrame(sizeCanvas); }
$('drTools').onclick = e => { const sw = e.target.closest('[data-col]'); if (sw) { drCol = sw.dataset.col; drEraser = false; $('drEr').classList.remove('on'); document.querySelectorAll('#drTools .sw').forEach(x => x.classList.toggle('on', x === sw)); } };
$('drEr').onclick = () => { drEraser = !drEraser; $('drEr').classList.toggle('on', drEraser); };
$('drUndo').onclick = () => { strokes.pop(); redraw(); };
$('drClr').onclick = () => { strokes = []; redraw(); $('drDlg').dataset.dirty = '1'; };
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
// Abonelik başka bir anahtarla (ör. eski veritabanıyla) yapıldıysa geçersiz say.
function subKeyOk(sub) { const k = sub && sub.options && sub.options.applicationServerKey; if (!k) return true; const a = new Uint8Array(k), b = b64u(VAPID_PUB); return a.length === b.length && a.every((x, i) => x === b[i]); }
async function refreshPushState() {
  const st = $('pushState'); $('iosHint').hidden = !(isIOS && !standalone);
  if (!('PushManager' in window) || !('Notification' in window)) { st.textContent = isIOS && !standalone ? 'Bu cihazda bildirim için uygulamayı önce ana ekrana eklemelisin.' : 'Bu tarayıcı bildirim desteklemiyor.'; $('pushOn').hidden = true; $('pushTest').hidden = true; return; }
  if (Notification.permission === 'denied') { st.textContent = 'Bildirimler bu cihazda engellenmiş. Telefon/tarayıcı ayarlarından Buddhahome için bildirimlere izin ver.'; $('pushOn').hidden = true; $('pushTest').hidden = true; return; }
  let sub = swReg ? await swReg.pushManager.getSubscription().catch(() => null) : null;
  if (sub && !subKeyOk(sub)) sub = null;
  st.textContent = sub && Notification.permission === 'granted' ? 'Bu cihazda bildirimler açık ✓' : 'Bu cihazda bildirimler kapalı.';
  $('pushOn').hidden = !!(sub && Notification.permission === 'granted'); $('pushTest').hidden = !sub;
}
async function enablePush() {
  try {
    if (!swReg) swReg = await navigator.serviceWorker.ready;
    const perm = await Notification.requestPermission(); if (perm !== 'granted') { refreshPushState(); return; }
    let sub = await swReg.pushManager.getSubscription();
    if (sub && !subKeyOk(sub)) { await sub.unsubscribe().catch(() => {}); sub = null; }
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
  ['0.1.6', 'Yeni ayarlar ve şifre işlemleri', [
    'Ayarlar artık bölümlere ayrıldı: Profil, Hane, Görünüm ve Bildirimler ayrı ayrı açılır.',
    'Profil bölümünden e-posta adresini ve şifreni değiştirebilirsin.',
    'Giriş ekranında "Şifremi unuttum": e-postana gelen bağlantıyla yeni şifre belirleyebilirsin.',
    'Yeni görev artık bir pencerede açılır: görev zorunlu; not, mekan, tarih ve saat isteğe bağlı. Tarihli görev, görevi alan kişinin takviminde görünür.',
    'Takvim > İçe / dışa aktar: Google, iCloud, Outlook takvimleriyle .ics dosyası alışverişi ve canlı abonelik bağlantısı.',
    'Açılan pencereler dışına dokununca kapanır; kaydedilmemiş değişiklik varsa önce sorar.'
  ]],
  ['0.1.5', 'Haneler: daha güvenli altyapı', [
    'Uygulama artık "hane" mantığıyla çalışıyor: her bilgi bir haneye ait ve sadece o hanenin üyeleri görebiliyor.',
    'Ayarlar > Hane: hanenin adını değiştirebilir (yönetici), üyeleri görebilirsin.',
    'Birden çok haneye üye olabilirsin (ör. kendi evin ve anne-babanın evi); Ayarlar\'dan hangi haneyi göreceğini seçersin.',
    'Bildirimler ve fatura hatırlatmaları sadece ilgili hanenin üyelerine gider.',
    'Görünürde bir şey değişmedi; verilerinizin hepsi yerinde.'
  ]],
  ['0.1.4', 'Yeni bütçe ve doğru logo', [
    'Uygulamanın adı ve logosu: Buddhahome.',
    'Bütçe bölümleri alt alta: Bütçe, Hesaplar ve kartlar, Raporlar, Düzenli ödemeler, Borç ve alacak, Birikim hedefleri. Biri açılınca diğeri kapanır.',
    'Hesaplar: nakit, banka, kredi kartı, döviz ve altın hesabı. Hesaplar arası transfer.',
    'Kredi kartı takibi: dönem harcaması, limit doluluğu, son ödeme günü ve taksitli alışverişler (taksitler aylara otomatik dağılır).',
    'Raporlar: pasta grafik, hafta / ay / yıl / özel tarih aralığı, kategori, kişi ve hesap filtresi, arama.',
    'Kendi kategorilerini ekle, renk ver, aylık limit koy; limit dolunca çubuk kırmızıya döner.',
    'Düzenli ödemeler (kira, maaş, abonelik) her ay kendiliğinden eklenir.',
    'Faturalar: son güne 3 gün kala ödenmediyse takvimde turuncu nokta ile görünür ve bildirim gelir; takvimden "Ödendi" diyebilirsin.',
    'Borç ve alacak takibi, birikim hedefleri, döviz ve altın kurları.',
    'Yeni uygulama simgesi. Ana ekrandaki simge ve adın yenilenmesi için uygulamayı ana ekrandan silip tekrar ekleyin.'
  ]],
  ['0.1.3', 'Buddhahome: yeni logo ve renkler', [
    'Uygulamanın yeni adı ve logosu: Buddhahome.',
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
const SECS = { pf: 'pfDlg', hh: 'hhDlg', gv: 'gvDlg', bn: 'bnDlg' };
let myEmail = '';
const setMsg = (id, text, kind) => { const m = $(id); m.textContent = text; m.className = 'msg' + (kind ? ' ' + kind : ''); if (kind === 'ok') { const d = m.closest('dialog'); if (d) resnap(d); } };
async function savePrefs(patch) { const prefs = { ...(S.members[S.me]?.prefs || {}), ...patch, household: S.hh }; const { error } = await sb.from('members').update({ prefs }).eq('id', S.me); if (error) { fail(error); return false; } if (S.members[S.me]) S.members[S.me].prefs = prefs; return true; }
function openSec(k) {
  $('setDlg').close();
  if (k === 'pf') { $('nick').value = S.members[S.me]?.name || ''; $('pfMail').textContent = myEmail || '…'; ['newMail', 'curPw', 'newPw', 'newPw2'].forEach(i => $(i).value = ''); setMsg('mailMsg', ''); setMsg('pwMsg', ''); }
  if (k === 'hh') renderHH();
  if (k === 'gv') { pfDraft = applyPrefs(S.members[S.me]?.prefs); showPf(); }
  if (k === 'bn') refreshPushState();
  $(SECS[k]).showModal();
}
function backToMenu(d) { d.close(); if (d.id === 'gvDlg') applyPrefs(S.members[S.me]?.prefs); openMenu(); }
function openMenu() { $('smPf').textContent = (S.members[S.me]?.name || 'Ad') + (myEmail ? ' · ' + myEmail : ''); $('smHh').textContent = (curHH()?.name || 'Hane') + ' · ' + hhUsers().length + ' kişi'; $('setDlg').showModal(); }
$('setOpen').onclick = async () => { openMenu(); const { data } = await sb.auth.getUser(); myEmail = data?.user?.email || ''; $('smPf').textContent = (S.members[S.me]?.name || 'Ad') + (myEmail ? ' · ' + myEmail : ''); };
$('setX').onclick = () => $('setDlg').close();
document.querySelectorAll('.smenu [data-sec]').forEach(b => b.onclick = () => openSec(b.dataset.sec));
document.querySelectorAll('dialog.sec [data-back]').forEach(b => b.onclick = () => backToMenu(b.closest('dialog')));
$('gvDlg').addEventListener('close', () => applyPrefs(S.members[S.me]?.prefs));
$('gvX').onclick = () => backToMenu($('gvDlg'));
$('gvS').onclick = async () => { const p = { body: pfDraft.body, head: pfDraft.head, size: pfDraft.size }; ls.set('prefs', { ...(S.members[S.me]?.prefs || {}), ...p }); if (await savePrefs(p)) { toast('Görünüm kaydedildi'); backToMenu($('gvDlg')); } };
$('nickS').onclick = async () => { const name = $('nick').value.trim().slice(0, 30); const { error } = await sb.from('members').update({ name }).eq('id', S.me); if (error) return fail(error); await reload('members'); resnap($('pfDlg')); toast('Adın kaydedildi'); };
$('hhNameS').onclick = async () => { const hn = $('hhName').value.trim().slice(0, 80); if (!amOwner() || !hn) return; const r = await sb.from('households').update({ name: hn }).eq('id', S.hh); if (r.error) return fail(r.error); await loadHouseholds(); renderHH(); resnap($('hhDlg')); toast('Hane adı kaydedildi'); };
const backUrl = () => location.origin + location.pathname;
$('mailS').onclick = async () => {
  const email = $('newMail').value.trim().toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return setMsg('mailMsg', 'Geçerli bir e-posta yaz.', 'err');
  if (email === myEmail) return setMsg('mailMsg', 'Bu zaten şu anki adresin.', 'err');
  $('mailS').disabled = true; setMsg('mailMsg', 'Bekle…');
  const { error } = await sb.auth.updateUser({ email }, { emailRedirectTo: backUrl() });
  $('mailS').disabled = false;
  if (error) return setMsg('mailMsg', /rate|seconds/i.test(error.message) ? 'Çok sık denendi, biraz sonra tekrar dene.' : /already/i.test(error.message) ? 'Bu e-posta başka bir hesapta kayıtlı.' : 'Değiştirilemedi: ' + error.message, 'err');
  setMsg('mailMsg', 'Onay bağlantısı gönderildi. Değişiklik, e-postadaki bağlantıya tıklayınca geçerli olur (eski adresine de onay gidebilir).', 'ok');
};
$('pwS').onclick = async () => {
  const cur = $('curPw').value, pw = $('newPw').value, pw2 = $('newPw2').value;
  if (!cur) return setMsg('pwMsg', 'Şu anki şifreni yaz.', 'err');
  if (pw.length < 8) return setMsg('pwMsg', 'Yeni şifre en az 8 karakter olmalı.', 'err');
  if (pw !== pw2) return setMsg('pwMsg', 'Yeni şifreler aynı değil.', 'err');
  if (pw === cur) return setMsg('pwMsg', 'Yeni şifre eskisiyle aynı olamaz.', 'err');
  $('pwS').disabled = true; setMsg('pwMsg', 'Bekle…');
  const chk = await sb.auth.signInWithPassword({ email: myEmail, password: cur });
  if (chk.error) { $('pwS').disabled = false; return setMsg('pwMsg', 'Şu anki şifre yanlış.', 'err'); }
  const { error } = await sb.auth.updateUser({ password: pw });
  $('pwS').disabled = false;
  if (error) return setMsg('pwMsg', /weak|short|pwned|leaked/i.test(error.message) ? 'Bu şifre çok zayıf, daha güçlü bir şifre seç.' : 'Değiştirilemedi: ' + error.message, 'err');
  ['curPw', 'newPw', 'newPw2'].forEach(i => $(i).value = ''); setMsg('pwMsg', 'Şifren değişti.', 'ok'); toast('Şifren değişti');
};
// şifremi unuttum
$('lgForgot').onclick = async () => {
  const email = $('lgE').value.trim(); $('lgMsg').className = 'msg';
  if (!email) { $('lgMsg').className = 'msg err'; $('lgMsg').textContent = 'Önce yukarıya e-posta adresini yaz, sonra "Şifremi unuttum"a bas.'; $('lgE').focus(); return; }
  $('lgForgot').disabled = true; $('lgMsg').textContent = 'Bekle…';
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: backUrl() });
  $('lgForgot').disabled = false;
  if (error && /rate|seconds/i.test(error.message)) { $('lgMsg').className = 'msg err'; $('lgMsg').textContent = 'Çok sık denendi, biraz sonra tekrar dene.'; return; }
  $('lgMsg').textContent = 'Bu adres kayıtlıysa şifre sıfırlama bağlantısı gönderildi. E-postanı (ve gereksiz klasörünü) kontrol et, bağlantıya tıkla.';
};
$('rpF').onsubmit = async e => {
  e.preventDefault(); const pw = $('rpPw').value, pw2 = $('rpPw2').value;
  if (pw.length < 8) return setMsg('rpMsg', 'Şifre en az 8 karakter olmalı.', 'err');
  if (pw !== pw2) return setMsg('rpMsg', 'Şifreler aynı değil.', 'err');
  $('rpS').disabled = true; const { error } = await sb.auth.updateUser({ password: pw }); $('rpS').disabled = false;
  if (error) return setMsg('rpMsg', 'Kaydedilemedi: ' + error.message, 'err');
  $('rpDlg').close(); toast('Yeni şifren kaydedildi');
};

/* ---------- start ---------- */
function renderAll() { if (!S.me) return; renderCal(); renderTasks(); renderShop(); renderFinance(); renderNotes(); $('who').textContent = 'Merhaba ' + nameOf(S.me); }
let channel = null;
async function start(session) {
  S.me = session.user.id;
  $('login').hidden = true; $('appWrap').hidden = false; $('setOpen').hidden = false; $('status').textContent = 'Yükleniyor…';
  const { data: me } = await sb.from('members').select('*').eq('id', S.me).maybeSingle();
  if (!me) { $('status').textContent = ''; $('appWrap').hidden = true; $('login').hidden = false; $('lgMsg').className = 'msg err'; $('lgMsg').textContent = 'Bu hesabın profili bulunamadı.'; return; }
  await reload('members'); await loadHouseholds();
  if (!S.hh) { $('status').textContent = ''; $('appWrap').hidden = true; $('noHH').hidden = false; return; }
  await Promise.all(Object.keys(TABLES).map(reload));
  S.ready = true; $('status').textContent = ''; route(); renderAll(); maybeShowNotes();
  if (!channel) {
    channel = sb.channel('evimiz');
    ['members', 'households', 'household_members', ...Object.keys(TABLES)].forEach(t => channel.on('postgres_changes', { event: '*', schema: 'public', table: t }, () => reload(t)));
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
  if (ev === 'PASSWORD_RECOVERY') setTimeout(() => { setMsg('rpMsg', ''); $('rpDlg').showModal(); }, 300);
  if (session && !started) { started = true; setTimeout(() => start(session), 0); }
  if (!session) { started = false; $('appWrap').hidden = true; $('setOpen').hidden = true; $('login').hidden = false; $('who').textContent = ''; }
});
sb.auth.getSession().then(({ data }) => { if (!data.session) { $('login').hidden = false; } });
}
