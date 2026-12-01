// Importer sa musique d'autres services (Deezer, Spotify, une liste collée…) dans Mixo.
// GET  ?a=deezer&url=<lien profil ou playlist>  -> listes Deezer (sans connexion : les listes Deezer sont publiques)
// GET  ?a=deezerpl&id=<playlist>                 -> titres d'une playlist Deezer
// POST {a:'save', name, th, src, srcId, items}   -> enregistre la liste dans Mixo (copie), renvoie son id MX…
// POST {a:'match', items:[{title,artist,url}]}   -> trouve le lien YouTube de chaque titre SANS utiliser la limite YouTube :
//      mémoire partagée -> lien Deezer (recherche Deezer si besoin) -> service de correspondance entre plateformes (song.link)
const crypto = require('crypto');
const S = require('./_session');
const DB = require('./_db');
const s = (v, n) => String(v == null ? '' : v).slice(0, n);
const IMG = /^https:\/\/(i\.ytimg\.com|e-cdns-images\.dzcdn\.net|cdn-images\.dzcdn\.net|cdns-images\.dzcdn\.net|i\.scdn\.co|mosaic\.scdn\.co|image-cdn-[\w-]+\.spotifycdn\.com|is\d-ssl\.mzstatic\.com)\//;
const img = v => IMG.test(v || '') && !/d41d8cd98f00b204e9800998ecf8427e/.test(v) ? s(v, 300) : '';
const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)|\[.*?\]|feat\..*$|ft\..*$/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

async function getJSON(u) {
  const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Mixo)' } });
  if (!r.ok) throw new Error('http ' + r.status);
  const j = await r.json();
  // Deezer répond 200 avec { error: {...} } quand le profil est privé ou introuvable
  if (j && j.error) { const e = new Error('dz'); e.dz = j.error; throw e; }
  return j;
}
// toutes les listes d'un profil Deezer + ses Coups de cœur (titres favoris), avec une raison claire si rien n'est visible
async function deezerProfileLists(id) {
  let user = null, lists = [], loved = 0, why = '';
  try { user = await getJSON(`https://api.deezer.com/user/${id}`); } catch (e) { return { lists: [], why: 'nouser' }; }
  try { const j = await getJSON(`https://api.deezer.com/user/${id}/playlists?limit=100`); lists = (j.data || []).map(p => ({ id: String(p.id), name: s(p.title, 100), th: img(p.picture_medium), count: p.nb_tracks | 0 })); }
  catch (e) { why = 'private'; }
  if (!lists.some(l => /coups? de c|favorite|loved/i.test(l.name))) {
    try { const t = await getJSON(`https://api.deezer.com/user/${id}/tracks?limit=1`); loved = t.total | 0; } catch (e) { if (!why) why = 'private'; }
    if (loved) lists.unshift({ id: 'loved' + id, name: 'Coups de cœur', th: img(user.picture_medium), count: loved, src: 'loved' });
  }
  return { lists, why: lists.length ? '' : (why || 'empty'), name: s(user && user.name, 80) };
}
// lien court Deezer (link.deezer.com/s/…) -> lien complet
const DZ_RE = /deezer\.com\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?(playlist|profile|user|album)\/(\d+)/;
async function resolveDeezer(url) {
  let m = url.match(DZ_RE);
  // lien court (link.deezer.com/s/…, deezer.page.link) : suivre la redirection, sinon lire la page qui contient le vrai lien
  if (!m && /link\.deezer\.com|deezer\.page\.link|dzr\.page\.link/.test(url)) {
    try {
      const r = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36' } });
      m = (r.url || '').match(DZ_RE);
      if (!m) { const html = (await r.text()).replace(/\\u002F|\\\//g, '/').replace(/%2F/gi, '/'); m = html.match(DZ_RE); }
    } catch (e) {}
  }
  return m ? { kind: m[1] === 'user' ? 'profile' : m[1], id: m[2] } : null;
}
async function deezerTracks(kind, id) {
  let u = `https://api.deezer.com/${kind}/${id}/tracks?limit=400`, out = [];
  for (let k = 0; k < 5 && u; k++) { const j = await getJSON(u); (j.data || []).forEach(t => out.push({ vid: '', title: s(t.title, 160), artist: s(t.artist && t.artist.name, 100), th: img(t.album && (t.album.cover_medium || t.album.cover)), dur: t.duration | 0, url: s(t.link, 200) })); u = j.next || null; }
  return out.slice(0, 1000);
}

let spTok = null;
async function spotifyAppToken() {
  const id = process.env.SPOTIFY_CLIENT_ID, sec = process.env.SPOTIFY_CLIENT_SECRET;
  if (!id || !sec) return null;
  if (spTok && spTok.e > Date.now()) return spTok.t;
  const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Authorization: 'Basic ' + Buffer.from(id + ':' + sec).toString('base64') }, body: 'grant_type=client_credentials' });
  const j = await r.json().catch(() => ({}));
  if (!j.access_token) return null;
  spTok = { t: j.access_token, e: Date.now() + (j.expires_in - 60) * 1000 };
  return spTok.t;
}
async function getJSON2(u, tk) { const r = await fetch(u, { headers: { Authorization: 'Bearer ' + tk } }); if (!r.ok) throw new Error('http ' + r.status); return r.json(); }
async function matchOne(it) {
  const key = 'm2:' + crypto.createHash('sha1').update(norm(it.artist) + '|' + norm(it.title)).digest('hex').slice(0, 20);
  try { const c = await DB.rpc('mixo_cache_get', { p_k: key }); if (c && c.data && c.data.v !== undefined) return c.data.v; } catch (e) {}
  let url = /^https:\/\/(www\.)?(deezer\.com|open\.spotify\.com)\//.test(it.url || '') ? it.url : '';
  if (!url && (it.title || it.artist)) {
    try {
      const q = (it.artist ? `artist:"${it.artist}" ` : '') + `track:"${it.title}"`;
      let j = await getJSON('https://api.deezer.com/search?limit=1&q=' + encodeURIComponent(q));
      if (!(j.data || []).length) j = await getJSON('https://api.deezer.com/search?limit=1&q=' + encodeURIComponent(it.artist + ' ' + it.title));
      if (j.data && j.data[0]) url = j.data[0].link;
    } catch (e) {}
  }
  if (!url) return null;
  const r = await fetch('https://api.song.link/v1-alpha.1/links?userCountry=IL&url=' + encodeURIComponent(url) + (process.env.SONGLINK_KEY ? '&key=' + encodeURIComponent(process.env.SONGLINK_KEY) : ''), { headers: { 'User-Agent': 'Mozilla/5.0 (Mixo)' } });
  if (r.status === 429) throw new Error('slow');
  if (!r.ok) {
    const body = await r.text().catch(() => '');
    console.log('[songlink]', r.status, body.slice(0, 200));
    if (r.status === 404) await DB.rpc('mixo_cache_set', { p_k: key, p_data: { v: null } }).catch(() => {});
    if (r.status === 401 || r.status === 403 || r.status >= 500) throw new Error('slow');
    return null;
  }
  const j = await r.json(), l = j.linksByPlatform || {};
  const yu = (l.youtubeMusic && l.youtubeMusic.url) || (l.youtube && l.youtube.url) || '';
  const m = yu.match(/[?&]v=([\w-]{11})/);
  const v = m ? m[1] : null;
  await DB.rpc('mixo_cache_set', { p_k: key, p_data: { v } }).catch(() => {});
  return v;
}

