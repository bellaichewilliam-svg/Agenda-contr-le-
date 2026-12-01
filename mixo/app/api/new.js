// Nouveautés par style : les nouveaux titres populaires des 3 dernières semaines, calculés une fois par jour
// et gardés dans la base pour tous les utilisateurs (une seule recherche YouTube par style et par jour).
const S = require('./_session');
const DB = require('./_db');

const DAY = 20 * 3600e3;
const STYLES = {
  pop: { q: 'pop official music video' },
  rap: { q: 'rap hip hop official video' },
  rnb: { q: 'r&b official video' },
  rock: { q: 'rock official music video' },
  electro: { q: 'dance electronic official video' },
  latino: { q: 'reggaeton latino official video' },
  afro: { q: 'afrobeats official video' },
  fr: { q: 'clip officiel', regionCode: 'FR', relevanceLanguage: 'fr' },
  he: { q: 'קליפ רשמי', regionCode: 'IL', relevanceLanguage: 'he' },
  ru: { q: 'премьера клипа', regionCode: 'RU', relevanceLanguage: 'ru' },
  orient: { q: 'arabic music official video', regionCode: 'MA' },
  soul: { q: 'soul jazz official video' }
};
const BAD = /\b(live|concert|cover|reprise|karaok[eé]|remix|sped up|slowed|nightcore|8d|lyrics?|paroles|letra|teaser|trailer|behind the scenes|making of|reaction|tiktok|shorts?|full album|playlist|mix 20\d\d|compilation|interview)\b|#shorts/i;
const iso = d => { const m = /PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?/.exec(d || ''); return m ? (+m[1] || 0) * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0) : 0; };

async function yt(path, params, tok) {
  const u = new URL('https://www.googleapis.com/youtube/v3/' + path);
  Object.entries(params).forEach(([k, v]) => v != null && u.searchParams.set(k, v));
  const r = await fetch(u, { headers: { Authorization: 'Bearer ' + tok } });
  if (!r.ok) throw new Error('yt ' + r.status);
  return r.json();
}

async function build(style, tok) {
  const st = STYLES[style];
  const after = new Date(Date.now() - 21 * 864e5).toISOString();
  const sr = await yt('search', Object.assign({ part: 'snippet', type: 'video', videoCategoryId: '10', order: 'viewCount', publishedAfter: after, maxResults: 50, q: st.q }, st.regionCode ? { regionCode: st.regionCode } : {}, st.relevanceLanguage ? { relevanceLanguage: st.relevanceLanguage } : {}), tok);
  const ids = (sr.items || []).map(x => x.id.videoId).filter(Boolean);
  if (!ids.length) return [];
  const d = await yt('videos', { part: 'snippet,contentDetails,status,statistics', id: ids.join(',') }, tok);
  const per = {}, out = [];
  (d.items || []).forEach(x => {
    const dur = iso(x.contentDetails.duration), title = x.snippet.title || '', ch = x.snippet.channelTitle || '';
    if (x.status && x.status.embeddable === false) return;
    if (dur < 90 || dur > 480 || BAD.test(title)) return;
    const k = ch.toLowerCase(); per[k] = (per[k] || 0) + 1; if (per[k] > 2) return;
    const th = x.snippet.thumbnails || {};
    out.push({ vid: x.id, title, ch: x.snippet.channelId, chName: ch, th: (th.medium || th.high || th.default || {}).url || '', dur, pub: x.snippet.publishedAt, views: +((x.statistics || {}).viewCount || 0) });
  });
  return out.sort((a, b) => b.views - a.views).slice(0, 30);
}

module.exports = async (req, res) => {
  if (!S.sameOrigin(req)) return S.json(res, 403, { error: 'origin' });
  const style = String((req.query && req.query.style) || '');
  if (!STYLES[style]) return S.json(res, 400, { error: 'style' });
  if (!DB.ready()) return S.json(res, 503, { error: 'db_off' });
  const key = 'new:' + style;
  let c = null; try { c = await DB.rpc('mixo_cache_get', { p_k: key }); } catch (e) {}
  const fresh = c && c.ts && Date.now() - Date.parse(c.ts) < DAY;
  const tok = (req.headers.authorization || '').replace(/^Bearer /, '');
  if (!fresh && tok) {
    try {
      const items = await build(style, tok);
      if (items.length) {
        await DB.rpc('mixo_cache_set', { p_k: key, p_data: { items } });
        DB.rpc('mixo_quota_add', { p_units: 101, p_searches: 1 }).catch(() => {});
        res.setHeader('Cache-Control', 'private, max-age=600');
        return S.json(res, 200, { items, ts: new Date().toISOString() });
      }
    } catch (e) { /* on renvoie l'ancienne liste */ }
  }
  res.setHeader('Cache-Control', 'private, max-age=600');
  S.json(res, 200, { items: (c && c.data && c.data.items) || [], ts: c && c.ts, stale: !fresh });
};
