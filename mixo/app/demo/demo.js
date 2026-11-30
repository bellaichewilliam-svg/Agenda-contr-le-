// Données de démonstration (?demo=1), seulement pour les captures. Jamais utilisé en vrai.
(function () {
  const img = n => 'demo/' + n + '.webp';
  const songs = [
    ['Stromae - Santé (Clip officiel)', 'StromaeVEVO', 'c-micro2', 188], ['Houdini', 'Dua Lipa - Topic', 'c-dj', 185],
    ['Indila - Dernière danse (Clip Officiel)', 'IndilaVEVO', 'c-etoiles', 214], ['Alors on danse', 'Stromae - Topic', 'c-fumee', 206],
    ['Angèle - Bruxelles je t\'aime [Clip Officiel]', 'Angèle', 'c-arbre', 192], ['Omer Adam - Tel Aviv', 'Omer Adam', 'c-laser', 201],
    ['Papaoutai', 'Stromae - Topic', 'c-scene', 232], ['Blinding Lights', 'The Weeknd - Topic', 'c-concert', 200],
    ['Aya Nakamura - Djadja (Clip officiel)', 'Aya Nakamura', 'c-rose', 171], ['L\'enfer', 'Stromae - Topic', 'c-partition', 189],
    ['Noa Kirel - Unicorn (Official Video)', 'Noa Kirel', 'c-foule', 180], ['Voyage voyage', 'Desireless - Topic', 'c-falaise', 263],
    ['Zivert - Life', 'Zivert', 'c-neon', 191], ['Vinyl Days', 'Lofi Room - Topic', 'c-vinyles', 155], ['Bella ciao', 'Naestro - Topic', 'c-cassette', 202]
  ];
  const day = 864e5, now = Date.now();
  const lists = [
    ['PLroute', 'Route du soir', 'c-route', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]],
    ['PLdan', 'Soirée chez Dan', 'c-neon', [5, 1, 8, 7, 10, 12, 3]],
    ['PLshab', 'Shabbat calme', 'c-piano', [2, 4, 11, 13]],
    ['PLvoy', 'Voyage voyage', 'c-falaise', [11, 14, 0, 6]],
    ['PLru', 'Classiques russes', 'c-vinyles', [12, 14]],
    ['PLsport', 'Sport', 'c-laser', [7, 5, 8, 1, 7, 5]]
  ];
  const sn = (title, ch, th) => ({ title, channelTitle: ch, videoOwnerChannelTitle: ch, channelId: 'UC' + ch.replace(/\W/g, ''), videoOwnerChannelId: 'UC' + ch.replace(/\W/g, ''), thumbnails: { medium: { url: img(th) } } });
  window.demoApi = async function (path, p, opt) {
    await new Promise(r => setTimeout(r, 60));
    opt = opt || {};
    if (opt.method === 'POST' && path === 'playlists') return { id: 'PLnew' + Date.now() };
    if (opt.method === 'POST' && path === 'playlistItems') return { id: 'itnew' + Date.now() };
    if (opt.method) return {};
    if (path === 'channels' && p.id) return { items: [{ id: p.id, snippet: { title: 'Stromae', thumbnails: { high: { url: img('art3') } } }, statistics: { subscriberCount: '6400000' }, contentDetails: { relatedPlaylists: { uploads: 'PLroute' } } }] };
    if (path === 'playlists' && p.channelId) return { items: lists.slice(2, 5).map(l => ({ id: l[0] + 'x', snippet: { title: 'Album · ' + l[1], channelTitle: 'Stromae', thumbnails: { medium: { url: img(l[2]) } } }, contentDetails: { itemCount: l[3].length } })) };
    if (path === 'playlists' && p.id) { const l = lists[3]; return { items: [{ id: p.id, snippet: { title: 'Racine carrée', channelTitle: 'Stromae', thumbnails: { medium: { url: img(l[2]) } } }, contentDetails: { itemCount: 4 } }] }; }
    if (path === 'channels') return { items: [{ id: 'UCdemo', snippet: { title: 'Will', thumbnails: { medium: { url: img('art3') } } } }] };
    if (path === 'playlists') return { items: lists.map(l => ({ id: l[0], snippet: { title: l[1], thumbnails: { medium: { url: img(l[2]) } } }, contentDetails: { itemCount: l[3].length } })) };
    if (path === 'playlistItems') {
      const l = lists.find(x => x[0] === p.playlistId) || lists.find(x => x[0] + 'x' === p.playlistId) || lists[3];
      return { items: l[3].map((k, i) => { const s = songs[k]; return { id: 'it' + i, snippet: Object.assign(sn(s[0], s[1], s[2]), { publishedAt: new Date(now - (i * 3 + 1) * day).toISOString(), position: i }), contentDetails: { videoId: 'v' + k } }; }) };
    }
    if (path === 'videos' && p.myRating) return { items: [0, 2, 4, 7, 11, 5, 9].map(k => { const s = songs[k]; return { id: 'v' + k, snippet: sn(s[0], s[1], s[2]), contentDetails: { duration: 'PT' + Math.floor(s[3] / 60) + 'M' + (s[3] % 60) + 'S' } }; }) };
    if (path === 'videos' && p.part === 'snippet,contentDetails') { const s = songs[+p.id.slice(1)] || songs[0]; return { items: [{ id: p.id, snippet: Object.assign(sn(s[0], s[1], s[2]), { thumbnails: { high: { url: img(s[2]) } } }), contentDetails: { duration: 'PT3M10S' } }] }; }
    if (path === 'videos' && p.part === 'snippet') return { items: [{ id: p.id, snippet: { description: 'Provided to YouTube by Demo\n\nSanté · Stromae\n\nAlbum · Shabbat calme\n\n℗ 2022' } }] };
    if (path === 'videos') return { items: p.id.split(',').map(id => { const s = songs[+id.slice(1)]; return { id, contentDetails: { duration: 'PT' + Math.floor(s[3] / 60) + 'M' + (s[3] % 60) + 'S' } }; }) };
    if (path === 'search' && p.type === 'video') return { items: [{ id: { videoId: 'v0' }, snippet: Object.assign(sn('Santé', 'Stromae - Topic', 'c-micro2'), { channelId: 'UCStromaeTopic' }) }] };
    if (path === 'search' && p.type === 'playlist') return { items: [{ id: { playlistId: 'PLshabx' }, snippet: { title: 'Album · Shabbat calme', channelId: 'UCStromaeTopic', thumbnails: { medium: { url: img('c-piano') } } } }] };
    if (path === 'search') return { items: songs.filter(s => (s[0] + s[1]).toLowerCase().includes(p.q.toLowerCase())).map((s, i) => ({ id: { videoId: 'v' + songs.indexOf(s) }, snippet: sn(s[0], s[1], s[2]) })) };
    return {};
  };
})();
