// « Carte de fidélité » v3 (29/11/2026) : refaite de zéro au nouveau design (blanc, épuré, carrés pastel, bleu nuit),
// avec les VRAIS écrans de la carte fidélité filmés (public/fid3/*.mp4) dans un téléphone, et les mêmes voix (Gemini, Sulafat).
// Minutage commun avec le mixage : src/fid3.json (scènes + voix). Son : public/fid3-mix-<fr|he>.wav (scripts/fid3_mix.py).
import React from 'react';
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import '@fontsource/heebo/500.css';
import '@fontsource/heebo/700.css';
import '@fontsource/heebo/800.css';
import T from './fid3.json';
import { CardStack, Carousel3D, carouselFront, IrisIn, IrisPulse, FlyingWords, Drop, NeonFrame, ramp, EASE } from './fid3fx';

export const FID3_FRAMES = T.frames;
type Lang = 'fr' | 'he';
const F = '"Heebo", "Rubik", sans-serif';
const LILA = { col: '#B4467A', fr: 'Studio Lila', he: 'סטודיו לילה', cover: 'fid3/cover-lila.jpg', gift: { fr: 'Une pose semi-permanent offerte', he: 'לק ג׳ל מתנה' } };
const K = { ink: '#111418', muted: '#5A6270', line: '#E6E8EB', soft: '#F2F3F5', navy: '#0F1F3D', act: '#E8590C',
  green: '#E8F5EC', blue: '#E8F1FB', violet: '#F3ECFA', beige: '#FCF3E3', pink: '#FCEDF2', peach: '#FDEFE7', yellow: '#FFF4DE', sky: '#E9F4F8' };
type Sc = { id: string; from: number; dur: number; cues: number[]; rate?: number; clipFrom?: number };
const sc = (id: string) => (T.scenes as Sc[]).find(s => s.id === id)!;
const clamp = { extrapolateLeft: 'clamp' as const, extrapolateRight: 'clamp' as const };
const ease = Easing.bezier(0.2, 0.8, 0.2, 1);

