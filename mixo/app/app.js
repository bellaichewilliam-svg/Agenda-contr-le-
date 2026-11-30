'use strict';
/* Mixo : appli de musique sur vos listes YouTube.
   Étape 1 : connexion Google, bibliothèque, listes avec tous les tris, J'aime, recherche, lecteur. */

const CLIENT_ID = '776961111180-9bbhkc8f168emtoqb53p0ej9jq0r8u5f.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/youtube';
const VERSION = '1.0';
const DEMO = /[?&]demo=1/.test(location.search);

/* ---------- petits outils ---------- */
const $ = s => document.querySelector(s);
const LS = {
  get(k, d) { try { const v = localStorage.getItem('mixo.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem('mixo.' + k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem('mixo.' + k); } catch (e) {} }
};
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const icon = (n, f) => `<span class="ms${f ? ' f' : ''}">${n}</span>`;
const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const iso = d => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
const isAndroid = /Android/i.test(navigator.userAgent);
const isBrave = !!(navigator.brave && navigator.brave.isBrave);
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;

/* ---------- état ---------- */
const S = {
  lang: LS.get('lang', null) || (/^he|^iw/.test(navigator.language) ? 'he' : /^ru/.test(navigator.language) ? 'ru' : 'fr'),
  token: null, exp: 0, me: LS.get('me', null),
  playlists: null, liked: null, likedSet: new Set(), items: {}, hidden: {}, busy: {}, err: null
};
const t = (k, ...a) => { const v = (I18N[S.lang] || I18N.fr)[k]; return typeof v === 'function' ? v(...a) : (v == null ? k : v); };

function applyLang() {
  document.documentElement.lang = S.lang;
  document.documentElement.dir = I18N[S.lang].dir;
}

/* ---------- messages ---------- */
let toastTimer;
function toast(msg, action, fn) {
  const old = $('#toast'); if (old) old.remove();
  const d = document.createElement('div'); d.id = 'toast';
  d.innerHTML = `<span>${esc(msg)}</span>` + (action ? `<button>${esc(action)}</button>` : '');
  if (action) d.querySelector('button').onclick = () => { d.remove(); fn(); };
  document.body.appendChild(d);
  clearTimeout(toastTimer); toastTimer = setTimeout(() => d.remove(), action ? 8000 : 2600);
}

/* ---------- connexion Google ---------- */
let gisReady = null, tokenClient = null;
function loadGIS() {
  if (gisReady) return gisReady;
  gisReady = new Promise((res, rej) => {
    const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true;
    s.onload = () => { tokenClient = google.accounts.oauth2.initTokenClient({ client_id: CLIENT_ID, scope: SCOPE, callback: () => {} }); res(); };
    s.onerror = rej; document.head.appendChild(s);
  });
  return gisReady;
}
function signIn() {
  return loadGIS().then(() => new Promise((res, rej) => {
    tokenClient.callback = r => {
      if (r.error) return rej(r);
      S.token = r.access_token; S.exp = Date.now() + (r.expires_in - 60) * 1000;
      LS.set('tok', { t: S.token, e: S.exp }); res();
    };
    tokenClient.error_callback = rej;
    tokenClient.requestAccessToken({ prompt: '', hint: S.me && S.me.email || undefined });
  }));
}
function reconnect() {
  signIn().then(() => { S.err = null; bootData(); route(true); }).catch(() => toast(t('errLoad')));
}
function logout() {
  try { if (S.token && window.google) google.accounts.oauth2.revoke(S.token, () => {}); } catch (e) {}
  LS.del('tok'); LS.del('me'); location.hash = ''; location.reload();
}

/* ---------- API YouTube ---------- */
async function yt(path, params = {}, opt = {}) {
  if (DEMO) return demoApi(path, params, opt);
  if (!S.token || Date.now() > S.exp) { expired(); throw new Error('auth'); }
  const u = new URL('https://www.googleapis.com/youtube/v3/' + path);
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null) u.searchParams.set(k, v); });
  const r = await fetch(u, {
    method: opt.method || 'GET',
    headers: Object.assign({ Authorization: 'Bearer ' + S.token }, opt.body ? { 'Content-Type': 'application/json' } : {}),
    body: opt.body ? JSON.stringify(opt.body) : undefined
  });
  if (r.status === 401) { expired(); throw new Error('auth'); }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    if (/quota/i.test(JSON.stringify(j))) { toast(t('quota')); throw new Error('quota'); }
    throw new Error('http ' + r.status);
  }
  return r.status === 204 ? {} : r.json();
}
async function all(path, params, max = 5000) {
  let out = [], tok;
  do {
    const j = await yt(path, Object.assign({}, params, { maxResults: 50, pageToken: tok }));
    out = out.concat(j.items || []); tok = j.nextPageToken;
  } while (tok && out.length < max);
  return out;
}
let expiredShown = false;
function expired() {
  S.token = null; LS.del('tok');
  if (!expiredShown) { expiredShown = true; toast(t('expired'), t('reconnect'), () => { expiredShown = false; reconnect(); }); setTimeout(() => expiredShown = false, 8000); }
}

/* ---------- données ---------- */
function thumb(sn) { const th = (sn && sn.thumbnails) || {}; return (th.medium || th.high || th.default || {}).url || ''; }
const JUNK = /\s*[\(\[][^\)\]]*\b(official|officiel|officielle|clip|video|vidéo|lyrics?|paroles|audio|visuali[sz]er|hd|4k|remaster(ed)?|music video|mv)\b[^\)\]]*[\)\]]/gi;
function clean(raw, ch) {
  raw = String(raw || '').trim(); ch = String(ch || '').trim();
  const topic = / - Topic$/.test(ch);
  let artist = ch.replace(/ - Topic$/, '').replace(/\s*VEVO$/i, '').replace(/\s*Official$/i, '').trim();
  let title = raw.replace(JUNK, '').replace(/\s*\|.*$/, '').trim();
  if (!topic) {
    const m = title.match(/^(.+?)\s+[-–—]\s+(.+)$/);
    if (m) { artist = m[1].trim(); title = m[2].trim(); }
  }
  title = title.replace(/^["“«]\s*|\s*["”»]$/g, '');
  return { title: title || raw, artist };
}
function mkTrack(vid, raw, ch, th, extra) { const c = clean(raw, ch); return Object.assign({ vid, title: c.title, artist: c.artist, th }, extra); }

