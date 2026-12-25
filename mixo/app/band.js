// Mixo studio : le groupe qui accompagne. De vrais sons d'instruments joués en suivant une grille d'accords.
/* global Ch */
const Band = (() => {
  const MAN = {"piano":{"d":3.4,"n":[36,40,44,48,52,56,60,64,68,72,76,80,84]},"epiano":{"d":3.2,"n":[36,42,48,54,60,66,72,78,84]},"organ":{"d":3.6,"n":[36,42,48,54,60,66,72,78,84]},"nylon":{"d":2.6,"n":[40,44,48,52,56,60,64,68,72,76]},"steel":{"d":2.8,"n":[40,44,48,52,56,60,64,68,72,76,80]},"clean":{"d":2.8,"n":[40,44,48,52,56,60,64,68,72,76,80]},"mute":{"d":0.7,"n":[40,46,52,58,64,70,76]},"drive":{"d":3.4,"n":[40,44,48,52,56,60,64,68,72,76]},"strings":{"d":4.4,"n":[43,49,55,61,67,73,79]},"bass":{"d":2.6,"n":[28,31,34,37,40,43,46,49,52,55]},"upright":{"d":2.2,"n":[28,31,34,37,40,43,46,49,52,55]},"synbass":{"d":2.0,"n":[28,32,36,40,44,48,52]},"drums":{"d":1.3,"n":"ksrchpodbztmlejgqwvynuBSKNHMO"}};
  // Batterie : k grosse caisse, s caisse claire, r rim, c mains, h charley, p pied, o charley ouvert, d ride, z crash, t m l toms, e tambourin, j shaker, g q w congas, v cloche, y claves, n u bongos, B S balais, K N H électronique
  // x normal, X fort, o doux. Basse : 1 3 5 7 8 notes de l'accord, a approche. Guitare : D d vers le bas, u vers le haut, x étouffé, chiffres = arpège. « - » la note dure, « . » silence.
  const ST = [
    { id: 'pop', b: 4, d: 4, t: 100, dr: { k: 'X.....x.x.......', s: '....X.......X...', h: 'x.x.x.x.x.x.x.x.' }, ba: ['bass', '1-----1-1-----5-'], k: ['piano', 'x-------x-----x-'], g: ['clean', '1.3.5.3.1.3.5.3.'] },
    { id: 'rock', b: 4, d: 4, t: 118, dr: { k: 'X.......x.x.....', s: '....X.......X...', h: 'X.x.X.x.X.x.X.x.' }, ba: ['bass', '1-1-1-1-1-1-1-5-'], g: ['drive', 'D---d-u-..u-d---'], k: ['organ', 'x---------------'] },
    { id: 'ballad', b: 4, d: 4, t: 70, dr: { k: 'X.........x.....', r: '....x.......x...', h: 'o.o.o.o.o.o.o.o.' }, ba: ['bass', '1-----------5---'], k: ['piano', '1-2-3-4-3-2-3-2-'], g: ['steel', 'd---------------'] },
    { id: 'folk', b: 4, d: 4, t: 96, dr: { k: 'x.......x.......', e: '....x.......x...', j: 'o.o.o.o.o.o.o.o.' }, ba: ['upright', '1-------5-------'], g: ['steel', 'D---d-u-..u-d-u-'] },
    { id: 'arpege', b: 4, d: 4, t: 80, dr: { j: 'o...o...o...o...' }, ba: ['upright', '1---------------'], g: ['nylon', '1-3-4-5-6-5-4-3-'], k: ['strings', 'o---------------'] },
    { id: 'blues', b: 4, d: 3, t: 112, dr: { k: 'X.....X.....', s: '...X.....X.x', d: 'X.xX.xX.xX.x' }, ba: ['bass', '1--3--5--7--'], g: ['clean', '...d-....d-.'], k: ['organ', 'x-----------'], sc: 'blues' },
    { id: 'slowblues', b: 4, d: 3, t: 62, dr: { k: 'X....xX....x', s: '...X.....X..', h: 'xxxxxxxxxxxx' }, ba: ['bass', '1-------5-1-'], k: ['piano', 'x--..xx--..x'], g: ['clean', '...d.....d..'], sc: 'blues' },
    { id: 'jazz', b: 4, d: 3, t: 132, dr: { d: 'X..X.xX..X.x', p: '...x.....x..', k: 'o..o..o..o..', S: '.....o.....o' }, ba: ['upright', '1--3--5--a--'], k: ['piano', 'x-...x-.....|...x-....x-.'], g: ['clean', 'd..d..d..d..'] },
    { id: 'bossa', b: 4, d: 4, t: 128, dr: { k: 'x..xx..xx..xx..x', r: 'x..x..x...x..x..', h: 'o.o.o.o.o.o.o.o.' }, ba: ['upright', '1-----5-5-----1-'], g: ['nylon', 'd--d--u-..d--u--'], k: ['epiano', 'o---------------'] },
    { id: 'funk', b: 4, d: 4, t: 104, dr: { k: 'X..x......x..x..', s: '....X..o.o..X..o', h: 'xxxxxxxoxxxxxxxx' }, ba: ['bass', '1..1..8...1.7-a.'], g: ['clean', 'x.dxx.d.x.dux.d.'], k: ['epiano', '......x-......x.'], sc: 'blues' },
    { id: 'soul', b: 4, d: 4, sw: .12, t: 88, dr: { k: 'X..x..x...x.....', s: '....X.......X..o', h: 'x.x.x.x.x.x.x.x.' }, ba: ['bass', '1--1--5---1-7-a-'], k: ['epiano', 'x-----x-..x-----'], g: ['clean', '....d.......d...'] },
    { id: 'reggae', b: 4, d: 4, sw: .1, t: 76, dr: { k: '........X.......', r: '........X.......', h: 'x.x.x.xxx.x.x.x.' }, ba: ['bass', '1---..5-1---3-5-'], g: ['mute', '....d.......d...'], k: ['organ', '..x...x...x...x.'] },
    { id: 'disco', b: 4, d: 4, t: 118, dr: { k: 'X...X...X...X...', s: '....X.......X...', o: '..x...x...x...x.', h: 'xx.xxx.xxx.xxx.x' }, ba: ['bass', '1.8.1.8.1.8.1.8.'], g: ['clean', 'd.uxd.u.d.uxd.u.'], k: ['strings', 'x---------------'] },
    { id: 'house', b: 4, d: 4, t: 122, dr: { K: 'X...X...X...X...', c: '....X.......X...', o: '..x...x...x...x.', H: 'x.xxx.xxx.xxx.xx' }, ba: ['synbass', '..1...1...1...1.'], k: ['piano', 'x..x..x...x..x..'] },
    { id: 'hiphop', b: 4, d: 4, sw: .18, t: 86, dr: { k: 'X..x...x..X.....', s: '....X.......X...', H: 'x.x.x.xxx.x.x.x.' }, ba: ['bass', '1-----1---5-----'], k: ['epiano', 'x-------------x-'] },
    { id: 'trap', b: 4, d: 4, t: 70, dr: { K: 'X.....x...x.....', N: '........X.......', H: 'x.xxx.x.xxx.x.xx' }, ba: ['synbass', '1-----1---1-----'], k: ['epiano', '1-2-3-2-1-2-4-2-'] },
    { id: 'metal', b: 4, d: 4, t: 140, dr: { k: 'X.xxX.xxX.xxX.xx', s: '....X.......X...', d: 'x...x...x...x...' }, ba: ['bass', '1.111.111.111.11'], g: ['drive', 'D.ddd.ddd.ddd---'] },
    { id: 'country', b: 4, d: 4, t: 112, dr: { k: 'X.......X.......', B: '..x...x...x...x.', h: 'o.o.o.o.o.o.o.o.' }, ba: ['upright', '1-------5-------'], g: ['steel', '..  ..d-u-....d-u-'], k: ['piano', '....x.......x...'] },
    { id: 'waltz', b: 3, d: 2, t: 120, dr: { k: 'X.....', B: '..x.x.', p: '..o.o.' }, ba: ['upright', '1-----'], g: ['steel', '..d-d-'], k: ['piano', '..x-x-'] },
    { id: 'sixeight', b: 2, d: 6, t: 50, dr: { k: 'X.....x...x.', s: '......X.....', h: 'x.x.x.x.x.x.' }, ba: ['bass', '1-------5---'], g: ['steel', '1-3-4-5-4-3-'], k: ['piano', 'x-----x-----'] },
    { id: 'salsa', b: 4, d: 4, t: 96, dr: { y: '..x.x...x..x..x.', v: 'x.x.x.x.x.x.x.x.', g: '....x.......x...', q: '......xx......xx', w: '........x.......' }, ba: ['bass', '...1--5-...1--8-'], k: ['piano', 'x.xx.x.xx.x.xx.x'] },
    { id: 'samba', b: 4, d: 4, t: 100, dr: { k: 'x..xX..xx..xX..x', j: 'XooxXooxXooxXoox', e: 'x.xx.x.xx.x.xx.x', r: '..x...x..x...x..' }, ba: ['bass', '1--15---1--15---'], g: ['nylon', 'd.d..u.d.d..d.u.'] },
    { id: 'orient', b: 4, d: 4, t: 98, dr: { l: 'X.......X.......', u: '..x...x.....x...', n: 'o..oo..oo..oo.oo', e: '..x...x...x...x.' }, ba: ['bass', '1---..1-1---5---'], k: ['strings', 'x---------------'], g: ['nylon', '1.3.1.3.1.3.1.3.'], sc: 'hmin' },
    { id: 'gospel', b: 4, d: 3, t: 76, dr: { k: 'X....xX....x', s: '...X.....X..', d: 'x.xx.xx.xx.x', e: '...x.....x..' }, ba: ['bass', '1----a1--5-a'], k: ['organ', 'x-----------'], g: ['clean', '...d.....d..'], sc: 'blues' }
  ];
  ST.forEach(s => { ['ba', 'k', 'g'].forEach(k => { if (s[k]) s[k] = [s[k][0], s[k][1].replace(/ /g, '').split('|')]; }); s.n = s.b * s.d; });
  // country : un temps sur deux
  ST.find(s => s.id === 'country').g[1] = ['....d-u-....d-u-'];
  const style = id => ST.find(s => s.id === id) || ST[0];
  const CH = ['drums', 'bass', 'keys', 'guitar', 'click'], VOL = { drums: .8, bass: .85, keys: .55, guitar: .6, click: .5 };

  /* ---------- Sons ---------- */
  let ctx = null, rig = null; const buf = {}, wait = {};
  const base = 'snd/';
  function audio() {
    if (!ctx) {
      try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
      ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' }); rig = makeRig(ctx);
    }
    if (ctx.state !== 'running') ctx.resume().catch(() => {}); return ctx;
  }
  function makeRig(c) {
    const R = { c, bus: {}, gtr: [] }, comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = .004; comp.release.value = .18;
    R.out = c.createGain(); R.out.gain.value = .9; comp.connect(R.out); R.out.connect(c.destination); R.comp = comp;
    // petite salle : le son respire
    const L = Math.floor(c.sampleRate * 1.1), ir = c.createBuffer(2, L, c.sampleRate); let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 * 2 - 1;
    for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < L; i++) d[i] = rnd() * Math.pow(1 - i / L, 3.2) * .5; }
    const cv = c.createConvolver(); cv.buffer = ir; const wet = c.createGain(); wet.gain.value = .22; cv.connect(wet); wet.connect(comp);
    CH.forEach(k => { const g = c.createGain(); g.gain.value = VOL[k]; const p = c.createStereoPanner ? c.createStereoPanner() : null; if (p) { p.pan.value = { keys: -.22, guitar: .28 }[k] || 0; g.connect(p); p.connect(comp); if (k !== 'bass' && k !== 'click') p.connect(cv); } else g.connect(comp); R.bus[k] = g; });
    return R;
  }
  async function load(names) {
    audio();
    await Promise.all([...new Set(names)].map(n => buf[n] ? 0 : wait[n] || (wait[n] = (async () => {
      const r = await fetch(base + n + '.mp3'); if (!r.ok) throw new Error('snd'); const ab = await r.arrayBuffer();
      const b = await new Promise((ok, no) => { const p = ctx.decodeAudioData(ab, ok, no); if (p && p.then) p.then(ok, no); });
      // le clic repère dit où commence vraiment le son (le format mp3 ajoute un petit retard, différent selon les téléphones)
      const d = b.getChannelData(0), m = Math.min(d.length, Math.floor(.35 * b.sampleRate)); let pk = 0, at = 0; for (let i = 0; i < m; i++) if (Math.abs(d[i]) > pk) { pk = Math.abs(d[i]); at = i; }
      buf[n] = { b, off: at / b.sampleRate - .05 };
    })().catch(e => { delete wait[n]; throw e; }))));
  }
  const need = st => ['drums', st.ba && st.ba[0], st.k && st.k[0], st.g && st.g[0]].filter(Boolean);
  function hit(R, inst, i, rate, t, dur, vel, bus, rel) {
    const B = buf[inst]; if (!B) return null; const D = MAN[inst].d, c = R.c, s = c.createBufferSource(), g = c.createGain(); s.buffer = B.b; s.playbackRate.value = rate;
    const max = (D - .05) / rate; dur = Math.min(dur, max); g.gain.setValueAtTime(vel, t); g.gain.setValueAtTime(vel, t + Math.max(.01, dur - .001)); g.gain.linearRampToValueAtTime(0, t + dur + (rel || .06));
    s.connect(g); g.connect(R.bus[bus]); s.start(Math.max(0, t), Math.max(0, B.off + .5 + i * D), max); s.stop(t + dur + (rel || .06) + .02); if (R.live) { R.live.add(s); s.onended = () => R.live.delete(s); } return { s, g, end: t + dur };
  }
  function note(R, inst, m, t, dur, vel, bus, rel) { const N = MAN[inst].n; let k = 0; N.forEach((x, i) => { if (Math.abs(x - m) < Math.abs(N[k] - m)) k = i; }); return hit(R, inst, k, Math.pow(2, (m - N[k]) / 12), t, dur, vel, bus, rel); }
  const drum = (R, l, t, vel, bus) => hit(R, 'drums', MAN.drums.n.indexOf(l), 1, t, 1.2, vel, bus || 'drums');

  /* ---------- Jouer une mesure ---------- */
  const DV = { x: .62, X: .92, o: .26 }, DG = { k: 1, s: .8, r: .7, c: .6, h: .34, p: .3, o: .34, d: .36, b: .4, z: .5, t: .8, m: .8, l: .9, e: .3, j: .28, g: .6, q: .5, w: .6, v: .26, y: .45, n: .5, u: .5, B: .5, S: .5, K: 1, N: .7, H: .3 };
  const human = i => 1 + (((i * 7919) % 13) / 13 - .5) * .16; // toujours pareil, jamais mécanique
  function voicing(c) { let q = Ch.Q[c.q]; if (q.length > 4) q = q.filter(x => x !== 7); return q.map(i => { let m = 57 + ((c.r + i - 9) % 12 + 12) % 12; return m; }).sort((a, b) => a - b); }
  const bassNote = (c, k, nx) => {
    const lo = p => { const m = 28 + ((p - 4) % 12 + 12) % 12; return m; }, q = Ch.Q[c.q], r = lo(c.b != null ? c.b : c.r), R0 = lo(c.r), th = q.find(x => x === 3 || x === 4), up = x => { let m = R0 + x; return m; };
    if (k === '3') return up(th != null ? th : 7); if (k === '5') return up(q.includes(6) && !q.includes(7) ? 6 : q.includes(8) && !q.includes(7) ? 8 : 7); if (k === '7') return up(q.includes(11) ? 11 : q.includes(10) ? 10 : q.includes(9) ? 9 : 12); if (k === '8') return r + 12;
    if (k === 'a') { const n = lo(nx.b != null ? nx.b : nx.r); return n > R0 ? n - 1 : n + 1; } return r;
  };
  // durée d'une note : elle tient sur les « - » jusqu'au prochain accord
  const len = (p, i, n, cut) => { let k = 1; while (i + k < n && p[i + k] === '-' && !cut.includes(i + k)) k++; return k; };
  // bar = { ch: [accords], e, first, last, nx } ; sd = durée d'un pas
  function step(R, st, bar, i, t, sd, no) {
    const n = st.n, cs = bar.ch, per = n / cs.length, cut = cs.map((_, k) => Math.round(k * per)), ci = Math.min(cs.length - 1, Math.floor(i / per + 1e-6)), c = cs[ci], nx = cs[ci + 1] || bar.nx || c, isCut = cut.includes(i), v = [.72, 1, 1.12][bar.e == null ? 1 : bar.e], hu = human(i + no * 5);
    const beat = i % st.d === 0;
    if (beat) drum(R, i === 0 ? 'M' : 'O', t, i === 0 ? .9 : .6, 'click');
    if (st.sw && i % 2) t += sd * st.sw * 2;
    const fill = bar.last && i >= n - st.d && st.d > 2;
    Object.entries(st.dr).forEach(([l, p]) => { const x = p[i % p.length]; if (!DV[x] || (fill && 'shdorHN'.includes(l))) return; if (bar.e === 0 && 'szcNXt'.includes(l)) l = 'r'; drum(R, l, t, DV[x] * DG[l] * v * hu); });
    if (fill && bar.e !== 0) { const k = i - (n - st.d), sq = st.d === 3 ? 'sml' : st.d === 6 ? 's.m.l.' : 'sstl'; if (sq[k] && sq[k] !== '.') drum(R, sq[k], t, (.42 + k * .1) * v); }
    if (i === 0 && bar.first && bar.e === 2 && 'z' in DG) drum(R, 'z', t, .42);
    if (!c) return;
    const get = P => { const p = P[1][no % P[1].length]; let x = p[i]; if (isCut && i && x === '-') x = null; return [p, x]; };
    if (st.ba) { let [p, x] = get(st.ba); if (x == null) x = '1'; if (x !== '.' && x !== '-') { if (isCut && x !== 'a') x = '1'; if (x === 'a' && !(bar.nx || cs[ci + 1])) x = '5'; note(R, st.ba[0], bassNote(c, x, nx), t, len(p, i, n, cut) * sd * .96, .8 * v * hu, 'bass', .05); } }
    if (st.k) { let [p, x] = get(st.k); if (x == null) x = /\d/.test(p) ? '1' : 'x'; const V = voicing(c), d = len(p, i, n, cut) * sd;
      if (/\d/.test(x)) note(R, st.k[0], V[(+x - 1) % V.length] + 12 * Math.floor((+x - 1) / V.length), t, Math.min((n - i) * sd, 4 * sd + d), .55 * v * hu, 'keys', .2);
      else if (DV[x]) V.forEach((m, k) => note(R, st.k[0], m, t + k * .004, d * (d > sd * 1.5 ? .98 : .8), (.34 + DV[x] * .24) * v * hu, 'keys', d > sd * 2 ? .18 : .07)); }
    if (st.g) { let [p, x] = get(st.g); if (x == null) x = /\d/.test(p) ? '1' : 'd'; if (x !== '-') {
      let S = Ch.guitarMidi(Ch.guitar(c)[0] || []).map((m, k) => [m, k]).filter(y => y[0] != null); const I = st.g[0];
      if (I === 'drive') { const r = 40 + ((c.r - 4) % 12 + 12) % 12, five = Ch.Q[c.q].includes(6) && !Ch.Q[c.q].includes(7) ? 6 : 7; S = [[r, 0], [r + five, 1], [r + 12, 2]]; }
      const kill = () => { R.gtr.forEach(o => { if (o.end > t) { try { o.g.gain.cancelScheduledValues(t); o.g.gain.setTargetAtTime(0, t, .012); } catch (e) {} } }); R.gtr = []; };
      const d = len(p, i, n, cut) * sd;
      if (x === '.') kill();
      else if (x === 'x') { kill(); S.slice(-3).forEach(y => note(R, 'mute' in buf ? 'mute' : I, y[0], t, .045, .3 * v, 'guitar', .02)); }
      else if (/\d/.test(x)) { const y = x === '1' ? S[0] : S.find(z => z[1] >= +x - 1) || S[S.length - 1]; note(R, I, y[0], t, Math.max(d, Math.min((n - i) * sd, 3 * st.d * sd / 2)), .62 * v * hu, 'guitar', .15); }
      else { kill(); const up = x === 'u', Z = up ? S.slice(-4).reverse() : S; R.gtr = Z.map((y, k) => note(R, I, y[0], t + k * (I === 'drive' ? .003 : up ? .008 : .011), d, (x === 'D' ? .52 : up ? .34 : .43) * v * hu * (I === 'drive' ? .9 : 1), 'guitar', d < sd * 1.5 ? .03 : .1)).filter(Boolean); }
    } }
  }
  // grille → suite de mesures à jouer ; sel = { s: section } ou { a, b: mesures } ; tr = transposition
  const shift = (c, tr) => c && { r: (c.r + tr + 24) % 12, q: c.q, b: c.b == null ? null : (c.b + tr + 24) % 12 };
  function flat(band, sel) {
    const out = []; let g = 0;
    (band.secs || []).forEach((s, si) => { const g0 = g; g += s.b.length; if (sel && sel.s != null && sel.s !== si) return; for (let r = 0; r < (sel ? 1 : s.r || 1); r++) s.b.forEach((x, bi) => { const gi = g0 + bi; if (sel && sel.a != null && (gi < sel.a || gi > sel.b)) return; out.push({ si, bi, gi, e: s.e, first: bi === 0, last: bi === s.b.length - 1 && s.b.length > 1, ch: x.split(' ').map(y => shift(Ch.parse(y), band.tr || 0)) }); }); });
    out.forEach((b, i) => { b.nx = out[(i + 1) % out.length].ch[0]; }); return out;
  }

  /* ---------- Lecture ---------- */
  const S = { on: false, rate: 1, q: [], cur: null }; let tm = 0;
  // o = { sel, rate, up: accélère tous les n tours (0 = non), loop, count, at: mesure de départ, onstop, silent }
  async function play(band, o) {
    o = o || {}; stop(); const my = S.id = {}; audio(); const st = style(band.st);
    await load(need(st).concat(st.g && /x/.test(st.g[1][0]) ? 'mute' : [])); if (S.id !== my) return false;
    if (ctx.state !== 'running') await ctx.resume(); if (S.id !== my) return false;
    const bars = flat(band, o.sel); if (!bars.length) return false;
    Object.assign(S, { on: true, band, st, bars, rate: o.rate || 1, up: o.up || 0, loop: o.loop !== false, i: 0, bi: Math.max(0, o.at ? bars.findIndex(b => b.gi >= o.at) : 0), pass: 0, q: [], cur: null, onstop: o.onstop, n: 0 });
    rig.live = new Set(); rig.gtr = []; mix(band); let t = ctx.currentTime + .12;
    if (o.count !== false) { const sp = 60 / (band.tp * S.rate), nb = st.b === 2 ? 2 : st.b, div = st.b === 2 ? 1 : 1; for (let k = 0; k < nb * div; k++) { drum(rig, k ? 'O' : 'M', t, .9, 'count'); S.q.push({ t, count: nb - k }); t += sp; } }
    S.t0 = S.next = t; tm = setInterval(tick, 40); tick(); return true;
  }
  function tick() {
    if (!S.on) return; const ahead = document.hidden ? 2.6 : .22;
    if (ctx.state !== 'running') { ctx.resume().catch(() => {}); return; }
    if (S.next < ctx.currentTime - .4) S.next = ctx.currentTime + .05; // téléphone endormi un instant : on repart proprement
    while (S.next < ctx.currentTime + ahead) {
      if (S.end) { if (ctx.currentTime > S.next - .1) { const f = S.onstop; stop(); f && f(); } return; }
      const b = S.bars[S.bi], sd = 60 / (S.band.tp * S.rate) / S.st.d;
      if (S.i % S.st.d === 0) S.q.push({ t: S.next, bar: S.bi, gi: b.gi, si: b.si, beat: S.i / S.st.d, part: Math.min(b.ch.length - 1, Math.floor(S.i / S.st.n * b.ch.length + 1e-6)), rate: S.rate, pass: S.pass });
      step(rig, S.st, b, S.i, S.next, sd, S.n); S.next += sd;
      if (++S.i >= S.st.n) { S.i = 0; S.n++; if (++S.bi >= S.bars.length) { S.bi = 0; S.pass++; if (!S.loop) S.end = true; else if (S.up && S.pass % S.up === 0 && S.rate < 1) S.rate = Math.min(1, Math.round((S.rate + .1) * 100) / 100); } }
    }
  }
  function stop() { clearInterval(tm); S.on = false; S.end = false; S.id = null; if (rig && rig.live) { rig.live.forEach(s => { try { s.stop(); } catch (e) {} }); rig.live.clear(); } S.q = []; S.cur = null; }
  // où en est la musique, au moment où on l'entend
  function now() { if (!S.on) return null; const lat = ctx.outputLatency || ctx.baseLatency || 0, t = ctx.currentTime - lat; while (S.q.length && S.q[0].t <= t) S.cur = S.q.shift(); return S.cur; }
  function mix(band) { if (!rig) return; const m = band.mix || {}; if (!rig.bus.count) { rig.bus.count = ctx.createGain(); rig.bus.count.gain.value = .5; rig.bus.count.connect(rig.comp); } CH.forEach(k => { const v = m[k] == null ? (k === 'click' ? 0 : 1) : m[k]; rig.bus[k].gain.setTargetAtTime(VOL[k] * v, ctx.currentTime, .015); }); }
  async function preview(c, inst) {
    if (typeof c === 'string') c = Ch.parse(c); if (!c) return; audio(); const I = inst === 'piano' ? 'piano' : inst === 'bass' ? 'bass' : 'steel'; await load([I]); const t = ctx.currentTime + .02; mix({});
    if (I === 'bass') Ch.Q[c.q].concat(12).forEach((x, k) => note(rig, I, bassNote(c, '1') + x, t + k * .28, .27, .8, 'bass'));
    else (I === 'piano' ? voicing(c).concat() : Ch.guitarMidi(Ch.guitar(c)[0]).filter(x => x != null)).forEach((m, k) => note(rig, I, m, t + k * (I === 'piano' ? .004 : .035), 2.2, .55, I === 'piano' ? 'keys' : 'guitar', .3));
  }
  // le morceau entier en fichier audio
  async function wav(band) {
    audio(); const st = style(band.st); await load(need(st).concat('mute')); const bars = flat(band), sd = 60 / band.tp / st.d, L = bars.length * st.n * sd + 2.2, sr = 44100, C = new OfflineAudioContext(2, Math.ceil(L * sr), sr), R = makeRig(C), m = band.mix || {};
    CH.forEach(k => { R.bus[k].gain.value = VOL[k] * (m[k] == null ? (k === 'click' ? 0 : 1) : m[k]); }); let t = .1, n = 0; bars.forEach(b => { for (let i = 0; i < st.n; i++) { step(R, st, b, i, t, sd, n); t += sd; } n++; });
    const b = await C.startRendering(); return toWav([b.getChannelData(0), b.getChannelData(1)], sr);
  }
  function toWav(chs, sr) {
    const n = chs[0].length, k = chs.length, a = new DataView(new ArrayBuffer(44 + n * k * 2)), w = (o, s) => { for (let i = 0; i < s.length; i++) a.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); a.setUint32(4, 36 + n * k * 2, true); w(8, 'WAVEfmt '); a.setUint32(16, 16, true); a.setUint16(20, 1, true); a.setUint16(22, k, true); a.setUint32(24, sr, true); a.setUint32(28, sr * k * 2, true); a.setUint16(32, k * 2, true); a.setUint16(34, 16, true); w(36, 'data'); a.setUint32(40, n * k * 2, true);
    let o = 44; for (let i = 0; i < n; i++) for (let c = 0; c < k; c++) { a.setInt16(o, Math.max(-1, Math.min(1, chs[c][i])) * 32767, true); o += 2; } return new Blob([a], { type: 'audio/wav' });
  }
  return { ST, style, play, stop, now, mix, preview, wav, toWav, flat, audio, S, CH, rig: () => rig };
})();
if (typeof module !== 'undefined') module.exports = Band;
