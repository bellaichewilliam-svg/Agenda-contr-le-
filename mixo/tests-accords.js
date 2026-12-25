// accords : toutes les formes de guitare contiennent les bonnes notes ; lecture, tonalité, capo, grilles collées
const Ch = require('./app/chords.js'); let bad = 0, n = 0; const ok = (l, c, i) => { n++; if (!c) { bad++; console.log('ÉCHEC', l, i ?? ''); } };
for (let r = 0; r < 12; r++) for (const q of Object.keys(Ch.Q)) {
  const c = { r, q, b: null }, sh = Ch.guitar(c), want = Ch.notes(c), nm = Ch.name(c);
  ok('forme ' + nm, sh.length); ok('relu ' + nm, JSON.stringify(Ch.parse(nm)) === JSON.stringify(c));
  sh.forEach(f => {
    const m = Ch.guitarMidi(f).filter(x => x != null), pcs = new Set(m.map(x => x % 12)), on = f.filter(x => x > 0);
    ok('notes ' + nm, [...pcs].every(p => want.includes(p)), f.join(' ') + ' → ' + [...pcs]);
    const need = Ch.Q[q].filter(i => !(i === 7 && Ch.Q[q].length > 3) && !(Ch.Q[q].length > 5 && i === 14) && !(q === '13' && i === 14)).map(i => (r + i) % 12);
    ok('complet ' + nm, need.every(p => pcs.has(p)), f.join(' ') + ' manque ' + need.filter(p => !pcs.has(p)));
    ok('basse ' + nm, m[0] % 12 === r, f.join(' ')); ok('écart ' + nm, Math.max(...on) - Math.min(...on) <= 4, f.join(' '));
  });
}
for (const [a, b] of [['Sol', 'G'], ['La mineur', 'Am'], ['Fa#m7', 'F#m7'], ['Rém', 'Dm'], ['Sib', 'Bb'], ['Do/Mi', 'C/E'], ['Mim', 'Em'], ['Bb/D', 'Bb/D'], ['Cmin7', 'Cm7'], ['Solm', 'Gm']]) ok('lire ' + a, JSON.stringify(Ch.parse(a)) === JSON.stringify(Ch.parse(b)), JSON.stringify(Ch.parse(a)));
for (const x of ['Bonjour', 'Hello', 'Ami', 'Eau', 'La vie', 'Sole']) ok('pas un accord : ' + x, !Ch.parse(x));
const K = s => { const k = Ch.findKey(s.split(' ').map(c => ({ c: Ch.parse(c) }))); return Ch.note(k.r, Ch.flatKey(k)) + (k.m ? 'm' : ''); };
for (const [s, k] of [['C G Am F', 'C'], ['Am F C G', 'Am'], ['Em C G D', 'Em'], ['G D Em C', 'G'], ['Dm7 G7 Cmaj7', 'C'], ['Am G F E7', 'Am'], ['Bb F Gm Eb', 'Bb'], ['E A B E', 'E']]) ok('tonalité ' + s, K(s) === k, K(s));
const P = Ch.parseSheet("[Couplet 1]\nAm       F\nMon amour est parti loin\nC    G\nLa vie est belle\n[Refrain]\n| Am F | C G | % |\nF G x2\n[Am]Bonjour [F]toi");
ok('grille collée', P.length === 2 && P[0].b.join() === 'Am,F,C,G' && P[1].b.join() === 'Am F,C G,C G,F,G,F,G,Am,F' && P[1].e === 2, JSON.stringify(P));
const cp = s => Ch.capo(s.split(' ').map(c => ({ c: Ch.parse(c) }))); ok('capo inutile', cp('G D Em C') === 0, cp('G D Em C')); ok('capo utile', cp('Ab Eb Fm Db') === 1, cp('Ab Eb Fm Db'));
console.log((bad ? 'ÉCHEC ' + bad + '/' : 'OK ') + n + ' vérifications d\'accords'); process.exit(bad ? 1 : 0);
