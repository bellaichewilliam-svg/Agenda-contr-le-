// essai : les types de recherche du mode musicien se changent, même avec un type par défaut dans les Réglages
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); let ko = 0;
  const ok = (n, c, i) => { if (!c) ko++; console.log((c ? 'OK    ' : 'ÉCHEC ') + n + (i != null ? ' | ' + i : '')); };
  await Promise.all(['fr', 'he', 'ru'].map(async lang => {
    const p = await b.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }); p.setDefaultTimeout(4000);
    p.on('pageerror', e => ok(lang + ' erreur JS', false, e.message));
    await p.addInitScript(l => { if (localStorage.getItem('mixo.musDefault')) return; const s = (k, v) => localStorage.setItem('mixo.' + k, JSON.stringify(v)); s('lang', l); s('musician', true); s('instr', ['guitar', 'piano']); s('musDefault', 'tuto'); }, lang);
    const on = () => p.evaluate(() => (document.querySelector('#s-mode .on') || {}).dataset?.m);
    const go = async h => { await p.evaluate(x => { location.hash = x; }, h); await p.waitForTimeout(350); };
    await p.goto('http://localhost:8765/index.html?demo=1#/'); await p.waitForTimeout(1300);
    await p.evaluate(() => { window.ASK = []; const tr = (k, n) => ({ vid: k + n, title: k + n, artist: 'x', th: 'icons/icon-192.png', dur: 200 }); searchMus = async (q, m, pg) => { ASK.push([m, q, pg || '']); return { tracks: [tr(m, pg || 'a')], best: null, artists: [], albums: [], pls: [], next: pg ? null : 'p2' }; }; searchYT = async (q, pg) => { ASK.push(['music', q, pg || '']); return { tracks: [tr('music', pg || 'a')], best: null, artists: [], albums: [], pls: [], next: null }; }; });
    await go('#/search'); ok(lang + ' type par défaut à l\'ouverture', await on() === 'tuto', await on());
    for (const m of ['music', 'backing', 'lesson', 'karaoke', 'sheet', 'tuto', 'music']) { await p.click(`#s-mode [data-m=${m}]`); await p.waitForTimeout(80); ok(`${lang} case vide → ${m}`, await on() === m, await on()); }
    await go('#/'); await go('#/search'); ok(lang + ' choix gardé en revenant', await on() === 'music', await on());
    await p.click('#s-mode [data-m=backing]'); await p.click('#s-ins [data-i=piano]'); ok(lang + ' instrument changé, type gardé', await on() === 'backing', await on());
    await p.fill('#s-q', 'low'); await p.press('#s-q', 'Enter'); await p.waitForTimeout(250);
    await p.click('#s-more'); await p.waitForTimeout(250);
    ok(lang + ' « plus de résultats » reste dans le type', await p.evaluate(() => ASK.every(a => a[0] === 'backing') && ASK[1][2] === 'p2' && ASK[1][1] === ASK[0][1]), await p.evaluate(() => JSON.stringify(ASK)));
    await p.click('#s-mode [data-m=music]'); await p.waitForTimeout(250); ok(lang + ' avec texte → musique', await on() === 'music' && await p.evaluate(() => ASK.at(-1)[0] === 'music'));
    await p.evaluate(() => openMusList('lesson')); await p.waitForTimeout(400); await p.click('#s-x'); ok(lang + ' liste « Cours » vide → Cours', await p.evaluate(() => LS.get('searchMode')) === 'lesson');
    await go('#/settings'); await p.click('#set-mdef [data-m=karaoke]'); await go('#/search'); ok(lang + ' nouveau défaut pris', await on() === 'karaoke', await on());
    await p.click('#s-musq'); await p.waitForTimeout(250); ok(lang + ' mode musicien coupé', !(await on())); await p.click('#s-musq'); await p.waitForTimeout(250); ok(lang + ' remis : type par défaut', await on() === 'karaoke', await on());
  }));
  await b.close(); console.log(ko ? ko + ' ÉCHEC(S)' : 'TOUT EST BON');
})();