const IC = {
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z', cake: 'M4 20h16v-7H4z M4 15c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 4 0 M12 9v4 M12 5.5v.5',
  back: 'M4 12a8 8 0 1 0 2.5-5.8 M4 4v4h4', pin: 'M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z M12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4', stamp: 'M9 4h6v5l3 3v3H6v-3l3-3z M5 19h14',
  send: 'M4 12 20 4l-6 16-3-7z M11 13l9-9', gift: 'M4 10h16v10H4z M3 7h18v3H3z M12 7v13 M12 7c-1.5-3-5-3-5-1s3 1 5 1c2 0 5 1 5-1s-3.5-2-5 1', shop: 'M5 8h14l-1.2 12H6.2z M9 8V6.5a3 3 0 0 1 6 0V8',
  cafe: 'M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5z M16 11h1.5a2.5 2.5 0 0 1 0 5H16 M8.5 3.5c-1 1 1 2 0 3 M12.5 3.5c-1 1 1 2 0 3',
  pizza: 'M12 21 3.5 6.5a14 14 0 0 1 17 0z M5.6 10a11 11 0 0 1 12.8 0', beauty: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20a6.5 6.5 0 0 1 13 0 M16 4.5a3.5 3.5 0 0 1 0 6.5 M18 14a6 6 0 0 1 3.5 6', chart: 'M4 20V10 M10 20V4 M16 20v-7 M22 20H2',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  barber: 'M3.2 6a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0 M3.2 18a2.8 2.8 0 1 0 5.6 0a2.8 2.8 0 1 0-5.6 0 M8.3 7.7 20 19 M8.3 16.3 20 5',
  bakery: 'M3 15c2-6 5-9 9-9s7 3 9 9c-2 1-4 1-5-1-1 3-7 3-8 0-1 2-3 2-5 1z M9.5 9l1 5 M14.5 9l-1 5',
  sushi: 'M4 9a8 3 0 0 0 16 0a8 3 0 0 0-16 0v6a8 3 0 0 0 16 0V9 M9 9a3 1 0 0 0 6 0', sport: 'M6.5 7v10 M17.5 7v10 M3.5 9.5v5 M20.5 9.5v5 M6.5 12h11',
  flower: 'M9 6.5a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M14.5 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M9 17.5a3 3 0 1 0 6 0a3 3 0 1 0-6 0 M3.5 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0', qr: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h2v2h-2z M18 14h2 M14 18h2 M18 18h2v2' };
const STR = {
  fr: { lost: ['Perdue.', 'Oubliée.', 'Jetée.'], ifq: ['Et si elle était', 'dans leur téléphone ?'], scan: 'Il scanne.', opens: 'Sa page s\'ouvre.',
    card20: ['Sa carte,', 'en 20 secondes.'], noapp: 'Sans appli', stamp: ['Un tampon', 'à chaque passage.'], menuwifi: ['Le menu.', 'Le Wi-Fi.'],
    ideas: ['Une boîte à idées,', 'anonyme.'], sudoku: ['Un Sudoku', 'pour patienter.'], auto: ['Et tout seul,', 'la carte travaille.'],
    n: [['Avis Google', 'Vous avez aimé ? Laissez 5 étoiles'], ['Joyeux anniversaire !', 'Un dessert offert aujourd\'hui'], ['Ça fait longtemps…', 'Votre tampon vous attend'], ['Vous êtes tout près !', 'Passez dire bonjour']],
    promo: ['Une promo ?', 'Tous prévenus.'], promoMsg: 'Ce week-end, tampons doublés !', insta: ['Ton Instagram,', 'à portée de main.'],
    colors: ['Tes couleurs.', 'Ton logo.', 'Ton cadeau.'], two: 'Prêt en 2 minutes', regulars: ['Tu connais enfin', 'tes habitués.'],
    rdv: ['Et même', 'les rendez-vous.'], table: ['Une table', 'pour ce soir ?'], svcs: ['Vernis semi-permanent', 'Pose gel', 'Extensions gel', 'Remplissage', 'Pédicure + semi'],
    trades: ['Pour tous', 'les commerces.'], wallet: ['Et hop,', 'dans son Wallet.'], added: 'Ajoutée à Google Wallet', prog: 'Carte de fidélité', gifts: 'Cadeaux',
    T: [['Barbier', 'barber', '#1F2937', '1 coupe offerte', 't-barber.jpg'], ['Manucure', 'beauty', '#B4467A', '1 pose offerte', 't-nails.jpg'], ['Pizzeria', 'pizza', '#C8432F', '1 pizza offerte', 't-pizza.jpg'],
      ['Café', 'cafe', '#6B4226', '1 café offert', 't-cafe.jpg'], ['Boulangerie', 'bakery', '#B7791F', '1 croissant offert', 't-bakery.jpg'], ['Sushi', 'sushi', '#1E3A34', '1 plateau offert', 't-sushi.jpg'],
      ['Salle de sport', 'sport', '#2F5BB7', '1 séance offerte', 't-gym.jpg'], ['Fleuriste', 'flower', '#2D7A55', '1 bouquet offert', 't-flowers.jpg']] as [string, keyof typeof IC, string, string, string][],
    more: ['Parrainage', 'Statistiques', 'Apple Wallet', 'Google Wallet'], end: ['Ta carte de fidélité,', 'dans le téléphone', 'de tes clients.'], offer: '1er mois offert',
    now: 'maintenant', stamps: 'TAMPONS', newStamp: 'Nouveau tampon !', newStampS: 'Plus que 3 passages avant votre cadeau', counter: 'Scannez-moi',
    reg: [['Léa', '9/10', 'Cadeau bientôt'], ['Yossi', '6/10', 'Hier'], ['Sarah', '10/10', 'Cadeau prêt'], ['David', '3/10', 'Il y a 2 jours']] },
  he: { lost: ['הולך לאיבוד.', 'נשכח.', 'נזרק.'], ifq: ['ומה אם הוא היה', 'בטלפון שלהם?'], scan: 'הוא סורק.', opens: 'הדף נפתח.',
    card20: ['הכרטיס שלו,', 'תוך 20 שניות.'], noapp: 'בלי אפליקציה', stamp: ['חותמת', 'בכל ביקור.'], menuwifi: ['התפריט.', 'ה-Wi-Fi.'],
    ideas: ['תיבת הצעות,', 'אנונימית.'], sudoku: ['סודוקו', 'בזמן ההמתנה.'], auto: ['והכרטיס', 'עובד לבד.'],
    n: [['ביקורת בגוגל', 'נהניתם? השאירו 5 כוכבים'], ['יום הולדת שמח!', 'קינוח מתנה היום'], ['מזמן לא ראינו אותך…', 'החותמת מחכה לך'], ['אתם ממש קרובים!', 'קפצו להגיד שלום']],
    promo: ['יש מבצע?', 'כולם יודעים.'], promoMsg: 'בסוף השבוע: חותמות כפולות!', insta: ['האינסטגרם שלך,', 'במרחק לחיצה.'],
    colors: ['הצבעים שלך.', 'הלוגו שלך.', 'המתנה שלך.'], two: 'מוכן תוך 2 דקות', regulars: ['סוף סוף אתה מכיר', 'את הלקוחות הקבועים.'],
    rdv: ['ואפילו', 'קביעת תורים.'], table: ['שולחן', 'להערב?'], svcs: ['לק ג׳ל', 'ג׳ל על ציפורן טבעית', 'הארכות ג׳ל', 'מילוי', 'פדיקור + לק ג׳ל'],
    trades: ['לכל', 'העסקים.'], wallet: ['והופ,', 'בארנק שלו.'], added: 'נוסף ל-Google Wallet', prog: 'כרטיס מועדון', gifts: 'מתנות',
    T: [['מספרה', 'barber', '#1F2937', 'תספורת מתנה', 't-barber.jpg'], ['מניקור', 'beauty', '#B4467A', 'לק ג׳ל מתנה', 't-nails.jpg'], ['פיצריה', 'pizza', '#C8432F', 'פיצה מתנה', 't-pizza.jpg'],
      ['בית קפה', 'cafe', '#6B4226', 'קפה מתנה', 't-cafe.jpg'], ['מאפייה', 'bakery', '#B7791F', 'קרואסון מתנה', 't-bakery.jpg'], ['סושי', 'sushi', '#1E3A34', 'מגש מתנה', 't-sushi.jpg'],
      ['חדר כושר', 'sport', '#2F5BB7', 'אימון מתנה', 't-gym.jpg'], ['חנות פרחים', 'flower', '#2D7A55', 'זר מתנה', 't-flowers.jpg']] as [string, keyof typeof IC, string, string, string][],
    more: ['חבר מביא חבר', 'סטטיסטיקות', 'Apple Wallet', 'Google Wallet'], end: ['כרטיס המועדון שלך,', 'בטלפון', 'של הלקוחות.'], offer: 'חודש ראשון חינם',
    now: 'עכשיו', stamps: 'חותמות', newStamp: 'חותמת חדשה!', newStampS: 'עוד 3 ביקורים עד המתנה', counter: 'סרקו אותי',
    reg: [['נועה', '9/10', 'מתנה בקרוב'], ['יוסי', '6/10', 'אתמול'], ['שרה', '10/10', 'מתנה מוכנה'], ['דוד', '3/10', 'לפני יומיים']] },
};

// ---------- Petits éléments ----------
const pop = (f: number, at: number, fps: number, cfg = { damping: 14, stiffness: 150, mass: 0.7 }) => spring({ frame: f - at, fps, config: cfg });
const Title: React.FC<{ lines: string[]; at?: number; size?: number; top?: number; hl?: number; lang: Lang; color?: string }> = ({ lines, at = 0, size = 96, top = 170, hl = -1, lang, color = K.ink }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  return (
    <div style={{ position: 'absolute', top, left: 70, right: 70, direction: lang === 'he' ? 'rtl' : 'ltr', textAlign: 'center' }}>
      {lines.map((l, i) => {
        const k = pop(f, at + i * 7, fps);
        return (
          <div key={i} style={{ font: `800 ${size}px/1.08 ${F}`, letterSpacing: lang === 'he' ? 0 : '-0.03em', color, opacity: Math.min(1, k * 1.4),
            transform: `translateY(${(1 - k) * 60}px)`, marginTop: i ? 6 : 0 }}>
            {i === hl ? <span style={{ background: K.navy, color: '#fff', padding: '0 0.22em 0.06em', borderRadius: 22 }}>{l}</span> : l}
          </div>
        );
      })}
    </div>
  );
};
const Deco: React.FC = () => {
  const f = useCurrentFrame();
  const sq = [[K.green, 80, 1500, 120, 0], [K.violet, 880, 1340, 90, 1], [K.yellow, 900, 520, 70, 2], [K.pink, 60, 640, 60, 3], [K.blue, 940, 1700, 110, 4]];
  return (<>{sq.map(([c, x, y, s, i]) => (
    <div key={i as number} style={{ position: 'absolute', left: x as number, top: (y as number) + Math.sin((f + (i as number) * 40) / 38) * 14, width: s as number, height: s as number,
      borderRadius: (s as number) * 0.3, background: c as string, transform: `rotate(${Math.sin((f + (i as number) * 30) / 60) * 10}deg)` }} />))}</>);
};
const Phone: React.FC<{ src?: string; from?: number; rate?: number; y?: number; scale?: number; x?: number; children?: React.ReactNode; rot?: number }> = ({ src, from = 0, rate = 1, y = 0, scale = 1, x = 0, children, rot = 0 }) => (
  <div style={{ position: 'absolute', left: 540 - 310, top: 520, width: 620, height: 1290, transform: `translate(${x}px, ${y}px) scale(${scale}) rotate(${rot}deg)`, transformOrigin: '50% 0%',
    borderRadius: 96, background: '#0B0F14', padding: 16, boxShadow: '0 40px 80px -30px rgba(15,31,61,.35)' }}>
    <div style={{ width: '100%', height: '100%', borderRadius: 82, overflow: 'hidden', position: 'relative', background: '#fff' }}>
      {src ? <OffthreadVideo src={staticFile(src)} startFrom={Math.round(from * 30)} playbackRate={rate} muted style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'top' }} /> : null}
      {children}
    </div>
    <div style={{ position: 'absolute', top: 34, left: '50%', width: 150, height: 44, marginLeft: -75, borderRadius: 30, background: '#0B0F14' }} />
  </div>
);
const Ico: React.FC<{ d: string; s?: number; c?: string; w?: number }> = ({ d, s = 40, c = K.ink, w = 1.9 }) => (
  <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>);
