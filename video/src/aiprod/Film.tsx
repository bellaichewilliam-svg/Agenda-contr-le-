import React from 'react';
import { AbsoluteFill, Audio, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from 'remotion';
import { C, E, TITRE, UI } from './theme';
import { Blocs, Cle, escalier, grille, mot, N, panneau, pluie, Pose } from './Blocs';
import { dit, Entre, L, lerp, Panneau, Plan, SousTitres, Titre } from './base';
import { Appli, Auto, Crm, Formation, Site, SiteAlertes, Tableau } from './services';
import { Artisan, Cabinet, Resto } from './metiers';
import { Montage } from './Montage';

const d = (id: string) => L[id].from - 6;      // la scène part juste avant la voix
const fin = (id: string) => L[id].from + L[id].dur;
const POSE = 26;                               // temps d'assemblage d'un panneau
type R = [number, number, number, number];
const rCrm: R = [80, 460, 920, 860], rSite: R = [60, 455, 960, 890], rApp: R = [250, 455, 580, 890], rDash: R = [80, 460, 920, 880], rAuto: R = [80, 470, 920, 970], rVid: R = [0, 0, 1080, 1920], rForm: R = [80, 470, 920, 860], rCas: R = [80, 490, 920, 900], r3d: R = [0, 470, 1080, 960], rRev: R = [60, 470, 960, 940];

const T0 = { ia: d('v03'), crm: d('v04'), site: d('v05'), app: d('v05b'), dash: d('v06'), auto: d('v07'), vid: d('v08'), form: d('v09'), resto: d('v10a'), art: d('v10b'), immo: d('w3a'), cab: d('v10d'), roi: d('v10e'), rev: d('wva'), cta: d('v12') };
const esc = escalier(78, 1290, C.cobalt);
const an = dit('v02', 'cinq');
const deux: Pose = i => i < 2 ? { x: 80 + i * 330, y: 930, w: 300, h: 300, r: 34, c: C.perdu, a: 1 } : pluie(C.perdu)(i);
// deux blocs, puis dix, puis cinq cents
const dix: Pose = i => i < 10 ? { x: 80 + (i % 5) * 186, y: 830 + Math.floor(i / 5) * 186, w: 168, h: 168, r: 24, c: C.perdu, a: 1 } : pluie(C.perdu)(i);
const pan = (r: R, c: string = C.blanc) => panneau(...r, c);
const logo: Pose = mot('AI', 540, 560, 52, C.blanc);

const cles: Cle[] = [
  { at: 0, pose: deux }, { at: dit('v01', 'recopier') - 4, pose: dix, dur: 16, etale: 6 }, { at: L.v02.from - 2, pose: grille(62, 560, 48, 42, C.perdu), dur: Math.max(20, an - L.v02.from), etale: 34 },
  { at: T0.ia, pose: mot('IA', 540, 1050, 62, C.cobalt), dur: 24, etale: 14 },
  { at: T0.crm, pose: pan(rCrm) }, { at: T0.site, pose: pan(rSite) }, { at: T0.app, pose: pan(rApp) }, { at: T0.dash, pose: pan(rDash) }, { at: T0.auto, pose: pan(rAuto) }, { at: T0.vid, pose: pan(rVid, C.nuit) }, { at: T0.form, pose: pan(rForm) },
  { at: T0.resto, pose: pan(rCas) }, { at: T0.art, pose: pan(rCas) }, { at: T0.immo, pose: pan(r3d, '#DCE4FB') }, { at: T0.cab, pose: pan(rCas) },
  { at: T0.roi, pose: grille(62, 560, 48, 42, C.cobalt), dur: 22, etale: 12 },
  { at: L.v11.from + 8, pose: esc.pose, dur: 26, etale: 40 },
  { at: T0.rev, pose: pan(rRev, C.nuit2) },
  { at: T0.cta, pose: logo, dur: 26, etale: 14 },
].map(c => ({ dur: 15, etale: 8, ...c }));

// Fond : chaque changement de couleur s'ouvre en volet
const fonds: [number, string][] = [[0, C.nuit], [T0.ia, C.papier], [T0.site, C.nuit], [T0.app, C.cobalt], [T0.dash, C.papier], [T0.auto, C.soleil], [T0.vid, C.cobalt], [T0.form, C.papier], [T0.resto, C.cobalt], [T0.roi, C.papier], [T0.rev, C.soleil], [T0.cta, C.cobalt]];
const Fond: React.FC = () => { const f = useCurrentFrame(); return <>{fonds.map(([at, c], i) => {
  if (f < at || (fonds[i + 1] && f > fonds[i + 1][0] + 20)) return null; const p = i ? lerp(f, at, at + 14, 0, 1, E.inOut) : 1;
  return <AbsoluteFill key={i} style={{ background: c, clipPath: i % 2 ? `inset(${(1 - p) * 100}% 0 0 0)` : `inset(0 0 ${(1 - p) * 100}% 0)` }}>
    <div style={{ position: 'absolute', inset: 0, background: `radial-gradient(900px 700px at ${50 + 14 * Math.sin(f / 60)}% ${46 + 8 * Math.cos(f / 75)}%, rgba(255,255,255,${c === C.papier ? 0.7 : 0.1}), transparent 70%)` }} /></AbsoluteFill>; })}</>; };

const Service: React.FC<{ de: number; a: number; r: R; titre: string[]; c?: string; taille?: number; fond?: string; rayon?: number; children: React.ReactNode; dessus?: React.ReactNode; y?: number }> = ({ de, a, r, titre, c, taille, fond, rayon, children, dessus, y }) => <>
  <Plan de={de} a={a}><Titre at={de + 5} lignes={titre} c={c} taille={taille} y={y} /></Plan>
  <Plan de={de + POSE - 2} a={a} sec><Panneau at={de + POSE - 2} x={r[0]} y={r[1]} w={r[2]} h={r[3]} r={rayon} fond={fond}>{children}</Panneau></Plan>
  {dessus && <Plan de={de + POSE} a={a}>{dessus}</Plan>}
</>;

const Hook: React.FC = () => { const f = useCurrentFrame(); const n = Math.round(lerp(f, L.v02.from, an + 14, 10, 500, E.inOut)); return <>
  <Plan de={0} a={L.v02.from - 2}><Titre at={-14} lignes={['2 heures', 'perdues', 'par jour.']} c="#fff" taille={176} y={210} />
    {(['recopier', 'relancer', 'chercher'] as const).map((w, i) => <div key={w} style={{ position: 'absolute', left: 80 + [0, 330, 640][i], top: 1290, fontFamily: UI, fontWeight: 700, fontSize: 56, color: C.soleil }}><Entre at={dit('v01', w) - 2} vif>{w}</Entre></div>)}</Plan>
  <Plan de={L.v02.from - 2} a={T0.ia}><div style={{ position: 'absolute', left: 62, top: 190, color: '#fff', fontFamily: TITRE, fontWeight: 800, letterSpacing: '-0.045em', fontSize: 270, lineHeight: 1, fontVariantNumeric: 'tabular-nums' }}>{n} h</div>
    <div style={{ position: 'absolute', left: 70, top: 468, fontFamily: UI, fontWeight: 600, fontSize: 44, color: '#C9CDD8' }}><Entre at={L.v02.from + 4}>2 h × 5 jours × 50 semaines</Entre></div>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 980, display: 'flex', justifyContent: 'center' }}><Entre at={dit('v02', 'trois') - 3} vif ech={0.7} style={{ background: C.nuit, color: '#fff', borderRadius: 34, padding: '34px 54px 42px', fontFamily: TITRE, fontWeight: 800, fontSize: 104, letterSpacing: '-0.035em' }}>3 mois de travail</Entre></div></Plan>
