// GET : dit si la connexion longue durée est en place sur le serveur.
// POST : donne un nouveau jeton d'accès sans rien demander à l'utilisateur.
const S = require('./_session');

module.exports = async (req, res) => {
  if (req.method === 'GET') return S.json(res, 200, { configured: !!S.secret() });
  if (req.method !== 'POST') return S.json(res, 405, { error: 'method' });
  if (!S.sameOrigin(req)) return S.json(res, 403, { error: 'origin' });
  if (!S.secret()) return S.json(res, 503, { error: 'not_configured' });
  const rt = S.readCookie(req);
  if (!rt) return S.json(res, 401, { error: 'no_session' });
  const { ok, data } = await S.google({ refresh_token: rt, grant_type: 'refresh_token' });
  if (!ok) { S.clearCookie(res); return S.json(res, 401, { error: 'expired' }); }
  S.json(res, 200, { access_token: data.access_token, expires_in: data.expires_in });
};
