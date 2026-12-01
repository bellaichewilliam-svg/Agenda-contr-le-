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
const img = v => IMG.test(v || '') ? s(v, 300) : '';
const norm = x => String(x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\(.*?\)|\[.*?\]|feat\..*$|ft\..*$/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

async function getJSON(u) { const r = await fetch(u, { headers: { 'User-Agent': 'Mozilla/5.0 (Mixo)' } }); if (!r.ok) throw new Error('http ' + r.status); return r.json(); }
// lien court Deezer (link.deezer.com/s/…) -> lien complet
async function resolveDeezer(url) {
  if (/link\.deezer\.com|deezer\.page\.link/.test(url)) { const r = await fetch(url, { redirect: 'follow' }); url = r.url || url; }
  const m = url.match(/deezer\.com\/(?:[a-z]{2}\/)?(playlist|profile|user|album)\/(\d+)/);
  return m ? { kind: m[1] === 'user' ? 'profile' : m[1], id: m[2] } : null;
}
async function deezerTracks(kind, id) {
  let u = `https://api.deezer.com/${kind}/${id}/tracks?limit=400`, out = [];
  for (let k = 0; k < 5 && u; k++) { const j = await getJSON(u); (j.data || []).forEach(t => out.push({ vid: '', title: s(t.title, 160), artist: s(t.artist && t.artist.name, 100), th: img(t.album && (t.album.cover_medium || t.album.cover)), dur: t.duration | 0, url: s(t.link, 200) })); u = j.next || null; }
  return out.slice(0, 1000);
}

async function matchOne(it) {
  const key = 'm:' + crypto.createHash('sha1').update(norm(it.artist) + '|' + norm(it.title)).digest('hex').slice(0, 20);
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
  const r = await fetch('https://api.song.link/v1-alpha.1/links?userCountry=IL&url=' + encodeURIComponent(url));
  if (r.status === 429) throw new Error('slow');
  if (!r.ok) { await DB.rpc('mixo_cache_set', { p_k: key, p_data: { v: null } }).catch(() => {}); return null; }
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
      if (q.a === 'deezer') {
        const d = await resolveDeezer(s(q.url, 300));
        if (!d) return S.json(res, 400, { error: 'link' });
        if (d.kind === 'profile') {
          const j = await getJSON(`https://api.deezer.com/user/${d.id}/playlists?limit=100`);
          return S.json(res, 200, { kind: 'profile', lists: (j.data || []).map(p => ({ id: String(p.id), name: s(p.title, 100), th: img(p.picture_medium), count: p.nb_tracks | 0 })) });
        }
        const j = await getJSON(`https://api.deezer.com/${d.kind}/${d.id}`);
        return S.json(res, 200, { kind: d.kind, lists: [{ id: String(d.id), name: s(j.title, 100), th: img(j.picture_medium || j.cover_medium), count: j.nb_tracks | 0, src: d.kind }] });
      }
      if (q.a === 'deezerpl' && /^\d+$/.test(q.id || '')) return S.json(res, 200, { items: await deezerTracks(q.kind === 'album' ? 'album' : 'playlist', q.id) });
      return S.json(res, 400, { error: 'a' });
    }
    const b = req.body || {};
    if (b.a === 'save') {
      const items = (Array.isArray(b.items) ? b.items : []).slice(0, 1000).filter(x => x && (x.title || x.vid))
        .map(x => ({ vid: /^[\w-]{11}$/.test(x.vid || '') ? x.vid : '', title: s(x.title, 160), artist: s(x.artist, 100), th: img(x.th), dur: Math.max(0, Math.min(36000, x.dur | 0)), url: /^https:\/\/(www\.)?(deezer\.com|open\.spotify\.com)\//.test(x.url || '') ? s(x.url, 200) : '' }));
      if (!items.length) return S.json(res, 400, { error: 'empty' });
      const id = 'MX' + crypto.createHash('sha256').update(cid + ':imp:' + s(b.src, 20) + ':' + s(b.srcId, 80)).digest('base64url').slice(0, 8);
      await DB.rpc('mixo_cache_set', { p_k: 'pl:' + id, p_data: { name: s(b.name, 100) || 'Mixo', th: img(b.th) || items[0].th, by: '', word: '', src: s(b.src, 20), items } });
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
