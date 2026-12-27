// Les 7 services, chacun montré en train de travailler
import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';
import { C, TITRE } from './theme';
import { Bulle, Coche, Entre, lerp, useP } from './base';

const Ligne: React.FC<{ w: number | string; h?: number; c?: string }> = ({ w, h = 14, c = '#DDE0E6' }) => <div style={{ width: w, height: h, borderRadius: 7, background: c }} />;

export const Crm: React.FC<{ at: number; relance: number }> = ({ at, relance }) => {
  const f = useCurrentFrame();
  const cols = ['À relancer', 'Devis envoyé', 'Signé'];
  const fiches = [[0, 0, 'Sarah L.', 'Cuisine'], [0, 1, 'M. Cohen', 'Toiture'], [1, 0, 'Atelier 9', 'Vitrine'], [1, 1, 'David B.', 'Terrasse'], [2, 0, 'Léa M.', 'Bureau']] as const;
  const bouge = lerp(f, relance - 4, relance + 16);
  return <div style={{ padding: 34 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 26 }}>
      <div style={{ fontSize: 44, fontWeight: 700 }}>Mes clients</div><div style={{ fontSize: 30, color: C.gris, fontWeight: 500 }}>Aujourd’hui</div></div>
    <div style={{ position: 'relative', height: 560 }}>
      {cols.map((c, i) => <div key={c} style={{ position: 'absolute', left: i * 290, width: 272, top: 0, height: 560, borderRadius: 18, background: '#F4F4F1', padding: '18px 20px', fontSize: 29, fontWeight: 600, color: C.gris }}>{c}</div>)}
      {fiches.map(([c, r, n, t], i) => { const m = i === 0; const x = c * 290 + (m ? bouge * 290 : 0), y = 78 + r * 152 + (m ? bouge * 304 : 0) - (i === 1 ? bouge * 152 : 0);
        return <Entre key={n} at={at + 4 + i * 4} style={{ position: 'absolute', left: 0, top: 0, zIndex: m ? 3 : 1 }}>
          <div style={{ transform: `translate(${x + 14}px, ${y}px) rotate(${m ? Math.sin(bouge * Math.PI) * 5 : 0}deg)`, width: 244, height: 136, background: '#fff', borderRadius: 14, padding: '18px 20px', boxShadow: '0 4px 14px rgba(20,24,40,.09)', border: m ? `4px solid ${C.cobalt}` : '4px solid #fff', boxSizing: 'border-box' }}>
            <div style={{ fontSize: 33, fontWeight: 700 }}>{n}</div><div style={{ fontSize: 28, color: C.gris, fontWeight: 500, marginTop: 6 }}>{t}</div></div></Entre>; })}
    </div>
    <Entre at={relance + 10} dy={70} vif style={{ marginTop: 26, background: C.cobalt, color: '#fff', borderRadius: 20, padding: '26px 30px', display: 'flex', alignItems: 'center', gap: 24 }}>
      <Coche t={56} c="#fff3" p={lerp(f, relance + 14, relance + 24)} /><div><div style={{ fontSize: 38, fontWeight: 700 }}>Relance envoyée à Sarah L.</div><div style={{ fontSize: 31, fontWeight: 500, opacity: 0.85 }}>Automatique, 3 jours après la visite</div></div></Entre>
  </div>;
};

