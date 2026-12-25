// Mixo côté musicien : « Jouer ce morceau », boucle de travail et carnet du musicien.
// Chargé avant app.js ; utilise ses fonctions (LS, P, yt, sheet, route…) seulement au moment où on s'en sert.
/* global I18N, LS, S, P, t, esc, icon, fmt, norm, $, toast, route, playList, openPlayer, closePlayer, setRate, searchMus, musQuery, curInstr, isMusician, INSTR, INSTR_LOC, RATES, lyricsSheet, lyClean, sheet, closeSheet, afterNav, IDB, isOwn, studioCard, studioStart, newCard, stName, detailsOf, loadingBox, clean */
Object.assign(I18N.fr, {
  wkGo: 'Jouer ce morceau', wkGoSub: 'Original, backing track, tuto, paroles', wkPlay: 'Jouer', wkOrig: 'Original', wkOrigS: 'La vraie version', wkBack: 'Backing track', wkTuto: 'Tuto', wkLyr: 'Paroles', wkLyrS: 'Elles suivent la chanson',
  wkFind: 'Chercher', wkOther: 'Autres versions', wkFindS: 'Pas encore choisi', wkPick: 'Choisissez une version : elle sera gardée pour ce morceau', wkNone: 'Rien trouvé pour ce morceau.', wkInstr: 'Mon instrument',
  wkParts: 'Passages à travailler', wkPartsE: 'Choisissez un passage difficile : il se répète lentement, puis accélère tout seul.', wkPartNew: 'Travailler un passage', wkPart: n => 'Passage ' + n,
  loop: 'Boucle', loopA: 'Début', loopB: 'Fin', loopSet: 'Toucher ici', loopHint: 'Touchez « Début », puis « Fin » au bon moment.', loopHint2: 'Maintenant, touchez « Fin » à la fin du passage.', loopFrom: 'Vitesse', loopUp: 'Accélère après', loopEvery: n => n + ' fois', loopNo: 'Jamais',
  loopOn: (r, k, n) => '× ' + r + ' · ' + k + ' / ' + n, loopFix: r => '× ' + r, loopSave: 'Garder', loopSaved: 'Passage gardé dans votre carnet', loopStop: 'Arrêter', loopShort: 'Le passage est trop court.', loopReady: 'Lancez d\'abord le morceau.',
  book: 'Carnet du musicien', bookE: 'Votre carnet est vide. Ouvrez le menu ⋮ d\'un titre, puis « Jouer ce morceau », ou créez votre propre accompagnement.', st_todo: 'À apprendre', st_doing: 'En cours', st_done: 'Je maîtrise', bookS: (a, b) => a + ' en cours · ' + b + ' à apprendre', bookS0: 'Vos morceaux, vos notes, vos réglages',
  wkNotes: 'Mes notes', wkKey: 'Tonalité', wkKeyP: 'La mineur, capo 2…', wkCh: 'Accords', wkChP: 'Am  F  C  G', wkAmp: 'Réglages du son', wkAmpP: 'Gain 6, reverb, micro manche…', wkTxt: 'À retenir', wkTxtP: 'Le solo commence à 2:14…', wkRm: 'Retirer du carnet', wkRmQ: 'Retirer ce morceau du carnet ?', wkRmS: 'Vos notes et vos passages, votre accompagnement et vos prises pour ce morceau seront effacés.', wkRmN: 'Garder', wkSaved: 'Ajouté à votre carnet'
});
Object.assign(I18N.he, {
  wkGo: 'לנגן את השיר', wkGoSub: 'מקור, פלייבק, מדריך, מילים', wkPlay: 'לנגן', wkOrig: 'המקור', wkOrigS: 'הגרסה המקורית', wkBack: 'פלייבק', wkTuto: 'מדריך', wkLyr: 'מילים', wkLyrS: 'המילים עוקבות אחרי השיר',
  wkFind: 'חיפוש', wkOther: 'גרסאות אחרות', wkFindS: 'עוד לא נבחר', wkPick: 'בחרו גרסה: היא תישמר לשיר הזה', wkNone: 'לא נמצא דבר לשיר הזה.', wkInstr: 'הכלי שלי',
  wkParts: 'קטעים לתרגול', wkPartsE: 'בחרו קטע קשה: הוא חוזר לאט, ואז מאיץ לבד.', wkPartNew: 'לתרגל קטע', wkPart: n => 'קטע ' + n,
  loop: 'לופ', loopA: 'התחלה', loopB: 'סוף', loopSet: 'לגעת כאן', loopHint: 'געו ב"התחלה" ואז ב"סוף" ברגע הנכון.', loopHint2: 'עכשיו געו ב"סוף" בסיום הקטע.', loopFrom: 'מהירות', loopUp: 'להאיץ אחרי (פעמים)', loopEvery: n => String(n), loopNo: 'אף פעם',
  loopOn: (r, k, n) => '× ' + r + ' · ' + k + ' / ' + n, loopFix: r => '× ' + r, loopSave: 'לשמור', loopSaved: 'הקטע נשמר במחברת', loopStop: 'לעצור', loopShort: 'הקטע קצר מדי.', loopReady: 'קודם הפעילו את השיר.',
  book: 'המחברת של המוזיקאי', bookE: 'המחברת ריקה. פתחו את התפריט ⋮ של שיר ואז "לנגן את השיר", או צרו ליווי משלכם.', st_todo: 'ללמוד', st_doing: 'בתהליך', st_done: 'אני שולט', bookS: (a, b) => a + ' בתהליך · ' + b + ' ללמוד', bookS0: 'השירים, ההערות וההגדרות שלכם',
  wkNotes: 'ההערות שלי', wkKey: 'סולם', wkKeyP: 'לה מינור, קאפו 2…', wkCh: 'אקורדים', wkChP: 'Am  F  C  G', wkAmp: 'הגדרות סאונד', wkAmpP: 'גיין 6, ריוורב…', wkTxt: 'לזכור', wkTxtP: 'הסולו מתחיל ב־2:14…', wkRm: 'להסיר מהמחברת', wkRmQ: 'להסיר את השיר מהמחברת?', wkRmS: 'ההערות, הקטעים, הליווי וההקלטות של השיר יימחקו.', wkRmN: 'להשאיר', wkSaved: 'נוסף למחברת'
});
Object.assign(I18N.ru, {
  wkGo: 'Играть этот трек', wkGoSub: 'Оригинал, минусовка, разбор, текст', wkPlay: 'Играть', wkOrig: 'Оригинал', wkOrigS: 'Настоящая версия', wkBack: 'Минусовка', wkTuto: 'Разбор', wkLyr: 'Текст', wkLyrS: 'Следует за песней',
  wkFind: 'Найти', wkOther: 'Другие версии', wkFindS: 'Ещё не выбрано', wkPick: 'Выберите версию: она сохранится для этого трека', wkNone: 'Ничего не найдено.', wkInstr: 'Мой инструмент',
  wkParts: 'Фрагменты для работы', wkPartsE: 'Выберите трудный фрагмент: он повторяется медленно, затем сам ускоряется.', wkPartNew: 'Разучить фрагмент', wkPart: n => 'Фрагмент ' + n,
  loop: 'Повтор', loopA: 'Начало', loopB: 'Конец', loopSet: 'Нажмите здесь', loopHint: 'Нажмите «Начало», затем «Конец» в нужный момент.', loopHint2: 'Теперь нажмите «Конец» в конце фрагмента.', loopFrom: 'Скорость', loopUp: 'Ускорить после (раз)', loopEvery: n => String(n), loopNo: 'Никогда',
  loopOn: (r, k, n) => '× ' + r + ' · ' + k + ' / ' + n, loopFix: r => '× ' + r, loopSave: 'Сохранить', loopSaved: 'Фрагмент сохранён в тетради', loopStop: 'Стоп', loopShort: 'Фрагмент слишком короткий.', loopReady: 'Сначала включите трек.',
  book: 'Тетрадь музыканта', bookE: 'Тетрадь пуста. Откройте меню ⋮ трека, затем «Играть этот трек», или создайте свой аккомпанемент.', st_todo: 'Выучить', st_doing: 'В работе', st_done: 'Умею', bookS: (a, b) => 'В работе: ' + a + ' · выучить: ' + b, bookS0: 'Ваши треки, заметки и настройки',
  wkNotes: 'Мои заметки', wkKey: 'Тональность', wkKeyP: 'Ля минор, каподастр 2…', wkCh: 'Аккорды', wkChP: 'Am  F  C  G', wkAmp: 'Настройки звука', wkAmpP: 'Гейн 6, реверб…', wkTxt: 'Запомнить', wkTxtP: 'Соло начинается в 2:14…', wkRm: 'Убрать из тетради', wkRmQ: 'Убрать трек из тетради?', wkRmS: 'Заметки, фрагменты, аккомпанемент и записи этого трека будут удалены.', wkRmN: 'Оставить', wkSaved: 'Добавлено в тетрадь'
});

