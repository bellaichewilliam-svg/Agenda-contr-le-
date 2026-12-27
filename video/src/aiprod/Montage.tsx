// La révélation : cette vidéo posée sur sa table de montage
import React from 'react';
import { Img, random, staticFile, useCurrentFrame } from 'remotion';
import { C, TITRE, UI } from './theme';
import { Coche, Entre, lerp } from './base';

const Piste: React.FC<{ nom: string; at: number; t: number; c: string; children: React.ReactNode }> = ({ nom, at, t, children }) => { const f = useCurrentFrame(), p = lerp(f, t - 2, t + 10); return <Entre at={at} dx={60} dy={0} style={{ display: 'flex', alignItems: 'center', gap: 24, height: 112, marginTop: 18 }}>
  <div style={{ width: 236, display: 'flex', alignItems: 'center', gap: 16, fontSize: 38, fontWeight: 700, color: '#fff', opacity: 0.5 + 0.5 * p }}><div style={{ width: 46, height: 46, transform: `scale(${p})` }}><Coche t={46} p={p} /></div>{nom}</div>
  <div style={{ flex: 1, height: 100, borderRadius: 16, overflow: 'hidden', background: '#2B3244', position: 'relative' }}><div style={{ position: 'absolute', inset: 0, opacity: 0.35 + 0.65 * p }}>{children}</div></div></Entre>; };
const Onde: React.FC<{ g: string; c: string; dense?: boolean }> = ({ g, c, dense }) => { const f = useCurrentFrame(); return <div style={{ display: 'flex', alignItems: 'center', height: '100%', gap: 4, padding: '0 14px' }}>{Array.from({ length: 54 }).map((_, i) => { const creux = dense ? 1 : Math.max(0.12, Math.sin(i * 0.42) * 0.6 + 0.5); return <div key={i} style={{ flex: 1, borderRadius: 4, background: c, height: Math.max(6, 82 * creux * (0.35 + 0.65 * random(g + i)) * (0.86 + 0.14 * Math.sin(f / 4 + i))) }} />; })}</div>; };

export const Montage: React.FC<{ at: number; t: number[] }> = ({ at, t }) => {
  const f = useCurrentFrame(); const tete = 300 + ((f - at) * 2.4) % 580;
  return <div style={{ padding: 36, fontFamily: UI }}>
    <div style={{ display: 'flex', gap: 30, height: 440 }}>
      <Entre at={at + 1} style={{ width: 250, height: 440, borderRadius: 24, background: C.nuit, position: 'relative', overflow: 'hidden' }}>
        {['parfum', 'canette', 'bague'].map((n, i) => <Img key={n} src={staticFile(`aiprod/${n}.jpg`)} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', opacity: Math.floor((f - at) / 18) % 3 === i ? 1 : 0 }} />)}</Entre>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 22, color: '#fff' }}>
        <Entre at={at + 5} style={{ fontFamily: TITRE, fontWeight: 800, fontSize: 80, lineHeight: 1, letterSpacing: '-0.035em' }}>Tout est fait<br />avec l’IA</Entre>
        <Entre at={at + 10} style={{ fontSize: 38, fontWeight: 500, lineHeight: 1.3, color: '#C9CDD8' }}>Sans caméra, sans studio,<br />sans acteur.</Entre></div>
    </div>
    <div style={{ position: 'relative', marginTop: 24 }}>
      <Piste nom="Voix" at={at + 6} t={t[0]} c=""><Onde g="v" c="#8FA2FF" /></Piste>
      <Piste nom="Musique" at={at + 10} t={t[1]} c=""><Onde g="m" c={C.soleil} dense /></Piste>
      <Piste nom="Images" at={at + 14} t={t[2]} c=""><div style={{ display: 'flex', height: '100%', gap: 4 }}>{['parfum', 'canette', 'bague', 'appart'].map(n => <Img key={n} src={staticFile(`aiprod/${n}.jpg`)} style={{ flex: 1, minWidth: 0, height: '100%', objectFit: 'cover' }} />)}</div></Piste>
      <div style={{ position: 'absolute', left: tete, top: 4, bottom: -8, width: 5, borderRadius: 3, background: C.perdu }}><div style={{ position: 'absolute', top: -8, left: -10, width: 25, height: 25, borderRadius: 13, background: C.perdu }} /></div>
    </div>
  </div>;
};