const Notif: React.FC<{ ic: string; bg: string; t1: string; t2: string; lang: Lang; now: string; w?: number }> = ({ ic, bg, t1, t2, lang, now, w = 860 }) => (
  <div style={{ width: w, display: 'flex', gap: 24, alignItems: 'center', background: '#fff', borderRadius: 40, padding: '26px 30px', direction: lang === 'he' ? 'rtl' : 'ltr',
    boxShadow: '0 20px 50px -20px rgba(15,31,61,.35)', border: `1px solid ${K.line}` }}>
    <div style={{ width: 84, height: 84, borderRadius: 24, background: bg, display: 'grid', placeItems: 'center', flex: 'none' }}><Ico d={ic} s={44} /></div>
    <div style={{ flex: 1, minWidth: 0 }}>
      <div style={{ font: `700 38px/1.2 ${F}`, color: K.ink }}>{t1}</div>
      <div style={{ font: `500 32px/1.25 ${F}`, color: K.muted, marginTop: 4 }}>{t2}</div>
    </div>
    <div style={{ font: `500 28px/1 ${F}`, color: K.muted, alignSelf: 'flex-start' }}>{now}</div>
  </div>
);
// La carte (React, même dessin que la vraie) pour la scène des couleurs et la fin
const Card: React.FC<{ color: string; name: string; theme: keyof typeof IC; stamps: number; n?: number; reward: string; label: string; cover?: string; w?: number; lang: Lang }> =
  ({ color, name, theme, stamps, n = 10, reward, label, cover, w = 820, lang }) => {
    const light = ['#C9B26A', '#F5D0D8', '#BFE3D0'].includes(color), ink = light ? K.ink : '#fff';
    return (
      <div style={{ width: w, background: color, color: ink, borderRadius: 54, overflow: 'hidden', boxShadow: '0 40px 80px -30px rgba(15,31,61,.45)', direction: lang === 'he' ? 'rtl' : 'ltr' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 26, padding: '34px 40px 28px' }}>
          <div style={{ width: 96, height: 96, borderRadius: 28, background: '#fff', display: 'grid', placeItems: 'center' }}>
            {theme === 'shop' ? <Img src={staticFile('fid3/hop-logo.png')} style={{ width: 96, height: 96, borderRadius: 28 }} /> : <Ico d={IC[theme]} s={56} c={color} w={2} />}</div>
          <div style={{ flex: 1, font: `700 46px/1.1 ${F}` }}>{name}</div>
          <div style={{ textAlign: lang === 'he' ? 'left' : 'right' }}><div style={{ font: `600 24px/1 ${F}`, letterSpacing: '.08em', opacity: .75 }}>{label}</div>
            <div style={{ font: `600 52px/1.1 ui-monospace, Menlo, monospace`, marginTop: 6, direction: 'ltr' }}>{stamps}/{n}</div></div>
        </div>
        <div style={{ height: 300, overflow: 'hidden', background: 'rgba(0,0,0,.12)' }}>{cover ? <Img src={staticFile(cover)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : null}</div>
        <div style={{ padding: '30px 40px 40px' }}>
          <div style={{ font: `600 26px/1.2 ${F}`, letterSpacing: lang === 'he' ? 0 : '.08em', opacity: .8, textTransform: 'uppercase', marginBottom: 18 }}>{reward}</div>
          <div style={{ display: 'flex', gap: 14, direction: lang === 'he' ? 'rtl' : 'ltr' }}>
            {Array.from({ length: n }, (_, i) => (
              <div key={i} style={{ width: 54, height: 54, borderRadius: 27, display: 'grid', placeItems: 'center', background: i < stamps ? ink : 'transparent',
                border: i < stamps ? 'none' : `3.5px ${i === n - 1 ? 'dashed' : 'solid'} ${ink}`, opacity: i < stamps ? 1 : 0.6 }}>
                {i < stamps ? <Ico d={IC[theme]} s={30} c={color} w={2.4} /> : i === n - 1 ? <Ico d={IC.gift} s={28} c={ink} w={2} /> : null}</div>))}
          </div>
        </div>
      </div>
    );
  };
const Scene: React.FC<{ id: string; children: React.ReactNode }> = ({ id, children }) => { const s = sc(id); return <Sequence from={s.from} durationInFrames={s.dur}>{children}</Sequence>; };
// Transition : chaque scène entre en glissant et en fondu (pas de coupe sèche)
const Enter: React.FC<{ children: React.ReactNode; dur: number }> = ({ children, dur }) => {
  const f = useCurrentFrame();
  const o = interpolate(f, [0, 8, dur - 6, dur], [0, 1, 1, 0], clamp), y = interpolate(f, [0, 12], [40, 0], { ...clamp, easing: ease });
  return <AbsoluteFill style={{ opacity: o, transform: `translateY(${y}px)` }}>{children}</AbsoluteFill>;
};

// ---------- Scènes ----------
const Hook: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  const fall = interpolate(f, [70, 100], [0, 1], { ...clamp, easing: Easing.in(Easing.cubic) });
  return (<AbsoluteFill>
    <div style={{ position: 'absolute', left: 190, top: 720, width: 700, height: 420, borderRadius: 34, background: '#F4E9D8', border: '3px solid #E3D3BA',
      transform: `translateY(${fall * 900}px) rotate(${-6 + fall * 40}deg)`, opacity: 1 - fall * 0.6 }}>
      <div style={{ font: `700 46px/1 ${F}`, color: '#8A6A44', padding: '40px 46px 0' }}>{lang === 'he' ? 'כרטיס מועדון' : 'Carte de fidélité'}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 22, padding: '40px 46px' }}>{Array.from({ length: 10 }, (_, i) => (
        <div key={i} style={{ width: 92, height: 92, borderRadius: 46, border: '3px dashed #C9B08C', background: i < 3 ? '#E8590C22' : 'transparent' }} />))}</div>
    </div>
    {s.lost.map((w, i) => { const k = pop(f, 18 + i * 16, fps, { damping: 10, stiffness: 220, mass: 0.6 });
      return <div key={i} style={{ position: 'absolute', left: 0, right: 0, top: 260 + i * 140, textAlign: 'center', font: `800 ${120}px/1 ${F}`, letterSpacing: lang === 'he' ? 0 : '-0.03em',
        color: i === 2 ? K.act : K.ink, opacity: Math.min(1, k * 1.5), transform: `scale(${1.6 - 0.6 * k}) rotate(${(1 - k) * (i % 2 ? 8 : -8)}deg)` }}>{w}</div>; })}
  </AbsoluteFill>);
};
const LockPhone: React.FC<{ children?: React.ReactNode; y?: number; scale?: number }> = ({ children, y = 0, scale = 1 }) => (
  <Phone y={y} scale={scale}>
    <AbsoluteFill><Img src={staticFile(LILA.cover)} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(14px) brightness(.72)', transform: 'scale(1.15)' }} /></AbsoluteFill>
    <div style={{ position: 'absolute', top: 120, left: 0, right: 0, textAlign: 'center', color: '#fff' }}>
      <div style={{ font: `500 34px/1 ${F}`, opacity: .85 }}>{'09:41'}</div><div style={{ font: `700 150px/1 ${F}`, marginTop: 8, letterSpacing: '-0.03em' }}>9:41</div></div>
    {children}
  </Phone>
);
const PhoneIn: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame();
  const y = interpolate(f, [0, 26], [900, 120], { ...clamp, easing: ease });
  return (<AbsoluteFill><Title lines={s.ifq} lang={lang} hl={1} size={90} /><LockPhone y={y} /></AbsoluteFill>);
};
const Scan: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  const standIn = pop(f, 0, fps), standOut = interpolate(f, [44, 60], [0, 1], { ...clamp, easing: ease });
  const phoneY = interpolate(f, [0, 40, 60], [1000, 380, 120], { ...clamp, easing: ease }), phoneRot = interpolate(f, [0, 40, 60], [-14, -8, 0], clamp);
  const flash = interpolate(f, [38, 44, 56], [0, 1, 0], clamp);
  return (<AbsoluteFill>
    <Title lines={[f < sc('scan').cues[1] ? s.scan : s.opens]} lang={lang} size={100} top={190} at={f < sc('scan').cues[1] ? 0 : sc('scan').cues[1]} />
    <div style={{ position: 'absolute', left: 300, top: 640, width: 480, transform: `translateY(${(1 - standIn) * 600 + standOut * 400}px) scale(${1 - standOut * 0.3})`, opacity: 1 - standOut,
      background: '#fff', border: `2px solid ${K.line}`, borderRadius: 40, padding: '40px 40px 34px', textAlign: 'center', boxShadow: '0 30px 60px -30px rgba(15,31,61,.3)' }}>
      <div style={{ font: `800 46px/1 ${F}`, color: K.ink }}>{s.counter}</div>
      <div style={{ margin: '28px auto', width: 300, height: 300, display: 'grid', gridTemplateColumns: 'repeat(9,1fr)', gap: 4 }}>{Array.from({ length: 81 }, (_, i) => (
        <div key={i} style={{ background: ((i * 37 + (i % 7) * 11) % 5 < 2 || [0, 1, 2, 9, 11, 18, 19, 20, 6, 7, 8, 15, 17, 24, 25, 26, 54, 55, 56, 63, 65, 72, 73, 74].includes(i)) ? K.ink : 'transparent', borderRadius: 4 }} />))}</div>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}><Ico d={IC.check} s={36} c={K.navy} w={2.6} /><span style={{ font: `600 32px/36px ${F}`, color: K.muted }}>20 s</span></div>
    </div>
    <Phone src={`fid3/open-${lang}.mp4`} from={0.4} rate={sc('scan').rate} y={phoneY} rot={phoneRot} />
    <AbsoluteFill style={{ background: '#fff', opacity: flash * 0.6, pointerEvents: 'none' }} />
    <IrisPulse f={f} at={sc('scan').dur - 30} cx={LOGO.x} cy={LOGO.y} r={LOGO.r} />
  </AbsoluteFill>);
};
const ClipScene: React.FC<{ lines: string[]; lang: Lang; src: string; from: number; rate?: number; hl?: number; chip?: string; children?: React.ReactNode; still?: boolean }> = ({ lines, lang, src, from, rate = 1, hl = 1, chip, children, still }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  const k = pop(f, 4, fps), ck = pop(f, 30, fps);
  return (<AbsoluteFill>
    <Title lines={lines} lang={lang} hl={hl} size={88} top={150} />
    <Phone src={src} from={from} rate={rate} y={still ? 130 : (1 - k) * 700 + 130} />
    {chip ? <div style={{ position: 'absolute', top: 470, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}><div style={{ background: K.green, color: '#1E5B3A', font: `700 34px/1 ${F}`,
      padding: '16px 28px', borderRadius: 999, opacity: ck, transform: `scale(${0.8 + 0.2 * ck})`, display: 'flex', gap: 12, alignItems: 'center' }}><Ico d={IC.check} s={30} c="#1E5B3A" w={2.6} />{chip}</div></div> : null}
    {children}
  </AbsoluteFill>);
};
const LOGO = { x: 344, y: 893, y2: 1010, r: 72 };   // centre du logo rond de la page du commerce dans le téléphone (scène « scan »)
const JoinIris: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame();
  return <IrisIn f={f} cx={LOGO.x} cy={LOGO.y} cy2={LOGO.y2} r0={LOGO.r}><AbsoluteFill style={{ background: '#fff' }}><Deco />
    <ClipScene lines={s.card20} lang={lang} src={`fid3/join-${lang}.mp4`} from={0.5} rate={sc('join').rate} chip={s.noapp} still /></AbsoluteFill></IrisIn>;
};
// picker-carousel-feature-cycle : sélecteur vertical, la pastille reste fixe, les prestations défilent et s'arrêtent dessus
const Picker: React.FC<{ f: number; items: string[]; lang: Lang; top: number }> = ({ f, items, lang, top }) => {
  const rowH = 96, N = items.length, steps = N - 1, T0 = 4, stepLen = 12;
  const st = Math.min(steps, Math.max(0, Math.floor((f - T0) / stepLen))), loc = Math.max(0, f - T0 - st * stepLen), hold = 4;
  const q = (x: number) => 1 - Math.pow(1 - x, 5), move = st >= steps ? 0 : q(Math.min(1, loc / (stepLen - hold)));
  const pos = Math.min(steps, st + move);
  return (<div style={{ position: 'absolute', left: 120, right: 120, top, height: rowH * 5, overflow: 'hidden' }}>
    <div style={{ position: 'absolute', left: 0, right: 0, top: rowH * 2, height: rowH, borderRadius: 999, background: '#fff', border: `2px solid ${K.ink}` }} />
    <div style={{ position: 'absolute', left: 0, right: 0, top: 0, transform: `translateY(${rowH * 2 - pos * rowH}px)` }}>
      {items.map((t, i) => { const d = Math.abs(i - pos), op = d <= 1 ? 1 - 0.45 * d : Math.max(0, 0.55 - 0.37 * (d - 1));
        return <div key={i} style={{ height: rowH, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 18, opacity: op, direction: lang === 'he' ? 'rtl' : 'ltr',
          font: `${d < 0.5 ? 800 : 600} ${46 - Math.min(1, d / 2) * 10}px/1 ${F}`, color: d < 0.5 ? K.ink : d < 1.5 ? K.muted : '#B9B9BE' }}>
          <span style={{ opacity: Math.max(0, 1 - d * 1.6) }}><Ico d={IC.beauty} s={40} c={LILA.col} w={2} /></span>{t}</div>; })}
    </div></div>);
};
const BookRdv: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), out = ramp(f, 62, 14, EASE.smooth), ph = pop(f, 64, fps);
  return (<AbsoluteFill>
    <Title lines={s.rdv} lang={lang} hl={1} size={88} top={150} />
    <div style={{ opacity: 1 - out, transform: `translateY(${-out * 80}px)` }}><Picker f={f} items={s.svcs} lang={lang} top={720} /></div>
    {f >= 60 ? <Sequence from={60}><Phone src={`fid3/bookrdv-${lang}.mp4`} from={sc('bookrdv').clipFrom} rate={sc('bookrdv').rate * 1.25} y={(1 - ph) * 700 + 130} /></Sequence> : null}
  </AbsoluteFill>);
};
const Stamp: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), nk = pop(f, Math.round(sc('stamp').dur * 0.6), fps);
  return (<ClipScene lines={s.stamp} lang={lang} src={`fid3/stamp-${lang}.mp4`} from={sc('stamp').clipFrom} rate={sc('stamp').rate}>
    <div style={{ position: 'absolute', top: 640, left: 110, transform: `translateY(${(1 - nk) * -260}px)`, opacity: nk }}>
      <Notif ic={IC.stamp} bg={K.green} t1={(lang === 'he' ? LILA.he : LILA.fr) + ' · ' + s.newStamp} t2={s.newStampS} lang={lang} now={s.now} /></div>
  </ClipScene>);
};
const MenuWifi: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), k = pop(f, 4, fps), sw = Math.round(sc('menuwifi').dur / 2);
  return (<AbsoluteFill>
    <Title lines={[f < sw ? s.menuwifi[0] : s.menuwifi[1]]} lang={lang} size={110} top={200} at={f < sw ? 0 : sw} />
    <Sequence durationInFrames={sw}><Phone src={`fid3/menu-${lang}.mp4`} from={1.4} y={(1 - k) * 700 + 130} /></Sequence>
    <Sequence from={sw}><Phone src={`fid3/wifi-${lang}.mp4`} from={1.4} y={130} /></Sequence>
  </AbsoluteFill>);
};
const Auto: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  const ics = [[IC.star, K.yellow], [IC.cake, K.pink], [IC.back, K.blue], [IC.pin, K.green]];
  return (<AbsoluteFill>
    <Title lines={s.auto} lang={lang} hl={1} size={88} top={150} />
    <LockPhone y={130} />
    {s.n.map(([a, b], i) => { const cu = sc('auto').cues, at = cu[i], k = pop(f, at, fps), slot = cu.filter(c => f >= c).length - 1 - i;
      return <div key={i} style={{ position: 'absolute', left: 110, top: 1080 - slot * 160, opacity: k * (slot > 2 ? 0 : 1 - slot * 0.18), transform: `translateY(${(1 - k) * 120}px) scale(${1 - slot * 0.04})`,
        transition: 'none' }}><Notif ic={ics[i][0]} bg={ics[i][1]} t1={a} t2={b} lang={lang} now={s.now} /></div>; })}
  </AbsoluteFill>);
};
const Promo: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  return (<AbsoluteFill>
    <Title lines={s.promo} lang={lang} hl={1} size={88} top={170} />
    <div style={{ position: 'absolute', top: 560, left: 90, right: 90, display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 36 }}>
      {Array.from({ length: 9 }, (_, i) => { const on = pop(f, 24 + i * 4, fps);
        return <div key={i} style={{ height: 380, borderRadius: 44, background: '#0B0F14', padding: 8 }}><div style={{ height: '100%', borderRadius: 38, background: on > 0.5 ? K.navy : '#1A1F27', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', left: 12, right: 12, top: 40, background: '#fff', borderRadius: 18, padding: '14px 14px', opacity: on, transform: `translateY(${(1 - on) * -40}px)`,
            font: `700 22px/1.2 ${F}`, color: K.ink, direction: lang === 'he' ? 'rtl' : 'ltr' }}>{lang === 'he' ? LILA.he : LILA.fr}<div style={{ font: `500 19px/1.25 ${F}`, color: K.muted, marginTop: 4 }}>{s.promoMsg}</div></div></div></div>; })}
    </div>
  </AbsoluteFill>);
};
const Socials: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), k = pop(f, Math.round(sc('socials').dur * 0.45), fps);
  return (<ClipScene lines={s.insta} lang={lang} src={`fid3/socials-${lang}.mp4`} from={1.2} rate={sc('socials').rate}>
    <div style={{ position: 'absolute', top: 1440, left: 0, right: 0, display: 'flex', justifyContent: 'center', opacity: k, transform: `scale(${0.6 + 0.4 * k})` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, background: '#fff', borderRadius: 999, padding: '18px 34px 18px 20px', boxShadow: '0 20px 50px -20px rgba(15,31,61,.4)', border: `1px solid ${K.line}` }}>
        <svg width="64" height="64" viewBox="0 0 24 24"><defs><linearGradient id="ig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#FEDA75" /><stop offset=".35" stopColor="#FA7E1E" /><stop offset=".6" stopColor="#D62976" /><stop offset="1" stopColor="#4F5BD5" /></linearGradient></defs>
          <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig)" /><rect x="6.5" y="6.5" width="11" height="11" rx="5.5" fill="none" stroke="#fff" strokeWidth="1.8" /><circle cx="17" cy="7" r="1.1" fill="#fff" /></svg>
        <span style={{ font: `700 42px/1 ${F}`, color: K.ink }}>@studio.lila</span></div></div>
  </ClipScene>);
};
// La carte dans Google Wallet (même rendu que la vraie : couleur, logo, tampons, image avec la photo et les ronds, QR)
const Wallet: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), he = lang === 'he';
  const ph = 1, card = pop(f, 30, fps, { damping: 15, stiffness: 120, mass: 0.8 }), toast = pop(f, 54, fps), lit = ramp(f, 16, 18, EASE.smooth);
  return (<AbsoluteFill>
    <Title lines={s.wallet} lang={lang} hl={1} size={92} top={160} />
    <Phone y={(1 - ph) * 700 + 130}>
      <AbsoluteFill style={{ background: '#F1F3F4' }}>
        <div style={{ position: 'absolute', top: 92, left: 40, right: 40, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}><svg width="46" height="46" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="5" rx="2" fill="#4285F4" /><rect x="3" y="8" width="18" height="5" rx="2" fill="#EA4335" /><rect x="3" y="12" width="18" height="5" rx="2" fill="#FBBC04" /><rect x="3" y="15" width="18" height="5" rx="2" fill="#34A853" /></svg>
            <span style={{ font: `500 40px/1 ${F}`, color: '#202124' }}>Wallet</span></div>
          <div style={{ width: 56, height: 56, borderRadius: 28, background: '#5E35B1', color: '#fff', display: 'grid', placeItems: 'center', font: `600 28px/1 ${F}` }}>{he ? 'נ' : 'L'}</div></div>
        <div style={{ position: 'absolute', top: 210, left: 30, right: 30, borderRadius: 40, overflow: 'hidden', background: LILA.col, color: '#fff', transform: `translateY(${(1 - card) * 900}px)`,
          boxShadow: '0 30px 60px -30px rgba(0,0,0,.5)', direction: he ? 'rtl' : 'ltr' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, padding: '30px 32px 10px' }}><div style={{ width: 70, height: 70, borderRadius: 35, background: '#fff', display: 'grid', placeItems: 'center' }}><Ico d={IC.beauty} s={40} c={LILA.col} w={2} /></div>
            <span style={{ font: `500 34px/1 ${F}` }}>{he ? LILA.he : LILA.fr}</span></div>
          <div style={{ font: `500 44px/1.2 ${F}`, padding: '6px 32px 20px' }}>{s.prog}</div>
          <div style={{ display: 'flex', gap: 60, padding: '0 32px 26px' }}>
            <div><div style={{ font: `500 24px/1 ${F}`, color: '#C9D2E3' }}>{s.stamps.charAt(0) + s.stamps.slice(1).toLowerCase()}</div><div style={{ font: `500 40px/1.3 ${F}`, direction: 'ltr' }}>1 / 8</div></div>
            <div><div style={{ font: `500 24px/1 ${F}`, color: '#C9D2E3' }}>{s.gifts}</div><div style={{ font: `500 40px/1.3 ${F}` }}>0</div></div></div>
          <div style={{ padding: '0 0 0' }}><div style={{ margin: '0 32px 28px', background: '#fff', borderRadius: 24, padding: 22, display: 'grid', placeItems: 'center' }}>
            <Img src={staticFile('fid3/qr.png')} style={{ width: 240, height: 240 }} /></div></div>
          <Img src={staticFile('fid3/wallet-hero.png')} style={{ width: '100%', display: 'block' }} />
        </div>
        <div style={{ position: 'absolute', bottom: 70, left: 40, right: 40, background: '#323232', color: '#fff', borderRadius: 18, padding: '26px 30px', font: `500 32px/1 ${F}`,
          display: 'flex', alignItems: 'center', gap: 16, opacity: toast, transform: `translateY(${(1 - toast) * 60}px)`, direction: he ? 'rtl' : 'ltr' }}><Ico d={IC.check} s={36} c="#8BE36A" w={2.6} />{s.added}</div>
        <AbsoluteFill style={{ background: '#05080D', opacity: 1 - lit }} />
      </AbsoluteFill>
    </Phone>
    <NeonFrame f={f} x={214} y={634} w={652} h={1322} r={110} />
  </AbsoluteFill>);
};
// Pour tous les commerces : 8 cartes de vrais métiers (photo, couleurs, cadeau) qui apparaissent une à une
const MiniCard: React.FC<{ t: [string, keyof typeof IC, string, string, string]; lang: Lang; stamps: number }> = ({ t, lang, stamps }) => {
  const [name, ic, col, gift, img] = t;
  return (<div style={{ width: 440, borderRadius: 32, overflow: 'hidden', background: col, color: '#fff', boxShadow: '0 24px 50px -24px rgba(15,31,61,.5)', direction: lang === 'he' ? 'rtl' : 'ltr' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '18px 20px 14px' }}><div style={{ width: 52, height: 52, borderRadius: 16, background: '#fff', display: 'grid', placeItems: 'center' }}><Ico d={IC[ic]} s={32} c={col} w={2} /></div>
      <div style={{ flex: 1, font: `700 30px/1.1 ${F}` }}>{name}</div><div style={{ font: `600 28px/1 ui-monospace, Menlo, monospace`, direction: 'ltr' }}>{stamps}/8</div></div>
    <div style={{ height: 150 }}><Img src={staticFile('fid3/' + img)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
    <div style={{ padding: '14px 20px 18px' }}><div style={{ font: `700 21px/1.2 ${F}`, letterSpacing: lang === 'he' ? 0 : '.06em', textTransform: 'uppercase', opacity: .85, marginBottom: 10 }}>{gift}</div>
      <div style={{ display: 'flex', gap: 8 }}>{Array.from({ length: 8 }, (_, i) => <div key={i} style={{ width: 30, height: 30, borderRadius: 15, background: i < stamps ? '#fff' : 'transparent',
        border: i < stamps ? 'none' : `2.5px ${i === 7 ? 'dashed' : 'solid'} rgba(255,255,255,.6)`, display: 'grid', placeItems: 'center' }}>{i < stamps ? <Ico d={IC[ic]} s={18} c={col} w={2.4} /> : null}</div>)}</div></div>
  </div>);
};
const Trades: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), dur = sc('trades').dur, front = carouselFront(f, dur, s.T.length), t = s.T[front];
  return (<AbsoluteFill>
    <Title lines={s.trades} lang={lang} hl={1} size={90} top={130} />
    <div style={{ position: 'absolute', inset: 0, transform: 'scale(1.28)', transformOrigin: '540px 900px' }}><Carousel3D f={f} dur={dur} w={440} h={330} radius={760} top={720} cards={s.T.map((x, i) => <MiniCard key={i} t={x} lang={lang} stamps={2 + (i * 3) % 6} />)} /></div>
    <div style={{ position: 'absolute', top: 1330, left: 0, right: 0, textAlign: 'center' }}>
      <div key={front} style={{ display: 'inline-flex', alignItems: 'center', gap: 18, background: t[2], color: '#fff', borderRadius: 999, padding: '20px 40px', font: `800 56px/1 ${F}`,
        direction: lang === 'he' ? 'rtl' : 'ltr' }}><Ico d={IC[t[1]]} s={52} c="#fff" w={2} />{t[0]}</div>
      <div style={{ font: `600 40px/1 ${F}`, color: K.muted, marginTop: 22, direction: lang === 'he' ? 'rtl' : 'ltr' }}>{t[3]}</div></div>
  </AbsoluteFill>);
};
const PCard: React.FC<{ name: string; col: string; ic: keyof typeof IC; img: string; gift: string; st: number; lang: Lang; logo?: boolean }> = ({ name, col, ic, img, gift, st, lang, logo }) => (
  <div style={{ width: '100%', height: '100%', background: col, color: '#fff', display: 'flex', flexDirection: 'column', direction: lang === 'he' ? 'rtl' : 'ltr' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '18px 18px 14px' }}>
      <div style={{ width: 54, height: 54, borderRadius: 16, background: '#fff', display: 'grid', placeItems: 'center', overflow: 'hidden' }}>{logo ? <Img src={staticFile('fid3/hop-logo.png')} style={{ width: 54, height: 54 }} /> : <Ico d={IC[ic]} s={32} c={col} w={2} />}</div>
      <div style={{ font: `700 30px/1.1 ${F}`, flex: 1 }}>{name}</div></div>
    <div style={{ flex: 1, overflow: 'hidden' }}><Img src={staticFile(img)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
    <div style={{ padding: '14px 18px 18px' }}><div style={{ font: `700 20px/1.2 ${F}`, textTransform: 'uppercase', letterSpacing: lang === 'he' ? 0 : '.06em', opacity: .85, marginBottom: 10 }}>{gift}</div>
      <div style={{ display: 'flex', gap: 6 }}>{Array.from({ length: 8 }, (_, i) => <div key={i} style={{ width: 24, height: 24, borderRadius: 12, background: i < st ? '#fff' : 'transparent', border: i < st ? 'none' : '2px solid rgba(255,255,255,.6)' }} />)}</div></div>
  </div>);
const Colors: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), he = lang === 'he';
  const lila: [string, keyof typeof IC, string, string, string] = [he ? LILA.he : LILA.fr, 'beauty', LILA.col, he ? LILA.gift.he : LILA.gift.fr, 'cover-lila.jpg'];
  const nailbar: [string, keyof typeof IC, string, string, string] = ['Nail Bar', 'beauty', '#7C3AED', he ? 'מניקור מתנה' : '1 manucure offerte', 't-nails2.jpg'];
  const list = [s.T[3], s.T[2], s.T[0], s.T[5], lila, s.T[4], s.T[6], s.T[7], nailbar];
  const k2 = pop(f, 120, fps);
  return (<AbsoluteFill>
    <Title lines={s.colors} lang={lang} size={84} top={120} />
    <CardStack f={f} w={330} h={500} cy={1100} spread={86} cards={list.map((t, i) => <PCard key={i} name={t[0]} col={t[2]} ic={t[1]} img={'fid3/' + t[4]} gift={t[3]} st={2 + (i * 3) % 6} lang={lang} logo={false} />)} />
    <div style={{ position: 'absolute', top: 1560, left: 0, right: 0, textAlign: 'center', font: `700 44px/1 ${F}`, color: K.muted, opacity: k2, transform: `translateY(${(1 - k2) * 30}px)` }}>{s.two}</div>
  </AbsoluteFill>);
};
const Regulars: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), cols = [K.blue, K.green, K.pink, K.yellow];
  return (<AbsoluteFill>
    <Title lines={s.regulars} lang={lang} hl={1} size={84} top={170} />
    <div style={{ position: 'absolute', top: 640, left: 110, right: 110, direction: lang === 'he' ? 'rtl' : 'ltr' }}>
      {s.reg.map(([n, st, sub], i) => { const k = pop(f, 10 + i * 7, fps);
        void k; return <div key={i} style={{ marginBottom: 24 }}><Drop f={f} at={8 + i * 6} radius={36}><div style={{ display: 'flex', alignItems: 'center', gap: 28, background: '#fff', border: `1px solid ${K.line}`, borderRadius: 36, padding: '28px 34px' }}>
          <div style={{ width: 92, height: 92, borderRadius: 46, background: cols[i], display: 'grid', placeItems: 'center', font: `800 42px/1 ${F}`, color: K.navy }}>{n.charAt(0)}</div>
          <div style={{ flex: 1 }}><div style={{ font: `700 44px/1.1 ${F}`, color: K.ink }}>{n}</div><div style={{ font: `500 32px/1.2 ${F}`, color: K.muted, marginTop: 4 }}>{sub}</div></div>
          <div style={{ font: `800 50px/1 ${F}`, color: st === '10/10' ? K.act : K.ink, direction: 'ltr' }}>{st}</div></div></Drop></div>; })}
    </div>
  </AbsoluteFill>);
};
// Tout est inclus : grille de toutes les fonctions (patron 29/11 : « mets avis Google… toutes les fonctions »)
const FEATS: Record<Lang, [string, string, string][]> = {
  fr: [['cal', 'Rendez-vous', K.peach], ['table', 'Réserver une table', K.beige], ['g', 'Avis Google', K.yellow], ['users', 'Parrainage', K.violet], ['chart', 'Statistiques', K.blue], ['cake', 'Anniversaires', K.pink], ['back', 'Relance auto', K.sky], ['pin', 'Rappel à 100 m', K.green],
    ['send', 'Message à tous', K.peach], ['menu', 'Menu', K.beige], ['wifi', 'Wi-Fi', K.green], ['box', 'Boîte à idées', K.blue], ['grid', 'Sudoku', K.violet], ['insta', 'Réseaux sociaux', K.pink],
    ['dl', 'Clients en Excel', K.sky], ['lang', 'Français · עברית', K.yellow], ['gw', 'Google Wallet', K.soft], ['aw', 'Apple Wallet', K.soft]],
  he: [['cal', 'קביעת תורים', K.peach], ['table', 'הזמנת שולחן', K.beige], ['g', 'ביקורות בגוגל', K.yellow], ['users', 'חבר מביא חבר', K.violet], ['chart', 'סטטיסטיקות', K.blue], ['cake', 'ימי הולדת', K.pink], ['back', 'תזכורת אוטומטית', K.sky], ['pin', 'תזכורת ב-100 מ׳', K.green],
    ['send', 'הודעה לכולם', K.peach], ['menu', 'תפריט', K.beige], ['wifi', 'Wi-Fi', K.green], ['box', 'תיבת הצעות', K.blue], ['grid', 'סודוקו', K.violet], ['insta', 'רשתות חברתיות', K.pink],
    ['dl', 'לקוחות ב-Excel', K.sky], ['lang', 'עברית · Français', K.yellow], ['gw', 'Google Wallet', K.soft], ['aw', 'Apple Wallet', K.soft]] };