/* ---------- Carnet : rangé sur le téléphone et sur le compte ---------- */
// works = { idDuTitre: { tr, st: 'todo'|'doing'|'done', key, ch, amp, txt, pick: { 'backing:guitar': titre }, loops: [], ts, del } }
const worksAll = () => LS.get('works', {});
const workOf = vid => { const w = worksAll()[vid]; return w && !w.del ? w : null; };
const slimTr = x => ({ vid: x.vid, title: x.title, artist: x.artist, th: x.th, ch: x.ch, chName: x.chName, dur: x.dur });
function workSet(song, patch, quiet) {
  const W = worksAll(), old = W[song.vid] && !W[song.vid].del ? W[song.vid] : { tr: slimTr(song), st: '' }, w = Object.assign({}, old, patch, { ts: Date.now() });
  // une note ou un passage gardé met le morceau dans le carnet
  if (!w.st && (w.key || w.ch || w.amp || w.txt || (w.loops || []).length)) { w.st = 'doing'; if (!quiet) toast(t('wkSaved')); }
  W[song.vid] = w; LS.set('works', W); return w;
}
function workRemove(vid) { IDB.set('takes:' + vid, null); IDB.set('aud:' + vid, null); const W = worksAll(); W[vid] = { del: 1, ts: Date.now() }; LS.set('works', W); }
// deux appareils : pour chaque morceau, la version la plus récente gagne
function mergeWorks(remote) {
  const W = worksAll(); Object.entries(remote || {}).forEach(([k, r]) => { if (r && (!W[k] || (r.ts || 0) > (W[k].ts || 0))) W[k] = r; });
  LS.set('works', W);
}
const booked = () => Object.values(worksAll()).filter(w => w && !w.del && w.st && w.tr).sort((a, b) => (b.ts || 0) - (a.ts || 0));
function bookCard() {
  const L = booked(), n = s => L.filter(w => w.st === s).length;
  return `<a class="li" href="#/carnet"><span class="lk addc imp">${icon('edit_note')}</span><div class="t"><b>${esc(t('book'))}</b><span>${esc(L.length ? t('bookS', n('doing'), n('todo')) : t('bookS0'))}</span></div></a>`;
}
function vCarnet() {
  const L = booked();
  let h = `<div class="pl-top art-top"><button class="ibtn" id="ck-b">${icon('arrow_back')}</button></div><h1 class="wk-h1">${esc(t('book'))}</h1>` + newCard();
  ['doing', 'todo', 'done'].forEach(s => {
    const l = L.filter(w => w.st === s); if (!l.length) return;
    h += `<h2 class="sec">${esc(t('st_' + s))} <small class="cnt">${l.length}</small></h2>` + l.map(w => {
      const inf = [w.band ? stName(w.band.st) : '', w.key, (w.loops || []).length ? t('wkParts') + ' : ' + w.loops.length : ''].filter(Boolean).join(' · ');
      return `<a class="li" href="#/work/${encodeURIComponent(w.tr.vid)}"><img loading="lazy" src="${esc(w.tr.th)}" alt=""><div class="t"><b>${esc(w.tr.title)}</b><span>${esc([w.tr.artist, inf].filter(Boolean).join(' · '))}</span></div></a>`;
    }).join('');
  });
  if (!L.length) h += `<div class="soon">${icon('edit_note')}<span>${esc(t('bookE'))}</span></div>`;
  $('#view').innerHTML = h;
  $('#sb-new').onclick = () => studioStart(null);
  $('#ck-b').onclick = () => { if (history.length > 1) history.back(); else location.hash = '#/library'; };
}

