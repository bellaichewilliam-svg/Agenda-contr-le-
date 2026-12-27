'use strict';
/* Mixo : appli de musique sur vos listes YouTube.
   Étape 1 : connexion Google, bibliothèque, listes avec tous les tris, J'aime, recherche, lecteur. */

const CLIENT_ID = '776961111180-9bbhkc8f168emtoqb53p0ej9jq0r8u5f.apps.googleusercontent.com';
const SCOPE = 'https://www.googleapis.com/auth/youtube';
const VERSION = '2.42';
const DEMO = /[?&]demo=1/.test(location.search);

/* ---------- petits outils ---------- */
const $ = s => document.querySelector(s);
const LS = {
  get(k, d) { try { const v = localStorage.getItem('mixo.' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) {
    const str = JSON.stringify(v);
    try { localStorage.setItem('mixo.' + k, str); }
    catch (e) {
      // mémoire du téléphone pleine : on vide les réserves (recherches, artistes…) puis on réessaie,
      // pour que la reprise de la lecture et les réglages soient toujours enregistrés
      try { freeSpace(k); localStorage.setItem('mixo.' + k, str); } catch (e2) {}
    }
    if (window.SYNC_KEYS && SYNC_KEYS.includes(k) && !window.syncApplying) scheduleSync();
  },
  del(k) { try { localStorage.removeItem('mixo.' + k); } catch (e) {} }
};
// journal de lecture (pour comprendre les arrêts appli en fond) : gardé sur le téléphone, envoyé au retour dans l'appli
const DG = { a: (() => { try { return JSON.parse(localStorage.getItem('mixo.diag') || '[]'); } catch (e) { return []; } })(), t: 0 };
function dg(type, x) {
  try {
    DG.a.push([Date.now(), type, x == null ? '' : x]); if (DG.a.length > 300) DG.a.splice(0, DG.a.length - 300);
    clearTimeout(DG.t); DG.t = setTimeout(() => { try { localStorage.setItem('mixo.diag', JSON.stringify(DG.a)); } catch (e) {} }, 400);
  } catch (e) {}
}
function dgSend() {
  if (!DG.a.length || (typeof DEMO !== 'undefined' && DEMO)) return;
  const items = DG.a.slice(); DG.a = []; try { localStorage.setItem('mixo.diag', '[]'); } catch (e) {}
  fetch('/api/track', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'diag', v: typeof VERSION !== 'undefined' ? VERSION : '', items }) }).catch(() => {});
}
// appli Android Mixo : elle affiche ce site et garde la musique quand on sort ; on lui dit ce qui joue
// (pour les boutons de l'écran verrouillé), elle appelle appCmd('next' | 'prev' | 'toggle' | 'play' | 'pause')
const IN_APP = /MixoApp\//.test(navigator.userAgent) && !!window.MixoApp;
let appLast = '';
// dernière version publiée de l'appli Android (le fichier /mixo.apk) : à changer à chaque nouvel APK
const APP_LATEST = '3.1';
// appli 2.8 et plus : elle télécharge elle-même ; avant : on passe par Chrome (sinon le lien revient dans Mixo)
const appUpdHref = () => { const v = appVer().split('.').map(Number); return (v[0] > 2 || (v[0] === 2 && (v[1] || 0) >= 8)) ? '/mixo.apk' : 'intent://mixo-app.vercel.app/mixo.apk#Intent;scheme=https;package=com.android.chrome;end'; };
const appVer = () => (navigator.userAgent.match(/MixoApp\/([\d.]+)/) || [])[1] || '0';
const appOld = () => { const a = appVer().split('.').map(Number), b = APP_LATEST.split('.').map(Number); return a[0] < b[0] || (a[0] === b[0] && (a[1] || 0) < (b[1] || 0)); };
function appState() {
  if (!IN_APP) return;
  try {
    const tr = P.q[P.i]; if (!tr) return;
    const st = JSON.stringify({ title: tr.title || '', artist: tr.artist || '', art: tr.vid ? `https://i.ytimg.com/vi/${tr.vid}/hqdefault.jpg` : '', playing: !!P.playing });
    if (st !== appLast) { appLast = st; window.MixoApp.state(st); setTimeout(() => { try { P.ready && appPos(P.yt.getCurrentTime(), P.yt.getDuration()); } catch (e) {} }, 800); }
  } catch (e) {}
}
// position du titre pour la barre de la notification (toutes les 5 s, et à chaque changement)
let appPosN = 0;
function appPos(c, d) {
  if (!IN_APP) return;
  if (typeof window.MixoApp.pos !== 'function') { if (!appPosN++) dg('app-pos', 'absent'); return; }
  try { window.MixoApp.pos(Math.round((c || 0) * 1000), Math.round((d || 0) * 1000), !!P.playing); if (!appPosN++) dg('app-pos', 'ok ' + Math.round(d || 0)); } catch (e) { dg('app-pos', 'err ' + e.message); }
}
// dans l'appli la page reste « visible » : on envoie le journal toutes les 2 minutes
if (IN_APP) setInterval(() => { try { dgSend(); } catch (e) {} }, 120000);
window.appSeek = ms => { try { if (P.ready) { P.yt.seekTo(ms / 1000, true); appPos(ms / 1000, P.yt.getDuration()); } } catch (e) {} };
// mise à jour automatique : l'appli Android garde la page ouverte en permanence (pour la musique), elle ne se recharge donc jamais
// toute seule. On regarde toutes les 3 minutes si une nouvelle version est en ligne ; on recharge dès que rien ne joue.
const curBuild = () => +(((document.querySelector('script[src*="app.js?v="]') || {}).src || '').match(/v=(\d+)/) || [])[1] || 0;
let newBuild = 0;
async function checkUpdate() {
  if (DEMO || newBuild) return maybeReload();
  try {
    const t0 = await (await fetch('/sw.js?u=' + Date.now(), { cache: 'no-store' })).text(), n = +((t0.match(/mixo-(\d+)/) || [])[1] || 0);
    if (n && curBuild() && n > curBuild()) { newBuild = n; dg('maj', curBuild() + '>' + n); maybeReload(); }
  } catch (e) {}
}
function maybeReload() { if (newBuild && !P.playing && !$('#sheet')) { try { saveNow(); } catch (e) {} location.reload(); } }
setInterval(checkUpdate, 180000); setTimeout(checkUpdate, 20000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkUpdate(); });
window.appResume = checkUpdate;
window.appCmd = c => { try { if (c === 'next') next(); else if (c === 'prev') prev(); else if (c === 'toggle') toggle(); else if (c === 'play') { if (!P.playing) toggle(); } else if (c === 'pause') { if (P.playing) toggle(); } } catch (e) {} };
['freeze', 'resume', 'pageshow', 'pagehide'].forEach(ev => addEventListener(ev, () => dg(ev), true));
document.addEventListener('visibilitychange', () => { dg(document.hidden ? 'cache' : 'retour'); if (!document.hidden) setTimeout(dgSend, 3000); });
// Android : un son silencieux joue en continu pendant la musique. Le téléphone considère que l'appli joue toujours,
// donc il laisse démarrer le titre suivant même appli en fond (sinon la nouvelle vidéo reste bloquée jusqu'au retour).
const KA = { a: null };
function keepAlive(on) {
  if (!/Android/i.test(navigator.userAgent)) return;
  try {
    if (on) {
      if (!KA.a) {
        const n = 8000, buf = new ArrayBuffer(44 + n), v = new DataView(buf), w = (o, str) => { for (let k = 0; k < str.length; k++) v.setUint8(o + k, str.charCodeAt(k)); };
        w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
        v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true); w(36, 'data'); v.setUint32(40, n, true);
        for (let k = 0; k < n; k++) v.setUint8(44 + k, 128);
        KA.a = new Audio(URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }))); KA.a.loop = true; KA.a.setAttribute('playsinline', '');
      }
      if (KA.a.paused) KA.a.play().then(() => dg('ka', 'on')).catch(e => dg('ka', 'refus ' + e.name));
    } else if (KA.a && !KA.a.paused) { KA.a.pause(); dg('ka', 'off'); }
  } catch (e) {}
}
function freeSpace(keep) {
  try {
    const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (/^mixo\.(m\.|pl\.|items\.)/.test(k) && k !== 'mixo.' + keep) ks.push([k, (localStorage.getItem(k) || '').length]); }
    ks.sort((a, b) => b[1] - a[1]).forEach(([k]) => localStorage.removeItem(k));
  } catch (e) {}
}
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const icon = (n, f) => `<span class="ms${f ? ' f' : ''}">${n}</span>`;
const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
const iso = d => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };
const isAndroid = /Android/i.test(navigator.userAgent);
const isBrave = !!(navigator.brave && navigator.brave.isBrave);
const isIOS = /iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
// plein écran : dans le navigateur (pas une appli installée), on cache les barres du navigateur au premier toucher
const inBrowserTab = () => !(/MixoApp\//.test(navigator.userAgent) || matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone);
// désactivé par défaut : sur Android, sortir d'une page en plein écran peut couper la musique dans Brave
const fsOn = () => LS.get('fullscreen2', false);
function goFull(e) {
  if (e && e.target && e.target.closest && e.target.closest('#set-fs')) return;
  const d = document.documentElement;
  if (!fsOn() || !inBrowserTab() || document.fullscreenElement || !d.requestFullscreen) return;
  d.requestFullscreen({ navigationUI: 'hide' }).catch(() => {});
}
document.addEventListener('pointerup', goFull, true);
// en sortant de l'appli, on quitte d'abord le plein écran pour que la musique continue
document.addEventListener('visibilitychange', () => { if (document.hidden && document.fullscreenElement) document.exitFullscreen().catch(() => {}); });
const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;

/* ---------- état ---------- */
const S = {
  lang: LS.get('lang', null) || (/^he|^iw/.test(navigator.language) ? 'he' : /^ru/.test(navigator.language) ? 'ru' : 'fr'),
  token: null, exp: 0, me: LS.get('me', null),
  playlists: null, plMeta: {}, liked: null, likedSet: new Set(), items: {}, hidden: {}, busy: {}, err: null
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
// Connexion. Avec le serveur Mixo (S.server) : Google donne un code, le serveur garde la connexion
// des mois et redonne un jeton toutes les heures sans rien demander. Sinon : ancienne connexion d'1 heure.
function setToken(tok, sec) {
  S.token = tok; S.exp = Date.now() + ((sec || 3600) - 60) * 1000;
  LS.set('tok', { t: S.token, e: S.exp });
}
function signIn(consent) {
  const em = (S.me && S.me.email) || LS.get('email', '');
  if (!S.server) return loadGIS().then(() => new Promise((res, rej) => {
    tokenClient.callback = r => { if (r.error) return rej(r); setToken(r.access_token, r.expires_in); res(); };
    tokenClient.error_callback = rej;
    tokenClient.requestAccessToken(Object.assign({ prompt: '' }, em ? { hint: em, login_hint: em } : {}));
  }));
  // comme YouTube : la page de Google s'ouvre en entier et propose le compte déjà connecté dans le navigateur
  if (IN_APP) { location.href = '/api/login?app=1'; return new Promise(() => {}); } // appli Android : connexion dans Chrome
  location.href = '/api/login' + (consent ? '?c=1' : em ? '?h=' + encodeURIComponent(em) : '');
  return new Promise(() => {});
}
// nouveau jeton sans rien demander (connexion gardée par le serveur)
let refreshing = null;
function refreshToken() {
  if (!S.server) return Promise.resolve(false);
  if (refreshing) return refreshing;
  refreshing = fetch('/api/token', { method: 'POST', credentials: 'same-origin' }).then(r => { if (r.status === 403) return r.json().then(j => { if (j && j.error === 'off') offGate(); return null; }).catch(() => null); return r.ok ? r.json() : null; })
    .then(j => { if (j && j.access_token) { setToken(j.access_token, j.expires_in); return true; } return false; })
    .catch(() => false).finally(() => { refreshing = null; });
  return refreshing;
}
function reconnect() {
  signIn().then(() => { S.err = null; bootData(); route(true); }).catch(() => toast(t('errLoad')));
}
function logout() {
  try { if (S.token && window.google) google.accounts.oauth2.revoke(S.token, () => {}); } catch (e) {}
  const done = () => { LS.del('tok'); LS.del('me'); LS.del('hadSession'); location.hash = ''; location.reload(); };
  fetch('/api/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {}).finally(done);
}

/* ---------- API YouTube ---------- */
// Mémoire sur le téléphone (économise la limite YouTube) : { clé: [date, valeur] }, les plus anciennes partent
LS.del('topic'); // ancienne mémoire qui gardait les « pas trouvé » pour toujours
function memGet(name, key, ttl, ttlMiss) {
  const e = LS.get('m.' + name, {})[key];
  if (!e) return undefined;
  const age = Date.now() - e[0];
  return age < (e[1] == null && ttlMiss != null ? ttlMiss : ttl) ? e[1] : undefined;
}
function memSet(name, key, val, max) {
  const m = LS.get('m.' + name, {}); m[key] = [Date.now(), val];
  const ks = Object.keys(m); if (ks.length > (max || 300)) ks.sort((a, b) => m[a][0] - m[b][0]).slice(0, ks.length - (max || 300)).forEach(k => delete m[k]);
  try { LS.set('m.' + name, m); } catch (e) { LS.set('m.' + name, {}); }
}
// une recherche YouTube coûte 100 points sur 10 000 par jour : on garde la réponse 7 jours
const slim = j => ({ nextPageToken: j.nextPageToken || null, items: (j.items || []).map(x => ({ id: x.id, snippet: { title: x.snippet.title, channelTitle: x.snippet.channelTitle, channelId: x.snippet.channelId, thumbnails: { medium: (x.snippet.thumbnails || {}).medium || (x.snippet.thumbnails || {}).high || (x.snippet.thumbnails || {}).default } } })) });
async function yt(path, params = {}, opt = {}) {
  if (path === 'search' && !opt.method) {
    const key = Object.keys(params).sort().map(k => k + '=' + params[k]).join('&').toLowerCase();
    const hit = memGet('search', key, 7 * 864e5);
    if (hit) return hit;
    if (searchPaused()) { limitNotice(); throw new Error('quota'); }
    const j = slim(await ytCall(path, params, opt));
    memSet('search', key, j, 60);
    return j;
  }
  if (opt.method && opt.method !== 'GET' && LS.get('mode', 'ok') === 'nosearch') { limitNotice(); throw new Error('quota'); }
  return ytCall(path, params, opt);
}
// Compteur de la limite YouTube (vu dans l'espace patron) : on additionne ce que coûte chaque appel
const QU = { u: 0, s: 0, t: 0, p: {} };
function countQuota(path, opt) {
  const cost = opt.method && opt.method !== 'GET' ? 50 : path === 'search' ? 100 : 1;
  QU.u += cost; if (path === 'search') QU.s++;
  // détail par type d'appel (pour savoir ce qui consomme la limite) : envoyé dans le journal
  const k = (opt.method && opt.method !== 'GET' ? opt.method + ' ' : '') + path; QU.p[k] = (QU.p[k] || 0) + cost;
  if (!QU.t) QU.t = setTimeout(flushQuota, 15000);
}
function flushQuota() {
  clearTimeout(QU.t); QU.t = 0;
  if (!QU.u || DEMO) return;
  dg('quota', Object.entries(QU.p).map(([k, v]) => k + ':' + v).join(' ') + ' | ' + (location.hash || '#/')); QU.p = {};
  const body = JSON.stringify({ type: 'quota', units: QU.u, searches: QU.s }); QU.u = 0; QU.s = 0;
  fetch('/api/track', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body }).catch(() => {});
}
addEventListener('pagehide', flushQuota);
document.addEventListener('visibilitychange', () => { if (document.hidden) flushQuota(); });
// ce qui peut passer par la mémoire partagée : jamais mes listes, mes j'aime ni rien de privé
const SHARE_PATHS = { search: 1, videos: 1, channels: 1, playlistItems: 1, playlists: 1 };
function shareable(path, params, opt) {
  if (opt.method && opt.method !== 'GET') return false;
  if (!SHARE_PATHS[path] || params.mine || params.myRating) return false;
  if (path === 'playlists' && params.id && !String(params.id).split(',').every(x => /^OLAK5uy_/.test(x))) return false; // albums officiels : toujours publics
  if (path === 'playlistItems') { const id = params.playlistId || ''; if (/^(LL|WL|LM)$/.test(id) || (S.playlists || []).some(p => p.id === id) || LS.get('myPl', []).includes(id)) return false; }
  return true;
}
async function ytCall(path, params = {}, opt = {}) {
  if (DEMO) { countQuota(path, opt); return demoApi(path, params, opt); }
  if ((!S.token || Date.now() > S.exp) && !(await refreshToken())) { expired(); throw new Error('auth'); }
  const u = new URL('https://www.googleapis.com/youtube/v3/' + path);
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== null) u.searchParams.set(k, v); });
  // demande publique : elle passe par la mémoire partagée de Mixo (gratuite si quelqu'un l'a déjà faite)
  const via = shareable(path, params, opt);
  if (!via) countQuota(path, opt);
  let r = via ? await fetch('/api/yt', { method: 'POST', credentials: 'same-origin', headers: { Authorization: 'Bearer ' + S.token, 'Content-Type': 'application/json' }, body: JSON.stringify({ path, params }) }).catch(() => null) : null;
  // relais indisponible ou refus du relais lui-même (pas de YouTube) : on demande directement à YouTube
  let pre = null;
  if (via && r && !r.ok) { pre = await r.clone().json().catch(() => null); if (!pre || typeof pre.error === 'string' || r.status >= 500) r = null; }
  if (via && !r) countQuota(path, opt);
  if (!r) r = await fetch(u, {
    method: opt.method || 'GET',
    headers: Object.assign({ Authorization: 'Bearer ' + S.token }, opt.body ? { 'Content-Type': 'application/json' } : {}),
    body: opt.body ? JSON.stringify(opt.body) : undefined
  });
  else if (r.ok) { const j = await r.json(); if (!j.hit) countQuota(path, opt); return j.data; }
  if (!r.ok) {
    const j = await r.json().catch(() => ({}));
    const reason = (((j.error || {}).errors || [])[0] || {}).reason || '';
    if (/youtubeSignupRequired|channelNotFound/.test(reason)) throw new Error('nochannel');
    if (/insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT/.test(reason + JSON.stringify(j))) throw new Error('scope');
    if (r.status === 401) {
      if (!opt.retried && await refreshToken()) return ytCall(path, params, Object.assign({}, opt, { retried: true }));
      expired(); throw new Error('auth');
    }
    if (/quota/i.test(reason + JSON.stringify(j))) { LS.set('qhit', pacificDay()); limitNotice(); throw new Error('quota'); }
    throw new Error(reason || ('http ' + r.status));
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
function mkTrack(vid, raw, ch, th, extra) { const c = clean(raw, ch); return Object.assign({ vid, title: c.title, artist: c.artist, th, chName: String(ch || ''), raw: String(raw || '') }, extra); }
// versions live : seulement quand « live » désigne un concert (pas « Live Forever »)
const LIVE = /[\(\[]\s*(live|en direct|en concert|unplugged|concert)\b|[\-–|]\s*(live|en direct|en concert|unplugged|concert)\s*($|[\d(\[]|at\b|from\b|in\b|on\b|à\b|au\b|@)|\blive\s+(at|from|in|on|à|au|@)\b|\bmtv unplugged\b|\(([^)]*\s)?live(\s[^)]*)?\)|\[([^\]]*\s)?live(\s[^\]]*)?\]|הופעה חיה|קונצרט|\(лайв|концерт/i;
// concerts, plateaux télé, festivals, sessions filmées
const LIVE2 = /\blive\s*$|^\s*live\s*[:|]|\b(live performance|live session|acoustic session|tiny desk|live lounge|colors show|a colors show|jools holland|saturday night live|snl|tonight show|late show|late late show|kimmel|fallon|ellen show|grammys?|awards?|vmas?|super bowl|halftime|rock in rio|glastonbury|coachella|wembley|woodstock|lollapalooza|tomorrowland|festival|world tour|tour \d{4}|rehearsal|soundcheck|bootleg|en vivo|ao vivo|dal vivo|in concert|olympia|bercy|zenith|zénith|stade de france|paléo|vieilles charrues|nrj music|taratata|performs)\b/i;
// reprises (covers) et versions bricolées : karaoké, accéléré, ralenti, 8D…
const COVER = /\b(cover|covers|covered by|reprise|karaok[eé]|tribute|sped up|speed up|slowed|reverb|nightcore|8d|8d audio|fan ?made|ai cover|parody|parodie)\b|קאבר|кавер|караоке/i;
// remix et versions retouchées par d'autres (le « Radio Edit » officiel est gardé)
const REMIX = /\b(remix|remixed|rmx|re-?edit|rework|mash-?up|megamix|extended mix|extended version|club mix|vip mix|bass boosted|phonk|lo-?fi version|techno version|house version|tiktok version)\b|[\(\[][^\)\]]*\b(edit|flip|bootleg|version)\b[^\)\]]*[\)\]]|[\-–|]\s*(edit|flip)\s*$/i;
const OFFICIAL_EDIT = /\b(radio|single|clean|album|video|official|original|explicit|acoustic|piano|deluxe|remastered|remaster|\d{4})\s+(edit|version)\b/i;
const isLiveOnly = tr => { if (!tr) return false; const s = tr.raw || tr.title || ''; return LIVE.test(s) || LIVE2.test(s) || COVER.test(s); };
const isRemix = tr => { if (!tr) return false; const s = (tr.raw || tr.title || '').replace(OFFICIAL_EDIT, ''); return REMIX.test(s); };
const isLive = tr => isLiveOnly(tr) || isRemix(tr);
const avoidLive = () => LS.get('avoidLive', true);
// saut automatique seulement dans ce que Mixo choisit (mix, Flow, ambiances, listes des autres), jamais dans vos listes
const autoCtx = () => P.from && (P.from.type === 'mix' || P.from.type === 'flow' || (P.from.type === 'pl' && !(S.playlists || []).some(p => p.id === P.from.id) && P.from.id !== 'LIKED'));

// mon identifiant de chaîne, gardé sur le téléphone : il sert même quand la limite YouTube est atteinte
const meId = () => (S.me && S.me.id) || (LS.get('me', {}) || {}).id || '';
async function loadMe() {
  // limite YouTube atteinte ou pas de réseau : on garde le compte connu sur le téléphone
  let j;
  try { j = await yt('channels', { part: 'snippet', mine: true }); }
  catch (e) { const m = LS.get('me', null); if (e.message !== 'auth' && e.message !== 'nochannel' && m && m.id) { S.me = m; return; } throw e; }
  const c = j.items && j.items[0];
  S.me = c ? { id: c.id, name: c.snippet.title, av: thumb(c.snippet) } : { id: '', name: '', av: '' };
  if (c) LS.set('me', { id: c.id, name: S.me.name, av: S.me.av });
  if (!DEMO) {
    try { const u = await (await fetch('https://www.googleapis.com/oauth2/v3/userinfo', { headers: { Authorization: 'Bearer ' + S.token } })).json(); if (u.email) { S.me.email = u.email; LS.set('email', u.email); } } catch (e) {}
  }
  LS.set('me', S.me);
  trackVisit();
}
// statistiques pour l'espace patron (nom de la chaîne, langue, écoutes) : voir la page de confidentialité
function trackVisit() {
  if (DEMO || !S.server || !S.token) return;
  let anon = LS.get('anon', ''); if (!anon) { anon = Array.from(crypto.getRandomValues(new Uint8Array(12)), x => x.toString(16).padStart(2, '0')).join(''); LS.set('anon', anon); }
  fetch('/api/track', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + S.token }, body: JSON.stringify({ type: 'visit', lang: S.lang, anon, name: LS.get('myName', '') }) })
    .then(r => r.json()).then(j => {
      // compte sans chaîne YouTube : on demande un prénom une fois, pour que le patron et les amis le reconnaissent
      if (j && j.nochannel && !LS.get('myName', '') && !LS.get('askedName', false)) { LS.set('askedName', true); setTimeout(() => inputSheet(t('askName'), t('askNamePh'), t('save'), nm => { LS.set('myName', nm.slice(0, 60)); closeSheet(); trackVisit(); }), 1500); }
      if (j && j.owner) { S.owner = true; LS.set('owner', true); refresh(['settings']); }
      if (j && j.ok) { LS.del('blocked'); pullTaste(); startUnread(); setTimeout(publishLists, 8000); setTimeout(syncImports, 2500); social('lfollows').then(r => LS.set('lfollows', r.items || [])).catch(() => {}); LS.set('mode', j.mode || 'ok'); if (j.mode === 'off') offGate(); }
    }).catch(() => {});
}
// Mixo est sur invitation : tant que le patron n'a pas autorisé la personne, l'appli reste fermée
// désactivé par le patron
function offGate() {
  LS.set('mode', 'off');
  try { P.ready && P.yt.pauseVideo(); } catch (e) {}
  let g = $('#invite-gate'); if (g) g.remove();
  g = document.createElement('div'); g.id = 'invite-gate';
  g.innerHTML = `<div class="biglogo"><img src="img/logo.webp" alt="mixo"></div><h2>${esc(t('offTitle'))}</h2><p class="tag">${esc(t('offText'))}</p><button class="stay" id="inv-out">${esc(t('logout'))}</button>`;
  document.body.appendChild(g);
  $('#inv-out').onclick = logout;
}
// recherche en pause (limite du jour atteinte, ou réglage du patron) : un seul message simple, la musique continue
const pacificDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
const searchPaused = () => LS.get('mode', 'ok') === 'nosearch' || LS.get('qhit', '') === pacificDay();
let limitShown = 0;
function limitNotice() { if (Date.now() - limitShown < 20000 || curView === 'search') return; limitShown = Date.now(); toast(t('limitMsg')); }
function inviteGate(name) {
  LS.set('blocked', true);
  try { P.ready && P.yt.pauseVideo(); } catch (e) {}
  let g = $('#invite-gate'); if (g) g.remove();
  g = document.createElement('div'); g.id = 'invite-gate';
  g.innerHTML = `<div class="biglogo"><img src="img/logo.webp" alt="mixo"></div><h2>${esc(t('inviteTitle'))}</h2><p class="tag">${esc(t('inviteText', name || ''))}</p>` +
    `<button class="gbtn bravebtn" id="inv-retry">${icon('refresh')}<span>${esc(t('retry'))}</span></button><button class="stay" id="inv-out">${esc(t('logout'))}</button>`;
  document.body.appendChild(g);
  $('#inv-retry').onclick = () => { g.remove(); trackVisit(); };
  $('#inv-out').onclick = logout;
}
function trackPlay(tr) {
  if (DEMO || !S.server) return;
  fetch('/api/track', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ type: 'play', vid: tr.vid, title: tr.title, artist: tr.artist }) }).catch(() => {});
}
// mémoire du téléphone (IndexedDB) : le contenu des listes est gardé, et rechargé seulement s'il a changé sur YouTube
// (avant : chaque ouverture de Mixo rechargeait toutes les listes = ~120 points de la limite YouTube à chaque fois)
const IDB = (() => {
  let dbp = null;
  const db = () => dbp || (dbp = new Promise((res, rej) => { const r = indexedDB.open('mixo', 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
  return {
    get: k => db().then(d => new Promise(res => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); })).catch(() => undefined),
    set: (k, v) => db().then(d => new Promise(res => { const tx = d.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); tx.oncomplete = () => res(true); tx.onerror = () => res(false); })).catch(() => false)
  };
})();
async function loadPlaylists() {
  let it;
  try { it = await all('playlists', { part: 'snippet,contentDetails', mine: true }); }
  catch (e) {
    // limite YouTube atteinte ou pas de réseau : les listes gardées sur le téléphone
    const c = e.message !== 'auth' ? await IDB.get('pls') : null;
    if (c && c.length) { S.playlists = c; return; }
    // pas encore de sauvegarde complète : on reconstruit avec ce que le téléphone connaît (noms, pochettes, contenus déjà ouverts)
    const ix = getIdx(), ids = LS.get('myPl', []).filter(id => ix[id]);
    if (e.message !== 'auth' && ids.length) {
      S.playlists = ids.map((id, i) => ({ id, name: ix[id].n || '', th: (LS.get('covers', {})[id]) || ix[id].th || '', count: (ix[id].v || []).length, pos: i, own: true }));
      return;
    }
    throw e;
  }
  S.playlists = it.map((p, i) => ({ id: p.id, name: p.snippet.title, th: thumb(p.snippet), count: p.contentDetails.itemCount, pos: i, own: true, sig: (p.etag || '') + '|' + p.contentDetails.itemCount }));
  LS.set('myPl', S.playlists.map(p => p.id));
  if (!DEMO) IDB.set('pls', S.playlists);
}
// listes des autres (albums, listes YouTube Music…) ajoutées par lien : gardées sur l'appareil
const savedPls = () => LS.get('savedPl', []).map((p, i) => Object.assign({ pos: 10000 + i, own: false }, p));
// image de liste choisie par l'utilisateur (gardée sur le téléphone)
const withCover = p => { const c = LS.get('covers', {})[p.id]; return c ? Object.assign({}, p, { th: c }) : p; };
const allPls = () => (S.playlists || []).concat(savedPls().filter(p => !(S.playlists || []).some(q => q.id === p.id))).map(withCover);
async function plMeta(id) {
  if (/^VA/.test(id) && !S.plMeta[id]) return S.plMeta[id] = { id, name: '', th: '', own: false, virtual: true }; // album reconstitué : repasser par la page de l'artiste
  if (S.plMeta[id] && !(/^MX/.test(id) && !(S.items[id] && S.items[id].length))) return S.plMeta[id];
  if (/^MX/.test(id)) {
    if (DEMO && S.__imp && S.__imp[id]) { const b = S.__imp[id], n0 = b.items.length; S.items[id] = S.items[id] || b.items.map((x, i) => Object.assign({}, x, { added: n0 - i, pos: i })); return S.plMeta[id] = S.plMeta[id] || { id, name: b.name, th: b.th, count: n0, own: false, shared: true }; }
    if (DEMO && /^MXdemo/.test(id)) { if (!S.liked) await loadLiked().catch(() => {}); DEMO_PEOPLE.forEach(demoFriendLists); if (S.plMeta[id]) return S.plMeta[id]; }
    const r = await fetch('/api/shared?id=' + encodeURIComponent(id)).catch(() => null);
    const j = r && r.ok ? await r.json() : null;
    if (!j) return S.plMeta[id] = { id, name: '', th: '', own: false };
    const n = j.items.length;
    const mine = !!(j.owner && j.owner === meId()) || LS.get('myImp', []).includes(id);
    S.items[id] = j.items.map((x, i) => Object.assign(mkTrack(x.vid || '', x.title, '', (noCover(x.th) ? '' : x.th) || (x.vid ? `https://i.ytimg.com/vi/${x.vid}/mqdefault.jpg` : ''), { added: x.t || (n - i), pos: i, dur: x.dur || undefined }), { title: x.title, artist: x.artist, url: x.url || '', isNew: !mine && x.t && Date.now() - x.t < 7 * 864e5 }));
    return S.plMeta[id] = { id, name: j.name, th: j.th, count: n, chName: j.by ? t('sharedBy', j.by) : (S.plMeta[id] || {}).chName || '', own: false, shared: true, owner: j.owner || '', mineImp: !!mine };
  }
  const j = await yt('playlists', { part: 'snippet,contentDetails', id });
  const p = j.items && j.items[0];
  return S.plMeta[id] = p ? { id, name: p.snippet.title, th: thumb(p.snippet), count: p.contentDetails.itemCount, chName: p.snippet.channelTitle, own: !!(meId() && p.snippet.channelId === meId()) } : { id, name: '', th: '', own: false };
}
async function loadLiked() {
  // titres likés gardés sur le téléphone : on vérifie seulement (1 point) si la liste a changé sur YouTube
  let probe = '';
  if (!DEMO) {
    try { const j = await yt('playlistItems', { part: 'contentDetails', playlistId: 'LL', maxResults: 1 }); probe = ((j.pageInfo || {}).totalResults || 0) + '|' + (((j.items || [])[0] || {}).contentDetails || {}).videoId; } catch (e) { if (e.message === 'auth' || e.message === 'nochannel') throw e; }
    const c = await IDB.get('liked');
    if (c && c.list && ((probe && c.probe === probe && Date.now() - c.at < 7 * 864e5) || (!probe && searchPaused()))) {
      S.liked = c.list; S.likedSet = new Set(S.liked.map(x => x.vid));
      const q = LS.get('likeQ', []); q.forEach(x => { if (x.r === 'like' && !S.likedSet.has(x.vid) && x.tr) { S.liked.unshift(x.tr); S.likedSet.add(x.vid); } else if (x.r !== 'like') { S.likedSet.delete(x.vid); S.liked = S.liked.filter(y => y.vid !== x.vid); } });
      if (q.length) setTimeout(flushLikes, 3000);
      return S.liked;
    }
  }
  const it = await all('videos', { part: 'snippet,contentDetails', myRating: 'like' }, 1500);
  const n = it.length;
  S.liked = it.map((v, i) => mkTrack(v.id, v.snippet.title, v.snippet.channelTitle, thumb(v.snippet), { added: n - i, pos: i, dur: iso(v.contentDetails.duration), ch: v.snippet.channelId }));
  S.likedSet = new Set(S.liked.map(x => x.vid));
  if (!DEMO && probe) IDB.set('liked', { probe, at: Date.now(), list: S.liked.slice() });
  // J'aime pas encore envoyés à YouTube (limite du jour atteinte) : on les affiche quand même, puis on les envoie
  const q = LS.get('likeQ', []);
  q.forEach(x => { if (x.r === 'like' && !S.likedSet.has(x.vid)) { S.likedSet.add(x.vid); if (x.tr) S.liked.unshift(Object.assign({}, x.tr, { added: n + 1 })); } else if (x.r === 'none' && S.likedSet.has(x.vid)) { S.likedSet.delete(x.vid); S.liked = S.liked.filter(y => y.vid !== x.vid); } });
  if (q.length) setTimeout(flushLikes, 3000);
}
async function flushLikes() {
  let q = LS.get('likeQ', []); if (!q.length || searchPaused()) return;
  for (const x of q.slice()) {
    try { await yt('videos/rate', { id: x.vid, rating: x.r }, { method: 'POST' }); q = q.filter(y => y.vid !== x.vid); LS.set('likeQ', q); }
    catch (e) { if (e.message === 'quota') return; q = q.filter(y => y.vid !== x.vid); LS.set('likeQ', q); }
  }
}
// titres que YouTube ne lira jamais (supprimés, privés, interdits hors YouTube, sans autre version) : retirés partout
const deadSet = () => LS.get('dead', {});
const isDead = vid => !!(vid && deadSet()[vid]);
function dropDead(id) {
  const d = deadSet(), L = id === 'LIKED' ? S.liked : S.items[id]; if (!L || !L.some(x => x.vid && d[x.vid])) return L;
  const out = L.filter(x => !(x.vid && d[x.vid]));
  if (id === 'LIKED') S.liked = out; else { S.items[id] = out; if (S.plMeta[id]) S.plMeta[id].count = out.length; if ((S.plMeta[id] || {}).mineImp || LS.get('myImp', []).includes(id)) saveMatched(id); }
  return out;
}
function markDead(...vids) {
  const d = deadSet(); vids.filter(Boolean).forEach(v => { d[v] = Date.now(); dg('dead', v); });
  const ks = Object.keys(d); if (ks.length > 3000) ks.sort((a, b) => d[a] - d[b]).slice(0, ks.length - 3000).forEach(k => delete d[k]);
  LS.set('dead', d);
  Object.keys(S.items).forEach(id => { dropDead(id); noteList(id); }); dropDead('LIKED');
}
async function loadItems(id) { let r = await loadItems0(id); try { r = dropDead(id) || r; } catch (e) {} try { if (id !== 'LIKED' && (LS.get('myPl', []).includes(id) || LS.get('myImp', []).includes(id) || (S.playlists || []).some(p => p.id === id && p.own !== false))) noteList(id); } catch (e) {} return r; }
async function loadItems0(id) {
  if (id === 'LIKED') { if (!S.liked) await loadLiked(); return S.liked; }
  if (S.items[id]) return S.items[id];
  if (/^VA/.test(id)) return [];
  if (/^MX/.test(id)) { await plMeta(id); return S.items[id] || []; }
  // déjà sur le téléphone et inchangée sur YouTube : rien à demander (0 point)
  const pm = (S.playlists || []).find(p => p.id === id), sig = pm && pm.sig ? pm.sig : '';
  const c = DEMO ? null : await IDB.get('pl:' + id);
  if (c && c.items && ((sig && c.sig === sig && Date.now() - c.at < 14 * 864e5) || (!sig && Date.now() - c.at < 864e5))) {
    if (S.items[id]) return S.items[id];
    S.items[id] = c.items; S.hidden[id] = c.hidden || 0; return c.items;
  }
  let it;
  try { it = await all('playlistItems', { part: 'snippet,contentDetails', playlistId: id }); }
  catch (e) { if (e.message !== 'auth' && c && c.items) { S.items[id] = c.items; S.hidden[id] = c.hidden || 0; return c.items; } throw e; } // limite atteinte : la version du téléphone
  let hidden = 0; const out = [];
  it.forEach(x => {
    const sn = x.snippet;
    if (!sn.videoOwnerChannelTitle) { hidden++; return; }
    out.push(mkTrack(x.contentDetails.videoId, sn.title, sn.videoOwnerChannelTitle, thumb(sn), { added: Date.parse(sn.publishedAt) || 0, pos: sn.position, itemId: x.id, ch: sn.videoOwnerChannelId }));
  });
  S.items[id] = out; S.hidden[id] = hidden;
  fillDurations(id, out).then(() => { if (!DEMO && S.items[id] === out) IDB.set('pl:' + id, { sig, at: Date.now(), items: out, hidden }); });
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
  const soft = e => { if (e.message === 'nochannel') { S.noChannel = true; return true; } return false; };
  const fail = e => { if (e.message !== 'auth' && e.message !== 'quota') { S.err = e.message || 'err'; refresh(['home', 'library']); } };
  (async () => {
    try { await loadMe(); } catch (e) { if (!soft(e)) return fail(e); }
    refresh(['home', 'library', 'settings']);
    { const qs = new URLSearchParams(location.search), st = [qs.get('title'), qs.get('text'), qs.get('url')].filter(Boolean).join(' ');
      if (st) { LS.set('pendingShare', st); history.replaceState(null, '', location.pathname + location.hash); } } // partagé vers Mixo (appli installée depuis Chrome)
    { const ps = LS.get('pendingShare', ''); if (ps) { LS.del('pendingShare'); setTimeout(() => openShared(ps), 600); } }
    try { await loadPlaylists(); } catch (e) { if (!soft(e)) return fail(e); S.playlists = []; }
    refresh(['home', 'library']);
    try { await loadLiked(); } catch (e) { if (!soft(e)) return fail(e); S.liked = []; S.likedSet = new Set(); }
    refresh(['home', 'library', 'pl']);
  })().finally(() => { S.busy.boot = false; });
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
// transition-travel · letterform-zoom : le nom de la page en très grand, on traverse une de ses lettres
let lastRoute = '';
const navStack = [];
function routeTitle(a, b, c) {
  if (a === 'search') return t('search'); if (a === 'library') return t('library'); if (a === 'settings') return t('settings');
  if (a === 'new') return t('newTitle'); if (a === 'inbox') return t('inbox'); if (a === 'friends') return t('friendsTitle');
  if (a === 'import') return t('impTitle'); if (a === 'carnet') return t('book'); if (a === 'work' || a === 'studio') return '';
  if (a === 'u') return ((S.users || {})[b] || {}).name || t('friendsTitle'); if (a === 'artist') return c || '';
  if (a === 'pl') { const i = plInfo(b); return i.liked ? t('liked') : i.name || ''; }
  if (a === 't') return '';
  return 'mixo';
}
function travel(title) {
  title = String(title || '').trim(); if (!title) return;
  if (title.length > 14) title = title.split(/\s+/)[0].slice(0, 14);
  if (matchMedia('(prefers-reduced-motion: reduce)').matches || LS.get('noTravel', false)) return;
  const old = $('#trv'); if (old) old.remove();
  const W = innerWidth, H = innerHeight, fs = Math.min(W * 0.4, (W * 0.9) / (title.length * 0.6));
  const ns = 'http://www.w3.org/2000/svg';
  const d = document.createElement('div'); d.id = 'trv';
  d.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><defs><mask id="trvm"><rect width="${W}" height="${H}" fill="#fff"/><text id="trvt" x="${W / 2}" y="${H / 2}" text-anchor="middle" dominant-baseline="central" font-family="Rubik, system-ui, sans-serif" font-weight="900" font-size="${fs}" letter-spacing="-${fs * 0.04}" fill="#000"></text></mask></defs>` +
    `<g id="trvg"><rect width="${W}" height="${H}" fill="#0B0B0E" mask="url(#trvm)"/><text id="trve" x="${W / 2}" y="${H / 2}" text-anchor="middle" dominant-baseline="central" font-family="Rubik, system-ui, sans-serif" font-weight="900" font-size="${fs}" letter-spacing="-${fs * 0.04}" fill="none" stroke="#ADF505" stroke-width="2" stroke-opacity=".9"></text></g></svg>`;
  document.body.appendChild(d);
  d.querySelector('#trvt').textContent = title; d.querySelector('#trve').textContent = title;
  // on vise le cœur d'une lettre près du centre (le trou à traverser)
  let ox = W / 2, oy = H / 2;
  try {
    const te = d.querySelector('#trvt'), n = te.getNumberOfChars(); let best = null;
    for (let i = 0; i < n; i++) { const r = te.getExtentOfChar(i), cx = r.x + r.width / 2; if (title[i] !== ' ' && (!best || Math.abs(cx - W / 2) < Math.abs(best.cx - W / 2))) best = { cx, cy: r.y + r.height * 0.55 }; }
    if (best) { ox = best.cx; oy = best.cy; }
  } catch (e) {}
  const g = d.querySelector('svg');
  g.style.transformOrigin = ox + 'px ' + oy + 'px';
  const an = g.animate([
    { transform: 'scale(1)', opacity: 1, offset: 0 },
    { transform: 'scale(.97)', opacity: 1, offset: 0.22, easing: 'cubic-bezier(.6,0,.85,.5)' },
    { transform: 'scale(14)', opacity: 1, offset: 0.78 },
    { transform: 'scale(40)', opacity: 0, offset: 1 }
  ], { duration: 640, fill: 'forwards' });
  an.onfinish = () => d.remove();
  setTimeout(() => d.isConnected && d.remove(), 1200);
}
function route(keep) {
  const [hp, hq] = (location.hash.slice(1) || '/').split('?');
  const h = hp.split('/');
  if (hq) { const u = new URLSearchParams(hq); S.shareMsg = { m: u.get('m') || '', f: u.get('f') || '', path: hp }; }
  const a = h[1] || '', b = decodeURIComponent(h[2] || '');
  closeSheet(true);
  const rk = a + '/' + b;
  if (!keep && rk !== lastRoute) {
    // retour arrière = on revient à la page d'avant : pas d'animation
    const back = navStack.length >= 2 && navStack[navStack.length - 2] === rk;
    if (back) navStack.pop(); else { navStack.push(rk); if (navStack.length > 30) navStack.shift(); }
    if (started && lastRoute && !back) travel(routeTitle(a, b, decodeURIComponent(h[3] || '')));
  }
  lastRoute = rk;
  const y = window.scrollY;
  curView = a === 'pl' ? 'pl' : a || 'home';
  if (a === 't') vTrack(b);
  else if (a === 'artist') vArtist(b, decodeURIComponent(h[3] || ''));
  else if (a === 'search') vSearch();
  else if (a === 'library') vLibrary();
  else if (a === 'pl') vPlaylist(b);
  else if (a === 'settings') vSettings();
  else if (a === 'new') vNew(b);
  else if (a === 'inbox') vInbox();
  else if (a === 'u') vUser(b);
  else if (a === 'import') vImport();
  else if (a === 'friends') vFriends();
  else if (a === 'work') vWork(b);
  else if (a === 'carnet') vCarnet();
  else if (a === 'studio') vStudio(b);
  else vHome();
  renderNav();
  window.scrollTo(0, keep ? y : 0);
}
function refresh(views) { if (views.includes(curView)) route(true); }
window.addEventListener('hashchange', () => route(false));
function renderNav() {
  const n = $('#nav'), cv = curView === 'pl' ? 'library' : curView === 'artist' ? 'search' : curView === 'new' || curView === 'inbox' || curView === 'u' || curView === 'friends' ? 'home' : curView === 'import' || curView === 'work' || curView === 'carnet' || curView === 'studio' ? 'library' : curView;
  n.innerHTML = [['home', '#/', 'home'], ['search', '#/search', 'search'], ['library', '#/library', 'library_music']]
    .map(([k, h, ic]) => `<a href="${h}" class="${cv === k ? 'on' : ''}">${icon(ic)}${esc(t(k))}</a>`).join('');
  // le menu du bas reste visible au-dessus du lecteur : le toucher ferme le lecteur et ouvre la page
  if (!n.dataset.b) { n.dataset.b = 1; n.addEventListener('click', () => { if ($('#player').classList.contains('open')) closePlayer(true); }, true); }
}

/* ---------- morceaux d'écran ---------- */
const likedCover = (cls = '') => `<span class="lk ${cls}">${icon('favorite', 1)}</span>`;
function topBar(title, extra) {
  const av = S.me && S.me.av ? `<img src="${esc(S.me.av)}" alt="">` : '';
  return `<div class="top"><a class="avatar" href="#/settings">${av}</a>` +
    (title ? `<h1>${esc(title)}</h1>` : `<div class="logo"><img src="img/logo.webp" alt="mixo"></div><div class="sp"></div>`) +
    (extra || `<a class="ibtn bell" href="#/inbox" aria-label="inbox">${icon('notifications')}${S.unread ? `<b>${S.unread > 9 ? '9+' : S.unread}</b>` : ''}</a><a class="ibtn" href="#/settings">${icon('settings')}</a>`) + `</div>`;
}
// pochette manquante ou vide (ancien import) : on prend l'image YouTube du titre
const thOf = tr => (!tr.th || /d41d8cd98f00b204e9800998ecf8427e/.test(tr.th) || badCover(tr.th)) ? (tr.vid ? `https://i.ytimg.com/vi/${tr.vid}/mqdefault.jpg` : '') : tr.th;
// pochettes grises « par défaut » des listes importées : repérées une fois (pixels gris clair partout), puis remplacées par l'image YouTube
const badCover = u => !!(u && /dzcdn\.net/.test(u) && (LS.get('badCov', {}) || {})[u.split('/cover/')[1]?.slice(0, 32)] === 1);
// analyse sur une copie invisible (si le site refuse l'analyse, l'image affichée n'est pas touchée) ; verdict gardé par pochette
function checkCover(im) {
  const k = im.src.split('/cover/')[1]?.slice(0, 32); if (!k) return;
  const m = LS.get('badCov', {}) || {}; if (k in m) { if (m[k] && im.dataset.yt) im.src = im.dataset.yt; return; }
  const p = new Image(); p.crossOrigin = 'anonymous';
  p.onload = () => {
    try {
      const c = document.createElement('canvas'); c.width = c.height = 8; const g = c.getContext('2d'); g.drawImage(p, 0, 0, 8, 8);
      const d = g.getImageData(0, 0, 8, 8).data; let grey = true, light = 0;
      for (let i = 0; i < d.length; i += 4) { const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]); if (mx - mn > 22) { grey = false; break; } if (mx > 185) light++; }
      const bad = grey && light >= 40; // gris clair partout = pochette par défaut
      const mm = LS.get('badCov', {}) || {}; mm[k] = bad ? 1 : 0; const ks = Object.keys(mm); if (ks.length > 3000) delete mm[ks[0]]; LS.set('badCov', mm);
      if (bad && im.dataset.yt) im.src = im.dataset.yt;
    } catch (e) {}
  };
  p.src = im.src;
}
document.addEventListener('load', e => { const im = e.target; if (im && im.tagName === 'IMG' && /dzcdn\.net/.test(im.src)) checkCover(im); }, true);
document.addEventListener('error', e => { const im = e.target; if (im && im.tagName === 'IMG' && im.dataset && im.dataset.yt && im.src !== im.dataset.yt) im.src = im.dataset.yt; }, true);
const coverImg = (tr, cls) => { const u = thOf(tr), yt = tr.vid ? `https://i.ytimg.com/vi/${tr.vid}/mqdefault.jpg` : ''; return `<img${cls ? ` class="${cls}"` : ''} loading="lazy" src="${esc(u)}"${yt ? ` data-yt="${esc(yt)}"` : ''} alt="">`; };
function trackRow(tr, i, opts = {}) {
  const liked = S.likedSet.has(tr.vid);
  const cur = isNowPlaying(tr);
  return `<div class="tr${cur ? ' cur' : ''}${cur && !P.playing ? ' paused' : ''}" data-i="${i}" data-vid="${esc(tr.vid)}" data-k="${esc(tr.title ? dupKey2(tr) : '')}" role="button">` +
    `<span class="slv"><i class="vin"></i>${coverImg(tr)}</span>` +
    `<div class="t"><b>${esc(tr.title)}</b><span>${cur ? '<span class="eq"><i></i><i></i><i></i></span>' : ''}${tr.isNew ? `<i class="nwt">${esc(t('newBadge'))}</i>` : ''}${esc(tr.artist)}</span></div>` +
    (opts.mus ? `<button class="ibtn musadd" data-act="musadd" aria-label="add">${icon('playlist_add')}</button><button class="ibtn" data-act="more">${icon('more_vert')}</button>` :
    opts.drag ? `<span class="ibtn drag">${icon('drag_indicator')}</span>` :
      `<button class="ibtn lkb${liked ? ' liked' : ''}" data-act="like">${icon('favorite', liked)}</button><button class="ibtn" data-act="more">${icon('more_vert')}</button>`) +
    `</div>`;
}
function bindRows(box, list, from) {
  box.onclick = e => {
    const row = e.target.closest('.tr'); if (!row) return;
    const tr = list[+row.dataset.i]; if (!tr) return;
    const act = e.target.closest('[data-act]');
    if (act && act.dataset.act === 'like') { e.stopPropagation(); toggleLike(tr); return; }
    if (act && act.dataset.act === 'more') { e.stopPropagation(); trackSheet(tr, from); return; }
    if (act && act.dataset.act === 'musadd') { e.stopPropagation(); musAdd(LS.get('searchMode', 'backing'), tr); return; }
    if (e.target.closest('.drag')) return;
    playList(list, +row.dataset.i, from);
  };
}
// le titre qui joue est repéré partout, même si la liste a une autre version (clip / audio) de la même chanson
function isNowPlaying(tr) { const c = P.q[P.i]; if (!c || !tr) return false; return c.vid === tr.vid || (!!c.title && !!tr.title && dupKey2(c) === dupKey2(tr)); }
function markRows() {
  const c = P.q[P.i], vid = c && c.vid, key = c && c.title ? dupKey2(c) : '';
  document.querySelectorAll('.tr[data-vid]').forEach(r => {
    const on = !!c && (r.dataset.vid === vid || (!!key && r.dataset.k === key));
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
function errorBox() {
  if (S.err === 'scope') return `<div class="center">${esc(t('errScope'))}<button onclick="logoutTo()">${esc(t('reconnect'))}</button></div>`;
  return `<div class="center">${esc(t('errLoad'))}<button onclick="S.err=null;bootData();route(true)">${esc(t('retry'))}</button><small class="code">${esc(S.err === true ? '' : S.err || '')}</small></div>`;
}
// reconnexion propre en redemandant l'autorisation YouTube
function logoutTo() { fetch('/api/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {}).finally(() => { LS.del('tok'); location.href = IN_APP ? '/api/login?app=1' : '/api/login?c=1'; }); }

/* ---------- Entre amis : envoyer dans Mixo, boîte « Reçus » ---------- */
async function social(a, body, q) {
  if (DEMO) return demoSocial(a, body, q);
  const r = body ? await fetch('/api/social', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.assign({ a }, body)) })
    : await fetch('/api/social?a=' + a + (q ? (typeof q === 'object' ? '&' + new URLSearchParams(q) : '&q=' + encodeURIComponent(q)) : ''), { credentials: 'same-origin', cache: 'no-store' });
  if (!r.ok) throw new Error('social ' + r.status);
  return r.json();
}
const DEMO_PEOPLE = [{ cid: 'UCdemo1', name: 'Estelle Cohen', avatar: '' }, { cid: 'UCdemo2', name: 'Yentl Levi', avatar: '' }, { cid: 'UCdemo3', name: 'Dan Amar', avatar: '' }, { cid: 'UCdemo4', name: 'Sarah Benhamou', avatar: '' }];
// démo : chaque ami a ses propres listes (titres mélangés), comme une vraie copie publiée
function demoFriendLists(u) {
  const names = { UCdemo1: ['Été à Tel Aviv', 'Chill du dimanche', 'Années 2000', 'Pour courir'], UCdemo2: ['Mizrahi party', 'Douceur', 'Road trip'], UCdemo3: ['Soirée rap', 'Classiques FR', 'Vinyles'], UCdemo4: ['Jazz du soir', 'Pop 2024'] }[u.cid] || ['Mix'];
  const P0 = pool();
  return names.map((n, k) => {
    const id = 'MXdemo' + u.cid.slice(-1) + k + 'xx';
    if ((!S.items[id] || !S.items[id].length) && P0.length) { const it = P0.slice().sort((x, y) => ((x.vid + n).length * 7 + x.title.charCodeAt(0) * (k + 3)) % 11 - ((y.vid + n).length * 7 + y.title.charCodeAt(0) * (k + 3)) % 11).slice(0, 6 + k).map((x, i, a) => Object.assign({}, x, { added: a.length - i, pos: i })); S.items[id] = it; }
    const th = S.items[id] && S.items[id][0] ? S.items[id][0].th : '';
    const cnt = (S.items[id] || []).length;
    (S.items[id] || []).slice(0, 2).forEach(x => { x.isNew = true; });
    S.plMeta[id] = { id, name: n, th, count: cnt, chName: t('listOf', u.name.split(' ')[0]), own: false, shared: true, owner: u.cid };
    return { id, name: n, th, count: cnt };
  });
}
function demoSocial(a, body, q) {
  const p = pool().concat([0, 1, 2, 3].map(i => ({ vid: 'v' + i, title: 'Titre ' + i, artist: 'Artiste', th: '' })));
  if (a === 'friends') return Promise.resolve({ items: DEMO_PEOPLE.slice(0, 3), visible: LS.get('demoVis', true) });
  if (a === 'search') return Promise.resolve({ items: DEMO_PEOPLE.filter(x => norm(x.name).includes(norm(q || ''))) });
  if (a === 'unread') return Promise.resolve({ n: LS.get('demoRead', false) ? 0 : 2 });
  if (a === 'inbox') return Promise.resolve({ items: [
    { id: 3, kind: 'track', item: { vid: p[1].vid, title: p[1].title, artist: p[1].artist, th: p[1].th }, word: 'fire', created: new Date(Date.now() - 36e5 * 2).toISOString(), read: false, from_cid: 'UCdemo1', from_name: 'Estelle Cohen' },
    { id: 2, kind: 'pl', item: { id: 'PLroute', name: 'Route du soir', th: p[3].th, count: 12 }, word: 'car', created: new Date(Date.now() - 36e5 * 26).toISOString(), read: false, from_cid: 'UCdemo3', from_name: 'Dan Amar' },
    { id: 4, kind: 'added', item: { id: 'MXdemo10xx', name: 'Été à Tel Aviv', th: p[2].th, n: 2, titles: [p[2].artist + ' - ' + p[2].title, p[4].artist + ' - ' + p[4].title] }, word: '', created: new Date(Date.now() - 36e5 * 5).toISOString(), read: false, from_cid: 'UCdemo1', from_name: 'Estelle Cohen' },
    { id: 1, kind: 'react', item: { title: p[0].title }, word: 'love', created: new Date(Date.now() - 36e5 * 50).toISOString(), read: true, from_cid: 'UCdemo2', from_name: 'Yentl Levi' }] });
  if (a === 'read') { LS.set('demoRead', true); return Promise.resolve({ ok: true }); }
  if (a === 'visible') { LS.set('demoVis', body.on); return Promise.resolve({ ok: true }); }
  if (a === 'profile') {
    const u = DEMO_PEOPLE.find(x => x.cid === q.cid) || DEMO_PEOPLE[0], pls = demoFriendLists(u);
    const fol = LS.get('demoFol', ['UCdemo1']);
    return Promise.resolve({ cid: u.cid, name: u.name, avatar: '', following: fol.includes(u.cid), followers: 7, followingN: 12, shares: true, lists: pls.map(p => ({ id: p.id, name: p.name, th: p.th, count: p.count })) });
  }
  if (a === 'follow') { let f = LS.get('demoFol', ['UCdemo1']); f = body.on ? [...new Set(f.concat(body.cid))] : f.filter(x => x !== body.cid); LS.set('demoFol', f); return Promise.resolve({ ok: true }); }
  if (a === 'reco') { const f = LS.get('demoFol', ['UCdemo1']); return Promise.resolve({ items: DEMO_PEOPLE.filter(x => !f.includes(x.cid)).map((x, k) => Object.assign({ followers: 24 - k * 7, nlists: 3, mutual: k === 0 ? 2 : 0 }, x)) }); }
  if (a === 'lfollows') return Promise.resolve({ items: LS.get('lfollows', []) });
  if (a === 'lfollow') return Promise.resolve({ ok: true });
  if (a === 'following') { const f = LS.get('demoFol', ['UCdemo1']); return Promise.resolve({ items: DEMO_PEOPLE.filter(x => f.includes(x.cid)).map(x => Object.assign({ nlists: 5 }, x)) }); }
  if (a === 'flists') { const f = LS.get('demoFol', ['UCdemo1']); return Promise.resolve({ items: DEMO_PEOPLE.filter(x => f.includes(x.cid)).flatMap(u => demoFriendLists(u).slice(0, 3).map(p => ({ cid: u.cid, name: u.name, avatar: '', list: p }))) }); }
  if (a === 'share' || a === 'publish') return Promise.resolve({ ok: true });
  if (a === 'send') { window.__sent = (window.__sent || []).concat([body]); return Promise.resolve({ ok: body.to.length }); }
  return Promise.resolve({});
}
// nombre de nouveaux envois (cloche) : au démarrage, puis toutes les 90 s quand l'appli est ouverte
function pollUnread() {
  if (document.hidden) return;
  social('unread').then(j => { const n = j.n | 0; if (n !== S.unread) { S.unread = n; const b = $('.bell'); if (b) { const old = b.querySelector('b'); if (old) old.remove(); if (n) b.insertAdjacentHTML('beforeend', `<b>${n > 9 ? '9+' : n}</b>`); } } }).catch(() => {});
}
let unreadTimer = 0;
function startUnread() { pollUnread(); clearInterval(unreadTimer); unreadTimer = setInterval(pollUnread, 90000); }
document.addEventListener('visibilitychange', () => { if (!document.hidden && unreadTimer) pollUnread(); });
const avatarHTML = (p, cls) => p && p.avatar ? `<img class="${cls || 'pav'}" src="${esc(p.avatar)}" alt="">` : `<span class="${cls || 'pav'} ini">${esc(((p && (p.name || p.from_name)) || '?').trim().slice(0, 1).toUpperCase())}</span>`;
// Envoyer à un ami Mixo : choisir la ou les personnes, un petit mot, envoyer
function sendSheet(o) {
  const sel = new Map();
  let word = '';
  sheet(`<h4>${esc(t('sendToFriend'))}</h4><div class="sub">${esc(o.title)}</div>` +
    `<div class="sfield ss">${icon('search')}<input id="ss-q" type="search" autocomplete="off" placeholder="${esc(t('findFriend'))}"></div>` +
    `<div id="ss-list" class="sslist">${loadingBox()}</div>` +
    `<div class="sub-h">${esc(t('addWord'))}</div><div class="words" id="ss-words">${WORDS.map(w => `<button class="word" data-w="${w}">${esc(t('w_' + w))}</button>`).join('')}</div>` +
    `<div class="ssbar"><button class="ssend" id="ss-send" disabled><span>${esc(t('send'))}</span></button></div>` +
    `<button class="opt out" id="ss-out">${icon('share')}<span class="lb">${esc(t('shareOutside'))}<small>${esc(t('shareOutsideSub'))}</small></span></button>`);
  const list = $('#ss-list'), btn = $('#ss-send');
  let friends = [];
  const row = p => `<button class="pp${sel.has(p.cid) ? ' on' : ''}" data-cid="${esc(p.cid)}">${avatarHTML(p)}<span class="nm">${esc(p.name)}</span><span class="ck">${icon(sel.has(p.cid) ? 'check_circle' : 'radio_button_unchecked', sel.has(p.cid))}</span></button>`;
  const draw = (items, empty) => { list.innerHTML = items.length ? items.map(row).join('') : `<div class="note">${esc(empty)}</div>`; };
  const upd = () => { btn.disabled = !sel.size; btn.querySelector('span').textContent = sel.size > 1 ? t('sendN', sel.size) : t('send'); };
  // amis = ceux avec qui on a échangé, puis ceux qu'on suit, puis les autres personnes de Mixo
  const merge = (...ls) => { const seen = new Set(), me = meId(); return ls.flat().filter(x => x && x.cid && x.cid !== me && !seen.has(x.cid) && seen.add(x.cid)); };
  Promise.all([social('friends').catch(() => ({})), social('following').catch(() => ({})), social('reco').catch(() => ({}))]).then(([a, b, c]) => {
    if (typeof a.visible === 'boolean') LS.set('visible', a.visible);
    friends = merge(a.items || [], b.items || [], c.items || []);
    if (!$('#ss-q') || !$('#ss-q').value) draw(friends, t('noFriends'));
  });
  let qt = 0;
  $('#ss-q').oninput = e => {
    clearTimeout(qt); const q = e.target.value.trim();
    if (q.length < 2) return draw(friends, t('noFriends'));
    qt = setTimeout(() => social('search', null, q).then(j => draw(j.items || [], t('nobodyFound'))).catch(() => {}), 300);
  };
  list.onclick = e => {
    const b = e.target.closest('[data-cid]'); if (!b) return;
    const p = friends.concat([]).find(x => x.cid === b.dataset.cid) || { cid: b.dataset.cid, name: b.querySelector('.nm').textContent };
    if (sel.has(p.cid)) sel.delete(p.cid); else if (sel.size < 10) sel.set(p.cid, p);
    b.outerHTML = row(p); upd();
  };
  $('#ss-words').onclick = e => {
    const b = e.target.closest('[data-w]'); if (!b) return;
    word = word === b.dataset.w ? '' : b.dataset.w;
    $('#ss-words').querySelectorAll('.word').forEach(x => x.classList.toggle('on', x.dataset.w === word));
  };
  $('#ss-out').onclick = () => { closeSheet(true); shareSheet(o); };
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      let kind = o.vid ? 'track' : 'pl', item;
      if (kind === 'track') item = { vid: o.vid, title: o.tr ? o.tr.title : o.title, artist: o.tr ? o.tr.artist : '', th: o.tr ? o.tr.th : `https://i.ytimg.com/vi/${o.vid}/mqdefault.jpg` };
      else {
        let id = o.id;
        if (o.snapshot) id = await makeSnapshot(o, word);
        item = { id, name: o.title, th: o.th || '', count: (o.list || []).length };
      }
      const j = await social('send', { to: [...sel.keys()], kind, item, word });
      closeSheet();
      toast(t('sentTo', [...sel.values()].map(p => p.name.split(' ')[0]).join(', ')));
      if (!j.ok) toast(t('errLoad'));
    } catch (err) { btn.disabled = false; toast(t('errLoad')); }
  };
}
async function makeSnapshot(o, word) {
  if (DEMO) return 'MXdemo0000';
  const me = ((S.me && S.me.name) || '').trim().split(/\s+/)[0] || '';
  const r = await fetch('/api/shared', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: o.title, th: o.th, by: me, word, items: o.list.slice(0, 300).map(x => ({ vid: x.vid, title: x.title, artist: x.artist, th: x.th, dur: x.dur || 0 })) }) });
  const j = await r.json(); if (!j.id) throw new Error('snap'); return j.id;
}
// Boîte « Reçus »
const REACTS = ['thanks', 'love', 'added'];
async function vInbox() {
  const v = $('#view');
  v.innerHTML = topBar(t('inbox'), `<a class="ibtn" href="#/friends" aria-label="friends">${icon('group')}</a>`) + `<div id="ib">${loadingBox()}</div>`;
  let items = [];
  try { items = (await social('inbox')).items || []; } catch (e) { if (curView === 'inbox') $('#ib').innerHTML = errorBox(); return; }
  if (curView !== 'inbox') return;
  if (items.some(x => !x.read)) social('read', {}).then(() => { S.unread = 0; }).catch(() => {});
  if (!items.length) { $('#ib').innerHTML = `<div class="center ibempty">${icon('forward_to_inbox')}<p>${esc(t('inboxEmpty'))}</p></div>`; return; }
  $('#ib').innerHTML = items.map((m, i) => {
    const who = `<div class="ibh"><a href="#/u/${encodeURIComponent(m.from_cid)}">${avatarHTML(m)}</a><div><b>${esc(m.from_name || '')}</b><span>${esc(newAgo(Date.parse(m.created)))}${m.read ? '' : ' · <i class="nw">' + esc(t('newBadge')) + '</i>'}</span></div></div>`;
    if (m.kind === 'added') { const it = m.item || {}; return `<div class="ibm">${who}<p class="addp">${esc(t('addedToList', it.n || 1, it.name || ''))}</p>` + ((it.titles || []).length ? `<ul class="addl">${it.titles.map(x => `<li>${esc(x)}</li>`).join('')}</ul>` : '') + `<button class="ibi" data-i="${i}"><img src="${esc(it.th || '')}" alt=""><span class="tt"><b>${esc(it.name || '')}</b><small>${esc(t('openList'))}</small></span>${icon('chevron_right')}</button></div>`; }
    if (m.kind === 'react') return `<div class="ibm react">${who}<p>${esc(t('reacted', m.item.title || ''))} <b>${esc(t('w_' + m.word))}</b></p></div>`;
    const it = m.item || {};
    const card = m.kind === 'track'
      ? `<button class="ibi" data-i="${i}"><img src="${esc(it.th || `https://i.ytimg.com/vi/${it.vid}/mqdefault.jpg`)}" alt=""><span class="tt"><b>${esc(it.title)}</b><small>${esc(it.artist)}</small></span>${PLAY_SVG}</button>`
      : `<button class="ibi" data-i="${i}"><img src="${esc(it.th)}" alt=""><span class="tt"><b>${esc(it.name)}</b><small>${esc(t('list'))}${it.count ? ' · ' + esc(t('tracks', it.count)) : ''}</small></span>${icon('chevron_right')}</button>`;
    return `<div class="ibm">${who}${m.word ? `<div class="bub">${esc(t('w_' + m.word))}</div>` : ''}${card}` +
      `<div class="reacts">${REACTS.map(r => `<button data-r="${r}" data-i="${i}">${esc(t('w_' + r))}</button>`).join('')}</div></div>`;
  }).join('');
  $('#ib').onclick = e => {
    const r = e.target.closest('[data-r]');
    if (r) {
      const m = items[+r.dataset.i]; r.parentNode.querySelectorAll('button').forEach(x => x.disabled = true); r.classList.add('on');
      social('send', { to: [m.from_cid], kind: 'react', item: { title: m.item.title || m.item.name || '' }, word: r.dataset.r }).then(() => toast(t('reactSent', (m.from_name || '').split(' ')[0]))).catch(() => toast(t('errLoad')));
      return;
    }
    const b = e.target.closest('.ibi'); if (!b) return;
    const m = items[+b.dataset.i], it = m.item, qs = '?m=' + (m.word || '') + '&f=' + encodeURIComponent((m.from_name || '').split(' ')[0]);
    if (m.kind === 'added') { location.hash = '#/pl/' + encodeURIComponent(it.id); return; }
    if (m.kind === 'track') { const tr = mkTrack(it.vid, it.title, it.artist, it.th); tr.title = it.title; tr.artist = it.artist; playList([tr], 0, { type: 'share', name: t('fromFriend', (m.from_name || '').split(' ')[0]) }); }
    else location.hash = '#/pl/' + encodeURIComponent(it.id) + qs;
  };
}

/* ---------- Importer sa musique (Spotify, Deezer, autre service) ---------- */
// Spotify : identifiant public de l'appli Spotify de Mixo (developer.spotify.com). Vide = pas encore activé.
const SPOTIFY_ID = '';
const SP_REDIRECT = location.origin + '/';
async function impApi(q, body) {
  if (DEMO) return demoImport(q, body);
  const r = body ? await fetch('/api/import', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    : await fetch('/api/import?' + new URLSearchParams(q), { credentials: 'same-origin' });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || 'http');
  return j;
}
function demoImport(q, body) {
  const P0 = pool();
  if (q && q.a === 'deezer') return Promise.resolve({ kind: 'profile', lists: [{ id: '11', name: 'Coups de cœur', th: P0[0] && P0[0].th, count: 42 }, { id: '12', name: 'Soirée', th: P0[2] && P0[2].th, count: 18 }, { id: '13', name: 'Voiture', th: P0[4] && P0[4].th, count: 25 }] });
  if (q && q.a === 'deezerpl') return Promise.resolve({ items: P0.slice(0, 8).map(x => ({ vid: '', title: x.title, artist: x.artist, th: x.th, dur: 200, url: 'https://www.deezer.com/track/' + x.vid })) });
  if (body && body.a === 'save') { const id = 'MXimp' + String(body.srcId).slice(-3).padStart(3, '0') + 'x'; S.__imp = S.__imp || {}; S.__imp[id] = body; return Promise.resolve({ id }); }
  if (body && body.a === 'match') return new Promise(r => setTimeout(() => r({ vids: body.items.map(it => (P0.find(x => x.title === it.title) || {}).vid || null) }), 300));
  return Promise.resolve({});
}
function vImport() {
  const v = $('#view');
  const card = (k, ic, title, sub, extra) => `<button class="impc" data-k="${k}"><span class="ii ${k}">${icon(ic)}</span><span class="tt"><b>${esc(title)}</b><small>${esc(sub)}</small></span>${extra || icon('chevron_right')}</button>`;
  v.innerHTML = topBar(t('impTitle'), '<span></span>') + `<p class="implead">${esc(t('impLead'))}</p>` +
    card('spotify', 'graphic_eq', 'Spotify', SPOTIFY_ID ? t('impSpGoogle') : t('impSpotify2')) +
    card('deezer', 'equalizer', 'Deezer', t('dzCard')) +
    card('paste', 'content_paste', t('impOther'), t('impOtherSub')) +
    card('file', 'upload_file', t('impFile'), t('impFileSub')) +
    card('ytm', 'smart_display', 'YouTube Music', t('impYtm'), icon('check_circle', 1)) +
    `<p class="impnote">${esc(t('impNote'))}</p>`;
  v.querySelector('.impc[data-k=ytm]').disabled = true;
  v.onclick = e => {
    const b = e.target.closest('.impc'); if (!b) return;
    if (b.dataset.k === 'deezer') deezerSheet();
    else if (b.dataset.k === 'paste') pasteSheet();
    else if (b.dataset.k === 'spotify') { if (SPOTIFY_ID) spotifyLogin(); else spotifySheet(); }
    else if (b.dataset.k === 'file') fileImport();
  };
}
// choisir quelles listes importer (toutes cochées)
function pickListsSheet(title, lists, onGo) {
  const sel = new Set(lists.map(l => l.id));
  sheet(`<h4>${esc(title)}</h4><div class="sub">${esc(t('impPick'))}</div><div class="sslist">` +
    lists.map(l => `<button class="pp on" data-id="${esc(l.id)}">${l.th ? `<img class="pav sq" src="${esc(l.th)}" alt="">` : `<span class="pav ini">${icon('queue_music')}</span>`}<span class="nm">${esc(l.name)}<small>${esc(t('tracks', l.count))}</small></span><span class="ck">${icon('check_circle', 1)}</span></button>`).join('') +
    `</div><div class="ssbar"><button class="ssend" id="pk-go"><span>${esc(t('impGo', lists.length))}</span></button></div>`);
  const btn = $('#pk-go');
  $('#sheet .sslist').onclick = e => {
    const b = e.target.closest('[data-id]'); if (!b) return;
    if (sel.has(b.dataset.id)) sel.delete(b.dataset.id); else sel.add(b.dataset.id);
    const on = sel.has(b.dataset.id); b.classList.toggle('on', on); b.querySelector('.ck').innerHTML = icon(on ? 'check_circle' : 'radio_button_unchecked', on);
    btn.disabled = !sel.size; btn.querySelector('span').textContent = t('impGo', sel.size);
  };
  btn.onclick = () => { const pick = lists.filter(l => sel.has(l.id)); closeSheet(); afterNav(() => onGo(pick)); };
}
// enregistre les listes dans Mixo (Bibliothèque) puis lance la recherche des titres sur YouTube
async function saveImported(src, lists, getItems) {
  let n = 0, firstId = null;
  for (const l of lists) {
    toast(t('impProgress', n + 1, lists.length, l.name));
    try {
      const items = await getItems(l);
      if (!items.length) continue;
      const j = await impApi(null, { a: 'save', name: l.name, th: l.th || '', src, srcId: l.id, items });
      const saved = LS.get('savedPl', []).filter(p => p.id !== j.id);
      saved.unshift({ id: j.id, name: l.name, th: l.th || (items[0] && items[0].th) || '', count: items.length, chName: t('impFrom', src === 'spotify' ? 'Spotify' : src === 'deezer' ? 'Deezer' : t('impOther')) });
      LS.set('savedPl', saved);
      delete S.plMeta[j.id]; delete S.items[j.id];
      if (DEMO) { const n0 = items.length; S.items[j.id] = items.map((x, i) => Object.assign({}, x, { added: n0 - i, pos: i })); S.plMeta[j.id] = Object.assign({ id: j.id, own: false, shared: true }, saved[0]); }
      if (!firstId) firstId = j.id;
      n++;
    } catch (e) { if (e.message === 'auth') return; }
  }
  if (!n) return toast(t('errLoad'));
  toast(t('impDone', n));
  location.hash = n === 1 ? '#/pl/' + encodeURIComponent(firstId) : '#/library';
}
function spotifySheet() {
  sheet(`<h4>Spotify</h4><div class="sub">${esc(t('impSpHow'))}</div>` +
    `<button class="opt" data-k="login">${icon('login')}<span class="lb">${esc(t('impSpLogin'))}<small>${esc(SPOTIFY_ID ? t('impSpLoginSub') : t('impSpotifyOff'))}</small></span></button>` +
    `<button class="opt" data-k="link">${icon('link')}<span class="lb">${esc(t('impSpLink'))}<small>${esc(t('impSpLinkSub'))}</small></span></button>` +
    `<button class="opt" data-k="file">${icon('upload_file')}<span class="lb">${esc(t('impFile'))}<small>${esc(t('impSpFileSub'))}</small></span></button>`,
    e => {
      const b = e.target.closest('[data-k]'); if (!b) return; closeSheet();
      if (b.dataset.k === 'login') { if (SPOTIFY_ID) spotifyLogin(); else toast(t('impSpotifyOff')); }
      else if (b.dataset.k === 'file') afterNav(fileImport);
      else afterNav(() => inputSheet(t('impSpLink'), 'https://open.spotify.com/playlist/…', t('impNext'), async url => {
        closeSheet(); toast(t('loading')); await new Promise(r => setTimeout(r, 250));
        try {
          const j = await impApi({ a: 'spotify', url });
          const go = lists => saveImported('spotify', lists, l => impApi({ a: 'spotifypl', id: l.id, kind: l.src === 'album' ? 'album' : 'playlist' }).then(r => r.items || []));
          if (!j.lists || !j.lists.length) return toast(t('impNoList'));
          if (j.lists.length === 1) go(j.lists); else afterNav(() => pickListsSheet('Spotify', j.lists, go));
        } catch (err) { toast(err.message === 'spotify_off' ? t('impSpotifyOff') : err.message === 'link' ? t('impBadLinkSp') : t('errLoad')); }
      }));
    });
}
// Importer un fichier : l'export des données Spotify / Deezer (droit RGPD, même en compte gratuit) ou un CSV d'un outil d'export
function fileImport() {
  const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json,.csv,.txt,application/json,text/csv,text/plain'; inp.multiple = true;
  inp.onchange = async () => {
    const lists = new Map();
    const add = (pl, it) => { if (!it.title) return; const k = pl || t('impMyList'); if (!lists.has(k)) lists.set(k, []); lists.get(k).push(Object.assign({ vid: '', th: '', dur: 0, url: '' }, it)); };
    const spUrl = u => { const m = String(u || '').match(/spotify:track:(\w+)/); return m ? 'https://open.spotify.com/track/' + m[1] : (/^https:\/\/open\.spotify\.com\//.test(u || '') ? u : ''); };
    for (const f of inp.files) {
      const txt = await f.text();
      try {
        if (/^\s*[\[{]/.test(txt)) {
          const j = JSON.parse(txt);
          (j.playlists || []).forEach(p => (p.items || []).forEach(x => { const tr = x.track || x.episode || {}; add(p.name, { title: tr.trackName || tr.episodeName, artist: tr.artistName || tr.showName || '', url: spUrl(tr.trackUri) }); }));
          (j.tracks || []).forEach(x => add(t('impSpLiked'), { title: x.track || x.trackName, artist: x.artist || x.artistName, url: spUrl(x.uri) }));
          if (Array.isArray(j)) j.forEach(x => add(f.name.replace(/\.\w+$/, ''), { title: x.trackName || x.master_metadata_track_name || x.title, artist: x.artistName || x.master_metadata_album_artist_name || x.artist, url: spUrl(x.spotify_track_uri || x.uri) }));
        } else {
          const rows = txt.split(/\r?\n/).filter(Boolean).map(l => l.match(/("([^"]|"")*"|[^,;\t]*)(?=[,;\t]|$)/g).filter((x, i, a) => !(x === '' && a[i - 1] !== undefined && a[i - 1] !== '' && false)).map(c => c.replace(/^"|"$/g, '').replace(/""/g, '"').trim()));
          const head = (rows[0] || []).map(h => h.toLowerCase());
          const col = re => head.findIndex(h => re.test(h));
          const ti = col(/^(track ?name|title|titre|song|name|nom)$/), ar = col(/artist/), pl = col(/playlist/), ur = col(/uri|url|link/);
          if (ti >= 0) rows.slice(1).forEach(r => add(pl >= 0 ? r[pl] : f.name.replace(/\.\w+$/, ''), { title: r[ti], artist: ar >= 0 ? (r[ar] || '').split(/[;,]/)[0] : '', url: ur >= 0 ? spUrl(r[ur]) : '' }));
          else txt.split(/\r?\n/).forEach(l => { const c = l.split(/\s+[-–—]\s+/); if (l.trim()) add(f.name.replace(/\.\w+$/, ''), c.length > 1 ? { artist: c[0].trim(), title: c[1].trim() } : { title: l.trim() }); });
        }
      } catch (e) {}
    }
    const L = [...lists.entries()].filter(([, items]) => items.length).map(([name, items], k) => ({ id: 'f' + k + '-' + name.slice(0, 20), name, th: '', count: items.length, items: items.slice(0, 1000) }));
    if (!L.length) return toast(t('impFileNone'));
    pickListsSheet(t('impFile'), L, ls => saveImported('file', ls, l => Promise.resolve(l.items)));
  };
  inp.click();
}
function deezerSheet() {
  sheet(`<h4>Deezer</h4><div class="sub">${esc(t('dzHow'))}</div>` +
    `<div class="sfield ss">${icon('search')}<input id="dz-q" type="search" autocomplete="off" placeholder="${esc(t('dzNamePh'))}"></div>` +
    `<div id="dz-res" class="sslist"><div class="note">${esc(t('dzNameHelp'))}</div></div>` +
    `<button class="opt" data-k="link">${icon('link')}<span class="lb">${esc(t('dzByLink'))}<small>${esc(t('impDeezerHelp'))}</small></span></button>`);
  let qt = 0;
  $('#dz-q').oninput = e => {
    clearTimeout(qt); const q = e.target.value.trim(), box = $('#dz-res');
    if (q.length < 2) { box.innerHTML = `<div class="note">${esc(t('dzNameHelp'))}</div>`; return; }
    // un lien collé ici : on l'importe directement
    if (/deezer\.com|deezer\.page\.link|^https?:\/\//i.test(q)) { box.innerHTML = `<button class="pp" data-link="1">${icon('link')}<span class="nm">${esc(t('dzUseLink'))}</span>${icon('chevron_right')}</button>`; return; }
    qt = setTimeout(async () => {
      try {
        const j = DEMO ? { items: [{ id: '42', name: q, th: '' }, { id: '43', name: q + ' 2', th: '' }] } : await impApi({ a: 'dzuser', q });
        box.innerHTML = (j.items || []).length ? j.items.map(u => `<button class="pp" data-u="${esc(u.id)}">${u.th ? `<img class="pav" src="${esc(u.th)}" alt="">` : `<span class="pav ini">${esc(u.name.slice(0, 1).toUpperCase())}</span>`}<span class="nm">${esc(u.name)}</span>${icon('chevron_right')}</button>`).join('') : `<div class="note">${esc(t('dzNobody'))}</div>`;
      } catch (err) { box.innerHTML = `<div class="note">${esc(t('errLoad'))}</div>`; }
    }, 350);
  };
  $('#sheet').onclick = async e => {
    if (e.target.closest('[data-k=link]')) { closeSheet(); afterNav(deezerLinkSheet); return; }
    if (e.target.closest('[data-link]')) { const url = $('#dz-q').value.trim(); closeSheet(); afterNav(() => importDeezerLink(url)); return; }
    const b = e.target.closest('[data-u]'); if (!b) return;
    closeSheet(); toast(t('loading'));
    await new Promise(r => setTimeout(r, 250));
    try {
      const j = DEMO ? await impApi({ a: 'deezer', url: 'x' }) : await impApi({ a: 'dzlists', id: b.dataset.u });
      if (!j.lists || !j.lists.length) return dzWhy(j.why);
      pickListsSheet('Deezer', j.lists, lists => saveImported('deezer', lists, l => impApi({ a: 'deezerpl', id: l.id, kind: l.src === 'album' ? 'album' : 'playlist' }).then(r => r.items || [])));
    } catch (err) { toast(t('errLoad')); }
  };
  setTimeout(() => $('#dz-q') && $('#dz-q').focus(), 250);
}
function dzWhy(why) {
  sheet(`<h4>Deezer</h4><div class="sub">${esc(t(why === 'private' ? 'dzPrivate' : why === 'nouser' ? 'dzNoUser' : 'dzEmpty'))}</div>` +
    `<button class="opt" data-k="file">${icon('upload_file')}<span class="lb">${esc(t('impFile'))}<small>${esc(t('dzFileSub'))}</small></span></button>` +
    `<button class="opt" data-k="tmm">${icon('swap_horiz')}<span class="lb">${esc(t('dzTmm'))}<small>${esc(t('dzTmmSub'))}</small></span></button>`,
    e => { const b = e.target.closest('[data-k]'); if (!b) return; closeSheet(); if (b.dataset.k === 'file') afterNav(fileImport); else window.open('https://www.tunemymusic.com/transfer/deezer-to-youtube-music', '_blank'); });
}
async function importDeezerLink(url) {
  toast(t('loading'));
  try {
    const j = await impApi({ a: 'deezer', url });
    if (!j.lists || !j.lists.length) return dzWhy(j.why);
    const go = lists => saveImported('deezer', lists, l => impApi({ a: 'deezerpl', id: l.id, kind: l.src === 'album' ? 'album' : 'playlist' }).then(r => r.items || []));
    if (j.lists.length === 1) go(j.lists); else afterNav(() => pickListsSheet('Deezer', j.lists, go));
  } catch (e) { toast(e.message === 'link' ? t('impBadLink') : t('errLoad')); }
}
function deezerLinkSheet() {
  inputSheet(t('impDeezerTitle'), t('impDeezerPh'), t('impNext'), async url => {
    closeSheet(); toast(t('loading'));
    await new Promise(r => setTimeout(r, 250));
    try {
      const j = await impApi({ a: 'deezer', url });
      if (!j.lists || !j.lists.length) return dzWhy(j.why);
      const go = lists => saveImported('deezer', lists, l => impApi({ a: 'deezerpl', id: l.id, kind: l.src === 'album' ? 'album' : 'playlist' }).then(r => r.items || []));
      if (j.lists.length === 1) go(j.lists); else afterNav(() => pickListsSheet('Deezer', j.lists, go));
    } catch (e) { toast(e.message === 'link' ? t('impBadLink') : t('errLoad')); }
  });
  const f = $('#sheet'); if (f) f.insertAdjacentHTML('beforeend', `<p class="impnote sh">${esc(t('impDeezerHelp'))}</p>`);
}
function pasteSheet() {
  sheet(`<h4>${esc(t('impOther'))}</h4><div class="sub">${esc(t('impPasteHelp'))}</div>` +
    `<div class="fbwrap"><input id="ps-n" class="psn" placeholder="${esc(t('listName'))}" autocomplete="off"></div>` +
    `<div class="fbwrap"><textarea id="ps-t" rows="8" placeholder="${esc(t('impPastePh'))}"></textarea></div>` +
    `<div class="ssbar"><button class="ssend" id="ps-go" disabled><span>${esc(t('impNext'))}</span></button></div>`);
  const ta = $('#ps-t'), btn = $('#ps-go');
  const parse = () => ta.value.split(/\n+/).map(l => l.replace(/^\s*\d+[.)]\s*/, '').trim()).filter(Boolean).map(l => {
    const c = l.split(/\s+[-–—|]\s+|\t|;|,(?=\s*[^\s])/).map(x => x.trim()).filter(Boolean);
    return c.length >= 2 ? { vid: '', artist: c[0], title: c[1], th: '', dur: 0, url: '' } : { vid: '', artist: '', title: c[0], th: '', dur: 0, url: '' };
  });
  ta.oninput = () => { const n = parse().length; btn.disabled = !n; btn.querySelector('span').textContent = n ? t('impGoTitles', n) : t('impNext'); };
  btn.onclick = () => { const items = parse().slice(0, 1000); const name = $('#ps-n').value.trim() || t('impMyList'); closeSheet(); afterNav(() => saveImported('paste', [{ id: String(Date.now()), name, th: '', count: items.length }], () => Promise.resolve(items))); };
}
// Spotify : connexion sécurisée (PKCE, sans mot de passe stocké chez nous), lecture des listes et des titres likés
async function spotifyLogin() {
  const rnd = n => [...crypto.getRandomValues(new Uint8Array(n))].map(x => ('0' + x.toString(16)).slice(-2)).join('');
  const verifier = rnd(48), state = 'sp' + rnd(8);
  const dig = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = btoa(String.fromCharCode(...new Uint8Array(dig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  sessionStorage.setItem('mixo.sp', JSON.stringify({ verifier, state }));
  location.href = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: SPOTIFY_ID, response_type: 'code', redirect_uri: SP_REDIRECT, code_challenge_method: 'S256', code_challenge: challenge, state, scope: 'playlist-read-private playlist-read-collaborative user-library-read' });
}
async function spotifyBack() {
  const u = new URLSearchParams(location.search), code = u.get('code'), state = u.get('state') || '';
  if (!code || !/^sp/.test(state)) return false;
  history.replaceState(null, '', location.pathname + '#/import');
  let st = {}; try { st = JSON.parse(sessionStorage.getItem('mixo.sp') || '{}'); } catch (e) {}
  if (st.state !== state) { toast(t('errLoad')); return true; }
  try {
    const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: SP_REDIRECT, client_id: SPOTIFY_ID, code_verifier: st.verifier }) });
    const tk = (await r.json()).access_token; if (!tk) throw new Error('tok');
    const sp = async u => { const x = await fetch(u, { headers: { Authorization: 'Bearer ' + tk } }); if (!x.ok) throw new Error('sp'); return x.json(); };
    let lists = [], next = 'https://api.spotify.com/v1/me/playlists?limit=50';
    while (next && lists.length < 200) { const j = await sp(next); (j.items || []).forEach(p => p && lists.push({ id: p.id, name: p.name, th: (p.images && p.images[0] && p.images[0].url) || '', count: (p.tracks && p.tracks.total) || 0 })); next = j.next; }
    const liked = await sp('https://api.spotify.com/v1/me/tracks?limit=1').catch(() => null);
    if (liked && liked.total) lists.unshift({ id: 'liked', name: t('impSpLiked'), th: '', count: liked.total });
    const items = async l => {
      let out = [], n = l.id === 'liked' ? 'https://api.spotify.com/v1/me/tracks?limit=50' : `https://api.spotify.com/v1/playlists/${l.id}/tracks?limit=100`;
      while (n && out.length < 1000) { const j = await sp(n); (j.items || []).forEach(x => { const tr = x && x.track; if (tr && tr.name) out.push({ vid: '', title: tr.name, artist: (tr.artists || []).map(a => a.name).join(', '), th: (tr.album && tr.album.images && (tr.album.images[1] || tr.album.images[0]) || {}).url || '', dur: Math.round((tr.duration_ms || 0) / 1000), url: (tr.external_urls && tr.external_urls.spotify) || '' }); }); n = j.next; }
      return out;
    };
    if (!lists.length) return toast(t('impNoList')), true;
    setTimeout(() => pickListsSheet('Spotify', lists, ls => saveImported('spotify', ls, items)), 600);
  } catch (e) { toast(t('impSpotifyErr')); }
  return true;
}
// un titre touché : on le cherche tout de suite
// Deezer donne parfois une pochette vide (image blanche) : on la remplace par l'image YouTube
const noCover = u => !u || /d41d8cd98f00b204e9800998ecf8427e/.test(u);
async function findNow(tr, quiet) {
  if (noCover(tr.th)) tr.th = ''; tr.qfail = false;
  if (!quiet) toast(t('impFinding'));
  try {
    const sr = await yt('search', { part: 'snippet', type: 'video', videoCategoryId: '10', maxResults: 5, q: (tr.artist ? tr.artist + ' ' : '') + tr.title });
    const p = (sr.items || []).find(x => / - Topic$/.test(x.snippet.channelTitle || '')) || (sr.items || [])[0];
    if (p) { tr.vid = p.id.videoId; tr.nomatch = false; if (!tr.th) tr.th = thumb(p.snippet); return true; }
  } catch (e) { if (e.message === 'quota') { tr.qfail = true; return false; } }
  if (!quiet) toast(t('impNotFound')); return false;
}
// liste importée : le titre suivant pas encore retrouvé est cherché pendant que le titre en cours joue
const nextFind = {};
async function findAhead(i) {
  const tr = P.q[i]; if (!tr || tr.vid || nextFind[i + ':' + tr.title]) return;
  nextFind[i + ':' + tr.title] = 1;
  if (await findNow(tr, true)) { keepFound(); growChunk(); } else if (tr.qfail) delete nextFind[i + ':' + tr.title];
}
// le lecteur YouTube ne connaît que les titres déjà retrouvés : dès que le suivant est trouvé, on l'ajoute
// (sinon « suivant » sur l'écran verrouillé ou dans le volet ne fait rien)
function growChunk() {
  dg('grow', document.hidden ? 'fond' : '');
  // jamais en arrière-plan : recharger le lecteur appli en fond arrête la musique (le téléphone bloque le redémarrage)
  if (document.hidden) { P.growLater = true; return; }
  if (!P.ready || P.cued || kOf(P.i) < 0) return;
  const m = buildMap(P.i);
  if (P.map && m.length === P.map.length && m.every((x, k) => x === P.map[k])) return;
  let st = -1, tm = 0; try { st = P.yt.getPlayerState(); tm = P.yt.getCurrentTime() || 0; } catch (e) {}
  if (st !== 1) return;
  setMap(m); P.skip = true;
  P.yt.loadPlaylist(m.map(k => P.q[k].vid), m.indexOf(P.i), tm);
  P.yt.setLoop(false);
}
// Le lecteur YouTube reçoit les titres déjà retrouvés, à la suite, en sautant ceux pas encore trouvés :
// il enchaîne tout seul, même écran éteint. P.map = position dans la file Mixo de chaque titre du lecteur.
const qAt = k => P.map ? P.map[k] : P.chunk + k;
const kOf = i => P.map ? P.map.indexOf(i) : (i >= P.chunk && i < P.chunk + P.clen ? i - P.chunk : -1);
function buildMap(i) {
  const m = [i]; let a = i - 1, n = 0;
  while (a >= 0 && n < 20) { if (P.q[a].vid) { m.unshift(a); n++; } a--; }
  let b = i + 1; while (b < P.q.length && m.length < CH) { if (P.q[b].vid) m.push(b); b++; }
  return m;
}
function setMap(m) { P.map = m; P.chunk = m[0]; P.clen = m.length; }
let keepT = 0;
function keepFound() {
  clearTimeout(keepT);
  keepT = setTimeout(() => { const f = P.from; if (f && f.type === 'pl' && S.items[f.id] && S.items[f.id].some(x => !x.vid)) saveMatched(f.id); }, 4000);
}
// mes listes importées, sur tous mes appareils (gardées sur le serveur)
async function syncImports() {
  if (DEMO || !S.server) return;
  try {
    const j = await impApi({ a: 'mine' }), sv = LS.get('savedPl', []); let ch = false;
    // mes listes importées (le serveur les reconnaît par ma connexion, sans passer par YouTube)
    LS.set('myImp', (j.items || []).map(p => p.id)); (j.items || []).forEach(p => { if (S.plMeta[p.id]) S.plMeta[p.id].mineImp = true; });
    (j.items || []).forEach(p => { if (!sv.some(x => x.id === p.id)) { sv.push({ id: p.id, name: p.name, th: p.th || '', count: p.count, chName: t('impFrom', p.src === 'spotify' ? 'Spotify' : p.src === 'deezer' ? 'Deezer' : t('impOther')) }); ch = true; } });
    if (ch) { LS.set('savedPl', sv); refresh(['library', 'home']); }
  } catch (e) {}
}
// recherche des titres d'une liste importée sur YouTube, en tâche de fond (sans utiliser la limite YouTube)
const matching = {};
let slowCount = 0;
async function matchImported(id) {
  if (matching[id]) return; matching[id] = true; slowCount = 0;
  try {
    let saveCount = 0;
    while (true) {
      const list = S.items[id]; if (!list) break;
      const todo = list.filter(x => !x.vid && !x.nomatch).slice(0, 5);
      if (!todo.length) break;
      let j;
      try { j = await impApi(null, { a: 'match', items: todo.map(x => ({ title: x.title, artist: x.artist, url: x.url || '' })) }); }
      catch (e) { if (e.message === 'auth' || e.message === 'login') break; await new Promise(r => setTimeout(r, 20000)); continue; }
      let slow = false;
      todo.forEach((x, k) => { const v = (j.vids || [])[k]; if (v === undefined) slow = true; else if (v) { x.vid = v; if (!x.th) x.th = `https://i.ytimg.com/vi/${v}/mqdefault.jpg`; } else x.nomatch = true; });
      if (slow && todo.every((x, k) => (j.vids || [])[k] === undefined)) { slowCount = (slowCount || 0) + 1; if (slowCount >= 3) break; } else slowCount = 0;
      saveCount += todo.length;
      updImportBar(id);
      if (saveCount >= 25) { saveCount = 0; saveMatched(id); }
      await new Promise(r => setTimeout(r, slow ? 60000 : (DEMO ? 300 : 6500)));
    }
    saveMatched(id);
  } finally { matching[id] = false; updImportBar(id); }
}
function saveMatched(id) {
  const meta = S.plMeta[id] || {}, list = S.items[id]; if (!list) return;
  // pochette : l'image du premier titre retrouvé si la liste n'en avait pas
  if (!meta.th) { const f = list.find(x => x.th); if (f) { meta.th = f.th; const sv = LS.get('savedPl', []), e = sv.find(p => p.id === id); if (e && !e.th) { e.th = f.th; LS.set('savedPl', sv); } } }
  if (DEMO) return;
  impApi(null, { a: 'save', name: meta.name, th: meta.th, keepId: id, items: list }).catch(() => {});
}
function importBarHTML(id) {
  const list = S.items[id] || [], done = list.filter(x => x.vid || x.nomatch).length;
  if (!list.length || done >= list.length) return '';
  return `<div class="impbar" id="impbar"><span>${esc(t('impMatching', done, list.length))}</span><i style="width:${Math.round(done / list.length * 100)}%"></i></div>`;
}
let impRedraw = 0;
function updImportBar(id) {
  const b = $('#impbar');
  if (curView !== 'pl' || decodeURIComponent((location.hash.split('?')[0].split('/')[2] || '')) !== id) return;
  const html = importBarHTML(id);
  if (b) { if (html) b.outerHTML = html; else b.remove(); }
  clearTimeout(impRedraw); impRedraw = setTimeout(() => { if (curView === 'pl') route(true); }, 1500);
}

/* ---------- Réglages du mode Musicien ---------- */
function musicianSettingsHTML() {
  const on = isMusician(), ins = LS.get('instr', []), def = LS.get('musDefault', ''), L = LS.get('musLists', {});
  return `<div class="grp"><h3>${esc(t('musTitle'))}</h3><button class="opt" id="set-mus"><span class="lb">${esc(t('musOpt'))}<small>${esc(t('musSub'))}</small></span><span class="sw${on ? ' on' : ''}"></span></button>` +
    (on ? `<div class="sub-h">${esc(t('musInstr'))}</div><div class="words" id="set-ins">${INSTR.map(i => `<button class="word${ins.includes(i) ? ' on' : ''}" data-i="${i}">${esc(t('ins_' + i))}</button>`).join('')}</div>` +
      `<div class="sub-h">${esc(t('musDefault'))}</div><div class="words" id="set-mdef">${['', 'backing', 'tuto', 'lesson', 'karaoke', 'sheet'].map(m => `<button class="word${m === def ? ' on' : ''}" data-m="${m}">${esc(m ? t('mus_' + m) : t('mus_music'))}</button>`).join('')}</div>` +
      `<div class="sub-h">${esc(t('musLists'))}</div>` + ['backing', 'tuto', 'lesson', 'karaoke', 'sheet'].map(m => `<button class="opt" data-ml="${m}">${icon('queue_music')}<span class="lb">${esc(t('mus_' + m))}<small>« ${esc((L[m] || {}).name || t('musList_' + m))} »</small></span><span class="ren ibtn">${icon('edit')}</span></button>`).join('') : '') + `</div>`;
}
function bindMusicianSettings() {
  const sm = $('#set-mus'); if (!sm) return;
  sm.onclick = () => { LS.set('musician', !isMusician()); musDefDone = false; if (!isMusician()) LS.set('searchMode', 'music'); vSettings(); };
  const si = $('#set-ins'); if (si) si.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; let l = LS.get('instr', []); l = l.includes(b.dataset.i) ? l.filter(x => x !== b.dataset.i) : l.concat(b.dataset.i); LS.set('instr', l); b.classList.toggle('on'); };
  const sd = $('#set-mdef'); if (sd) sd.onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; LS.set('musDefault', b.dataset.m); LS.set('searchMode', b.dataset.m || 'music'); sd.querySelectorAll('.word').forEach(x => x.classList.toggle('on', x === b)); };
  $('#view').querySelectorAll('[data-ml]').forEach(b => b.onclick = ev => {
    const m = b.dataset.ml;
    if (!ev.target.closest('.ren')) return openMusList(m); // toucher la liste = l'ouvrir ; le crayon = la renommer
    inputSheet(t('musRename', t('mus_' + m)), t('musList_' + m), t('save'), name => {
      const L = LS.get('musLists', {}), old = L[m] || {}; L[m] = { name, id: old.id }; LS.set('musLists', L); closeSheet();
      // si la playlist existe déjà sur YouTube, on la renomme aussi
      if (old.id && !DEMO) yt('playlists', { part: 'snippet' }, { method: 'PUT', body: { id: old.id, snippet: { title: name } } }).catch(() => {});
      const p = (S.playlists || []).find(x => x.id === old.id); if (p) p.name = name;
      setTimeout(vSettings, 300);
    });
  });
}

/* ---------- Avis et idées pour le patron ---------- */
function feedbackSheet() {
  let kind = 'idea';
  sheet(`<h4>${esc(t('fbTitle'))}</h4><div class="sub">${esc(t('fbSub'))}</div>` +
    `<div class="words" id="fb-k">${[['idea', 'fbIdea'], ['bug', 'fbBug'], ['other', 'fbOther']].map(([k, l]) => `<button class="word${k === kind ? ' on' : ''}" data-k="${k}">${esc(t(l))}</button>`).join('')}</div>` +
    `<div class="fbwrap"><textarea id="fb-t" maxlength="2000" rows="5" placeholder="${esc(t('fbPh'))}"></textarea></div>` +
    `<div class="ssbar"><button class="ssend" id="fb-send" disabled><span>${esc(t('send'))}</span></button></div>`);
  const ta = $('#fb-t'), btn = $('#fb-send');
  ta.oninput = () => { btn.disabled = ta.value.trim().length < 2; };
  $('#fb-k').onclick = e => { const b = e.target.closest('[data-k]'); if (!b) return; kind = b.dataset.k; $('#fb-k').querySelectorAll('.word').forEach(x => x.classList.toggle('on', x === b)); };
  btn.onclick = async () => {
    btn.disabled = true;
    try {
      if (!DEMO) { const r = await fetch('/api/feedback', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind, text: ta.value.trim() }) }); if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'x'); }
      else window.__fb = { kind, text: ta.value.trim() };
      closeSheet(); toast(t('fbThanks'));
    } catch (e) { btn.disabled = false; toast(e.message === 'slow' ? t('fbSlow') : t('errLoad')); }
  };
  setTimeout(() => ta.focus(), 250);
}

/* ---------- Profils d'amis : suivre, voir et écouter leurs listes ---------- */
S.users = S.users || {};
const followBtn = (u) => `<button class="follow${u.following ? ' on' : ''}" data-fol="${esc(u.cid)}">${esc(u.following ? t('following') : t('follow'))}</button>`;
function bindFollow(box, list) {
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-fol]'); if (!b) return; e.preventDefault(); e.stopPropagation();
    const on = !b.classList.contains('on'), cid = b.dataset.fol;
    b.classList.toggle('on', on); b.textContent = on ? t('following') : t('follow');
    const u = (list || []).find(x => x.cid === cid); if (u) u.following = on;
    social('follow', { cid, on }).then(() => { LS.del('m.flists'); toast(on ? t('followed', (S.users[cid] || u || {}).name || '') : t('unfollowed', (S.users[cid] || u || {}).name || '')); }).catch(() => toast(t('errLoad')));
  });
}
async function vUser(cid) {
  const v = $('#view');
  const back = `<div class="pl-top art-top"><button class="ibtn" onclick="history.length>1?history.back():location.hash='#/friends'">${icon('arrow_back')}</button></div>`;
  v.innerHTML = back + loadingBox();
  let u;
  try { u = await social('profile', null, { cid }); } catch (e) { v.innerHTML = back + errorBox(); return; }
  if (curView !== 'u') return;
  if (!u || u.none) { v.innerHTML = back + `<div class="center">${esc(t('noResult'))}</div>`; return; }
  S.users[cid] = u;
  const lists = u.lists || [];
  lists.forEach(p => { S.plMeta[p.id] = S.plMeta[p.id] || { id: p.id, name: p.name, th: p.th, count: p.count, chName: t('listOf', u.name.split(' ')[0]), own: false, shared: true }; });
  const me = S.me && S.me.id === cid;
  v.innerHTML = back + `<div class="uhead">${avatarHTML(u, 'uav')}<h1>${esc(u.name)}</h1>` +
    `<div class="ustats"><div><b>${u.followers || 0}</b><span>${esc(t('followersL'))}</span></div><div><b>${u.followingN || 0}</b><span>${esc(t('followingL'))}</span></div><div><b>${lists.length}</b><span>${esc(t('listsL'))}</span></div></div>` +
    (me ? `<div class="uact"><span class="youtag">${esc(t('itsYou'))}</span></div></div>` : `<div class="uact">${followBtn(u)}<button class="ibtn" id="u-send" aria-label="send">${icon('forward_to_inbox')}</button></div></div>`) +
    (lists.length ? `<h2 class="sec">${esc(t('hisLists'))}</h2><div class="agrid">` + lists.map(p => `<a class="acard" href="#/pl/${encodeURIComponent(p.id)}"><img loading="lazy" src="${esc(p.th)}" alt=""><b>${esc(p.name)}</b><span>${esc(t('tracks', p.count))}</span></a>`).join('') + `</div>`
      : `<div class="center">${esc(u.shares === false ? t('noShare') : t('noListsYet'))}</div>`);
  bindFollow(v, [u]);
  const us = $('#u-send'); if (us) us.onclick = () => location.hash = '#/inbox';
}
async function vFriends() {
  const v = $('#view');
  v.innerHTML = topBar(t('friendsTitle'), '<span></span>') +
    `<form class="sfield" id="fr-form" onsubmit="return false">${icon('search')}<input id="fr-q" type="search" autocomplete="off" placeholder="${esc(t('findFriend'))}"></form>` +
    (S.me && S.me.id ? `<a class="uprow me" href="#/u/${encodeURIComponent(S.me.id)}">${avatarHTML({ avatar: S.me.av, name: S.me.name })}<span class="nm"><b>${esc(t('myProfile'))}</b><small>${esc(t('myProfileSub'))}</small></span>${icon('chevron_right')}</a>` : '') +
    `<div id="fr-res"></div><h2 class="sec">${esc(t('recommended'))}</h2><div id="fr-reco">${loadingBox()}</div><h2 class="sec">${esc(t('youFollow'))}</h2><div id="fr-fol">${loadingBox()}</div>`;
  const row = u => `<a class="uprow" href="#/u/${encodeURIComponent(u.cid)}">${avatarHTML(u)}<span class="nm"><b>${esc(u.name)}</b>${u.nlists != null ? `<small>${esc(t('listsN', u.nlists))}</small>` : ''}</span>${followBtn(u)}</a>`;
  let fol = [];
  social('reco').then(j => {
    const reco = (j.items || []).map(u => Object.assign(u, { following: false }));
    reco.forEach(u => S.users[u.cid] = u);
    const box = $('#fr-reco'); if (!box) return;
    box.innerHTML = reco.length ? `<div class="row recos">` + reco.map(u => `<a class="reco" href="#/u/${encodeURIComponent(u.cid)}">${avatarHTML(u, 'rav')}<b>${esc(u.name)}</b><span>${esc(t('followersN', u.followers || 0))}${u.mutual ? ' · ' + esc(t('mutualN', u.mutual)) : ''}</span>${followBtn(u)}</a>`).join('') + `</div>` : `<div class="note">${esc(t('noReco'))}</div>`;
    bindFollow(box, reco);
  }).catch(() => { const box = $('#fr-reco'); if (box) box.innerHTML = ''; });
  try { fol = ((await social('following')).items || []).map(u => Object.assign(u, { following: true })); } catch (e) {}
  if (curView !== 'friends') return;
  fol.forEach(u => S.users[u.cid] = u);
  $('#fr-fol').innerHTML = fol.length ? fol.map(row).join('') : `<div class="note">${esc(t('followNobody'))}</div>`;
  bindFollow($('#fr-fol'), fol);
  let qt = 0, res = [];
  bindFollow($('#fr-res'), res);
  $('#fr-q').oninput = e => {
    clearTimeout(qt); const q = e.target.value.trim();
    if (q.length < 2) { $('#fr-res').innerHTML = ''; return; }
    qt = setTimeout(() => social('search', null, q).then(j => {
      res.length = 0; (j.items || []).forEach(u => { u.following = fol.some(f => f.cid === u.cid); S.users[u.cid] = u; res.push(u); });
      $('#fr-res').innerHTML = res.length ? res.map(row).join('') : `<div class="note">${esc(t('nobodyFound'))}</div>`;
    }).catch(() => {}), 300);
  };
}
// accueil : les listes des personnes suivies
function homeFriendsBlock() {
  return `<h2 class="sec hs">${esc(t('friendLists'))}<a class="seeall" href="#/friends">${esc(t('friendsTitle'))}</a></h2><div class="row" id="h-fl"><div class="card sk"></div><div class="card sk"></div></div>`;
}
async function fillHomeFriends() {
  const box = $('#h-fl'); if (!box) return;
  let items = memGet('flists', 'v1', 10 * 60e3);
  if (!items) { try { items = (await social('flists')).items || []; if (!DEMO) memSet('flists', 'v1', items, 2); } catch (e) { items = []; } }
  if (!$('#h-fl')) return;
  if (!items.length) { box.innerHTML = `<a class="card fcta" href="#/friends"><span class="fci">${icon('group_add')}</span><b>${esc(t('findFriends'))}</b><span>${esc(t('findFriendsSub'))}</span></a>`; return; }
  box.innerHTML = items.map(x => { const p = x.list; S.plMeta[p.id] = S.plMeta[p.id] || { id: p.id, name: p.name, th: p.th, count: p.count, chName: t('listOf', (x.name || '').split(' ')[0]), own: false, shared: true };
    return `<a class="card flc" href="#/pl/${encodeURIComponent(p.id)}"><img loading="lazy" src="${esc(p.th)}" alt=""><span class="fbadge">${avatarHTML(x, 'fav')}</span><b>${esc(p.name)}</b><span>${esc(x.name)}</span></a>`; }).join('');
}
// publier mes listes pour ceux qui me suivent (une fois toutes les 12 h, si le réglage est activé)
// une liste créée ou un titre ajouté : vos amis le voient presque tout de suite (envoi groupé 20 s après le dernier changement)
function publishSoon() { LS.del('pubAt'); clearTimeout(publishSoon.t); publishSoon.t = setTimeout(publishLists, 20000); }
async function publishLists() {
  if (DEMO || !S.server || LS.get('shareLists', true) === false) return;
  if (Date.now() - LS.get('pubAt', 0) < 3600e3) return;
  // vos listes YouTube et vos listes importées dans Mixo ; les listes privées ne sont jamais montrées
  const imps = myListIds().filter(id => /^MX/.test(id)).map(id => Object.assign({ id, own: true }, S.plMeta[id] || {}, { name: (S.plMeta[id] || {}).name || myListMeta(id).name }));
  const mine = (S.playlists || []).filter(p => p.own).concat(imps).filter(p => !isPrivList(p.id)).slice(0, 25);
  const lists = [];
  for (const p of mine) {
    try { const it = await loadItems(p.id); if (it && it.length) lists.push({ id: p.id, name: p.name, th: p.th, items: it.slice(0, 200).map(x => ({ vid: x.vid, title: x.title, artist: x.artist, th: x.th, dur: x.dur || 0 })) }); }
    catch (e) { if (e.message === 'quota' || e.message === 'auth') return; }
    await new Promise(r => setTimeout(r, 150));
  }
  try { await social('publish', { lists, by: ((S.me && S.me.name) || '').split(' ')[0] }); LS.set('pubAt', Date.now()); } catch (e) {}
}

// réglages des listes : visibles par mes amis / utilisées par Mon Flow (un toucher = changer)
function listFlagsSheet(key, title, sub, onIcon, offIcon, after) {
  const ls = (S.playlists || []).filter(p => p.own);
  const draw = () => sheet(`<h4>${esc(title)}</h4><div class="sub">${esc(sub)}</div>` + (ls.length ? ls.map(p => { const off = !!LS.get(key, {})[p.id];
    const cov = listCover(p.id); return `<button class="opt" data-id="${esc(p.id)}">${cov ? `<img class="lthumb" src="${esc(cov)}" alt="">` : icon('queue_music')}<span class="lb">${esc(p.name)}</span>${icon(off ? offIcon : onIcon)}<span class="sw${off ? '' : ' on'}"></span></button>`; }).join('') : `<div class="note">${esc(t('noLists'))}</div>`),
    e => { const b = e.target.closest('[data-id]'); if (!b) return; const id = b.dataset.id, off = !LS.get(key, {})[id]; setListFlag(key, id, off);
      const sw = b.querySelector('.sw'); if (sw) sw.classList.toggle('on', !off); const ic = b.querySelectorAll('.ms'); if (ic.length) ic[ic.length - 1].textContent = off ? offIcon : onIcon; if (after) after(); });
  draw();
}
function flowListsSheet() { listFlagsSheet('flowOff', t('flowLists'), t('flowListsSub'), 'all_inclusive', 'block'); }
function privListsSheet() { listFlagsSheet('plPriv', t('friendLists'), t('friendListsSub'), 'group', 'lock', () => { LS.del('pubAt'); clearTimeout(privListsSheet.t); privListsSheet.t = setTimeout(publishLists, 1500); }); }

// « Reconnaître » : l'appli Android ouvre Shazam (ou la recherche de chanson du téléphone) ;
// le résultat revient par Partager → Mixo, et Mixo propose Écouter / Ajouter à une liste / J'aime
const canRecognize = () => true; // partout : appli Android (Shazam + Partager), sinon Shazam + « Coller la chanson »
const appRecognize = () => IN_APP && !!(window.MixoApp && typeof window.MixoApp.recognize === 'function');
function recognizeSong() {
  if (appRecognize()) {
    let how = ''; try { how = window.MixoApp.recognize(); } catch (e) {}
    if (how === 'none') return toast(t('recNone'));
    return toast(t('recHint'));
  }
  // navigateur (iPhone, Android…) : on ouvre Shazam, la personne copie le résultat, puis le colle ici
  const shz = isIOS ? 'shazam://' : 'intent://#Intent;package=com.shazam.android;end';
  sheet(`<h4>${esc(t('recBtn'))}</h4><div class="sub">${esc(t('recWebSub'))}</div>` +
    `<a class="opt" href="${shz}" id="rec-open">${icon('graphic_eq')}<span class="lb">${esc(t('recOpen'))}<small>${esc(t('recOpenSub'))}</small></span></a>` +
    `<button class="opt" id="rec-paste">${icon('content_paste')}<span class="lb">${esc(t('recPaste'))}<small>${esc(t('recPasteSub'))}</small></span></button>` +
    `<div class="sfield rec-f"><input id="rec-txt" type="text" placeholder="${esc(t('recType'))}" autocomplete="off"><button type="button" id="rec-go">${icon('arrow_forward')}</button></div>`);
  const go = txt => { txt = String(txt || '').trim(); if (!txt) return toast(t('recEmpty')); closeSheet(true); setTimeout(() => openShared(txt), 150); };
  $('#rec-paste').onclick = async () => { try { go(await navigator.clipboard.readText()); } catch (e) { $('#rec-txt').focus(); toast(t('recPasteHere')); } };
  $('#rec-go').onclick = () => go($('#rec-txt').value);
  $('#rec-txt').onkeydown = e => { if (e.key === 'Enter') go(e.target.value); };
}
// texte partagé (Shazam, Google, Samsung…) → titre et artiste
function parseShared(txt) {
  // seulement un lien Shazam copié : le titre est dans l'adresse (…/song/123/kiss-me-more-feat-sza)
  const only = String(txt || '').trim(), sl = only.match(/^https?:\/\/(?:www\.)?shazam\.com\/(?:[a-z-]+\/)?(?:song|track)\/\d+\/([a-z0-9-]+)\S*$/i);
  if (sl) return { title: decodeURIComponent(sl[1]).replace(/-/g, ' ').trim(), artist: '' };
  let s0 = String(txt || '').replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').trim();
  const m = s0.match(/(?:discover|découvrir|decouvrir|descubrir|entdecken|scoprire|לגלות|найти)\s+(.+?)\s+(?:by|de|par|von|di|של|от)\s+(.+?)[.!]?\s*$/i)
    || s0.match(/^(.+?)\s+[—–-]\s+(.+?)$/);
  if (m) return { title: m[1].replace(/^["«“]|["»”]$/g, '').trim(), artist: m[2].replace(/[.!]+$/, '').trim() };
  s0 = s0.replace(/^(?:j'ai|i|ich|he)\b.*?(?:shazam|découvert|discovered)[^:]*:?\s*/i, '').replace(/\b(?:shazam|via google|avec google)\b/gi, '').trim();
  return { title: s0, artist: '' };
}
async function openShared(txt) {
  const q = parseShared(txt); if (!q.title) return;
  sheet(`<h4>${esc(t('recFound'))}</h4><div class="sub">${esc(q.title + (q.artist ? ' · ' + q.artist : ''))}</div><div id="rec-box">${loadingBox()}</div>`);
  let tr = null;
  try {
    const sr = await yt('search', { part: 'snippet', type: 'video', videoCategoryId: '10', maxResults: 5, q: (q.artist ? q.artist + ' ' : '') + q.title });
    const p = (sr.items || []).find(x => / - Topic$/.test(x.snippet.channelTitle || '')) || (sr.items || [])[0];
    if (p) tr = mkTrack(p.id.videoId, decodeHTML(p.snippet.title), p.snippet.channelTitle, thumb(p.snippet), { ch: p.snippet.channelId });
  } catch (e) {}
  const box = $('#rec-box'); if (!box) return;
  if (!tr) { box.innerHTML = `<div class="note">${esc(t('recNotFound'))}</div>`; return; }
  if (q.artist && tr.artist && norm(tr.artist) !== norm(q.artist) && / - Topic$/.test(tr.chName)) tr.artist = q.artist;
  box.innerHTML = `<div class="recc"><img src="${esc(tr.th)}" alt=""><div><b>${esc(tr.title)}</b><span>${esc(tr.artist)}</span></div></div>` +
    `<button class="opt" data-k="play">${icon('play_arrow', 1)}<span class="lb">${esc(t('recPlay'))}</span></button>` +
    `<button class="opt" data-k="add">${icon('playlist_add')}<span class="lb">${esc(t('recAdd'))}</span></button>` +
    `<button class="opt" data-k="like">${icon('favorite')}<span class="lb">${esc(t('recLike'))}</span></button>`;
  box.onclick = e => {
    const b = e.target.closest('[data-k]'); if (!b) return;
    if (b.dataset.k === 'play') { closeSheet(); playList([tr], 0, { type: 'rec', name: t('recFound') }); }
    else if (b.dataset.k === 'add') { closeSheet(true); addToSheet(tr); }
    else { toggleLike(tr); b.querySelector('.ms').classList.add('f'); b.querySelector('.ms').style.color = 'var(--ac)'; }
  };
}
window.appShared = txt => { try { if (S.me || LS.get('me', null)) openShared(txt); else LS.set('pendingShare', txt); } catch (e) {} };

/* ---------- Nouveautés ---------- */
// styles (les listes sont calculées par le serveur une fois par jour, pour tout le monde)
const STYLES = [['pop', '#C2416B'], ['rap', '#5B4BC4'], ['fr', '#2E5E8E'], ['he', '#2E7A6A'], ['ru', '#8E3E3E'], ['rnb', '#7A3E8E'], ['electro', '#2E6E9E'], ['latino', '#B4572B'], ['afro', '#8E6A1E'], ['rock', '#4A4A55'], ['orient', '#8E4A2E'], ['soul', '#6B5A2E']];
const follows = () => LS.get('follows', []);
const isFollowed = ch => follows().some(f => f.ch === ch);
function toggleFollow(a) {
  let f = follows();
  if (f.some(x => x.ch === a.ch)) { f = f.filter(x => x.ch !== a.ch); toast(t('unfollowed', a.name)); }
  else { f.unshift({ ch: a.ch, name: a.name, th: a.th || '' }); toast(t('followed', a.name)); }
  LS.set('follows', f.slice(0, 60)); LS.del('m.newA');
}
function newAgo(ms) {
  const d = Math.floor((Date.now() - ms) / 864e5);
  return d <= 0 ? t('today') : d === 1 ? t('yesterday') : d < 14 ? t('daysAgo', d) : t('weeksAgo', Math.round(d / 7));
}
// nouveautés de vos artistes : la liste « uploads » de chaque chaîne (1 point par artiste), gardée 12 h
async function newFromArtists(force) {
  if (!force) { const c = memGet('newA', 'v1', 12 * 3600e3); if (c && c.length) return c; }
  const seen = new Set(), chans = [];
  follows().forEach(f => { if (f.ch && !seen.has(f.ch)) { seen.add(f.ch); chans.push({ ch: f.ch, name: f.name, fol: true }); } });
  topArtists(14).forEach(a => { const ch = a.tr && a.tr.ch; if (ch && /^UC/.test(ch) && !seen.has(ch)) { seen.add(ch); chans.push({ ch, name: a.artist }); } });
  // nouveau téléphone ou nouvelle appli (rien d'écouté ici encore) : les artistes de vos titres likés et de vos listes YouTube
  if (chans.length < 24) {
    const cnt = new Map(), nm = {};
    [].concat((S.liked || []).slice(0, 300), ...(S.playlists || []).map(p => (S.items[p.id] || []).slice(0, 150))).forEach(x => {
      if (x && x.ch && /^UC/.test(x.ch) && !seen.has(x.ch)) { cnt.set(x.ch, (cnt.get(x.ch) || 0) + 1); nm[x.ch] = nm[x.ch] || x.chName || x.artist; }
    });
    [...cnt.entries()].sort((a, b) => b[1] - a[1]).slice(0, 24 - chans.length).forEach(([ch]) => { seen.add(ch); chans.push({ ch, name: nm[ch] }); });
  }
  const list = chans.slice(0, 24), since = Date.now() - 75 * 864e5, found = [];
  for (let k = 0; k < list.length; k += 6) {
    await Promise.all(list.slice(k, k + 6).map(c => yt('playlistItems', { part: 'snippet,contentDetails', playlistId: 'UU' + c.ch.slice(2), maxResults: 6 }).then(j => {
      (j.items || []).forEach(x => {
        const pub = Date.parse(x.contentDetails.videoPublishedAt || x.snippet.publishedAt) || 0;
        if (pub >= since && x.snippet.title !== 'Private video' && x.snippet.title !== 'Deleted video') found.push({ vid: x.contentDetails.videoId, pub, name: c.name });
      });
    }).catch(e => { if (e.message === 'quota') throw e; })));
  }
  const det = found.length ? await detailsOf([...new Set(found.map(x => x.vid))].slice(0, 100)) : [];
  const pubOf = new Map(found.map(x => [x.vid, x.pub]));
  const keys = new Set(), out = [];
  det.map(x => Object.assign(x, { added: pubOf.get(x.vid) || 0 }))
    .filter(x => x.dur >= 60 && x.dur <= 660 && !isLive(x) && !isBanned(x))
    .sort((a, b) => b.added - a.added)
    .forEach(x => { const k = dupKey(x); if (!keys.has(k)) { keys.add(k); out.push(x); } });
  const res = out.slice(0, 40);
  if (res.length) memSet('newA', 'v1', res, 2); // une liste vide n'est jamais gardée
  return res;
}
// nouveautés par style (mémoire partagée du serveur ; on lui passe le jeton pour qu'il rafraîchisse si besoin)
async function newByStyle(k) {
  const c = memGet('newS', k, 3 * 3600e3); if (c) return c;
  if (DEMO) return demoNew(k);
  const hd = S.token && !searchPaused() ? { Authorization: 'Bearer ' + S.token } : {};
  const r = await fetch('/api/new?style=' + encodeURIComponent(k), { credentials: 'same-origin', headers: hd });
  const j = await r.json().catch(() => ({}));
  const list = (j.items || []).map((x, i) => mkTrack(x.vid, x.title, x.chName, x.th, { added: Date.parse(x.pub) || 0, pos: i, ch: x.ch, dur: x.dur }))
    .filter(x => !isLive(x) && !isBanned(x));
  if (list.length) memSet('newS', k, list, 20);
  return list;
}
function demoNew(k) { const p = pool().slice(0, 8); return p.map((x, i) => Object.assign({}, x, { added: Date.now() - i * 2.3 * 864e5 })); }
function newRows(list, box, from) {
  box.innerHTML = list.length ? list.map((x, i) => trackRow(Object.assign({}, x, { artist: x.artist + ' · ' + newAgo(x.added) }), i)).join('') : `<div class="note">${esc(t('newNone'))}</div>`;
  bindRows(box, list, from);
}
async function vNew(tab) {
  tab = tab || 'artists';
  const v = $('#view');
  const name = tab === 'artists' ? t('newArtists') : t('st_' + tab);
  v.innerHTML = topBar(t('newTitle'), '<span></span>') +
    `<div class="chips" id="nw-tabs"><a class="chip${tab === 'artists' ? ' on' : ''}" href="#/new/artists">${icon('person')}${esc(t('newArtists'))}</a>` +
    STYLES.map(([k]) => `<a class="chip${tab === k ? ' on' : ''}" href="#/new/${k}">${esc(t('st_' + k))}</a>`).join('') + `</div>` +
    `<div class="nwhead"><div><h2>${esc(name)}</h2><span>${esc(tab === 'artists' ? t('newArtistsSub', follows().length) : t('newStyleSub'))}</span></div><button class="btnplay" id="nw-play" hidden>${PLAY_SVG}</button></div>` +
    `<div id="nw-list">${loadingBox()}</div>`;
  const on = $('#nw-tabs .on'); if (on) on.scrollIntoView({ inline: 'center', block: 'nearest' });
  let list = [];
  try { list = tab === 'artists' ? await newFromArtists() : await newByStyle(tab); }
  catch (e) { if (e.message === 'auth') return; }
  if (curView !== 'new') return;
  const from = { type: 'new', name: t('newTitle') + ' · ' + name };
  newRows(list, $('#nw-list'), from);
  if (tab === 'artists' && !list.length) $('#nw-list').innerHTML = `<div class="note">${esc(t('newNoArtists'))}</div>`;
  const pb = $('#nw-play'); if (list.length) { pb.hidden = false; pb.onclick = () => playList(list, 0, from); }
}
// bloc de l'accueil : nouveautés de vos artistes + accès aux styles
function homeNewBlock() {
  return `<h2 class="sec hs">${esc(t('newTitle'))}<a class="seeall" href="#/new/artists">${esc(t('seeAll'))}</a></h2>` +
    `<div class="row" id="h-new"><div class="card sk"></div><div class="card sk"></div><div class="card sk"></div></div>` +
    `<div class="chips home" id="h-styles">${STYLES.map(([k, c]) => `<a class="chip st" href="#/new/${k}" style="--c:${c}">${esc(t('st_' + k))}</a>`).join('')}</div>`;
}
async function fillHomeNew() {
  const box = $('#h-new'); if (!box) return;
  let list = [];
  try { list = await newFromArtists(); } catch (e) {}
  if (!$('#h-new')) return;
  if (!list.length) { box.innerHTML = `<div class="note">${esc(t('newNoArtists'))}</div>`; return; }
  const top = list.slice(0, 15);
  box.innerHTML = top.map((x, i) => `<button class="card nwc" data-i="${i}"><span class="nwb">${esc(newAgo(x.added))}</span><img loading="lazy" src="${esc(x.th)}" alt=""><b>${esc(x.title)}</b><span>${esc(x.artist)}</span></button>`).join('');
  box.onclick = e => { const c = e.target.closest('[data-i]'); if (c) playList(top, +c.dataset.i, { type: 'new', name: t('newTitle') }); };
}

/* ---------- Accueil ---------- */
// Mon Flow : titre qui apparaît lettre par lettre, « Flow » en vert souligné d'un trait dessiné
function flowTitle(txt) {
  let n = 0;
  return String(txt).split(' ').map(w => {
    const hi = /flow|פלואו/i.test(w);
    const letters = [...w].map(c => `<span class="ch" style="--i:${n++}">${esc(c)}</span>`).join('');
    return hi ? `<span class="hw">${letters}<svg class="uline" viewBox="0 0 120 14" preserveAspectRatio="none" aria-hidden="true"><path d="M3 10 C30 3 80 2 117 7"/></svg></span>` : `<span class="w">${letters}</span>`;
  }).join(' ');
}
const flowLive = () => !!(P.playing && P.from && P.from.type === 'flow');
const flowNowText = () => { const tr = P.q[P.i]; return P.from && P.from.type === 'flow' && tr && tr.title ? tr.title + (tr.artist ? ' · ' + tr.artist : '') : ''; };
function updFlowCard() {
  const fc = $('.flow'); if (!fc) return;
  fc.classList.toggle('live', flowLive());
  const p = fc.querySelector('.fsub .ft'); if (p) p.textContent = flowNowText() || t('flowSub');
  const b = $('#flow-go'); if (b) b.innerHTML = flowLive() ? PAUSE_SVG : PLAY_SVG;
}
function vHome() {
  const hr = new Date().getHours();
  const greet = hr < 12 ? t('morning') : hr < 18 ? t('afternoon') : t('evening');
  let h = topBar() + `<div class="greet">${esc(greet)}</div>`;
  const fm = LS.get('flowMode', 'mid'), fa = topArtists(3);
  h += `<div class="flow${flowLive() ? ' live' : ''}">` +
    `<svg class="orbit" viewBox="0 0 220 150" aria-hidden="true"><path class="o1" d="M62 30 C120 2 196 4 208 30 C215 46 200 66 178 80 C190 62 194 46 186 36 C170 18 116 18 62 30 Z"/><path class="o2" d="M158 122 C100 148 22 146 10 120 C3 104 18 84 40 70 C28 88 24 104 32 114 C48 132 104 132 158 122 Z"/></svg>` +
    `<div class="ring">${fa.map((a, i) => `<span class="d r${i}"><img src="${esc(a.tr.th)}" alt=""></span>`).join('')}</div>` +
    `<h3 class="ftitle">${flowTitle(t('flow'))}</h3>` +
    `<p class="fsub"><span class="eq5" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span><span class="ft">${esc(flowNowText() || t('flowSub'))}</span></p><div class="fplay"><button class="btnplay" id="flow-go">${PLAY_SVG}</button>` +
    `<div class="seg">${[['known', 'fKnown'], ['mid', 'fMid'], ['new', 'fNew']].map(([k, l]) => `<button data-fm="${k}" class="${k === fm ? 'on' : ''}">${esc(t(l))}</button>`).join('')}</div>` +
    `<button class="flists" id="flow-lists" aria-label="${esc(t('flowLists'))}">${icon('tune')}</button></div></div>`;
  if (isAndroid && !isBrave && !DEMO && !braveOn()) h += `<div class="banner">${icon('bedtime')}<span>${esc(t('notBrave'))}</span></div>`;
  if (S.err && !S.playlists) { $('#view').innerHTML = h + errorBox(); return; }
  const pls = libSorted(LS.get('libSort', 'played'));
  h += `<div class="quick"><a class="q" href="#/pl/LIKED">${likedCover()}<span class="n">${esc(t('liked'))}</span></a>` +
    (S.playlists ? pls.slice(0, 5).map(p => `<a class="q" href="#/pl/${encodeURIComponent(p.id)}"><img src="${esc(p.th)}" alt=""><span class="n">${esc(p.name)}</span></a>`).join('')
      : '<div class="q sk"></div><div class="q sk"></div><div class="q sk"></div>') + `</div>`;
  // appli Android plus ancienne que la dernière publiée : on propose la mise à jour
  if (IN_APP && appOld()) h += `<a class="banner instb" id="h-upd" href="${appUpdHref()}">${icon('system_update')}<span>${esc(t('appUpd'))}</span>${icon('chevron_right')}</a>`;
  if (!DEMO && !IN_APP && inBrowserTab() && (isAndroid || isIOS) && !LS.get('instSeen', false)) h += `<button class="banner instb" id="h-inst">${icon('add_to_home_screen')}<span>${esc(t('instTitle'))}</span>${icon('chevron_right')}</button>`;
  h += homeFriendsBlock() + homeNewBlock();
  // Vos mix du jour (vos artistes) + ambiances
  const tops = topArtists(6);
  if (tops.length) h += `<h2 class="sec">${esc(t('dailyMixes'))}</h2><div class="row" id="h-mix">` + tops.map((a, i) =>
    `<button class="card mixc" data-i="${i}"><span class="mcv"><img loading="lazy" src="${esc(a.tr.th)}" alt=""><span class="mlab"><small>${esc(t('qMix'))}</small><b>${esc(a.artist)}</b></span></span><span>${esc(t('mixWith', a.others.join(', ')) )}</span></button>`).join('') + `</div>`;
  h += `<h2 class="sec">${esc(t('moods'))}</h2><div class="moods" id="h-moods">` + MOODS.map(m =>
    `<button class="mood" data-k="${m[0]}" style="--c:${m[1]}"><b>${esc(t('m_' + m[0]))}</b></button>`).join('') + `</div>`;
  const hist = LS.get('hist', []);
  if (hist.length) {
    h += `<h2 class="sec">${esc(t('recent'))}</h2><div class="row" id="h-hist">` +
      hist.slice(0, 20).map((x, i) => `<button class="card" data-i="${i}"><img loading="lazy" src="${esc(x.th)}" alt=""><b>${esc(x.title)}</b><span>${esc(x.artist)}</span></button>`).join('') + `</div>`;
  }
  if (S.playlists && pls.length) {
    h += `<h2 class="sec hs">${esc(t('yourLists'))}<button id="h-sort">${icon('swap_vert')}</button></h2><div class="row">` +
      pls.map(p => `<a class="card" href="#/pl/${encodeURIComponent(p.id)}"><img loading="lazy" src="${esc(p.th)}" alt=""><b>${esc(p.name)}</b><span>${esc(t('tracks', p.count))}</span></a>`).join('') + `</div>`;
  }
  h += `<button class="fbhome" id="h-fb">${icon('lightbulb')}<span><b>${esc(t('fbTitle'))}</b><small>${esc(t('fbHome'))}</small></span>${icon('chevron_right')}</button>`;
  $('#view').innerHTML = h;
  $('#h-fb').onclick = feedbackSheet;
  const hi = $('#h-inst'); if (hi) hi.onclick = () => { installSheet(); hi.remove(); };
  $('#flow-go').onclick = () => { if (P.from && P.from.type === 'flow' && P.q.length) return toggle(); startFlow(false); };
  const fl = $('#flow-lists'); if (fl) fl.onclick = flowListsSheet;
  $('#view').querySelectorAll('[data-fm]').forEach(b => b.onclick = () => { LS.set('flowMode', b.dataset.fm); $('#view').querySelectorAll('[data-fm]').forEach(x => x.classList.toggle('on', x === b)); });
  const hm = $('#h-mix'); if (hm) hm.onclick = e => { const c = e.target.closest('[data-i]'); if (c) { const a = tops[+c.dataset.i]; startMix(a.tr, false, t('mixName', a.artist)); } };
  $('#h-moods').onclick = e => { const b = e.target.closest('[data-k]'); if (b) openMood(b.dataset.k); };
  const hs = $('#h-sort'); if (hs) hs.onclick = () => libSortSheet(() => {
    // Mon ordre se range dans la Bibliothèque, avec les poignées pour glisser
    if (LS.get('libSort', 'played') === 'custom') afterNav(() => { location.hash = '#/library'; setTimeout(() => toast(t('dragHint')), 400); });
    else route(true);
  });
  const hh = $('#h-hist');
  if (hh) hh.onclick = e => { const c = e.target.closest('.card'); if (c) playList(hist, +c.dataset.i, { type: 'hist', name: t('recent') }); };
  fillHomeNew(); fillHomeFriends();
}

/* ---------- Vos goûts : titres passés, « ne plus proposer », synchronisation ---------- */
var SYNC_KEYS = ['hist', 'plays', 'taste', 'ban', 'sort', 'order', 'plOrder', 'covers', 'libSort', 'flowMode', 'plPriv', 'flowOff', 'plUsed', 'avoidLive', 'lang', 'savedPl', 'searches', 'moods', 'follows', 'musician', 'instr', 'musLists', 'musDefault', 'works'];
var syncApplying = false, syncTimer = 0, syncDirty = false;
function scheduleSync() { syncDirty = true; clearTimeout(syncTimer); syncTimer = setTimeout(pushTaste, 15000); }
function pushTaste() {
  if (DEMO || !S.server || !syncDirty) return;
  syncDirty = false;
  const data = { ts: Date.now() }; SYNC_KEYS.forEach(k => { const v = LS.get(k, null); if (v != null) data[k] = v; });
  if (data.hist) data.hist = data.hist.slice(0, 50);
  try { localStorage.setItem('mixo.syncTs', JSON.stringify(data.ts)); } catch (e) {}
  fetch('/api/taste', { method: 'POST', credentials: 'same-origin', keepalive: true, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ data }) }).catch(() => { syncDirty = true; });
}
addEventListener('pagehide', () => { if (syncDirty) pushTaste(); });
document.addEventListener('visibilitychange', () => { if (document.hidden && syncDirty) pushTaste(); });
async function pullTaste() {
  if (DEMO || !S.server) return;
  let j; try { j = await (await fetch('/api/taste', { credentials: 'same-origin', cache: 'no-store' })).json(); } catch (e) { return; }
  const R = (j && j.data) || {}; if (!R.ts) { syncDirty = true; return pushTaste(); }
  const localTs = LS.get('syncTs', 0), remoteNewer = R.ts > localTs;
  syncApplying = true;
  try {
    // historique : les deux, le plus récent d'abord
    const hm = new Map(); [].concat(R.hist || [], LS.get('hist', [])).forEach(x => { const o = hm.get(x.vid); if (!o || (x.added || 0) > (o.added || 0)) hm.set(x.vid, x); });
    LS.set('hist', [...hm.values()].sort((a, b) => (b.added || 0) - (a.added || 0)).slice(0, 50));
    const pl = Object.assign({}, R.plays || {}); Object.entries(LS.get('plays', {})).forEach(([k, v]) => pl[k] = Math.max(pl[k] || 0, v)); LS.set('plays', pl);
    const tl = LS.get('taste', { v: {}, a: {} }), tr = R.taste || { v: {}, a: {} };
    ['v', 'a'].forEach(z => Object.entries(tr[z] || {}).forEach(([k, v]) => { const o = (tl[z] = tl[z] || {})[k] || [0, 0, 0]; tl[z][k] = [Math.max(o[0], v[0]), Math.max(o[1], v[1]), Math.max(o[2], v[2])]; }));
    LS.set('taste', tl);
    const bl = LS.get('ban', { v: [], a: [] }), br = R.ban || { v: [], a: [] };
    (br.v || []).forEach(x => { if (!bl.v.some(y => y.vid === x.vid)) bl.v.push(x); }); (br.a || []).forEach(x => { if (!bl.a.some(y => y.k === x.k)) bl.a.push(x); });
    LS.set('ban', bl);
    mergeWorks(R.works); // carnet du musicien
    if (remoteNewer) ['sort', 'order', 'plOrder', 'covers', 'libSort', 'flowMode', 'plPriv', 'flowOff', 'avoidLive', 'lang', 'savedPl', 'searches', 'moods', 'follows', 'musician', 'instr', 'musLists', 'musDefault'].forEach(k => { if (R[k] != null) LS.set(k, R[k]); });
  } finally { syncApplying = false; }
  try { localStorage.setItem('mixo.syncTs', JSON.stringify(Math.max(R.ts, localTs))); } catch (e) {}
  if (remoteNewer && R.lang && R.lang !== S.lang && I18N[R.lang]) { S.lang = R.lang; applyLang(); }
  syncDirty = true; scheduleSync(); route(true);
}
// 1) titres passés / écoutés jusqu'au bout : [passés, entiers, dernière fois]
function noteListen(o) {
  if (!o || !o.tr || !o.dur || o.dur < 40) return;
  const frac = o.max / o.dur, skipped = o.max < 30 && frac < 0.4, full = frac >= 0.8;
  if (!skipped && !full) return;
  const tl = LS.get('taste', { v: {}, a: {} }); tl.v = tl.v || {}; tl.a = tl.a || {};
  const bump = (z, k) => { const x = tl[z][k] || [0, 0, 0]; if (skipped) x[0]++; else x[1]++; x[2] = Date.now(); tl[z][k] = x; };
  bump('v', o.tr.vid); if (o.tr.artist) bump('a', norm(o.tr.artist));
  const keys = Object.keys(tl.v); if (keys.length > 800) keys.sort((a, b) => tl.v[a][2] - tl.v[b][2]).slice(0, keys.length - 800).forEach(k => delete tl.v[k]);
  LS.set('taste', tl);
}
const tasteOf = tr => { const tl = LS.get('taste', { v: {}, a: {} }); return { v: (tl.v || {})[tr.vid] || [0, 0, 0], a: (tl.a || {})[norm(tr.artist || '')] || [0, 0, 0] }; };
// 2) « Ne plus me proposer »
const banList = () => LS.get('ban', { v: [], a: [] });
const isBanned = tr => { const b = banList(); return !!tr && (b.v.some(x => x.vid === tr.vid) || b.a.some(x => x.k === norm(tr.artist || ''))); };
function ban(kind, tr) {
  const b = banList();
  if (kind === 'v' && !b.v.some(x => x.vid === tr.vid)) b.v.push({ vid: tr.vid, title: tr.title, artist: tr.artist });
  if (kind === 'a' && !b.a.some(x => x.k === norm(tr.artist))) b.a.push({ k: norm(tr.artist), name: tr.artist });
  LS.set('ban', b); toast(t(kind === 'v' ? 'bannedT' : 'bannedA'));
  const cur = P.q[P.i]; if (cur && isBanned(cur) && autoCtx()) next();
}
// 3) poids des écoutes récentes (moitié de poids après ~10 jours)
const recency = ts => ts ? Math.exp(-(Date.now() - ts) / (14 * 864e5)) : 0.3;

/* ---------- Mon Flow, mix du jour, ambiances ---------- */
// vos artistes : ce que vous écoutez dans Mixo (historique) + vos J'aime
function topArtists(n) {
  const score = new Map(), plays = LS.get('plays', {});
  const add = (tr, w) => { if (!tr || !tr.artist) return; const k = norm(tr.artist); const o = score.get(k) || { artist: tr.artist, tr, s: 0, titles: [] }; o.s += w; if (o.titles.length < 3 && !o.titles.includes(tr.title)) o.titles.push(tr.title); score.set(k, o); };
  LS.get('hist', []).forEach(tr => add(tr, (2 + Math.min(plays[tr.vid] || 0, 10)) * (0.4 + recency(tr.added))));
  (S.liked || []).slice(0, 300).forEach((tr, i) => add(tr, 1.2 - i * 0.003));
  const tl = LS.get('taste', { v: {}, a: {} });
  score.forEach((o, k) => { const x = (tl.a || {})[k]; if (x) o.s += 0.4 * x[1] - 1 * x[0]; });
  const bannedA = new Set(banList().a.map(x => x.k));
  const list = [...score.entries()].filter(([k, o]) => !bannedA.has(k) && o.s > 0).map(([, o]) => o).sort((a, b) => b.s - a.s).slice(0, n);
  return list.map(o => Object.assign(o, { others: list.filter(x => x !== o).slice(0, 2).map(x => x.artist) }));
}
// listes cachées à mes amis (privées) et listes que Mon Flow n'utilise pas (cours, podcasts…)
const isPrivList = id => !!LS.get('plPriv', {})[id];
const flowOffList = id => !!LS.get('flowOff', {})[id];
function setListFlag(key, id, on) { const m = LS.get(key, {}); if (on) m[id] = 1; else delete m[id]; LS.set(key, m); }
// titres des listes sorties de Mon Flow (même pas encore ouvertes : la mémoire du téléphone en garde la liste)
function flowOffVids() {
  const off = Object.keys(LS.get('flowOff', {})); if (!off.length) return null;
  const ix = getIdx(), v = new Set();
  off.forEach(id => { (S.items[id] || []).forEach(x => x.vid && v.add(x.vid)); ((ix[id] || {}).v || []).forEach(x => x && x.length === 11 && v.add(x)); });
  return v;
}
function pool() {
  const seen = new Set(), out = [];
  const off = flowOffVids(), liked = S.likedSet || new Set();
  const myIds = new Set(myListIds()); // vos listes seulement (pas les albums ou listes d'amis ouverts)
  [].concat(S.liked || [], ...Object.entries(S.items).filter(([id]) => myIds.has(id) && !flowOffList(id)).map(([, l]) => l), LS.get('hist', [])).forEach(x => {
    if (!x || !x.vid || seen.has(x.vid) || isBanned(x)) return;
    if (off && off.has(x.vid) && !liked.has(x.vid)) return; // liste sortie de Mon Flow
    const tv = tasteOf(x).v; if (tv[0] >= 3 && tv[0] > tv[1] * 2) return; // trop souvent passé
    seen.add(x.vid); out.push(x);
  });
  return out;
}
// Mon Flow : Connu = vos titres mélangés ; Équilibré = mix de votre titre le plus écouté ; Nouveau = mix d'un titre au hasard
// Mon Flow varié : plusieurs artistes à la fois, jamais deux fois le même d'affilée, sans lives ni titres passés.
// Les découvertes viennent des mix YouTube de 3 de vos titres (3 artistes différents), lus par un petit lecteur caché sans son.
let HP = null, hpReady = null;
function helperPlayer() {
  if (hpReady) return hpReady;
  hpReady = new Promise((res, rej) => {
    if (!window.YT || !YT.Player) return rej(new Error('noyt'));
    const d = document.createElement('div'); d.id = 'ythelp';
    d.style.cssText = 'position:fixed;width:2px;height:2px;left:-20px;top:-20px;opacity:0;pointer-events:none';
    document.body.appendChild(d);
    HP = new YT.Player('ythelp', { width: 2, height: 2, playerVars: { autoplay: 0, mute: 1, controls: 0 }, events: { onReady: () => res(HP) } });
    setTimeout(() => rej(new Error('timeout')), 8000);
  });
  hpReady.catch(() => { hpReady = null; });
  return hpReady;
}
async function mixIds(vid) {
  const hp = await helperPlayer();
  let before = ''; try { before = (hp.getPlaylist() || []).join(); } catch (e) {}
  hp.cuePlaylist({ list: 'RD' + vid, listType: 'playlist', index: 0 });
  for (let k = 0; k < 20; k++) {
    await new Promise(r => setTimeout(r, 300));
    let ids = []; try { ids = hp.getPlaylist() || []; } catch (e) {}
    if (ids.length && ids.join() !== before) return ids;
  }
  return [];
}
async function detailsOf(ids) {
  const out = [];
  for (let k = 0; k < ids.length; k += 50) {
    const j = await yt('videos', { part: 'snippet,contentDetails,status', id: ids.slice(k, k + 50).join(',') });
    (j.items || []).filter(x => !(x.status && x.status.embeddable === false)).forEach(x => out.push(mkTrack(x.id, x.snippet.title, x.snippet.channelTitle, thumb(x.snippet), { added: 0, pos: 0, ch: x.snippet.channelId, dur: iso(x.contentDetails.duration) })));
  }
  return out;
}
const okForFlow = x => x && x.vid && !isBanned(x) && !(avoidLive() && isLive(x)) && !(x.dur && (x.dur > 600 || x.dur < 60)) && (() => { const tv = tasteOf(x).v; return !(tv[0] >= 3 && tv[0] > tv[1] * 2); })();
// assemble une série : alterne les sources, pas deux fois le même artiste à moins de 4 titres, 3 fois maximum
function diverse(sources, ratio, max) {
  const out = [], seen = new Set(), count = new Map(), recent = [];
  const take = src => {
    for (let k = 0; k < src.length; k++) {
      const x = src[k], a = norm(x.artist || x.vid);
      if (seen.has(x.vid) || recent.includes(a) || (count.get(a) || 0) >= 3) continue;
      src.splice(k, 1); seen.add(x.vid); count.set(a, (count.get(a) || 0) + 1);
      recent.push(a); if (recent.length > 4) recent.shift(); out.push(x); return true;
    }
    return false;
  };
  let guard = 0;
  while (out.length < max && guard++ < max * 4) {
    let moved = false;
    for (let s = 0; s < sources.length; s++) for (let r = 0; r < ratio[s]; r++) moved = take(sources[s]) || moved;
    if (!moved) break;
  }
  return out;
}
let flowBusy = false;
async function startFlow(again, append) {
  const mode = LS.get('flowMode', 'mid'), all = pool(), name = t('flow');
  if (!all.length) return toast(t('flowEmpty'));
  const last = again && P.q[P.i];
  const plays = LS.get('plays', {}), hAdded = new Map(LS.get('hist', []).map(x => [x.vid, x.added]));
  const val = x => { const tv = tasteOf(x).v; return ((plays[x.vid] || 0) + 2 * tv[1] - 3 * tv[0] + (S.likedSet.has(x.vid) ? 1.5 : 0)) * (0.3 + recency(hAdded.get(x.vid))) + Math.random() * 0.8; };
  const known = all.filter(x => okForFlow(x) && (!last || x.vid !== last.vid));
  if (mode === 'known' || DEMO || !P.ready) {
    const list = diverse([shuffleArr(known.slice())], [1], 60);
    if (append) return appendQueue(list);
    return playList(list.length ? list : shuffleArr(known.slice()), 0, { type: 'flow', name });
  }
  if (flowBusy) return; flowBusy = true;
  if (!again) toast(t('flowPrep'));
  try {
    // 3 titres de départ, de 3 artistes différents
    const tops = new Set(topArtists(6).map(a => norm(a.artist)));
    const cand = mode === 'mid' ? known.slice().sort((a, b) => val(b) - val(a)) : shuffleArr(known.filter(x => !tops.has(norm(x.artist))).concat(known.slice(0, 5)));
    const seeds = [], used = new Set();
    for (const x of cand) { const a = norm(x.artist); if (!used.has(a)) { used.add(a); seeds.push(x); } if (seeds.length >= 3) break; }
    let ids = [];
    for (const sd of seeds) { try { ids = ids.concat(await mixIds(sd.vid)); } catch (e) { break; } }
    const knownSet = new Set(all.map(x => x.vid));
    const disc = ids.length ? (await detailsOf([...new Set(ids)].filter(id => !knownSet.has(id)).slice(0, 150))).filter(okForFlow) : [];
    const knownPart = known.slice().sort((a, b) => val(b) - val(a)).slice(0, 80);
    const list = mode === 'mid' ? diverse([shuffleArr(knownPart), shuffleArr(disc)], [1, 1], 40) : diverse([shuffleArr(disc), shuffleArr(knownPart)], [3, 1], 40);
    if (append) appendQueue(list.length ? list : shuffleArr(known.slice()));
    else playList(list.length ? list : shuffleArr(known.slice()), 0, { type: 'flow', name });
  } catch (e) {
    if (e.message !== 'auth' && e.message !== 'quota') { const l = diverse([shuffleArr(known.slice())], [1], 60); if (append) appendQueue(l); else playList(l, 0, { type: 'flow', name }); }
  } finally { flowBusy = false; }
}
// Mon Flow ne s'arrête jamais : arrivé au bout, une nouvelle série variée
function flowAgain() { startFlow(true); }
// La suite est préparée AVANT la fin : appli en fond, le téléphone ralentit Mixo au moment où un titre se termine,
// donc le lecteur YouTube doit déjà avoir les titres suivants pour enchaîner tout seul.
function appendQueue(list) {
  const have = new Set(P.q.map(x => x.vid)), add = (list || []).filter(x => x && x.vid && !have.has(x.vid) && have.add(x.vid));
  if (!add.length) return;
  add.forEach(x => { x.cont = 1; }); // suite automatique : ne fait pas partie de la liste choisie
  P.q = P.q.concat(add); P.orig = (P.orig || []).concat(add);
  // ajouté au lecteur seulement si la fin du paquet est proche (évite de recharger le lecteur pour rien)
  if (kOf(P.i) >= P.clen - 3) growChunk();
  updateNow();
}
async function mixNext(seed) {
  const ids = await mixIds(seed.vid); if (!ids.length) return [];
  const have = new Set(P.q.map(x => x.vid));
  const det = await detailsOf(ids.filter(id => !have.has(id)));
  const keys = new Set(P.q.map(dupKey));
  return det.filter(x => { const k = dupKey(x); if (keys.has(k) || isBanned(x) || (avoidLive() && isLive(x)) || (x.dur && (x.dur > 900 || x.dur < 60))) return false; keys.add(k); return true; });
}
// point de départ de la suite : le titre qui a lancé le mix, sinon un titre de la liste de la personne
function seedTrack() {
  const b = (P.base || []).filter(x => x.vid);
  // mix : les 12 premiers titres du mix (les plus proches du titre de départ) ; liste : ses 50 premiers
  if (b.length) return b[Math.floor(Math.random() * Math.min(b.length, P.mix ? 12 : 50))];
  if (P.mix && P.mix.first && P.mix.first.vid) return P.mix.first;
  let j = P.q.length - 1; while (j >= 0 && !(P.q[j] && P.q[j].vid)) j--;
  return j >= 0 ? P.q[j] : null;
}
// suite « dans l'esprit de la liste » : on part de plusieurs titres de la liste (ceux que la personne écoute en entier
// ou aime d'abord, jamais ceux qu'elle passe), on croise leurs mix YouTube et on garde ce qui ressemble le plus
// à la liste (mêmes artistes) et à ses goûts. Recalculé à chaque paquet : la suite s'adapte à ce qu'elle écoute.
const artKey = x => norm(String((x && x.artist) || '').split(/,| feat\.? | ft\.? | & | x | et /i)[0]);
async function listNext(n = 25) {
  const base = (P.base || []).filter(x => x && x.vid && !x.cont && !isDead(x.vid));
  if (!base.length) { const sd = seedTrack(); return sd ? (await mixNext(sd)).slice(0, n) : []; }
  const listA = new Map(); base.forEach(x => { const a = artKey(x); listA.set(a, (listA.get(a) || 0) + 1); });
  const liked = v => !!(S.likedSet && S.likedSet.has(v));
  const recent = new Set(P.q.slice(Math.max(0, P.i - 10), P.i + 1).map(x => x && x.vid));
  const seedScore = x => { const tt = tasteOf(x); return (liked(x.vid) ? 3 : 0) + tt.v[1] * 2 + tt.a[1] * .5 - tt.v[0] * 3 - tt.a[0] + (recent.has(x.vid) ? 2.5 : 0) + Math.random() * 2; };
  // titres de la suite déjà écoutés en entier : ils comptent aussi (la suite suit ce qui plaît)
  const extra = P.q.slice(0, P.i + 1).filter(x => x && x.cont && x.vid && tasteOf(x).v[1] > 0 && !tasteOf(x).v[0]);
  const pool = base.concat(extra).map(x => [seedScore(x), x]).sort((a, b) => b[0] - a[0]).map(y => y[1]);
  const seeds = [], sa = new Set();
  for (const x of pool) { if (seeds.length >= 3) break; const a = artKey(x); if (sa.has(a)) continue; sa.add(a); seeds.push(x); }
  const cand = new Map();
  for (const sd of seeds) {
    let l = []; try { l = await mixNext(sd); } catch (e) {}
    l.slice(0, 30).forEach((x, r) => { const c = cand.get(x.vid) || { x, h: 0, r: 99 }; c.h++; c.r = Math.min(c.r, r); cand.set(x.vid, c); });
  }
  // page artiste : la suite reste sur le même artiste tant qu'il y a des titres de lui
  if (P.from && P.from.type === 'artist') {
    const ak0 = artKey(base[0] || {}), same = [...cand.values()].filter(c => artKey(c.x) === ak0);
    if (same.length >= 3) { cand.clear(); same.forEach(c => cand.set(c.x.vid, c)); }
  }
  const ranked = [...cand.values()].filter(c => { const ta = tasteOf(c.x); return !isDead(c.x.vid) && !isBanned(c.x) && !(ta.v[0] >= 2 && !ta.v[1]) && !(ta.a[0] >= 3 && ta.a[0] > ta.a[1] * 2); }).map(c => {
    const a = artKey(c.x), tt = tasteOf(c.x);
    const s = c.h * 2 - c.r * .1 + (listA.has(a) ? 4 + Math.min(3, listA.get(a) * .3) : 0) + tt.a[1] * .7 - tt.a[0] * 2 - tt.v[0] * 4 + (liked(c.x.vid) ? 2 : 0) + Math.random() * .8;
    return [s, c.x];
  }).sort((a, b) => b[0] - a[0]);
  // pas plus de 2 titres du même artiste par paquet
  const per = new Map(), out = [];
  for (const [, x] of ranked) { const a = artKey(x), k = per.get(a) || 0; if (k >= 2) continue; per.set(a, k + 1); out.push(x); if (out.length >= n) break; }
  dg('suite', seeds.map(x => x.vid).join(',') + ' -> ' + out.length);
  return out;
}
function prepareAhead() {
  if (!P.ready || P.cued || !P.q.length || (P.q[P.i] || {}).wk) return;
  // longue liste : le lecteur ne connaît qu'une partie des titres, on avance la fenêtre avant d'en atteindre le bout
  const k = kOf(P.i);
  if (k >= 0 && k >= P.clen - 3 && qAt(P.clen - 1) < P.q.length - 1) growChunk();
  // fin de la liste proche : on ajoute la suite (Mon Flow, répéter, ou titres du même style)
  // préparé tôt (dès qu'il reste moins de 80 titres), de préférence quand l'appli est ouverte
  if (P.q.length - P.i > (P.aheadFor ? 12 : 80) || P.aheadFor === P.q.length) return;
  P.aheadFor = P.q.length;
  if (P.from && P.from.type === 'flow') return startFlow(true, true);
  if (P.rep === 'all' && !P.mix) return appendQueue(P.orig.map(x => Object.assign({}, x)));
  listNext().then(l => { if (l.length >= 3) appendQueue(l); }).catch(() => {});
}
// Ambiances : une liste YouTube choisie par thème (gardée 7 jours sur le téléphone)
const MOODS = [['calme', '#3E6E8E'], ['shabbat', '#7A6A2E'], ['blues', '#2F4A7A'], ['fete', '#A0306A'], ['sport', '#B4462B'], ['jazz', '#7A5A2E'], ['rock', '#5A5A62'], ['soul', '#6B3E8E'], ['y80', '#2E7A6A'], ['y90', '#8E6A2E'], ['y2000', '#3E5A8E'], ['fr', '#2E5E8E'], ['he', '#2E6E5A'], ['orient', '#8E4A2E']];
const MOODQ = { calme: 'chill relaxing music playlist', shabbat: 'שירי שבת פלייליסט', blues: 'best blues songs playlist', fete: 'party hits playlist', sport: 'workout music playlist', jazz: 'jazz classics playlist', rock: 'classic rock hits playlist', soul: 'rnb soul classics playlist', y80: '80s greatest hits playlist', y90: '90s greatest hits playlist', y2000: '2000s hits playlist', fr: 'chanson française classiques playlist', he: 'שירים ישראליים להיטים פלייליסט', orient: 'musique orientale playlist' };
// l'identifiant de la liste YouTube d'une ambiance (gardé 7 jours sur le téléphone)
async function moodListId(k) {
  const cache = LS.get('moods', {}), c = cache[k];
  if (c && Date.now() - c.ts < 7 * 864e5) return c.id;
  const sr = await yt('search', { part: 'snippet', type: 'playlist', maxResults: 5, q: MOODQ[k] });
  const p = (sr.items || [])[0]; if (!p) return null;
  S.plMeta[p.id.playlistId] = { id: p.id.playlistId, name: t('m_' + k), th: thumb(p.snippet), count: 0, chName: p.snippet.channelTitle, own: false };
  cache[k] = { id: p.id.playlistId, ts: Date.now() }; LS.set('moods', cache); return p.id.playlistId;
}
async function openMood(k) {
  const cache = LS.get('moods', {}), c = cache[k];
  if (c && Date.now() - c.ts < 7 * 864e5) { location.hash = '#/pl/' + encodeURIComponent(c.id); return; }
  toast(t('loading'));
  try {
    const sr = await yt('search', { part: 'snippet', type: 'playlist', maxResults: 5, q: MOODQ[k] });
    const p = (sr.items || [])[0];
    if (!p) return toast(t('noResult'));
    const id = p.id.playlistId;
    S.plMeta[id] = { id, name: t('m_' + k), th: thumb(p.snippet), count: 0, chName: p.snippet.channelTitle, own: false };
    cache[k] = { id, ts: Date.now() }; LS.set('moods', cache);
    location.hash = '#/pl/' + encodeURIComponent(id);
  } catch (e) { if (e.message !== 'auth' && e.message !== 'quota') toast(t('errLoad')); }
}

/* ---------- Bibliothèque ---------- */
function libSorted(k) {
  const pls = allPls();
  const coll = new Intl.Collator(S.lang, { sensitivity: 'base', numeric: true });
  const played = LS.get('plPlayed', {});
  if (k === 'played') pls.sort((a, b) => (played[b.id] || 0) - (played[a.id] || 0) || a.pos - b.pos);
  else if (k === 'az') pls.sort((a, b) => coll.compare(a.name, b.name));
  else if (k === 'count') pls.sort((a, b) => b.count - a.count);
  else if (k === 'custom') {
    // Mon ordre : les listes rangées à la main ; une nouvelle liste arrive en haut
    const o = LS.get('plOrder', []); const ix = new Map(o.map((id, i) => [id, i]));
    pls.sort((a, b) => (ix.has(a.id) ? ix.get(a.id) : -1000 + a.pos) - (ix.has(b.id) ? ix.get(b.id) : -1000 + b.pos));
  }
  else pls.sort((a, b) => a.pos - b.pos);
  return pls;
}
const LIBSORTS = [['played', 'schedule', 'l_played'], ['az', 'sort_by_alpha', 'l_az'], ['count', 'format_list_numbered', 'l_count'], ['custom', 'drag_indicator', 's_custom'], ['yt', 'smart_display', 's_yt']];
function libSortSheet(after) {
  const k = LS.get('libSort', 'played');
  sheet(`<h4>${esc(t('libSort'))}</h4>` + LIBSORTS.map(([key, ic, l]) =>
    `<button class="opt${key === k ? ' on' : ''}" data-k="${key}">${icon(ic)}<span class="lb">${esc(t(l))}${key === 'custom' ? `<small>${esc(t('plCustomSub'))}</small>` : ''}</span>${key === k ? icon('check') : ''}</button>`).join(''),
    e => { const b = e.target.closest('[data-k]'); if (b) { LS.set('libSort', b.dataset.k); closeSheet(); after(); } });
}
// beat-step-list-theme-cycle : les noms montent d'un cran à chaque temps, la pastille du centre attrape le nom
// et prend une nouvelle couleur + une nouvelle police ; le fond du bloc change au même instant.
const BSL_THEMES = [
  { pill: '#ADF505', ink: '#0B0B0E', bg: '#15170C', font: '700 22px Rubik, sans-serif', up: false },
  { pill: '#FF8A3D', ink: '#2A0F05', bg: '#2A1220', font: '700 22px "Arial Rounded MT Bold", "Nunito", Rubik, sans-serif', up: false },
  { pill: '#9D8CFF', ink: '#160F3A', bg: '#141236', font: 'italic 600 23px Georgia, "Times New Roman", serif', up: false },
  { pill: '#5EE6B5', ink: '#062A22', bg: '#0C2626', font: '800 20px Rubik, sans-serif', up: true },
  { pill: '#FFD23F', ink: '#1A1A33', bg: '#121A33', font: '700 22px Rubik, sans-serif', up: false }
];
function bslHTML(items) {
  const rows = items.map(p => `<div class="bsr">${esc(p.name)}</div>`).join('');
  return `<div class="bsl" id="bsl"><div class="bsl-vp"><div class="bsl-list">${rows}</div>` +
    `<a class="bsl-pill" id="bsl-pill"><div class="bsl-lens">${rows}</div></a></div>` +
    `<div class="bsl-dots"><i class="on"></i><i></i></div></div>`;
}
function mountBSL(items0) {
  const box = $('#bsl'); if (!box) return;
  // 2 roulettes : mes listes, et en glissant vers le côté, des ambiances proposées (pas dans mes listes)
  const pages = [items0, MOODS.map(m => ({ id: 'mood:' + m[0], name: t('m_' + m[0]) }))];
  let page = 0, items = pages[0];
  const ROW = 44, list = box.querySelector('.bsl-list'), lens = box.querySelector('.bsl-lens'), pill = $('#bsl-pill');
  const vpH = box.querySelector('.bsl-vp').clientHeight, center = vpH / 2 - ROW / 2;
  const meas = document.createElement('span'); meas.style.cssText = 'position:absolute;visibility:hidden;white-space:nowrap'; document.body.appendChild(meas);
  let i = 0, beat = 0, paused = false;
  let rows = [...list.children];
  const dots = box.querySelectorAll('.bsl-dots i');
  const switchPage = dir => {
    page = (page + dir + 2) % 2; items = pages[page];
    const html = items.map(p => `<div class="bsr">${esc(p.name)}</div>`).join('');
    list.innerHTML = html; lens.innerHTML = html; rows = [...list.children];
    dots.forEach((d, k) => d.classList.toggle('on', k === page));
    box.classList.remove('slide-l', 'slide-r'); void box.offsetWidth; box.classList.add(dir > 0 ? 'slide-l' : 'slide-r');
    i = 0; beat++; set(0, true);
  };
  // effet roulette : les lignes s'inclinent et pâlissent en s'éloignant du centre
  const wheel = pos => rows.forEach((r, j) => { const d = j - pos, a = Math.min(Math.abs(d), 4); r.style.transform = `perspective(400px) rotateX(${Math.max(-70, Math.min(70, -d * 22))}deg) scale(${1 - a * 0.07})`; r.style.opacity = String(Math.max(0, 1 - a * 0.28)); });
  const set = (k, instant) => {
    const th = BSL_THEMES[beat % BSL_THEMES.length];
    const y = center - k * ROW;
    [list, lens].forEach(el => { el.style.transition = instant ? 'none' : ''; });
    list.style.transform = `translateY(${y}px)`;
    lens.style.transform = `translateY(${y - center}px)`;
    lens.style.font = th.font; lens.style.color = th.ink; lens.style.textTransform = th.up ? 'uppercase' : 'none';
    meas.style.font = th.font; meas.style.textTransform = th.up ? 'uppercase' : 'none'; meas.textContent = items[k].name;
    pill.style.width = Math.min(box.clientWidth - 32, meas.offsetWidth + 40) + 'px';
    pill.style.background = th.pill; box.style.background = th.bg;
    box.style.setProperty('--fade', th.bg);
    pill.href = '#/pl/' + encodeURIComponent(items[k].id);
    pill.classList.remove('hit'); void pill.offsetWidth; if (!instant) pill.classList.add('hit');
    wheel(k);
  };
  set(0, true);
  // 5 temps rapides (0,6 s) pour lancer le rythme, puis un temps toutes les 2,4 s
  const tick = () => {
    if (!box.isConnected) { meas.remove(); return; }
    if (!paused && !document.hidden) { i = (i + 1) % items.length; beat++; set(i); }
    setTimeout(tick, beat < 5 ? 600 : 2400);
  };
  setTimeout(tick, 900);
  // choisir une liste : faire défiler au doigt (avec élan, comme une roue), ou toucher une ligne
  const vp = box.querySelector('.bsl-vp');
  let drag = null, swiped = 0;
  const place = pos => { const y = center - pos * ROW; [list, lens].forEach(el => { el.style.transition = 'none'; }); list.style.transform = `translateY(${y}px)`; lens.style.transform = `translateY(${y - center}px)`; wheel(pos); };
  vp.addEventListener('pointerdown', e => { paused = true; drag = { x0: e.clientX, y0: e.clientY, i0: i, last: e.clientY, t: performance.now(), v: 0, moved: false }; try { vp.setPointerCapture(e.pointerId); } catch (er) {} });
  vp.addEventListener('pointermove', e => {
    if (!drag) return; const now = performance.now(), dy = e.clientY - drag.y0, dx = e.clientX - drag.x0;
    if (!drag.moved && !drag.side && Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.3) drag.side = true;
    if (drag.side) return;
    if (Math.abs(dy) > 6) drag.moved = true;
    drag.v = (e.clientY - drag.last) / Math.max(1, now - drag.t); drag.last = e.clientY; drag.t = now;
    if (drag.moved) place(Math.max(-0.4, Math.min(items.length - 0.6, drag.i0 - dy / ROW)));
  });
  const endDrag = e => {
    if (!drag) return; const d = drag; drag = null;
    // glisser sur le côté : on passe d'une roulette à l'autre
    if (d.side) { const dx = e.clientX - d.x0; swiped = Date.now(); if (Math.abs(dx) > 40) switchPage(dx < 0 ? 1 : -1); return; }
    if (!d.moved) return;
    swiped = Date.now();
    // élan : un geste rapide fait défiler plusieurs listes
    const pos = d.i0 - (e.clientY - d.y0) / ROW - d.v * 6;
    i = Math.max(0, Math.min(items.length - 1, Math.round(pos))); beat++; set(i);
  };
  vp.addEventListener('pointerup', endDrag); vp.addEventListener('pointercancel', endDrag);
  vp.addEventListener('click', e => {
    if (Date.now() - swiped < 400) { e.preventDefault(); return; }
    e.preventDefault();
    const r = vp.getBoundingClientRect(), off = Math.round((e.clientY - r.top - vpH / 2) / ROW);
    if (off) { i = Math.max(0, Math.min(items.length - 1, i + off)); beat++; set(i); } else playPicked();
  });
  // toucher la liste du centre : elle démarre tout de suite
  pill.onclick = e => e.preventDefault();
  const playPicked = async () => {
    const it = items[i]; toast(t('loading'));
    try {
      let id = it.id;
      if (/^mood:/.test(id)) { id = await moodListId(id.slice(5)); if (!id) return toast(t('noResult')); }
      const L = await loadItems(id); if (L && L.length) playList(L, 0, { type: 'pl', id, name: it.name }); else toast(t('noResult'));
    }
    catch (er) { if (er.message === 'quota') toast(t('limitMsg')); else if (er.message !== 'auth') toast(t('errLoad')); }
  };
}
function vLibrary() {
  const k = LS.get('libSort', 'played');
  const lab = (LIBSORTS.find(x => x[0] === k) || LIBSORTS[0])[2];
  const bslItems = S.playlists ? [{ id: 'LIKED', name: t('liked') }].concat(libSorted(k).slice(0, 19)) : [];
  let h = topBar(t('library'), `<button class="ibtn" id="lib-add">${icon('add')}</button>`) + (bslItems.length >= 3 ? bslHTML(bslItems) : '') +
    `<div class="lib-sort"><button id="lib-sort">${icon('swap_vert')}${esc(t(lab))}</button></div>` +
    `<a class="li" href="#/pl/LIKED">${likedCover()}<div class="t"><b>${esc(t('liked'))}</b><span>${icon('push_pin', 1).replace('class="ms f"', 'class="ms f pin"')}${esc(t('list'))}${S.liked ? ' · ' + esc(t('tracks', S.liked.length)) : ''}</span></div></a>`;
  // mes artistes : ceux que je suis, puis ceux que j'écoute le plus
  const fol = follows(), folK = new Set(fol.map(a => norm(a.name)));
  const tops = topArtists(12).filter(a => !folK.has(norm(a.artist))).slice(0, Math.max(0, 12 - fol.length));
  if (fol.length || tops.length) h += `<h2 class="sec hs">${esc(t('myArtists'))}</h2><div class="row lib-art" id="lib-art">` +
    fol.map(a => `<a class="card round" href="#/artist/${encodeURIComponent(a.ch)}/${encodeURIComponent(a.name)}"><img loading="lazy" src="${esc(a.th)}" alt=""><b>${esc(a.name)}</b><span>${esc(t('following'))}</span></a>`).join('') +
    tops.map((a, i) => `<button class="card round" data-ta="${i}"><img loading="lazy" src="${esc(a.tr.th)}" alt=""><b>${esc(a.artist)}</b><span>${esc(t('artistL'))}</span></button>`).join('') + `</div>`;
  // listes de musicien (backing tracks, tutos, cours…) : toujours à portée de main
  h += `<button class="musq lib${isMusician() ? ' on' : ''}" id="lib-musq">${icon('music_note')}<span>${esc(t('musQuick'))}</span><span class="sw${isMusician() ? ' on' : ''}"></span></button>`;
  if (isMusician()) {
    const ML = LS.get('musLists', {});
    h += bookCard();
    h += `<div class="chips musl">` + ['backing', 'tuto', 'lesson', 'karaoke', 'sheet'].map(m => {
      const e = ML[m] || {}, p = e.id && (S.playlists || []).find(x => x.id === e.id);
      return `<button class="chip${p ? '' : ' off'}" data-musl="${m}">${icon(MUS_ICON[m] || 'queue_music')}<span>${esc(e.name || t('musList_' + m))}</span>${p ? `<small>${p.count || 0}</small>` : ''}</button>`;
    }).join('') + `</div>`;
  }
  if (S.err && !S.playlists) h += errorBox();
  else if (!S.playlists) h += loadingBox();
  else {
    const L = libSorted(k);
    h += `<div id="lib-rows">` + L.map(p => `<a class="li" data-id="${esc(p.id)}" href="#/pl/${encodeURIComponent(p.id)}"><img loading="lazy" src="${esc(p.th)}" alt=""><div class="t"><b>${esc(p.name)}</b><span>${esc(t(p.own ? 'list' : 'savedList'))} · ${esc(t('tracks', realCount(p)))}</span></div>${k === 'custom' ? `<span class="ibtn drag">${icon('drag_indicator')}</span>` : ''}</a>`).join('') + `</div>`;
    if (!L.length) h += `<div class="soon">${icon('info')}<span>${esc(t(S.noChannel ? 'noChannel' : 'noPl'))}</span></div>`;
    h += `<a class="li" href="#/import"><span class="lk addc imp">${icon('download')}</span><div class="t"><b>${esc(t('impTitle'))}</b><span>${esc(t('impSub'))}</span></div></a>`;
    h += `<button class="li" id="lib-new"><span class="lk addc">${icon('add')}</span><div class="t"><b>${esc(t('newList'))}</b></div></button>` +
      `<button class="li" id="lib-link"><span class="lk addc">${icon('link')}</span><div class="t"><b>${esc(t('addByLink'))}</b><span>${esc(t('addByLinkSub'))}</span></div></button>`;
  }
  $('#view').innerHTML = h;
  $('#view').querySelectorAll('[data-musl]').forEach(b => b.onclick = () => openMusList(b.dataset.musl));
  const lmq = $('#lib-musq'); if (lmq) lmq.onclick = () => { const on = !isMusician(); LS.set('musician', on); musDefDone = false; if (!on) LS.set('searchMode', 'music'); toast(t(on ? 'musOnT' : 'musOffT')); route(true); };
  const la = $('#lib-art'); if (la) la.onclick = e => { const b = e.target.closest('[data-ta]'); if (b) goArtist(tops[+b.dataset.ta].tr); };
  if (bslItems.length >= 3) mountBSL(bslItems);
  $('#lib-add').onclick = addMenu;
  const ln = $('#lib-new'); if (ln) ln.onclick = () => newListSheet();
  const ll = $('#lib-link'); if (ll) ll.onclick = linkSheet;
  $('#lib-sort').onclick = () => libSortSheet(vLibrary);
  const lr = $('#lib-rows'); if (lr && k === 'custom') bindPlDrag(lr);
}

// glisser les listes dans la bibliothèque (Mon ordre)
function bindPlDrag(box) {
  box.querySelectorAll('.drag').forEach(hd => {
    hd.onclick = e => { e.preventDefault(); e.stopPropagation(); };
    hd.onpointerdown = e => {
      e.preventDefault();
      const row = hd.closest('.li'); row.classList.add('dragging');
      const pid = e.pointerId; let lastY = e.clientY, raf = 0;
      const scroller = () => { if (lastY < 90) scrollBy(0, -10); else if (lastY > innerHeight - 220) scrollBy(0, 10); raf = requestAnimationFrame(scroller); };
      raf = requestAnimationFrame(scroller);
      const move = ev => {
        if (ev.pointerId !== pid) return; ev.preventDefault(); lastY = ev.clientY;
        const others = [...box.querySelectorAll('.li')].filter(r => r !== row);
        const target = others.find(r => { const b = r.getBoundingClientRect(); return ev.clientY < b.top + b.height / 2; });
        if (target) { if (target.previousElementSibling !== row) box.insertBefore(row, target); }
        else if (box.lastElementChild !== row) box.appendChild(row);
      };
      const end = ev => {
        if (ev.pointerId !== pid) return;
        removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
        cancelAnimationFrame(raf); row.classList.remove('dragging');
        LS.set('plOrder', [...box.querySelectorAll('.li')].map(r => r.dataset.id));
        toast(t('dragDone'));
      };
      addEventListener('pointermove', move, { passive: false });
      addEventListener('pointerup', end); addEventListener('pointercancel', end);
    };
  });
}

/* ---------- Une liste ---------- */
function plInfo(id) {
  if (id === 'LIKED') return { id, name: t('liked'), th: '', liked: true, own: true };
  return allPls().find(p => p.id === id) || S.plMeta[id] || { id, name: '', th: '', own: false, unknown: true };
}
function metaText(id, list) {
  const tot = list.reduce((s, x) => s + (x.dur || 0), 0);
  let m = t('tracks', list.length);
  if (tot && list.every(x => x.dur !== undefined)) m += ' · ' + t('hours', Math.floor(tot / 3600), Math.floor(tot % 3600 / 60));
  return m;
}
async function vPlaylist(id) {
  let info = plInfo(id);
  const v = $('#view');
  if (info.unknown) { v.innerHTML = loadingBox(); try { await plMeta(id); } catch (e) {} info = plInfo(id); }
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
    if (curView !== 'pl' || decodeURIComponent((location.hash.split('?')[0].split('/')[2] || '')) !== id) return;
  }
  const all = id === 'LIKED' ? S.liked : S.items[id];
  const k = getSort(id);
  const kl = k === 'custom' ? 's_custom' : k === 'yt' ? 's_yt' : 's_' + k;
  const av = S.me && S.me.av ? `<img src="${esc(S.me.av)}" alt="">` : '';
  let h = head(cover) +
    shareMsgHTML() + importBarHTML(id) + `<div class="pinfo"><h1>${esc(info.name)}</h1><div class="own">${info.own ? av + esc(t('yourList')) : esc(info.chName || t('savedList'))}</div><div class="meta" id="pl-meta" data-id="${esc(id)}">${esc(metaText(id, all))}</div></div>` +
    `<div class="pact"><button class="ibtn" id="pg-share" aria-label="partager">${icon('ios_share')}</button>` +
    (/^MX/.test(id) && info.owner && !(S.me && info.owner === S.me.id) ? `<button class="follow sm${LS.get('lfollows', []).includes(id) ? ' on' : ''}" id="pl-lfol">${esc(LS.get('lfollows', []).includes(id) ? t('following') : t('followList'))}</button>` : '') +
    (!info.own ? `<button class="ibtn${savedPls().some(p => p.id === id) ? ' on' : ''}" id="pl-save">${icon(savedPls().some(p => p.id === id) ? 'library_add_check' : 'library_add')}</button>` : '') + `<span class="sp"></span>` +
    `<button class="ibtn${P.shuf && P.from && P.from.id === id ? ' on' : ''}" id="pl-shuf" data-id="${esc(id)}" aria-label="aléatoire">${icon('shuffle')}</button><button class="btnplay" id="pl-play">${PLAY_SVG}</button></div>` +
    `<div class="sortbar"><button class="sortbtn" id="pl-sort">${icon(k === 'custom' ? 'drag_indicator' : 'swap_vert')}<span class="l">${esc(t(kl))}</span></button>` +
    `<label class="findin">${icon('search')}<input id="pl-find" type="search" placeholder="${esc(t('findIn'))}" autocomplete="off"></label></div>` +
    `<div id="pl-rows"></div>` +
    (S.hidden[id] ? `<div class="note">${esc(t('hidden', S.hidden[id]))}</div>` : '') +
    `<div id="pl-dups"></div></div>`;
  v.innerHTML = h;
  tint(info);
  const from = { type: 'pl', id, name: info.name };
  // doublons : même vidéo, ou même titre du même artiste ; on garde le premier ajouté
  const dup = findDupes(all);
  let shown = sortList(id, all).filter(x => !dup.has(x));
  const rows = $('#pl-rows');
  const draw = (q) => {
    const qq = norm(q);
    shown = sortList(id, all).filter(x => !dup.has(x));
    if (qq) shown = shown.filter(x => norm(x.title + ' ' + x.artist).includes(qq));
    const drag = k === 'custom' && !qq;
    rows.innerHTML = shown.length ? shown.map((x, i) => trackRow(x, i, { drag })).join('') : `<div class="center">${esc(all.length ? t('noResult') : t('empty'))}</div>`;
    bindRows(rows, shown, from);
    if (drag) bindDrag(rows, id, () => shown);
  };
  draw('');
  $('#pl-find').oninput = e => draw(e.target.value);
  if (dup.size) {
    const own = (info.own && id !== 'LIKED') || (S.plMeta[id] || {}).mineImp || LS.get('myImp', []).includes(id);
    $('#pl-dups').innerHTML = `<div class="note dupn">${esc(t('dupHidden', dup.size))}${own ? ` <button id="dup-rm">${esc(t('dupRemove'))}</button>` : ''}</div>`;
    const b = $('#dup-rm'); if (b) b.onclick = () => removeDupes(id, info.name, [...dup]);
  }
  $('#pl-play').onclick = () => playList(shown, 0, from);
  // aléatoire : s'allume ; si cette liste joue déjà, on bascule le mélange sans couper le titre en cours
  $('#pl-shuf').onclick = () => {
    if (P.from && P.from.id === id && P.q.length) toggleShuffle();
    else playList(shown, Math.floor(Math.random() * shown.length), from, true);
    paintPageShuf();
  };
  $('#pl-sort').onclick = () => sortSheet(id, info.name);
  $('#pl-more').onclick = () => sheet(`<h4>${esc(info.name)}</h4>` +
    (all.length ? `<button class="opt" data-k="addall">${icon('playlist_add')}<span class="lb">${esc(t('addAll'))}<small>${esc(t('tracks', all.length))}</small></span></button>` : '') +
    (id !== 'LIKED' && !/^MX/.test(id) ? `<button class="opt" data-k="yt">${icon('smart_display')}<span class="lb">${esc(t('openYT'))}</span></button>` : '') +
    `<button class="opt" data-k="sort">${icon('swap_vert')}<span class="lb">${esc(t('sortTitle'))}</span></button>` +
    (info.own && id !== 'LIKED' && !/^MX/.test(id) ? `<button class="opt" data-k="priv">${icon(isPrivList(id) ? 'lock' : 'group')}<span class="lb">${esc(t('listFriends'))}<small>${esc(t(isPrivList(id) ? 'listPrivSub' : 'listPubSub'))}</small></span><span class="sw${isPrivList(id) ? '' : ' on'}"></span></button>` : '') +
    (findDupes(all).size && ((info.own && id !== 'LIKED') || (S.plMeta[id] || {}).mineImp || LS.get('myImp', []).includes(id)) ? `<button class="opt" data-k="dups">${icon('delete_sweep')}<span class="lb">${esc(t('dupRemove'))}<small>${esc(t('dupHidden', findDupes(all).size))}</small></span></button>` : '') +
    (id !== 'LIKED' ? `<button class="opt" data-k="flow">${icon('all_inclusive')}<span class="lb">${esc(t('listInFlow'))}<small>${esc(t(flowOffList(id) ? 'listFlowOffSub' : 'listFlowOnSub'))}</small></span><span class="sw${flowOffList(id) ? '' : ' on'}"></span></button>` : '') +
    (LS.get('covers', {})[id] ? `<button class="opt" data-k="uncover">${icon('hide_image')}<span class="lb">${esc(t('resetCover'))}</span></button>` : ''),
    e => {
      const b = e.target.closest('[data-k]'); if (!b) return; closeSheet();
      if (b.dataset.k === 'addall') afterNav(() => addAllSheet(all, info.name, id));
      else if (b.dataset.k === 'yt') window.open('https://www.youtube.com/playlist?list=' + id, '_blank');
      else if (b.dataset.k === 'dups') afterNav(() => removeDupes(id, info.name, [...findDupes(all)]));
      else if (b.dataset.k === 'priv') { const p = !isPrivList(id); setListFlag('plPriv', id, p); toast(t(p ? 'listNowPriv' : 'listNowPub')); LS.del('pubAt'); publishLists(); }
      else if (b.dataset.k === 'flow') { const off = !flowOffList(id); setListFlag('flowOff', id, off); toast(t(off ? 'listFlowOffT' : 'listFlowOnT')); }
      else if (b.dataset.k === 'uncover') { const c = LS.get('covers', {}); delete c[id]; LS.set('covers', c); route(true); }
      else sortSheet(id, info.name);
    });
  if ((all || []).some(x => !x.vid && !x.nomatch)) matchImported(id);
  const lf = $('#pl-lfol'); if (lf) lf.onclick = () => {
    const L = LS.get('lfollows', []), on = !L.includes(id);
    LS.set('lfollows', on ? L.concat(id) : L.filter(x => x !== id));
    // suivre = aussi garder la liste dans la Bibliothèque
    const sv = LS.get('savedPl', []); if (on && !sv.some(p => p.id === id)) { sv.unshift({ id, name: info.name, th: info.th || (all[0] && all[0].th) || '', count: all.length, chName: info.chName || '' }); LS.set('savedPl', sv); }
    lf.classList.toggle('on', on); lf.textContent = on ? t('following') : t('followList');
    toast(on ? t('listFollowed') : t('listUnfollowed'));
    social('lfollow', { id, owner: info.owner, on }).catch(() => {});
  };
  const sv = $('#pl-save'); if (sv) sv.onclick = () => { toggleSaved(Object.assign({}, info, { count: all.length, th: info.th || (all[0] && all[0].th) })); route(true); };
  const sh = $('#pg-share'); if (sh) sh.onclick = () => sendSheet({ title: info.name, id, th: info.th || (all[0] && all[0].th), list: all, snapshot: (info.own || id === 'LIKED') && !/^MX/.test(id) });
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
const WANTS_LIVE = /\b(live|concert|unplugged|en direct|cover|reprise|karaok[eé]|sped up|slowed|nightcore|8d|festival|session|tiny desk|tour)\b|הופעה|קונצרט|קאבר|концерт|лайв|кавер|караоке/i;
const WANTS_REMIX = /\b(remix|rmx|edit|mashup|mash-up|extended|club|bootleg|phonk|bass boosted|lofi|lo-fi|techno|house|version)\b|רמיקס|ремикс/i;
const chBase = t => norm(String(t || '').replace(/ - Topic$/i, '').replace(/VEVO$/i, '').replace(/\b(official|officiel)\b/ig, ''));
// Mode Musicien : backing tracks, tutos, cours, karaoké, partitions — la recherche ajoute les bons mots toute seule
const MUS_MODES = ['music', 'backing', 'tuto', 'lesson', 'karaoke', 'sheet'];
const INSTR = ['guitar', 'bass', 'piano', 'drums', 'vocals', 'violin', 'sax', 'oud', 'darbuka'];
const INSTR_EN = { guitar: 'guitar', bass: 'bass', piano: 'piano', drums: 'drum', vocals: 'vocal', violin: 'violin', sax: 'saxophone', oud: 'oud', darbuka: 'darbuka' };
const INSTR_LOC = {
  fr: { guitar: 'guitare', bass: 'basse', piano: 'piano', drums: 'batterie', vocals: 'chant', violin: 'violon', sax: 'saxophone', oud: 'oud', darbuka: 'darbouka' },
  he: { guitar: 'גיטרה', bass: 'בס', piano: 'פסנתר', drums: 'תופים', vocals: 'שירה', violin: 'כינור', sax: 'סקסופון', oud: 'עוד', darbuka: 'דרבוקה' },
  ru: { guitar: 'гитара', bass: 'бас', piano: 'пианино', drums: 'барабаны', vocals: 'вокал', violin: 'скрипка', sax: 'саксофон', oud: 'уд', darbuka: 'дарбука' }
};
const MUS_WORDS = { fr: { tuto: 'tuto', lesson: 'cours' }, he: { tuto: 'מדריך', lesson: 'שיעור' }, ru: { tuto: 'разбор', lesson: 'урок' } };
const isMusician = () => !!LS.get('musician', false);
const curInstr = () => { const l = LS.get('instr', []); const c = LS.get('instrCur', ''); return l.includes(c) ? c : (l[0] || ''); };
function musQuery(s, mode) {
  const ins = curInstr(), en = INSTR_EN[ins] || '', loc = (INSTR_LOC[S.lang] || INSTR_LOC.fr)[ins] || '', w = MUS_WORDS[S.lang] || MUS_WORDS.fr;
  if (mode === 'backing') return ins === 'vocals' ? `${s} karaoke instrumental` : `${s} ${en} backing track`.replace(/\s+/g, ' ');
  if (mode === 'tuto') return `${s} ${w.tuto} ${loc}`.trim();
  if (mode === 'lesson') return `${s} ${w.lesson} ${loc}`.trim();
  if (mode === 'karaoke') return `${s} karaoke`;
  if (mode === 'sheet') return ins === 'vocals' ? `${s} lyrics chords` : /guitar|bass|oud/.test(ins) ? `${s} ${en} tabs` : `${s} ${en || 'piano'} sheet music`;
  return s;
}
async function searchMus(q, mode, page) {
  const j = await yt('search', Object.assign({ part: 'snippet', type: 'video', maxResults: 50, q, pageToken: page || undefined }, /tuto|lesson/.test(mode) ? { relevanceLanguage: S.lang } : {}));
  const ids = (j.items || []).map(x => x.id.videoId).filter(Boolean), info = {};
  try { if (ids.length) { const d = await yt('videos', { part: 'contentDetails,status', id: ids.join(',') }); (d.items || []).forEach(x => info[x.id] = { dur: iso(x.contentDetails.duration), emb: !(x.status && x.status.embeddable === false) }); } } catch (e) { if (e.message === 'quota') throw e; }
  const tracks = (j.items || []).filter(x => x.id.videoId && (!info[x.id.videoId] || info[x.id.videoId].emb))
    .map((x, i) => { const tr = mkTrack(x.id.videoId, decodeHTML(x.snippet.title), x.snippet.channelTitle, thumb(x.snippet), { added: 0, pos: i, ch: x.snippet.channelId, dur: (info[x.id.videoId] || {}).dur }); tr.title = decodeHTML(x.snippet.title); tr.artist = x.snippet.channelTitle.replace(/ - Topic$/, ''); return tr; });
  return { tracks, best: null, artists: [], albums: [], pls: [], next: j.nextPageToken || null };
}
const MUS_ICON = { backing: 'piano', tuto: 'school', lesson: 'menu_book', karaoke: 'mic', sheet: 'library_music' };
// ouvrir une liste de musicien ; pas encore créée : on explique comment la remplir
function openMusList(m) {
  const e = LS.get('musLists', {})[m] || {}, p = e.id && (S.playlists || []).find(x => x.id === e.id);
  if (p) { location.hash = '#/pl/' + encodeURIComponent(p.id); return; }
  musDefDone = true; LS.set('searchMode', m); toast(t('musEmpty', e.name || t('musList_' + m))); location.hash = '#/search';
}
// le « + » rapide : dans la playlist de ce type (créée au premier ajout, nommée par le musicien)
async function musAdd(mode, tr) {
  const L = LS.get('musLists', {}), e = L[mode] || { name: t('musList_' + mode) };
  let p = e.id && (S.playlists || []).find(x => x.id === e.id);
  if (!p) {
    try {
      const j = await yt('playlists', { part: 'snippet,status' }, { method: 'POST', body: { snippet: { title: e.name }, status: { privacyStatus: 'private' } } });
      p = { id: j.id, name: e.name, th: tr.th, count: 0, pos: -1, own: true };
      (S.playlists = S.playlists || []).unshift(p); S.items[p.id] = []; S.hidden[p.id] = 0;
      L[mode] = { name: e.name, id: j.id }; LS.set('musLists', L);
    } catch (err) { if (err.message !== 'auth' && err.message !== 'quota') toast(t('errLoad')); return; }
  }
  addTo(tr, p);
}
async function searchYT(s, page) {
  const j = await yt('search', { part: 'snippet', type: 'video,channel,playlist', maxResults: 50, q: s, pageToken: page || undefined });
  const its = j.items || [];
  // détails des vidéos (1 point) : catégorie Musique, durée, lecture autorisée hors YouTube
  const ids = its.filter(x => x.id.videoId).map(x => x.id.videoId), info = {};
  try { if (ids.length) { const d = await yt('videos', { part: 'snippet,contentDetails,status', id: ids.join(',') }); (d.items || []).forEach(x => info[x.id] = { cat: x.snippet.categoryId, dur: iso(x.contentDetails.duration), emb: !(x.status && x.status.embeddable === false) }); } } catch (e) { if (e.message === 'quota') throw e; }
  const ns = norm(s), words = ns.split(' ').filter(w => w.length > 1);
  let tracks = its.filter(x => x.id.videoId && (!info[x.id.videoId] || info[x.id.videoId].emb)).map((x, i) => {
    const inf = info[x.id.videoId] || {};
    const tr = mkTrack(x.id.videoId, decodeHTML(x.snippet.title), x.snippet.channelTitle, thumb(x.snippet), { added: 0, pos: i, ch: x.snippet.channelId, dur: inf.dur, cat: inf.cat });
    const hay = norm(tr.title + ' ' + tr.artist + ' ' + tr.chName), cb = chBase(tr.chName);
    tr.score = (50 - i) / 25 + (isTopic(tr) ? 3 : 0) + (cb && (ns.includes(cb) || cb === norm(tr.artist)) ? 2 : 0) + (words.every(w => hay.includes(w)) ? 3 : 0) + (inf.cat === '10' ? 1 : 0);
    return tr;
  });
  const music = tracks.filter(x => x.cat === '10');
  if (music.length >= 5) tracks = music;
  if (avoidLive()) { const wl = WANTS_LIVE.test(s), wr = WANTS_REMIX.test(s); tracks = tracks.filter(x => !(isLiveOnly(x) && !wl) && !(isRemix(x) && !wr)); }
  tracks.sort((a, b) => b.score - a.score);
  const keys = new Set(); tracks = tracks.filter(x => { const k = dupKey(x); if (keys.has(k)) return false; keys.add(k); return true; });
  const chans = its.filter(x => x.id.channelId && !x.id.videoId && !x.id.playlistId).map(x => ({ ch: x.id.channelId, name: decodeHTML(x.snippet.channelTitle || x.snippet.title).replace(/ - Topic$/i, ''), th: thumb(x.snippet), topic: / - Topic$/i.test(x.snippet.channelTitle || x.snippet.title || ''), base: chBase(x.snippet.channelTitle || x.snippet.title) }));
  const pls = its.filter(x => x.id.playlistId).map(x => ({ id: x.id.playlistId, name: decodeHTML(x.snippet.title).replace(/^Album\s*[-·:]\s*/i, ''), th: thumb(x.snippet), count: 0, chName: decodeHTML(x.snippet.channelTitle || '').replace(/ - Topic$/i, ''), own: false, album: /^OLAK5uy_/.test(x.id.playlistId) || / - Topic$/i.test(x.snippet.channelTitle || '') }));
  pls.forEach(p => S.plMeta[p.id] = S.plMeta[p.id] || p);
  // meilleur résultat : l'artiste dont le nom est dans la recherche (sa chaîne Topic de préférence, avec ses albums)
  const hits = chans.filter(c => c.base.length >= 2 && (' ' + ns + ' ').includes(' ' + c.base + ' ')).sort((a, b) => b.base.length - a.base.length || b.topic - a.topic);
  let best = hits[0] ? Object.assign({}, hits[0]) : null;
  if (best) { const tp = hits.find(c => c.topic && c.base === best.base); const vis = hits.find(c => !c.topic && c.base === best.base && c.th); if (tp) best.ch = tp.ch; if (vis) best.th = vis.th; best.name = (vis || best).name; }
  // « Titre - Artiste » écrit à l'envers par certaines chaînes : on remet l'artiste à sa place
  const names = new Set(chans.map(c => c.base).concat(best ? [best.base] : []));
  tracks.forEach(x => { if (names.has(norm(x.title)) && !names.has(norm(x.artist))) { const a = x.title; x.title = x.artist; x.artist = a; } });
  if (names.size) { const k2 = new Set(); tracks = tracks.filter(x => { const k = dupKey(x); if (k2.has(k)) return false; k2.add(k); return true; }); }
  return { tracks, best, artists: chans.filter(c => !best || c.base !== best.base).filter((c, i, a) => a.findIndex(d => d.base === c.base) === i).slice(0, 8), albums: pls.filter(p => p.album), pls: pls.filter(p => !p.album).slice(0, 4), next: j.nextPageToken || null };
}
let musDefDone = false; // le type par défaut ne sert qu'à l'ouverture : ensuite, c'est le bouton touché qui compte
function vSearch() {
  const v = $('#view');
  if (!musDefDone && isMusician()) { musDefDone = true; if (!lastSearch.q && LS.get('musDefault', '')) LS.set('searchMode', LS.get('musDefault', '')); }
  const mode0 = isMusician() ? LS.get('searchMode', 'music') : 'music', ins = LS.get('instr', []);
  v.innerHTML = `<form class="sfield" id="s-form">${icon('search')}<input id="s-q" type="search" enterkeyhint="search" autocomplete="off" placeholder="${esc(mode0 !== 'music' ? t('musPh') : t('searchPh'))}" value="${esc(lastSearch.q)}"><button type="button" id="s-x">${icon('close')}</button>${canRecognize() ? `<button type="button" id="s-rec" class="srec" aria-label="${esc(t('recBtn'))}">${icon('graphic_eq')}</button>` : ''}</form>` +
    // interrupteur rapide du mode musicien (sans passer par les Réglages)
    `<button class="musq${isMusician() ? ' on' : ''}" id="s-musq">${icon('music_note')}<span>${esc(t('musQuick'))}</span><span class="sw${isMusician() ? ' on' : ''}"></span></button>` +
    (isMusician() ? `<div class="chips smode" id="s-mode">${MUS_MODES.map(m => `<button class="chip${m === mode0 ? ' on' : ''}" data-m="${m}">${esc(t('mus_' + m))}</button>`).join('')}</div>` +
      (ins.length > 1 && mode0 !== 'music' && mode0 !== 'karaoke' ? `<div class="chips sinstr" id="s-ins">${ins.map(i => `<button class="chip sm${i === curInstr() ? ' on' : ''}" data-i="${i}">${esc(t('ins_' + i))}</button>`).join('')}</div>` : '') : '') +
    `<div id="s-res"></div>`;
  const curMode = () => isMusician() ? LS.get('searchMode', 'music') : 'music';
  $('#s-musq').onclick = () => { const on = !isMusician(); LS.set('musician', on); musDefDone = false; if (!on) LS.set('searchMode', 'music'); toast(t(on ? 'musOnT' : 'musOffT')); route(true); };
  const sm0 = $('#s-mode'); if (sm0) sm0.onclick = e => { const b = e.target.closest('[data-m]'); if (!b) return; LS.set('searchMode', b.dataset.m); const keep = $('#s-q').value; lastSearch = { q: '', yt: null }; vSearch(); $('#s-q').value = keep; if (keep.trim()) $('#s-form').requestSubmit ? $('#s-form').requestSubmit() : $('#s-form').dispatchEvent(new Event('submit')); };
  const si0 = $('#s-ins'); if (si0) si0.onclick = e => { const b = e.target.closest('[data-i]'); if (!b) return; LS.set('instrCur', b.dataset.i); const keep = $('#s-q').value; lastSearch = { q: '', yt: null }; vSearch(); $('#s-q').value = keep; if (keep.trim()) $('#s-form').requestSubmit ? $('#s-form').requestSubmit() : $('#s-form').dispatchEvent(new Event('submit')); };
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
    const searched = lastSearch.q === s && (lastSearch.mode || 'music') === curMode();
    if (!searched) h += `<div id="s-sug">${sugHTML(s, sugCache[norm(s)] || localSug(s))}</div>`;
    if (pls.length || loc.length) {
      h += `<h2 class="sec">${esc(t('inLibrary'))}</h2>` + pls.map(p => `<a class="li" href="#/pl/${encodeURIComponent(p.id)}"><img src="${esc(p.th)}" alt=""><div class="t"><b>${esc(p.name)}</b><span>${esc(t('list'))} · ${esc(t('tracks', p.count))}</span></div></a>`).join('') + `<div id="s-loc"></div>`;
    }
    const ytl = lastSearch.q === s && lastSearch.yt;
    const R = searched ? lastSearch : null;
    let top = '';
    if (R && R.best) top += `<h2 class="sec">${esc(t('bestRes'))}</h2><div class="best"><a href="#/artist/${encodeURIComponent(R.best.ch)}/${encodeURIComponent(R.best.name)}"><img class="round" src="${esc(R.best.th)}" alt=""><span class="t"><b>${esc(R.best.name)}</b><small>${esc(t('artistL'))}</small></span></a><button class="bplay" id="s-bplay" aria-label="play">${PLAY_SVG}</button></div>`;
    top += `<h2 class="sec">${esc(curMode() !== 'music' ? t('mus_' + curMode()) + (curInstr() && curMode() !== 'karaoke' ? ' · ' + t('ins_' + curInstr()) : '') : R ? t('songsL') : t('onYouTube'))}</h2><div id="s-yt">${ytl ? '' : `<div class="note">${esc(t('searchHint'))}</div>`}</div>`;
    if (R && R.albums && R.albums.length) top += `<h2 class="sec">${esc(t('albums'))}</h2><div class="row">` + R.albums.map(p => `<a class="card" href="#/pl/${encodeURIComponent(p.id)}"><img loading="lazy" src="${esc(p.th)}" alt=""><b>${esc(p.name)}</b><span>${esc(p.chName)}</span></a>`).join('') + `</div>`;
    if (R && R.artists && R.artists.length) top += `<h2 class="sec">${esc(t('artistsL'))}</h2><div class="row">` + R.artists.map(c => `<a class="card round" href="#/artist/${encodeURIComponent(c.ch)}/${encodeURIComponent(c.name)}"><img loading="lazy" src="${esc(c.th)}" alt=""><b>${esc(c.name)}</b><span>${esc(t('artistL'))}</span></a>`).join('') + `</div>`;
    if (R && R.pls && R.pls.length) top += `<h2 class="sec">${esc(t('playlistsL'))}</h2>` + R.pls.map(p => `<a class="li" href="#/pl/${encodeURIComponent(p.id)}"><img loading="lazy" src="${esc(p.th)}" alt=""><div class="t"><b>${esc(p.name)}</b><span>${esc(p.chName)}</span></div></a>`).join('');
    if (R && R.next && ytl) top += `<button class="more-res" id="s-more">${esc(t('moreRes'))}</button>`;
    // après une recherche, YouTube d'abord ; votre bibliothèque ensuite
    if (R) { const lib = h.indexOf('<h2 class="sec">' + esc(t('inLibrary'))); h = lib >= 0 ? h.slice(0, lib) + top + h.slice(lib) : h + top; } else h += top;
    res.innerHTML = h;
    res.onclick = e => {
      const fill = e.target.closest('[data-fill]');
      if (fill) { e.stopPropagation(); q.value = fill.dataset.fill + ' '; q.focus(); draw(); return; }
      const sg = e.target.closest('[data-sug]');
      if (sg) { q.value = sg.dataset.sug; runYT(); }
    };
    if (!searched) loadSug(s);
    const sl = $('#s-loc'); if (sl) { sl.innerHTML = loc.map((x, i) => trackRow(x, i)).join(''); bindRows(sl, loc, { type: 'search', name: s }); }
    if (ytl) {
      const sy = $('#s-yt'), open = lastSearch.open, shown = open ? ytl : ytl.slice(0, 8);
      sy.innerHTML = ytl.length ? shown.map((x, i) => trackRow(x, i, { mus: curMode() !== 'music' })).join('') + (!open && ytl.length > 8 ? `<button class="see-all" id="s-all">${esc(t('seeAll'))} (${ytl.length})</button>` : '') : `<div class="note${lastSearch.paused ? ' paused' : ''}">${esc(lastSearch.paused ? t('limitMsg') : t('noResult'))}</div>`;
      bindRows(sy, ytl, { type: 'search', name: s });
      const sa = $('#s-all'); if (sa) sa.onclick = e => { e.stopPropagation(); lastSearch.open = true; draw(); };
    }
    const bp = $('#s-bplay'); if (bp && R) bp.onclick = () => { const mine = ytl.filter(x => chBase(x.chName) === R.best.base || norm(x.artist) === R.best.base); playList(mine.length ? mine : ytl, 0, { type: 'search', name: R.best.name }); };
    const sm = $('#s-more'); if (sm) sm.onclick = async () => {
      sm.disabled = true; sm.innerHTML = '<span class="spin sm"></span>';
      try {
        const md = lastSearch.mode || 'music', r = md !== 'music' ? await searchMus(musQuery(s, md), md, lastSearch.next) : await searchYT(s, lastSearch.next);
        const have = new Set(lastSearch.yt.map(dupKey));
        lastSearch.yt = lastSearch.yt.concat(r.tracks.filter(x => !have.has(dupKey(x))));
        lastSearch.albums = lastSearch.albums.concat(r.albums.filter(p => !lastSearch.albums.some(a => a.id === p.id)));
        lastSearch.next = r.next; lastSearch.open = true;
      } catch (e) { lastSearch.next = null; }
      if (curView === 'search' && lastSearch.q === s) draw();
    };
  };
  const runYT = async () => {
    const s = q.value.trim(); if (!s) return;
    q.blur();
    const rec = LS.get('searches', []).filter(x => x.toLowerCase() !== s.toLowerCase()); rec.unshift(s); LS.set('searches', rec.slice(0, 10));
    lastSearch = { q: s, yt: null, mode: curMode() }; draw();
    const sy = $('#s-yt'); if (sy) sy.innerHTML = loadingBox();
    try {
      // si on tape soi-même « live », « remix »… on les veut : searchYT ne les retire pas
      const md = curMode();
      const r = md !== 'music' ? await searchMus(musQuery(s, md), md) : await searchYT(s);
      if (lastSearch.q !== s) return;
      lastSearch = Object.assign({ q: s, yt: r.tracks, open: md !== 'music', mode: md }, r);
    } catch (e) { lastSearch.yt = []; lastSearch.paused = e.message === 'quota'; }
    if (curView === 'search') draw();
  };
  // suggestions pendant la frappe (gratuites : elles ne comptent pas dans la limite YouTube)
  let sugTimer = 0;
  const loadSug = s => {
    const k = norm(s); if (sugCache[k]) return;
    clearTimeout(sugTimer);
    sugTimer = setTimeout(() => ytSuggest(s).then(list => {
      sugCache[k] = mergeSug(s, list);
      const box = $('#s-sug'); if (box && q.value.trim() === s) box.innerHTML = sugHTML(s, sugCache[k]);
    }), 140);
  };
  q.oninput = draw;
  $('#s-form').onsubmit = e => { e.preventDefault(); runYT(); };
  const sr = $('#s-rec'); if (sr) sr.onclick = recognizeSong;
  $('#s-x').onclick = () => { q.value = ''; lastSearch = { q: '', yt: null }; draw(); q.focus(); };
  draw();
}
const sugCache = {};
function localSug(s) {
  const ns = norm(s), seen = new Set(), out = [];
  const pool = [].concat(S.liked || [], ...Object.values(S.items));
  for (const x of pool) {
    for (const v of [x.artist, x.title]) {
      const nv = norm(v); if (!nv.startsWith(ns) || seen.has(nv)) continue;
      seen.add(nv); out.push(v); if (out.length >= 3) return out;
    }
  }
  return out;
}
function mergeSug(s, list) {
  const out = localSug(s), seen = new Set(out.map(norm));
  for (const v of list) { const nv = norm(v); if (!seen.has(nv)) { seen.add(nv); out.push(v); } if (out.length >= 8) break; }
  return out;
}
function sugHTML(s, list) {
  const ns = norm(s);
  return list.map(v => {
    const nv = norm(v);
    const lab = nv.startsWith(ns) ? `${esc(v.slice(0, s.length))}<b>${esc(v.slice(s.length))}</b>` : `<b>${esc(v)}</b>`;
    return `<div class="sug" data-sug="${esc(v)}" role="button">${icon('search')}<span class="l">${lab}</span><button class="ibtn" data-fill="${esc(v)}" aria-label="↖">${icon('north_west')}</button></div>`;
  }).join('');
}
function ytSuggest(q) {
  return new Promise(res => {
    if (DEMO) return res(['stromae alors on danse', 'stromae papaoutai', 'stromae santé', 'stromae formidable'].filter(x => x.startsWith(norm(q))));
    const cb = 'mxs' + Date.now() + (Math.random() * 1e6 | 0);
    const sc = document.createElement('script');
    const done = v => { res(v); delete window[cb]; sc.remove(); };
    window[cb] = d => done(((d && d[1]) || []).map(x => Array.isArray(x) ? x[0] : x).filter(x => typeof x === 'string'));
    sc.src = `https://suggestqueries.google.com/complete/search?client=youtube&ds=yt&hl=${S.lang}&oe=utf-8&q=${encodeURIComponent(q)}&callback=${cb}`;
    sc.onerror = () => done([]);
    document.head.appendChild(sc);
    setTimeout(() => window[cb] && done([]), 3000);
  });
}
function decodeHTML(s) { const d = document.createElement('textarea'); d.innerHTML = s; return d.value; }

/* ---------- Paramètres ---------- */
function vSettings() {
  const me = S.me || {};
  $('#view').innerHTML = `<div class="set-h"><button class="ibtn" onclick="history.length>1?history.back():location.hash='#/'">${icon('arrow_back')}</button><h1>${esc(t('settings'))}</h1></div>` +
    `<div class="me">${me.av ? `<img src="${esc(me.av)}" alt="">` : ''}<div><b>${esc(me.name || '')}</b><span>${esc(t('account'))} Google</span></div></div>` +
    `<div class="grp"><h3>${esc(t('language'))}</h3>` + Object.keys(I18N).map(k =>
      `<button class="opt${k === S.lang ? ' on' : ''}" data-lang="${k}"><span class="lb">${esc(I18N[k].name)}</span>${k === S.lang ? icon('check') : ''}</button>`).join('') + `</div>` +
    `<div class="grp"><h3>${esc(t('listening'))}</h3><button class="opt" id="set-live"><span class="lb">${esc(t('avoidLive'))}<small>${esc(t('avoidLiveSub'))}</small></span><span class="sw${avoidLive() ? ' on' : ''}"></span></button>` +
    (inBrowserTab() && document.documentElement.requestFullscreen ? `<button class="opt" id="set-fs"><span class="lb">${esc(t('fsOpt'))}<small>${esc(t('fsSub'))}</small></span><span class="sw${fsOn() ? ' on' : ''}"></span></button>` : '') +
    (() => { const b = banList(); const items = b.a.map(x => ['a', x.k, x.name, t('artist')]).concat(b.v.map(x => ['v', x.vid, x.title, x.artist]));
      return items.length ? `<div class="sub-h">${esc(t('bannedList'))}</div>` + items.map(([z, k, n, sub]) => `<div class="opt ban"><span class="lb">${esc(n)}<small>${esc(sub)}</small></span><button class="unban" data-z="${z}" data-k="${esc(k)}">${esc(t('unban'))}</button></div>`).join('') : ''; })() + `</div>` +
    ((isAndroid || isIOS) && inBrowserTab() ? `<div class="grp"><button class="opt fbopt" id="set-inst">${icon('add_to_home_screen')}<span class="lb">${esc(t('instTitle'))}<small>${esc(t('instSub'))}</small></span>${icon('chevron_right')}</button></div>` : '') +
    `<div class="grp"><button class="opt fbopt" id="set-fb">${icon('lightbulb')}<span class="lb">${esc(t('fbTitle'))}<small>${esc(t('fbSub'))}</small></span>${icon('chevron_right')}</button></div>` +
    musicianSettingsHTML() +
    `<div class="grp"><h3>${esc(t('friendsTitle'))}</h3><button class="opt" id="set-vis"><span class="lb">${esc(t('visibleOpt'))}<small>${esc(t('visibleSub'))}</small></span><span class="sw${LS.get('visible', true) ? ' on' : ''}"></span></button>` +
    `<button class="opt" id="set-share"><span class="lb">${esc(t('shareListsOpt'))}<small>${esc(t('shareListsSub'))}</small></span><span class="sw${LS.get('shareLists', true) ? ' on' : ''}"></span></button>` +
    (LS.get('shareLists', true) ? `<button class="opt" id="set-priv">${icon('lock')}<span class="lb">${esc(t('friendLists'))}<small>${esc(t('friendListsSub'))}</small></span>${icon('chevron_right')}</button>` : '') +
    `<button class="opt" id="set-flow">${icon('all_inclusive')}<span class="lb">${esc(t('flowLists'))}<small>${esc(t('flowListsSub'))}</small></span>${icon('chevron_right')}</button>` +
    `<a class="opt" href="#/friends">${icon('group')}<span class="lb">${esc(t('friendsTitle'))}</span>${icon('chevron_right')}</a></div>` +
    `<div class="grp"><h3>${esc(t('braveTitle'))}</h3>` +
    (isAndroid && !IN_APP ? `<button class="opt" id="set-brave"><span class="lb">${esc(t('setBraveOpen'))}<small>${esc(t('setBraveSub'))}</small></span><span class="sw${braveOn() ? ' on' : ''}"></span></button>` : '') +
    `<p>${esc(t('braveText'))}</p></div>` +
    ((S.owner || LS.get('owner', false)) ? `<div class="grp"><a class="opt" href="/patron.html">${icon('insights')}<span class="lb">${esc(t('patron'))}</span>${icon('chevron_right')}</a></div>` : '') +
    `<div class="grp"><button class="opt" id="logout">${icon('logout')}<span class="lb">${esc(t('logout'))}</span></button>` +
    `<a class="opt" href="/confidentialite.html">${icon('shield')}<span class="lb">${esc(t('privacy'))}</span>${icon('chevron_right')}</a>` +
    `<a class="opt" href="/terms.html">${icon('description')}<span class="lb">${esc(t('terms'))}</span>${icon('chevron_right')}</a></div>` +
    `<div class="ver">Mixo ${VERSION}${IN_APP ? ' · appli ' + ((navigator.userAgent.match(/MixoApp\/([\d.]+)/) || [])[1] || '?') : ''}</div>`;
  $('#view').querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { S.lang = b.dataset.lang; LS.set('lang', S.lang); applyLang(); route(true); updateNow(); });
  $('#logout').onclick = logout;
  $('#view').querySelectorAll('.unban').forEach(b => b.onclick = () => { const l = banList(); if (b.dataset.z === 'a') l.a = l.a.filter(x => x.k !== b.dataset.k); else l.v = l.v.filter(x => x.vid !== b.dataset.k); LS.set('ban', l); vSettings(); });
  $('#set-fb').onclick = feedbackSheet;
  const si = $('#set-inst'); if (si) si.onclick = installSheet;
  bindMusicianSettings();
  $('#set-share').onclick = () => { const on = !LS.get('shareLists', true); LS.set('shareLists', on); LS.del('pubAt'); social('share', { on }).catch(() => {}); if (on) setTimeout(publishLists, 500); vSettings(); };
  const sp = $('#set-priv'); if (sp) sp.onclick = privListsSheet;
  $('#set-flow').onclick = flowListsSheet;
  $('#set-vis').onclick = () => { const on = !LS.get('visible', true); LS.set('visible', on); social('visible', { on }).catch(() => {}); vSettings(); };
  const sfs = $('#set-fs'); if (sfs) sfs.onclick = e => { e.stopPropagation(); const on = !fsOn(); LS.set('fullscreen2', on); if (!on && document.fullscreenElement) document.exitFullscreen().catch(() => {}); vSettings(); };
  $('#set-live').onclick = () => { LS.set('avoidLive', !avoidLive()); lastSearch = { q: '', yt: null }; vSettings(); };
  const sb = $('#set-brave'); if (sb) sb.onclick = () => { LS.set('openBrave', !braveOn()); vSettings(); if (braveOn() && !isBrave) braveGate(true); };
}

/* ---------- Ouvrir dans Brave (Android) ---------- */
// Réglage du compte, gardé dans le navigateur où il est choisi. Allumé par défaut.
const braveOn = () => LS.get('openBrave', true);
function braveIntent() {
  const fallback = 'https://play.google.com/store/apps/details?id=com.brave.browser';
  return 'intent://' + location.host + location.pathname + '?b=1#Intent;scheme=https;package=com.brave.browser;S.browser_fallback_url=' + encodeURIComponent(fallback) + ';end';
}
// Hors de Brave : on bascule tout seul vers Brave ; si le téléphone bloque, un seul appui sur le bouton.
function braveGate(force) {
  // arrivé par la bascule : on est dans Brave, on ne rebascule jamais (pas de boucle d'onglets)
  if (/[?&]b=1/.test(location.search)) { LS.set('braveHere', true); history.replaceState(null, '', location.pathname + location.hash); return false; }
  if (LS.get('braveHere', false)) return false;
  if (IN_APP || !isAndroid || isBrave || DEMO || (!force && !braveOn())) return false; // l'appli Android garde déjà la musique
  const g = document.createElement('div'); g.id = 'brave-gate';
  g.innerHTML = `<div class="biglogo"><img src="img/logo.webp" alt="mixo"></div><p class="tag">${esc(t('gateText'))}</p>` +
    `<a class="gbtn bravebtn" href="${braveIntent()}">${icon('open_in_new')}<span>${esc(t('openInBrave'))}</span></a>` +
    `<button class="stay" id="gate-stay">${esc(t('stayHere'))}</button>`;
  document.body.appendChild(g);
  $('#gate-stay').onclick = () => { LS.set('openBrave', false); g.remove(); };
  try { if (!sessionStorage.getItem('mixo.braveTried')) { sessionStorage.setItem('mixo.braveTried', '1'); location.href = braveIntent(); } } catch (e) {}
  return true;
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
  if (refreshLibViews.pending) { refreshLibViews.pending = false; setTimeout(refreshLibViews, 300); }
  if (!silent && history.state && history.state.sheet) { sheetBack = true; history.back(); }
}
// attend que le menu soit bien refermé (retour arrière) avant d'ouvrir autre chose
function afterNav(fn) {
  let done = false;
  const h = () => { if (done) return; done = true; removeEventListener('popstate', h); setTimeout(fn, 0); };
  addEventListener('popstate', h); setTimeout(h, 350);
}
function trackSheet(tr, from) {
  const liked = S.likedSet.has(tr.vid);
  const meta = from && S.plMeta[from.id] || {};
  // mes listes YouTube (même si la liste des listes n'a pas pu être chargée) et mes listes importées
  const inOwn = from && from.type === 'pl' && from.id !== 'LIKED' && ((tr.itemId && ((S.playlists || []).some(p => p.id === from.id && p.own !== false) || meta.own || LS.get('myPl', []).includes(from.id))) || meta.mineImp || LS.get('myImp', []).includes(from.id));
  sheet(`<div class="head"><img src="${esc(tr.th)}" alt=""><div><b>${esc(tr.title)}</b><span>${esc(tr.artist)}</span></div></div>` +
    `<button class="opt" data-k="like">${icon('favorite', liked)}<span class="lb">${esc(t(liked ? 'unlike' : 'like'))}</span></button>` +
    `<button class="opt" data-k="add">${icon('playlist_add')}<span class="lb">${esc(t('addTo'))}</span></button>` +
    (P.q.length && tr.vid ? `<button class="opt" data-k="next">${icon('queue_play_next')}<span class="lb">${esc(t('playNext'))}</span></button>` : '') +
    (inOwn ? `<button class="opt" data-k="rm">${icon('playlist_remove')}<span class="lb">${esc(t('removeFrom'))}</span></button>` : '') +
    (tr.vid ? `<button class="opt" data-k="work">${icon('music_note')}<span class="lb">${esc(t('wkGo'))}<small>${esc(t('wkGoSub'))}</small></span></button>` : '') +
    `<button class="opt" data-k="artist">${icon('person')}<span class="lb">${esc(t('artistGo'))}</span></button>` +
    `<button class="opt" data-k="mix">${icon('all_inclusive')}<span class="lb">${esc(t('mixGo'))}</span></button>` +
    `<button class="opt" data-k="banv">${icon('block')}<span class="lb">${esc(t('banT'))}</span></button>` +
    `<button class="opt" data-k="bana">${icon('person_off')}<span class="lb">${esc(t('banA', tr.artist))}</span></button>` +
    (from && from.type === 'pl' && from.id !== 'LIKED' ? `<button class="opt" data-k="cover">${icon('image')}<span class="lb">${esc(t('setCover'))}</span></button>` : '') +
    `<button class="opt" data-k="album">${icon('album')}<span class="lb">${esc(t('albumGo'))}</span></button>` +
    `<button class="opt" data-k="share">${icon('share')}<span class="lb">${esc(t('share'))}</span></button>` +
    `<button class="opt" data-k="yt">${icon('smart_display')}<span class="lb">${esc(t('openYT'))}</span></button>`,
    e => {
      const b = e.target.closest('[data-k]'); if (!b) return; closeSheet();
      if (b.dataset.k === 'like') toggleLike(tr);
      else if (b.dataset.k === 'add') afterNav(() => addToSheet(tr));
      else if (b.dataset.k === 'rm') removeFrom(tr, from.id);
      else if (b.dataset.k === 'next') playNext(tr);
      else if (b.dataset.k === 'work') afterNav(() => goWork(tr));
      else if (b.dataset.k === 'artist') afterNav(() => goArtist(tr));
      else if (b.dataset.k === 'album') afterNav(() => goAlbum(tr));
      else if (b.dataset.k === 'mix') startMix(tr);
      else if (b.dataset.k === 'banv') ban('v', tr);
      else if (b.dataset.k === 'bana') ban('a', tr);
      else if (b.dataset.k === 'cover') { const c = LS.get('covers', {}); c[from.id] = isTopic(tr) ? `https://i.ytimg.com/vi/${tr.vid}/hqdefault.jpg` : (tr.th || `https://i.ytimg.com/vi/${tr.vid}/mqdefault.jpg`); LS.set('covers', c); toast(t('coverSet')); route(true); }
      else if (b.dataset.k === 'share') afterNav(() => sendSheet({ title: tr.title + ' · ' + tr.artist, vid: tr.vid, tr }));
      else window.open('https://www.youtube.com/watch?v=' + tr.vid, '_blank');
    });
}
/* ---------- Gérer les listes ---------- */
function addMenu() {
  sheet(`<button class="opt" data-k="new">${icon('add')}<span class="lb">${esc(t('newList'))}</span></button>` +
    `<button class="opt" data-k="link">${icon('link')}<span class="lb">${esc(t('addByLink'))}<small>${esc(t('addByLinkSub'))}</small></span></button>` +
    `<button class="opt" data-k="imp">${icon('download')}<span class="lb">${esc(t('impTitle'))}<small>${esc(t('impSub'))}</small></span></button>`,
    e => { const b = e.target.closest('[data-k]'); if (!b) return; closeSheet(); afterNav(() => b.dataset.k === 'new' ? newListSheet() : b.dataset.k === 'imp' ? (location.hash = '#/import') : linkSheet()); });
}
// « Ajouter Mixo à l'écran d'accueil » : les étapes selon le téléphone (Brave ne sait pas installer d'appli web)
const BRAVE_URL = 'brave://open-url?url=' + encodeURIComponent(location.origin + '/');
function installSheet() {
  const steps = a => `<ol class="isteps">${a.map(x => `<li>${x}</li>`).join('')}</ol>`;
  const b = s => `<b>${esc(s)}</b>`;
  let h = `<h4>${esc(t('instTitle'))}</h4>`;
  if (isIOS) {
    h += `<p class="ilead">${esc(t('instIosLead'))}</p>` +
      `<div class="iblock"><h5>${esc(t('instIosA'))}</h5>` + steps([t('instIosA1'), t('instIosA2'), t('instIosA3'), t('instIosA4')].map(esc)) +
      `<button class="okbtn" id="i-copy">${icon('content_copy')} ${esc(t('instCopy'))}</button></div>` +
      `<div class="iblock"><h5>${esc(t('instIosB'))}</h5>` + steps([t('instIosB1'), t('instIosB2')].map(esc)) + `</div>`;
  } else {
    h += `<p class="ilead">${esc(t('instAndLead'))}</p>` + steps([t('instAnd1'), t('instAnd2'), t('instAnd3'), t('instAnd4')].map(esc));
  }
  sheet(h);
  const c = $('#i-copy'); if (c) c.onclick = () => { (navigator.clipboard ? navigator.clipboard.writeText(BRAVE_URL) : Promise.reject()).then(() => toast(t('copied'))).catch(() => prompt('', BRAVE_URL)); };
  LS.set('instSeen', true);
}
function inputSheet(title, ph, okLabel, onOk) {
  sheet(`<h4>${esc(title)}</h4><form class="inform" id="in-form"><input id="in-v" placeholder="${esc(ph)}" autocomplete="off"><button class="okbtn">${esc(okLabel)}</button></form>`);
  const v = $('#in-v'); setTimeout(() => v.focus(), 80);
  $('#in-form').onsubmit = e => { e.preventDefault(); const x = v.value.trim(); if (x) onOk(x); };
}
function newListSheet(thenAdd) {
  inputSheet(t('newList'), t('listName'), t('create'), async name => {
    closeSheet();
    try {
      const j = await yt('playlists', { part: 'snippet,status' }, { method: 'POST', body: { snippet: { title: name }, status: { privacyStatus: 'private' } } });
      const p = { id: j.id, name, th: '', count: 0, pos: -1, own: true };
      (S.playlists = S.playlists || []).unshift(p); S.items[p.id] = []; S.hidden[p.id] = 0;
      toast(t('created')); publishSoon();
      if (thenAdd) await addTo(thenAdd, p); else location.hash = '#/pl/' + encodeURIComponent(p.id);
    } catch (e) { if (e.message !== 'auth' && e.message !== 'quota') toast(t('errLoad')); }
  });
}
function addAllSheet(list, name, fromId) {
  const mine = (S.playlists || []).filter(p => p.id !== fromId).sort((a, b) => (LS.get('plPlayed', {})[b.id] || 0) - (LS.get('plPlayed', {})[a.id] || 0));
  sheet(`<h4>${esc(t('addAllTo', list.length))}</h4><div class="sub">${esc(name)}</div>` +
    `<button class="opt" data-k="new"><span class="lk addc sm">${icon('add')}</span><span class="lb">${esc(t('newList'))}<small>${esc(t('newListNamed', name))}</small></span></button>` +
    mine.map(p => `<button class="opt" data-id="${esc(p.id)}">${p.th ? `<img class="oimg" src="${esc(p.th)}" alt="">` : `<span class="lk addc sm">${icon('queue_music')}</span>`}<span class="lb">${esc(p.name)}<small>${esc(t('tracks', p.count))}</small></span></button>`).join(''),
    async e => {
      const b = e.target.closest('[data-k],[data-id]'); if (!b) return; closeSheet();
      let p = mine.find(x => x.id === b.dataset.id);
      if (b.dataset.k === 'new') {
        try {
          const j = await yt('playlists', { part: 'snippet,status' }, { method: 'POST', body: { snippet: { title: name }, status: { privacyStatus: 'private' } } });
          p = { id: j.id, name, th: list[0] && list[0].th, count: 0, pos: -1, own: true };
          (S.playlists = S.playlists || []).unshift(p); S.items[p.id] = []; S.hidden[p.id] = 0;
        } catch (err) { if (err.message !== 'auth' && err.message !== 'quota') toast(t('errLoad')); return; }
      }
      if (p) addAll(list, p);
    });
}
// ajoute tous les titres (sans les doublons déjà dans la liste), un par un
async function addAll(list, p) {
  const cur = await loadItems(p.id).catch(() => []) || [];
  const have = new Set(cur.map(x => x.vid)), keys = new Set(cur.filter(x => x.title).map(dupKey));
  const todo = list.filter(x => !have.has(x.vid) && !(x.title && keys.has(dupKey(x))));
  if (!todo.length) return toast(t('already', p.name));
  let n = 0;
  for (const tr of todo) {
    try {
      const j = await yt('playlistItems', { part: 'snippet' }, { method: 'POST', body: { snippet: { playlistId: p.id, resourceId: { kind: 'youtube#video', videoId: tr.vid } } } });
      n++; p.count = (p.count || 0) + 1; if (!p.th) p.th = tr.th;
      if (S.items[p.id]) S.items[p.id].push(Object.assign({}, tr, { added: Date.now(), pos: S.items[p.id].length, itemId: j.id }));
      if (n % 3 === 0 || n === todo.length) toast(t('adding', n, todo.length));
    } catch (err) { if (err.message === 'quota' || err.message === 'auth') break; }
  }
  toast(t('addedAll', n, p.name));
}
function addToSheet(tr) {
  const played = LS.get('plPlayed', {});
  const imp = Object.keys(S.plMeta).filter(id => (S.plMeta[id] || {}).mineImp || LS.get('myImp', []).includes(id)).map(id => Object.assign({ imp: true }, S.plMeta[id], { id }));
  const all = (S.playlists || []).filter(p => p.own !== false).concat(imp);
  const hasIt = p => (S.items[p.id] || []).some(x => (x.vid && x.vid === tr.vid) || (tr.title && dupKey(x) === dupKey(tr)));
  // les listes où le titre est déjà, en premier (✓), puis les autres
  const used = LS.get('plUsed', {});
  const mine = all.slice().sort((a, b) => (hasIt(b) - hasIt(a)) || ((used[b.id] || 0) - (used[a.id] || 0)) || ((played[b.id] || 0) - (played[a.id] || 0)));
  sheet(`<h4>${esc(t('addTo'))}</h4>` +
    `<button class="opt" data-k="new"><span class="lk addc sm">${icon('add')}</span><span class="lb">${esc(t('newList'))}</span></button>` +
    mine.map(p => { const has = hasIt(p);
      const cov = listCover(p.id);
      return `<button class="opt${has ? ' has' : ''}" data-id="${esc(p.id)}">${cov ? `<img class="oimg" src="${esc(cov)}" alt="">` : `<span class="lk addc sm">${icon('queue_music')}</span>`}<span class="lb">${esc(p.name)}<small>${esc(has ? t('inList') : t('tracks', p.count || 0))}</small></span>${has ? icon('check_circle', 1) : ''}</button>`; }).join(''),
    e => {
      const b = e.target.closest('[data-k],[data-id]'); if (!b) return; closeSheet();
      if (b.dataset.k === 'new') return afterNav(() => newListSheet(tr));
      const p = mine.find(x => x.id === b.dataset.id); if (!p) return;
      // déjà dedans : on ouvre la liste pour la voir
      if (hasIt(p)) { closePlayer(true); location.hash = '#/pl/' + encodeURIComponent(p.id); return; }
      addTo(tr, p);
    });
}
const dupKey = x => norm(x.artist) + '|' + norm(x.title).replace(/\s+/g, ' ').trim();
// clé de doublon plus large : « Titre ft. X », « Titre (feat. X) », « Titre (Official Video) », « Titre - Lyrics » = même titre
// (mais une version remix, live ou acoustique reste un titre à part)
const dupKey2 = x => {
  const keep = (String(x.title || '').match(/\b(remix|mix|live|acoustic|acoustique|unplugged|instrumental|karaoke|slowed|sped up|version \w+|edit|intro|outro|interlude|reprise|demo|skit|part \d+|pt\.? ?\d+|\d{4})\b/gi) || []).map(w => w.toLowerCase()).sort().join(' ');
  const ti = norm(x.title).replace(/[(\[][^)\]]*[)\]]/g, ' ').replace(/\b(feat|ft|featuring)\.?\s.*$/, ' ').replace(/\s[-–|]\s.*$/, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const ar = norm(String(x.artist || '').split(/\s*(?:,|\bx\b|\bfeat\.?|\bft\.?|&)\s*/i)[0]).replace(/[^\p{L}\p{N}]+/gu, '');
  return ar + '|' + ti + (keep ? '|' + keep : '');
};
function findDupes(list) {
  const seen = new Set(), d = new Set();
  list.slice().sort((a, b) => a.added - b.added).forEach(x => {
    const k1 = x.vid ? 'v:' + x.vid : '', k2 = 't:' + dupKey2(x);
    if ((k1 && seen.has(k1)) || (x.title && seen.has(k2))) d.add(x); else { if (k1) seen.add(k1); if (x.title) seen.add(k2); }
  });
  return d;
}
function removeDupes(id, name, list) {
  sheet(`<h4>${esc(t('dupConfirm', list.length, name))}</h4><div class="sub">${esc(t('dupConfirmSub'))}</div>` +
    `<button class="opt" data-k="ok">${icon('delete_sweep')}<span class="lb">${esc(t('dupRemove'))}</span></button>` +
    `<button class="opt" data-k="no">${icon('close')}<span class="lb">${esc(t('cancel'))}</span></button>`,
    async e => {
      const b = e.target.closest('[data-k]'); if (!b) return; closeSheet();
      if (b.dataset.k !== 'ok') return;
      let n = 0;
      // liste importée : retirée sur le serveur Mixo (aucune limite YouTube)
      if ((S.plMeta[id] || {}).mineImp || LS.get('myImp', []).includes(id)) {
        S.items[id] = (S.items[id] || []).filter(x => !list.includes(x)); n = list.length;
        if (S.plMeta[id]) S.plMeta[id].count = S.items[id].length; saveMatched(id); noteList(id); toast(t('dupDone', n)); return route(true);
      }
      for (const x of list) { if (!x.itemId) continue; try { await yt('playlistItems', { id: x.itemId }, { method: 'DELETE' }); n++; } catch (err) { if (err.message === 'quota' || err.message === 'auth') break; } }
      if (S.items[id]) S.items[id] = S.items[id].filter(x => !list.includes(x));
      const p = (S.playlists || []).find(x => x.id === id); if (p) p.count = Math.max(0, p.count - n);
      toast(t('dupDone', n)); route(true);
    });
}
async function addTo(tr, p) {
  { const u = LS.get('plUsed', {}); u[p.id] = Date.now(); const ks = Object.keys(u); if (ks.length > 200) delete u[ks.sort((x, y) => u[x] - u[y])[0]]; LS.set('plUsed', u); } // dernière liste utilisée en premier
  goneFrom.delete(p.id + '|' + (tr.vid || dupKey(tr)));
  // liste importée : ajout sur le serveur Mixo (aucune limite YouTube)
  if (p.imp || (S.plMeta[p.id] || {}).mineImp || LS.get('myImp', []).includes(p.id)) {
    const L = S.items[p.id] || (S.items[p.id] = []);
    if (L.some(x => (x.vid && x.vid === tr.vid) || dupKey(x) === dupKey(tr))) return toast(t('already', p.name));
    L.push(Object.assign({}, tr, { added: Date.now(), pos: L.length })); if (S.plMeta[p.id]) S.plMeta[p.id].count = L.length;
    saveMatched(p.id); noteList(p.id); toast(t('addedTo', p.name)); updateNow(); refreshLibViews(); publishSoon(); return;
  }
  try {
    const cur = await loadItems(p.id).catch(() => null);
    if (cur && cur.some(x => x.vid === tr.vid || (tr.title && dupKey(x) === dupKey(tr)))) return toast(t('already', p.name));
    const j = await yt('playlistItems', { part: 'snippet' }, { method: 'POST', body: { snippet: { playlistId: p.id, resourceId: { kind: 'youtube#video', videoId: tr.vid } } } });
    p.count = (p.count || 0) + 1; if (!p.th) p.th = tr.th;
    if (S.items[p.id]) S.items[p.id].push(Object.assign({}, tr, { added: Date.now(), pos: S.items[p.id].length, itemId: j.id }));
    noteList(p.id); toast(t('addedTo', p.name)); updateNow(); refreshLibViews(); publishSoon();
  } catch (e) { if (e.message === 'quota') toast(t('limitMsg')); else if (e.message !== 'auth') toast(t('errLoad')); }
}
async function removeFrom(tr, plId, quiet) {
  publishSoon();
  goneFrom.add(plId + '|' + (tr.vid || dupKey(tr)));
  // liste importée : on la met à jour sur le serveur Mixo (aucune limite YouTube)
  if ((S.plMeta[plId] || {}).mineImp || LS.get('myImp', []).includes(plId)) {
    if (S.items[plId]) S.items[plId] = S.items[plId].filter(x => x !== tr && !(x.vid && x.vid === tr.vid) && !(!x.vid && x.title === tr.title && x.artist === tr.artist));
    const m = S.plMeta[plId]; if (m) m.count = (S.items[plId] || []).length;
    saveMatched(plId); noteList(plId); toast(t('removed')); if (quiet) updateNow(); else route(true); return;
  }
  try {
    await yt('playlistItems', { id: tr.itemId }, { method: 'DELETE' });
    if (S.items[plId]) S.items[plId] = S.items[plId].filter(x => x.itemId !== tr.itemId);
    const p = (S.playlists || []).find(x => x.id === plId); if (p) p.count = Math.max(0, p.count - 1);
    noteList(plId); toast(t('removed')); if (quiet) updateNow(); else route(true);
  } catch (e) { if (e.message === 'quota') toast(t('limitMsg')); else if (e.message !== 'auth') toast(t('errLoad')); }
}
function toggleSaved(p) {
  let L = LS.get('savedPl', []);
  if (L.some(x => x.id === p.id)) { L = L.filter(x => x.id !== p.id); toast(t('unsaved')); }
  else { L.unshift({ id: p.id, name: p.name, th: p.th, count: p.count, chName: p.chName || '' }); toast(t('savedToLib')); }
  LS.set('savedPl', L);
}
function linkSheet() {
  inputSheet(t('addByLink'), t('linkPh'), t('add'), async v => {
    const m = v.match(/[?&]list=([\w-]+)/) || v.match(/^(PL[\w-]{10,}|OLAK[\w-]{10,}|RD[\w-]{10,}|VL[\w-]+)$/);
    if (!m) { toast(t('linkBad')); return; }
    closeSheet();
    const id = m[1].replace(/^VL/, '');
    try {
      const p = await plMeta(id);
      if (!p.name) { toast(t('linkBad')); return; }
      if (!savedPls().some(x => x.id === id)) toggleSaved(p);
      location.hash = '#/pl/' + encodeURIComponent(id);
    } catch (e) { if (e.message !== 'auth' && e.message !== 'quota') toast(t('linkBad')); }
  });
}

/* ---------- Titre partagé (lien Mixo /s/…) ---------- */
async function vTrack(vid) {
  const v = $('#view');
  const back = `<div class="pl-top art-top"><button class="ibtn" onclick="location.hash='#/'">${icon('arrow_back')}</button></div>`;
  v.innerHTML = back + loadingBox();
  let tr;
  try {
    const j = await yt('videos', { part: 'snippet,contentDetails', id: vid });
    const x = j.items && j.items[0];
    if (!x) { v.innerHTML = back + `<div class="center">${esc(t('noResult'))}</div>`; return; }
    tr = mkTrack(x.id, x.snippet.title, x.snippet.channelTitle, (x.snippet.thumbnails.high || x.snippet.thumbnails.medium || {}).url, { added: 0, pos: 0, ch: x.snippet.channelId, dur: iso(x.contentDetails.duration) });
  } catch (e) { if (e.message !== 'auth') v.innerHTML = back + errorBox(); return; }
  if (curView !== 't') return;
  const liked = S.likedSet.has(tr.vid);
  v.innerHTML = back + shareMsgHTML() + `<div class="share-t"><img src="${esc(tr.th)}" alt=""><span class="lbl">${esc(t('shared'))}</span><h1>${esc(tr.title)}</h1><p>${esc(tr.artist)}</p>` +
    `<div class="pact"><button class="ibtn${liked ? ' on' : ''}" id="st-like">${icon('favorite', liked)}</button><button class="ibtn" id="st-add">${icon('playlist_add')}</button><button class="ibtn" id="st-art">${icon('person')}</button><span class="sp"></span><button class="btnplay" id="st-play">${PLAY_SVG}</button></div></div>`;
  $('#st-play').onclick = () => { playList([tr], 0, { type: 'share', name: t('shared') }); openPlayer(); };
  $('#st-like').onclick = () => { toggleLike(tr); setTimeout(() => route(true), 300); };
  $('#st-add').onclick = () => addToSheet(tr);
  $('#st-art').onclick = () => goArtist(tr);
}

/* ---------- Page artiste ---------- */
// Album d'un titre : YouTube écrit le nom de l'album dans la fiche des titres « officiels » ;
// on cherche d'abord dans les listes de l'artiste (gratuit), sinon une recherche YouTube.
const albumCache = {};
const isTopic = tr => / - Topic$/.test(tr.chName || '');
async function resolveTopic(tr) {
  if (isTopic(tr) && tr.ch) return { vid: tr.vid, ch: tr.ch };
  const c = memGet('topic', tr.vid, 60 * 864e5, 2 * 864e5);
  if (c !== undefined) return c;
  const sr = await yt('search', { part: 'snippet', type: 'video', maxResults: 8, q: tr.artist + ' ' + tr.title });
  const nt = norm(tr.title).slice(0, 14), na = norm(tr.artist);
  const all = sr.items || [];
  const items = all.filter(x => / - Topic$/.test(x.snippet.channelTitle || ''));
  const p = items.find(x => norm(x.snippet.title).includes(nt) && norm(x.snippet.channelTitle).includes(na)) || items.find(x => norm(x.snippet.title).includes(nt)) || items.find(x => norm(x.snippet.channelTitle).includes(na));
  // chaîne officielle de l'artiste (Topic, VEVO ou son nom exact) pour la page artiste si pas de version audio
  const off = all.find(x => { const c = norm((x.snippet.channelTitle || '').replace(/ - Topic$/, '').replace(/VEVO$/i, '')); return c && (c === na || c.replace(/\s+/g, '') === na.replace(/\s+/g, '')); });
  const r = p ? { vid: p.id.videoId, ch: p.snippet.channelId } : (off ? { vid: null, ch: null, och: off.snippet.channelId } : null);
  memSet('topic', tr.vid, r, 600);
  return r;
}
async function findAlbum(tr) {
  if (tr.vid in albumCache) return albumCache[tr.vid];
  const mc = memGet('album', tr.vid, 60 * 864e5, 2 * 864e5);
  if (mc !== undefined) return albumCache[tr.vid] = mc;
  const tp = await resolveTopic(tr).catch(e => { if (e.message === 'quota') throw e; return null; });
  if (!tp || !tp.vid) return albumCache[tr.vid] = null;
  const j = await yt('videos', { part: 'snippet', id: tp.vid });
  const d = (j.items && j.items[0] && j.items[0].snippet.description) || '';
  const m = d.match(/Provided to YouTube by[^\n]*\n\n[^\n]*·[^\n]*\n\n([^\n]+)\n/);
  const album = m ? m[1].trim() : '';
  if (!album) return albumCache[tr.vid] = null;
  const n = norm(album);
  let id = null;
  const pl = await yt('playlists', { part: 'snippet', channelId: tp.ch, maxResults: 50 }).catch(() => ({ items: [] }));
  const at = x => norm(String(x.snippet.title || '').replace(/^Album\s*[-·:]\s*/i, ''));
  let p = (pl.items || []).find(x => at(x) === n) || (pl.items || []).find(x => at(x).includes(n));
  if (p) id = p.id;
  if (!id) {
    // seulement un vrai album (liste officielle « OLAK5uy_ » ou chaîne officielle de l'artiste), jamais la playlist d'un inconnu
    const sr = await yt('search', { part: 'snippet', type: 'playlist', maxResults: 15, q: album + ' ' + tr.artist });
    const its = (sr.items || []).filter(x => /^OLAK5uy_/.test(x.id.playlistId) || x.snippet.channelId === tp.ch || / - Topic$/i.test(x.snippet.channelTitle || ''));
    p = its.find(x => at(x) === n) || its.find(x => at(x).includes(n) || (n.length > 3 && n.includes(at(x)) && at(x).length > 3));
    if (p) id = p.id.playlistId;
  }
  albumCache[tr.vid] = id ? { id, name: album } : null;
  memSet('album', tr.vid, albumCache[tr.vid], 400);
  return albumCache[tr.vid];
}
async function goAlbum(tr) {
  toast(t('albumSearch'));
  try {
    const open = id => { closePlayer(true); location.hash = '#/pl/' + encodeURIComponent(id); };
    // 1. l'artiste est déjà chargé : son album y est sûrement
    let ch = tr.ch, album = tr.album || '';
    let hit = albumAmong(artistCache[ch], album); if (hit) return open(hit.id);
    // 2. la liste officielle de YouTube ; 3. sinon on reconstitue l'album avec les titres de l'artiste
    const a = await findAlbum(tr);
    if (!a) {
      const tp = await resolveTopic(tr).catch(() => null); if (tp && tp.ch) ch = tp.ch;
      if (!album && tp && tp.vid) { const j = await yt('videos', { part: 'snippet', id: tp.vid }); album = albumOf(j.items && j.items[0] && j.items[0].snippet.description); }
      if (album && ch) hit = albumAmong(artistCache[ch] || memGet('artist9', ch, 3 * 864e5) || await loadArtist(ch, tr.artist), album);
      if (hit) return open(hit.id);
    }
    if (!a) return toast(t('albumNone'));
    closePlayer(true); location.hash = '#/pl/' + encodeURIComponent(a.id);
  } catch (e) { if (e.message !== 'auth' && e.message !== 'quota') toast(t('albumNone')); }
}
// tous les artistes d'un titre : « A x B », « A & B », « A, B », « A feat. B », et le « (feat. C) » du titre
function splitArtists(tr) {
  const out = [], add = n => { n = String(n || '').replace(/\s*-\s*Topic$/i, '').replace(/[()\[\]]/g, '').trim(); if (n && n.length > 1 && !out.some(o => norm(o) === norm(n))) out.push(n); };
  String(tr.artist || '').split(/\s*(?:,|\bx\b|\bfeat\.?|\bft\.?|\bfeaturing\b|\bvs\.?)\s*/i).forEach(add); // pas « & » ni « et » : Kool & The Gang, Bigflo et Oli sont un seul artiste
  const m = String(tr.title || '').match(/[(\[]\s*(?:feat\.?|ft\.?|featuring|with)\s+([^)\]]+)[)\]]/i);
  if (m) m[1].split(/\s*(?:,|&|\bx\b|\band\b|\bet\b)\s*/i).forEach(add);
  return out;
}
async function goArtist(tr, picked) {
  // plusieurs artistes sur le titre : on demande lequel
  const names = picked ? [] : splitArtists(tr);
  if (names.length > 1) {
    return sheet(`<h4>${esc(t('whichArtist'))}</h4>` + names.map((n, i) => `<button class="opt" data-i="${i}">${icon('person')}<span class="lb">${esc(n)}</span>${icon('chevron_right')}</button>`).join(''),
      e => { const b = e.target.closest('[data-i]'); if (!b) return; const n = names[+b.dataset.i]; closeSheet(true); goArtist(n === names[0] ? Object.assign({}, tr, { artist: n }) : { artist: n, title: '' }, true); });
  }
  // la vraie page de l'artiste (sa chaîne officielle « Topic », avec ses albums) plutôt que la chaîne du clip
  let ch = isTopic(tr) ? tr.ch : null;
  if (!ch) { toast(t('loading')); const tp = await resolveTopic(tr).catch(() => null); if (tp) ch = tp.ch || tp.och; }
  // la chaîne qui a mis le clip n'est l'artiste que si elle porte son nom (sinon c'est une chaîne de musique quelconque)
  const na = norm(tr.artist).replace(/\s+/g, '');
  if (!ch && tr.ch && na && chBase(tr.chName || '').replace(/\s+/g, '') === na) ch = tr.ch;
  if (!ch && na) ch = await artistByName(tr.artist).catch(() => null);
  if (!ch) { closePlayer(true); lastSearch = { q: tr.artist || '', yt: null }; location.hash = '#/search'; setTimeout(() => { const f = $('#s-form'); if (f && f.requestSubmit) f.requestSubmit(); }, 400); return; }
  closePlayer(true); location.hash = '#/artist/' + encodeURIComponent(ch) + '/' + encodeURIComponent(tr.artist);
}
// chaîne de l'artiste par son nom (une seule recherche, gardée 60 jours)
async function artistByName(name) {
  const na = norm(name).replace(/\s+/g, '');
  const c = memGet('artch', na, 60 * 864e5, 2 * 864e5); if (c !== undefined) return c;
  const sr = await yt('search', { part: 'snippet', type: 'channel', maxResults: 10, q: name });
  const same = x => norm(decodeHTML(x.snippet.channelTitle || x.snippet.title || '').replace(/ - Topic$/i, '').replace(/VEVO$/i, '')).replace(/\s+/g, '') === na;
  const all = (sr.items || []).filter(same);
  const p = all.find(x => / - Topic$/i.test(x.snippet.channelTitle || x.snippet.title || '')) || all[0];
  const r = p ? (p.id.channelId || p.snippet.channelId) : null;
  memSet('artch', na, r, 600); return r;
}
// nom de l'album dans la description des titres YouTube Music (« Provided to YouTube by … / Titre · Artiste / Album / ℗ … »)
// année de sortie : « Released on: 2019-06-28 » ou « ℗ 2019 » dans la description, sinon l'année de mise en ligne
function yearOf(desc, pub) {
  const d = String(desc || ''), m = d.match(/Released on:\s*(\d{4})/i) || d.match(/℗\s*(\d{4})/) || d.match(/©\s*(\d{4})/);
  const y = m ? +m[1] : (Date.parse(pub) ? new Date(pub).getFullYear() : 0);
  return y > 1900 && y <= new Date().getFullYear() + 1 ? y : 0;
}
function albumOf(desc) {
  const L = String(desc || '').split('\n').map(x => x.trim());
  const k = L.findIndex(x => / · /.test(x)); if (k < 0) return '';
  for (let j = k + 1; j < Math.min(L.length, k + 4); j++) { const x = L[j]; if (!x) continue; if (/^(℗|©|Released on|Auto-generated|Producer|Composer)/i.test(x)) return ''; return x.slice(0, 120); }
  return '';
}
// les autres artistes du titre, écrits par YouTube Music sous la forme « Titre · Artiste · Invité »
function featOf(desc, chName) {
  const l = String(desc || '').startsWith('Provided to YouTube') ? String(desc).split('\n').map(x => x.trim()).find(x => / · /.test(x)) : ''; if (!l) return '';
  const me = norm(String(chName || '').replace(/\s*-\s*Topic$/i, ''));
  return l.split(' · ').slice(1).map(x => x.trim()).filter(x => x && norm(x) !== me).slice(0, 4).join(', ');
}
// le nom de l'artiste en entier dans un texte (« H.E.R » = « H.E.R. », mais pas « her » dans « others »)
function nameIn(name) {
  const na = norm(name).trim().replace(/\.$/, '');
  const re = new RegExp('(^|[^\\p{L}\\p{N}])' + na.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^\\p{L}\\p{N}])', 'u');
  return str => !!na && re.test(norm(str));
}
// albums reconstitués à partir des titres de l'artiste (mêmes pochettes = même album) quand YouTube ne les donne pas
const albKey = (name, artist) => { let k = norm(name).replace(/[(\[][^)\]]*(album|deluxe|playlist)[^)\]]*[)\]]/g, '').replace(/\b(full )?album\b/g, '').trim(); const na = norm(artist); if (k.startsWith(na + ' - ')) k = k.slice(na.length + 3); return k.replace(/^['"‘’“”\s]+|['"‘’“”\s]+$/g, '') || norm(name); };
function virtualAlbums(a, min = 2) {
  const g = new Map();
  (a.tracks || []).forEach(x => { if (!x.album) return; const k = albKey(x.album, a.name); if (!g.has(k)) g.set(k, { name: x.album, tracks: [] }); g.get(k).tracks.push(x); });
  const out = [];
  g.forEach((v, k) => {
    const year = Math.max(0, ...v.tracks.map(x => x.year || 0));
    // la liste officielle du même album est gardée si elle est au moins aussi complète (elle a le bon ordre)
    const off = (a.albums || []).find(p => !p.virtual && albKey(p.name, a.name) === k);
    if (off && (/^OLAK5uy_/.test(off.id) || (off.count || 0) >= v.tracks.length)) { off.album = true; off.year = off.year || year; return; }
    if (v.tracks.length < min) return;
    const id = 'VA' + a.name.replace(/\W/g, '').slice(0, 12) + '_' + k.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 30);
    const list = v.tracks.slice().sort((x, y) => (x.pos || 0) - (y.pos || 0)).map((x, i) => Object.assign({}, x, { added: v.tracks.length - i, pos: i }));
    S.items[id] = list; S.plMeta[id] = { id, name: v.name, th: list[0].th, count: list.length, chName: a.name, own: false, album: true, virtual: true, year };
    out.push(S.plMeta[id]);
  });
  return out.sort((x, y) => (y.year || 0) - (x.year || 0) || y.count - x.count);
}
// l'album de ce titre parmi ceux de son artiste (officiel ou reconstitué, même s'il n'a qu'un titre)
function albumAmong(a, album) {
  if (!a || !album) return null;
  const k = albKey(album, a.name), v = virtualAlbums(a, 1);
  return v.find(p => albKey(p.name, a.name) === k) || (a.albums || []).find(p => p.album && albKey(p.name, a.name) === k) || null;
}
// toutes les mises en ligne d'une chaîne (jusqu'à n pages de 50 ; 1 point par page, gardé pour tous)
async function uploadsOf(pl, n) {
  const out = { items: [] }; let tok;
  for (let k = 0; k < n; k++) {
    const j = await yt('playlistItems', Object.assign({ part: 'snippet,contentDetails', playlistId: pl, maxResults: 50 }, tok ? { pageToken: tok } : {})).catch(() => null);
    if (!j) break; out.items = out.items.concat(j.items || []); tok = j.nextPageToken; if (!tok) break;
  }
  return out;
}
// chaîne officielle « Nom - Topic » d'un artiste (une recherche, gardée 60 jours)
async function topicChannelOf(name) {
  const na = norm(name).replace(/\s+/g, '');
  const c = memGet('topicch', na, 60 * 864e5, 7 * 864e5); if (c !== undefined) return c;
  const sr = await yt('search', { part: 'snippet', type: 'channel', maxResults: 5, q: name + ' - Topic' });
  const p = (sr.items || []).find(x => norm(decodeHTML(x.snippet.channelTitle || x.snippet.title || '')).replace(/\s+/g, '') === na + '-topic');
  const r = p ? (p.id.channelId || p.snippet.channelId) : null;
  memSet('topicch', na, r, 600); return r;
}
// vrai nom de l'artiste à partir du nom de la chaîne : « AnthonyDavidVEVO » → « Anthony David », « X - Topic » → « X »
function artistName(chTitle, hint) {
  let n = String(chTitle || '').replace(/\s*-\s*Topic$/i, '').replace(/\s*VEVO$/i, '').replace(/\s*(Official|Music|TV|Channel)$/i, '').trim();
  if (!/\s/.test(n) && /[a-z][A-Z]/.test(n)) n = n.replace(/([a-z])([A-Z])/g, '$1 $2'); // mots collés
  const h = String(hint || '').trim();
  if (h && norm(h).replace(/\W/g, '') === norm(n).replace(/\W/g, '') && (/\s/.test(h) || !/\s/.test(n))) return h; // le nom du titre est souvent mieux écrit
  return n || h;
}
const artistCache = {};
// titres d'une chaîne avec leur album et leur année. Beaucoup de chaînes « Topic » renvoient une liste vide :
// on passe alors par la recherche (gardée pour tout le monde), puis on relit la fiche complète de chaque titre (1 point pour 50),
// car la recherche coupe la description, là où sont écrits l'album et l'année.
async function channelTracks(ch, uploads, pages, base) {
  const u = await uploadsOf(uploads, pages);
  const out = (u.items || []).filter(x => x.snippet.videoOwnerChannelTitle).map((x, i) => mkTrack(x.contentDetails.videoId, x.snippet.title, x.snippet.videoOwnerChannelTitle, thumb(x.snippet), { added: Date.parse(x.snippet.publishedAt) || 0, pos: base + i, ch, album: albumOf(x.snippet.description), feat: featOf(x.snippet.description, x.snippet.videoOwnerChannelTitle), year: yearOf(x.snippet.description, x.snippet.publishedAt) }));
  if (out.length) return out;
  let raw = [];
  const lf = await yt('playlistItems', { part: 'snippet,contentDetails', playlistId: 'UULF' + ch.slice(2), maxResults: 50 }).catch(() => ({ items: [] }));
  raw = (lf.items || []).filter(x => x.snippet.title !== 'Private video' && x.snippet.title !== 'Deleted video').map(x => ({ id: x.contentDetails.videoId, s: x.snippet }));
  if (!raw.length) {
    let tok;
    for (let k = 0; k < 3; k++) {
      const sv = await yt('search', Object.assign({ part: 'snippet', type: 'video', channelId: ch, order: 'date', maxResults: 50 }, tok ? { pageToken: tok } : {})).catch(() => null);
      if (!sv) break;
      raw = raw.concat((sv.items || []).map(x => ({ id: x.id.videoId, s: x.snippet })));
      tok = sv.nextPageToken; if (!tok) break;
    }
  }
  let partial = false; // fiches pas toutes lues (limite du jour) : on n'enregistre pas, pour réessayer plus tard
  const full = new Map(), ids = [...new Set(raw.map(x => x.id))];
  for (let k = 0; k < ids.length; k += 50) {
    const j = await yt('videos', { part: 'snippet,contentDetails,status', id: ids.slice(k, k + 50).join(',') }).catch(() => null);
    if (!j) partial = true;
    ((j && j.items) || []).forEach(x => full.set(x.id, x));
  }
  const res = ids.map((id, i) => {
    const f = full.get(id), s = f ? f.snippet : raw.find(x => x.id === id).s;
    if (f && f.status && f.status.embeddable === false) return null;
    return mkTrack(id, decodeHTML(s.title), s.videoOwnerChannelTitle || s.channelTitle, thumb(s), Object.assign({ added: Date.parse(s.publishedAt) || 0, pos: base + i, ch, album: f ? albumOf(s.description) : '', feat: f ? featOf(s.description, s.channelTitle) : '', year: yearOf(s.description, s.publishedAt) }, f && f.contentDetails ? { dur: iso(f.contentDetails.duration) } : {}));
  }).filter(Boolean);
  res.partial = partial; return res;
}
// tout ce qu'on sait d'un artiste : infos, titres, albums (gardé en mémoire)
async function loadArtist(ch, name) {
  const j = await yt('channels', { part: 'snippet,contentDetails,statistics', id: ch });
  const c = j.items && j.items[0]; if (!c) throw new Error('none');
  const a = { name: artistName(c.snippet.title, name), av: (c.snippet.thumbnails.high || c.snippet.thumbnails.medium || {}).url, subs: +c.statistics.subscriberCount || 0, uploads: c.contentDetails.relatedPlaylists.uploads, tracks: [], albums: [] };
  const isTopic = / - Topic$/i.test(c.snippet.title);
  const [u, pl] = await Promise.all([
    channelTracks(ch, a.uploads, 3, 0),
    yt('playlists', { part: 'snippet,contentDetails', channelId: ch, maxResults: 50 }).then(async j => {
      if (j.nextPageToken) { const j2 = await yt('playlists', { part: 'snippet,contentDetails', channelId: ch, maxResults: 50, pageToken: j.nextPageToken }).catch(() => ({ items: [] })); j.items = (j.items || []).concat(j2.items || []); }
      return j;
    }).catch(() => ({ items: [] }))
  ]);
  a.tracks = u; let partial = !!u.partial;
  // pas de faux titres : directs terminés (« Live Stream »), premières, bandes-annonces, nom de chaîne en guise de titre
  const junk = x => /\blive ?stream|\bdirect\b|\bpremi[eè]re\b|\btrailer\b|\bteaser\b|\bvevo\b|^#shorts/i.test(x.raw || x.title || '') || (!isTopic && norm(x.title).replace(/\W/g, '') === norm(c.snippet.title).replace(/\W/g, ''));
  // chaîne des clips (VEVO, chaîne perso…) : on ajoute la chaîne officielle « Topic » de YouTube Music (tous les titres, avec leurs albums et années)
  if (!isTopic) {
    try {
      const tch = await topicChannelOf(a.name);
      if (tch && tch !== ch) {
        const tt = await channelTracks(tch, 'UU' + tch.slice(2), 4, 1000); partial = partial || !!tt.partial;
        const ks = new Set(tt.map(dupKey2));
        a.tracks = tt.concat(a.tracks.filter(x => !ks.has(dupKey2(x)))); // la version « album » d'abord, les clips en plus
      }
    } catch (e) {}
  }
  // un même titre d'un même album n'est montré qu'une fois (YouTube donne la version normale et la version « clean »)
  const once = new Set();
  a.tracks = a.tracks.filter(x => { if (junk(x)) return false; if (!x.album) return true; const k = norm(x.title) + '|' + norm(x.album); return !once.has(k) && once.add(k); });
  a.albums = (pl.items || []).map(p => ({ id: p.id, name: decodeHTML(p.snippet.title).replace(/^Album\s*[-·:]\s*/i, ''), th: thumb(p.snippet), count: p.contentDetails.itemCount, chName: a.name, own: false }));
  // les albums officiels (listes « OLAK5uy_ » de YouTube Music) : la chaîne ne les liste pas toujours
  const na = norm(a.name);
  const sr = await yt('search', { part: 'snippet', type: 'playlist', maxResults: 50, q: a.name + ' album' }).catch(() => ({ items: [] }));
  // page « Topic » : les albums sont souvent rangés sur la chaîne officielle du même nom (« H.E.R. » pour « H.E.R. - Topic »)
  if (isTopic) {
    const oc = (sr.items || []).find(x => x.snippet.channelId !== ch && norm(decodeHTML(x.snippet.channelTitle || '')).replace(/\s*vevo$/, '').trim() === na);
    if (oc) {
      const oj = await yt('playlists', { part: 'snippet,contentDetails', channelId: oc.snippet.channelId, maxResults: 50 }).catch(() => ({ items: [] }));
      // ses clips et titres sortis seulement là (sans ceux qu'on a déjà ; il faut « Artiste - Titre » pour écarter les vidéos sans musique)
      const ou = await uploadsOf('UU' + oc.snippet.channelId.slice(2), 3), ks = new Set(a.tracks.map(dupKey2)), inA = nameIn(a.name);
      (ou.items || []).filter(x => x.snippet.videoOwnerChannelTitle && / [-–] /.test(x.snippet.title) && inA(x.snippet.title)).forEach((x, i) => {
        const tr = mkTrack(x.contentDetails.videoId, x.snippet.title, x.snippet.videoOwnerChannelTitle, thumb(x.snippet), { added: Date.parse(x.snippet.publishedAt) || 0, pos: 2000 + i, ch: oc.snippet.channelId, album: '', year: yearOf(x.snippet.description, x.snippet.publishedAt) }), k = dupKey2(tr);
        if (junk(tr) || ks.has(k)) return; ks.add(k); a.tracks.push(tr);
      });
      (oj.items || []).forEach(p => { if (!a.albums.some(q => q.id === p.id)) a.albums.push({ id: p.id, name: decodeHTML(p.snippet.title).replace(/^Album\s*[-·:]\s*/i, ''), th: thumb(p.snippet), count: p.contentDetails.itemCount, chName: a.name, own: false }); });
    }
  }
  const found = (sr.items || []).filter(x => x.snippet.channelId === ch || (/^OLAK5uy_/.test(x.id.playlistId) && (norm(x.snippet.channelTitle || '').includes(na) || norm(x.snippet.title || '').includes(na) || / - Topic$/.test(x.snippet.channelTitle || ''))))
    .map(x => ({ id: x.id.playlistId, name: decodeHTML(x.snippet.title).replace(/^Album\s*[-·:]\s*/i, ''), th: thumb(x.snippet), count: 0, chName: a.name, own: false, album: /^OLAK5uy_/.test(x.id.playlistId) }));
  const names = new Set(a.albums.map(p => norm(p.name)));
  found.forEach(p => { if (!names.has(norm(p.name)) && !a.albums.some(q => q.id === p.id)) { names.add(norm(p.name)); a.albums.push(p); } });
  // les vrais albums d'abord, puis les autres listes de l'artiste
  a.albums.sort((x, y) => (/^OLAK5uy_/.test(y.id) ? 1 : 0) - (/^OLAK5uy_/.test(x.id) ? 1 : 0));
  // albums arrivés sans nom ou sans pochette : on redemande leurs infos à YouTube (1 point pour 50)
  const holes = a.albums.filter(p => !(p.name && p.name.trim()) || !p.th || /no_thumbnail/.test(p.th));
  if (holes.length) {
    try {
      const pj = await yt('playlists', { part: 'snippet,contentDetails', id: holes.slice(0, 50).map(p => p.id).join(','), maxResults: 50 });
      (pj.items || []).forEach(x => { const p = holes.find(h => h.id === x.id); if (!p) return; p.name = decodeHTML(x.snippet.title || '').replace(/^Album\s*[-·:]\s*/i, ''); const th = thumb(x.snippet); if (th && !/no_thumbnail/.test(th)) p.th = th; p.count = (x.contentDetails || {}).itemCount || p.count; });
    } catch (e) {}
  }
  // listes toujours sans nom ni image (supprimées, privées ou vides chez YouTube) : on ne les montre pas
  a.albums = a.albums.filter(p => p.name && p.name.trim() && (p.album || p.count !== 0)).map(p => (!p.th || /no_thumbnail/.test(p.th)) ? Object.assign(p, { th: a.av || '' }) : p);
  a.albums.forEach(p => S.plMeta[p.id] = p);
  artistCache[ch] = a; if (!partial && (a.tracks.length || a.albums.length)) memSet('artist9', ch, a, 25);
  return a;
}
async function vArtist(ch, name) {
  const v = $('#view');
  const back = `<div class="pl-top art-top"><button class="ibtn" onclick="history.length>1?history.back():location.hash='#/'">${icon('arrow_back')}</button></div>`;
  // « Dans votre bibliothèque » : seulement vos titres likés et VOS listes (pas les albums, listes d'amis ou la file de lecture)
  const myIds = new Set(myListIds());
  const inName = nameIn(name); // aussi les duos et les invités (« Daniel Caesar feat. H.E.R. »)
  const mine = [].concat(S.liked || [], ...Object.entries(S.items).filter(([id]) => myIds.has(id)).map(([, l]) => l)).filter((x, i, a) => x && (x.ch === ch || inName(x.artist) || inName(x.chName) || (!/^[\p{L}]{1,4}$/u.test(name) && inName(x.title))) && a.findIndex(y => y.vid === x.vid) === i)
    .filter((x, i, l) => l.findIndex(y => dupKey2(y) === dupKey2(x)) === i);
  if (!artistCache[ch]) { const mc = memGet('artist9', ch, 3 * 864e5); if (mc && ((mc.tracks || []).length || (mc.albums || []).length)) { mc.albums = (mc.albums || []).filter(p => p.name && p.name.trim() && !/no_thumbnail/.test(p.th || '')); artistCache[ch] = mc; mc.albums.forEach(p => S.plMeta[p.id] = p); } }
  if (!artistCache[ch]) {
    v.innerHTML = back + `<div class="ahead"><h1>${esc(name)}</h1></div>` + loadingBox();
    try { await loadArtist(ch, name); }
    catch (e) { if (e.message === 'auth') return; artistCache[ch] = { name, av: '', subs: 0, tracks: [], albums: [] }; }
    if (!location.hash.startsWith('#/artist/' + encodeURIComponent(ch))) return;
  }
  const a = artistCache[ch];
  { const f = follows(), e = f.find(x => x.ch === ch); if (e && e.name !== a.name) { e.name = a.name; LS.set('follows', f); } } // nom propre aussi dans « Mes artistes »
  const from = { type: 'artist', name: a.name };
  let h = back + `<div class="ahead">${a.av ? `<img src="${esc(a.av)}" alt="">` : ''}<h1>${esc(a.name)}</h1>${a.subs ? `<span>${esc(t('subs', fmtN(a.subs)))}</span>` : ''}</div>` +
    `<div class="pact"><button class="follow${isFollowed(ch) ? ' on' : ''}" id="ar-fol">${esc(isFollowed(ch) ? t('following') : t('follow'))}</button><span class="sp"></span><button class="ibtn" id="ar-shuf">${icon('shuffle')}</button><button class="btnplay" id="ar-play">${PLAY_SVG}</button></div>`;
  const open = S.artAll && S.artAll.ch === ch ? S.artAll : (S.artAll = { ch }); // rubriques dépliées par « Tout voir »
  if (mine.length) h += `<h2 class="sec hs"><span>${esc(t('inYourLib'))} <small class="cnt">${mine.length}</small></span>${mine.length > 5 && !open.mine ? `<button class="seeall" id="ar-mine-all">${esc(t('seeAll'))}</button>` : ''}</h2><div id="ar-mine"></div>`;
  // titres classés par année (le plus récent d'abord) ; les sorties de l'année et de l'an dernier en « Nouveautés »
  const yNow = new Date().getFullYear();
  const byYear = a.tracks.slice().sort((x, y) => (y.year || 0) - (x.year || 0) || (y.added || 0) - (x.added || 0));
  const fresh = byYear.filter(x => x.year && x.year >= yNow - 1).slice(0, 10);
  if (fresh.length) h += `<h2 class="sec">${esc(t('newTitle'))}</h2><div id="ar-new"></div>`;
  // trois rubriques : les vrais albums, les singles et participations (1 à 4 titres), puis les listes de l'artiste
  const va = virtualAlbums(a, 1), real = (a.albums || []).filter(p => !p.virtual), byY = (x, y) => (y.year || 0) - (x.year || 0) || (y.count || 0) - (x.count || 0);
  const big = p => /^OLAK5uy_/.test(p.id) && !p.count ? true : p.count > 4;
  va.concat(real).forEach(p => S.plMeta[p.id] = p);
  const albs = real.filter(p => p.album && big(p)).concat(va.filter(big)).sort(byY), sing = real.filter(p => p.album && !big(p)).concat(va.filter(p => !big(p))).sort(byY), lists = real.filter(p => !p.album);
  const card = p => `<a class="acard" href="#/pl/${encodeURIComponent(p.id)}"><img loading="lazy" src="${esc(p.th)}" alt=""><b>${esc(p.name)}</b><span>${esc((p.year ? p.year + ' · ' : '') + (p.count ? t('tracks', p.count) : t('qAlb')))}</span></a>`;
  const secs = { alb: [t('albOnly'), albs, 6], sing: [t('albSing'), sing, 4], list: [t('albLists'), lists, 4] };
  const secHtml = k => { const [ti, l, n] = secs[k]; return !l.length ? '' : `<h2 class="sec hs"><span>${esc(ti)} <small class="cnt">${l.length}</small></span>${l.length > n && !open[k] ? `<button class="seeall" data-all="${k}">${esc(t('seeAll'))}</button>` : ''}</h2><div class="agrid" id="ar-g-${k}">${(open[k] ? l : l.slice(0, n)).map(card).join('')}</div>`; };
  h += secHtml('alb');
  if (a.tracks.length) h += `<h2 class="sec">${esc(t('artistTitles'))}</h2><div id="ar-tr"></div>`;
  h += `<div id="ar-feat"></div>` + secHtml('sing') + secHtml('list');
  if (!mine.length && !a.tracks.length && !a.albums.length) h += `<div class="center">${esc(t('noResult'))}</div>`;
  v.innerHTML = h;
  fillFeats(ch, a, from);
  v.querySelectorAll('[data-all]').forEach(b => b.onclick = () => { const k = b.dataset.all; open[k] = 1; $('#ar-g-' + k).innerHTML = secs[k][1].map(card).join(''); b.outerHTML = ''; });
  $('#ar-fol').onclick = () => { toggleFollow({ ch, name: a.name, th: a.av }); const on = isFollowed(ch); const b = $('#ar-fol'); b.classList.toggle('on', on); b.textContent = on ? t('following') : t('follow'); };
  const bm = $('#ar-mine'); if (bm) { const mx = 5, dm = all => { bm.innerHTML = (all ? mine : mine.slice(0, mx)).map((x, i) => trackRow(x, i)).join(''); bindRows(bm, mine, from); };
    dm(open.mine); const mb = $('#ar-mine-all'); if (mb) mb.onclick = () => { open.mine = 1; dm(true); mb.outerHTML = ''; }; }
  const bn = $('#ar-new'); if (bn) { bn.innerHTML = fresh.map((x, i) => trackRow(x, i)).join(''); bindRows(bn, fresh, from); }
  const bt = $('#ar-tr'); if (bt) {
    const drawT = shown => { let last = -1; bt.innerHTML = shown.map((x, i) => { const y = x.year || 0, head = y && y !== last ? `<h3 class="yr">${y}</h3>` : ''; last = y; return head + trackRow(x, i); }).join('');
    bindRows(bt, byYear, from); }; const shown = open.tr ? byYear : byYear.slice(0, 15); drawT(shown); // la lecture continue sur tous les titres de l'artiste
    if (shown.length < byYear.length) { bt.insertAdjacentHTML('afterend', `<button class="opt allt" id="ar-allt">${icon('expand_more')}<span class="lb">${esc(t('allTitles', byYear.length))}</span></button>`); $('#ar-allt').onclick = e => { open.tr = 1; drawT(byYear); e.currentTarget.outerHTML = ''; }; }
  }
  const playable = mine.concat(a.tracks.filter(x => !mine.some(y => y.vid === x.vid)));
  $('#ar-play').onclick = () => playList(playable, 0, from);
  $('#ar-shuf').onclick = () => playList(playable, Math.floor(Math.random() * playable.length), from, true);
}
// Featurings : les titres où l'artiste chante avec d'autres (dans vos listes d'abord, puis sur YouTube, mémoire partagée)
async function fillFeats(ch, a, from) {
  const box = $('#ar-feat'); if (!box) return;
  const has = nameIn(a.name);
  // featuring : l'artiste avec quelqu'un d'autre, quelle que soit l'écriture (feat., ft., with, &, x, duet, « , »)
  const sep = /(\bfeat\.?|\bft\.?|\bfeaturing\b|\bwith\b|\bduet\b|\bavec\b|&|\bx\b|,|\band\b|\bet\b)/i;
  const isFeat = x => {
    const ar = norm(x.artist || ''), ti = norm(x.title || ''), all = ar + ' ' + ti;
    if (x.feat) return true;
    if (!has(all)) return false;
    if (ar && !has(ar)) return true; // titre d'un autre artiste où il apparaît
    return sep.test(String(x.artist || '')) || /[(\[]\s*(feat|ft|featuring|with|avec)\b/i.test(String(x.title || '')) || /\b(feat\.?|ft\.?|featuring|duet with|with)\s/i.test(String(x.title || ''));
  };
  const seen = new Set((a.tracks || []).filter(x => !isFeat(x)).map(x => x.vid));
  const myIds = new Set(myListIds());
  const lib = [].concat(S.liked || [], ...Object.entries(S.items).filter(([id]) => myIds.has(id)).map(([, l]) => l)).filter(x => x && x.vid && isFeat(x) && !seen.has(x.vid) && seen.add(x.vid));
  const own = (a.tracks || []).filter(x => isFeat(x) && !lib.some(y => y.vid === x.vid)).map(x => x.feat ? Object.assign({}, x, { artist: [a.name, ...x.feat.split(', ')].filter((n, i, l) => l.indexOf(n) === i).join(', ') }) : x);
  let yt0 = [];
  try {
    // deux recherches (gardées pour tout le monde), le nom entre guillemets
    const rs = await Promise.all(['"feat. ' + a.name + '"', '"' + a.name + '" feat ft'].map(q => yt('search', { part: 'snippet', type: 'video', videoCategoryId: '10', maxResults: 50, q }).catch(() => ({ items: [] }))));
    const sr = { items: [].concat(...rs.map(r => r.items || [])) };
    yt0 = (sr.items || []).map(p => mkTrack(p.id.videoId, decodeHTML(p.snippet.title), p.snippet.channelTitle, thumb(p.snippet), { ch: p.snippet.channelId }))
      .filter(x => x.vid && isFeat(x) && !isLive(x) && !isBanned(x) && !seen.has(x.vid) && seen.add(x.vid));
  } catch (e) {}
  const keys = new Set(), list = lib.concat(own, yt0).filter(x => { const k = dupKey2(x); if (keys.has(k)) return false; keys.add(k); return true; }).slice(0, 80);
  if (!list.length || !$('#ar-feat')) return;
  const open = S.artAll && S.artAll.ch === ch ? S.artAll : {}, max = 10;
  box.innerHTML = `<h2 class="sec hs"><span>${esc(t('feats'))} <small class="cnt">${list.length}</small></span>${list.length > max && !open.feat ? `<button class="seeall" id="ar-feat-all">${esc(t('seeAll'))}</button>` : ''}</h2><div id="ar-feat-l"></div>`;
  const l = $('#ar-feat-l'), draw = all => { l.innerHTML = (all ? list : list.slice(0, max)).map((x, i) => trackRow(x, i)).join(''); bindRows(l, list, Object.assign({}, from, { name: from.name + ' · ' + t('feats') })); };
  draw(open.feat);
  const fb = $('#ar-feat-all'); if (fb) fb.onclick = () => { open.feat = 1; draw(true); fb.outerHTML = ''; };
}
const fmtN = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace('.', ',') + ' M' : n >= 1e3 ? Math.round(n / 1e3) + ' k' : String(n);

function share(title, url, text) {
  if (navigator.share) navigator.share(text ? { title, text, url } : { title, url }).catch(() => {});
  else { navigator.clipboard && navigator.clipboard.writeText((text ? text + ' ' : '') + url); toast(t('copied')); }
}
// Envoyer un titre ou une liste à un ami, avec un petit mot au choix
const WORDS = ['listen', 'fire', 'crazy', 'foryou', 'think', 'gem', 'car', 'dance', 'chill', 'classic'];
function shareSheet(o) {
  sheet(`<h4>${esc(t('sendTitle'))}</h4><div class="sub">${esc(o.title)}</div><div class="words">` +
    WORDS.map(w => `<button class="word" data-w="${w}">${esc(t('w_' + w))}</button>`).join('') +
    `</div><button class="opt" data-w="">${icon('share')}<span class="lb">${esc(t('sendNoWord'))}</span></button>`,
    async e => {
      const b = e.target.closest('[data-w]'); if (!b) return; closeSheet();
      const w = b.dataset.w, me = ((S.me && S.me.name) || '').trim().split(/\s+/)[0] || '';
      let url;
      if (o.vid) url = location.origin + '/s/' + o.vid;
      else if (o.snapshot) {
        // liste perso (souvent privée sur YouTube) : on envoie une copie, que l'ami peut écouter
        toast(t('sendPrep'));
        try {
          const r = await fetch('/api/shared', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ name: o.title, th: o.th, by: me, word: w, items: o.list.slice(0, 300).map(x => ({ vid: x.vid, title: x.title, artist: x.artist, th: x.th, dur: x.dur || 0 })) }) });
          const j = await r.json(); if (!j.id) throw new Error('x');
          url = location.origin + '/l/' + j.id;
        } catch (err) { return toast(t('errLoad')); }
      } else url = location.origin + '/l/' + o.id;
      const qs = [w ? 'm=' + w : '', w && me ? 'f=' + encodeURIComponent(me) : ''].filter(Boolean).join('&');
      share(o.title, url + (qs ? '?' + qs : ''), w ? t('w_' + w) : '');
    });
}
// le petit mot reçu, affiché en haut du titre ou de la liste
function shareMsgHTML() {
  const m = S.shareMsg; if (!m || !m.m || !WORDS.includes(m.m) || (location.hash.slice(1).split('?')[0] !== m.path)) return '';
  return `<div class="smsg"><span class="av">${esc((m.f || '♪').slice(0, 1).toUpperCase())}</span><div><small>${esc(m.f ? t('saysToYou', m.f) : t('aFriend'))}</small><b>${esc(t('w_' + m.m))}</b></div></div>`;
}

/* ---------- J'aime ---------- */
// après un j'aime ou un ajout : les pages qui montrent « votre bibliothèque » se mettent à jour tout de suite, sans perdre la place
function refreshLibViews() {
  if (!/^#\/(artist|library|liked|pl\/LIKED)/.test(location.hash) || $('#sheet')) { refreshLibViews.pending = true; return; }
  const y = scrollY; clearTimeout(refreshLibViews.t);
  refreshLibViews.t = setTimeout(() => { route(true); requestAnimationFrame(() => scrollTo(0, y)); }, 250);
}
async function toggleLike(tr) {
  const was = S.likedSet.has(tr.vid);
  if (was) { S.likedSet.delete(tr.vid); if (S.liked) S.liked = S.liked.filter(x => x.vid !== tr.vid); }
  else { S.likedSet.add(tr.vid); if (S.liked) S.liked.unshift(Object.assign({}, tr, { added: (S.liked[0] ? S.liked[0].added : 0) + 1 })); }
  markRows(); updateLikeBtns(); if (P.q[P.i]) renderInLists(P.q[P.i]); toast(t(was ? 'unlikedOk' : 'likedOk')); refreshLibViews();
  const rating = was ? 'none' : 'like';
  const queue = () => { const q = LS.get('likeQ', []).filter(x => x.vid !== tr.vid); q.push({ vid: tr.vid, r: rating, tr: { vid: tr.vid, title: tr.title, artist: tr.artist, th: tr.th, ch: tr.ch, chName: tr.chName, dur: tr.dur } }); LS.set('likeQ', q.slice(-200)); };
  // limite YouTube atteinte : le cœur reste comme vous l'avez mis, Mixo l'envoie à YouTube dès que la limite revient
  if (searchPaused()) { queue(); return; }
  try { await yt('videos/rate', { id: tr.vid, rating }, { method: 'POST' }); LS.set('likeQ', LS.get('likeQ', []).filter(x => x.vid !== tr.vid)); }
  catch (e) {
    if (e.message === 'quota') { queue(); return; }
    if (was) S.likedSet.add(tr.vid); else S.likedSet.delete(tr.vid);
    markRows(); updateLikeBtns(); if (e.message !== 'auth') toast(t('errLoad'));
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
const P = { cur: null, tick: 0, cued: false, restoreT: 0, q: [], orig: null, i: -1, from: null, chunk: 0, clen: 0, ready: false, yt: null, playing: false, pending: null, counted: '', rep: LS.get('rep', 'off'), shuf: false, skip: false, prevI: -1 };
const CH = 150;
// le titre en erreur est celui où YouTube vient d'arriver (P.i peut encore être l'ancien)
// YouTube est passé tout seul au titre suivant, qui est bloqué : on se cale dessus (jamais en arrière)
function onYTError(e) {
  dg('err', (e && e.data) + ' i' + P.i);
  P.errCode = e && e.data;
  try { const k = P.yt.getPlaylistIndex(), i = k >= 0 ? qAt(k) : null; if (i != null && i > P.i && !P.skip) { P.i = i; updateNow(); } } catch (e) {}
  playAlt();
}
function loadYT() {
  if (DEMO) return;
  window.onYouTubeIframeAPIReady = () => {
    P.yt = new YT.Player('yt', {
      width: '100%', height: '100%',
      playerVars: { playsinline: 1, controls: 0, rel: 0, disablekb: 1, iv_load_policy: 3, fs: 0 },
      events: {
        onReady: () => { P.ready = true; if (P.pending) { const f = P.pending; P.pending = null; f(); } },
        onStateChange: onYTState,
        onError: onYTError
      }
    });
  };
  const s = document.createElement('script'); s.src = 'https://www.youtube.com/iframe_api'; document.head.appendChild(s);
}
// Titre bloqué par sa maison de disques (lecture hors YouTube interdite) : on joue la version audio officielle du même titre
// passer au titre suivant après une erreur : on recharge le lecteur (en erreur, il n'obéit plus à « titre suivant »)
function skipErr() {
  P.errRun = (P.errRun || 0) + 1;
  if (P.errRun > 15) { P.playing = false; updatePlayBtns(); return; }
  if (P.i + 1 >= P.q.length) return endOfQueue();
  P.i++; updateNow(); P.skip = true; loadChunk(P.i, 0);
}
async function playAlt() {
  const tr = P.q[P.i];
  if (!tr) return skipErr();
  P.altTried = P.altTried || new Set();
  // jamais lisible : supprimé / privé (100) ou interdit hors YouTube (101, 150)
  const sure = [100, 101, 150].includes(+P.errCode);
  if (P.altTried.has(tr.vid)) { if (sure && (tr.altOf || LS.get('alt', {})[tr.vid] === null)) markDead(tr.vid, tr.altOf); toast(t('unavailable')); return skipErr(); }
  P.altTried.add(tr.vid);
  const cache = LS.get('alt', {});
  let alt = cache[tr.vid];
  // limite YouTube atteinte : pas de recherche possible, on passe tout de suite au suivant (écran éteint compris)
  if (alt === undefined && searchPaused()) { toast(t('unavailable')); return skipErr(); }
  if (alt === undefined) {
    toast(t('findingAlt'));
    let searched = false;
    try { const tp = await resolveTopic(tr); searched = true; alt = tp && tp.vid && tp.vid !== tr.vid ? tp.vid : null; cache[tr.vid] = alt; LS.set('alt', cache); }
    catch (e) { alt = undefined; }
    if (!searched) alt = null;
  } 
  // aucune autre version sur YouTube : ce titre ne sera jamais lisible, on le retire des listes
  if (sure && cache[tr.vid] === null && P.q[P.i] === tr) markDead(tr.vid);
  if (!alt || P.altTried.has(alt) || P.q[P.i] !== tr) { if (P.q[P.i] === tr) { toast(t('unavailable')); skipErr(); } return; }
  P.altTried.add(alt);
  P.q[P.i] = Object.assign({}, tr, { vid: alt, altOf: tr.vid, th: `https://i.ytimg.com/vi/${alt}/hqdefault.jpg`, chName: tr.artist + ' - Topic', raw: tr.title });
  // liste importée à moi : on garde la version qui marche pour la prochaine fois
  if (sure) Object.keys(S.items).filter(id => (S.plMeta[id] || {}).mineImp || LS.get('myImp', []).includes(id)).forEach(id => { const it = S.items[id].find(x => x.vid === tr.vid); if (it) { it.vid = alt; saveMatched(id); noteList(id); } });
  loadChunk(P.i, 0); updateNow();
}
function shuffleArr(a) { for (let i = a.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[a[i], a[j]] = [a[j], a[i]]; } return a; }
// Mix à partir d'un titre : le mix « sans fin » que YouTube crée pour ce titre (liste RD…).
// Quand il se termine, on relance un mix à partir du dernier morceau : la musique ne s'arrête pas.
function startMix(seed, cont, label) {
  const lbl = label || (cont && P.mix ? P.mix.label : null);
  const from = { type: 'mix', name: lbl || t('mixName', (cont && P.mix ? P.mix.first : seed).title) };
  const first = cont && P.mix ? P.mix.first : seed;
  if (DEMO || !P.ready) { P.mix = { seed, first, label: lbl, built: true }; return fallbackMix(seed, from); }
  const played = cont && P.mix && P.mix.played ? P.mix.played : new Set();
  played.add(seed.vid);
  P.cued = false; P.mix = { seed, first, label: lbl, built: false, tries: 0, played };
  if (!cont) {
    // le titre choisi démarre tout de suite, la suite (triée) arrive derrière
    P.q = [seed]; P.orig = [seed]; P.i = 0; P.shuf = false; P.from = from;
    loadChunk(0, 0); P.playing = true; updateNow(); markRows(); watchStart();
    toast(t('mixStarted'));
  }
  cleanMix(seed, from, cont).catch(() => null).then(ok => {
    if (ok || !P.mix || P.mix.seed !== seed) return;
    // plan B : le mix YouTube tel quel (les lives sont passés à la lecture)
    P.q = [seed]; P.orig = [seed]; P.i = 0; P.shuf = false; P.from = from; P.chunk = 0; P.clen = 1; P.map = null; P.skip = true;
    P.yt.loadPlaylist({ list: 'RD' + seed.vid, listType: 'playlist', index: cont ? 1 : 0 });
    P.playing = true; updateNow(); markRows(); watchStart();
    setTimeout(() => buildMix(seed, from), 2500);
  });
}
// suite du mix sans lives, reprises, titres masqués, doublons ni titres déjà passés dans ce mix
async function cleanMix(seed, from, cont) {
  const ids = await mixIds(seed.vid);
  if (!ids.length || !P.mix || P.mix.seed !== seed) return false;
  const det = await detailsOf(ids.filter(id => !P.mix.played.has(id)));
  if (!P.mix || P.mix.seed !== seed) return true;
  const keys = new Set([dupKey(seed)]), rest = [];
  det.forEach(x => { const k = dupKey(x); if (keys.has(k) || isBanned(x) || (avoidLive() && isLive(x)) || (x.dur && (x.dur > 900 || x.dur < 60))) return; keys.add(k); rest.push(x); });
  if (rest.length < 3) return false;
  rest.forEach(x => P.mix.played.add(x.vid));
  P.mix.built = true;
  if (cont) { playList(rest, 0, from, false, true); return true; }
  if (P.q[0] !== seed) return true;
  P.q = [seed].concat(rest); P.base = P.q.slice(0, 30);
  P.orig = P.q.slice(); updateNow(); markRows(); saveNow();
  return true;
}
async function buildMix(seed, from) {
  if (!P.mix || P.mix.seed !== seed) return;
  let ids = [];
  try { ids = (P.yt.getPlaylist && P.yt.getPlaylist()) || []; } catch (e) {}
  if (!ids.length) { if (++P.mix.tries < 3) return setTimeout(() => buildMix(seed, from), 2500); return fallbackMix(seed, from); }
  const map = new Map();
  try {
    for (let k = 0; k < ids.length; k += 50) {
      const j = await yt('videos', { part: 'snippet,contentDetails', id: ids.slice(k, k + 50).join(',') });
      (j.items || []).forEach(x => map.set(x.id, mkTrack(x.id, x.snippet.title, x.snippet.channelTitle, thumb(x.snippet), { added: 0, pos: 0, ch: x.snippet.channelId, dur: iso(x.contentDetails.duration) })));
    }
  } catch (e) { return; }
  if (!P.mix || P.mix.seed !== seed) return;
  P.q = ids.map((id, n) => Object.assign(map.get(id) || { vid: id, title: '', artist: '', th: `https://i.ytimg.com/vi/${id}/mqdefault.jpg` }, { pos: n }));
  P.orig = P.q.slice(); P.chunk = 0; P.clen = ids.length; P.map = null; P.mix.built = true;
  try { P.i = Math.max(0, P.yt.getPlaylistIndex()); } catch (e) {}
  updateNow(); markRows(); saveNow();
}
// si YouTube ne donne pas de mix pour ce titre : titres du même artiste
async function fallbackMix(seed, from) {
  try {
    const sr = await yt('search', { part: 'snippet', type: 'video', videoCategoryId: '10', maxResults: 25, q: seed.artist });
    const list = [seed].concat((sr.items || []).filter(x => x.id.videoId !== seed.vid).map((x, n) => mkTrack(x.id.videoId, decodeHTML(x.snippet.title), x.snippet.channelTitle, thumb(x.snippet), { added: 0, pos: n + 1, ch: x.snippet.channelId })).filter(x => !(avoidLive() && isLive(x)) && !isBanned(x)));
    playList(list, P.mix && P.mix.seed !== P.mix.first ? 1 : 0, from, false, true);
    if (P.mix) P.mix.built = true;
  } catch (e) { if (e.message !== 'auth' && e.message !== 'quota') toast(t('errLoad')); }
}

// Reprise : la lecture en cours (titre, position, suite de la liste) est gardée sur le téléphone
function saveNow(pos) {
  if (!P.q.length || P.i < 0) return;
  const a = Math.max(0, P.i - 20), q = P.q.slice(a, P.i + 180).map(x => ({ vid: x.vid, title: x.title, artist: x.artist, th: x.th, ch: x.ch, chName: x.chName, dur: x.dur, raw: x.raw, wk: x.wk, wkT: x.wkT }));
  LS.set('now', { q, i: P.i - a, from: P.from, t: pos != null ? pos : (P.ready && !P.cued && P.yt.getCurrentTime ? P.yt.getCurrentTime() : P.cued ? P.restoreT : ((LS.get('now', {}) || {}).t || 0)), shuf: P.shuf });
}
function restoreNow() {
  const n = LS.get('now', null);
  if (!n || !n.q || !n.q.length || P.q.length) return;
  P.q = n.q; P.orig = n.q.slice(); P.i = Math.min(n.i, n.q.length - 1); P.from = n.from; P.shuf = !!n.shuf;
  P.restoreT = Math.max(0, (n.t || 0) - 2); P.cued = true; P.playing = false;
  updateNow(); markRows();
  const tr = P.q[P.i]; if (tr && tr.dur) paintProg(P.restoreT / tr.dur, P.restoreT, tr.dur); else $('#p-cur').textContent = fmt(P.restoreT);
}
addEventListener('pagehide', () => saveNow());
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { saveNow(); P.hideT = Date.now(); P.playAtHide = !!P.playing; P.resumeTries = 0; }
  else setTimeout(() => { try { if (P.ready && P.playing && !P.cued && P.yt.getPlayerState() === 2) { P.playing = false; updatePlayBtns(); markRows(); } if (P.growLater) { P.growLater = false; growChunk(); } prepareAhead(); } catch (e) {} }, 600);
});
// iPhone : en sortant de l'appli, le téléphone met la vidéo en pause tout seul. On relance aussitôt
// (seulement juste après la sortie, et jamais si c'est vous qui avez mis pause).
function autoResume() {
  if (P.userPause || P.cued || (P.resumeTries || 0) >= 4) return false;
  // pause juste après la sortie de l'appli (iPhone), ou juste au début d'un titre (le téléphone a bloqué le départ)
  const afterHide = document.hidden && P.playAtHide && Date.now() - (P.hideT || 0) < 4000;
  const atStart = Date.now() - (P.startT || 0) < 3000;
  if (!afterHide && !atStart) return false;
  P.resumeTries = (P.resumeTries || 0) + 1; dg('autoresume', P.resumeTries);
  setTimeout(() => { try { if (P.yt.getPlayerState() !== 1) P.yt.playVideo(); } catch (e) {} }, 250);
  return true;
}
function playList(list, idx, from, shuffle, keepMix) {
  P.cued = false; P.sleepStop = false; keepAlive(true); if (!keepMix) P.mix = null;
  if (!list || !list.length) return;
  // jamais deux fois le même titre dans la file (même vidéo, ou même chanson en clip et en audio)
  { const want = list[idx], sv = new Set(), sk = new Set();
    const uniq = list.filter(x => { if (!x) return false; const kv = x.vid || '', kk = x.title ? dupKey2(x) : ''; if (x === want) { kv && sv.add(kv); kk && sk.add(kk); return true; } if ((kv && sv.has(kv)) || (kk && sk.has(kk))) return false; kv && sv.add(kv); kk && sk.add(kk); return true; });
    if (uniq.length !== list.length) { list = uniq; idx = Math.max(0, list.indexOf(want)); } }
  if (list.some(x => !x.vid)) {
    // liste importée : on garde tous les titres ; ceux pas encore retrouvés sur YouTube le sont au moment de les jouer
    const want = list[idx];
    if (want && !want.vid) { findNow(want).then(ok => { if (ok) { keepFound(); playList(list, list.indexOf(want), from, shuffle, keepMix); } }); return; }
  }
  let q = list.slice(); P.orig = q.slice();
  // titres choisis par la personne : la suite automatique part toujours d'eux (jamais des titres ajoutés), sinon elle dérive
  if (!keepMix || !P.base) P.base = list.filter(x => x && x.vid).slice(0, 300);
  P.shuf = !!shuffle;
  if (shuffle) { const first = q.splice(idx, 1)[0]; shuffleArr(q); q.unshift(first); idx = 0; }
  P.q = q; P.i = idx; P.from = from;
  if (from && from.type === 'pl') { const pp = LS.get('plPlayed', {}); pp[from.id] = Date.now(); LS.set('plPlayed', pp); }
  loadChunk(idx, 0);
  P.playing = true; updateNow(); markRows(); watchStart();
  P.aheadFor = 0; setTimeout(prepareAhead, 4000);
}
function loadChunk(i, start, tries) {
  dg('load', i + (document.hidden ? ' fond' : ''));
  P.cued = false;
  if (!P.ready) { P.pending = () => loadChunk(i, start); return; }
  const tr = P.q[i]; if (!tr) return;
  if (!tr.vid) {
    // titre importé pas encore retrouvé : on le cherche, sinon on passe au suivant
    P.i = i; updateNow(); clearTimeout(P.wantT);
    findNow(tr, (tries || 0) > 0).then(ok => {
      if (P.q[i] !== tr) return;
      if (ok) { keepFound(); loadChunk(i, start); return; }
      tr.nomatch = true;
      if (!tr.qfail && (tries || 0) < 3 && i + 1 < P.q.length) { loadChunk(i + 1, 0, (tries || 0) + 1); return; }
      // limite YouTube atteinte ou titres introuvables : on passe au prochain titre déjà retrouvé
      let j = i + 1; while (j < P.q.length && !P.q[j].vid) j++;
      if (j < P.q.length) { P.i = j; updateNow(); loadChunk(j, 0); }
      else endOfQueue();
      if (tr.qfail) limitNotice();
    });
    return;
  }
  // on ne charge que les titres déjà retrouvés, à la suite (YouTube passe tout seul de l'un à l'autre)
  const m = buildMap(i); setMap(m);
  P.skip = true;
  P.yt.loadPlaylist(m.map(k => P.q[k].vid), m.indexOf(i), start || 0);
  P.yt.setLoop(false);
  checkLoaded(i, start, 0);
  kickPlay();
}
// le titre est chargé mais ne démarre pas (téléphone en veille, appli en arrière-plan) : on relance
function kickPlay() {
  clearTimeout(P.kickT);
  P.kickT = setTimeout(() => {
    try { const st = P.yt.getPlayerState(); dg('kick', st); if (!P.userPause && !P.cued && (st === -1 || st === 5 || st === 2)) { P.yt.playVideo(); if (!document.hidden) watchStart(); } } catch (e) {}
  }, 2500);
}
// Le téléphone affiche le nouveau titre tout de suite ; on vérifie que YouTube joue vraiment ce titre,
// sinon (l'ancien morceau continue) on relance, puis on le charge seul.
function checkLoaded(i, start, n) {
  const want = P.q[i] && P.q[i].vid;
  clearTimeout(P.chkT);
  P.chkT = setTimeout(() => {
    if (!P.ready || P.cued || !want || !P.q[P.i] || P.q[P.i].vid !== want) return;
    let cur = ''; try { cur = (P.yt.getVideoData() || {}).video_id || ''; } catch (e) {}
    if (!cur || cur === want) return;
    if (n === 0) {
      const m = buildMap(P.i); setMap(m);
      P.skip = true; P.yt.loadPlaylist(m.map(k => P.q[k].vid), m.indexOf(P.i), start || 0);
      checkLoaded(P.i, start, 1);
    } else if (n === 1) {
      setMap([P.i]); P.skip = true;
      P.yt.loadPlaylist([want], 0, start || 0);
      checkLoaded(P.i, start, 2);
    }
  }, 1800);
}
function onYTState(e) {
  const st = e.data;
  try { dg('st', st + ' i' + P.i + ' k' + P.yt.getPlaylistIndex() + ' ' + ((P.yt.getVideoData() || {}).video_id || '')); } catch (er) { dg('st', st); }
  if ((st === -1 || st === 5) && P.playing && !P.userPause) kickPlay();
  if (st === 1 && P.sleepStop) { try { P.yt.pauseVideo(); } catch (e) {} return; }
  if (st === 1 && Band.S.on) Band.stop(); // une vidéo démarre : le groupe du studio se tait
  if (st === 1 && !P.userPause) keepAlive(true);
  if (st === 1) {
    // le titre en cours d'après la VRAIE vidéo jouée (la position dans le lecteur peut être fausse juste après un rechargement)
    let idx = qAt(P.yt.getPlaylistIndex());
    try {
      const vid = (P.yt.getVideoData() || {}).video_id;
      if (vid && !(P.q[idx] && P.q[idx].vid === vid)) {
        const cand = (P.map || []).filter(i => P.q[i] && P.q[i].vid === vid);
        if (cand.length) idx = cand.reduce((a, b) => Math.abs(b - P.i) < Math.abs(a - P.i) ? b : a);
      }
    } catch (e) {}
    if (idx !== P.i && P.rep === 'one' && !P.skip && P.prevI >= 0 && kOf(P.prevI) >= 0) { P.skip = true; P.yt.playVideoAt(kOf(P.prevI)); return; }
    P.skip = false; P.errRun = 0; P.userPause = false; if (P.startV !== idx) { P.startV = idx; P.startT = Date.now(); P.resumeTries = 0; } P.i = idx; P.prevI = idx; P.playing = true; P.want = false; $('.art').classList.remove('needtap');
    const tr = P.q[P.i];
    if (tr && autoCtx() && (isBanned(tr) || (avoidLive() && isLive(tr))) && (P.liveSkips || 0) < 25 && P.i + 1 < P.q.length) {
      P.liveSkips = (P.liveSkips || 0) + 1; if (P.liveSkips === 1 && isLive(tr)) toast(t('liveSkipped'));
      P.skip = true; P.yt.nextVideo(); return;
    }
    P.liveSkips = 0;
    if ((P.rate || 1) !== 1) { try { if (P.yt.getPlaybackRate() !== P.rate) P.yt.setPlaybackRate(P.rate); } catch (e) {} }
    if (P.q[P.i + 1] && !P.q[P.i + 1].vid) findAhead(P.i + 1);
    prepareAhead();
    if (tr && P.counted !== P.i + tr.vid) { P.counted = P.i + tr.vid; noteListen(P.cur); const aid = tr.wk && tr.wk !== tr.vid; P.cur = aid ? null : { tr, max: 0, dur: tr.dur || 0 }; if (!aid) countPlay(tr); } // les backing tracks et tutos ne comptent pas dans vos goûts
    updateNow(); markRows(); saveNow();
  } else if (st === 2) { if (autoResume()) return; P.playing = false; updatePlayBtns(); markRows(); saveNow(); }
  else if (st === 0 && P.sleepEnd) { sleepNow(); }
  else if (st === 0 && loopEnded()) { /* boucle de travail : on repart au début du passage */ }
  else if (st === 0 && P.q[P.i] && P.q[P.i].wk) { P.yt.seekTo(0); P.yt.playVideo(); } // backing track, tuto… : on rejoue le même
  else if (st === 0) {
    const last = P.yt.getPlaylistIndex() === P.clen - 1;
    if (P.rep === 'one') { P.yt.seekTo(0); P.yt.playVideo(); return; }
    if (last) {
      const after = qAt(P.clen - 1) + 1;
      if (after < P.q.length) loadChunk(after, 0);
      else endOfQueue();
    }
  }
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = P.playing ? 'playing' : 'paused';
}
// fin de la liste : la musique ne s'arrête jamais. On enchaîne sur un mix du dernier titre (comme YouTube),
// ou on reprend la liste si « répéter » est activé.
function endOfQueue() {
  dg('fin-liste', P.q.length);
  if (P.rep === 'all' && !P.mix) return loadChunk(0, 0);
  if (P.from && P.from.type === 'flow') return flowAgain();
  // fin de la liste sans suite prête : on prend la suite « dans l'esprit de la liste », sinon un mix
  if (!P.endTry || P.endTry !== P.q.length) {
    P.endTry = P.q.length; const len = P.q.length;
    return listNext().then(l => {
      if (P.q.length !== len) return;
      if (l.length >= 3) { appendQueue(l); P.i = len; updateNow(); P.skip = true; loadChunk(P.i, 0); }
      else endOfQueue();
    }).catch(() => endOfQueue());
  }
  const seed = seedTrack();
  if (seed && seed.vid) {
    const was = !!P.mix, heard = P.q.map(x => x.vid).filter(Boolean);
    if (!was) toast(t('autoMix'));
    startMix(seed, true);
    if (P.mix && P.mix.played) heard.forEach(v => P.mix.played.add(v));
  }
  else { P.playing = false; updatePlayBtns(); }
}
// avant « suivant » / « précédent » : on se recale sur la vidéo qui joue vraiment
function syncIdx() {
  try {
    const vid = (P.yt.getVideoData() || {}).video_id;
    if (!vid || (P.q[P.i] && P.q[P.i].vid === vid)) return;
    const cand = (P.map || P.q.map((_, i) => i)).filter(i => P.q[i] && P.q[i].vid === vid);
    if (cand.length) P.i = cand.reduce((a, b) => Math.abs(b - P.i) < Math.abs(a - P.i) ? b : a);
  } catch (e) {}
}
function next() {
  dg('next', P.i); keepAlive(true);
  if (!P.q.length) return;
  P.sleepStop = false;
  if (P.ready && !P.cued) syncIdx();
  if (P.i + 1 >= P.q.length) return endOfQueue();
  P.skip = true;
  const k = P.ready ? kOf(P.i + 1) : -1;
  P.i++; updateNow();
  if (k >= 0) P.yt.playVideoAt(k); else loadChunk(P.i, 0);
}
function prev() {
  dg('prev', P.i); keepAlive(true);
  if (!P.q.length) return;
  P.sleepStop = false;
  if (P.ready && !P.cued) syncIdx();
  if (P.ready && P.yt.getCurrentTime && P.yt.getCurrentTime() > 3) { P.yt.seekTo(0); return; }
  if (P.i <= 0) { P.ready && P.yt.seekTo(0); return; }
  P.skip = true;
  const k = P.ready ? kOf(P.i - 1) : -1;
  P.i--; updateNow();
  if (k >= 0) P.yt.playVideoAt(k); else loadChunk(P.i, 0);
}
function toggle() {
  dg("toggle", P.playing ? "pause" : "play");
  if (!P.ready || !P.q.length) return;
  if (P.cued) { keepAlive(true); P.playing = true; loadChunk(P.i, P.restoreT || 0); updatePlayBtns(); watchStart(); return; }
  if (P.yt.getPlayerState() === 1) { P.want = false; P.userPause = true; P.yt.pauseVideo(); keepAlive(false); } else { P.userPause = false; P.sleepStop = false; keepAlive(true); P.yt.playVideo(); watchStart(); }
}
// Certains navigateurs bloquent le son lancé depuis l'appli : si rien ne démarre,
// on ouvre le lecteur et on laisse appuyer sur le ▶ de la vidéo elle-même (toujours accepté).
function watchStart() {
  P.want = true; clearTimeout(P.wantT);
  P.wantT = setTimeout(() => {
    if (!P.want || !P.ready) return;
    const st = P.yt.getPlayerState();
    if (st === 1 || st === 3) return;
    P.playing = false; updatePlayBtns(); markRows();
    $('.art').classList.add('needtap');
    if (!$('#player').classList.contains('open')) openPlayer();
    toast(t('tapVideo'));
  }, 2200);
}
function paintPageShuf() { const b = $('#pl-shuf'); if (b) b.classList.toggle('on', !!(P.shuf && P.from && P.from.id === b.dataset.id)); }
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
  trackPlay(tr);
  const p = LS.get('plays', {}); p[tr.vid] = (p[tr.vid] || 0) + 1; LS.set('plays', p);
  let h = LS.get('hist', []).filter(x => x.vid !== tr.vid);
  h.unshift({ vid: tr.vid, title: tr.title, artist: tr.artist, th: tr.th, ch: tr.ch, chName: tr.chName, added: Date.now(), pos: 0 });
  LS.set('hist', h.slice(0, 50));
}
// type-rhythm-sync · font-weight-pump : chaque lettre du titre grossit sur le temps puis revient (du centre vers les bords).
// Chaque lettre a une place réservée à sa taille la plus grasse : la ligne ne bouge pas.
function pumpTitle(txt) {
  txt = String(txt || '');
  if (/[\u0600-\u06FF]/.test(txt) || txt.length > 60) return esc(txt);
  const ch = [...txt], mid = (ch.length - 1) / 2;
  return ch.map((c, i) => c === ' ' ? ' ' : `<span class="pc" style="--d:${Math.round(Math.abs(i - mid) / Math.max(1, mid) * 70)}ms"><b aria-hidden="true">${esc(c)}</b><i>${esc(c)}</i></span>`).join('');
}
const PLAY_SVG = '<svg class="lp" viewBox="0 0 100 100" aria-hidden="true"><polygon points="37,30 75,50 37,70" fill="#0B0B0E" stroke="#0B0B0E" stroke-width="9" stroke-linejoin="round"/></svg>';
const PAUSE_SVG = '<svg class="lp" viewBox="0 0 100 100" aria-hidden="true"><rect x="33" y="29" width="12" height="42" rx="4.5" fill="#0B0B0E"/><rect x="55" y="29" width="12" height="42" rx="4.5" fill="#0B0B0E"/></svg>';
function updatePlayBtns() {
  appState();
  if (!P.playing && newBuild) { clearTimeout(updatePlayBtns.t); updatePlayBtns.t = setTimeout(maybeReload, 4000); } // nouvelle version en attente : on l'installe à la pause
  $('#player').classList.toggle('playing', !!P.playing);
  const ic = P.playing ? 'pause' : 'play_arrow';
  $('#p-play').innerHTML = P.playing ? PAUSE_SVG : PLAY_SVG;
  updFlowCard();
  const mp = $('#m-play'); if (mp) mp.innerHTML = icon(ic, 1);
}
function updateLikeBtns() {
  const tr = P.q[P.i]; if (!tr) return;
  const on = S.likedSet.has(tr.vid);
  const b = $('#p-like'); b.classList.toggle('liked', on); b.innerHTML = icon('favorite', on);
  const m = $('#m-like'); if (m) { m.classList.toggle('liked', on); m.innerHTML = icon('favorite', on); }
}
// « Dans vos listes » : les listes de la personne qui contiennent déjà ce titre
function myListIds() {
  const own = (S.playlists || []).filter(p => p.own !== false).map(p => p.id);
  const imp = Object.keys(S.plMeta).filter(id => (S.plMeta[id] || {}).mineImp || LS.get('myImp', []).includes(id));
  return own.concat(imp);
}
// mémoire sur le téléphone : quels titres sont dans quelles listes (pour afficher les listes tout de suite)
let plIdx = null, plIdxT = 0;
function getIdx() { if (!plIdx) plIdx = LS.get('plIdx', {}) || {}; return plIdx; }
function noteList(id) {
  const L = S.items[id]; if (!L) return;
  const meta = (S.playlists || []).find(p => p.id === id) || S.plMeta[id] || {};
  getIdx()[id] = { n: meta.name || '', th: (LS.get('covers', {})[id]) || meta.th || '', v: L.map(x => x.vid || ('t:' + dupKey(x))) };
  clearTimeout(plIdxT); plIdxT = setTimeout(() => LS.set('plIdx', plIdx), 1500);
}
// image d'une liste : la même partout (bibliothèque, accueil, lecteur, « Ajouter à une liste ») :
// la pochette choisie par la personne, sinon celle de la liste, sinon la copie gardée sur le téléphone
function listCover(id) {
  const p = (S.playlists || []).find(x => x.id === id) || S.plMeta[id] || {}, ix = getIdx()[id] || {};
  return (LS.get('covers', {})[id]) || p.th || (S.plMeta[id] || {}).th || ix.th || '';
}
function myListMeta(id) {
  const p = (S.playlists || []).find(x => x.id === id) || S.plMeta[id] || {}, ix = getIdx()[id] || {};
  return { name: p.name || ix.n || '', th: listCover(id), imp: /^MX/.test(id) };
}
// nombre réel de titres (une liste importée peut perdre les titres introuvables sur YouTube)
function realCount(p) { const L = S.items[p.id]; if (L) return L.length; const ix = getIdx()[p.id]; return ix && ix.v ? ix.v.length : p.count; }
// le titre joue depuis cette liste : il y est forcément (sauf si on vient de l'en retirer)
const goneFrom = new Set();
const fromHas = (id, tr) => !!(P.from && P.from.type === 'pl' && P.from.id === id && !tr.cont && (P.orig || []).includes(tr) && !goneFrom.has(id + '|' + (tr.vid || dupKey(tr))));
function listHas(id, tr) {
  if (listHas0(id, tr)) return true;
  return fromHas(id, tr);
}
function listHas0(id, tr) {
  const k = dupKey(tr);
  if (S.items[id]) return S.items[id].some(x => (x.vid && x.vid === tr.vid) || dupKey(x) === k);
  const ix = getIdx()[id]; return !!(ix && ix.v && (ix.v.includes(tr.vid) || ix.v.includes('t:' + k)));
}
function renderInLists(tr) {
  const box = $('#p-in'); if (!box || !tr) return;
  const played = LS.get('plPlayed', {});
  const ids = [...new Set(myListIds().concat(Object.keys(getIdx()).filter(id => (LS.get('myPl', []).includes(id) || LS.get('myImp', []).includes(id)))))];
  if (P.from && P.from.type === 'pl' && !ids.includes(P.from.id) && (LS.get('myImp', []).includes(P.from.id) || (S.plMeta[P.from.id] || {}).mineImp)) ids.unshift(P.from.id);
  const inIds = ids.filter(id => listHas(id, tr));
  // un toucher = retirer (liste en vert) ou ajouter (liste grise) ; les listes les plus écoutées sont proposées
  // suggestions : d'abord les listes où j'ai ajouté des titres le plus récemment, puis les dernières créées, puis les plus écoutées
  const used = LS.get('plUsed', {}), posOf = id => { const k = (S.playlists || []).findIndex(p => p.id === id); return k < 0 ? 999 : k; };
  const others = ids.filter(id => !inIds.includes(id)).sort((a, b) => (used[b] || 0) - (used[a] || 0) || posOf(a) - posOf(b) || (played[b] || 0) - (played[a] || 0)).slice(0, Math.max(0, (innerHeight < 800 ? 2 : 4) - inIds.length));
  const shown = inIds.concat(others), names = shown.map(id => myListMeta(id).name);
  // deux listes du même nom : on précise laquelle est importée
  const label = id => { const m = myListMeta(id); return names.filter(n => n === m.name).length > 1 && m.imp ? m.name + ' · ' + t('importedS') : m.name; };
  const chip = (id, on) => { const m = myListMeta(id);
    return `<button class="chip lc${on ? ' on' : ''}" data-tg="${esc(id)}">${m.th ? `<img src="${esc(m.th)}" alt="">` : `<i class="ph">${icon('queue_music')}</i>`}<span>${esc(label(id))}</span>${icon(on ? 'check' : 'add')}</button>`; };
  box.innerHTML = `<h6>${esc(t(inIds.length ? 'inLists' : 'inNone'))}</h6><div class="chips">${inIds.map(id => chip(id, true)).join('')}${others.map(id => chip(id, false)).join('')}<button class="chip add" data-pl="+">${icon('more_horiz')}<span>${esc(t('moreLists'))}</span></button></div>`;
  indexMyLists();
}
// un toucher sur une liste du lecteur : retire le titre s'il y est, l'ajoute sinon
async function toggleInList(tr, id) {
  if (!S.items[id]) { try { await loadItems(id); } catch (e) {} }
  const k = dupKey(tr), item = (S.items[id] || []).find(x => (x.vid && x.vid === tr.vid) || dupKey(x) === k);
  if (item) return removeFrom(item, id, true);
  const p = (S.playlists || []).find(x => x.id === id) || Object.assign({ imp: true }, S.plMeta[id], { id });
  return addTo(tr, p);
}
// charge une fois le contenu de mes listes (1 point par tranche de 50 titres) pour savoir où est chaque titre
let indexing = false;
async function indexMyLists() {
  if (indexing || DEMO || !S.playlists || searchPaused() || Date.now() - (S.indexedAt || LS.get('idxAt', 0)) < 6 * 3600e3) return;
  indexing = true;
  try {
    for (const p of (S.playlists || []).filter(p => p.own !== false && !S.items[p.id] && (p.count || 0) <= 800)) {
      try { await loadItems(p.id); } catch (e) { if (e.message === 'quota' || e.message === 'auth') break; }
      await new Promise(r => setTimeout(r, 400));
    }
    S.indexedAt = Date.now(); LS.set('idxAt', S.indexedAt); // gardé même si l'appli est relancée
    const tr = P.q[P.i]; if (tr) { const b = $('#p-in'); if (b) { indexing = false; renderInLists(tr); } }
  } finally { indexing = false; }
}
// minuterie : la musique s'arrête après un temps choisi, ou à la fin du titre
function sleepSheet() {
  const on = P.sleepAt || P.sleepEnd;
  sheet(`<h4>${esc(t('sleepT'))}</h4>` + [15, 30, 45, 60, 90].map(m => `<button class="opt" data-m="${m}">${icon('timer')}<span class="lb">${esc(t('minN', m))}</span></button>`).join('') +
    `<button class="opt" data-m="end">${icon('music_off')}<span class="lb">${esc(t('sleepEnd'))}</span></button>` +
    (on ? `<button class="opt" data-m="off">${icon('close')}<span class="lb">${esc(t('sleepOff'))}</span></button>` : ''), e => {
    const b = e.target.closest('[data-m]'); if (!b) return; closeSheet();
    clearTimeout(P.sleepT); P.sleepAt = 0; P.sleepEnd = false;
    if (b.dataset.m === 'off') toast(t('sleepOffOk'));
    else if (b.dataset.m === 'end') { P.sleepEnd = true; toast(t('sleepEndSet')); }
    else { const m = +b.dataset.m; P.sleepAt = Date.now() + m * 60e3; P.sleepT = setTimeout(sleepNow, m * 60e3); toast(t('sleepSet', m)); }
    updateNow();
  });
}
// vitesse de lecture (jusqu'à très lent, pour apprendre un morceau)
const RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2];
function setRate(r) { P.rate = r; try { P.yt.setPlaybackRate(r); } catch (e) {} updateNow(); }
function paintArtSpeed() {
  const c = $('#sp-cur'), o = $('#sp-opts'); if (!c || !o) return;
  const cur = P.rate || 1;
  c.textContent = '× ' + String(cur).replace('.', ',');
  o.innerHTML = RATES.map(r => `<button data-r="${r}" class="${r === cur ? 'on' : ''}">${String(r).replace('.', ',')}</button>`).join('');
}
function speedSheet() {
  const cur = P.rate || 1;
  sheet(`<h4>${esc(t('speedT'))}</h4>` + [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2].map(r => `<button class="opt" data-r="${r}">${icon(r < 1 ? 'slow_motion_video' : r > 1 ? 'fast_forward' : 'play_circle')}<span class="lb">${esc(t('speedN', r))}</span>${r === cur ? icon('check') : ''}</button>`).join(''), e => {
    const b = e.target.closest('[data-r]'); if (!b) return; closeSheet();
    setRate(+b.dataset.r);
  });
}
// lire ensuite : le titre passe juste après celui en cours
function playNext(tr) {
  if (!P.q.length || P.i < 0) return playList([tr], 0, { type: 'search', name: tr.title });
  P.q.splice(P.i + 1, 0, Object.assign({}, tr)); if (P.orig) P.orig.splice(P.i + 1, 0, P.q[P.i + 1]);
  growChunk(); updateNow(); toast(t('playNextOk'));
}
function sleepNow() { keepAlive(false); P.sleepAt = 0; P.sleepEnd = false; P.userPause = true; P.sleepStop = true; try { P.yt.pauseVideo(); } catch (e) {} P.playing = false; updatePlayBtns(); updateNow(); }
function updateNow() {
  const tr = P.q[P.i];
  updFlowCard();
  const mini = $('#mini');
  if (!tr) { mini.hidden = true; return; }
  mini.hidden = false;
  mini.innerHTML = `${coverImg(tr)}<div class="t"><b>${esc(tr.title)}</b><span>${esc(tr.artist)}</span></div>` +
    `<button class="ibtn" id="m-like">${icon('favorite')}</button><button class="ibtn" id="m-play">${icon('play_arrow', 1)}</button><div class="bar"><i id="m-bar"></i></div>`;
  $('#p-title').innerHTML = pumpTitle(tr.title); { const pt = $('#p-title'); pt.dir = /[\u0590-\u05FF\u0600-\u06FF]/.test(tr.title) ? 'rtl' : 'ltr'; pt.style.textAlign = document.documentElement.dir === 'rtl' ? 'right' : 'left'; } $('#p-artist').textContent = tr.artist;
  $('#p-from-l').textContent = t('playingFrom'); $('#p-from').textContent = P.from ? P.from.name : '';
  $('#p-shuf').classList.toggle('on', P.shuf); paintPageShuf();
  const rp = $('#p-rep'); rp.classList.toggle('on', P.rep !== 'off'); rp.classList.toggle('one', P.rep === 'one');
  rp.innerHTML = icon(P.rep === 'one' ? 'repeat_one' : 'repeat');
  updatePlayBtns(); updateLikeBtns();
  colorOf(tr.th).then(c => {
    $('#player').style.background = `linear-gradient(to bottom, ${c} 0%, ${shade(c, .55)} 45%, ${shade(c, .18)} 100%)`;
    mini.style.background = shade(c, .7);
  });
  const skipL = avoidLive() && autoCtx();
  const nx = P.q.slice(P.i + 1, P.i + 30).filter(x => !(autoCtx() && isBanned(x)) && !(skipL && isLive(x))).slice(0, 5);
  const nl = $('#p-next-list');
  $('#pl-share').textContent = t('share'); $('#pl-art').textContent = t('qArt'); $('#pl-sleep').textContent = P.sleepAt ? Math.max(1, Math.ceil((P.sleepAt - Date.now()) / 60000)) + ' min' : P.sleepEnd ? '1' : t('sleep'); ['share', 'art', 'lyr', 'speed', 'sleep'].forEach(k => { const b = $('#pa-' + k); if (b) b.title = b.ariaLabel = { share: t('share'), art: t('qArt'), lyr: t('lyrics'), speed: t('speed'), sleep: t('sleep') }[k]; }); $('#pl-lyr').textContent = t('lyrics'); $('#pl-speed').textContent = (P.rate || 1) === 1 ? t('speed') : t('speedN', P.rate); $('#pa-speed').classList.toggle('on', (P.rate || 1) !== 1); paintArtSpeed(); $('#pa-sleep').classList.toggle('on', !!(P.sleepAt || P.sleepEnd)); renderInLists(tr);
  $('#l-add').textContent = t('qAdd'); $('#l-art').textContent = t('qArt'); $('#l-alb').textContent = t('qAlb'); $('#l-mix').textContent = t('qMix'); $('#l-share').textContent = t('share');
  $('#p-art2').style.visibility = '';
  nl.innerHTML = `<h5>${esc(t('upNext'))}</h5>` + nx.map((x, k) => trackRow(x, P.i + 1 + k).replace(/<button class="ibtn lkb[\s\S]*?<\/button><button class="ibtn" data-act="more">[\s\S]*?<\/button>/, '')).join('');
  nl.onclick = e => { const r = e.target.closest('.tr'); if (!r) return; const j = +r.dataset.i; P.skip = true; const kc = P.ready ? kOf(j) : -1; P.i = j; updateNow(); if (kc >= 0) P.yt.playVideoAt(kc); else loadChunk(j, 0); };
  paintMusRow();
  appState();
  if ('mediaSession' in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({ title: tr.title, artist: tr.artist, album: 'Mixo', artwork: [{ src: `https://i.ytimg.com/vi/${tr.vid}/hqdefault.jpg`, sizes: '480x360', type: 'image/jpeg' }] });
  }
}
function queuePanel(on) {
  $('#p-q').classList.toggle('open', on); $('#p-qdim').classList.toggle('open', on);
  if (on) $('#p-q').scrollTop = 0;
}
function openPlayer() { if (!P.q.length) return; $('#player').classList.add('open'); $('#player').setAttribute('aria-hidden', 'false'); history.pushState({ player: 1 }, ''); }
function closePlayer(silent) {
  const p = $('#player'); if (!p.classList.contains('open')) return;
  p.classList.remove('open'); p.setAttribute('aria-hidden', 'true'); queuePanel(false);
  if (!silent && history.state && history.state.player) history.back();
}
// Retour : on reste dans Mixo. Sur l'accueil, il faut appuyer deux fois pour quitter.
let exitArmed = false, exitTimer = 0;
function armGuard() { if (!(history.state && history.state.g)) history.pushState({ g: 1 }, ''); }
// retour arrière déclenché par la fermeture d'un menu : on ne ferme rien d'autre (le lecteur reste ouvert)
var sheetBack = false;
window.addEventListener('popstate', e => {
  if (sheetBack) { sheetBack = false; return; }
  if ($('#sheet')) { closeSheet(true); return; }
  if ($('#player').classList.contains('open')) { closePlayer(true); return; }
  if (e.state && e.state.root) {
    if (exitArmed) { history.back(); return; }
    exitArmed = true; toast(t('backExit')); history.pushState({ g: 1 }, '');
    clearTimeout(exitTimer); exitTimer = setTimeout(() => { exitArmed = false; }, 2500);
  }
});
function bindPlayer() {
  $('#mini').onclick = e => {
    if (e.target.closest('#m-play')) { e.stopPropagation(); toggle(); return; }
    if (e.target.closest('#m-like')) { e.stopPropagation(); toggleLike(P.q[P.i]); return; }
    openPlayer();
  };
  $('#p-close').onclick = () => closePlayer();
  $('#p-artist').onclick = () => { const tr = P.q[P.i]; if (tr) goArtist(tr); };
  $('#p-play').onclick = toggle; $('#p-next').onclick = next; $('#p-prev').onclick = prev;
  $('#p-shuf').onclick = toggleShuffle; $('#p-rep').onclick = cycleRepeat;
  $('#p-like').onclick = () => P.q[P.i] && toggleLike(P.q[P.i]);
  $('#p-more').onclick = () => P.q[P.i] && trackSheet(P.q[P.i], P.from);
  $('#pa-share').onclick = () => $('#p-share').click();
  $('#pa-add').onclick = () => $('#p-add').click();
  $('#pa-art').onclick = () => $('#p-art2').click();
  $('#pa-sleep').onclick = sleepSheet;
  $('#pa-lyr').onclick = () => { const tr = P.q[P.i]; if (tr) lyricsSheet(tr); };
  $('#pa-speed').onclick = speedSheet;
  $('#sp-cur').onclick = e => { e.stopPropagation(); $('#p-artsp').classList.toggle('open'); };
  $('#sp-opts').onclick = e => { e.stopPropagation(); const b = e.target.closest('[data-r]'); if (!b) return; setRate(+b.dataset.r); $('#p-artsp').classList.remove('open'); };
  document.addEventListener('fullscreenchange', () => { const f = $('#pa-full'); if (f) f.innerHTML = icon(document.fullscreenElement ? 'fullscreen_exit' : 'fullscreen'); });
  $('#pa-full').onclick = () => { const a = $('.art'); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); else if (a.requestFullscreen) a.requestFullscreen({ navigationUI: 'hide' }).then(() => { try { screen.orientation.lock('landscape').catch(() => {}); } catch (e) {} }).catch(() => {}); };
  $('#p-in').onclick = e => { const tr = P.q[P.i]; if (!tr) return; const c = e.target.closest('[data-pl],[data-tg],[data-like]'); if (!c) return; if (c.dataset.like) return toggleLike(tr); if (c.dataset.tg) return toggleInList(tr, c.dataset.tg).then(() => renderInLists(P.q[P.i])); if (c.dataset.pl === '+') return $('#p-add').click(); };
  $('#p-share').onclick = () => { const tr = P.q[P.i]; tr && sendSheet({ title: tr.title + ' · ' + tr.artist, vid: tr.vid, tr }); };
  $('#p-add').onclick = () => { const tr = P.q[P.i]; if (tr) { queuePanel(false); addToSheet(tr); } };
  $('#p-art2').onclick = () => { const tr = P.q[P.i]; if (tr) { queuePanel(false); goArtist(tr); } };
  $('#p-alb').onclick = () => { const tr = P.q[P.i]; if (tr) { queuePanel(false); goAlbum(tr); } };
  $('#p-mix').onclick = () => { const tr = P.q[P.i]; if (tr) { queuePanel(false); startMix(tr); } };
  $('#p-grab').onclick = () => queuePanel(true);
  $('#p-qdim').onclick = () => queuePanel(false);
  // appui sur la vidéo = lecture/pause ; en bas à gauche, là où YouTube dessine sa flèche « partager », on ouvre le partage de Mixo
  swipe($('#p-tap'), $('.art'), (x, y) => {
    const r = $('.art').getBoundingClientRect();
    if (x != null && x - r.left < Math.max(70, r.width * 0.1) && r.bottom - y < Math.max(70, r.height * 0.16)) return setTimeout(() => $('#p-share').click(), 350); // après le « clic » du doigt, sinon il refermerait le menu
    toggle();
  });
  swipe($('#mini'), null, null);
  const bar = $('#p-bar');
  const seek = e => { if (!P.ready) return; const r = bar.getBoundingClientRect(); const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)); P.yt.seekTo(f * (P.yt.getDuration() || 0), true); paintProg(f); };
  bar.onpointerdown = e => { bar.setPointerCapture(e.pointerId); seek(e); bar.onpointermove = seek; };
  bar.onpointerup = bar.onpointercancel = () => { bar.onpointermove = null; };
  // fermer le lecteur en le tirant vers le bas
  let y0 = null, x0 = 0, inQ = false;
  const pl = $('#player'), qp = $('#p-q');
  pl.addEventListener('touchstart', e => {
    if (e.target.closest('#p-bar')) { y0 = null; return; }
    inQ = !!e.target.closest('#p-q');
    if (inQ && qp.scrollTop > 0) { y0 = null; return; }
    y0 = e.touches[0].clientY; x0 = e.touches[0].clientX;
  }, { passive: true });
  pl.addEventListener('touchend', e => {
    if (y0 == null) return;
    const dy = e.changedTouches[0].clientY - y0, dx = e.changedTouches[0].clientX - x0; y0 = null;
    if (Math.abs(dx) > Math.abs(dy)) return;
    if (inQ || qp.classList.contains('open')) { if (dy > 70) queuePanel(false); return; }
    if (dy > 110) closePlayer(); else if (dy < -70) queuePanel(true);
  }, { passive: true });
  if ('mediaSession' in navigator) {
    const ms = navigator.mediaSession;
    ms.setActionHandler('play', () => { P.userPause = false; P.sleepStop = false; keepAlive(true); P.ready && P.yt.playVideo(); });
    ms.setActionHandler('pause', () => { P.userPause = true; P.ready && P.yt.pauseVideo(); keepAlive(false); });
    ms.setActionHandler('nexttrack', next);
    ms.setActionHandler('previoustrack', prev);
    try { ms.setActionHandler('seekto', d => P.ready && P.yt.seekTo(d.seekTime, true)); } catch (e) {}
  }
  setInterval(() => {
    if (!P.ready || !P.q.length || !P.yt.getDuration || P.cued) return;
    const d = P.yt.getDuration() || 0, c = P.yt.getCurrentTime() || 0;
    paintProg(d ? c / d : 0, c, d);
    if (P.tick % 10 === 0 || P.tick === 1) appPos(c, d);
    if (P.tick % 4 === 0 && d && 'mediaSession' in navigator && navigator.mediaSession.setPositionState) { try { navigator.mediaSession.setPositionState({ duration: d, position: Math.min(c, d), playbackRate: P.playing ? (P.rate || 1) : 1 }); } catch (e) {} }
    if (++P.tick % 10 === 0 && P.playing) saveNow(c);
    if (P.sleepAt && Date.now() >= P.sleepAt) sleepNow();
    if (P.cur && P.cur.tr === P.q[P.i]) { P.cur.max = Math.max(P.cur.max, c); if (d) P.cur.dur = d; }
  }, 500);
}
// glisser vers la gauche = titre suivant, vers la droite = précédent (inversé en hébreu)
// Paroles dans Mixo (lrclib.net, gratuit) : elles défilent avec la chanson, un toucher sur une ligne y va
const lyClean = x => String(x || '').replace(/[\(\[][^\)\]]*[\)\]]/g, ' ').replace(/\b(official|video|audio|lyrics?|clip|hd|4k|remaster(ed)?|visuali[sz]er)\b/gi, ' ').replace(/\s*[-–|].*$/, '').replace(/\s+/g, ' ').trim();
async function lyFetch(tr) {
  if (tr.wk && tr.wk !== tr.vid) { // backing track ou tuto : paroles du morceau d'origine, sans défilement (le minutage n'est pas le même)
    const o = await lyFetch(Object.assign({ vid: tr.wk }, tr.wkT));
    return o.s && !o.p ? Object.assign({}, o, { s: '', p: o.s.replace(/^\[[^\]]*\]\s*/gm, '') }) : Object.assign({}, o, { s: '' });
  }
  const c = memGet('lyrics', tr.vid, 30 * 864e5); if (c) return c;
  const a = lyClean(tr.artist).split(/,| feat\.? | ft\.? | & | x /i)[0].trim(), ti = lyClean(tr.title);
  let j = null;
  try { const r = await fetch('https://lrclib.net/api/get?' + new URLSearchParams({ artist_name: a, track_name: ti })); if (r.ok) j = await r.json(); } catch (e) {}
  if (!j || (!j.syncedLyrics && !j.plainLyrics && !j.instrumental)) {
    try { const r = await fetch('https://lrclib.net/api/search?' + new URLSearchParams({ q: a + ' ' + ti })); const L = r.ok ? await r.json() : []; j = (L || []).find(x => x.syncedLyrics) || (L || [])[0] || null; } catch (e) { throw e; }
  }
  const o = j ? { s: j.syncedLyrics || '', p: j.plainLyrics || '', i: !!j.instrumental } : { none: 1 };
  memSet('lyrics', tr.vid, o, 60); return o;
}
let lyTimer = 0;
// page des paroles en plein écran : texte bien lisible, la ligne chantée se colore au fil de la musique
function lyricsSheet(tr0) {
  sheet(`<div class="lyh"><button class="ibtn" id="ly-x">${icon('keyboard_arrow_down')}</button><div class="lyt"><b id="ly-ti"></b><span id="ly-ar"></span></div><span class="lysp"></span></div>` +
    `<div class="lyr" id="lyr"></div>` +
    `<div class="lyc"><button class="ibtn" id="ly-prev">${icon('skip_previous', 1)}</button><button class="lyplay" id="ly-play"></button><button class="ibtn" id="ly-next">${icon('skip_next', 1)}</button></div>`);
  const sh = $('#sheet'); sh.classList.add('lyfull');
  const box = $('#lyr');
  $('#ly-x').onclick = () => closeSheet();
  $('#ly-prev').onclick = e => { e.stopPropagation(); prev(); };
  $('#ly-next').onclick = e => { e.stopPropagation(); next(); };
  $('#ly-play').onclick = e => { e.stopPropagation(); toggle(); };
  let tr = null, L = null, cur = -1;
  const load = async t0 => {
    tr = t0; L = null; cur = -1;
    $('#ly-ti').textContent = tr.title; $('#ly-ar').textContent = tr.artist;
    colorOf(tr.th).then(c => { if (tr === t0) sh.style.background = `linear-gradient(to bottom, ${shade(c, .5)} 0%, ${shade(c, .22)} 60%, #0B0B0E 100%)`; }).catch(() => {});
    box.innerHTML = loadingBox(); box.scrollTop = 0;
    let o; try { o = await lyFetch(tr); } catch (e) { o = { err: 1 }; }
    if (tr !== t0 || !$('#lyr')) return;
    if (o.i) { box.innerHTML = `<div class="lyempty">${esc(t('lyInstr'))}</div>`; return; }
    if (o.none || o.err || (!o.s && !o.p)) {
      box.innerHTML = `<div class="lyempty">${esc(t(o.err ? 'errLoad' : 'lyNone'))}</div><button class="opt" id="ly-g">${icon('search')}<span class="lb">${esc(t('lyGoogle'))}</span></button>`;
      $('#ly-g').onclick = () => window.open('https://www.google.com/search?q=' + encodeURIComponent(tr.artist + ' ' + tr.title + ' ' + t('lyricsQ')), '_blank');
      return;
    }
    if (o.s) {
      L = o.s.split('\n').map(l => { const m = l.match(/^\[(\d+):(\d+(?:\.\d+)?)\]\s*(.*)$/); return m ? { t: +m[1] * 60 + +m[2], x: m[3] } : null; }).filter(Boolean);
      box.innerHTML = '<div class="lypad"></div>' + L.map((l, k) => `<p data-k="${k}" data-t="${l.t}">${(l.x || '♪').split(/\s+/).map(w => `<i>${esc(w)}</i>`).join(' ')}</p>`).join('') + `<small class="lysrc">${esc(t('lySrc'))}</small><div class="lypad"></div>`;
    } else box.innerHTML = `<div class="lyp">${esc(o.p)}</div><small class="lysrc">${esc(t('lySrc'))}</small>`;
  };
  box.onclick = e => { const p = e.target.closest('[data-t]'); if (p && P.ready && P.q[P.i] === tr) { P.yt.seekTo(+p.dataset.t, true); cur = -1; } };
  load(tr0);
  clearInterval(lyTimer);
  let userScroll = 0; box.addEventListener('touchstart', () => { userScroll = Date.now(); }, { passive: true });
  lyTimer = setInterval(() => {
    if (!$('#lyr') || !sh.isConnected) return clearInterval(lyTimer);
    const pb = $('#ly-play'), ic = P.playing ? 'pause' : 'play_arrow';
    if (pb.dataset.ic !== ic) { pb.dataset.ic = ic; pb.innerHTML = icon(ic, 1); }
    const now_tr = P.q[P.i]; if (now_tr && now_tr !== tr) return load(now_tr);
    if (!L || !P.ready || !P.yt.getCurrentTime) return;
    const now = P.yt.getCurrentTime() + .25; let k = -1; for (let i = 0; i < L.length && L[i].t <= now; i++) k = i;
    if (k !== cur) {
      cur = k;
      box.querySelectorAll('p').forEach(x => { const j = +x.dataset.k; x.classList.toggle('past', j < k); x.classList.toggle('on', j === k); if (j !== k) x.querySelectorAll('i.w').forEach(w => w.classList.remove('w')); });
      const el = k >= 0 && box.querySelector(`p[data-k="${k}"]`);
      if (el && Date.now() - userScroll > 4000) box.scrollTo({ top: el.offsetTop - box.clientHeight * .38, behavior: 'smooth' });
    }
    // la ligne se colore mot après mot pendant qu'elle est chantée
    if (k >= 0) { const el = box.querySelector(`p[data-k="${k}"]`), end = L[k + 1] ? L[k + 1].t : L[k].t + 5, f = Math.max(0, Math.min(1, (now - L[k].t) / Math.max(.5, end - L[k].t))); if (el) { const ws = el.querySelectorAll('i'), n = Math.ceil(f * ws.length * 1.08); ws.forEach((w, j) => w.classList.toggle('w', j < n)); } }
  }, 100);
}
function swipe(zone, moving, onTap) {
  let x0 = null, y0 = 0, dx = 0, horiz = false, moved = false;
  zone.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; horiz = false; moved = false; }, { passive: true });
  zone.addEventListener('touchmove', e => {
    if (x0 == null) return;
    dx = e.touches[0].clientX - x0; const dy = e.touches[0].clientY - y0;
    if (!horiz && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) horiz = true;
    if (Math.abs(dx) > 8 || Math.abs(dy) > 8) moved = true;
    if (horiz && moving) { moving.style.transition = 'none'; moving.style.transform = `translateX(${dx}px) rotate(${dx / 40}deg)`; }
  }, { passive: true });
  zone.addEventListener('touchend', () => {
    if (x0 == null) return;
    const rtl = document.documentElement.dir === 'rtl';
    const go = horiz && Math.abs(dx) > 70 ? ((dx < 0) !== rtl ? 'next' : 'prev') : null;
    if (moving) {
      moving.style.transition = 'transform .28s cubic-bezier(.2,.8,.2,1), opacity .28s';
      if (go) {
        moving.style.transform = `translateX(${dx < 0 ? -120 : 120}%)`; moving.style.opacity = '0';
        setTimeout(() => {
          moving.style.transition = 'none'; moving.style.transform = `translateX(${dx < 0 ? 60 : -60}%)`;
          requestAnimationFrame(() => { moving.style.transition = 'transform .3s cubic-bezier(.2,.8,.2,1), opacity .3s'; moving.style.transform = ''; moving.style.opacity = ''; });
        }, 200);
      } else moving.style.transform = '';
    }
    if (go === 'next') next(); else if (go === 'prev') { P.skip = true; if (P.i > 0) { const kc = P.ready ? kOf(P.i - 1) : -1; P.i--; updateNow(); if (kc >= 0) P.yt.playVideoAt(kc); else loadChunk(P.i, 0); } }
    else if (!moved && onTap) onTap(x0, y0);
    if (horiz) zone.dataset.swiped = '1';
    x0 = null;
  });
  zone.addEventListener('click', e => { if (zone.dataset.swiped) { e.stopPropagation(); e.preventDefault(); delete zone.dataset.swiped; } }, true);
  if (onTap) zone.addEventListener('click', e => { if (!('ontouchstart' in window)) onTap(e.clientX, e.clientY); });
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
  if (/^#\/(t|pl)\//.test(location.hash)) LS.set('pending', location.hash);
  const l = $('#login'); l.hidden = false; $('#app').hidden = true; $('#nav').hidden = true;
  l.innerHTML = `<div class="biglogo"><img src="img/logo.webp" alt="mixo"></div><p class="tag">${esc(t('tagline'))}</p>` +
    `<button class="gbtn" id="g-in">${GLOGO}<span>${esc(t('login'))}</span></button><small>${esc(t('loginNote'))} <a class="plink" href="/confidentialite.html">${esc(t('privacy'))}</a> · <a class="plink" href="/terms.html">${esc(t('terms'))}</a></small>` +
    `<div class="langs">${Object.keys(I18N).map(k => `<button class="chip${k === S.lang ? ' on' : ''}" data-lang="${k}">${esc(I18N[k].name)}</button>`).join('')}</div>`;
  l.querySelectorAll('[data-lang]').forEach(b => b.onclick = () => { S.lang = b.dataset.lang; LS.set('lang', S.lang); applyLang(); showLogin(); });
  $('#g-in').onclick = () => signIn().then(startApp).catch(() => toast(t('errLoad')));
  loadGIS().catch(() => {});
}
let started = false;
function startApp() {
  if (/[?&]code=/.test(location.search) && /[?&]state=sp/.test(location.search)) setTimeout(() => spotifyBack(), 1200);
  $('#login').hidden = true; $('#app').hidden = false; $('#nav').hidden = false;
  const pend = LS.get('pending', ''); if (pend) { LS.del('pending'); if (!/^#\/(t|pl)\//.test(location.hash)) history.replaceState(null, '', location.pathname + pend); }
  if (!started) { started = true; loadYT(); bindPlayer(); restoreNow(); history.replaceState({ root: 1 }, ''); armGuard(); }
  route(false); bootData();
  if (DEMO) startUnread();
}

/* ---------- démarrage ---------- */
applyLang();
if ('serviceWorker' in navigator && !DEMO && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
(function init() {
  braveGate();
  if (DEMO) { S.token = 'demo'; S.exp = Infinity; startApp(); return; }
  const tk = LS.get('tok', null);
  // le serveur garde-t-il la connexion ? (réponse rapide, sans compte)
  const check = fetch('/api/token', { cache: 'no-store' }).then(r => r.json()).then(j => { S.server = !!j.configured; }).catch(() => { S.server = false; });
  if (tk && tk.e > Date.now()) { S.token = tk.t; S.exp = tk.e; startApp(); check; loadGIS().catch(() => {}); return; }
  const back = (location.search.match(/[?&]login=(\w+)/) || [])[1];
  if (back) history.replaceState(null, '', location.pathname + location.hash);
  check.then(() => refreshToken()).then(ok => {
    if (ok) return startApp();
    showLogin();
    if (back && back !== 'ok') toast(t('errLoad'));
  });
})();