</>; };

const Roi: React.FC = () => { const f = useCurrentFrame(), a = T0.rev, t = L.v11.from; const cout = dit('v11', 'installez'), gain = dit('v11', 'revient'); const x = lerp(f, cout, cout + 24), y0 = 1290, yc = y0 - 6 * 23 + 2;
  return <>
    <Plan de={T0.roi} a={t + 4}><Titre at={T0.roi + 4} lignes={['Des heures', 'à récupérer.']} taille={148} y={220} /></Plan>
    <Plan de={t + 4} a={a}><Titre at={t + 6} lignes={['Et là, ça devient', 'rentable.']} taille={122} y={210} />
      <div style={{ position: 'absolute', left: 78, width: 930, top: 1300, height: 4, background: C.encre, transform: `scaleX(${lerp(f, t + 6, t + 26)})`, transformOrigin: 'left' }} />
      <div style={{ position: 'absolute', left: 78, right: 72, top: 1316, display: 'flex', justifyContent: 'space-between', fontFamily: UI, fontWeight: 600, fontSize: 36, color: C.gris }}><Entre at={t + 16}>Mois 1</Entre><Entre at={t + 24}>Mois 12</Entre></div>
      <div style={{ position: 'absolute', left: 78, width: 930 * x, top: yc, height: 0, borderTop: `7px dashed ${C.perdu}` }} />
      <div style={{ position: 'absolute', left: 78, top: yc - 92, fontFamily: UI, fontWeight: 700, fontSize: 42, color: '#fff' }}><Entre at={cout + 4} style={{ background: C.perdu, borderRadius: 14, padding: '8px 20px 11px' }}>L’outil, une fois</Entre></div>
      <div style={{ position: 'absolute', left: 78, top: 640, fontFamily: UI, fontWeight: 700, fontSize: 54, lineHeight: 1.15, color: C.cobalt }}><Entre at={gain - 2} vif>Le temps gagné,<br />tous les mois</Entre></div>
      <div style={{ position: 'absolute', left: 78, top: 1376, fontFamily: UI, fontWeight: 500, fontSize: 30, color: C.gris }}><Entre at={gain + 6}>Schéma de principe</Entre></div>
    </Plan></>; };

