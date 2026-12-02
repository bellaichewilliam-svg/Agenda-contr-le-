// Banc d'essai de la lecture Mixo : faux lecteur YouTube fidèle (playlist, enchaînement auto, erreurs, rechargements)
const { chromium } = require('playwright');
const SETUP = () => {
  window.__hidden = false;
  Object.defineProperty(document, 'hidden', { get: () => window.__hidden, configurable: true });
  window.SIM = { log: [], viol: [], blocked: new Set(), list: [], idx: -1, st: -1, t: 0, rate: 1, loads: 0 };
  const S_ = window.SIM;
  const emit = st => { S_.st = st; onYTState({ data: st }); };
  const start = () => {
    S_.t = 0; emit(-1);
    const v = S_.list[S_.idx];
    setTimeout(() => { if (S_.list[S_.idx] !== v) return; if (S_.blocked.has(v)) { S_.st = -1; onYTError({ data: S_.code || 5 }); } else emit(1); }, 15);
  };
  P.yt = {
    loadPlaylist(ids, k, t0) { if (window.__hidden && S_.st === 1) S_.viol.push('rechargement en fond'); S_.loads++; S_.list = (Array.isArray(ids) ? ids : []).slice(); S_.idx = k || 0; start(); },
    cuePlaylist(ids, k) { S_.list = ids.slice(); S_.idx = k || 0; S_.st = 5; },
    playVideoAt(k) { S_.idx = k; start(); },
    nextVideo() { if (S_.idx < S_.list.length - 1) { S_.idx++; start(); } },
    previousVideo() { if (S_.idx > 0) { S_.idx--; start(); } },
    playVideo() { if (S_.st !== 1) emit(1); }, pauseVideo() { if (S_.st === 1) emit(2); },
    seekTo(t) { S_.t = t; }, setLoop() {}, setPlaybackRate(r) { S_.rate = r; }, getPlaybackRate: () => S_.rate,
    getPlayerState: () => S_.st, getPlaylistIndex: () => S_.idx, getVideoData: () => ({ video_id: S_.list[S_.idx] || '' }),
    getCurrentTime: () => S_.t, getDuration: () => 200, getPlaylist: () => S_.list.slice()
  };
  P.ready = true;
  // fin naturelle du titre en cours : YouTube enchaîne tout seul dans sa liste
  S_.end = () => { if (S_.st !== 1) return 'pas en lecture'; S_.t = 200; const L0 = S_.list, i0 = S_.idx, adv = i0 < L0.length - 1; emit(0); if (adv && S_.list === L0 && S_.idx === i0) { S_.idx++; start(); } };
  S_.cur = () => S_.list[S_.idx];
  S_.ok = () => P.q[P.i] && P.q[P.i].vid === S_.cur();
  // pas de réseau en test : mix et recherche simulés
  window.mixNext = async seed => [1, 2, 3, 4].map(n => ({ vid: 'mx_' + seed.vid + '_' + n, title: 'Mix ' + seed.title + ' ' + n, artist: 'M' + n + seed.vid, th: '' }));
  window.findNow = async tr => { if (/x$/.test(tr.title)) return false; tr.vid = 'f_' + tr.title; return true; };
  window.searchPaused = () => true;
  toast = () => {};
};
const wait = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('http://localhost:8765/index.html?demo=1#/'); await p.waitForTimeout(1500);
  await p.evaluate(SETUP);
  const R = [];
  const check = async (name, fn) => { try { const r = await p.evaluate(fn); R.push([r.ok ? 'OK ' : 'ÉCHEC', name, r.info || '']); } catch (e) { R.push(['ERREUR', name, e.message.slice(0, 160)]); } };
  const mk = `const mk=(n,o)=>Object.assign({vid:'v'+n,title:'T'+n,artist:'A'+n,th:''},o||{});const L=n=>Array.from({length:n},(_,i)=>mk(i));const w=ms=>new Promise(r=>setTimeout(r,ms));`;

  await check('1. Liste de 12 : enchaînement automatique de bout en bout, titre affiché = titre joué', new Function(`return (async()=>{${mk}
    P.rep='off';P.shuf=false;playList(L(12),0,{type:'pl',id:'x1',name:'x'});await w(60);let bad=[];
    for(let k=0;k<11;k++){SIM.end();await w(40);if(!SIM.ok())bad.push(k+':'+P.i+'/'+SIM.cur());}
    return {ok:!bad.length&&SIM.cur()==='v11',info:'fin sur '+SIM.cur()+(bad.length?' décalages '+bad.join(','):'')};})()`));

  await check('2. Fin de liste : la musique continue (titres du même style)', new Function(`return (async()=>{${mk}
    playList(L(4),0,{type:'pl',id:'x2',name:'x'});await w(4300);for(let k=0;k<4;k++){SIM.end();await w(60);}
    return {ok:SIM.st===1&&/^mx_/.test(SIM.cur()||'')&&SIM.ok(),info:'joue '+SIM.cur()+', file '+P.q.length};})()`));

  await check('3. Suivant / précédent : ordre exact de la liste', new Function(`return (async()=>{${mk}
    P.shuf=false;playList(L(8),2,{type:'pl',id:'x3',name:'x'});await w(60);const seq=[];
    next();await w(40);seq.push(SIM.cur());next();await w(40);seq.push(SIM.cur());SIM.t=0;prev();await w(40);seq.push(SIM.cur());SIM.t=0;prev();await w(40);seq.push(SIM.cur());
    return {ok:seq.join()==='v3,v4,v3,v2'&&SIM.ok(),info:seq.join(' → ')};})()`));

  await check('4. Précédent après 3 s de lecture : revient au début du titre', new Function(`return (async()=>{${mk}
    playList(L(5),2,{type:'pl',id:'x4',name:'x'});await w(60);SIM.t=40;prev();await w(30);
    return {ok:SIM.cur()==='v2'&&SIM.t===0,info:'titre '+SIM.cur()+', position '+SIM.t};})()`));

  await check('5. Titre bloqué par YouTube au milieu : sauté, la suite joue', new Function(`return (async()=>{${mk}
    SIM.blocked=new Set(['v3']);playList(L(6),2,{type:'pl',id:'x5',name:'x'});await w(60);SIM.end();await w(150);
    const r={ok:SIM.cur()==='v4'&&SIM.st===1&&SIM.ok(),info:'joue '+SIM.cur()+' (i='+P.i+')'};SIM.blocked=new Set();return r;})()`));

  await check('6. Deux titres bloqués d’affilée : les deux sautés', new Function(`return (async()=>{${mk}
    SIM.blocked=new Set(['v2','v3']);playList(L(6),1,{type:'pl',id:'x6',name:'x'});await w(60);SIM.end();await w(300);
    const r={ok:SIM.cur()==='v4'&&SIM.st===1&&SIM.ok(),info:'joue '+SIM.cur()};SIM.blocked=new Set();return r;})()`));

  await check('7. Position annoncée fausse après rechargement : Mixo suit la vraie vidéo', new Function(`return (async()=>{${mk}
    playList(L(6),1,{type:'pl',id:'x7',name:'x'});await w(60);const real=SIM.idx;SIM.idx=0;SIM.list[0]=SIM.list[0];
    const g=P.yt.getPlaylistIndex;P.yt.getPlaylistIndex=()=>0;P.yt.getVideoData=()=>({video_id:'v3'});onYTState({data:1});
    const i=P.i;P.yt.getPlaylistIndex=g;P.yt.getVideoData=()=>({video_id:SIM.list[SIM.idx]||''});
    return {ok:i===3,info:'i='+i+' (attendu 3)'};})()`));

  await check('8. Appli en fond : aucun rechargement du lecteur pendant la lecture', new Function(`return (async()=>{${mk}
    SIM.viol=[];playList(L(30),0,{type:'pl',id:'x8',name:'x'});await w(60);window.__hidden=true;document.dispatchEvent(new Event('visibilitychange'));
    for(let k=0;k<27;k++){SIM.end();await w(30);}const r={ok:!SIM.viol.length&&SIM.ok()&&SIM.st===1,info:SIM.viol.length+' rechargement(s) en fond, joue '+SIM.cur()};
    window.__hidden=false;document.dispatchEvent(new Event('visibilitychange'));await w(700);return r;})()`));

  await check('9. Appli en fond, fin de liste : la suite était déjà dans le lecteur', new Function(`return (async()=>{${mk}
    playList(L(5),0,{type:'pl',id:'x9',name:'x'});await w(4300);window.__hidden=true;document.dispatchEvent(new Event('visibilitychange'));
    for(let k=0;k<6;k++){SIM.end();await w(40);}const r={ok:SIM.st===1&&/^mx_/.test(SIM.cur()||''),info:'joue '+SIM.cur()+', lecteur '+SIM.list.length+' titres'};
    window.__hidden=false;document.dispatchEvent(new Event('visibilitychange'));await w(700);return r;})()`));

  await check('10. Liste importée avec titres pas encore trouvés : enchaînement', new Function(`return (async()=>{${mk}
    window.searchPaused=()=>false;const l=[mk(0),{title:'B',artist:'b',th:''},{title:'Cx',artist:'c',th:''},mk(3)];
    playList(l,0,{type:'pl',id:'MXimpTest1',name:'x'});await w(60);SIM.end();await w(200);const a=SIM.cur();
    SIM.end();await w(300);const r={ok:a==='f_B'&&SIM.cur()==='v3'&&SIM.ok(),info:a+' puis '+SIM.cur()+' (Cx introuvable → sauté)'};window.searchPaused=()=>true;return r;})()`));

  await check('11. Aléatoire : suivant / précédent cohérents', new Function(`return (async()=>{${mk}
    playList(L(10),0,{type:'pl',id:'x11',name:'x'},true);await w(60);const a=SIM.cur();next();await w(40);const b2=SIM.cur();SIM.t=0;prev();await w(40);
    return {ok:SIM.cur()===a&&b2!==a&&SIM.ok(),info:a+' → '+b2+' → retour '+SIM.cur()};})()`));

  await check('12. Répéter la liste : reprend au début', new Function(`return (async()=>{${mk}
    P.rep='all';playList(L(3),0,{type:'pl',id:'x12',name:'x'});await w(4300);for(let k=0;k<3;k++){SIM.end();await w(60);}
    const r={ok:SIM.cur()==='v0'&&SIM.st===1,info:'joue '+SIM.cur()};P.rep='off';return r;})()`));

  await check('13. Répéter le titre : rejoue le même', new Function(`return (async()=>{${mk}
    P.rep='one';playList(L(3),1,{type:'pl',id:'x13',name:'x'});await w(60);P.yt.seekTo=t=>{SIM.t=t};SIM.end();await w(80);
    const r={ok:P.q[P.i].vid==='v1'&&SIM.st===1,info:'joue '+SIM.cur()+' i='+P.i};P.rep='off';return r;})()`));

  await check('14. Lire ensuite : passe juste après le titre en cours', new Function(`return (async()=>{${mk}
    playList(L(5),1,{type:'pl',id:'x14',name:'x'});await w(60);playNext(mk(99));await w(30);SIM.end();await w(60);
    return {ok:SIM.cur()==='v99'&&SIM.ok(),info:'après v1 : '+SIM.cur()};})()`));

  await check('15. Minuterie « fin du titre » : s’arrête et ne repart pas', new Function(`return (async()=>{${mk}
    playList(L(5),0,{type:'pl',id:'x15',name:'x'});await w(60);P.sleepEnd=true;SIM.end();await w(3000);
    const r={ok:SIM.st!==1&&P.playing===false,info:'état '+SIM.st+' playing='+P.playing};P.userPause=false;return r;})()`));

  await check('16. Pause volontaire : jamais relancée toute seule', new Function(`return (async()=>{${mk}
    playList(L(5),0,{type:'pl',id:'x16',name:'x'});await w(3200);toggle();await w(3000);
    return {ok:SIM.st===2,info:'état '+SIM.st};})()`));

  await check('17. Vitesse : gardée sur les titres suivants', new Function(`return (async()=>{${mk}
    P.userPause=false;playList(L(4),0,{type:'pl',id:'x17',name:'x'});await w(60);setRate(0.5);SIM.rate=1;SIM.end();await w(60);
    const r={ok:SIM.rate===0.5,info:'vitesse '+SIM.rate};setRate(1);return r;})()`));

  await check('18. Reprise après fermeture de l’appli : même titre, même moment', new Function(`return (async()=>{${mk}
    playList(L(6),3,{type:'pl',id:'x18',name:'x'});await w(60);SIM.t=73;saveNow();const n=LS.get('now',{});
    return {ok:n.q[n.i].vid==='v3'&&Math.round(n.t)===73,info:'enregistré '+n.q[n.i].vid+' à '+n.t+' s'};})()`));

  await check('19. Mix : la suite part toujours des titres de départ', new Function(`return (async()=>{${mk}
    const seeds=[];window.mixNext=async s=>{seeds.push(s.vid);return [1,2,3].map(n=>({vid:'m'+seeds.length+'_'+n,title:'m',artist:'z'+seeds.length+n,th:''}))};
    playList(L(3),0,{type:'pl',id:'x19',name:'x'});await w(4300);for(let k=0;k<8;k++){SIM.end();await w(60);}
    return {ok:seeds.every(v=>/^v[0-2]$/.test(v)),info:'graines '+seeds.join(',')};})()`));

  await check('20. Petit écran 360 px : lecteur sans chevauchement', new Function(`return (async()=>{
    openPlayer();updateNow();await new Promise(r=>setTimeout(r,500));const a=document.querySelector('.art').getBoundingClientRect(),h=document.querySelector('.pl-h').getBoundingClientRect();
    return {ok:a.top>=h.bottom-1,info:'vidéo '+Math.round(a.top)+' / en-tête '+Math.round(h.bottom)};})()`));

  await check('21. Longue liste (170 titres) en fond : passage au paquet suivant sans arrêt', new Function(`return (async()=>{${mk}
    playList(L(170),0,{type:'pl',id:'x21',name:'x'});await w(60);window.__hidden=true;document.dispatchEvent(new Event('visibilitychange'));
    for(let k=0;k<160;k++){SIM.end();await w(30);}const r={ok:SIM.cur()==='v160'&&SIM.st===1&&SIM.ok(),info:'joue '+SIM.cur()};
    window.__hidden=false;document.dispatchEvent(new Event('visibilitychange'));await w(700);return r;})()`));

  await check('22. « Suivant » de l’écran verrouillé (boutons du téléphone)', new Function(`return (async()=>{${mk}
    playList(L(5),0,{type:'pl',id:'x22',name:'x'});await w(60);next();await w(40);next();await w(40);
    return {ok:SIM.cur()==='v2'&&SIM.ok(),info:'joue '+SIM.cur()};})()`));

  await check('23. Toucher un titre dans « À suivre »', new Function(`return (async()=>{${mk}
    playList(L(8),0,{type:'pl',id:'x23',name:'x'});await w(60);openPlayer();updateNow();const r0=document.querySelector('#p-next-list .tr[data-i="3"]');
    if(r0)r0.click();await w(60);return {ok:SIM.cur()==='v3'&&SIM.ok(),info:'joue '+SIM.cur()+(r0?'':' (ligne introuvable)')};})()`));

  await check('24. Fin de liste sans réseau pour le mix : ne plante pas', new Function(`return (async()=>{${mk}
    window.mixNext=async()=>{throw new Error('net')};window.startMix=(s)=>{window.__mixFrom=s.vid};
    playList(L(3),0,{type:'pl',id:'x24',name:'x'});await w(4300);for(let k=0;k<3;k++){SIM.end();await w(60);}
    return {ok:!!window.__mixFrom,info:'relance un mix depuis '+window.__mixFrom};})()`));

  await check('25. Après la minuterie, « suivant » relance bien la musique', new Function(`return (async()=>{${mk}
    window.startMix=()=>{};playList(L(5),0,{type:'pl',id:'x25',name:'x'});await w(60);P.sleepEnd=true;SIM.end();await w(200);next();await w(80);
    return {ok:SIM.st===1,info:'état '+SIM.st+' joue '+SIM.cur()};})()`));

  await check('26. Titre jamais lisible (bloqué, aucune autre version) : retiré de la liste', new Function(`return (async()=>{${mk}
    window.searchPaused=()=>false;window.resolveTopic=async()=>null;SIM.code=150;SIM.blocked=new Set(['v2']);
    const Lx=L(5);S.items['x26']=Lx;playList(Lx,2,{type:'pl',id:'x26',name:'x'});await w(300);
    const r={ok:isDead('v2')&&!S.items['x26'].some(x=>x.vid==='v2')&&SIM.cur()==='v3'&&SIM.st===1,info:'mort='+isDead('v2')+' reste '+S.items['x26'].length+' joue '+SIM.cur()};
    SIM.blocked=new Set();SIM.code=0;window.searchPaused=()=>true;return r;})()`));

  await check('27. Simple panne de lecture (pas sûr) : le titre reste', new Function(`return (async()=>{${mk}
    window.searchPaused=()=>false;window.resolveTopic=async()=>null;SIM.code=5;SIM.blocked=new Set(['v1']);
    const Lx=L(4);S.items['x27']=Lx;playList(Lx,1,{type:'pl',id:'x27',name:'x'});await w(300);
    const r={ok:!isDead('v1')&&S.items['x27'].some(x=>x.vid==='v1')&&SIM.cur()==='v2',info:'mort='+isDead('v1')+' joue '+SIM.cur()};
    SIM.blocked=new Set();SIM.code=0;window.searchPaused=()=>true;return r;})()`));

  await check('28. Suite de la liste : mêmes artistes d’abord, artiste qu’on passe toujours écarté', new Function(`return (async()=>{${mk}
    const base=[mk(1,{artist:'Bob'}),mk(2,{artist:'Bob'}),mk(3,{artist:'Zoe'}),mk(4,{artist:'Zoe'})];
    LS.set('taste',{v:{},a:{nul:[6,0,Date.now()]}});
    window.mixNext=async sd=>[{vid:'c_nul',title:'X',artist:'Nul',th:''},{vid:'c_other',title:'Y',artist:'Inconnu',th:''},{vid:'c_bob_'+sd.vid,title:'B'+sd.vid,artist:'Bob',th:''},{vid:'c_zoe_'+sd.vid,title:'Z'+sd.vid,artist:'Zoe',th:''}];
    playList(base,0,{type:'pl',id:'x28',name:'x'});await w(60);
    const l=await listNext(10);const a=l.map(x=>x.artist);
    const ok=l.length>0&&!a.includes('Nul')&&(a[0]==='Bob'||a[0]==='Zoe')&&a.indexOf('Inconnu')>Math.max(a.lastIndexOf('Bob'),a.lastIndexOf('Zoe'))-1;
    LS.set('taste',{v:{},a:{}});return {ok,info:a.join(',')};})()`));

  console.log(R.map(r => r.join(' | ')).join('\n'));
  console.log('Erreurs JS :', errs.length ? errs : 'aucune');
  await b.close();
})();