async function loadMe() {
  const j = await yt('channels', { part: 'snippet', mine: true });
  const c = j.items && j.items[0];
  S.me = c ? { id: c.id, name: c.snippet.title, av: thumb(c.snippet) } : { id: '', name: '', av: '' };
  LS.set('me', S.me);
}
async function loadPlaylists() {
  const it = await all('playlists', { part: 'snippet,contentDetails', mine: true });
  S.playlists = it.map((p, i) => ({ id: p.id, name: p.snippet.title, th: thumb(p.snippet), count: p.contentDetails.itemCount, pos: i }));
}
async function loadLiked() {
  const it = await all('videos', { part: 'snippet,contentDetails', myRating: 'like' }, 1500);
  const n = it.length;
  S.liked = it.map((v, i) => mkTrack(v.id, v.snippet.title, v.snippet.channelTitle, thumb(v.snippet), { added: n - i, pos: i, dur: iso(v.contentDetails.duration) }));
  S.likedSet = new Set(S.liked.map(x => x.vid));
}
async function loadItems(id) {
  if (id === 'LIKED') { if (!S.liked) await loadLiked(); return S.liked; }
  if (S.items[id]) return S.items[id];
  const it = await all('playlistItems', { part: 'snippet,contentDetails', playlistId: id });
  let hidden = 0; const out = [];
  it.forEach(x => {
    const sn = x.snippet;
    if (!sn.videoOwnerChannelTitle) { hidden++; return; }
    out.push(mkTrack(x.contentDetails.videoId, sn.title, sn.videoOwnerChannelTitle, thumb(sn), { added: Date.parse(sn.publishedAt) || 0, pos: sn.position, itemId: x.id }));
  });
  S.items[id] = out; S.hidden[id] = hidden;
  fillDurations(id, out);
  return out;
}
async function fillDurations(id, list) {
  const todo = list.filter(x => !x.dur);
  for (let i = 0; i < todo.length; i += 50) {
    const part = todo.slice(i, i + 50);
    try {
      const j = await yt('videos', { part: 'contentDetails', id: part.map(x => x.vid).join(',') });
      const m = new Map((j.items || []).map(v => [v.id, iso(v.contentDetails.duration)]));
      part.forEach(x => x.dur = m.get(x.vid) || 0);
    } catch (e) { return; }
  }
  const meta = document.getElementById('pl-meta');
  if (meta && meta.dataset.id === id) meta.textContent = metaText(id, list);
}
function bootData() {
  if (S.busy.boot) return; S.busy.boot = true;
  const after = () => { S.busy.boot = false; };
  Promise.all([
    loadMe().then(() => refresh(['home', 'library', 'settings'])),
    loadPlaylists().then(() => refresh(['home', 'library']))
  ]).then(() => loadLiked()).then(() => refresh(['home', 'library', 'pl'])).catch(e => {
    if (e.message !== 'auth' && e.message !== 'quota') { S.err = true; refresh(['home', 'library']); }
  }).finally(after);
}

/* ---------- préférences (gardées sur l'appareil) ---------- */
const getSort = id => (LS.get('sort', {})[id]) || 'recent';
const setSort = (id, k) => { const s = LS.get('sort', {}); s[id] = k; LS.set('sort', s); };
function sortList(id, list) {
  const k = getSort(id);
  const coll = new Intl.Collator(S.lang, { sensitivity: 'base', numeric: true });
  const a = list.slice();
  if (k === 'recent') a.sort((x, y) => y.added - x.added);
  else if (k === 'old') a.sort((x, y) => x.added - y.added);
  else if (k === 'az') a.sort((x, y) => coll.compare(x.title, y.title));
  else if (k === 'za') a.sort((x, y) => coll.compare(y.title, x.title));
  else if (k === 'artist') a.sort((x, y) => coll.compare(x.artist, y.artist) || coll.compare(x.title, y.title));
  else if (k === 'plays') { const p = LS.get('plays', {}); a.sort((x, y) => (p[y.vid] || 0) - (p[x.vid] || 0) || y.added - x.added); }
  else if (k === 'yt') a.sort((x, y) => x.pos - y.pos);
  else if (k === 'custom') {
    const o = LS.get('order', {})[id];
    if (!o) return a.sort((x, y) => x.pos - y.pos);
    const ix = new Map(o.map((v, i) => [v, i]));
    const unk = a.filter(x => !ix.has(x.vid)).sort((x, y) => y.added - x.added);
    const kn = a.filter(x => ix.has(x.vid)).sort((x, y) => ix.get(x.vid) - ix.get(y.vid));
    return unk.concat(kn);
  }
  return a;
}
const SORTS = [['recent', 'schedule'], ['old', 'history'], ['az', 'sort_by_alpha'], ['za', 'sort_by_alpha'], ['artist', 'person'], ['plays', 'trending_up']];

/* ---------- navigation ---------- */
let curView = '';
function route(keep) {
  const h = (location.hash.slice(1) || '/').split('/');
  const a = h[1] || '', b = decodeURIComponent(h[2] || '');
  closeSheet(true);
  const y = window.scrollY;
  curView = a === 'pl' ? 'pl' : a || 'home';
  if (a === 'search') vSearch();
  else if (a === 'library') vLibrary();
  else if (a === 'pl') vPlaylist(b);
  else if (a === 'settings') vSettings();
  else vHome();
  renderNav();
  window.scrollTo(0, keep ? y : 0);
}
function refresh(views) { if (views.includes(curView)) route(true); }
window.addEventListener('hashchange', () => route(false));
function renderNav() {
  const n = $('#nav'), cv = curView === 'pl' ? 'library' : curView;
  n.innerHTML = [['home', '#/', 'home'], ['search', '#/search', 'search'], ['library', '#/library', 'library_music']]
    .map(([k, h, ic]) => `<a href="${h}" class="${cv === k ? 'on' : ''}">${icon(ic)}${esc(t(k))}</a>`).join('');
}

