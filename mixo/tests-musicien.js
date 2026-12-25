// essai complet : page « Jouer ce morceau », boucle, carnet (faux lecteur, fausse recherche)
const { chromium } = require('playwright');
const run = async (b, lang, w, h) => {
  const p = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true });
  p.setDefaultTimeout(4000); const tag = lang + w, out = { push: x => console.log(x) }, ok = (n, c, i) => out.push((c ? 'OK    ' : 'ÉCHEC ') + tag + ' ' + n + (i != null ? ' | ' + i : ''));
  p.on('pageerror', e => out.push('ERREUR JS ' + tag + ' ' + e.message));
  await p.addInitScript(l => { try { localStorage.setItem('mixo.lang', JSON.stringify(l)); localStorage.setItem('mixo.musician', 'true'); localStorage.setItem('mixo.instr', '["guitar","piano"]'); } catch (e) {} }, lang);
  await p.goto('http://localhost:8765/index.html?demo=1#/'); await p.waitForTimeout(1600);
  await p.evaluate(() => {
    window.SIM = { list: [], idx: 0, st: -1, t: 0, rate: 1, seeks: 0 }; const S_ = SIM;
    const emit = s => { S_.st = s; onYTState({ data: s }); };
    P.yt = { loadPlaylist(l, k) { S_.list = l.slice(); S_.idx = k || 0; S_.t = 0; setTimeout(() => emit(1), 30); }, cuePlaylist() {}, playVideoAt(k) { S_.idx = k; S_.t = 0; emit(1); }, nextVideo() {}, playVideo() { emit(1); }, pauseVideo() { emit(2); }, seekTo(x) { S_.t = x; S_.seeks++; }, setLoop() {}, setPlaybackRate(r) { S_.rate = r; }, getPlaybackRate: () => S_.rate, getPlayerState: () => S_.st, getPlaylistIndex: () => S_.idx, getVideoData: () => ({ video_id: S_.list[S_.idx] || '' }), getCurrentTime: () => S_.t, getDuration: () => 200, getPlaylist: () => S_.list.slice() };
    P.ready = true; setInterval(() => { if (S_.st === 1) S_.t += .1 * S_.rate * 4; }, 100); // 4 fois plus vite que la vraie vie
    window.searchMus = async (q, m) => { SIM.q = q; return { tracks: ['Bruit sans rapport', 'Best Part ' + (m === 'backing' ? 'Backing Track (guitar)' : 'guitar lesson tuto'), 'Best Part karaoke version'].map((x, i) => ({ vid: m + i, title: x, artist: 'Chaîne ' + i, th: 'icons/icon-192.png', dur: 210 })) }; };
    window.lyFetch0 = lyFetch;
    memSet('lyrics', 'song1', { s: '[00:01.00] première ligne\n[00:05.00] deuxième ligne', p: '' }, 60);
    goWork({ vid: 'song1', title: 'Best Part (feat. H.E.R.)', artist: 'Daniel Caesar', th: 'icons/icon-192.png' });
  });
  await p.waitForTimeout(700);
  const W = () => p.evaluate(() => workOf('song1'));
  ok('page ouverte', await p.$('.wkh h1'), await p.evaluate(() => document.querySelector('.wkh h1').textContent));
  await p.screenshot({ path: `${require("os").tmpdir()}/wk-${tag}-1.png`, fullPage: true });
  ok('pas de débordement', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  await p.click('[data-play=backing]'); await p.waitForTimeout(300);
  ok('recherche backing', (await p.$$('.wkc')).length === 2, await p.evaluate(() => SIM.q + ' -> ' + document.querySelectorAll('.wkc').length));
  await p.screenshot({ path: `${require("os").tmpdir()}/wk-${tag}-2.png` });
  await p.click('.wkc'); await p.waitForTimeout(500);
  ok('backing joue', await p.evaluate(() => P.q[P.i].vid === 'backing1' && document.querySelector('#player').classList.contains('open')));
  ok('pas compté dans les goûts', await p.evaluate(() => !LS.get('hist', []).some(x => x.vid === 'backing1')));
  await p.screenshot({ path: `${require("os").tmpdir()}/wk-${tag}-3.png` });
  // boucle
  await p.click('#pm-loop'); await p.waitForTimeout(150);
  await p.evaluate(() => { SIM.t = 20; }); await p.click('[data-mk=a]');
  await p.evaluate(() => { SIM.t = 24; }); await p.click('[data-mk=b]'); await p.waitForTimeout(400);
  ok('boucle lancée à ×0,5', await p.evaluate(() => loopActive() && P.rate === .5 && SIM.t < 24.3), await p.evaluate(() => JSON.stringify(lp)));
  await p.screenshot({ path: `${require("os").tmpdir()}/wk-${tag}-4.png` });
  const cut = await p.evaluate(() => [...document.querySelectorAll('#p-loop button,#p-loop b,.ctl button')].filter(x => { const r = x.getBoundingClientRect(); return r.width && (r.left < -1 || r.right > innerWidth + 1 || x.scrollWidth > x.clientWidth + 2); }).map(x => x.textContent));
  ok('rien de coupé', !cut.length, cut.join(' / '));
  const seen = [];
  for (let i = 0; i < 90 && seen[seen.length - 1] !== 1; i++) { const r = await p.evaluate(() => P.rate); if (seen[seen.length - 1] !== r) seen.push(r); await p.waitForTimeout(150); }
  ok('accélère toute seule', seen.join() === '0.5,0.75,1', seen.join(' → '));
  ok('reste dans le passage', await p.evaluate(() => SIM.t >= 19 && SIM.t < 25), await p.evaluate(() => SIM.t.toFixed(1)));
  await p.click('[data-sv]'); await p.waitForTimeout(100);
  ok('passage gardé', (await W()).loops.length === 1 && (await W()).st === 'doing', JSON.stringify((await W()).loops[0]));
  ok('fin de vidéo en boucle', await p.evaluate(() => { SIM.t = 200; onYTState({ data: 0 }); return SIM.t === lp.a; }));
  await p.click('[data-x]'); ok('boucle arrêtée, vitesse normale', await p.evaluate(() => !loopActive() && P.rate === 1));
  ok('backing rejoué à la fin', await p.evaluate(() => { SIM.t = 200; onYTState({ data: 0 }); return SIM.t === 0 && P.q[P.i].vid === 'backing1'; }));
  // paroles pendant le backing
  await p.evaluate(() => lyricsSheet(P.q[P.i])); await p.waitForTimeout(300);
  ok('paroles du morceau', await p.evaluate(() => /première ligne/.test(document.querySelector('#lyr').textContent) && !/\[00/.test(document.querySelector('#lyr').textContent)));
  await p.click('#ly-x'); await p.waitForTimeout(400);
  await p.click('#pm-work'); await p.waitForTimeout(600);
  ok('retour à la page du morceau', await p.evaluate(() => location.hash === '#/work/song1'));
  await p.fill('[data-n=key]', 'La mineur'); await p.fill('[data-n=amp]', 'Gain 6'); await p.waitForTimeout(700);
  ok('notes gardées', (await W()).key === 'La mineur' && (await W()).amp === 'Gain 6');
  await p.click('[data-st=todo]'); ok('statut', (await W()).st === 'todo');
  await p.screenshot({ path: `${require("os").tmpdir()}/wk-${tag}-5.png`, fullPage: true });
  await p.click('[data-loop="0"]'); await p.waitForTimeout(900);
  ok('passage gardé rejoué', await p.evaluate(() => loopActive() && P.q[P.i].vid === 'backing1' && SIM.t >= 19.5 && SIM.t < 25), await p.evaluate(() => SIM.t.toFixed(1)));
  await p.evaluate(() => playList([{ vid: 'zz', title: 'Autre', artist: 'X', th: '' }], 0, { type: 'search', name: 'x' })); await p.waitForTimeout(400);
  ok('autre titre : boucle coupée', await p.evaluate(() => !loopActive() && P.rate === 1 && !document.querySelector('#player').classList.contains('looping')));
  await p.evaluate(() => { closePlayer(true); location.hash = '#/library'; }); await p.waitForTimeout(900);
  ok('carte carnet en bibliothèque', await p.$('a[href="#/carnet"]'));
  await p.click('a[href="#/carnet"]'); await p.waitForTimeout(900);
  ok('carnet', await p.$('a[href="#/work/song1"]'), await p.evaluate(() => document.querySelector('#view').innerText.replace(/\n+/g, ' | ').slice(0, 160)));
  await p.screenshot({ path: `${require("os").tmpdir()}/wk-${tag}-6.png` });
  ok('deux appareils', await p.evaluate(() => { mergeWorks({ song1: { tr: { vid: 'song1' }, st: 'done', ts: 1 }, x2: { tr: { vid: 'x2', title: 'B' }, st: 'done', ts: 5 } }); return workOf('song1').st === 'todo' && workOf('x2').st === 'done'; }));
  await p.click('a[href="#/work/song1"]'); await p.waitForTimeout(500); await p.click('#wk-rm'); await p.waitForTimeout(300); await p.click('#sheet [data-k=y]'); await p.waitForTimeout(400);
  ok('retiré du carnet', !(await W()));
  await p.evaluate(() => trackSheet({ vid: 'song1', title: 'A', artist: 'B', th: '' }, null)); ok('bouton dans le menu', await p.$('#sheet [data-k=work]'));
  await p.close();
};
(async () => { const b = await chromium.launch(); await Promise.allSettled([run(b, 'fr', 390, 844), run(b, 'he', 360, 640), run(b, 'ru', 360, 780)]).then(r => r.forEach(x => x.reason && console.log('ARRET', x.reason.message.slice(0,300)))); await b.close(); })();
