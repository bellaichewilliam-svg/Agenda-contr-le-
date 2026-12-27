import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame } from 'remotion';
import { C, E, S, TITRE, UI } from './theme';
import T from './timeline.json';

export type Mot = { w: string; t: number };
export type Ligne = { from: number; dur: number; mots: Mot[] };
export const L = T.lignes as Record<string, Ligne>;
const net = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
// image où un mot est prononcé
export const dit = (id: string, w: string) => { const m = L[id].mots.find(m => net(m.w).includes(net(w))); if (!m) throw new Error(id + ' : ' + w); return m.t; };

export const lerp = (f: number, a: number, b: number, u = 0, v = 1, e = E.out) => interpolate(f, [a, b], [u, v], { easing: e, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
export const useP = (at: number, config: { damping: number; stiffness: number } = S.doux) => { const f = useCurrentFrame(); return spring({ frame: f - at, fps: 30, config }); };

export const Entre: React.FC<{ at: number; dy?: number; dx?: number; ech?: number; style?: React.CSSProperties; children?: React.ReactNode; vif?: boolean }> = ({ at, dy = 36, dx = 0, ech = 0.95, style, children, vif }) => {
  const p = useP(at, vif ? S.vif : S.doux);
  return <div style={{ opacity: Math.min(1, p * 1.4), transform: `translate(${(1 - p) * dx}px, ${(1 - p) * dy}px) scale(${ech + (1 - ech) * p})`, ...style }}>{children}</div>;
};

// Visible entre deux images, sortie rapide vers le haut
export const Plan: React.FC<{ de: number; a: number; children: React.ReactNode; sec?: boolean }> = ({ de, a, children, sec }) => {
  const f = useCurrentFrame(); if (f < de || f >= a) return null;
  const s = sec ? 0 : lerp(f, a - 8, a, 0, 1, E.in);
  return <AbsoluteFill style={{ opacity: 1 - s, transform: `translateY(${-40 * s}px)` }}>{children}</AbsoluteFill>;
};

export const Titre: React.FC<{ at: number; lignes: string[]; c?: string; taille?: number; y?: number }> = ({ at, lignes, c = C.encre, taille = 116, y = 172 }) => (
  <div style={{ position: 'absolute', left: 80, right: 60, top: y, fontFamily: TITRE, fontWeight: 800, fontSize: taille, lineHeight: 1.0, letterSpacing: '-0.035em', fontVariantLigatures: 'none', color: c }}>
    {lignes.map((l, i) => <div key={i} style={{ overflow: 'hidden', paddingBottom: 18, marginBottom: -12 }}><Entre at={at + i * 4} dy={110} ech={1}>{l}</Entre></div>)}
  </div>
);

// Panneau : prend le relais des blocs assemblés
export const Panneau: React.FC<{ at: number; x: number; y: number; w: number; h: number; r?: number; fond?: string; children: React.ReactNode }> = ({ at, x, y, w, h, r = 28, fond = C.blanc, children }) => {
  const f = useCurrentFrame(); if (f < at) return null;
  return <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: lerp(f, at, at + 10, 0, r), background: fond, overflow: 'hidden', fontFamily: UI, color: C.encre, boxShadow: `0 40px 90px rgba(12,16,30,${lerp(f, at, at + 14, 0, 0.2)})`, transform: `translateY(${Math.sin((f - at) / 26) * 4 * lerp(f, at, at + 20)}px)` }}>{children}</div>;
};

export const Coche: React.FC<{ t?: number; c?: string; p?: number }> = ({ t = 40, c = C.vert, p = 1 }) => (
  <svg width={t} height={t} viewBox="0 0 40 40"><circle cx="20" cy="20" r="20" fill={c} /><path d="M11 21 l6 6 L29 14" fill="none" stroke="#fff" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="30" strokeDashoffset={30 * (1 - p)} /></svg>
);

export const Bulle: React.FC<{ at: number; moi?: boolean; children: React.ReactNode; large?: number }> = ({ at, moi, children, large = 640 }) => (
  <Entre at={at} dx={moi ? 60 : -60} dy={20} vif style={{ alignSelf: moi ? 'flex-end' : 'flex-start', maxWidth: large, background: moi ? C.cobalt : '#EEF0F3', color: moi ? '#fff' : C.encre, borderRadius: 34, borderBottomRightRadius: moi ? 8 : 34, borderBottomLeftRadius: moi ? 34 : 8, padding: '26px 34px', fontSize: 42, fontWeight: 500, lineHeight: 1.25 }}>{children}</Entre>
);

export const SousTitres: React.FC = () => {
  const f = useCurrentFrame();
  const grp = React.useMemo(() => {
    const out: { de: number; a: number; mots: Mot[] }[] = [];
    Object.values(L).forEach(l => {
      // une phrase = un ou plusieurs morceaux de longueur égale, jamais un mot seul en bout de ligne
      const txt = (m: Mot[]) => m.map(x => x.w).join(' ');
      const seg: Mot[][] = [[]];
      l.mots.forEach(m => { seg[seg.length - 1].push(m); if (/[.?:!]$/.test(m.w) || (/,$/.test(m.w) && txt(seg[seg.length - 1]).length > 14)) seg.push([]); });
      seg.filter(g => g.length).forEach(g => {
        const n = Math.ceil(txt(g).length / 32), cible = txt(g).length / n; let c: Mot[] = [], k = 1;
        g.forEach((m, i) => { c.push(m); const ici = txt(g.slice(0, i + 1)).length, apres = txt(g.slice(0, i + 2)).length; if (i === g.length - 1 || (k < n && Math.abs(ici - cible * k) <= Math.abs(apres - cible * k))) { out.push({ de: c[0].t, a: l.from + l.dur, mots: c }); c = []; k++; } });
      });
    });
    out.forEach((g, i) => { if (out[i + 1]) g.a = out[i + 1].de - g.a < 12 ? out[i + 1].de : g.a + 4; else g.a += 6; if (out[i + 1]) g.a = Math.min(g.a, out[i + 1].de); });
    return out;
  }, []);
  const g = grp.find(g => f >= g.de && f < g.a); if (!g) return null;
  const p = lerp(f, g.de, g.de + 6);
  return <div style={{ position: 'absolute', left: 0, right: 0, top: 1512, display: 'flex', justifyContent: 'center' }}>
    <div style={{ background: C.nuit2, borderRadius: 18, padding: '16px 30px 19px', fontFamily: UI, fontWeight: 600, fontSize: 46, color: '#fff', whiteSpace: 'nowrap', transform: `translateY(${(1 - p) * 12}px) scale(${0.96 + 0.04 * p})` }}>
      {g.mots.map((m, i) => <span key={i} style={{ opacity: f >= m.t - 1 ? 1 : 0.45 }}>{m.w}{i < g.mots.length - 1 ? ' ' : ''}</span>)}
    </div>
  </div>;
};