/* ---------- morceaux d'écran ---------- */
const likedCover = (cls = '') => `<span class="lk ${cls}">${icon('favorite', 1)}</span>`;
function topBar(title) {
  const av = S.me && S.me.av ? `<img src="${esc(S.me.av)}" alt="">` : '';
  return `<div class="top"><a class="avatar" href="#/settings">${av}</a>` +
    (title ? `<h1>${esc(title)}</h1>` : `<div class="logo">mix<i>o</i></div><div class="sp"></div>`) +
    `<a class="ibtn" href="#/settings">${icon('settings')}</a></div>`;
}
function trackRow(tr, i, opts = {}) {
  const liked = S.likedSet.has(tr.vid);
  const cur = P.q[P.i] && P.q[P.i].vid === tr.vid;
  return `<div class="tr${cur ? ' cur' : ''}${cur && !P.playing ? ' paused' : ''}" data-i="${i}" data-vid="${esc(tr.vid)}" role="button">` +
    `<img loading="lazy" src="${esc(tr.th)}" alt="">` +
    `<div class="t"><b>${esc(tr.title)}</b><span>${cur ? '<span class="eq"><i></i><i></i><i></i></span>' : ''}${esc(tr.artist)}</span></div>` +
    (opts.drag ? `<span class="ibtn drag">${icon('drag_indicator')}</span>` :
      `<button class="ibtn lkb${liked ? ' liked' : ''}" data-act="like">${icon('favorite', liked)}</button><button class="ibtn" data-act="more">${icon('more_vert')}</button>`) +
    `</div>`;
}
function bindRows(box, list, from) {
  box.onclick = e => {
    const row = e.target.closest('.tr'); if (!row) return;
    const tr = list[+row.dataset.i]; if (!tr) return;
    const act = e.target.closest('[data-act]');
    if (act && act.dataset.act === 'like') { e.stopPropagation(); toggleLike(tr); return; }
    if (act && act.dataset.act === 'more') { e.stopPropagation(); trackSheet(tr); return; }
    if (e.target.closest('.drag')) return;
    playList(list, +row.dataset.i, from);
  };
}
function markRows() {
  const vid = P.q[P.i] && P.q[P.i].vid;
  document.querySelectorAll('.tr[data-vid]').forEach(r => {
    const on = r.dataset.vid === vid;
    r.classList.toggle('cur', on); r.classList.toggle('paused', on && !P.playing);
    const sp = r.querySelector('.t span'); if (!sp) return;
    const eq = sp.querySelector('.eq');
    if (on && !eq) sp.insertAdjacentHTML('afterbegin', '<span class="eq"><i></i><i></i><i></i></span>');
    if (!on && eq) eq.remove();
  });
  document.querySelectorAll('.lkb').forEach(b => {
    const r = b.closest('.tr'); const on = S.likedSet.has(r.dataset.vid);
    b.classList.toggle('liked', on); b.innerHTML = icon('favorite', on);
  });
}
function loadingBox() { return `<div class="center"><div class="spin"></div></div>`; }
function errorBox() { return `<div class="center">${esc(t('errLoad'))}<button onclick="S.err=null;bootData();route(true)">${esc(t('retry'))}</button></div>`; }

/* ---------- Accueil ---------- */
function vHome() {
  const hr = new Date().getHours();
  const greet = hr < 12 ? t('morning') : hr < 18 ? t('afternoon') : t('evening');
  let h = topBar() + `<div class="greet">${esc(greet)}</div>`;
  if (isAndroid && !isBrave && !DEMO) h += `<div class="banner">${icon('bedtime')}<span>${esc(t('notBrave'))}</span></div>`;
  if (S.err && !S.playlists) { $('#view').innerHTML = h + errorBox(); return; }
  const pls = libSorted('played');
  h += `<div class="quick"><a class="q" href="#/pl/LIKED">${likedCover()}<span class="n">${esc(t('liked'))}</span></a>` +
    (S.playlists ? pls.slice(0, 5).map(p => `<a class="q" href="#/pl/${encodeURIComponent(p.id)}"><img src="${esc(p.th)}" alt=""><span class="n">${esc(p.name)}</span></a>`).join('')
      : '<div class="q sk"></div><div class="q sk"></div><div class="q sk"></div>') + `</div>`;
  const hist = LS.get('hist', []);
  if (hist.length) {
    h += `<h2 class="sec">${esc(t('recent'))}</h2><div class="row" id="h-hist">` +
      hist.slice(0, 20).map((x, i) => `<button class="card" data-i="${i}"><img loading="lazy" src="${esc(x.th)}" alt=""><b>${esc(x.title)}</b><span>${esc(x.artist)}</span></button>`).join('') + `</div>`;
  }
  if (S.playlists && S.playlists.length) {
    h += `<h2 class="sec">${esc(t('yourLists'))}</h2><div class="row">` +
      pls.map(p => `<a class="card" href="#/pl/${encodeURIComponent(p.id)}"><img loading="lazy" src="${esc(p.th)}" alt=""><b>${esc(p.name)}</b><span>${esc(t('tracks', p.count))}</span></a>`).join('') + `</div>`;
  }
  h += `<div class="soon">${icon('auto_awesome')}<span>${esc(t('soon'))}</span></div>`;
  $('#view').innerHTML = h;
  const hh = $('#h-hist');
  if (hh) hh.onclick = e => { const c = e.target.closest('.card'); if (c) playList(hist, +c.dataset.i, { type: 'hist', name: t('recent') }); };
}

/* ---------- Bibliothèque ---------- */
function libSorted(k) {
  const pls = (S.playlists || []).slice();
  const coll = new Intl.Collator(S.lang, { sensitivity: 'base', numeric: true });
  const played = LS.get('plPlayed', {});
  if (k === 'played') pls.sort((a, b) => (played[b.id] || 0) - (played[a.id] || 0) || a.pos - b.pos);
  else if (k === 'az') pls.sort((a, b) => coll.compare(a.name, b.name));
  else if (k === 'count') pls.sort((a, b) => b.count - a.count);
  else pls.sort((a, b) => a.pos - b.pos);
  return pls;
}
const LIBSORTS = [['played', 'schedule', 'l_played'], ['az', 'sort_by_alpha', 'l_az'], ['count', 'format_list_numbered', 'l_count'], ['yt', 'smart_display', 's_yt']];
function vLibrary() {
  const k = LS.get('libSort', 'played');
  const lab = (LIBSORTS.find(x => x[0] === k) || LIBSORTS[0])[2];
  let h = topBar(t('library')) +
    `<div class="lib-sort"><button id="lib-sort">${icon('swap_vert')}${esc(t(lab))}</button></div>` +
    `<a class="li" href="#/pl/LIKED">${likedCover()}<div class="t"><b>${esc(t('liked'))}</b><span>${icon('push_pin', 1).replace('class="ms f"', 'class="ms f pin"')}${esc(t('list'))}${S.liked ? ' · ' + esc(t('tracks', S.liked.length)) : ''}</span></div></a>`;
  if (S.err && !S.playlists) h += errorBox();
  else if (!S.playlists) h += loadingBox();
  else h += libSorted(k).map(p => `<a class="li" href="#/pl/${encodeURIComponent(p.id)}"><img loading="lazy" src="${esc(p.th)}" alt=""><div class="t"><b>${esc(p.name)}</b><span>${esc(t('list'))} · ${esc(t('tracks', p.count))}</span></div></a>`).join('');
  $('#view').innerHTML = h;
  $('#lib-sort').onclick = () => sheet(`<h4>${esc(t('libSort'))}</h4>` + LIBSORTS.map(([key, ic, l]) =>
    `<button class="opt${key === k ? ' on' : ''}" data-k="${key}">${icon(ic)}<span class="lb">${esc(t(l))}</span>${key === k ? icon('check') : ''}</button>`).join(''),
    e => { const b = e.target.closest('[data-k]'); if (b) { LS.set('libSort', b.dataset.k); closeSheet(); vLibrary(); } });
}

