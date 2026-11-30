// Espace patron : chiffres et liste des inscrits. Réservé à la chaîne du patron (MIXO_OWNER).
const S = require('./_session');
const DB = require('./_db');

module.exports = async (req, res) => {
  if (!S.sameOrigin(req)) return S.json(res, 403, { error: 'origin' });
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)mixo_cid=([^;]+)/);
  const cid = m ? S.open(m[1]) : null;
  if (!cid || !process.env.MIXO_OWNER || cid !== process.env.MIXO_OWNER) return S.json(res, 403, { error: 'owner', you: cid ? 'known' : 'unknown' });
  if (!DB.ready()) return S.json(res, 503, { error: 'db_off' });
  try { S.json(res, 200, await DB.rpc('mixo_admin', {})); }
  catch (e) { S.json(res, 500, { error: 'db' }); }
};