/* ---------- « Jouer ce morceau » ---------- */
// depuis un backing track ou un tuto, on retrouve le morceau d'origine
const songOf = tr => tr && tr.wk && tr.wk !== tr.vid ? ((workOf(tr.wk) || {}).tr || Object.assign({ vid: tr.wk, th: tr.th }, tr.wkT)) : tr;
function goWork(tr) {
  const s = songOf(tr); if (!s || !s.vid) return;
  S.workTr = slimTr(s); closePlayer(true); const h = '#/work/' + encodeURIComponent(s.vid);
  if (location.hash === h) route(true); else location.hash = h;
}
function playWork(song, tr, open) {
  const x = Object.assign({}, slimTr(tr), { wk: song.vid, wkT: { title: song.title, artist: song.artist } });
  playList([x], 0, { type: 'work', name: t('wkGo') }); if (open !== false) openPlayer();
}
const pickKey = m => m + ':' + (curInstr() || '');
async function vWork(vid) {
  const v = $('#view');
  let song = (workOf(vid) || {}).tr || (S.workTr && S.workTr.vid === vid ? S.workTr : null) || P.q.find(x => x.vid === vid);
  if (!song) {
    v.innerHTML = loadingBox();
    try { song = slimTr((await detailsOf([vid]))[0]); } catch (e) { song = null; }
    if (location.hash.indexOf('#/work/' + encodeURIComponent(vid)) !== 0) return;
    if (!song) { v.innerHTML = `<div class="center">${esc(t('errLoad'))}</div>`; return; }
  }
  song = slimTr(song); S.workTr = song;
  const mine = LS.get('instr', []), insL = mine.length ? mine : INSTR, W = () => workOf(vid) || {};
  const found = {}; // résultats de recherche affichés, par type
  const own = isOwn(vid); // création : pas de vidéo YouTube derrière
  const draw = () => {
    const w = W(), cur = curInstr() || '', loc = INSTR_LOC[S.lang] || INSTR_LOC.fr;
    const kind = (m, ic, name) => {
      const p = (w.pick || {})[pickKey(m)], f = found[m];
      return `<div class="wkr"><button class="wkm" data-play="${m}">${p ? `<img src="${esc(p.th)}" alt="">` : `<span class="wki">${icon(ic)}</span>`}<span class="lb"><b>${esc(t(name))}</b><small>${esc(p ? p.title : t('wkFindS'))}</small></span>${p ? `<span class="wkp">${icon('play_arrow', 1)}</span>` : `<span class="wkf">${esc(t('wkFind'))}</span>`}</button>${p && !f ? `<button class="wko" data-find="${m}">${esc(t('wkOther'))}</button>` : ''}` +
        (f ? `<div class="wkl">${f === 'wait' ? loadingBox() : f.length ? `<p>${esc(t('wkPick'))}</p>` + f.map((x, i) => `<button class="wkc" data-c="${m}:${i}"><img loading="lazy" src="${esc(x.th)}" alt=""><span class="lb"><b>${esc(x.title)}</b><small>${esc(x.artist)}${x.dur ? ' · ' + fmt(x.dur) : ''}</small></span></button>`).join('') : `<p>${esc(t('wkNone'))}</p>`}</div>` : '') + `</div>`;
    };
    const fd = k => w[k] ? 'auto' : document.documentElement.dir || 'ltr'; // champ vide : l'exemple s'écrit du côté de la langue
    const field = (k, lab, ph, big) => `<label class="wkn"><span>${esc(t(lab))}</span>${big ? `<textarea data-n="${k}" rows="2" dir="${fd(k)}" maxlength="1500" placeholder="${esc(t(ph))}">${esc(w[k] || '')}</textarea>` : `<input data-n="${k}" dir="${fd(k)}" maxlength="200" autocomplete="off" placeholder="${esc(t(ph))}" value="${esc(w[k] || '')}">`}</label>`;
    v.innerHTML = `<div class="pl-top art-top"><button class="ibtn" id="wk-b">${icon('arrow_back')}</button></div>` +
      `<div class="wkh"><img src="${esc(song.th)}" alt=""><div><h1>${esc(song.title)}</h1><p>${esc(song.artist)}</p></div></div>` +
      `<div class="wks">${['todo', 'doing', 'done'].map(s => `<button data-st="${s}" class="${w.st === s ? 'on' : ''}">${esc(t('st_' + s))}</button>`).join('')}</div>` +
      `<h2 class="sec">${esc(t('wkPlay'))}</h2>` + studioCard(song) +
      `<div class="wki-l"><span>${esc(t('wkInstr'))}</span><div class="chips">${insL.map(i => `<button class="chip${i === cur ? ' on' : ''}" data-ins="${i}">${esc(t('ins_' + i) || loc[i])}</button>`).join('')}</div></div>` +
      (own ? '' : `<div class="wkr"><button class="wkm" data-play="orig"><img src="${esc(song.th)}" alt=""><span class="lb"><b>${esc(t('wkOrig'))}</b><small>${esc(t('wkOrigS'))}</small></span><span class="wkp">${icon('play_arrow', 1)}</span></button></div>` +
      kind('backing', 'piano', 'wkBack') + kind('tuto', 'school', 'wkTuto') +
      `<div class="wkr"><button class="wkm" data-play="lyr"><span class="wki">${icon('lyrics')}</span><span class="lb"><b>${esc(t('wkLyr'))}</b><small>${esc(t('wkLyrS'))}</small></span><span class="wkp">${icon('chevron_right')}</span></button></div>` +
      `<h2 class="sec">${esc(t('wkParts'))}</h2>` +
      ((w.loops || []).length ? w.loops.map((l, i) => `<div class="wkr wkrow"><button class="wkm" data-loop="${i}"><span class="wki">${icon('repeat')}</span><span class="lb"><b>${esc(t('wkPart', i + 1))} · <span dir="ltr">${fmt(l.a)} – ${fmt(l.b)}</span></b><small>${esc(l.tr && l.tr.vid !== vid ? l.tr.title : t('wkOrig'))}</small></span><span class="wkp">${icon('play_arrow', 1)}</span></button><button class="ibtn" data-dl="${i}" aria-label="x">${icon('close')}</button></div>`).join('') : `<p class="wke">${esc(t('wkPartsE'))}</p>`) +
      `<button class="wknew" data-play="part">${icon('repeat')}<span>${esc(t('wkPartNew'))}</span></button>`) +
      ((w.mel || []).length ? `<h2 class="sec">${esc(t('sbMel'))}</h2>` + w.mel.map((m, i) => `<div class="wkr melr"><pre class="tab" dir="ltr">${esc(m)}</pre><button class="ibtn" data-dm="${i}" aria-label="x">${icon('close')}</button></div>`).join('') : '') +
      `<h2 class="sec">${esc(t('wkNotes'))}</h2>` + (own ? field('ly', 'sbOwn', 'sbOwnP', 1) : '') + field('key', 'wkKey', 'wkKeyP') + field('ch', 'wkCh', 'wkChP', 1) + field('amp', 'wkAmp', 'wkAmpP') + field('txt', 'wkTxt', 'wkTxtP', 1) +
      (w.st ? `<button class="wkrm" id="wk-rm">${esc(t('wkRm'))}</button>` : '') + `<div class="wkend"></div>`;
    $('#wk-b').onclick = () => { if (history.length > 1) history.back(); else location.hash = '#/library'; };
    const rm = $('#wk-rm'); if (rm) rm.onclick = () => sheet(`<h4>${esc(t('wkRmQ'))}</h4><div class="sub">${esc(t('wkRmS'))}</div><button class="opt" data-k="y">${icon('delete')}<span class="lb">${esc(t('wkRm'))}</span></button><button class="opt" data-k="n">${icon('bookmark')}<span class="lb">${esc(t('wkRmN'))}</span></button>`,
      e => { const b = e.target.closest('[data-k]'); if (!b) return; closeSheet(); if (b.dataset.k === 'y') { workRemove(vid); draw(); } });
    v.querySelectorAll('[data-n]').forEach(i => { let tm; const save = () => { clearTimeout(tm); tm = 0; if ((W()[i.dataset.n] || '') !== i.value.trim()) { workSet(song, { [i.dataset.n]: i.value.trim() }); paintSt(); } }; i.oninput = () => { i.dir = i.value ? 'auto' : document.documentElement.dir || 'ltr'; clearTimeout(tm); tm = setTimeout(save, 500); }; i.onblur = save; });
  };
  const paintSt = () => v.querySelectorAll('[data-st]').forEach(b => b.classList.toggle('on', b.dataset.st === W().st));
  const find = async m => {
    if (found[m] === 'wait') return; const ins = pickKey(m);
    found[m] = 'wait'; draw();
    let l = [];
    try {
      const ti = lyClean(song.title) || song.title, ar = String(song.artist || '').split(/,| feat\.? | ft\.? /i)[0];
      const r = await searchMus(musQuery(`${ar} ${ti}`, m), m);
      const ws = norm(ti).split(/[^\p{L}\p{N}]+/u).filter(x => x.length > 1), good = m === 'backing' ? /backing|karaoke|instrumental|playback|minus|jam track|drumless|without/ : /tuto|lesson|cours|how to play|cover|tab|chord|learn|מדריך|שיעור|разбор|урок/;
      const sc = x => { const n = norm(x.title); return (ws.length ? ws.filter(q => n.includes(q)).length / ws.length : 0) * 3 + (good.test(n) ? 2 : 0) + (x.dur && (x.dur < 50 || x.dur > 3600) ? -3 : 0); };
      l = r.tracks.filter(x => x.vid !== vid).map((x, i) => [x, sc(x) - i / 50]).filter(z => z[1] > 0).sort((a, b) => b[1] - a[1]).slice(0, 6).map(z => z[0]);
    } catch (e) { found[m] = null; if (e.message !== 'auth' && e.message !== 'quota') toast(t('errLoad')); if (stillHere()) draw(); return; }
    if (ins !== pickKey(m)) return; // instrument changé pendant la recherche
    found[m] = l; if (stillHere()) draw();
  };
  const stillHere = () => location.hash.indexOf('#/work/' + encodeURIComponent(vid)) === 0;
  const nowHere = () => { const c = P.q[P.i]; return c && P.ready && !P.cued && (c.vid === vid || c.wk === vid) ? c : null; };
  draw();
  v.onclick = e => {
    if (!stillHere()) { v.onclick = null; return; }
    const b = e.target.closest('[data-dm],#wk-mk,[data-st],[data-ins],[data-play],[data-find],[data-c],[data-loop],[data-dl]'); if (!b) return; const d = b.dataset;
    if (b.id === 'wk-mk') return studioStart(song);
    if (d.dm) { const l = (W().mel || []).slice(); l.splice(+d.dm, 1); workSet(song, { mel: l }); return draw(); }
    if (d.st) { const was = W().st; workSet(song, { st: d.st }); if (!was) toast(t('wkSaved')); return was ? paintSt() : draw(); }
    if (d.ins) { const l = LS.get('instr', []); if (!l.includes(d.ins)) LS.set('instr', l.concat(d.ins)); LS.set('instrCur', d.ins); delete found.backing; delete found.tuto; return draw(); }
    if (d.find) return find(d.find);
    if (d.c) { const [m, i] = d.c.split(':'), x = found[m][+i]; workSet(song, { pick: Object.assign({}, W().pick, { [pickKey(m)]: slimTr(x) }) }); found[m] = null; draw(); return playWork(song, x); }
    if (d.dl) { const l = (W().loops || []).slice(); l.splice(+d.dl, 1); workSet(song, { loops: l }); return draw(); }
    if (d.loop) { const l = W().loops[+d.loop]; playWork(song, l.tr || song); return loopStart(l.a, l.b, l.r, l.n); }
    if (d.play === 'orig') return playWork(song, song);
    if (d.play === 'part') { if (nowHere()) openPlayer(); else playWork(song, song); return loopPanel(true); }
    if (d.play === 'lyr') { if (!nowHere()) playWork(song, song, false); return lyricsSheet(P.q[P.i]); }
    const p = (W().pick || {})[pickKey(d.play)]; if (p) playWork(song, p); else find(d.play);
  };
}

