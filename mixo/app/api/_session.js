// Mixo : garde la connexion Google côté serveur.
// Le jeton longue durée (refresh token) est chiffré dans un cookie HttpOnly : le navigateur
// ne peut pas le lire, et aucune base de données n'est nécessaire.
const crypto = require('crypto');

const CLIENT_ID = '776961111180-9bbhkc8f168emtoqb53p0ej9jq0r8u5f.apps.googleusercontent.com';
const COOKIE = 'mixo_rt';
const secret = () => process.env.GOOGLE_CLIENT_SECRET || '';
const key = () => crypto.createHash('sha256').update('mixo-session|' + secret()).digest();

function seal(text) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64url');
}
function open(b64) {
  try {
    const buf = Buffer.from(b64, 'base64url');
    const d = crypto.createDecipheriv('aes-256-gcm', key(), buf.subarray(0, 12));
    d.setAuthTag(buf.subarray(12, 28));
    return Buffer.concat([d.update(buf.subarray(28)), d.final()]).toString('utf8');
  } catch (e) { return null; }
}
function readCookie(req) {
  const m = (req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + COOKIE + '=([^;]+)'));
  return m ? open(m[1]) : null;
}
function setCookie(res, refreshToken) {
  res.setHeader('Set-Cookie', `${COOKIE}=${seal(refreshToken)}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`);
}
function clearCookie(res) {
  res.setHeader('Set-Cookie', `${COOKIE}=; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=0`);
}
async function google(params) {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(Object.assign({ client_id: CLIENT_ID, client_secret: secret() }, params))
  });
  return { ok: r.ok, data: await r.json().catch(() => ({})) };
}
function json(res, status, body) {
  res.setHeader('Cache-Control', 'no-store');
  res.status(status).json(body);
}
// N'accepte que les appels venant de l'appli elle-même
function sameOrigin(req) {
  const o = req.headers.origin;
  return !o || /^https:\/\/mixo-app\.vercel\.app$/.test(o) || /^https:\/\/mixo-app-[\w-]+\.vercel\.app$/.test(o);
}

const REDIRECT = 'https://mixo-app.vercel.app/api/callback';
const SCOPE = 'https://www.googleapis.com/auth/youtube';
function getCookie(req, name) { const m = (req.headers.cookie || '').match(new RegExp('(?:^|;\\s*)' + name + '=([^;]+)')); return m ? m[1] : null; }
function redirect(res, url, cookies) {
  if (cookies) res.setHeader('Set-Cookie', cookies);
  res.setHeader('Cache-Control', 'no-store');
  res.statusCode = 302; res.setHeader('Location', url); res.end();
}

module.exports = { CLIENT_ID, REDIRECT, SCOPE, COOKIE, seal, open, secret, readCookie, setCookie, clearCookie, google, json, sameOrigin, getCookie, redirect };
