// Mixo studio : les accords. Lecture, écriture, transposition, tonalité, dessins guitare / basse / piano.
const Ch = (() => {
  const ABC = { s: ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], b: ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] };
  const DO = { C: 'Do', D: 'Ré', E: 'Mi', F: 'Fa', G: 'Sol', A: 'La', B: 'Si' };
  const LET = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  // qualité : notes de l'accord (en demi-tons depuis la fondamentale)
  const Q = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], 5: [0, 7], sus2: [0, 2, 7], sus4: [0, 5, 7], '7sus4': [0, 5, 7, 10], 6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 9: [0, 4, 7, 10, 14], m9: [0, 3, 7, 10, 14], maj9: [0, 4, 7, 11, 14], add9: [0, 4, 7, 14], 11: [0, 4, 7, 10, 14, 17], 13: [0, 4, 7, 10, 14, 21], '7b9': [0, 4, 7, 10, 13], '7#9': [0, 4, 7, 10, 15], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8], mmaj7: [0, 3, 7, 11] };
  const AL = { M: '', maj: '', min: 'm', '-': 'm', dom7: '7', M7: 'maj7', Maj7: 'maj7', '7M': 'maj7', '7maj': 'maj7', ma7: 'maj7', 'Δ': 'maj7', 'Δ7': 'maj7', min7: 'm7', '-7': 'm7', sus: 'sus4', 4: 'sus4', 2: 'sus2', '7sus': '7sus4', '9sus4': '7sus4', '9sus': '7sus4', '°': 'dim', o: 'dim', '°7': 'dim7', o7: 'dim7', 'ø': 'm7b5', 'ø7': 'm7b5', 'm7-5': 'm7b5', 'm7(b5)': 'm7b5', '+': 'aug', '(add9)': 'add9', add2: 'add9', M9: 'maj9', min9: 'm9', '-9': 'm9', min6: 'm6', '-6': 'm6', m11: 'm7', maj13: 'maj9', '7+': 'aug', '7#5': 'aug', '7(b9)': '7b9', '7(#9)': '7#9', '6/9': '6', 69: '6', mM7: 'mmaj7', madd9: 'm9' };
  const memo = new Map();
  // « Am7/G », « Sol », « La mineur », « Fa#m » → { r, q, b } ou null
  function parse(x) {
    x = String(x || '').trim(); if (memo.has(x)) return memo.get(x);
    let s = x.replace(/♯/g, '#').replace(/♭/g, 'b'), m;
    s = s.replace(/^(Do|R[ée]|Mi|Fa|Sol|La|Si)(?![ac-ln-zé])/i, k => ({ do: 'C', re: 'D', 'ré': 'D', mi: 'E', fa: 'F', sol: 'G', la: 'A', si: 'B' })[k.toLowerCase()]);
    s = s.replace(/\/(Do|R[ée]|Mi|Fa|Sol|La|Si)/i, (_, k) => '/' + ({ do: 'C', re: 'D', 'ré': 'D', mi: 'E', fa: 'F', sol: 'G', la: 'A', si: 'B' })[k.toLowerCase()]);
    s = s.replace(/^([A-G][#b]?)\s*(mineur|minor)$/i, '$1m').replace(/^([A-G][#b]?)\s*(majeur|major)$/i, '$1');
    let out = null;
    if ((m = s.match(/^([A-G])([#b]?)(.*?)(?:\/([A-G])([#b]?))?$/))) {
      let q = m[3]; if (!(q in Q)) q = q in AL ? AL[q] : null;
      const n = (l, a) => (LET[l] + (a === '#' ? 1 : a === 'b' ? 11 : 0)) % 12;
      if (q != null) { out = { r: n(m[1], m[2]), q, b: m[4] ? n(m[4], m[5]) : null }; if (out.b === out.r) out.b = null; }
    }
    memo.set(x, out); return out;
  }
  const flatKey = k => k ? [5, 10, 3, 8, 1].includes(k.m ? (k.r + 3) % 12 : k.r) : false; // tonalités à bémols
  const note = (pc, fl, dore) => { const n = ABC[fl ? 'b' : 's'][((pc % 12) + 12) % 12]; return dore ? DO[n[0]] + n.slice(1) : n; };
  function name(c, tr, key, dore) {
    if (typeof c === 'string') c = parse(c); if (!c) return '—'; const k = key ? { r: (key.r + (tr || 0) + 12) % 12, m: key.m } : null, fl = k ? flatKey(k) : false;
    // une basse ou un accord bémol courant reste lisible en majeur sans altération (Bb plutôt que A#)
    const f2 = fl || (k && !fl && [10, 3].includes((c.r + (tr || 0) + 12) % 12) && [0, 7, 2].includes(k.m ? (k.r + 3) % 12 : k.r));
    return note(c.r + (tr || 0), f2, dore) + c.q + (c.b != null ? '/' + note(c.b + (tr || 0), f2, dore) : '');
  }
  const keyName = (k, tr, dore, maj, min) => note(k.r + (tr || 0), flatKey({ r: (k.r + (tr || 0) + 12) % 12, m: k.m }), dore) + ' ' + (k.m ? min : maj);
  const notes = c => Q[c.q].map(i => (c.r + i) % 12);
  // tonalité la plus probable d'une suite d'accords (liste de { c, w })
  function findKey(list) {
    const MAJ = { 0: '', 2: 'm', 4: 'm', 5: '', 7: '', 9: 'm' }, MIN = { 0: 'm', 3: '', 5: 'm', 7: 'm', 8: '', 10: '' };
    let best = { r: 0, m: 0 }, bs = -1; const L = list.filter(x => x.c);
    for (let r = 0; r < 12; r++) for (const m of [0, 1]) {
      let s = 0; L.forEach((x, i) => {
        const d = (x.c.r - r + 12) % 12, third = Q[x.c.q].includes(3) ? 'm' : '', D = m ? MIN : MAJ, w = x.w || 1;
        if (d in D) s += (D[d] === third ? 1 : m && d === 7 && !third ? 1.1 : 0.25) * w;
        if (d === 0 && third === (m ? 'm' : '')) s += (i === 0 ? 1.6 : 0) + (i === L.length - 1 ? 1.2 : 0) + 0.25 * w;
        if (d === 7 && Q[x.c.q].includes(10) && Q[x.c.q].includes(4)) s += 0.4 * w;
      });
      if (s > bs + 1e-6) { bs = s; best = { r, m }; }
    }
    return best;
  }
  // accords naturels de la tonalité, proposés en premier
  const diatonic = k => (k.m ? [[0, 'm'], [3, ''], [5, 'm'], [7, 'm'], [7, '7'], [8, ''], [10, '']] : [[0, ''], [2, 'm'], [4, 'm'], [5, ''], [7, ''], [7, '7'], [9, 'm']]).map(([d, q]) => ABC[flatKey(k) ? 'b' : 's'][(k.r + d) % 12] + q);
  const simple = c => { if (typeof c === 'string') c = parse(c); if (!c) return c; const n = Q[c.q]; return { r: c.r, q: c.q === '5' ? '5' : n.includes(3) ? (n.includes(6) && !n.includes(7) ? 'dim' : 'm') : c.q === 'aug' ? 'aug' : '', b: null }; };
  // texte collé (paroles + accords, « Am | F C | G ») → sections de mesures
  function parseSheet(txt) {
    const secs = []; let cur = null; const HEAD = /^\s*[[(]?\s*((?:pr[ée]-?)?(?:refrain|chorus)|couplet|verse|intro|outro|pont|bridge|solo|final|fin|coda|פזמון|בית|מעבר|פתיחה|סיום|припев|куплет|вступление|проигрыш|кода)\s*([0-9]*)[^\])]*[\])]?\s*:?\s*$/i;
    String(txt || '').split(/\r?\n/).forEach(l => {
      const h = l.match(HEAD); if (h) { cur = { n: (h[1][0].toUpperCase() + h[1].slice(1).toLowerCase() + (h[2] ? ' ' + h[2] : '')).trim(), r: 1, e: /refrain|chorus|פזמון|припев/i.test(h[1]) ? 2 : /intro|outro|פתיחה|вступление/i.test(h[1]) ? 0 : 1, b: [] }; secs.push(cur); return; }
      const inl = [...l.matchAll(/\[([^\]\s]+)\]/g)].map(m => m[1]).filter(parse); // format [Am]paroles
      let bars = [];
      if (inl.length) bars = inl;
      else {
        const rep = l.match(/[x×]\s*([2-8])\s*$/i), body = l.replace(/[x×]\s*[2-8]\s*$/i, ''), tk = body.split(/[\s|,;:–—]+|(?<!\w)-(?!\w)/).filter(Boolean), ok = tk.filter(x => parse(x) || x === '%');
        if (!ok.length || ok.length < tk.length * 0.75) return; // une ligne de paroles
        if (/\|/.test(body)) { let last = ''; bars = body.split('|').map(x => x.split(/[\s,]+/).filter(y => parse(y) || y === '%').join(' ')).filter(Boolean).map(x => last = x === '%' ? last : x); }
        else bars = ok.filter(x => x !== '%');
        if (rep) bars = [].concat(...Array(+rep[1]).fill(bars));
      }
      if (!cur) { cur = { n: 'A', r: 1, e: 1, b: [] }; secs.push(cur); }
      cur.b.push(...bars.map(b => b.split(' ').slice(0, 4).map(x => { const c = parse(x); return name(c); }).join(' ')));
    });
    return secs.filter(s => s.b.length).map(s => Object.assign(s, { b: s.b.slice(0, 200) })).slice(0, 24);
  }

  /* ---------- Guitare ---------- */
  const TUN = [40, 45, 50, 55, 59, 64], X = -1, f = s => [...s].map(c => c === 'x' ? X : parseInt(c, 16));
  const OPEN = { '0:': 'x32010', '2:': 'xx0232', '4:': '022100', '7:': '320003', '9:': 'x02220', '9:m': 'x02210', '4:m': '022000', '2:m': 'xx0231', '0:7': 'x32310', '2:7': 'xx0212', '4:7': '020100', '7:7': '320001', '9:7': 'x02020', '11:7': 'x21202', '9:m7': 'x02010', '4:m7': '020000', '2:m7': 'xx0211', '0:maj7': 'x32000', '2:maj7': 'xx0222', '4:maj7': '021100', '5:maj7': 'xx3210', '7:maj7': '320002', '9:maj7': 'x02120', '9:sus2': 'x02200', '9:sus4': 'x02230', '2:sus2': 'xx0230', '2:sus4': 'xx0233', '4:sus4': '022200', '0:add9': 'x32030', '7:sus4': '3x0013', '9:7sus4': 'x02030', '0:6': 'x32210', '2:6': 'xx0202', '9:add9': 'x02420', '7:6': '320000', '4:9': '020102' };
  const SL = { '0::4': '032010', '7::11': 'x20003', '2::6': '200232', '9:m:7': '302210', '0::7': '332010', '9:m:4': '002210', '2:m:0': 'x30231' };
  const EF = { '': '022100', m: '022000', 7: '020100', m7: '020000', maj7: '0x110x', sus4: '022200', 6: '022120', m6: '022020', 5: '022xxx', 13: '020120', '7sus4': '020200', aug: '032110' };
  const AF = { '': 'x02220', m: 'x02210', 7: 'x02020', m7: 'x02010', maj7: 'x02120', sus2: 'x02200', sus4: 'x02230', 5: 'x022xx', dim: 'x0121x', dim7: 'x01212', m7b5: 'x0101x', aug: 'x03221', 6: 'x02222', m6: 'x02212', '7sus4': 'x02030', 11: 'x00020', mmaj7: 'x02110' };
  // formes relatives (certaines notes sous la fondamentale)
  const AR = { 9: [X, 0, -1, 0, 0, 0], m9: [X, 0, -2, 0, 0, X], maj9: [X, 0, -1, 1, 0, X], '7b9': [X, 0, -1, 0, -1, X], '7#9': [X, 0, -1, 0, 1, X] }, DR = { add9: [X, X, 0, -1, -2, 0] };
  const SX = -9; // corde muette dans les formes relatives
  const gm = new Map();
  function guitar(c) {
    const k = c.r + ':' + c.q + ':' + (c.b == null ? '' : c.b); if (gm.has(k)) return gm.get(k);
    const L = [], add = (fr, pri) => { if (fr.every(x => x === X || (x >= 0 && x <= 15)) && !L.some(o => o.f.join() === fr.join())) L.push({ f: fr, p: pri }); };
    if (c.b != null && SL[k]) add(f(SL[k]), 0);
    if (OPEN[c.r + ':' + c.q]) add(f(OPEN[c.r + ':' + c.q]), 1);
    const mv = (F, root) => { const n = (c.r - TUN[root] % 12 + 24) % 12; const o = f(F); add(o.map(x => x === X ? X : x + n), 2 + n); };
    if (EF[c.q]) mv(EF[c.q], 0); if (AF[c.q]) mv(AF[c.q], 1);
    const rel = (R, root) => { let n = (c.r - TUN[root] % 12 + 24) % 12; const lo = Math.min(...R.filter((x, i) => i >= root && !(x === X && i > root + 3))); if (n + lo < 0) n += 12; add(R.map((x, i) => i < root || (i === 5 && R !== AR[9] && R !== DR.add9) ? X : x + n), 2 + n); };
    if (AR[c.q]) rel(AR[c.q], 1); if (DR[c.q]) rel(DR[c.q], 2);
    L.sort((a, b) => a.p - b.p); const r = L.slice(0, 3).map(x => x.f); gm.set(k, r); return r;
  }
  const guitarMidi = fr => fr.map((x, i) => x === X ? null : TUN[i] + x);
  function svgGuitar(fr, c) {
    const on = fr.filter(x => x > 0), hi = Math.max(0, ...on), lo = hi <= 4 ? 1 : Math.min(...on), n = Math.max(4, hi - lo + 1), x = i => 22 + i * 15, y = j => 22 + j * 19;
    let s = `<svg class="cd" viewBox="0 0 116 ${30 + n * 19}" role="img" aria-label="${fr.map(v => v < 0 ? 'x' : v).join(' ')}">`;
    for (let j = 0; j <= n; j++) s += `<path d="M22 ${y(j)}H97" class="${j || lo > 1 ? 'g' : 'nut'}"/>`;
    for (let i = 0; i < 6; i++) s += `<path d="M${x(i)} 22V${y(n)}" class="g"/>`;
    if (lo > 1) s += `<text x="13" y="${y(0) + 14}" class="fn">${lo}</text>`;
    // barré : même case sur au moins 3 cordes, la plus basse de l'accord
    const m = Math.min(...on), bi = fr.map((v, i) => v === m ? i : -1).filter(i => i >= 0), ba = bi.length > 1 && bi[bi.length - 1] - bi[0] >= 3 && !fr.slice(bi[0], bi[bi.length - 1] + 1).some(v => v >= 0 && v < m);
    if (ba) s += `<rect x="${x(bi[0]) - 6}" y="${y(m - lo) + 3.5}" width="${x(bi[bi.length - 1]) - x(bi[0]) + 12}" height="12" rx="6" class="d"/>`;
    fr.forEach((v, i) => { const pc = v < 0 ? -1 : (TUN[i] + v) % 12, r = pc === c.r; s += v < 0 ? `<text x="${x(i)}" y="15" class="xo">×</text>` : v === 0 ? `<circle cx="${x(i)}" cy="11" r="4" class="o${r ? ' r' : ''}"/>` : `<circle cx="${x(i)}" cy="${y(v - lo) + 9.5}" r="6.5" class="d${r ? ' r' : ''}"/>`; });
    return s + '</svg>';
  }
  // clavier : 2 octaves, notes allumées
  function svgPiano(pcs, root, oct) {
    oct = oct || 2; const W = [0, 2, 4, 5, 7, 9, 11], B = { 1: 0, 3: 1, 6: 3, 8: 4, 10: 5 }, w = 16; let s = `<svg class="ckb" viewBox="0 0 ${oct * 7 * w + 2} 62" role="img">`, a = '', b = '';
    const lit = (() => { if (Array.isArray(pcs)) return m => pcs.includes(m); return m => pcs.has(m % 12); })();
    for (let o = 0; o < oct; o++) { W.forEach((n, i) => { const m = o * 12 + n, X0 = 1 + (o * 7 + i) * w; a += `<rect x="${X0}" y="1" width="${w - 1}" height="60" rx="2.5" class="wk${lit(m) ? ' on' : ''}${lit(m) && m % 12 === root ? ' r' : ''}"/>`; }); Object.entries(B).forEach(([n, i]) => { const m = o * 12 + +n, X0 = 1 + (o * 7 + i + 1) * w - 5.5; b += `<rect x="${X0}" y="1" width="10" height="37" rx="2" class="bk${lit(m) ? ' on' : ''}${lit(m) && m % 12 === root ? ' r' : ''}"/>`; }); }
    return s + a + b + '</svg>';
  }
  const pianoKeys = c => { let p = c.r; return Q[c.q].map(i => c.r + i).filter(m => m < 24); };
  // manche : gamme ou notes d'un accord, cases a → b
  function svgNeck(pcs, root, tuning, a, b, label) {
    const T = tuning, n = T.length, x = j => 24 + (j - a) * 30, y = i => 14 + (n - 1 - i) * 17; let s = `<svg class="cn" viewBox="0 0 ${x(b) + 34} ${n * 17 + 26}" style="width:${x(b) + 34}px" role="img">`;
    for (let i = 0; i < n; i++) s += `<path d="M${a ? 24 : x(1)} ${y(i)}H${x(b) + 30}" class="g"/>`;
    for (let j = a; j <= b + 1; j++) if (j || a) s += `<path d="M${x(j)} ${y(n - 1)}V${y(0)}" class="${j === 1 ? 'nut' : 'g'}"/>`;
    [3, 5, 7, 9, 12, 15].filter(j => j >= a && j <= b).forEach(j => { s += `<text x="${x(j) + 15}" y="${n * 17 + 20}" class="fn">${j}</text>`; });
    for (let i = 0; i < n; i++) for (let j = a; j <= b; j++) { const p = (T[i] + j) % 12; if (pcs.has(p)) s += `<circle cx="${x(j) + 15}" cy="${y(i)}" r="8" class="d${p === root ? ' r' : ''}"/><text x="${x(j) + 15}" y="${y(i) + 3}" class="nt${p === root ? ' r' : ''}">${label(p)}</text>`; }
    return s + '</svg>';
  }
  const SC = { pmin: [0, 3, 5, 7, 10], pmaj: [0, 2, 4, 7, 9], min: [0, 2, 3, 5, 7, 8, 10], maj: [0, 2, 4, 5, 7, 9, 11], blues: [0, 3, 5, 6, 7, 10] };
  // capo : celui qui donne le plus d'accords ouverts et faciles
  function capo(list) {
    const EASY = { '0:': 3, '2:': 3, '4:': 3, '7:': 3, '9:': 3, '9:m': 3, '4:m': 3, '2:m': 2.6, '4:7': 3, '9:7': 3, '2:7': 3, '7:7': 2.6, '11:7': 2.3, '0:7': 2.4, '0:maj7': 3, '9:m7': 3, '4:m7': 3, '5:maj7': 2.4, '2:m7': 2.4, '7:maj7': 2.4, '5:': 1 };
    const sc = n => list.reduce((s, x) => { const c = simple(x.c), r = (x.c.r - n + 24) % 12; return s + Math.max(EASY[r + ':' + x.c.q] || 0, (EASY[r + ':' + c.q] || 0) * 0.85) * (x.w || 1); }, 0) - n * 0.12 * list.length;
    let b = 0; const s0 = sc(0); let bs = s0; for (let n = 1; n <= 7; n++) { const s = sc(n); if (s > bs + 0.35 * list.length) { b = n; bs = s; } } return b;
  }
  return { parse, name, note, notes, Q, keyName, findKey, diatonic, simple, parseSheet, guitar, guitarMidi, svgGuitar, svgPiano, svgNeck, pianoKeys, SC, capo, flatKey, TUN, X };
})();
if (typeof module !== 'undefined') module.exports = Ch;
