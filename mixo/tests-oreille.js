// styles : chaque accompagnement sonne, ne sature pas, et l'oreille retrouve ses accords (au propre, puis comme capté dans une pièce)
const { chromium } = require('playwright'), fs = require('fs'), out = process.argv[2];
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const page = async () => { const p = await b.newPage(); p.on('pageerror', e => console.log('ERREUR JS', e.message)); await p.route('**/vide.html', r => r.fulfill({ contentType: 'text/html', body: '<html></html>' })); await p.goto('http://localhost:8765/vide.html'); for (const f of ['chords', 'band', 'listen']) await p.addScriptTag({ url: '/' + f + '.js' }); return p; };
  const p0 = await page(), ids = await p0.evaluate(() => Band.ST.map(s => s.id)), G = ['C G Am F', 'Em C G D', 'Am Dm E7 Am', 'Dm7 G7 Cmaj7 Am7', 'Bb Gm Eb F', 'A F#m D E'], res = [];
  await Promise.all([0, 1, 2].map(async w => { const p = w ? await page() : p0; for (let i = w; i < ids.length; i += 3) {
    const r = await p.evaluate(async ([id, g, want]) => {
      const L = g.split(' '), band = { st: id, tp: Band.style(id).t, secs: [{ n: 'A', r: 1, e: 1, b: [...L, ...L, ...L] }] }, w = await Band.wav(band), a = await Ear.decode(w), d = a.getChannelData(0); let pk = 0, e = 0; d.forEach(v => { pk = Math.max(pk, Math.abs(v)); e += v * v; });
      const X = await Ear.mono(a), st = Band.style(id), bar = 60 / band.tp * st.b, test = async x => { const r = await Ear.chords(x); if (!r) return null; const at = t => { let k = 0; r.beats.forEach((y, i) => { if (y <= t) k = i; }); return r.perBeat[k]; }; let ok = 0, ex = 0, n = 0; for (let k = 0; k < 12; k++) for (let q = .15; q < 1; q += .1) { const c = Ch.parse(at(.1 + (k + q) * bar)), z = Ch.parse(L[k % L.length]); n++; const f = y => { const s = Ch.simple(y); return s.r + s.q; }; ok += f(c) === f(z); ex += c.r === z.r && c.q === z.q; } return { ok: Math.round(ok / n * 100), ex: Math.round(ex / n * 100), tp: r.tempo, k: Ch.keyName(r.key, 0, 0, '', 'm'), b: r.bars.slice(0, 5).join('|') , sure: +r.sure.toFixed(2)}; };
      // pièce : bruit, aigus et graves coupés comme un petit haut-parleur, écho
      let s = 1; const rn = () => (s = (s * 16807) % 2147483647) / 2147483647 * 2 - 1, Y = new Float32Array(X.length); let lp = 0, hp = 0, px = 0, m = Math.sqrt(X.reduce((q, v) => q + v * v, 0) / X.length); for (let k = 0; k < X.length; k++) { hp = .92 * (hp + X[k] - px); px = X[k]; lp += .7 * (hp - lp); Y[k] = lp + (k > 900 ? .35 * Y[k - 900] : 0) + (k > 2100 ? .2 * Y[k - 2100] : 0) + rn() * m * .35; }
      let b64 = null; if (want) { const u = new Uint8Array(await w.arrayBuffer()); let q = ''; for (let k = 0; k < u.length; k += 32768) q += String.fromCharCode.apply(null, u.subarray(k, k + 32768)); b64 = btoa(q); }
      return { id, tp: band.tp, pk: +pk.toFixed(2), rms: +(20 * Math.log10(Math.sqrt(e / d.length))).toFixed(1), net: await test(X), piece: await test(Y), b64 };
    }, [ids[i], G[i % G.length], !!out]);
    if (r.b64) { fs.writeFileSync(out + '/style-' + r.id + '.wav', Buffer.from(r.b64, 'base64')); delete r.b64; } res[i] = r;
  } }));
  let A = 0, B = 0; res.forEach(r => { A += r.net ? r.net.ok : 0; B += r.piece ? r.piece.ok : 0; console.log((r.pk > .05 && r.pk < 1 && r.rms > -32 ? 'OK ' : 'ÉCHEC ') + r.id.padEnd(10), 'crête', r.pk, 'niveau', r.rms, '| tempo', r.tp, '→', r.net && r.net.tp, '| accords', r.net && r.net.ok + '% (exact ' + r.net.ex + '%)', r.net && r.net.b, '| pièce', r.piece && r.piece.ok + '%'); });
  console.log('MOYENNE accords : au propre', Math.round(A / res.length) + '%, dans une pièce', Math.round(B / res.length) + '%'); await b.close();
})();