const Cta: React.FC = () => { const f = useCurrentFrame(), a = T0.cta, e = dit('v12', 'écrivez'); return <Plan de={a} a={99999}>
  <div style={{ position: 'absolute', left: 0, right: 0, top: 190, textAlign: 'center' }}><Entre at={a + 8} style={{ fontFamily: TITRE, fontWeight: 800, fontSize: 66, lineHeight: 1.05, letterSpacing: '-0.03em', color: '#fff' }}>Boostez votre entreprise à l’IA</Entre></div>
  <div style={{ position: 'absolute', left: 0, right: 0, top: 812, textAlign: 'center' }}><Entre at={a + 30} ech={0.9} style={{ fontFamily: TITRE, fontWeight: 800, fontSize: 134, letterSpacing: '-0.02em', lineHeight: 1, color: '#fff' }}>PRODUCTION</Entre></div>
  <div style={{ position: 'absolute', left: 80, right: 80, top: 966, display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: 34, rowGap: 4, fontFamily: UI, fontWeight: 600, fontSize: 38, color: '#DCE3FF' }}>{['CRM', 'Sites', 'Applications', 'Dashboards', 'Automatisation', 'Vidéos 3D', 'Visites virtuelles', 'Formation'].map((s, i) => <Entre key={s} at={a + 38 + i * 4}>{s}</Entre>)}</div>
  <div style={{ position: 'absolute', left: 80, right: 80, top: 1176 }}><Entre at={e - 3} dy={90} vif style={{ background: C.soleil, color: C.encre, borderRadius: 40, padding: '36px 30px 42px', textAlign: 'center' }}>
    <div style={{ transform: `scale(${1 + 0.012 * Math.sin(f / 9)})` }}><div style={{ fontFamily: UI, fontWeight: 700, fontSize: 50 }}>Écrivez-moi en message</div>
      <div style={{ fontFamily: TITRE, fontWeight: 800, fontSize: 122, letterSpacing: '-0.03em', lineHeight: 1.1, marginTop: 6, whiteSpace: 'nowrap' }}>052 779 0361</div></div></Entre></div>
</Plan>; };

// Trois pubs produit en rendu 3D (Blender Cycles), plein écran
const PUBS = ['parfum', 'canette', 'bague'], LP = 55;
const Pubs: React.FC<{ at: number; a: number }> = ({ at, a }) => { const f = useCurrentFrame(); if (f < at || f >= a) return null; return <AbsoluteFill style={{ isolation: 'isolate' }}>
  {PUBS.map((p, i) => { const de = at + i * LP; if (f < de || (i < 2 && f >= de + LP + 6)) return null; const e = i ? lerp(f, de, de + 6, 0, 1, E.inOut) : lerp(f, de, de + 8);
    return <AbsoluteFill key={p} style={{ zIndex: i, clipPath: i ? `inset(0 0 0 ${(1 - e) * 100}%)` : undefined, opacity: i ? 1 : e }}><Sequence from={de}><OffthreadVideo muted src={staticFile(`aiprod/${p}.mp4`)} style={{ width: 1080, height: 1920, objectFit: 'cover', transform: `scale(${1.05 - 0.05 * e})` }} /></Sequence></AbsoluteFill>; })}
  <AbsoluteFill style={{ zIndex: 5, background: 'linear-gradient(180deg, rgba(6,9,24,.62) 0%, rgba(6,9,24,0) 24%)' }} /></AbsoluteFill>; };

// L'appartement (Blender Cycles) : plan, maquette, visite
const Appart: React.FC<{ at: number; visite: number }> = ({ at, visite }) => { const f = useCurrentFrame(); return <>
  <Sequence from={at}><OffthreadVideo muted src={staticFile('aiprod/appart.mp4')} style={{ width: 1080, height: 960 }} /></Sequence>
  {f < visite && <div style={{ position: 'absolute', left: 60, top: 44 }}><div style={{ background: C.cobalt, color: '#fff', borderRadius: 40, padding: '16px 32px 19px', fontFamily: UI, fontWeight: 700, fontSize: 40 }}>{f < at + 26 ? 'Votre plan' : 'Votre maquette 3D'}</div></div>}
  <div style={{ position: 'absolute', left: 60, top: 44 }}><Entre at={visite + 4} vif style={{ background: C.nuit, color: '#fff', borderRadius: 40, padding: '16px 32px 19px', fontFamily: UI, fontWeight: 700, fontSize: 40, display: 'flex', alignItems: 'center', gap: 18 }}><div style={{ width: 20, height: 20, borderRadius: 10, background: C.perdu }} />Visite virtuelle</Entre></div></>; };

