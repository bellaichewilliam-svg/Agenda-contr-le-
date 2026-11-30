// Déconnexion : révoque l'accès chez Google et efface le cookie.
const S = require('./_session');

module.exports = async (req, res) => {
  if (req.method !== 'POST') return S.json(res, 405, { error: 'method' });
  if (!S.sameOrigin(req)) return S.json(res, 403, { error: 'origin' });
  const rt = S.readCookie(req);
  if (rt) { try { await fetch('https://oauth2.googleapis.com/revoke?token=' + encodeURIComponent(rt), { method: 'POST' }); } catch (e) {} }
  S.clearCookie(res);
  S.json(res, 200, { ok: true });
};
