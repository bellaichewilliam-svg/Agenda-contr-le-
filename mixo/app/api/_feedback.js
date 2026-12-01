// Avis et idées des utilisateurs : envoyés depuis l'appli, lus dans l'espace patron.
const S = require('./_session');
const DB = require('./_db');
module.exports = async (req, res) => {
  if (req.method !== 'POST') return S.json(res, 405, { error: 'method' });
  if (!S.sameOrigin(req)) return S.json(res, 403, { error: 'origin' });
  if (!DB.ready()) return S.json(res, 503, { error: 'db_off' });
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)mixo_cid=([^;]+)/);
  const cid = m ? S.open(m[1]) : null;
  if (!cid) return S.json(res, 401, { error: 'login' });
  const b = req.body || {};
  try { await DB.rpc('mixo_feedback_add', { p_cid: cid, p_kind: String(b.kind || 'idea'), p_text: String(b.text || '').slice(0, 2000) }); S.json(res, 200, { ok: true }); }
  catch (e) { S.json(res, 400, { error: /slow/.test(e.message) ? 'slow' : 'bad' }); }
};
