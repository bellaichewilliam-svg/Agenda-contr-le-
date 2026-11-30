// Lien de partage Mixo : un aperçu propre (pochette, titre, artiste) dans WhatsApp & co,
// puis ouverture du titre ou de la liste dans Mixo.
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

module.exports = async (req, res) => {
  const q = req.query || {};
  const v = /^[\w-]{11}$/.test(q.v || '') ? q.v : null;
  const l = /^[\w-]{10,64}$/.test(q.l || '') ? q.l : null;
  if (!v && !l) { res.statusCode = 302; res.setHeader('Location', '/'); return res.end(); }
  const yt = v ? 'https://www.youtube.com/watch?v=' + v : 'https://www.youtube.com/playlist?list=' + l;
  let title = 'Mixo', author = '', img = v ? `https://i.ytimg.com/vi/${v}/hqdefault.jpg` : 'https://mixo-app.vercel.app/icons/icon-512.png';
  try {
    const r = await fetch('https://www.youtube.com/oembed?format=json&url=' + encodeURIComponent(yt));
    if (r.ok) { const j = await r.json(); title = j.title || title; author = (j.author_name || '').replace(/ - Topic$/, '').replace(/VEVO$/i, ''); if (j.thumbnail_url) img = j.thumbnail_url; }
  } catch (e) {}
  const to = v ? `/#/t/${v}` : `/#/pl/${encodeURIComponent(l)}`;
  const desc = (author ? author + ' · ' : '') + 'Écouter sur Mixo · להאזין ב־Mixo';
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600');
  res.end(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Mixo</title>
<meta property="og:site_name" content="Mixo"><meta property="og:type" content="music.song">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(img)}"><meta property="og:url" content="https://mixo-app.vercel.app${v ? '/s/' + v : '/l/' + l}">
<meta name="twitter:card" content="summary_large_image"><meta name="theme-color" content="#0B0B0E">
<style>body{margin:0;background:#0B0B0E;color:#F5F5F7;font-family:system-ui,sans-serif;display:flex;align-items:center;justify-content:center;height:100vh}b{font-size:44px;letter-spacing:-2px}i{font-style:normal;color:#C6F432}</style>
<script>location.replace(${JSON.stringify(to)});</script></head><body><b>mix<i>o</i></b></body></html>`);
};
