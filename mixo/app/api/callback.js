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
    const t = encodeURIComponent(S.seal('app|' + (Date.now() + 600000) + '|' + data.refresh_token));
    const intent = 'intent://auth?t=' + t + '#Intent;scheme=mixo;package=com.mixo.app;end', direct = 'mixo://auth?t=' + t;
    // page avec un gros bouton : certains navigateurs (Brave…) n'ouvrent l'appli qu'après un appui
    res.setHeader('Set-Cookie', [clearSt, 'mixo_app=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0']);
    res.setHeader('Cache-Control', 'no-store'); res.setHeader('Content-Type', 'text/html; charset=utf-8'); res.statusCode = 200;
    return res.end(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Mixo</title>
<style>body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;background:#0B0B0E;color:#fff;font-family:system-ui,sans-serif;text-align:center;padding:24px}
a.b{display:block;background:#B5F01E;color:#0B0B0E;font-weight:800;font-size:20px;padding:18px 34px;border-radius:40px;text-decoration:none}p{color:#aaa;margin:0;font-size:15px}a.s{color:#aaa;font-size:14px}</style></head>
<body><img src="/img/logo.webp" alt="mixo" style="width:180px"><p>Connexion réussie ✓<br>מחובר ✓</p>
<a class="b" id="go" href="${intent}">Revenir dans Mixo · חזרה ל-Mixo</a><a class="s" href="${direct}">Si rien ne s'ouvre, appuyez ici</a>
<script>setTimeout(function(){location.href=${JSON.stringify(intent)}},300);</script></body></html>`);
  }
  S.redirect(res, '/?login=ok#/', [clearSt, `${S.COOKIE}=${S.seal(data.refresh_token)}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`]);
};
