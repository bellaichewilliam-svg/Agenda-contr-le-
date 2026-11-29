// Effets « video-shotcraft » repris pour la vidéo carte fidélité v3 (paramètres des fiches, adaptés au format 1080 × 1920) :
// card-stack, carousel-3d, circle-match-iris, flying-words, graze-face-tour (chute avec ombre), neon-frame-forerun.
// Bibliothèque : github.com/Vincentwei1021/video-shotcraft (Apache 2.0).
import React from 'react';
import { spring, Easing } from 'remotion';

const c01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const EASE = {
  snappy: Easing.bezier(0.16, 1, 0.3, 1), out: Easing.bezier(0.22, 1, 0.36, 1), smooth: Easing.bezier(0.65, 0, 0.35, 1),
  exit: Easing.bezier(0.7, 0, 0.84, 0), overshoot: Easing.bezier(0.34, 1.45, 0.64, 1), fall: Easing.bezier(0.55, 0, 0.9, 0.6), linear: (t: number) => c01(t),
};
export const ramp = (f: number, start: number, dur: number, e: (t: number) => number = EASE.snappy) => e(c01((f - start) / Math.max(1e-6, dur)));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const springAt = (f: number, start: number, o: { damping?: number; stiffness?: number; mass?: number } = {}) =>
  f < start ? 0 : spring({ frame: f - start, fps: 30, config: { damping: o.damping ?? 18, stiffness: o.stiffness ?? 170, mass: o.mass ?? 1 } });
const stagger = (i: number, n: number, span: number, e: (t: number) => number) => (n <= 1 ? 0 : e(i / (n - 1)) * span);

