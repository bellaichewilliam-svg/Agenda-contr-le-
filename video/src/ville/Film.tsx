// Film « la ville » (AI PRODUCTION) : le plan 3D (blender/ville.py) + les textes calés sur la voix. Question en blanc, réponse en jaune.
import React from 'react';
import { AbsoluteFill, Audio, Img, OffthreadVideo, interpolate, spring, staticFile, useCurrentFrame, getInputProps, delayRender, continueRender } from 'remotion';
import { C, E, TITRE, UI } from '../aiprod/theme';
import TFR from './timeline.json';
import THE from './timeline_he.json';
import '@fontsource/heebo/hebrew-600.css';
import '@fontsource/heebo/hebrew-800.css';

const { images, lang } = getInputProps() as { images?: string; lang?: string };   // images : aperçu avec des images fixes ; lang : 'he' pour l'hébreu
const HE = lang === 'he', T = (HE ? THE : TFR) as typeof TFR, TIT = `${TITRE}, Heebo`, TXT = `${UI}, Heebo`;
if (HE) { const h = delayRender('Heebo'); Promise.all(['600 50px Heebo', '800 100px Heebo'].map(f => document.fonts.load(f, 'אבג'))).then(() => continueRender(h), () => continueRender(h)); }
type Mot = { w: string; t: number };
const L = Object.entries(T.lignes as Record<string, { de: number; dur: number; mots: Mot[] }>).map(([id, l]) => ({ id, ...l }));
const lerp = (x: number, a: number, b: number, u = 0, v = 1, e = E.out) => interpolate(x, [a, b], [u, v], { easing: e, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
const JOUR = T.lignes.a07.de - 0.4, FIN = T.lignes.a10.de;
// question d'abord, puis la réponse : on coupe après « ? » ou « : »
const parties = L.filter(l => l.id !== 'a10').flatMap(l => {
  const out: Mot[][] = [[]]; l.mots.forEach(m => { out[out.length - 1].push(m); if (/[?]$/.test(m.w) || (/:$/.test(m.w) && l.id !== 'a04')) out.push([]); });
  const g = out.filter(x => x.length); return g.map((mots, i) => ({ id: l.id, mots, rep: g.length > 1 && i === g.length - 1, de: mots[0].t - 0.12, a: i < g.length - 1 ? g[i + 1][0].t - 0.12 : l.de + l.dur + 0.55 }));
});
const Phrase: React.FC<{ p: (typeof parties)[number] }> = ({ p }) => {
  const f = useCurrentFrame(), t = f / 30; if (t < p.de || t >= p.a) return null;
  const s = lerp(t, p.a - 0.2, p.a, 0, 1, E.in), n = p.mots.map(m => m.w).join(' ').length, jour = t >= JOUR, taille = n < 28 ? 124 : n < 50 ? 104 : 88;
  return <div style={{ position: 'absolute', left: 56, right: 56, top: p.id === 'a09' ? 76 : 140, height: 350, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: 1 - s, transform: `translateY(${-30 * s}px)` }}>
    <div dir={HE ? 'rtl' : 'ltr'} style={{ textAlign: 'center', textWrap: 'balance' as never, fontFamily: TIT, fontWeight: 800, fontSize: taille, lineHeight: 1.06, letterSpacing: '-0.03em', color: p.rep ? (jour ? C.cobalt : C.soleil) : jour ? C.encre : '#fff' }}>
      {p.mots.map((m, i) => { const q = spring({ frame: f - Math.round((m.t - 0.1) * 30), fps: 30, config: { damping: 17, stiffness: 190 } }); return <React.Fragment key={i}>{i > 0 && ' '}<span style={{ display: 'inline-block', opacity: Math.min(1, q * 1.6), transform: `translateY(${(1 - q) * 46}px) scale(${0.86 + 0.14 * q})` }}>{m.w}</span></React.Fragment>; })}
    </div></div>;
};
const Entre: React.FC<{ at: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ at, children, style }) => { const q = spring({ frame: useCurrentFrame() - Math.round(at * 30), fps: 30, config: { damping: 17, stiffness: 150 } }); return <div style={{ opacity: Math.min(1, q * 1.5), transform: `translateY(${(1 - q) * 60}px) scale(${0.92 + 0.08 * q})`, ...style }}>{children}</div>; };
const Fin: React.FC = () => {
  const f = useCurrentFrame(), t = f / 30; if (t < FIN - 0.1) return null; const ec = T.lignes.a10.mots.find(m => m.w.startsWith(HE ? 'כתבו' : 'Écrivez'))!.t;
  return <>
    <div dir={HE ? 'rtl' : 'ltr'} style={{ position: 'absolute', left: 60, right: 60, top: 170, textAlign: 'center' }}><Entre at={FIN + 0.05} style={{ fontFamily: TIT, fontWeight: 800, fontSize: 98, lineHeight: 1.04, letterSpacing: '-0.035em', whiteSpace: 'nowrap', color: C.encre }}>{HE ? 'יש לכם רעיון?' : 'Vous avez une idée\u00a0?'}<br /><span style={{ color: C.cobalt }}>{HE ? 'אנחנו נבנה אותו.' : 'On la fabrique.'}</span></Entre></div>
    <div style={{ position: 'absolute', left: 70, right: 70, top: 1380 }}><Entre at={ec - 0.1} style={{ background: C.encre, color: '#fff', borderRadius: 44, padding: '34px 30px 40px', textAlign: 'center' }}>
      <div style={{ fontFamily: TXT, fontWeight: 600, fontSize: 50 }}>{HE ? 'כתבו לי הודעה' : 'Écrivez-moi en message'}</div><div style={{ fontFamily: TIT, fontWeight: 800, fontSize: 130, lineHeight: 1.08, letterSpacing: '-0.03em', color: C.soleil, whiteSpace: 'nowrap', direction: 'ltr' }}>052 779 0361</div></Entre></div>
  </>;
};
export const Film: React.FC = () => {
  const f = useCurrentFrame(), t = f / 30, plein: React.CSSProperties = { width: 1080, height: 1920, objectFit: 'cover' }, nuit = 1 - lerp(t, JOUR - 0.8, JOUR, 0, 1, E.inOut);
  return <AbsoluteFill style={{ background: C.nuit }}>
    {images ? <Img src={staticFile(`${images}/${String(f).padStart(4, '0')}.jpg`)} style={plein} /> : <OffthreadVideo muted src={staticFile(HE ? 'ville/plan_he.mp4' : 'ville/plan.mp4')} style={plein} />}
    <AbsoluteFill style={{ opacity: nuit, background: 'linear-gradient(180deg, rgba(8,12,40,.78) 0%, rgba(8,12,40,.5) 20%, rgba(8,12,40,0) 34%)' }} />
    <AbsoluteFill style={{ opacity: 1 - nuit, background: 'linear-gradient(180deg, rgba(240,246,255,.86) 0%, rgba(240,246,255,.6) 20%, rgba(240,246,255,0) 33%)' }} />
    <AbsoluteFill style={{ opacity: lerp(t, T.lignes.a06.de + 3, T.lignes.a06.de + 4) * (1 - lerp(t, T.lignes.a06.de + T.lignes.a06.dur + 0.1, T.lignes.a06.de + T.lignes.a06.dur + 0.7)), background: 'linear-gradient(180deg, rgba(8,12,40,.72) 0%, rgba(8,12,40,.62) 22%, rgba(8,12,40,0) 36%)' }} />
    {parties.map((p, i) => <Phrase key={i} p={p} />)}
    <Fin />
    <Audio src={staticFile(HE ? 'ville/mix_he.mp3' : 'ville/mix.mp3')} />
  </AbsoluteFill>;
};