/* ---------- Une liste ---------- */
function plInfo(id) {
  if (id === 'LIKED') return { id, name: t('liked'), th: '', liked: true };
  return (S.playlists || []).find(p => p.id === id) || { id, name: '', th: '' };
}
function metaText(id, list) {
  const tot = list.reduce((s, x) => s + (x.dur || 0), 0);
  let m = t('tracks', list.length);
  if (tot && list.every(x => x.dur !== undefined)) m += ' · ' + t('hours', Math.floor(tot / 3600), Math.floor(tot % 3600 / 60));
  return m;
}
async function vPlaylist(id) {
  const info = plInfo(id);
  const v = $('#view');
  const head = (cover) => `<div class="plv"><div class="phead" id="phead"></div>` +
    `<div class="pl-top"><button class="ibtn" onclick="history.length>1?history.back():location.hash='#/library'">${icon('arrow_back')}</button>` +
    `<button class="ibtn" id="pl-more">${icon('more_vert')}</button></div>` +
    `<div class="pcover">${cover}</div>`;
  const cover = info.liked ? likedCover() : `<img src="${esc(info.th)}" alt="">`;
  const list0 = id === 'LIKED' ? S.liked : S.items[id];
  if (!list0) {
    v.innerHTML = head(cover) + `<div class="pinfo"><h1>${esc(info.name)}</h1></div>` + loadingBox() + `</div>`;
    tint(info);
    try { await loadItems(id); } catch (e) { if (e.message !== 'auth') v.innerHTML = head(cover) + errorBox() + '</div>'; return; }
    if (curView !== 'pl' || decodeURIComponent((location.hash.split('/')[2] || '')) !== id) return;
  }
  const all = id === 'LIKED' ? S.liked : S.items[id];
  const k = getSort(id);
  const kl = k === 'custom' ? 's_custom' : k === 'yt' ? 's_yt' : 's_' + k;
  const av = S.me && S.me.av ? `<img src="${esc(S.me.av)}" alt="">` : '';
  let h = head(cover) +
    `<div class="pinfo"><h1>${esc(info.name)}</h1><div class="own">${av}${esc(t('yourList'))}</div><div class="meta" id="pl-meta" data-id="${esc(id)}">${esc(metaText(id, all))}</div></div>` +
    `<div class="pact">${id !== 'LIKED' ? `<button class="ibtn" id="pl-share">${icon('share')}</button>` : ''}<span class="sp"></span>` +
    `<button class="ibtn" id="pl-shuf">${icon('shuffle')}</button><button class="btnplay" id="pl-play">${icon('play_arrow', 1)}</button></div>` +
    `<div class="sortbar"><button class="sortbtn" id="pl-sort">${icon(k === 'custom' ? 'drag_indicator' : 'swap_vert')}<span class="l">${esc(t(kl))}</span></button>` +
    `<label class="findin">${icon('search')}<input id="pl-find" type="search" placeholder="${esc(t('findIn'))}" autocomplete="off"></label></div>` +
    `<div id="pl-rows"></div>` +
    (S.hidden[id] ? `<div class="note">${esc(t('hidden', S.hidden[id]))}</div>` : '') + `</div>`;
  v.innerHTML = h;
  tint(info);
  const from = { type: 'pl', id, name: info.name };
  let shown = sortList(id, all);
  const rows = $('#pl-rows');
  const draw = (q) => {
    const qq = norm(q);
    shown = sortList(id, all);
    if (qq) shown = shown.filter(x => norm(x.title + ' ' + x.artist).includes(qq));
    const drag = k === 'custom' && !qq;
    rows.innerHTML = shown.length ? shown.map((x, i) => trackRow(x, i, { drag })).join('') : `<div class="center">${esc(all.length ? t('noResult') : t('empty'))}</div>`;
    bindRows(rows, shown, from);
    if (drag) bindDrag(rows, id, () => shown);
  };
  draw('');
  $('#pl-find').oninput = e => draw(e.target.value);
  $('#pl-play').onclick = () => playList(shown, 0, from);
  $('#pl-shuf').onclick = () => playList(shown, Math.floor(Math.random() * shown.length), from, true);
  $('#pl-sort').onclick = () => sortSheet(id, info.name);
  $('#pl-more').onclick = () => sheet(`<h4>${esc(info.name)}</h4>` +
    (id !== 'LIKED' ? `<button class="opt" data-k="yt">${icon('smart_display')}<span class="lb">${esc(t('openYT'))}</span></button>` : '') +
    `<button class="opt" data-k="sort">${icon('swap_vert')}<span class="lb">${esc(t('sortTitle'))}</span></button>`,
    e => { const b = e.target.closest('[data-k]'); if (!b) return; closeSheet(); if (b.dataset.k === 'yt') window.open('https://www.youtube.com/playlist?list=' + id, '_blank'); else sortSheet(id, info.name); });
  const sh = $('#pl-share'); if (sh) sh.onclick = () => share(info.name, 'https://www.youtube.com/playlist?list=' + id);
}
function sortSheet(id, name) {
  const k = getSort(id);
  const opt = (key, ic, lab, sub) => `<button class="opt${key === k ? ' on' : ''}" data-k="${key}">${icon(ic)}<span class="lb">${esc(t(lab))}${sub ? `<small>${esc(t(sub))}</small>` : ''}</span>${key === k ? icon('check') : ''}</button>`;
  sheet(`<h4>${esc(t('sortTitle'))}</h4><div class="sub">${esc(t('sortKept', name))}</div>` +
    SORTS.map(([key, ic]) => opt(key, ic, 's_' + key)).join('') + `<div class="sep"></div>` +
    opt('custom', 'drag_indicator', 's_custom', 's_customSub') + opt('yt', 'smart_display', 's_yt'),
    e => { const b = e.target.closest('[data-k]'); if (!b) return; setSort(id, b.dataset.k); closeSheet(); route(true); });
}
function tint(info) {
  const el = $('#phead'); if (!el) return;
  const set = c => { el.style.background = `linear-gradient(to bottom, ${c} 0%, ${shade(c, .45)} 55%, var(--bg) 100%)`; };
  if (info.liked) return set('rgb(70,92,20)');
  colorOf(info.th).then(set);
}