// ---------- card-stack : les cartes arrivent du bas de plus en plus vite, font une pile, s'ouvrent en éventail, la carte du milieu sort ----------
export const CardStack: React.FC<{ f: number; cards: React.ReactNode[]; w: number; h: number; cx?: number; cy?: number; fanAt?: number; spread?: number }> =
  ({ f, cards, w, h, cx = 540, cy = 1080, fanAt = 68, spread = 92 }) => {
    const N = cards.length, mid = (N - 1) / 2;
    const START = cards.map((_, i) => 2 + stagger(i, N, 40, EASE.out));
    const fan = springAt(f, fanAt, { damping: 20, stiffness: 95 });
    const pre = 1 - 0.02 * ramp(f, fanAt - 6, 6, EASE.smooth) * (1 - fan);
    const cam = mix(mix(1, 1.05, ramp(f, 0, fanAt - 4, EASE.smooth)), 0.94, ramp(f, fanAt - 4, 42, EASE.smooth));
    const lift = ramp(f, fanAt + 34, 18, EASE.overshoot), sheen = ramp(f, fanAt + 40, 22, EASE.smooth);
    const press = START.reduce((a, s) => { const t = f - (s + 6); return a + (t > 0 && t < 9 ? Math.sin((t / 9) * Math.PI) * 5 : 0); }, 0);
    return (
      <div style={{ position: 'absolute', inset: 0, transform: `scale(${cam * pre})`, transformOrigin: `${cx}px ${cy}px` }}>
        <div style={{ position: 'absolute', left: cx - mix(110, 420, fan), width: mix(220, 840, fan), top: cy + h / 2 + 40, height: 50, borderRadius: '50%',
          background: 'radial-gradient(closest-side, rgba(15,31,61,.22), rgba(15,31,61,0))' }} />
        {cards.map((c, i) => {
          const k = i - mid, inn = springAt(f, START[i], { damping: 13, stiffness: 150 });
          const y = (1 - inn) * 1300 + press + (i % 2 ? 9 : -9) * (1 - fan) * 0.8, tilt = (1 - inn) * (i % 2 ? 9 : -9);
          const messy = (1 - fan) * ((i * 37) % 7 - 3) * 1.1, isMid = Math.abs(k) < 0.01;
          const rot = k * 6.5 * fan + tilt + messy, tx = k * spread * fan + (1 - fan) * (((i * 53) % 9) - 4) * 2.5;
          const out = isMid ? -86 * lift : 0;
          return (
            <div key={i} style={{ position: 'absolute', left: cx - w / 2, top: cy - h / 2, width: w, height: h, zIndex: i, opacity: inn > 0.02 ? 1 : 0,
              transform: `translate(${tx}px, ${y + out}px) rotate(${rot}deg)`, transformOrigin: '50% 130%' }}>
              <div style={{ position: 'relative', width: '100%', height: '100%', borderRadius: 34, overflow: 'hidden',
                boxShadow: isMid && lift > 0 ? `0 0 0 ${5 * lift}px #E8590C, 0 40px 70px -30px rgba(15,31,61,.5)` : '0 24px 44px -26px rgba(15,31,61,.45)' }}>
                {c}
                {isMid ? <div style={{ position: 'absolute', top: -100, bottom: -100, left: `${mix(-40, 140, sheen)}%`, width: 120, transform: 'rotate(18deg)',
                  background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.4), rgba(255,255,255,0))' }} /> : null}
              </div>
            </div>);
        })}
      </div>);
  };

// ---------- carousel-3d : anneau de cartes qui tourne (vitesse régulière + un arrêt sur chaque carte), carte de face mise en avant ----------
export const Carousel3D: React.FC<{ f: number; dur: number; cards: React.ReactNode[]; w: number; h: number; radius?: number; top?: number; onFront?: (i: number) => void }> =
  ({ f, dur, cards, w, h, radius = 560, top = 640 }) => {
    const N = cards.length, step = dur / N;
    const stepPart = (fr: number) => { const s = Math.floor(fr / step), r = fr - s * step; return (s + ramp(r, step * 0.38, step * 0.62, EASE.smooth)) / N; };
    const turn = 0.35 * (f / dur) + 0.65 * stepPart(f), spin = turn * 360;
    return (
      <div style={{ position: 'absolute', left: 0, right: 0, top, height: h + 200, perspective: 2600 }}>
        <div style={{ position: 'absolute', left: '50%', top: 0, width: 0, height: 0, transformStyle: 'preserve-3d', transform: `translateZ(${-radius}px) rotateX(-7deg) rotateY(${-spin}deg)` }}>
          {cards.map((c, i) => {
            const a = ((i * 360) / N - spin) % 360, ang = ((a + 540) % 360) - 180, hl = c01(1 - Math.abs(ang) / 30), dim = (1 - Math.cos((ang * Math.PI) / 180)) / 2;
            const face = (back: boolean) => (
              <div style={{ position: 'absolute', left: -w / 2, top: 0, width: w, height: h, backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden',
                transform: back ? 'rotateY(180deg)' : undefined, borderRadius: 34, overflow: 'hidden',
                boxShadow: hl > 0.3 ? `0 0 0 ${4 * hl}px #E8590C, 0 30px 60px -30px rgba(15,31,61,.5)` : '0 20px 40px -26px rgba(15,31,61,.4)' }}>
                {c}<div style={{ position: 'absolute', inset: 0, background: '#F6F7FA', opacity: dim * 0.62 }} /></div>);
            return (<div key={i} style={{ position: 'absolute', transformStyle: 'preserve-3d', transform: `rotateY(${(i * 360) / N}deg) translateZ(${radius + 50 * hl}px)` }}>
              {face(false)}{face(true)}</div>);
          })}
        </div>
      </div>);
  };
export const carouselFront = (f: number, dur: number, N: number) => {
  const step = dur / N, s = Math.floor(f / step), r = f - s * step;
  const turn = 0.35 * (f / dur) + 0.65 * ((s + ramp(r, step * 0.38, step * 0.62, EASE.smooth)) / N);
  return ((Math.round(turn * N) % N) + N) % N;
};

// ---------- circle-match-iris : un cercle s'ouvre depuis le centre d'un rond (logo) et révèle la scène suivante ----------
export const IrisIn: React.FC<{ f: number; cx: number; cy: number; cy2?: number; r0?: number; children: React.ReactNode; color?: string }> = ({ f, cx, cy: cyA, cy2, r0 = 70, children, color = '#E8590C' }) => {
  const ring = ramp(f, 0, 14, EASE.snappy), grow = ramp(f, 6, 26, Easing.bezier(0.62, 0, 0.32, 1));
  const cy = cy2 == null ? cyA : mix(cyA, cy2, ramp(f, 4, 18, EASE.smooth));   // le centre glisse du logo de la scène d'avant à celui de la suivante
  const r = r0 * mix(0.6, 1, ring) + grow * 2400;
  if (f > 34) return <>{children}</>;
  return (<>
    <div style={{ position: 'absolute', inset: 0, clipPath: `circle(${r}px at ${cx}px ${cy}px)` }}>{children}</div>
    <div style={{ position: 'absolute', left: cx - r, top: cy - r, width: 2 * r, height: 2 * r, borderRadius: '50%', border: `${mix(10, 3, grow)}px solid ${color}`,
      opacity: 1 - ramp(f, 20, 12, EASE.out), boxShadow: `0 0 40px ${color}55`, pointerEvents: 'none' }} />
  </>);
};
// pulsation du rond avant l'ouverture (fin de la scène précédente)
export const IrisPulse: React.FC<{ f: number; at: number; cx: number; cy: number; r?: number }> = ({ f, at, cx, cy, r = 70 }) => {
  const rings = [0, 10].map(d => ramp(f, at + d, 20, EASE.out));
  return (<>{rings.map((t, i) => t > 0 && t < 1 ? <div key={i} style={{ position: 'absolute', left: cx - r * (1 + t), top: cy - r * (1 + t), width: 2 * r * (1 + t), height: 2 * r * (1 + t),
    borderRadius: '50%', border: '6px solid #E8590C', opacity: 1 - t, pointerEvents: 'none' }} /> : null)}</>);
};

// ---------- flying-words : tunnel de mots qui arrivent du fond et passent devant la caméra (fond sombre) ----------
export const FlyingWords: React.FC<{ f: number; dur: number; words: string[]; font: string; accent?: string; cycles?: number; rtl?: boolean }> = ({ f, dur, words, font, accent = '#FFB27A', cycles = 1.5, rtl }) => {
  const N = words.length, t = f / dur, P = 2600, Z0 = -4200, Z1 = 1900;
  const rnd = (k: number) => { const x = Math.sin(k * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const OP = (u: number) => (u < 0.25 ? u / 0.25 : u < 0.6 ? mix(1, 0.55, (u - 0.25) / 0.35) : u < 0.85 ? mix(0.55, 0.2, (u - 0.6) / 0.25) : mix(0.2, 0, (u - 0.85) / 0.15));
  return (<div style={{ position: 'absolute', inset: 0, overflow: 'hidden' }}>
    {words.map((w, i) => {
      const u = (((t * cycles + i / N) % 1) + 1) % 1, z = mix(Z0, Z1, u), s = P / (P - z);
      if (s <= 0 || z > P - 50) return null;
      const a = i * 2.39996 + rnd(i * 7 + 1) * 0.8, rr = 300 + rnd(i * 3 + 2) * 520, drift = 0.5 + u * 1.35;
      const x = 540 + Math.cos(a) * rr * s * drift * 0.55, y = 960 + Math.sin(a) * rr * s * drift * 0.9;
      const size = (44 + rnd(i + 9) * 34) * s, blur = u > 0.86 ? (u - 0.86) * 40 : u < 0.2 ? (0.2 - u) * 12 : 0;
      const isAcc = i % 5 === 0;
      return <div key={i} style={{ position: 'absolute', left: x, top: y, transform: 'translate(-50%, -50%)', font: `800 ${size}px/1 ${font}`, whiteSpace: 'nowrap',
        color: isAcc ? accent : ['#F2F5FF', '#C3CBE2', '#8A95B5'][i % 3], opacity: OP(u), filter: blur ? `blur(${blur.toFixed(1)}px)` : undefined, direction: rtl ? 'rtl' : 'ltr',
        textShadow: isAcc ? `0 0 24px ${accent}88` : undefined }}>{w}</div>;
    })}
  </div>);
};

// ---------- graze-face-tour (chute avec ombre) : l'élément flotte au-dessus, son ombre au sol, puis tombe en accélérant et se pose ----------
export const Drop: React.FC<{ f: number; at: number; dur?: number; hmax?: number; children: React.ReactNode; radius?: number }> = ({ f, at, dur = 22, hmax = 150, children, radius = 30 }) => {
  const p = ramp(f, at, dur, EASE.fall), land = ramp(f, at + dur, 6, EASE.out), h = hmax * (1 - p);
  const vis = f >= at - 10 ? ramp(f, at - 10, 10, EASE.out) : 0;
  return (<div style={{ position: 'relative', opacity: vis }}>
    <div style={{ position: 'absolute', inset: 0, borderRadius: radius, background: 'rgba(15,31,61,.9)', filter: `blur(${4 + h * 0.18}px)`,
      transform: `translate(${h * 0.12}px, ${h * 0.22}px) scale(${1 + h * 0.0012})`, opacity: (0.28 - h * 0.0012) * (1 - land) }} />
    <div style={{ position: 'relative', transform: `translateY(${-h}px) scale(${1 + h * 0.0011})`, filter: h > 2 ? `brightness(${1 + h * 0.0012})` : undefined }}>{children}</div>
  </div>);
};

// ---------- neon-frame-forerun : un cadre lumineux se dessine (deux têtes partent du bord gauche et se rejoignent à droite), puis l'écran s'allume ----------
export const NeonFrame: React.FC<{ f: number; x: number; y: number; w: number; h: number; r?: number; color?: string; at?: number }> = ({ f, x, y, w, h, r = 96, color = '#E8590C', at = 0 }) => {
  const p = ramp(f, at, 20, Easing.bezier(0.4, 0, 0.2, 1)), flash = ramp(f, at + 18, 4, EASE.out) * (1 - ramp(f, at + 22, 10, EASE.out));
  const settle = ramp(f, at + 24, 20, EASE.smooth);
  const half = `M ${x} ${y + h / 2} L ${x} ${y + r} Q ${x} ${y} ${x + r} ${y} L ${x + w - r} ${y} Q ${x + w} ${y} ${x + w} ${y + r} L ${x + w} ${y + h / 2}`;
  const half2 = `M ${x} ${y + h / 2} L ${x} ${y + h - r} Q ${x} ${y + h} ${x + r} ${y + h} L ${x + w - r} ${y + h} Q ${x + w} ${y + h} ${x + w} ${y + h - r} L ${x + w} ${y + h / 2}`;
  const L = w + h - 2 * r + Math.PI * r * 0.9;
  const layer = (sw: number, op: number, col: string) => [half, half2].map((d, i) => (
    <path key={i + '-' + sw} d={d} fill="none" stroke={col} strokeOpacity={op} strokeWidth={sw} strokeLinecap="round" strokeDasharray={`${L * p} ${L * 2}`} />));
  const k = mix(1, 0.35, settle);
  return (<svg width={1080} height={1920} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', overflow: 'visible' }}>
    {layer(34 * k, 0.12, color)}{layer(16 * k, 0.25, color)}{layer(6 * k + 1, 0.9, color)}{layer(2.2, 0.95 * (1 - settle * 0.6), '#FFF4E8')}
    {flash > 0 ? <circle cx={x + w} cy={y + h / 2} r={30 + 60 * flash} fill={color} opacity={0.5 * flash} /> : null}
  </svg>);
};