/* ---------- Boucle de travail ---------- */
// lp = { vid, a, b, r: vitesse de départ, n: répétitions avant d'accélérer (0 = vitesse fixe), k: répétition en cours, r0: vitesse d'avant }
let lp = null, lpT = 0;
const loopActive = () => !!(lp && lp.on);
const rTxt = r => String(r).replace('.', ',');
function loopPanel(open) {
  const pl = $('#player');
  if (!open) { loopStop(); pl.classList.remove('looping'); lp = null; return paintLoop(); }
  const c = P.q[P.i]; if (!c) return toast(t('loopReady'));
  if (!lp || lp.vid !== c.vid) lp = { vid: c.vid, a: null, b: null, r: LS.get('loopR', 0.5), n: LS.get('loopN', 3), k: 1, on: false };
  pl.classList.add('looping'); paintLoop(); const w = $('#p-loop'); if (w && w.scrollIntoView) w.scrollIntoView({ block: 'nearest' });
}
// jouer un passage déjà gardé (le morceau vient d'être lancé)
function loopStart(a, b, r, n) {
  const c = P.q[P.i]; if (!c) return;
  loopStop(); lp = { vid: c.vid, a, b, r: r || 0.5, n: n == null ? 3 : n, k: 1, on: false };
  $('#player').classList.add('looping'); loopRun();
}
function loopRun() {
  if (!lp || lp.a == null || lp.b == null) return;
  if (!lp.on) lp.r0 = P.rate || 1;
  lp.on = true; lp.k = 1; lp.go = true; setRate(lp.r); clearInterval(lpT); lpT = setInterval(loopTick, 120); loopTick(); paintLoop();
}
function loopStop() { clearInterval(lpT); lpT = 0; if (lp && lp.on) { lp.on = false; setRate(lp.r0 || 1); } }
function loopSeek() { lp.hold = Date.now() + 900; try { P.yt.seekTo(lp.a, true); } catch (e) {} }
function loopTick() {
  if (!lp || !lp.on) return;
  const c = P.q[P.i];
  if (!c || c.vid !== lp.vid) { loopStop(); lp = null; $('#player').classList.remove('looping'); return paintLoop(); } // autre titre : la boucle s'arrête
  if (!P.ready || !P.playing || !P.yt.getCurrentTime) return;
  // titre à peine lancé : on attend que le lecteur joue vraiment ce titre
  if (lp.go) { let v = lp.vid; try { v = (P.yt.getVideoData() || {}).video_id || ''; } catch (e) {} if (v !== lp.vid || P.yt.getPlayerState() !== 1) return; lp.go = false; return loopSeek(); }
  const now = P.yt.getCurrentTime(); if (Date.now() < (lp.hold || 0) && !(now >= lp.a - 1 && now < lp.b)) return;
  if (now >= lp.b || now < lp.a - 3) {
    if (now >= lp.b && now < lp.b + 2.5) {
      lp.k++;
      const nx = RATES.find(r => r > (P.rate || 1) && r <= 1);
      if (lp.n && lp.k > lp.n && nx) { setRate(nx); lp.k = 1; } else if (lp.k > (lp.n || 1)) lp.k = 1;
    }
    loopSeek(); paintLoop();
  }
}
// fin de la vidéo pendant une boucle : on repart au début du passage
function loopEnded() { if (!loopActive() || !P.q[P.i] || P.q[P.i].vid !== lp.vid) return false; loopSeek(); try { P.yt.playVideo(); } catch (e) {} return true; }
function loopMark(which) {
  if (!lp || !P.ready || !P.yt.getCurrentTime) return toast(t('loopReady'));
  const now = Math.round(P.yt.getCurrentTime() * 10) / 10, d = P.yt.getDuration() || 0;
  if (which === 'a') { lp.a = now; if (lp.b != null && lp.b <= now + 1) { lp.b = null; loopStop(); } }
  else { if (lp.a == null) lp.a = Math.max(0, now - 8); if (now - lp.a < 1.5) return toast(t('loopShort')); lp.b = d ? Math.min(now, d - 0.8) : now; }
  if (lp.b != null) loopRun(); else paintLoop();
}
function loopNudge(which, dx) {
  if (!lp || lp[which] == null) return; const d = P.ready && P.yt.getDuration ? P.yt.getDuration() : 0;
  const x = Math.round((lp[which] + dx) * 10) / 10;
  if (which === 'a' ? (x < 0 || (lp.b != null && lp.b - x < 1.5)) : (x - lp.a < 1.5 || (d && x > d - 0.8))) return;
  lp[which] = x; if (lp.on && which === 'a') loopSeek(); paintLoop();
}
function loopSave() {
  const c = P.q[P.i]; if (!c || !lp || lp.b == null) return;
  const song = songOf(c), w = workOf(song.vid) || {}, l = (w.loops || []).slice(), o = { a: lp.a, b: lp.b, r: lp.r, n: lp.n };
  if (c.vid !== song.vid) o.tr = slimTr(c);
  if (!l.some(x => x.a === o.a && x.b === o.b && (x.tr || {}).vid === (o.tr || {}).vid)) l.push(o);
  workSet(song, { loops: l.slice(-30) }, true); toast(t('loopSaved'));
  if (location.hash.indexOf('#/work/') === 0) route(true); // la page derrière le lecteur montre le nouveau passage
}
const fmt1 = s => fmt(s) + (s % 1 ? ',' + Math.round((s % 1) * 10) : '');
function paintLoop() {
  const box = $('#p-loop'), mk = $('#p-ab'); if (!box) return;
  const d = P.ready && P.yt.getDuration ? P.yt.getDuration() : 0;
  if (mk) { const on = lp && lp.a != null && d; mk.style.display = on ? 'block' : 'none'; if (on) { mk.style.left = lp.a / d * 100 + '%'; mk.style.width = ((lp.b != null ? lp.b : lp.a) - lp.a) / d * 100 + '%'; } }
  if (!lp || !$('#player').classList.contains('looping')) { box.innerHTML = ''; return; }
  const pt = (k, lab) => `<div class="lpp${lp[k] != null ? ' set' : ''}"><button data-nd="${k}:-0.5" aria-label="-">${icon('remove')}</button><button class="m" data-mk="${k}"><small>${esc(t(lab))}</small><b dir="ltr">${lp[k] != null ? fmt1(lp[k]) : esc(t('loopSet'))}</b></button><button data-nd="${k}:0.5" aria-label="+">${icon('add')}</button></div>`;
  const cur = P.rate || 1, st = lp.on ? (lp.n && cur < 1 ? t('loopOn', rTxt(cur), lp.k, lp.n) : t('loopFix', rTxt(cur))) : t(lp.a == null ? 'loopHint' : 'loopHint2');
  box.innerHTML = `<div class="lpst${lp.on ? ' on' : ''}"><span${lp.on ? ' class="ltr"' : ''}>${lp.on ? `<bdi dir="ltr">${esc(st)}</bdi>` : esc(st)}</span>${lp.b != null ? `<button class="lpsave" data-sv="1">${icon('bookmark_add')}<span>${esc(t('loopSave'))}</span></button>` : ''}<button class="ibtn" data-x="1" aria-label="${esc(t('loopStop'))}">${icon('close')}</button></div>` +
    `<div class="lpab">${pt('a', 'loopA')}${pt('b', 'loopB')}</div>` +
    `<div class="lpo"><span>${esc(t('loopFrom'))}</span>${[0.25, 0.5, 0.75, 1].map(r => `<button dir="ltr" data-r="${r}" class="${r === lp.r ? 'on' : ''}">×${rTxt(r)}</button>`).join('')}</div>` +
    `<div class="lpo"><span>${esc(t('loopUp'))}</span>${[2, 3, 5].map(n => `<button data-e="${n}" class="${n === lp.n ? 'on' : ''}" >${esc(t('loopEvery', n))}</button>`).join('')}<button data-e="0" class="${!lp.n ? 'on' : ''}">${esc(t('loopNo'))}</button></div>`;
}
function bindLoop() {
  const box = $('#p-loop'); if (!box || box.dataset.b) return; box.dataset.b = 1;
  box.onclick = e => {
    const b = e.target.closest('button'); if (!b) return; e.stopPropagation(); const d = b.dataset;
    if (d.x) loopPanel(false); else if (d.mk) loopMark(d.mk); else if (d.nd) { const [k, x] = d.nd.split(':'); loopNudge(k, +x); }
    else if (d.r) { lp.r = +d.r; LS.set('loopR', lp.r); if (lp.on) { setRate(lp.r); lp.k = 1; } paintLoop(); }
    else if (d.e != null) { lp.n = +d.e; lp.k = 1; LS.set('loopN', lp.n); paintLoop(); }
    else if (d.sv) loopSave();
  };
  $('#pm-work').onclick = () => { const c = P.q[P.i]; if (c) goWork(c); };
  $('#pm-loop').onclick = () => loopPanel(true);
}
// rangée « Jouer ce morceau · Boucle » du lecteur (mode musicien, ou morceau lancé depuis sa page de travail)
function paintMusRow() {
  const r = $('#p-musrow'), c = P.q[P.i]; if (!r) return; bindLoop();
  r.classList.toggle('show', !!c && (isMusician() || !!c.wk));
  $('#pm-work span:last-child').textContent = t('wkGo'); $('#pm-loop span:last-child').textContent = t('loop');
  if (lp && (!c || c.vid !== lp.vid)) { loopStop(); lp = null; $('#player').classList.remove('looping'); }
  paintLoop();
}