/* glisser-déposer (Mon ordre) */
function bindDrag(box, id, getList) {
  box.querySelectorAll('.drag').forEach(hd => {
    hd.onpointerdown = e => {
      e.preventDefault();
      const row = hd.closest('.tr'); row.classList.add('dragging');
      const pid = e.pointerId;
      let raf = 0, lastY = e.clientY;
      const scroller = () => {
        const edge = 80, H = innerHeight;
        if (lastY < edge) scrollBy(0, -10); else if (lastY > H - edge - 140) scrollBy(0, 10);
        raf = requestAnimationFrame(scroller);
      };
      raf = requestAnimationFrame(scroller);
      // écoute sur toute la page : la ligne déplacée ne doit pas perdre le doigt
      const move = ev => {
        if (ev.pointerId !== pid) return;
        ev.preventDefault();
        lastY = ev.clientY;
        // place la ligne avant le premier titre dont le milieu est sous le doigt
        const others = [...box.querySelectorAll('.tr')].filter(r => r !== row);
        const target = others.find(r => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
        if (target) { if (target.previousElementSibling !== row) box.insertBefore(row, target); }
        else if (box.lastElementChild !== row) box.appendChild(row);
      };
      const end = ev => {
        if (ev.pointerId !== pid) return;
        removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
        cancelAnimationFrame(raf); row.classList.remove('dragging');
        const order = [...box.querySelectorAll('.tr')].map(r => r.dataset.vid);
        const o = LS.get('order', {}); o[id] = order; LS.set('order', o);
        const list = getList(); const byVid = new Map(list.map(x => [x.vid, x]));
        const nl = order.map(v => byVid.get(v)).filter(Boolean);
        list.length = 0; nl.forEach(x => list.push(x));
        box.querySelectorAll('.tr').forEach((r, i) => r.dataset.i = i);
        toast(t('dragDone'));
      };
      addEventListener('pointermove', move, { passive: false });
      addEventListener('pointerup', end); addEventListener('pointercancel', end);
    };
  });
}

/* ---------- Recherche ---------- */
let lastSearch = { q: '', yt: null };
function vSearch() {
  const v = $('#view');
  v.innerHTML = `<form class="sfield" id="s-form">${icon('search')}<input id="s-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(t('searchPh'))}" value="${esc(lastSearch.q)}"><button type="button" id="s-x">${icon('close')}</button></form><div id="s-res"></div>`;
  const q = $('#s-q'), res = $('#s-res');
  const draw = () => {
    const s = q.value.trim(), ns = norm(s);
    if (!s) {
      const rec = LS.get('searches', []);
      res.innerHTML = rec.length ? `<h2 class="sec">${esc(t('recentSearches'))}</h2>` + rec.map(r => `<button class="rs" data-q="${esc(r)}">${icon('history')}<span class="l">${esc(r)}</span></button>`).join('') +
        `<button class="rs" id="s-clear">${icon('delete')}<span class="l">${esc(t('clear'))}</span></button>` : `<div class="center">${esc(t('searchHint'))}</div>`;
      res.onclick = e => {
        if (e.target.closest('#s-clear')) { LS.set('searches', []); draw(); return; }
        const b = e.target.closest('[data-q]'); if (b) { q.value = b.dataset.q; runYT(); }
      };
      return;
    }
    const seen = new Set(), loc = [];
    const pool = [].concat(S.liked || [], ...Object.values(S.items));
    for (const x of pool) { if (seen.has(x.vid)) continue; if (norm(x.title + ' ' + x.artist).includes(ns)) { seen.add(x.vid); loc.push(x); if (loc.length >= 30) break; } }
    const pls = (S.playlists || []).filter(p => norm(p.name).includes(ns)).slice(0, 4);
    let h = '';
    if (pls.length || loc.length) {
      h += `<h2 class="sec">${esc(t('inLibrary'))}</h2>` + pls.map(p => `<a class="li" href="#/pl/${encodeURIComponent(p.id)}"><img src="${esc(p.th)}" alt=""><div class="t"><b>${esc(p.name)}</b><span>${esc(t('list'))} · ${esc(t('tracks', p.count))}</span></div></a>`).join('') + `<div id="s-loc"></div>`;
    }
    const ytl = lastSearch.q === s && lastSearch.yt;
    h += `<h2 class="sec">${esc(t('onYouTube'))}</h2><div id="s-yt">${ytl ? '' : `<div class="note">${esc(t('searchHint'))}</div>`}</div>`;
    res.innerHTML = h; res.onclick = null;
    const sl = $('#s-loc'); if (sl) { sl.innerHTML = loc.map((x, i) => trackRow(x, i)).join(''); bindRows(sl, loc, { type: 'search', name: s }); }
    if (ytl) { const sy = $('#s-yt'); sy.innerHTML = ytl.length ? ytl.map((x, i) => trackRow(x, i)).join('') : `<div class="note">${esc(t('noResult'))}</div>`; bindRows(sy, ytl, { type: 'search', name: s }); }
  };
  const runYT = async () => {
    const s = q.value.trim(); if (!s) return;
    q.blur();
    const rec = LS.get('searches', []).filter(x => x.toLowerCase() !== s.toLowerCase()); rec.unshift(s); LS.set('searches', rec.slice(0, 10));
    lastSearch = { q: s, yt: null }; draw();
    const sy = $('#s-yt'); if (sy) sy.innerHTML = loadingBox();
    try {
      const j = await yt('search', { part: 'snippet', type: 'video', videoCategoryId: '10', maxResults: 25, q: s });
      lastSearch.yt = (j.items || []).map((x, i) => mkTrack(x.id.videoId, decodeHTML(x.snippet.title), x.snippet.channelTitle, thumb(x.snippet), { added: 0, pos: i }));
    } catch (e) { lastSearch.yt = []; }
    if (curView === 'search') draw();
  };
  q.oninput = draw;
  $('#s-form').onsubmit = e => { e.preventDefault(); runYT(); };
  $('#s-x').onclick = () => { q.value = ''; lastSearch = { q: '', yt: null }; draw(); q.focus(); };
  draw();
}
function decodeHTML(s) { const d = document.createElement('textarea'); d.innerHTML = s; return d.value; }

/* ---------- Paramètres ---------- */
function vSettings() {
  const me = S.me || {};
  $('#view').innerHTML = `<div class="set-h"><button class="ibtn" onclick="history.length>1?history.back():location.hash='#/'">${icon('arrow_back')}</button><h1>${esc(t('settings'))}</h1></div>` +
    `<div class="me">${me.av ? `<img src="${esc(me.av)}" alt="">` : ''}<div><b>${esc(me.name || '')}</b><span>${esc(t('account'))} Google</span></div></div>` +
    `<div class="grp"><h3>${esc(t('language'))}</h3>` + Object.keys(I18N).map(k =>
      `<button class="opt${k === S.lang ? ' on' : ''}" data-lang="${k}"><span class="lb">${esc(I18N[k].name)}</span>${k === S.lang ? icon('check') : ''}</button>`).join('') + `</div>` +
    `<div class="grp"><h3>${esc(t('braveTitle'))}</h3><p>${esc(t('braveText'))}</p></div>` +
    `<div class="grp"><button class="opt" id="logout">${icon('logout')}<span class="lb">${esc(t('logout'))}</span></button></div>` +
    `<div class="ver">Mixo ${VERSION}</div>`;
  $('#view').querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { S.lang = b.dataset.lang; LS.set('lang', S.lang); applyLang(); route(true); updateNow(); });
  $('#logout').onclick = logout;
}

