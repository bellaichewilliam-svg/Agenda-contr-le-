// Enregistre une visite (avec le nom de la chaîne YouTube, vérifié auprès de YouTube) ou une écoute.
const S = require('./_session');
const DB = require('./_db');
const CID = 'mixo_cid';

module.exports = async (req, res) => {
  if (req.method !== 'POST') return S.json(res, 405, { error: 'method' });
  if (!S.sameOrigin(req)) return S.json(res, 403, { error: 'origin' });
  if (!DB.ready()) return S.json(res, 200, { ok: false, off: true });
  const b = req.body || {};
  try {
    if (b.type === 'visit') {
      const tok = (req.headers.authorization || '').replace(/^Bearer /, '');
      if (!tok) return S.json(res, 400, { error: 'token' });
      const r = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', { headers: { Authorization: 'Bearer ' + tok } });
      const j = await r.json().catch(() => ({}));
      let c = j.items && j.items[0], nochan = false;
      if (!c) {
        // compte Google sans chaîne YouTube : on le reconnaît par son identifiant Google, et par le prénom qu'il a donné
        const ti = await fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(tok)).then(r => r.json()).catch(() => ({}));
        const anon = /^[a-z0-9]{12,40}$/i.test(b.anon || '') ? b.anon : '';
        const gid = /^\d{5,40}$/.test(String(ti.sub || '')) ? 'g:' + ti.sub : (anon ? 'a:' + anon : '');
        if (!gid) return S.json(res, 200, { ok: false, nochannel: true });
        const nm = String(b.name || '').replace(/[<>]/g, '').trim().slice(0, 60);
        c = { id: gid, snippet: { title: nm ? nm + ' (sans chaîne)' : 'Sans chaîne YouTube', thumbnails: {} } }; nochan = true;
      }
      const th = c.snippet.thumbnails || {};
      DB.rpc('mixo_quota_add', { p_units: 1, p_searches: 0 }).catch(() => {});
      const allowed = await DB.rpc('mixo_visit2', {
        p_cid: c.id, p_name: String(c.snippet.title || '').slice(0, 120), p_avatar: (th.medium || th.default || {}).url || '',
        p_lang: String(b.lang || '').slice(0, 5), p_device: String(req.headers['user-agent'] || '').slice(0, 200)
      });
      res.setHeader('Set-Cookie', `${CID}=${S.seal(c.id)}; Path=/api; HttpOnly; Secure; SameSite=Lax; Max-Age=31536000`);
      const owner = c.id === process.env.MIXO_OWNER;
      const mode = owner ? 'ok' : await DB.rpc('mixo_mode', { p_cid: c.id }).catch(() => 'ok');
      return S.json(res, 200, { ok: true, owner, allowed: owner || allowed === true, name: c.snippet.title, mode: mode || 'ok', nochannel: nochan });
    }
    if (b.type === 'diag') {
      const m = (req.headers.cookie || '').match(/(?:^|;\s*)mixo_cid=([^;]+)/);
      const dcid = m ? S.open(m[1]) : null;
      if (!dcid || !Array.isArray(b.items)) return S.json(res, 200, { ok: false });
      await DB.rpc('mixo_diag_add', { p_cid: dcid, p_data: { v: String(b.v || '').slice(0, 10), ua: String(req.headers['user-agent'] || '').slice(0, 160), items: b.items.slice(-300) } });
      return S.json(res, 200, { ok: true });
    }
    if (b.type === 'quota') {
      const m = (req.headers.cookie || '').match(/(?:^|;\s*)mixo_cid=([^;]+)/);
      const qcid = m ? S.open(m[1]) : null;
      if (!qcid) return S.json(res, 200, { ok: false });
      await DB.rpc('mixo_quota_add2', { p_cid: qcid, p_units: Math.max(0, Math.min(5000, b.units | 0)), p_searches: Math.max(0, Math.min(50, b.searches | 0)) });
      return S.json(res, 200, { ok: true });
    }
    if (b.type === 'play') {
      const m = (req.headers.cookie || '').match(/(?:^|;\s*)mixo_cid=([^;]+)/);
      const cid = m ? S.open(m[1]) : null;
      if (!cid) return S.json(res, 200, { ok: false });
      await DB.rpc('mixo_play', { p_cid: cid, p_vid: String(b.vid || '').slice(0, 20), p_title: String(b.title || '').slice(0, 200), p_artist: String(b.artist || '').slice(0, 120) });
      return S.json(res, 200, { ok: true });
    }
    S.json(res, 400, { error: 'type' });
  } catch (e) { S.json(res, 200, { ok: false }); }
};
