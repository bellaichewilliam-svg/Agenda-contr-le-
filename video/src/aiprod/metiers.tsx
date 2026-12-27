// Quatre exemples concrets, un par métier
import React from 'react';
import { useCurrentFrame } from 'remotion';
import { C } from './theme';
import { Bulle, Coche, Entre, lerp } from './base';

const Boite: React.FC<{ children: React.ReactNode; g?: number }> = ({ children, g = 26 }) => <div style={{ padding: 40, display: 'flex', flexDirection: 'column', gap: g, height: '100%', boxSizing: 'border-box' }}>{children}</div>;
const Bilan: React.FC<{ at: number; children: React.ReactNode }> = ({ at, children }) => { const f = useCurrentFrame(); return <Entre at={at} dy={60} vif style={{ marginTop: 'auto', background: C.nuit, color: '#fff', borderRadius: 22, padding: '28px 32px', display: 'flex', gap: 24, alignItems: 'center', fontSize: 42, fontWeight: 700 }}><Coche t={58} p={lerp(f, at + 3, at + 13)} />{children}</Entre>; };

export const Resto: React.FC<{ at: number; fin: number }> = ({ at, fin }) => <Boite>
  <Entre at={at} style={{ fontSize: 34, color: C.gris, fontWeight: 600 }}>Samedi, 20 h 12. Salle pleine.</Entre>
  <Bulle at={at + 5}>Bonsoir, une table pour 4 demain soir ?</Bulle>
  <Bulle at={at + 20} moi>Oui, à 19 h 30 ou 21 h. Que préférez-vous ?</Bulle>
  <Bulle at={at + 36}>21 h, parfait</Bulle>
  <Bilan at={fin}>Table 7 réservée, demain 21 h</Bilan></Boite>;

export const Artisan: React.FC<{ at: number; fin: number }> = ({ at, fin }) => { const f = useCurrentFrame(); return <Boite>
  <Entre at={at} style={{ background: C.pale, borderRadius: 26, padding: '28px 32px' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 8, height: 90 }}>{Array.from({ length: 40 }).map((_, i) => <div key={i} style={{ width: 11, borderRadius: 6, background: C.cobalt, height: 12 + 70 * Math.abs(Math.sin(i * 1.7 + f / 5) * Math.sin(i * 0.5 + f / 9)) }} />)}</div>
    <div style={{ fontSize: 40, fontWeight: 500, lineHeight: 1.3, marginTop: 14 }}>« Salle de bain, 12 mètres carrés de carrelage, pose et fourniture. »</div></Entre>
  <div style={{ border: `3px solid ${C.ligne}`, borderRadius: 26, padding: '28px 32px' }}>
    <Entre at={at + 12} style={{ fontSize: 44, fontWeight: 700, marginBottom: 14 }}>Devis</Entre>
    {['Carrelage, 12 m²', 'Pose et joints', 'Dépose de l’ancien'].map((t, i) => <Entre key={t} at={at + 16 + i * 5} dx={-30} dy={0} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 40, fontWeight: 500, padding: '17px 0', borderTop: `2px solid ${C.ligne}` }}>{t}<div style={{ width: 110, height: 20, borderRadius: 10, background: '#D5D8DF' }} /></Entre>)}
  </div>
  <Bilan at={fin}>Devis envoyé au client</Bilan></Boite>; };

export const Cabinet: React.FC<{ at: number; fin: number }> = ({ at, fin }) => <Boite>
  <Entre at={at} style={{ fontSize: 34, color: C.gris, fontWeight: 600 }}>La veille, 18 h 00. Envoi automatique.</Entre>
  <Bulle at={at + 5} moi large={740}>Rappel : rendez-vous demain à 9 h 30. Vous confirmez ?</Bulle>
  <Bulle at={at + 26}>Impossible demain, jeudi ?</Bulle>
  <Bulle at={at + 42} moi large={740}>Jeudi 11 h, c’est noté.</Bulle>
  <Bilan at={fin}>Créneau de 9 h 30 libéré à temps</Bilan></Boite>;
