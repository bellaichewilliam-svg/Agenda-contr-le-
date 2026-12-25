// Mémoire partagée des réponses YouTube publiques (recherches, titres, artistes, albums, listes publiques).
// Le premier utilisateur qui demande paie les points YouTube ; tous les suivants reçoivent la même réponse gratuitement.
// Le serveur fait lui-même l'appel à YouTube avec le jeton de la personne : personne ne peut glisser de fausse réponse.
// Les données personnelles (mes listes, mes j'aime, listes privées) ne passent jamais par ici.
// Recherches : une part par personne et par jour (MIXO_SEARCH_BUDGET, 8 par défaut), le patron n'est pas limité.
const crypto = require('crypto');
const S = require('./_session');
const DB = require('./_db');

const H = 3600e3;
const TTL = { search: 7 * 24 * H, videos: 3 * 24 * H, channels: 3 * 24 * H, playlistItems: 24 * H, playlists: 24 * H };
const GLOBAL_MAX = 9500; // on garde une marge sur les 10 000 points du jour

function cidOf(req) {
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)mixo_cid=([^;]+)/);
  return m ? S.open(m[1]) : null;
}
const err = (res, code, reason, msg) => S.json(res, code, { error: { code, message: msg || reason, errors: [{ reason }] } });

module.exports = async (req, res) => {
  if (!S.sameOrigin(req)) return S.json(res, 403, { error: 'origin' });
  if (req.method !== 'POST') return S.json(res, 405, { error: 'method' });
  if (!DB.ready()) return S.json(res, 503, { error: 'db_off' });
  const tok = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!tok) return err(res, 401, 'authError');
  const b = req.body && typeof req.body === 'object' ? req.body : (() => { try { return JSON.parse(req.body || '{}'); } catch (e) { return {}; } })();
  const path = String(b.path || ''), params = b.params && typeof b.params === 'object' ? b.params : {};
  if (!TTL[path]) return S.json(res, 400, { error: 'path' });
  // jamais de données personnelles dans la mémoire partagée
  if (params.mine || params.myRating || params.forMine || params.home || params.forUsername) return S.json(res, 400, { error: 'private' });
  if (path === 'playlistItems' && (!params.playlistId || /^(LL|WL|LM)$/.test(params.playlistId))) return S.json(res, 400, { error: 'private' });
  if (path === 'playlists' && params.id && !String(params.id).split(',').every(x => /^OLAK5uy_/.test(x))) return S.json(res, 400, { error: 'private' });

  const clean = {}; Object.keys(params).sort().forEach(k => { const v = params[k]; if (v !== undefined && v !== null && v !== '') clean[k] = String(v).slice(0, k === 'id' ? 2500 : 300); });
  const key = 'yt:' + crypto.createHash('sha1').update(path + '?' + JSON.stringify(clean)).digest('base64url');
  try {
    const c = await DB.rpc('mixo_cache_get', { p_k: key });
    if (c && c.data && c.ts && Date.now() - Date.parse(c.ts) < TTL[path]) return S.json(res, 200, { hit: 1, data: c.data });
  } catch (e) {}

  // une vraie recherche YouTube (100 points) : part du jour de la personne
  if (path === 'search') {
    const cid = cidOf(req), owner = cid && cid === process.env.MIXO_OWNER;
    const max = owner ? 0 : Math.max(1, +(process.env.MIXO_SEARCH_BUDGET || 8));
    try {
      const left = await DB.rpc('mixo_search_take', { p_cid: cid || 'anon', p_max: max, p_global: GLOBAL_MAX });
      if (left < 0) return err(res, 429, 'dailyQuotaBudget', 'quota: part du jour atteinte');
    } catch (e) {}
  }

  const u = new URL('https://www.googleapis.com/youtube/v3/' + path);
  Object.entries(clean).forEach(([k, v]) => u.searchParams.set(k, v));
  const r = await fetch(u, { headers: { Authorization: 'Bearer ' + tok } });
  const txt = await r.text();
  if (!r.ok) { res.statusCode = r.status; res.setHeader('Content-Type', 'application/json'); return res.end(txt); }
  let data; try { data = JSON.parse(txt); } catch (e) { return S.json(res, 502, { error: 'bad' }); }

  // liste d'une autre personne : gardée pour tous seulement si elle est publique
  let share = true;
  if (path === 'playlistItems' && !/^(OLAK5uy_|UU|RD)/.test(clean.playlistId)) {
    try {
      const pr = await fetch('https://www.googleapis.com/youtube/v3/playlists?part=status&id=' + encodeURIComponent(clean.playlistId), { headers: { Authorization: 'Bearer ' + tok } });
      const pj = pr.ok ? await pr.json() : {};
      share = ((((pj.items || [])[0] || {}).status) || {}).privacyStatus === 'public';
    } catch (e) { share = false; }
  }
  if (share && txt.length < 290000) { try { await DB.rpc('mixo_cache_set', { p_k: key, p_data: data }); } catch (e) {} }
  S.json(res, 200, { hit: 0, data });
};
