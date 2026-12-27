// 500 blocs = 500 heures. Les mêmes blocs du début à la fin : perdus, puis transformés en outils, puis en gain.
import React, { useLayoutEffect, useRef } from 'react';
import { AbsoluteFill, interpolate, interpolateColors, random, useCurrentFrame } from 'remotion';
import { C, E } from './theme';

export const N = 500;
export type Bloc = { x: number; y: number; w: number; h: number; r: number; c: string; a: number };
export type Pose = (i: number) => Bloc;
export type Cle = { at: number; pose: Pose; dur?: number; etale?: number };

export const grille = (x0: number, y0: number, pas: number, t: number, c: string): Pose => i => ({ x: x0 + (i % 20) * pas, y: y0 + Math.floor(i / 20) * pas, w: t, h: t, r: 7, c, a: 1 });
// Les blocs se collent bord à bord et deviennent la surface d'un panneau
export const panneau = (x: number, y: number, w: number, h: number, c: string): Pose => i => ({ x: x + (i % 20) * w / 20 - 0.5, y: y + Math.floor(i / 20) * h / 25 - 0.5, w: w / 20 + 1, h: h / 25 + 1, r: 0, c, a: 1 });
export const pluie = (c: string): Pose => i => ({ x: random('px' + i) * 1080, y: -120 - random('py' + i) * 900, w: 38, h: 38, r: 7, c, a: 0 });

const LETTRES: Record<string, string[]> = {
  I: ['#####', '#####', '.###.', '.###.', '.###.', '.###.', '.###.', '#####', '#####'],
  A: ['..###..', '.#####.', '###.###', '##...##', '##...##', '#######', '#######', '##...##', '##...##'],
};
export const mot = (s: string, cx: number, cy: number, cell: number, c: string): Pose => {
  const pts: [number, number][] = []; let ox = 0;
  for (const l of s) { const g = LETTRES[l]; g.forEach((row, y) => [...row].forEach((ch, x) => ch === '#' && pts.push([ox + x, y]))); ox += g[0].length + 1.2; }
  const larg = ox - 1.2, sub = 2, all: [number, number][] = [];
  // chaque case du dessin contient 2 × 2 blocs
  pts.forEach(([x, y]) => { for (let a = 0; a < sub; a++) for (let b = 0; b < sub; b++) all.push([x + a / sub, y + b / sub]); });
  return i => { const [x, y] = all[i % all.length]; return { x: cx + (x - larg / 2) * cell, y: cy + (y - 4.5) * cell, w: cell / sub - 4, h: cell / sub - 4, r: 5, c, a: 1 }; };
};
// Escalier : 12 mois, chaque mois ajoute sa part
export const escalier = (x0: number, base: number, c: string): { pose: Pose; mois: (i: number) => number } => {
  const col: [number, number][] = [], tot = 78; let fait = 0;
  for (let m = 0; m < 12; m++) { const n = m === 11 ? N - fait : Math.round(N * (m + 1) / tot); for (let k = 0; k < n; k++) col.push([m, k]); fait += n; }
  return { mois: i => col[i][0], pose: i => { const [m, k] = col[i]; return { x: x0 + m * 78 + (k % 3) * 23, y: base - (Math.floor(k / 3) + 1) * 23, w: 20, h: 20, r: 4, c, a: 1 }; } };
};

export const Blocs: React.FC<{ cles: Cle[]; opacite?: number }> = ({ cles, opacite = 1 }) => {
  const f = useCurrentFrame(); const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const g = ref.current!.getContext('2d')!; g.clearRect(0, 0, 1080, 1920);
    let k = 0; while (k < cles.length - 1 && f >= cles[k + 1].at) k++;
    const cur = cles[k], prev = cles[Math.max(0, k - 1)], dur = cur.dur ?? 20, et = cur.etale ?? 10;
    for (let i = 0; i < N; i++) {
      const b = cur.pose(i), a = prev.pose(i);
      const d = et * (0.6 * random('d' + k + '-' + i) + 0.4 * (b.x + b.y) / 3000);
      const p = k === 0 ? 1 : interpolate(f, [cur.at + d, cur.at + d + dur], [0, 1], { easing: E.inOut, extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
      const vol = Math.sin(p * Math.PI), ang = random('t' + i) * 6.283;
      const m = (u: number, v: number) => u + (v - u) * p;
      const al = m(a.a, b.a); if (al <= 0.01) continue;
      const x = m(a.x, b.x) + Math.cos(ang) * 130 * vol, y = m(a.y, b.y) + Math.sin(ang) * 130 * vol - 60 * vol, w = m(a.w, b.w), h = m(a.h, b.h);
      g.globalAlpha = al; g.fillStyle = a.c === b.c ? b.c : interpolateColors(p, [0, 1], [a.c, b.c]);
      g.save(); g.translate(x + w / 2, y + h / 2); g.rotate(vol * (random('r' + i) - 0.5) * 2.4);
      g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, m(a.r, b.r) + 6 * vol); g.fill(); g.restore();
    }
  }, [f, cles]);
  return <AbsoluteFill style={{ opacity: opacite }}><canvas ref={ref} width={1080} height={1920} /></AbsoluteFill>;
};