export const Film: React.FC = () => {
  const f = useCurrentFrame(); const P = POSE;
  // les blocs s'effacent quand le vrai panneau prend le relais, et reviennent au changement de scène
  const pans = [T0.crm, T0.site, T0.app, T0.dash, T0.auto, T0.vid, T0.form, T0.resto, T0.art, T0.immo, T0.cab, T0.roi];
  const cache = pans.slice(0, -1).some((t, i) => f >= t + P && f < pans[i + 1]) || (f >= T0.rev + P && f < T0.cta);
  return <AbsoluteFill style={{ background: C.nuit }}>
    <Fond />
    <Blocs cles={cles} opacite={cache ? 0 : 1} />
    <Hook />
    <Plan de={T0.ia} a={T0.crm}><Titre at={T0.ia + 8} lignes={['Et si l’IA', 'les faisait', 'à votre place ?']} taille={132} y={200} /></Plan>
    <Service de={T0.crm} a={T0.site} r={rCrm} titre={['CRM', 'sur mesure']}><Crm at={T0.crm + P} relance={dit('v04', 'relance') - 6} /></Service>
    <Service de={T0.site} a={T0.app} r={rSite} titre={['Un site qui', 'travaille la nuit']} c="#fff" taille={108} dessus={<SiteAlertes nuit={dit('v05', 'nuit')} />}><Site at={T0.site + P} nuit={dit('v05', 'nuit')} /></Service>
    <Service de={T0.app} a={T0.dash} r={rApp} titre={['Votre propre', 'application']} c="#fff" rayon={64}><Appli at={T0.app + P} clic={fin('v05b') - 16} /></Service>
    <Service de={T0.dash} a={T0.auto} r={rDash} titre={['Vos chiffres,', 'en un coup d’œil']} taille={112}><Tableau at={T0.dash + P} /></Service>
    <Service de={T0.auto} a={T0.vid} r={rAuto} titre={['Tout part', 'tout seul']}><Auto temps={[dit('v07', 'devis'), dit('v07', 'factures'), dit('v07', 'rappels'), dit('v07', 'seul') - 6]} /></Service>
    <Pubs at={T0.vid + P - 6} a={T0.form} />
    <Plan de={T0.vid} a={T0.form}><Titre at={T0.vid + 5} lignes={['Vidéos', 'marketing 3D']} c="#fff" taille={104} y={136} /></Plan>
    <Service de={T0.form} a={T0.resto} r={rForm} titre={['Une équipe', 'formée à l’IA']}><Formation at={T0.form + P} ok={fin('v09') - 14} /></Service>
    <Service de={T0.resto} a={T0.art} r={rCas} titre={['Restaurant']} c="#fff" taille={150} y={270}><Resto at={T0.resto + P} fin={fin('v10a') - 22} /></Service>
    <Service de={T0.art} a={T0.immo} r={rCas} titre={['Artisan']} c="#fff" taille={150} y={270}><Artisan at={T0.art + P} fin={fin('v10b') - 14} /></Service>
    <Service de={T0.immo} a={T0.cab} r={r3d} titre={['Immobilier,', 'en 3D']} c="#fff" taille={138} y={164} rayon={0} fond="#DCE4FB"><Appart at={T0.immo + P} visite={d('w3b')} /></Service>
    <Service de={T0.cab} a={T0.roi} r={rCas} titre={['Cabinet']} c="#fff" taille={150} y={270}><Cabinet at={T0.cab + P} fin={fin('v10d') - 20} /></Service>
    <Roi />
    <Plan de={T0.rev} a={d('wvb')}><Titre at={T0.rev + 5} lignes={['Et cette', 'vidéo ?']} taille={138} y={160} /></Plan>
    <Plan de={d('wvb')} a={T0.cta}><Titre at={d('wvb')} lignes={['La prochaine :', 'la vôtre.']} taille={138} y={160} /></Plan>
    <Plan de={T0.rev + P - 2} a={T0.cta} sec><Panneau at={T0.rev + P - 2} x={rRev[0]} y={rRev[1]} w={rRev[2]} h={rRev[3]} fond={C.nuit2}><Montage at={T0.rev + P} t={[dit('wva', 'voix'), dit('wva', 'musique'), dit('wva', 'images')]} /></Panneau></Plan>
    <Cta />
    <SousTitres />
    <AbsoluteFill style={{ background: 'radial-gradient(ellipse at center, transparent 62%, rgba(8,10,20,.05) 100%)' }} />
    <Audio src={staticFile('aiprod/mix.mp3')} />
  </AbsoluteFill>;
};