module.exports = async (req, res) => {
  if (!S.sameOrigin(req)) return S.json(res, 403, { error: 'origin' });
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)mixo_cid=([^;]+)/);
  const cid = m ? S.open(m[1]) : null;
  if (!cid) return S.json(res, 401, { error: 'login' });
  try {
    if (req.method === 'GET') {
      const q = req.query || {};
      if (q.a === 'mine') return S.json(res, 200, { items: await DB.rpc('mixo_imports', { p_cid: cid }) });
      if (q.a === 'deezer') {
        const d = await resolveDeezer(s(q.url, 300));
        if (!d) return S.json(res, 400, { error: 'link' });
        if (d.kind === 'profile') { const r = await deezerProfileLists(d.id); return S.json(res, 200, Object.assign({ kind: 'profile' }, r)); }
        let j; try { j = await getJSON(`https://api.deezer.com/${d.kind}/${d.id}`); } catch (e) { return S.json(res, 200, { kind: d.kind, lists: [], why: e.dz ? 'private' : 'nouser' }); }
        return S.json(res, 200, { kind: d.kind, lists: [{ id: String(d.id), name: s(j.title, 100), th: img(j.picture_medium || j.cover_medium), count: j.nb_tracks | 0, src: d.kind }] });
      }
      // Spotify sans connexion : listes publiques (lien de liste ou de profil), avec l'accès « appli » de Mixo
      if (q.a === 'spotify') {
        const tk = await spotifyAppToken();
        if (!tk) return S.json(res, 503, { error: 'spotify_off' });
        const mm = s(q.url, 300).match(/open\.spotify\.com\/(?:intl-[a-z]+\/)?(playlist|user|album)\/([\w.-]+)/);
        if (!mm) return S.json(res, 400, { error: 'link' });
        const sp = u => getJSON2(u, tk);
        if (mm[1] === 'user') {
          const j = await sp(`https://api.spotify.com/v1/users/${encodeURIComponent(mm[2])}/playlists?limit=50`);
          return S.json(res, 200, { kind: 'profile', lists: (j.items || []).filter(Boolean).map(p => ({ id: p.id, name: s(p.name, 100), th: img(p.images && p.images[0] && p.images[0].url), count: (p.tracks && p.tracks.total) | 0, src: 'playlist' })) });
        }
        const j = await sp(`https://api.spotify.com/v1/${mm[1]}s/${mm[2]}?fields=id,name,images,tracks.total`);
        return S.json(res, 200, { kind: mm[1], lists: [{ id: mm[2], name: s(j.name, 100), th: img(j.images && j.images[0] && j.images[0].url), count: (j.tracks && j.tracks.total) | 0, src: mm[1] }] });
      }
      if (q.a === 'spotifypl' && /^[\w]{10,40}$/.test(q.id || '')) {
        const tk = await spotifyAppToken(); if (!tk) return S.json(res, 503, { error: 'spotify_off' });
        const album = q.kind === 'album';
        let u = album ? `https://api.spotify.com/v1/albums/${q.id}/tracks?limit=50` : `https://api.spotify.com/v1/playlists/${q.id}/tracks?limit=100`, out = [];
        for (let k = 0; k < 12 && u; k++) { const j = await getJSON2(u, tk); (j.items || []).forEach(x => { const tr = album ? x : x && x.track; if (tr && tr.name) out.push({ vid: '', title: s(tr.name, 160), artist: s((tr.artists || []).map(a => a.name).join(', '), 100), th: img(tr.album && tr.album.images && (tr.album.images[1] || tr.album.images[0] || {}).url), dur: Math.round((tr.duration_ms || 0) / 1000), url: s(tr.external_urls && tr.external_urls.spotify, 200) }); }); u = j.next; }
        return S.json(res, 200, { items: out.slice(0, 1000) });
      }
      // chercher son profil Deezer par son nom (les profils Deezer sont publics)
      if (q.a === 'dzuser') {
        const name = s(q.q, 60).trim();
        if (name.length < 2) return S.json(res, 400, { error: 'q' });
        const j = await getJSON('https://api.deezer.com/search/user?limit=12&q=' + encodeURIComponent(name));
        return S.json(res, 200, { items: (j.data || []).map(u => ({ id: String(u.id), name: s(u.name, 80), th: img(u.picture_medium || u.picture) })) });
      }
      if (q.a === 'dzlists' && /^\d+$/.test(q.id || '')) return S.json(res, 200, await deezerProfileLists(q.id));
      if (q.a === 'deezerpl' && /^(loved)?\d+$/.test(q.id || '')) {
        const lov = /^loved/.test(q.id);
        return S.json(res, 200, { items: await deezerTracks(lov ? 'user' : q.kind === 'album' ? 'album' : 'playlist', lov ? q.id.slice(5) : q.id) });
      }
      return S.json(res, 400, { error: 'a' });
    }
    const b = req.body || {};
    if (b.a === 'save') {
      const items = (Array.isArray(b.items) ? b.items : []).slice(0, 1000).filter(x => x && (x.title || x.vid))
        .map(x => ({ vid: /^[\w-]{11}$/.test(x.vid || '') ? x.vid : '', title: s(x.title, 160), artist: s(x.artist, 100), th: img(x.th), dur: Math.max(0, Math.min(36000, x.dur | 0)), url: /^https:\/\/(www\.)?(deezer\.com|open\.spotify\.com)\//.test(x.url || '') ? s(x.url, 200) : '' }));
      if (!items.length) return S.json(res, 400, { error: 'empty' });
      let id = 'MX' + crypto.createHash('sha256').update(cid + ':imp:' + s(b.src, 20) + ':' + s(b.srcId, 80)).digest('base64url').slice(0, 8), src = s(b.src, 20);
      // mise à jour d'une liste déjà importée (titres retrouvés) : même lien, seulement par son propriétaire
      if (/^MX[\w-]{8}$/.test(b.keepId || '')) {
        const old = await DB.rpc('mixo_cache_get', { p_k: 'pl:' + b.keepId }).catch(() => null);
        if (!old || !old.data || old.data.owner !== cid) return S.json(res, 403, { error: 'owner' });
        id = b.keepId; src = old.data.src;
      }
      await DB.rpc('mixo_cache_set', { p_k: 'pl:' + id, p_data: { name: s(b.name, 100) || 'Mixo', th: img(b.th) || items[0].th, by: '', word: '', src, owner: cid, items } });
      return S.json(res, 200, { id });
    }
    if (b.a === 'match') {
      const items = (Array.isArray(b.items) ? b.items : []).slice(0, 6), out = [];
      for (const it of items) {
        try { out.push(await matchOne({ title: s(it.title, 160), artist: s(it.artist, 100), url: s(it.url, 200) })); }
        catch (e) { if (e.message === 'slow') { out.push(undefined); break; } out.push(null); }
      }
      return S.json(res, 200, { vids: out });
    }
    S.json(res, 400, { error: 'a' });
  } catch (e) { S.json(res, 500, { error: 'fail' }); }
};
