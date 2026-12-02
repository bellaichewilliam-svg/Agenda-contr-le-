// Partage entre utilisateurs de Mixo (dans l'appli) : chercher un ami, envoyer un titre ou une liste avec un petit mot,
// boîte « Reçus », réactions. Réservé aux utilisateurs connectés (cookie mixo_cid).
const crypto = require('crypto');
const S = require('./_session');
const DB = require('./_db');
const WORDS = ['', 'listen', 'fire', 'crazy', 'foryou', 'think', 'gem', 'car', 'dance', 'chill', 'classic', 'thanks', 'love', 'added'];
const s = (v, n) => String(v == null ? '' : v).slice(0, n);
const yimg = v => /^https:\/\/i\.ytimg\.com\//.test(v || '') ? s(v, 200) : '';

function item(kind, it) {
  it = it || {};
  if (kind === 'track') { if (!/^[\w-]{11}$/.test(it.vid || '')) return null; return { vid: it.vid, title: s(it.title, 160), artist: s(it.artist, 100), th: yimg(it.th) }; }
  if (kind === 'pl') { if (!/^[\w-]{10,64}$/.test(it.id || '')) return null; return { id: it.id, name: s(it.name, 100), th: yimg(it.th), count: Math.max(0, it.count | 0) }; }
  if (kind === 'react') return { title: s(it.title, 160) };
  return null;
}

