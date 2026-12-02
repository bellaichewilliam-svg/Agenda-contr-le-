// Retour de Google après « Se connecter » : échange le code, garde la connexion dans le cookie,
// puis revient dans l'appli.
const S = require('./_session');

module.exports = async (req, res) => {
  const q = req.query || {};
  const clearSt = 'mixo_st=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0';
  if (q.error || !q.code) return S.redirect(res, '/?login=cancel#/', clearSt);
  const st = S.getCookie(req, 'mixo_st');
  if (!st || st !== q.state) return S.redirect(res, '/?login=retry#/', clearSt);
  const { ok, data } = await S.google({ code: q.code, grant_type: 'authorization_code', redirect_uri: S.REDIRECT });
  if (!ok) return S.redirect(res, '/?login=fail#/', clearSt);
  if (!data.refresh_token) {
    // Google ne redonne le jeton longue durée qu'après une confirmation : on la demande une fois.
    if (!S.readCookie(req)) return S.redirect(res, '/api/login?c=1', clearSt);
    return S.redirect(res, '/?login=ok#/', clearSt);
  }
  // appli Android : on rend la connexion à l'appli par un lien à usage court (chiffré, valable 3 minutes, réservé à l'appli Mixo)
  if (S.getCookie(req, 'mixo_app') === '1') {
    const t = S.seal('app|' + (Date.now() + 180000) + '|' + data.refresh_token);
    return S.redirect(res, 'intent://auth?t=' + encodeURIComponent(t) + '#Intent;scheme=mixo;package=com.mixo.app;end', [clearSt, 'mixo_app=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0']);
  }
  S.redirect(res, '/?login=ok#/', [clearSt, `${S.COOKIE}=${S.seal(data.refresh_token)}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`]);
};
