// Ouvre la page de connexion Google dans la page elle-même (comme YouTube) :
// Brave y retrouve le compte Google déjà connecté et le propose en un appui.
const crypto = require('crypto');
const S = require('./_session');

module.exports = (req, res) => {
  if (!S.secret()) return S.redirect(res, '/?login=off#/');
  const state = crypto.randomBytes(16).toString('hex');
  const q = req.query || {};
  const p = new URLSearchParams({
    client_id: S.CLIENT_ID, redirect_uri: S.REDIRECT, response_type: 'code', scope: S.SCOPE,
    access_type: 'offline', include_granted_scopes: 'true', state,
    prompt: q.c === '1' || q.app === '1' ? 'consent' : 'select_account'
  });
  if (typeof q.h === 'string' && /^[^@\s]+@[^@\s]+$/.test(q.h)) p.set('login_hint', q.h);
  // appli Android : la connexion se fait dans Chrome, puis revient dans l'appli (voir callback.js)
  const ck = [`mixo_st=${state}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=600`];
  if (q.app === '1') ck.push('mixo_app=1; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=600');
  S.redirect(res, 'https://accounts.google.com/o/oauth2/v2/auth?' + p, ck);
};