// regroupement (compte gratuit Vercel : 12 fonctions au plus) : /api/feedback, /api/shared, /api/new et /api/yt passent par ici
const SUB = { feedback: require('./_feedback'), shared: require('./_shared'), new: require('./_new'), yt: require('./_yt') };
module.exports = async (req, res) => {
  const fn = req.query && req.query.fn;
  if (fn && SUB[fn]) return SUB[fn](req, res);
  return main(req, res);
};
async function main(req, res) {
  if (!S.sameOrigin(req)) return S.json(res, 403, { error: 'origin' });
  if (!DB.ready()) return S.json(res, 503, { error: 'db_off' });
  const m = (req.headers.cookie || '').match(/(?:^|;\s*)mixo_cid=([^;]+)/);
  const cid = m ? S.open(m[1]) : null;
  if (!cid) return S.json(res, 401, { error: 'login' });
  try {
    if (req.method === 'GET') {
      const a = (req.query && req.query.a) || '';
      if (a === 'unread') return S.json(res, 200, { n: await DB.rpc('mixo_unread', { p_cid: cid }) });
      if (a === 'inbox') return S.json(res, 200, { items: await DB.rpc('mixo_inbox', { p_cid: cid }) });
      if (a === 'friends') return S.json(res, 200, { items: await DB.rpc('mixo_friends', { p_cid: cid }), visible: await DB.rpc('mixo_visible_get', { p_cid: cid }) });
      if (a === 'profile') return S.json(res, 200, (await DB.rpc('mixo_profile_get', { p_viewer: cid, p_cid: s(req.query.cid, 60) })) || { none: true });
      if (a === 'following') return S.json(res, 200, { items: await DB.rpc('mixo_following', { p_cid: cid }) });
      if (a === 'flists') return S.json(res, 200, { items: await DB.rpc('mixo_friend_lists', { p_cid: cid }) });
      if (a === 'reco') return S.json(res, 200, { items: await DB.rpc('mixo_recommended', { p_cid: cid }) });
      if (a === 'lfollows') return S.json(res, 200, { items: await DB.rpc('mixo_list_follows', { p_cid: cid }) });
      if (a === 'lfcount') return S.json(res, 200, { n: await DB.rpc('mixo_list_followers', { p_list: s(req.query.id, 20) }) });
      if (a === 'search') return S.json(res, 200, { items: await DB.rpc('mixo_user_search', { p_cid: cid, p_q: s(req.query.q, 40) }) });
      return S.json(res, 400, { error: 'a' });
    }
    if (req.method !== 'POST') return S.json(res, 405, { error: 'method' });
    const b = req.body || {};
    if (b.a === 'send') {
      const it = item(b.kind, b.item);
      const to = (Array.isArray(b.to) ? b.to : []).filter(x => typeof x === 'string' && /^UC[\w-]{10,40}$/.test(x)).slice(0, 10);
      if (!it || !to.length) return S.json(res, 400, { error: 'bad' });
      const word = WORDS.includes(b.word) ? b.word : '';
      let ok = 0;
      for (const t of to) { try { await DB.rpc('mixo_msg_send', { p_from: cid, p_to: t, p_kind: b.kind, p_item: it, p_word: word }); ok++; } catch (e) {} }
      return S.json(res, ok ? 200 : 400, { ok });
    }
    if (b.a === 'follow' && typeof b.cid === 'string') { await DB.rpc('mixo_follow_set', { p_cid: cid, p_fcid: s(b.cid, 60), p_on: !!b.on }); return S.json(res, 200, { ok: true }); }
    if (b.a === 'lfollow' && /^MX[\w-]{8}$/.test(b.id || '')) { await DB.rpc('mixo_list_follow_set', { p_cid: cid, p_list: b.id, p_owner: s(b.owner, 40), p_on: !!b.on }); return S.json(res, 200, { ok: true }); }
    if (b.a === 'share') { await DB.rpc('mixo_share_set', { p_cid: cid, p_on: !!b.on }); return S.json(res, 200, { ok: true }); }
    // publier ses listes pour les personnes qui nous suivent : une copie des titres par liste (id stable)
    if (b.a === 'publish') {
      const lists = (Array.isArray(b.lists) ? b.lists : []).slice(0, 25), meta = [];
      for (const l of lists) {
        if (!l || typeof l.id !== 'string') continue;
        const items = (Array.isArray(l.items) ? l.items : []).slice(0, 200).filter(x => x && /^[\w-]{11}$/.test(x.vid))
          .map(x => ({ vid: x.vid, title: s(x.title, 160), artist: s(x.artist, 100), th: yimg(x.th), dur: Math.max(0, Math.min(36000, x.dur | 0)) }));
        if (!items.length) continue;
        const id = 'MX' + crypto.createHash('sha256').update(cid + ':' + l.id).digest('base64url').slice(0, 8);
        const name = s(l.name, 100) || 'Mixo', th = yimg(l.th) || items[0].th;
        // titres ajoutés depuis la dernière publication : on garde la date d'arrivée de chaque titre et on prévient les abonnés de la liste
        let old = null; try { old = await DB.rpc('mixo_cache_get', { p_k: 'pl:' + id }); } catch (e) {}
        const oldItems = (old && old.data && old.data.items) || null, seenAt = new Map((oldItems || []).map(x => [x.vid, x.t || 0])), now = Date.now();
        items.forEach(x => { x.t = seenAt.has(x.vid) ? seenAt.get(x.vid) : (oldItems ? now : 0); });
        await DB.rpc('mixo_cache_set', { p_k: 'pl:' + id, p_data: { name, th, by: s(b.by, 40), owner: cid, word: '', items } });
        const added = oldItems ? items.filter(x => !seenAt.has(x.vid)) : [];
        if (added.length) await DB.rpc('mixo_list_added', { p_owner: cid, p_list: id, p_item: { id, name, th, n: added.length, titles: added.slice(0, 3).map(x => (x.artist ? x.artist + ' - ' : '') + x.title), vids: added.slice(0, 10).map(x => x.vid) } }).catch(() => {});
        meta.push({ id, name, th, count: items.length });
      }
      await DB.rpc('mixo_profile_set', { p_cid: cid, p_lists: meta });
      return S.json(res, 200, { ok: true, n: meta.length });
    }
    if (b.a === 'read') { await DB.rpc('mixo_msg_read', { p_cid: cid }); return S.json(res, 200, { ok: true }); }
    if (b.a === 'visible') { await DB.rpc('mixo_visible_set', { p_cid: cid, p_on: !!b.on }); return S.json(res, 200, { ok: true }); }
    if (b.a === 'friend' && typeof b.cid === 'string') { await DB.rpc('mixo_friend_add', { p_cid: cid, p_fcid: s(b.cid, 60) }); return S.json(res, 200, { ok: true }); }
    S.json(res, 400, { error: 'a' });
  } catch (e) { S.json(res, 500, { error: 'db' }); }
}