export const Site: React.FC<{ at: number; nuit: number }> = ({ at, nuit }) => {
  const f = useCurrentFrame();
  return <div style={{ height: '100%', position: 'relative' }}>
    <div style={{ height: 76, background: '#ECECE8', display: 'flex', alignItems: 'center', gap: 12, padding: '0 26px' }}>
      {[0, 1, 2].map(i => <div key={i} style={{ width: 20, height: 20, borderRadius: 10, background: '#C9CAC6' }} />)}
      <div style={{ marginLeft: 20, flex: 1, height: 46, borderRadius: 23, background: '#fff', fontSize: 28, color: C.gris, display: 'flex', alignItems: 'center', paddingLeft: 26, fontWeight: 500 }}>votre-entreprise.com</div></div>
    <div style={{ padding: '44px 44px 0', transform: `translateY(${-lerp(f, nuit - 6, nuit + 30, 0, 26)}px)` }}>
      <Entre at={at + 4} style={{ fontFamily: TITRE, fontSize: 82, fontWeight: 800, lineHeight: 1.02, letterSpacing: '-0.03em' }}>Votre jardin,<br />refait à neuf.</Entre>
      <Entre at={at + 9} style={{ marginTop: 26, display: 'inline-block', background: C.vert, color: '#fff', fontSize: 38, fontWeight: 700, borderRadius: 14, padding: '22px 34px' }}>Demander un devis</Entre>
      <Entre at={at + 13} style={{ marginTop: 36, height: 380, borderRadius: 22, overflow: 'hidden' }}>
        <svg viewBox="0 0 832 380" width="100%" height="100%"><rect width="832" height="380" fill="#BFE0EA" /><circle cx={690} cy={90 + Math.sin(f / 24) * 5} r="44" fill={C.soleil} /><path d="M0 230 Q200 150 420 220 T832 190 V380 H0Z" fill="#7DB58A" /><path d="M0 290 Q260 220 520 290 T832 270 V380 H0Z" fill={C.vert} /><path d="M330 380 Q400 310 470 292 L520 296 Q470 330 480 380Z" fill="#EADFC6" />{[110, 220, 620, 740].map((x, i) => <g key={x} transform={`translate(${x} ${262 + (i % 2) * 16}) rotate(${Math.sin(f / 20 + i) * 1.6})`}><rect x="-6" y="-10" width="12" height="54" fill="#6B4A32" /><ellipse cx="0" cy="-46" rx="38" ry="54" fill={i % 2 ? '#0D5F44' : '#2E8B62'} /></g>)}</svg></Entre>
    </div>
  </div>;
};
export const SiteAlertes: React.FC<{ nuit: number }> = ({ nuit }) => <>
  {[['02:14', 'Nouvelle demande : taille de haies'], ['03:41', 'Nouvelle demande : pose de gazon'], ['05:08', 'Rendez-vous pris pour jeudi']].map(([h, t], i) =>
    <Entre key={h} at={nuit - 14 + i * 9} dy={80} vif style={{ position: 'absolute', left: 60 + i * 0, right: 60, top: 1090 + i * 124, height: 108, borderRadius: 24, background: C.nuit2, border: '2px solid #39415A', color: '#fff', display: 'flex', alignItems: 'center', gap: 28, padding: '0 32px', fontFamily: 'Geist', fontSize: 40, fontWeight: 600, boxSizing: 'border-box' }}>
      <span style={{ color: C.soleil, fontVariantNumeric: 'tabular-nums' }}>{h}</span><span>{t}</span></Entre>)}
</>;

export const Appli: React.FC<{ at: number; clic: number }> = ({ at, clic }) => {
  const f = useCurrentFrame(); const ap = lerp(f, clic, clic + 5) - lerp(f, clic + 5, clic + 10); const ok = f >= clic + 7;
  return <div style={{ padding: '54px 40px 0', height: '100%', boxSizing: 'border-box', position: 'relative' }}>
    <div style={{ position: 'absolute', top: 18, left: '50%', width: 130, height: 30, marginLeft: -65, borderRadius: 15, background: C.nuit }} />
    <Entre at={at + 4} style={{ fontFamily: TITRE, fontSize: 60, fontWeight: 800, letterSpacing: '-0.03em', marginTop: 24 }}>Bonjour Emma</Entre>
    <Entre at={at + 7} style={{ fontSize: 34, color: C.gris, fontWeight: 500, marginTop: 6 }}>Choisissez votre créneau</Entre>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 18, marginTop: 32 }}>
      {['9 h 00', '10 h 30', '14 h 00', '16 h 15'].map((h, i) => <Entre key={h} at={at + 9 + i * 3} style={{ height: 104, borderRadius: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 40, fontWeight: 700, background: i === 2 ? C.pale : '#F4F4F1', border: `4px solid ${i === 2 ? C.cobalt : '#F4F4F1'}` }}>{h}</Entre>)}
    </div>
    <Entre at={at + 20} style={{ marginTop: 30, borderRadius: 20, background: '#FFF4D6', padding: '26px 28px' }}><div style={{ fontSize: 34, fontWeight: 700 }}>Carte de fidélité</div><div style={{ display: 'flex', gap: 14, marginTop: 18 }}>{Array.from({ length: 7 }).map((_, i) => <div key={i} style={{ width: 48, height: 48, borderRadius: 24, background: i < 5 ? C.soleil : '#fff', transform: `scale(${lerp(f, at + 24 + i * 2, at + 34 + i * 2, 0.2, 1)})` }} />)}</div></Entre>
    <Entre at={at + 16} style={{ marginTop: 30 }}><div style={{ height: 116, borderRadius: 24, background: ok ? C.vert : C.encre, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 20, fontSize: 44, fontWeight: 700, transform: `scale(${1 - 0.06 * ap})` }}>{ok && <Coche t={50} c="#fff3" p={lerp(f, clic + 8, clic + 16)} />}{ok ? 'C’est réservé' : 'Réserver'}</div></Entre>
  </div>;
};