const FIC: Record<string, string> = { cal: 'M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4', table: 'M4 9h16 M6 9v10 M18 9v10 M9 5h6', menu: 'M6 3h12v18H6z M9 7h6 M9 11h6 M9 15h4', wifi: 'M2.5 9a14 14 0 0 1 19 0 M5.5 12.5a9.5 9.5 0 0 1 13 0 M8.7 16a5 5 0 0 1 6.6 0 M12 19.5h.01',
  box: 'M4 7h16v13H4z M3 4h18v3H3z M9.5 11h5', grid: 'M4 4h4v4H4z M10 4h4v4h-4z M16 4h4v4h-4z M4 10h4v4H4z M10 10h4v4h-4z M16 10h4v4h-4z M4 16h4v4H4z M10 16h4v4h-4z M16 16h4v4h-4z',
  dl: 'M12 4v11 M7.5 10.5 12 15l4.5-4.5 M5 20h14', lang: 'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18' };
const FeatIcon: React.FC<{ k: string }> = ({ k }) => {
  if (k === 'g') return <svg width="46" height="46" viewBox="0 0 24 24"><path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" fill="#4285F4" /><path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" fill="#34A853" /><path d="M6.4 14a6 6 0 0 1 0-3.9V7.5H3.1a10 10 0 0 0 0 9z" fill="#FBBC04" /><path d="M12 6c1.5 0 2.8.5 3.8 1.5l2.8-2.8A10 10 0 0 0 3.1 7.5L6.4 10C7.2 7.8 9.4 6 12 6z" fill="#EA4335" /></svg>;
  if (k === 'gw') return <svg width="46" height="46" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="5" rx="2" fill="#4285F4" /><rect x="3" y="8" width="18" height="5" rx="2" fill="#EA4335" /><rect x="3" y="12" width="18" height="5" rx="2" fill="#FBBC04" /><rect x="3" y="15" width="18" height="5" rx="2" fill="#34A853" /></svg>;
  if (k === 'aw') return <svg width="46" height="46" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="3.5" fill="#111" /><rect x="5" y="6.5" width="14" height="3" rx="1" fill="#34C759" /><rect x="5" y="9.5" width="14" height="3" rx="1" fill="#FF9500" /><rect x="5" y="12.5" width="14" height="3" rx="1" fill="#FF2D55" /></svg>;
  if (k === 'insta') return <svg width="46" height="46" viewBox="0 0 24 24"><defs><linearGradient id="ig2" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#FEDA75" /><stop offset=".35" stopColor="#FA7E1E" /><stop offset=".6" stopColor="#D62976" /><stop offset="1" stopColor="#4F5BD5" /></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig2)" /><rect x="6.5" y="6.5" width="11" height="11" rx="5.5" fill="none" stroke="#fff" strokeWidth="1.8" /><circle cx="17" cy="7" r="1.1" fill="#fff" /></svg>;
  return <Ico d={(IC as Record<string, string>)[k] || FIC[k]} s={44} w={k === 'grid' ? 1.6 : 1.9} />;
};
const More: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), dur = sc('more').dur, he = lang === 'he', TUN = 46;
  const up = ramp(f, TUN - 6, 18, EASE.smooth), tun = 1 - ramp(f, TUN, 16, EASE.out);
  return (<AbsoluteFill style={{ background: K.navy }}>
    <div style={{ position: 'absolute', inset: 0, opacity: tun }}><FlyingWords f={f} dur={dur} words={FEATS[lang].map(x => x[1]).concat(FEATS[lang].map(x => x[1]))} font={F} rtl={he} /></div>
    <div style={{ position: 'absolute', left: 0, right: 0, top: 880 - up * 750, textAlign: 'center', font: `800 ${130 - up * 34}px/1 ${F}`, color: '#fff', letterSpacing: he ? 0 : '-0.03em',
      opacity: ramp(f, 2, 10, EASE.out) }}>{he ? 'הכול כלול.' : 'Tout est inclus.'}</div>
    <div style={{ position: 'absolute', top: 300, left: 60, right: 60, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '24px 26px', direction: he ? 'rtl' : 'ltr' }}>
      {FEATS[lang].map(([k, label, bg], i) => (
        <Drop key={i} f={f} at={TUN + 16 + Math.floor(i / 2) * 4 + (i % 2) * 2} hmax={100} radius={32}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, background: '#fff', borderRadius: 32, padding: '28px 24px' }}>
            <div style={{ width: 78, height: 78, borderRadius: 22, background: bg, display: 'grid', placeItems: 'center', flex: 'none' }}><FeatIcon k={k} /></div>
            <span style={{ font: `700 38px/1.15 ${F}`, color: K.ink }}>{label}</span></div></Drop>))}
    </div>
  </AbsoluteFill>);
};
// Fin (refaite, patron 29/11 : « la carte à la fin peut être beaucoup plus belle ») : grande carte HOP! en 3D douce avec reflet,
// les tampons se remplissent un par un, le cadeau s'allume (étincelles), puis « 1er mois offert », Google / Apple Wallet et l'adresse.
const EndCard: React.FC<{ f: number; lang: Lang; s: typeof STR.fr }> = ({ f, lang, s }) => {
  const { fps } = useVideoConfig();
  const n = 8, filled = Math.max(0, Math.min(n - 1, Math.floor((f - 34) / 6) + 1)), gift = pop(f, 34 + 7 * 6 + 6, fps, { damping: 9, stiffness: 180, mass: 0.6 });
  const shine = interpolate(f, [20, 70], [-60, 160], clamp), shine2 = interpolate(f, [110, 150], [-60, 160], clamp);
  const navy = K.navy, he = lang === 'he';
  return (
    <div style={{ width: 860, borderRadius: 60, overflow: 'hidden', background: LILA.col, color: '#fff', position: 'relative', direction: he ? 'rtl' : 'ltr',
      boxShadow: '0 70px 120px -40px rgba(15,31,61,.55), 0 0 0 1px rgba(255,255,255,.06) inset' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 28, padding: '38px 44px 30px' }}>
        <div style={{ width: 104, height: 104, borderRadius: 30, background: '#fff', display: 'grid', placeItems: 'center' }}><Ico d={IC.beauty} s={60} c={LILA.col} w={2} /></div>
        <div style={{ flex: 1 }}><div style={{ font: `800 54px/1 ${F}` }}>{he ? LILA.he : LILA.fr}</div><div style={{ font: `500 28px/1.2 ${F}`, color: '#B9C4D8', marginTop: 8 }}>{he ? 'כרטיס מועדון' : 'Carte de fidélité'}</div></div>
        <div style={{ textAlign: he ? 'left' : 'right' }}><div style={{ font: `600 24px/1 ${F}`, letterSpacing: '.1em', color: '#B9C4D8' }}>{s.stamps}</div>
          <div style={{ font: `600 60px/1.1 ui-monospace, Menlo, monospace`, marginTop: 6, direction: 'ltr' }}>{Math.min(n, filled + (gift > 0.5 ? 1 : 0))}/{n}</div></div>
      </div>
      <div style={{ height: 330, overflow: 'hidden', position: 'relative' }}><Img src={staticFile(LILA.cover)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${1.08 - f * 0.0005})` }} /></div>
      <div style={{ padding: '32px 44px 44px' }}>
        <div style={{ font: `700 28px/1.2 ${F}`, letterSpacing: he ? 0 : '.08em', color: '#DCE3EF', textTransform: 'uppercase', marginBottom: 22 }}>{he ? LILA.gift.he + ' · 8 חותמות' : LILA.gift.fr + ' · 8 tampons'}</div>
        <div style={{ display: 'flex', gap: 16 }}>
          {Array.from({ length: n }, (_, i) => {
            const last = i === n - 1, on = last ? gift : (i < filled ? pop(f, 34 + i * 5, fps, { damping: 10, stiffness: 220, mass: 0.5 }) : 0);
            return <div key={i} style={{ width: 62, height: 62, borderRadius: 31, position: 'relative', display: 'grid', placeItems: 'center',
              border: on > 0.05 ? 'none' : `3.5px ${last ? 'dashed' : 'solid'} rgba(255,255,255,.55)` }}>
              <div style={{ position: 'absolute', inset: 0, borderRadius: 31, background: last ? '#FFC542' : '#fff', transform: `scale(${on})` }} />
              <div style={{ position: 'relative', transform: `scale(${last ? 0.7 + 0.3 * Math.max(on, 0.001) : on})` }}><Ico d={last ? IC.gift : IC.beauty} s={34} c={last ? LILA.col : LILA.col} w={2.4} /></div>
              {last && gift > 0.05 ? Array.from({ length: 10 }, (_, j) => { const a = (j / 10) * Math.PI * 2, d = 30 + gift * 70, o = Math.max(0, 1 - (f - 85) / 30);
                return <div key={j} style={{ position: 'absolute', left: 31 + Math.cos(a) * d - 5, top: 31 + Math.sin(a) * d - 5, width: 10, height: 10, borderRadius: 5,
                  background: ['#FFC542', '#fff', K.act][j % 3], opacity: o }} />; }) : null}
            </div>;
          })}
        </div>
      </div>
      {[shine, shine2].map((x, j) => <div key={j} style={{ position: 'absolute', top: -200, bottom: -200, left: `${x}%`, width: 140, transform: 'rotate(18deg)',
        background: 'linear-gradient(90deg, rgba(255,255,255,0), rgba(255,255,255,.22), rgba(255,255,255,0))', pointerEvents: 'none' }} />)}
    </div>
  );
};
const WalletBadge: React.FC<{ apple?: boolean }> = ({ apple }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 16, background: '#000', color: '#fff', borderRadius: 22, padding: '18px 28px', font: `600 32px/1 ${F}` }}>
    <svg width="44" height="44" viewBox="0 0 24 24">{apple
      ? <><rect x="3" y="4" width="18" height="16" rx="3.5" fill="#fff" /><rect x="5" y="6.5" width="14" height="3" rx="1" fill="#34C759" /><rect x="5" y="9.5" width="14" height="3" rx="1" fill="#FF9500" /><rect x="5" y="12.5" width="14" height="3" rx="1" fill="#FF2D55" /></>
      : <><rect x="3" y="4" width="18" height="5" rx="2" fill="#4285F4" /><rect x="3" y="8" width="18" height="5" rx="2" fill="#EA4335" /><rect x="3" y="12" width="18" height="5" rx="2" fill="#FBBC04" /><rect x="3" y="15" width="18" height="5" rx="2" fill="#34A853" /></>}</svg>
    {apple ? 'Apple Wallet' : 'Google Wallet'}</div>
);
const End: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), dur = sc('end').dur;
  const k = pop(f, 4, fps, { damping: 15, stiffness: 90, mass: 1 }), u = pop(f, 105, fps), w = pop(f, 120, fps);
  const ry = Math.sin(f / 26) * 7 * k, rx = Math.cos(f / 32) * 3;
  const out = interpolate(f, [dur - 14, dur], [1, 0], clamp);
  return (<AbsoluteFill style={{ background: '#F6F7FA', opacity: out }}>
    {[[K.blue, -140, 380, 620], [K.pink, 640, 1250, 560], [K.yellow, 700, 120, 380], [K.green, -120, 1500, 420]].map(([c, x, y, d], i) =>
      <div key={i} style={{ position: 'absolute', left: x as number, top: (y as number) + Math.sin((f + i * 30) / 40) * 18, width: d as number, height: d as number, borderRadius: '50%', background: c as string }} />)}
    <Title lines={s.end} lang={lang} size={86} top={150} hl={1} />
    <div style={{ position: 'absolute', top: 650, left: 110, perspective: 1600 }}>
      <div style={{ transform: `translateY(${(1 - k) * 700}px) rotateY(${ry}deg) rotateX(${rx}deg) rotateZ(${(1 - k) * -10}deg)`, transformStyle: 'preserve-3d' }}><EndCard f={f} lang={lang} s={s} /></div></div>
    <div style={{ position: 'absolute', top: 1500, left: 0, right: 0, display: 'flex', justifyContent: 'center', gap: 22, opacity: w, transform: `translateY(${(1 - w) * 30}px)` }}>
      <WalletBadge /><WalletBadge apple /></div>
    <div style={{ position: 'absolute', top: 1640, left: 0, right: 0, textAlign: 'center', opacity: u, transform: `scale(${0.85 + 0.15 * u})` }}>
      <div style={{ display: 'inline-block', background: K.act, color: '#fff', font: `800 50px/1 ${F}`, padding: '28px 54px', borderRadius: 999 }}>{s.offer}</div>
      <div style={{ font: `600 36px/1 ${F}`, color: K.muted, marginTop: 26 }}>carte-fidelite-wallet.vercel.app</div></div>
  </AbsoluteFill>);
};

export const Fidelite3: React.FC<{ lang?: Lang; audio?: boolean }> = ({ lang = 'fr', audio = true }) => {
  const s = STR[lang];
  const E = (id: string, el: React.ReactNode) => <Scene id={id}><Enter dur={sc(id).dur}>{el}</Enter></Scene>;
  return (
    <AbsoluteFill style={{ background: '#fff', fontFamily: F }}>
      <Deco />
      {E('hook', <Hook s={s} lang={lang} />)}
      {E('phone', <PhoneIn s={s} lang={lang} />)}
      {E('scan', <Scan s={s} lang={lang} />)}
      <Scene id="join"><JoinIris s={s} lang={lang} /></Scene>
      {E('wallet', <Wallet s={s} lang={lang} />)}
      {E('stamp', <Stamp s={s} lang={lang} />)}
      {E('menuwifi', <MenuWifi s={s} lang={lang} />)}
      {E('ideas', <ClipScene lines={s.ideas} lang={lang} src={`fid3/ideas-${lang}.mp4`} from={1.4} rate={sc('ideas').rate} />)}
      {E('sudoku', <ClipScene lines={s.sudoku} lang={lang} src={`fid3/sudoku-${lang}.mp4`} from={1.4} rate={sc('sudoku').rate} />)}
      {E('bookrdv', <BookRdv s={s} lang={lang} />)}
      {E('booktable', <ClipScene lines={s.table} lang={lang} src={`fid3/booktable-${lang}.mp4`} from={sc('booktable').clipFrom} rate={sc('booktable').rate} />)}
      {E('auto', <Auto s={s} lang={lang} />)}
      {E('promo', <Promo s={s} lang={lang} />)}
      {E('socials', <Socials s={s} lang={lang} />)}
      {E('trades', <Trades s={s} lang={lang} />)}
      {E('colors', <Colors s={s} lang={lang} />)}
      {E('regulars', <Regulars s={s} lang={lang} />)}
      {E('more', <More s={s} lang={lang} />)}
      {E('end', <End s={s} lang={lang} />)}
      {audio ? <Audio src={staticFile(`fid3-mix-${lang}.wav`)} /> : null}
    </AbsoluteFill>
  );
};