/* ---------- feuilles ---------- */
function sheet(html, onclick) {
  closeSheet(true);
  const d = document.createElement('div'); d.className = 'dim'; d.id = 'dim';
  const s = document.createElement('div'); s.className = 'sheet'; s.id = 'sheet';
  s.innerHTML = '<div class="grab"></div>' + html;
  d.onclick = () => closeSheet();
  if (onclick) s.onclick = onclick;
  document.body.append(d, s);
  history.pushState({ sheet: 1 }, '');
}
function closeSheet(silent) {
  const s = $('#sheet'), d = $('#dim');
  if (!s) return;
  s.remove(); d && d.remove();
  if (!silent && history.state && history.state.sheet) history.back();
}
function trackSheet(tr) {
  const liked = S.likedSet.has(tr.vid);
  sheet(`<div class="head"><img src="${esc(tr.th)}" alt=""><div><b>${esc(tr.title)}</b><span>${esc(tr.artist)}</span></div></div>` +
    `<button class="opt" data-k="like">${icon('favorite', liked)}<span class="lb">${esc(t(liked ? 'unlike' : 'like'))}</span></button>` +
    `<button class="opt" data-k="share">${icon('share')}<span class="lb">${esc(t('share'))}</span></button>` +
    `<button class="opt" data-k="yt">${icon('smart_display')}<span class="lb">${esc(t('openYT'))}</span></button>`,
    e => {
      const b = e.target.closest('[data-k]'); if (!b) return; closeSheet();
      if (b.dataset.k === 'like') toggleLike(tr);
      else if (b.dataset.k === 'share') share(tr.title + ' · ' + tr.artist, 'https://youtu.be/' + tr.vid);
      else window.open('https://www.youtube.com/watch?v=' + tr.vid, '_blank');
    });
}
function share(title, url) {
  if (navigator.share) navigator.share({ title, url }).catch(() => {});
  else { navigator.clipboard && navigator.clipboard.writeText(url); toast(t('copied')); }
}

/* ---------- J'aime ---------- */
async function toggleLike(tr) {
  const was = S.likedSet.has(tr.vid);
  if (was) { S.likedSet.delete(tr.vid); if (S.liked) S.liked = S.liked.filter(x => x.vid !== tr.vid); }
  else { S.likedSet.add(tr.vid); if (S.liked) S.liked.unshift(Object.assign({}, tr, { added: (S.liked[0] ? S.liked[0].added : 0) + 1 })); }
  markRows(); updateLikeBtns(); toast(t(was ? 'unlikedOk' : 'likedOk'));
  try { await yt('videos/rate', { id: tr.vid, rating: was ? 'none' : 'like' }, { method: 'POST' }); }
  catch (e) {
    if (was) S.likedSet.add(tr.vid); else S.likedSet.delete(tr.vid);
    markRows(); updateLikeBtns();
  }
}

/* ---------- couleurs des pochettes ---------- */
const colorCache = {};
function colorOf(url) {
  if (!url) return Promise.resolve('rgb(40,40,48)');
  if (colorCache[url]) return Promise.resolve(colorCache[url]);
  return new Promise(res => {
    const img = new Image(); img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = c.height = 12;
        const x = c.getContext('2d'); x.drawImage(img, 0, 0, 12, 12);
        const d = x.getImageData(0, 0, 12, 12).data; let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) { const l = d[i] + d[i + 1] + d[i + 2]; if (l < 40 || l > 720) continue; r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
        if (!n) { res(colorCache[url] = 'rgb(50,50,58)'); return; }
        let [R, G, B] = [r / n, g / n, b / n];
        const mx = Math.max(R, G, B), k = mx > 130 ? 130 / mx : 1;
        res(colorCache[url] = `rgb(${R * k | 0},${G * k | 0},${B * k | 0})`);
      } catch (e) { res('rgb(50,50,58)'); }
    };
    img.onerror = () => res('rgb(50,50,58)');
    img.src = url;
  });
}
function shade(rgb, f) { const m = rgb.match(/\d+/g) || [40, 40, 48]; return `rgb(${m[0] * f | 0},${m[1] * f | 0},${m[2] * f | 0})`; }

