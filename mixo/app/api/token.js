// GET : dit si la connexion longue durée est en place sur le serveur.
// POST : donne un nouveau jeton d'accès sans rien demander à l'utilisateur.
const S = require('./_session');
const DB = require('./_db');

module.exports = async (req, res) => {
  // appli Android : l'appli ouvre /api/token?claim=… reçu après la connexion dans Chrome → on pose la connexion dans l'appli
  if (req.method === 'GET' && req.query && typeof req.query.claim === 'string') {
    const v = S.secret() ? S.open(req.query.claim) : null, m = v && v.match(/^app\|(\d+)\|(.+)$/);
    if (!m || +m[1] < Date.now()) return S.redirect(res, '/?login=retry#/');
    return S.redirect(res, '/?login=ok#/', `${S.COOKIE}=${S.seal(m[2])}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`);
  }
  if (req.method === 'GET') return S.json(res, 200, { configured: !!S.secret() });
  if (req.method !== 'POST') return S.json(res, 405, { error: 'method' });
  if (!S.sameOrigin(req)) return S.json(res, 403, { error: 'origin' });
  if (!S.secret()) return S.json(res, 503, { error: 'not_configured' });
  // utilisateur désactivé par le patron : plus de nouveau jeton
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)mixo_cid=([^;]+)/);
  const cid = m ? S.open(m[1]) : null;
  if (cid && cid !== process.env.MIXO_OWNER && DB.ready()) {
    const mode = await DB.rpc('mixo_mode', { p_cid: cid }).catch(() => 'ok');
    if (mode === 'off') return S.json(res, 403, { error: 'off' });
  }
  const rt = S.readCookie(req);
  if (!rt) return S.json(res, 401, { error: 'no_session' });
  const { ok, data } = await S.google({ refresh_token: rt, grant_type: 'refresh_token' });
  if (!ok) { S.clearCookie(res); return S.json(res, 401, { error: 'expired' }); }
  S.json(res, 200, { access_token: data.access_token, expires_in: data.expires_in });
};
