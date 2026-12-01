// Espace patron : chiffres et liste des inscrits. Réservé à la chaîne du patron (MIXO_OWNER).
const S = require('./_session');
const DB = require('./_db');

module.exports = async (req, res) => {
  if (!S.sameOrigin(req)) return S.json(res, 403, { error: 'origin' });
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)mixo_cid=([^;]+)/);
  const cid = m ? S.open(m[1]) : null;
  if (!cid || !process.env.MIXO_OWNER || cid !== process.env.MIXO_OWNER) return S.json(res, 403, { error: 'owner', you: cid ? 'known' : 'unknown' });
  if (!DB.ready()) return S.json(res, 503, { error: 'db_off' });
  try {
    if (req.method === 'POST') {
      const b = req.body || {};
      if (b.action === 'mode' && typeof b.cid === 'string' && ['ok', 'nosearch', 'off'].includes(b.mode)) {
        if (b.cid === process.env.MIXO_OWNER) return S.json(res, 400, { error: 'self' });
        await DB.rpc('mixo_mode_set', { p_cid: b.cid, p_mode: b.mode }); return S.json(res, 200, { ok: true });
      }
      if (b.action === 'allow' && typeof b.cid === 'string') { await DB.rpc('mixo_allow', { p_cid: b.cid, p_allowed: !!b.allowed }); return S.json(res, 200, { ok: true }); }
      return S.json(res, 400, { error: 'action' });
    }
    const [a, q, x] = await Promise.all([DB.rpc('mixo_admin', {}), DB.rpc('mixo_quota_get', {}).catch(() => null), DB.rpc('mixo_user_extra', {}).catch(() => ({}))]);
    (a.users || []).forEach(u => Object.assign(u, (x || {})[u.cid] || {}));
    S.json(res, 200, Object.assign(a, { me: cid, quota: q }));
  }
  catch (e) { S.json(res, 500, { error: 'db' }); }
};