/* ---------- Lecteur ---------- */
const P = { q: [], orig: null, i: -1, from: null, chunk: 0, clen: 0, ready: false, yt: null, playing: false, pending: null, counted: '', rep: LS.get('rep', 'off'), shuf: false, skip: false, prevI: -1 };
const CH = 150;
function loadYT() {
  if (DEMO) return;
  window.onYouTubeIframeAPIReady = () => {
    P.yt = new YT.Player('yt', {
      width: '100%', height: '100%',
      playerVars: { playsinline: 1, controls: 0, rel: 0, disablekb: 1, iv_load_policy: 3, fs: 0 },
      events: {
        onReady: () => { P.ready = true; if (P.pending) { const f = P.pending; P.pending = null; f(); } },
        onStateChange: onYTState,
        onError: () => { toast(t('unavailable')); setTimeout(next, 600); }
      }
    });
  };
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
}
function shuffleArr(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; }
function playList(list, idx, from, shuffle) {
  if (!list || !list.length) return;
  let q = list.slice(); P.orig = q.slice();
  P.shuf = !!shuffle;
  if (shuffle) { const first = q.splice(idx, 1)[0]; shuffleArr(q); q.unshift(first); idx = 0; }
  P.q = q; P.i = idx; P.from = from;
  if (from && from.type === 'pl') { const pp = LS.get('plPlayed', {}); pp[from.id] = Date.now(); LS.set('plPlayed', pp); }
  loadChunk(idx, 0);
  P.playing = true; updateNow(); markRows();
}
function loadChunk(i, start) {
  if (!P.ready) { P.pending = () => loadChunk(i, start); return; }
  P.chunk = Math.max(0, i - 20);
  const ids = P.q.slice(P.chunk, P.chunk + CH).map(x => x.vid);
  P.clen = ids.length; P.skip = true;
  P.yt.loadPlaylist(ids, i - P.chunk, start || 0);
  P.yt.setLoop(false);
}
function onYTState(e) {
  const st = e.data;
  if (st === 1) {
    const idx = P.chunk + P.yt.getPlaylistIndex();
    if (idx !== P.i && P.rep === 'one' && !P.skip && P.prevI >= 0) { P.skip = true; P.yt.playVideoAt(P.prevI - P.chunk); return; }
    P.skip = false; P.i = idx; P.prevI = idx; P.playing = true;
    const tr = P.q[P.i];
    if (tr && P.counted !== P.i + tr.vid) { P.counted = P.i + tr.vid; countPlay(tr); }
    updateNow(); markRows();
  } else if (st === 2) { P.playing = false; updatePlayBtns(); markRows(); }
  else if (st === 0) {
    const last = P.yt.getPlaylistIndex() === P.clen - 1;
    if (P.rep === 'one') { P.yt.seekTo(0); P.yt.playVideo(); return; }
    if (last) {
      if (P.chunk + P.clen < P.q.length) loadChunk(P.chunk + P.clen, 0);
      else if (P.rep === 'all') loadChunk(0, 0);
      else { P.playing = false; updatePlayBtns(); toast(t('queueEnd')); }
    }
  }
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = P.playing ? 'playing' : 'paused';
}
function next() {
  if (!P.q.length) return;
  if (P.i + 1 >= P.q.length) { if (P.rep === 'all') loadChunk(0, 0); return; }
  P.skip = true;
  if (P.ready && P.i + 1 < P.chunk + P.clen) P.yt.nextVideo(); else loadChunk(P.i + 1, 0);
  P.i++; updateNow();
}
function prev() {
  if (!P.q.length) return;
  if (P.ready && P.yt.getCurrentTime && P.yt.getCurrentTime() > 3) { P.yt.seekTo(0); return; }
  if (P.i <= 0) { P.ready && P.yt.seekTo(0); return; }
  P.skip = true;
  if (P.ready && P.i - 1 >= P.chunk) P.yt.previousVideo(); else loadChunk(P.i - 1, 0);
  P.i--; updateNow();
}
function toggle() {
  if (!P.ready || !P.q.length) return;
  if (P.yt.getPlayerState() === 1) P.yt.pauseVideo(); else P.yt.playVideo();
}
function toggleShuffle() {
  if (!P.q.length) return;
  const cur = P.q[P.i]; const tm = P.ready ? P.yt.getCurrentTime() : 0;
  if (!P.shuf) { const rest = P.q.slice(0, P.i).concat(P.q.slice(P.i + 1)); P.q = [cur].concat(shuffleArr(rest)); P.i = 0; P.shuf = true; }
  else { P.q = P.orig.slice(); P.i = Math.max(0, P.q.findIndex(x => x.vid === cur.vid)); P.shuf = false; }
  loadChunk(P.i, tm); updateNow();
}
function cycleRepeat() {
  P.rep = P.rep === 'off' ? 'all' : P.rep === 'all' ? 'one' : 'off';
  LS.set('rep', P.rep); updateNow();
}
function countPlay(tr) {
  const p = LS.get('plays', {}); p[tr.vid] = (p[tr.vid] || 0) + 1; LS.set('plays', p);
  let h = LS.get('hist', []).filter(x => x.vid !== tr.vid);
  h.unshift({ vid: tr.vid, title: tr.title, artist: tr.artist, th: tr.th, added: Date.now(), pos: 0 });
  LS.set('hist', h.slice(0, 50));
}
function updatePlayBtns() {
  const ic = P.playing ? 'pause' : 'play_arrow';
  $('#p-play').innerHTML = icon(ic, 1);
  const mp = $('#m-play'); if (mp) mp.innerHTML = icon(ic, 1);
}
function updateLikeBtns() {
  const tr = P.q[P.i]; if (!tr) return;
  const on = S.likedSet.has(tr.vid);
  const b = $('#p-like'); b.classList.toggle('liked', on); b.innerHTML = icon('favorite', on);
  const m = $('#m-like'); if (m) { m.classList.toggle('liked', on); m.innerHTML = icon('favorite', on); }
}
function updateNow() {
  const tr = P.q[P.i];
  const mini = $('#mini');
  if (!tr) { mini.hidden = true; return; }
  mini.hidden = false;
  mini.innerHTML = `<img src="${esc(tr.th)}" alt=""><div class="t"><b>${esc(tr.title)}</b><span>${esc(tr.artist)}</span></div>` +
    `<button class="ibtn" id="m-like">${icon('favorite')}</button><button class="ibtn" id="m-play">${icon('play_arrow', 1)}</button><div class="bar"><i id="m-bar"></i></div>`;
  $('#p-title').textContent = tr.title; $('#p-artist').textContent = tr.artist;
  $('#p-from-l').textContent = t('playingFrom'); $('#p-from').textContent = P.from ? P.from.name : '';
  $('#p-shuf').classList.toggle('on', P.shuf);
  const rp = $('#p-rep'); rp.classList.toggle('on', P.rep !== 'off'); rp.classList.toggle('one', P.rep === 'one');
  rp.innerHTML = icon(P.rep === 'one' ? 'repeat_one' : 'repeat');
  updatePlayBtns(); updateLikeBtns();
  colorOf(tr.th).then(c => {
    $('#player').style.background = `linear-gradient(to bottom, ${c} 0%, ${shade(c, .55)} 45%, ${shade(c, .18)} 100%)`;
    mini.style.background = shade(c, .7);
  });
  const nx = P.q.slice(P.i + 1, P.i + 6);
  const nl = $('#p-next-list');
  nl.hidden = !nx.length;
  nl.innerHTML = `<h5>${esc(t('nowPlaying'))} · ${esc(P.from ? P.from.name : '')}</h5>` + nx.map((x, k) => trackRow(x, P.i + 1 + k).replace(/<button class="ibtn lkb[\s\S]*?<\/button><button class="ibtn" data-act="more">[\s\S]*?<\/button>/, '')).join('');
  nl.onclick = e => { const r = e.target.closest('.tr'); if (!r) return; const j = +r.dataset.i; P.skip = true; if (P.ready && j < P.chunk + P.clen) P.yt.playVideoAt(j - P.chunk); else loadChunk(j, 0); P.i = j; updateNow(); };
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: tr.title, artist: tr.artist, album: 'Mixo', artwork: [{ src: `https://i.ytimg.com/vi/${tr.vid}/hqdefault.jpg`, sizes: '480x360', type: 'image/jpeg' }] });
  }
}
function openPlayer() { if (!P.q.length) return; $('#player').classList.add('open'); $('#player').setAttribute('aria-hidden', 'false'); history.pushState({ player: 1 }, ''); }
function closePlayer(silent) {
  const p = $('#player'); if (!p.classList.contains('open')) return;
  p.classList.remove('open'); p.setAttribute('aria-hidden', 'true');
  if (!silent && history.state && history.state.player) history.back();
}
window.addEventListener('popstate', () => { if ($('#sheet')) closeSheet(true); else closePlayer(true); });
function bindPlayer() {
  $('#mini').onclick = e => {
    if (e.target.closest('#m-play')) { e.stopPropagation(); toggle(); return; }
    if (e.target.closest('#m-like')) { e.stopPropagation(); toggleLike(P.q[P.i]); return; }
    openPlayer();
  };
  $('#p-close').onclick = () => closePlayer();
  $('#p-play').onclick = toggle; $('#p-next').onclick = next; $('#p-prev').onclick = prev;
  $('#p-shuf').onclick = toggleShuffle; $('#p-rep').onclick = cycleRepeat;
  $('#p-like').onclick = () => P.q[P.i] && toggleLike(P.q[P.i]);
  $('#p-more').onclick = () => P.q[P.i] && trackSheet(P.q[P.i]);
  $('#p-share').onclick = () => { const tr = P.q[P.i]; tr && share(tr.title + ' · ' + tr.artist, 'https://youtu.be/' + tr.vid); };
  $('#p-yt').onclick = () => { const tr = P.q[P.i]; if (tr) { P.ready && P.yt.pauseVideo(); window.open('https://www.youtube.com/watch?v=' + tr.vid, '_blank'); } };
  $('#p-tap').onclick = toggle;
  const bar = $('#p-bar');
  const seek = e => { if (!P.ready) return; const r = bar.getBoundingClientRect(); const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); P.yt.seekTo(f * (P.yt.getDuration() || 0), true); paintProg(f); };
  bar.onpointerdown = e => { bar.setPointerCapture(e.pointerId); seek(e); bar.onpointermove = seek; };
  bar.onpointerup = bar.onpointercancel = () => { bar.onpointermove = null; };
  // fermer le lecteur en le tirant vers le bas
  let y0 = null;
  $('#player').addEventListener('touchstart', e => { if ($('#player').scrollTop <= 0 && !e.target.closest('#p-bar')) y0 = e.touches[0].clientY; }, { passive: true });
  $('#player').addEventListener('touchend', e => { if (y0 != null && e.changedTouches[0].clientY - y0 > 110) closePlayer(); y0 = null; }, { passive: true });
  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', () => P.ready && P.yt.playVideo());
    ms.setActionHandler('pause', () => P.ready && P.yt.pauseVideo());
    ms.setActionHandler('nexttrack', next);
    ms.setActionHandler('previoustrack', prev);
    try { ms.setActionHandler('seekto', d => P.ready && P.yt.seekTo(d.seekTime, true)); } catch (e) {}
  }
  setInterval(() => {
    if (!P.ready || !P.q.length || !P.yt.getDuration) return;
    const d = P.yt.getDuration() || 0, c = P.yt.getCurrentTime() || 0;
    paintProg(d ? c / d : 0, c, d);
  }, 500);
}
function paintProg(f, c, d) {
  const pct = (f * 100).toFixed(2) + '%';
  const b = $('#p-bar'); b.querySelector('i').style.width = pct; b.querySelector('u').style.left = pct;
  const m = $('#m-bar'); if (m) m.style.width = pct;
  if (c != null) { $('#p-cur').textContent = fmt(c); $('#p-dur').textContent = fmt(d); }
}

