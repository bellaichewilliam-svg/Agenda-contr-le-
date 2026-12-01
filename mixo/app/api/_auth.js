// Reçoit le code donné par Google après « Se connecter », l'échange contre les jetons,
// garde le jeton longue durée dans le cookie et renvoie le jeton d'accès (1 heure) à l'appli.
const S = require('./_session');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return S.json(res, 405, { error: 'method' });
  if (!S.sameOrigin(req)) return S.json(res, 403, { error: 'origin' });
  if (!S.secret()) return S.json(res, 503, { error: 'not_configured' });
  const code = req.body && req.body.code;
  if (!code || typeof code !== 'string') return S.json(res, 400, { error: 'code' });
  const { ok, data } = await S.google({ code, grant_type: 'authorization_code', redirect_uri: 'postmessage' });
  if (!ok) return S.json(res, 400, { error: 'exchange', detail: data.error || '' });
  if (data.refresh_token) S.setCookie(res, data.refresh_token);
  else if (!S.readCookie(req)) return S.json(res, 409, { error: 'need_consent' });
  S.json(res, 200, { access_token: data.access_token, expires_in: data.expires_in });
};
