// Listes partagées entre utilisateurs : une copie de la liste (titres) est gardée dans la base,
// pour que l'ami puisse l'écouter même si la liste YouTube est privée.
// POST (utilisateur connecté) : { name, th, items:[{vid,title,artist,th,dur}], word } -> { id }
// GET ?id=MX… -> { name, th, by, word, items }
const crypto = require('crypto');
const S = require('./_session');
const DB = require('./_db');
const WORDS = ['listen', 'fire', 'crazy', 'foryou', 'think', 'gem', 'car', 'dance', 'chill', 'classic'];
const clean = (s, n) => String(s == null ? '' : s).slice(0, n);

module.exports = async (req, res) => {
  if (!S.sameOrigin(req)) return S.json(res, 403, { error: 'origin' });
  if (!DB.ready()) return S.json(res, 503, { error: 'db_off' });
  try {
    if (req.method === 'POST') {
      const m = (req.headers.cookie || '').match(/(?:^|;\s*)mixo_cid=([^;]+)/);
      const cid = m ? S.open(m[1]) : null;
      if (!cid) return S.json(res, 401, { error: 'login' });
      const b = req.body || {};
      const items = (Array.isArray(b.items) ? b.items : []).slice(0, 300)
        .filter(x => x && /^[\w-]{11}$/.test(x.vid))
        .map(x => ({ vid: x.vid, title: clean(x.title, 160), artist: clean(x.artist, 100), th: /^https:\/\/i\.ytimg\.com\//.test(x.th || '') ? clean(x.th, 200) : '', dur: Math.max(0, Math.min(36000, x.dur | 0)) }));
      if (!items.length) return S.json(res, 400, { error: 'empty' });
      const id = 'MX' + crypto.randomBytes(6).toString('base64url');
      await DB.rpc('mixo_cache_set', { p_k: 'pl:' + id, p_data: { name: clean(b.name, 100) || 'Mixo', th: /^https:\/\/i\.ytimg\.com\//.test(b.th || '') ? clean(b.th, 200) : (items[0].th || ''), by: clean(b.by, 40), word: WORDS.includes(b.word) ? b.word : '', items } });
      return S.json(res, 200, { id });
    }
    const id = String((req.query && req.query.id) || '');
    if (!/^MX[\w-]{8}$/.test(id)) return S.json(res, 400, { error: 'id' });
    const c = await DB.rpc('mixo_cache_get', { p_k: 'pl:' + id });
    if (!c || !c.data) return S.json(res, 404, { error: 'none' });
    res.setHeader('Cache-Control', 'public, max-age=300');
    S.json(res, 200, c.data);
  } catch (e) { S.json(res, 500, { error: 'db' }); }
};