/* ---------- écran de connexion ---------- */
const GLOGO = '<svg viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/></svg>';
function showLogin() {
  const l = $('#login'); l.hidden = false; $('#app').hidden = true; $('#nav').hidden = true;
  l.innerHTML = `<div class="biglogo">mix<i>o</i></div><p class="tag">${esc(t('tagline'))}</p>` +
    `<button class="gbtn" id="g-in">${GLOGO}<span>${esc(t('login'))}</span></button><small>${esc(t('loginNote'))}</small>` +
    `<div class="langs">${Object.keys(I18N).map(k => `<button class="chip${k === S.lang ? ' on' : ''}" data-lang="${k}">${esc(I18N[k].name)}</button>`).join('')}</div>`;
  l.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { S.lang = b.dataset.lang; LS.set('lang', S.lang); applyLang(); showLogin(); });
  $('#g-in').onclick = () => signIn().then(startApp).catch(() => toast(t('errLoad')));
  loadGIS().catch(() => {});
}
let started = false;
function startApp() {
  $('#login').hidden = true; $('#app').hidden = false; $('#nav').hidden = false;
  if (!started) { started = true; loadYT(); bindPlayer(); }
  route(false); bootData();
}

/* ---------- démarrage ---------- */
applyLang();
if ('serviceWorker' in navigator && !DEMO && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
(function init() {
  if (DEMO) { S.token = 'demo'; S.exp = Infinity; startApp(); return; }
  const tk = LS.get('tok', null);
  if (tk && tk.e > Date.now()) { S.token = tk.t; S.exp = tk.e; startApp(); loadGIS().catch(() => {}); }
  else showLogin();
})();
