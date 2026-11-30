// Goûts et réglages de l'utilisateur (historique, écoutes, titres passés, « ne plus proposer », tris, ordres…)
// rangés sur son compte pour les retrouver sur tous ses appareils.
const S = require('./_session');
const DB = require('./_db');

module.exports = async (req, res) => {
  if (!S.sameOrigin(req)) return S.json(res, 403, { error: 'origin' });
  if (!DB.ready()) return S.json(res, 200, { off: true });
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)mixo_cid=([^;]+)/);
  const cid = m ? S.open(m[1]) : null;
  if (!cid) return S.json(res, 200, { off: true });
  try {
    if (req.method === 'GET') return S.json(res, 200, await DB.rpc('mixo_taste_get', { p_cid: cid }));
    if (req.method === 'POST') {
      const data = req.body && req.body.data;
      if (!data || typeof data !== 'object') return S.json(res, 400, { error: 'data' });
      await DB.rpc('mixo_taste_set', { p_cid: cid, p_data: data });
      return S.json(res, 200, { ok: true });
    }
    S.json(res, 405, { error: 'method' });
  } catch (e) { S.json(res, 200, { ok: false }); }
};
