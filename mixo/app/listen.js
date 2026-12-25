// Mixo studio : l'oreille. Trouver les accords d'un son, s'enregistrer, s'accorder. Tout se passe dans le téléphone, rien n'est envoyé.
/* global Ch, Band */
const Ear = (() => {
  /* ---------- Trouver les accords ---------- */
  const SR = 11025, N = 4096, HOP = 512; // 0,37 s de son par image, une image toutes les 46 ms
  function fft(re, im) {
    const n = re.length; for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
    for (let L = 2; L <= n; L <<= 1) { const a = -2 * Math.PI / L, wr = Math.cos(a), wi = Math.sin(a), h = L >> 1; for (let i = 0; i < n; i += L) { let cr = 1, ci = 0; for (let k = 0; k < h; k++) { const x = i + k, y = x + h, tr = re[y] * cr - im[y] * ci, ti = re[y] * ci + im[y] * cr; re[y] = re[x] - tr; im[y] = im[x] - ti; re[x] += tr; im[x] += ti; const c = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = c; } } }
  }
  const TQ = ['', 'm', '7', 'maj7', 'm7'];
  const TPL = []; for (let r = 0; r < 12; r++) TQ.forEach(q => { const v = new Float32Array(12); Ch.Q[q].forEach((i, k) => { v[(r + i) % 12] = k === 0 ? 1 : k === 1 ? 1 : k === 2 ? .85 : .6; }); let s = 0; v.forEach(x => { s += x * x; }); s = Math.sqrt(s); TPL.push({ r, q, v: v.map(x => x / s) }); });
  // x = son mono (Float32Array, 11025 Hz) → { tempo, beats: [s], bars: ['Am F', …], t: [début de chaque mesure], key, sure: 0..1 }
  async function chords(x, onp, opt) {
    opt = opt || {}; const F = Math.max(0, Math.floor((x.length - N) / HOP) + 1); if (F < 60) return null;
    const win = new Float32Array(N); for (let i = 0; i < N; i++) win[i] = .5 - .5 * Math.cos(2 * Math.PI * i / N);
    const LO = 33, HI = 88, mags = [], flux = new Float32Array(F), re = new Float32Array(N), im = new Float32Array(N); let prev = new Float32Array(N / 2), last = performance.now(), en = 0;
    for (let f = 0; f < F; f++) {
      for (let i = 0; i < N; i++) { re[i] = x[f * HOP + i] * win[i]; im[i] = 0; } fft(re, im);
      const m = new Float32Array(N / 2); let fl = 0; for (let k = 1; k < N / 2; k++) { m[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]); const l = Math.log1p(m[k] * 4), d = l - prev[k]; if (d > 0) fl += d; prev[k] = l; en += m[k]; } flux[f] = fl;
      if (f % 2 === 0) mags.push(m.slice(0, 760)); // l'harmonie change moins vite que le rythme
      if (performance.now() - last > 60) { onp && onp(f / F * .85); await new Promise(r => setTimeout(r, 0)); last = performance.now(); }
    }
    if (en / F < 2) return null; // silence
    // la batterie frappe puis disparaît, les notes tiennent : on garde ce qui tient (valeur médiane sur environ 0,8 s)
    const H = mags.map(m => m.slice()), W9 = new Float32Array(9); for (let f = 0; f < mags.length; f++) { for (let k = 0; k < 760; k++) { for (let j = 0; j < 9; j++) { const v = H[Math.max(0, Math.min(H.length - 1, f + j - 4))][k]; let i = j; while (i > 0 && W9[i - 1] > v) { W9[i] = W9[i - 1]; i--; } W9[i] = v; } mags[f][k] = Math.min(mags[f][k], W9[4] * 1.4); } if (performance.now() - last > 60) { onp && onp(.85 + f / mags.length * .06); await new Promise(r => setTimeout(r, 0)); last = performance.now(); } }
    // accordage du morceau (certains disques ne sont pas pile au diapason)
    const bin = SR / N, hist = new Float32Array(20); mags.forEach(m => { for (let k = 110; k < 600; k++) if (m[k] > m[k - 1] && m[k] >= m[k + 1] && m[k] > 1) { const a = Math.log(m[k - 1] + 1e-9), b = Math.log(m[k]), c = Math.log(m[k + 1] + 1e-9), p = k + .5 * (a - c) / (a - 2 * b + c || 1), n = 69 + 12 * Math.log2(p * bin / 440), d = n - Math.round(n); hist[Math.min(19, Math.floor((d + .5) * 20))] += Math.log1p(m[k]); } });
    let ti = 0, tb = -1; for (let i = 0; i < 20; i++) { const v = hist[i] + .6 * (hist[(i + 1) % 20] + hist[(i + 19) % 20]); const w = v * Math.exp(-.5 * Math.pow(((i + .5) / 20 - .5) / .13, 2)); if (w > tb) { tb = w; ti = i; } } const tune = (ti + .5) / 20 - .5;
    // énergie de chaque note, puis on enlève ce qui n'est que l'écho (harmoniques) d'une note plus grave
    const nb = []; for (let n = LO; n <= HI; n++) { const c = 440 * Math.pow(2, (n + tune - 69) / 12) / bin; nb.push([c, Math.max(.8, c * .025)]); }
    const chroma = mags.map(m => {
      const e = nb.map(([c, w]) => { let s = 0; for (let k = Math.max(1, Math.floor(c - w)); k <= Math.ceil(c + w) && k < m.length; k++) { const d = (k - c) / w; if (Math.abs(d) <= 1) s = Math.max(s, m[k] * (1 - .5 * d * d)); } return s; });
      for (let i = 0; i < e.length; i++) [[12, .5], [19, .42], [24, .3], [28, .28], [31, .15]].forEach(([d, g]) => { if (i + d < e.length) e[i + d] = Math.max(0, e[i + d] - e[i] * g); });
      const c = new Float32Array(12), b = new Float32Array(12); e.forEach((v, i) => { const n = LO + i, l = Math.log1p(v * .6); if (n >= 45) c[n % 12] += l * (n > 76 ? .6 : 1); if (n <= 50) b[n % 12] += l * (n < 45 ? 1.3 : .8); }); return [c, b];
    });
    const fps = SR / HOP;
    // rythme : pulsation la plus régulière entre 60 et 190
    const nov = new Float32Array(F); for (let f = 0; f < F; f++) { let a = 0, c = 0; for (let k = Math.max(0, f - 8); k <= Math.min(F - 1, f + 8); k++) { a += flux[k]; c++; } nov[f] = Math.max(0, flux[f] - a / c); }
    let mx = 0; nov.forEach(v => { mx = Math.max(mx, v); }); if (mx) for (let f = 0; f < F; f++) nov[f] /= mx;
    const ac = l => { const i = Math.floor(l), fr = l - i; let s = 0; for (let f = 0; f + i + 1 < F; f++) s += nov[f] * (nov[f + i] * (1 - fr) + nov[f + i + 1] * fr); return s / (F - i); };
    let bp = 0, bs = -1; for (let bpm = 55; bpm <= 200; bpm += .5) { const l = 60 / bpm * fps, w = Math.exp(-.5 * Math.pow(Math.log2(bpm / 98) / .55, 2)), s = (ac(l) + .5 * ac(l * 2) + .25 * ac(l * 4)) * w; if (s > bs) { bs = s; bp = bpm; } }
    if (opt.tempo) bp = opt.tempo;
    // suivi des temps (la vitesse peut un peu bouger)
    const P = 60 / bp * fps, D = new Float32Array(F), B = new Int32Array(F).fill(-1); for (let f = 0; f < F; f++) { let b = 0, bi = -1; for (let g = Math.max(0, Math.round(f - 1.6 * P)); g <= f - .6 * P; g++) { const s = D[g] - 90 * Math.pow(Math.log((f - g) / P), 2) * .1; if (s > b) { b = s; bi = g; } } D[f] = nov[f] + b; B[f] = bi; }
    let e = F - 1, mD = -1; for (let f = Math.max(0, Math.floor(F - P * 1.2)); f < F; f++) if (D[f] > mD) { mD = D[f]; e = f; } let bt = []; while (e >= 0) { bt.push(e); e = B[e]; } bt.reverse(); while (bt.length > 1 && bt[0] > P * 1.3) bt.unshift(Math.round(bt[0] - P)); if (bt.length < 8) return null;
    onp && onp(.92);
    // son moyen de chaque temps, puis la suite d'accords la plus logique
    const off = N / 2 / HOP, BC = []; for (let i = 0; i < bt.length; i++) { const a = bt[i], b = i + 1 < bt.length ? bt[i + 1] : Math.min(F, a + Math.round(P)), c = new Float32Array(12), z = new Float32Array(12); let k = 0; for (let f = Math.max(0, Math.round((a + 1) / 2)); f <= Math.min(chroma.length - 1, Math.round((b - 2) / 2)); f++) { for (let p = 0; p < 12; p++) { c[p] += chroma[f][0][p]; z[p] += chroma[f][1][p]; } k++; } BC.push([c, z, k]); }
    const nz = v => { let s = 0; v.forEach(q => { s += q * q; }); s = Math.sqrt(s) || 1; return v.map(q => q / s); };
    const T = BC.length, K = TPL.length, sc = BC.map(([c, z]) => { const mn = Math.min(...c), a = nz(c.map(v => v - mn * .7)), b = nz(z); return TPL.map(p => { let s = 0; for (let i = 0; i < 12; i++) s += a[i] * p.v[i]; return s + .42 * b[p.r] + .08 * b[(p.r + 7) % 12] - (p.q === '7' ? .05 : p.q === 'maj7' || p.q === 'm7' ? .065 : 0); }); });
    const vit = kb => { // kb : bonus aux accords de la tonalité
      const V = [sc[0].map((s, i) => s + (kb ? kb[i] : 0))], W = []; for (let t = 1; t < T; t++) { let bj = 0; for (let j = 1; j < K; j++) if (V[t - 1][j] > V[t - 1][bj]) bj = j; const v = [], w = []; for (let j = 0; j < K; j++) { const st = V[t - 1][j], ch = V[t - 1][bj] - .3; w.push(st >= ch ? j : bj); v.push(Math.max(st, ch) + sc[t][j] + (kb ? kb[j] : 0)); } V.push(v); W.push(w); }
      let j = 0; V[T - 1].forEach((v, i) => { if (v > V[T - 1][j]) j = i; }); const o = [j]; for (let t = T - 2; t >= 0; t--) { j = W[t][j]; o.push(j); } return o.reverse(); };
    let path = vit(); const key = Ch.findKey(path.map(j => ({ c: { r: TPL[j].r, q: TPL[j].q, b: null }, w: 1 })));
    const okc = new Set(Ch.diatonic(key).map(n => { const c = Ch.simple(n); return c.r + ':' + c.q; })); path = vit(TPL.map(p => { const c = Ch.simple({ r: p.r, q: p.q, b: null }); return okc.has(c.r + ':' + c.q) ? .06 : 0; }));
    // un même accord s'écrit pareil partout : la septième n'est gardée que si elle revient presque toujours
    const fam = {}; path.forEach(j => { const p = TPL[j], k = p.r + (p.q[0] === 'm' && p.q !== 'maj7' ? 'm' : ''); (fam[k] = fam[k] || {})[p.q] = (fam[k][p.q] || 0) + 1; });
    path = path.map(j => { const p = TPL[j], mn = p.q[0] === 'm' && p.q !== 'maj7', f = fam[p.r + (mn ? 'm' : '')], n = Object.values(f).reduce((a, b) => a + b, 0), top = Object.keys(f).sort((a, b) => f[b] - f[a])[0], q = f[top] >= n * .7 ? top : mn ? 'm' : ''; return TPL.findIndex(z => z.r === p.r && z.q === q); });
    // premier temps de la mesure : là où les accords changent, et où ça frappe
    const bpb = opt.beats || 4; let ph = 0, pb = -1; for (let o = 0; o < bpb; o++) { let s = 0; for (let i = 1; i < T; i++) if (path[i] !== path[i - 1] && (i - o + bpb * 9) % bpb === 0) s += 1; for (let i = o; i < T; i += bpb) s += .12 * nov[bt[i]]; if (s > pb + 1e-6) { pb = s; ph = o; } }
    const bars = [], times = [], nm = j => Ch.name({ r: TPL[j].r, q: TPL[j].q, b: null }, 0, key), at = i => Math.round((bt[Math.min(T - 1, i)] * HOP + N / 2) / SR * 100) / 100 + (i >= T ? 60 / bp * (i - T + 1) : 0);
    for (let i = ph ? ph - bpb : 0; i < T; i += bpb) {
      const g = []; for (let k = 0; k < bpb; k++) { const q = path[Math.max(0, Math.min(T - 1, i + k))]; g.push(q); } if (i + bpb > T + 1) break;
      // au plus 2 accords par mesure (moitié / moitié) pour rester lisible
      const h = Math.floor(bpb / 2), top = a => a.slice().sort((p, q) => a.filter(z => z === q).length - a.filter(z => z === p).length)[0], u = bpb % 2 ? top(g) : top(g.slice(0, h)), w = bpb % 2 ? u : top(g.slice(h));
      const all = top(g), cnt = g.filter(z => z === all).length; bars.push(cnt >= bpb - 1 || u === w ? nm(all) : nm(u) + ' ' + nm(w)); times.push(Math.max(0, i < 0 ? at(0) + i * 60 / bp : at(i)));
    }
    let sure = 0; path.forEach((j, t) => { const s = sc[t].slice().sort((a, b) => b - a); sure += Math.min(1, Math.max(0, (sc[t][j] - .62) / .4)); }); onp && onp(1);
    const real = bt.length > 4 ? 60 / ((bt[bt.length - 1] - bt[0]) / (bt.length - 1) / fps) : bp;
    return { tempo: Math.round(real), bars, t: times, key, sure: sure / T, beats: bt.map(f => (f * HOP + N / 2) / SR), perBeat: path.map(nm) };
  }
  // son quelconque (AudioBuffer) → mono 11025 Hz
  async function mono(b, max) { const L = Math.min(b.duration, max || 480), C = new OfflineAudioContext(1, Math.ceil(L * SR), SR), s = C.createBufferSource(); s.buffer = b; s.connect(C.destination); s.start(); return (await C.startRendering()).getChannelData(0); }
  async function decode(blob) { const a = await blob.arrayBuffer(), c = Band.audio(); return new Promise((ok, no) => { const p = c.decodeAudioData(a, ok, no); if (p && p.then) p.then(ok, no); }); }

  /* ---------- Micro ---------- */
  let mic = null;
  // cb(échantillons, heure du premier échantillon) ; renvoie une fonction pour couper le micro
  async function open(cb) {
    close(); if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('nomic');
    try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) {}
    const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } }), c = Band.audio(); if (c.state !== 'running') await c.resume();
    const src = c.createMediaStreamSource(st), z = c.createGain(); z.gain.value = 0; let nd;
    if (c.audioWorklet) { if (!c.mixoRec) { await c.audioWorklet.addModule('rec-worklet.js'); c.mixoRec = 1; } nd = new AudioWorkletNode(c, 'mixo-rec', { numberOfOutputs: 1 }); nd.port.onmessage = e => cb(e.data.x, e.data.t); }
    else { nd = c.createScriptProcessor(2048, 1, 1); nd.onaudioprocess = e => cb(e.inputBuffer.getChannelData(0).slice(), e.playbackTime - 2048 / c.sampleRate); }
    src.connect(nd); nd.connect(z); z.connect(c.destination); mic = { st, src, nd }; return c;
  }
  function close() { if (!mic) return; try { mic.src.disconnect(); mic.nd.disconnect(); mic.st.getTracks().forEach(t => t.stop()); } catch (e) {} mic = null; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {} }
  // garde tout ce que le micro entend ; stop(depuis) → échantillons à partir de l'heure « depuis »
  async function record(onlevel) {
    const ch = []; let t0 = null, n = 0; const c = await open((x, t) => { if (t0 == null) t0 = t; ch.push(x); n += x.length; if (onlevel) { let m = 0; for (let i = 0; i < x.length; i += 4) m = Math.max(m, Math.abs(x[i])); onlevel(m, n / c0()); } }); const c0 = () => c.sampleRate;
    return { sr: c.sampleRate, stop(from) { close(); const o = new Float32Array(n); let k = 0; ch.forEach(x => { o.set(x, k); k += x.length; }); const sk = from != null && t0 != null ? Math.round((from - t0) * c.sampleRate) : 0; return sk >= 0 ? o.slice(sk) : o; } };
  }
  // hauteur d'une note (accordeur) : { f, n: note midi, c: écart en centièmes }
  function pitch(x, sr) {
    let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i]; if (Math.sqrt(e / x.length) < .004) return null;
    const W = Math.floor(x.length / 2), a = Math.floor(sr / 1000), b = Math.min(W, Math.floor(sr / 38)), d = new Float32Array(b + 2); let run = 0, best = -1; d[0] = 1;
    for (let l = 1; l <= b + 1; l++) { let s = 0; for (let i = 0; i < W; i += 2) { const z = x[i] - x[i + l]; s += z * z; } run += s; d[l] = s * l / (run || 1); }
    for (let l = a; l <= b; l++) if (d[l] < .14) { while (l < b && d[l + 1] < d[l]) l++; best = l; break; } if (best < 0) return null;
    const p = d[best - 1], q = d[best], r = d[best + 1], l = best + (p - r) / (2 * (p - 2 * q + r) || 1), f = sr / l, m = 69 + 12 * Math.log2(f / 440), n = Math.round(m); return { f, n, c: Math.round((m - n) * 100) };
  }
  return { chords, mono, decode, open, close, record, pitch, SR };
})();
if (typeof module !== 'undefined') module.exports = Ear;