export const Tableau: React.FC<{ at: number }> = ({ at }) => {
  const f = useCurrentFrame(); const v = (n: number) => Math.round(n * lerp(f, at + 4, at + 44)).toLocaleString('fr-FR');
  const barres = [42, 55, 48, 66, 72, 84, 97]; const trace = lerp(f, at + 14, at + 50);
  return <div style={{ padding: 36 }}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 26 }}><div style={{ fontSize: 44, fontWeight: 700 }}>Cette semaine</div><div style={{ fontSize: 28, color: C.gris, fontWeight: 500 }}>Exemple</div></div>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 18 }}>
      {[['Demandes', 38], ['Devis', 21], ['Signés', 12]].map(([t, n], i) => <Entre key={t} at={at + 3 + i * 4} style={{ background: i === 2 ? C.cobalt : '#F4F4F1', color: i === 2 ? '#fff' : C.encre, borderRadius: 20, padding: '24px 26px' }}><div style={{ fontSize: 32, fontWeight: 500, opacity: 0.75 }}>{t}</div><div style={{ fontFamily: TITRE, fontSize: 100, fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1.1, fontVariantNumeric: 'tabular-nums' }}>{v(n as number)}</div></Entre>)}
    </div>
    <div style={{ marginTop: 34, fontSize: 32, fontWeight: 600, color: C.gris }}>Appels reçus par jour</div>
    <div style={{ position: 'relative', height: 396, marginTop: 16, display: 'flex', alignItems: 'flex-end', gap: 22, borderBottom: `3px solid ${C.ligne}` }}>
      {barres.map((b, i) => <div key={i} style={{ flex: 1, height: b * 3.7 * lerp(f, at + 12 + i * 3, at + 34 + i * 3), background: i === 6 ? C.cobalt : '#C6D0FB', borderRadius: '10px 10px 0 0' }} />)}
    </div>
    <div style={{ display: 'flex', gap: 22, marginTop: 14 }}>{'LMMJVSD'.split('').map((j, i) => <div key={i} style={{ flex: 1, textAlign: 'center', fontSize: 30, color: C.gris, fontWeight: 600, opacity: trace }}>{j}</div>)}</div>
  </div>;
};

export const Auto: React.FC<{ temps: number[] }> = ({ temps }) => {
  const f = useCurrentFrame(); const et = [['Le client accepte le devis', 'Signature en ligne'], ['La facture part', 'Créée et envoyée'], ['Le rappel est programmé', 'Si rien n’est payé à 30 jours'], ['Vous êtes prévenu', 'Un message, c’est tout']];
  return <div style={{ padding: '44px 44px', position: 'relative' }}>
    <div style={{ position: 'absolute', left: 90, top: 110, width: 8, height: 660, background: C.ligne, borderRadius: 4 }}><div style={{ width: 8, borderRadius: 4, background: C.cobalt, height: interpolate(f, temps.flatMap((t, i) => i ? [t - 2] : [t]), [0, 220, 440, 660], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }} /></div>
    {et.map(([a, b], i) => { const p = lerp(f, temps[i], temps[i] + 10); return <div key={a} style={{ height: 220, display: 'flex', alignItems: 'center', gap: 36, position: 'relative' }}>
      <div style={{ width: 100, height: 100, borderRadius: 50, background: p > 0.05 ? C.cobalt : '#fff', border: `6px solid ${p > 0.05 ? C.cobalt : C.ligne}`, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', transform: `scale(${1 + 0.16 * Math.sin(p * Math.PI)})` }}>{p > 0.05 && <Coche t={66} c={C.cobalt} p={p} />}</div>
      <div style={{ opacity: 0.35 + 0.65 * p, transform: `translateX(${8 * p}px)` }}><div style={{ fontSize: 47, fontWeight: 700 }}>{a}</div><div style={{ fontSize: 35, fontWeight: 500, color: C.gris, marginTop: 6 }}>{b}</div></div></div>; })}
  </div>;
};

export const Formation: React.FC<{ at: number; ok: number }> = ({ at, ok }) => {
  const f = useCurrentFrame();
  return <div style={{ padding: 40, display: 'flex', flexDirection: 'column', gap: 26 }}>
    <Bulle at={at + 2} moi>Réponds à ce client mécontent, poliment.</Bulle>
    <Bulle at={at + 14} large={760}>« Bonjour Marc, vous avez raison, et je m’en occupe dès aujourd’hui… »</Bulle>
    <div style={{ marginTop: 20, borderTop: `3px solid ${C.ligne}`, paddingTop: 34, display: 'flex', flexDirection: 'column', gap: 28 }}>
      {['Poser la bonne question à l’IA', 'Vérifier la réponse', 'L’utiliser tous les jours'].map((t, i) => <Entre key={t} at={ok - 16 + i * 9} dx={-40} dy={0} style={{ display: 'flex', gap: 24, alignItems: 'center', fontSize: 45, fontWeight: 600 }}><Coche t={56} p={lerp(f, ok - 10 + i * 9, ok + i * 9)} />{t}</Entre>)}
    </div>
  </div>;
};

export { Ligne };
