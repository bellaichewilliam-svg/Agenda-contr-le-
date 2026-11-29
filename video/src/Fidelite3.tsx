// « Carte de fidélité » v3 (29/11/2026) : refaite de zéro au nouveau design (blanc, épuré, carrés pastel, bleu nuit),
// avec les VRAIS écrans de la carte fidélité filmés (public/fid3/*.mp4) dans un téléphone, et les mêmes voix (Gemini, Sulafat).
// Une version par commerce (patron, 29/11) : brand = lila (onglerie Studio Lila) | resto (Trattoria) | barber (Barber Shop).
// Minutage commun avec le mixage : src/fid3-<marque>.json. Son : public/fid3-mix-<marque>-<fr|he>.wav (scripts/fid3_mix.py).
// Fluidité : clips filmés convertis en 60 i/s (interpolation), lus à vitesse douce, fondus enchaînés entre les scènes.
import React from 'react';
import { AbsoluteFill, Audio, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing } from 'remotion';
import '@fontsource/heebo/500.css';
import '@fontsource/heebo/700.css';
import '@fontsource/heebo/800.css';
import TL from './fid3-lila.json';
import TR from './fid3-resto.json';
import TB from './fid3-barber.json';
import { CardStack, Carousel3D, carouselFront, FlyingWords, Drop, NeonFrame, ramp, EASE } from './fid3fx';

type Brand = 'lila' | 'resto' | 'barber';
type Lang = 'fr' | 'he';
type Sc = { id: string; from: number; dur: number; cues: number[]; rate?: number; clipFrom?: number; words?: number[] };
type TLine = { frames: number; ov: number; scenes: Sc[] };
const TIMES: Record<Brand, TLine> = { lila: TL as TLine, resto: TR as TLine, barber: TB as TLine };
export const fid3Frames = (b: Brand) => TIMES[b].frames;
export const FID3_FRAMES = TIMES.lila.frames;
const F = '"Heebo", "Rubik", sans-serif';
type BrandCfg = { col: string; fr: string; he: string; ic: 'beauty' | 'pizza' | 'barber'; cover: string; gift: { fr: string; he: string }; n: number; insta: string;
  kind: 'rdv' | 'table'; trade: number; notif?: Record<Lang, [string, string][]>; pick: { fr: string[]; he: string[] }; tag: { fr: string; he: string } };
const BRANDS: Record<Brand, BrandCfg> = {
  lila: { col: '#B4467A', fr: 'Studio Lila', he: 'סטודיו לילה', ic: 'beauty', cover: 'fid3/cover-lila.jpg', gift: { fr: 'Une pose semi-permanent offerte', he: 'לק ג׳ל מתנה' }, n: 8,
    insta: 'studio.lila', kind: 'rdv', trade: 1,
    notif: { fr: [['Joyeux anniversaire\u00a0!', 'Un nail art offert aujourd\'hui'], ['Déjà 3 semaines…', 'Remplissage\u00a0? Réservez en 1\u00a0clic']], he: [['יום הולדת שמח!', 'נייל ארט מתנה היום'], ['כבר 3 שבועות…', 'הגיע הזמן למילוי? תור בלחיצה']] }, tag: { fr: 'Ongles, pieds et nail art', he: 'ציפורניים, פדיקור ועיצוב' },
    pick: { fr: ['Pédicure + semi', 'Remplissage', 'Extensions gel', 'Pose gel', 'Vernis semi-permanent'], he: ['פדיקור + לק ג׳ל', 'מילוי', 'הארכות ג׳ל', 'ג׳ל על ציפורן טבעית', 'לק ג׳ל'] } },
  resto: { col: '#C8432F', fr: 'Trattoria', he: 'טרטוריה', ic: 'pizza', cover: 'fid3/cover-resto.jpg', gift: { fr: 'Une pizza offerte', he: 'פיצה מתנה' }, n: 10,
    insta: 'trattoria.netanya', kind: 'table', trade: 2, tag: { fr: 'Pizzas au feu de bois', he: 'פיצות בתנור עצים' },
    pick: { fr: ['1 personne', '2 personnes', '3 personnes', '4 personnes'], he: ['אדם 1', '2 אנשים', '3 אנשים', '4 אנשים'] } },
  barber: { col: '#1F2937', fr: 'Barber Shop', he: 'ברבר שופ', ic: 'barber', cover: 'fid3/cover-barber.jpg', gift: { fr: 'Une coupe offerte', he: 'תספורת מתנה' }, n: 8,
    insta: 'barber.shop', kind: 'rdv', trade: 0,
    notif: { fr: [['Joyeux anniversaire\u00a0!', 'La barbe offerte aujourd\'hui'], ['Déjà 4 semaines…', 'Une coupe\u00a0? Réservez en 1\u00a0clic']], he: [['יום הולדת שמח!', 'עיצוב זקן מתנה היום'], ['כבר 4 שבועות…', 'הגיע הזמן לתספורת? תור בלחיצה']] }, tag: { fr: 'Coupe, barbe, et un café offert', he: 'תספורת, זקן, וקפה עלינו' },
    pick: { fr: ['Coupe enfant', 'Barbe', 'Coupe + barbe', 'Coupe homme'], he: ['תספורת ילד', 'זקן', 'תספורת + זקן', 'תספורת גבר'] } },
};
// marque et minutage de la composition en cours (fixés au début du rendu de <Fidelite3>, avant les scènes)
let BRAND: Brand = 'lila';
let T: TLine = TIMES.lila;
let LILA: BrandCfg = BRANDS.lila;
const clipSrc = (c: string, lang: Lang) => `fid3/${c}-${BRAND}-${lang}.mp4`;
const K = { ink: '#111418', muted: '#5A6270', line: '#E6E8EB', soft: '#F2F3F5', navy: '#0F1F3D', act: '#E8590C',
  green: '#E8F5EC', blue: '#E8F1FB', violet: '#F3ECFA', beige: '#FCF3E3', pink: '#FCEDF2', peach: '#FDEFE7', yellow: '#FFF4DE', sky: '#E9F4F8' };
const sc = (id: string) => T.scenes.find(s => s.id === id)!;
// vitesse douce d'un extrait [a, b] montré pendant `frames` images : jamais plus de 1,45 (au-delà on saute le début)
const clipPlay = (a: number, b: number, frames: number) => { const show = frames / 30, rate = Math.max(0.8, Math.min(1.45, (b - a) / show)); return { rate, from: Math.max(a, b - rate * show) }; };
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
  fr: { paper: ['Ta carte en carton\u00a0?'], tableT: ['Et même', 'les tables.'], sent: 'clients prévenus', send: 'Envoyer à tous', lost: ['Perdue.', 'Oubliée.', 'Jetée.'], ifq: ['Et si elle était', 'dans leur téléphone\u00a0?'], scan: 'Il scanne.', opens: 'Sa page s\'ouvre.',
    card20: ['Sa carte,', 'en 20 secondes.'], noapp: 'Sans appli', stamp: ['Un tampon', 'à chaque passage.'], menuwifi: ['Le menu.', 'Le Wi-Fi.'],
    ideas: ['Une boîte à idées,', 'anonyme.'], sudoku: ['Un Sudoku', 'pour patienter.'], auto: ['Et tout seul,', 'la carte travaille.'],
    n: [['Avis Google', 'Vous avez aimé ? Laissez 5 étoiles'], ['Joyeux anniversaire\u00a0!', 'Un dessert offert aujourd\'hui'], ['Ça fait longtemps…', 'Votre tampon vous attend'], ['Vous êtes tout près\u00a0!', 'Passez dire bonjour']],
    promo: ['Une promo\u00a0?', 'Tous prévenus.'], promoMsg: 'Ce week-end, tampons doublés\u00a0!', insta: ['Ton Instagram,', 'à portée de main.'],
    colors: ['Tes couleurs.', 'Ton logo.', 'Ton cadeau.'], two: 'Prêt en 2 minutes', regulars: ['Tu connais enfin', 'tes habitués.'],
    rdv: ['Et même', 'les rendez-vous.'], table: ['Une table', 'pour ce soir\u00a0?'], svcs: ['Vernis semi-permanent', 'Pose gel', 'Extensions gel', 'Remplissage', 'Pédicure + semi'],
    trades: ['Pour tous', 'les commerces.'], wallet: ['Et hop,', 'dans son Wallet.'], added: 'Ajoutée à Google Wallet', prog: 'Carte de fidélité', gifts: 'Cadeaux',
    T: [['Barbier', 'barber', '#1F2937', '1 coupe offerte', 't-barber.jpg'], ['Manucure', 'beauty', '#B4467A', '1 pose offerte', 't-nails.jpg'], ['Pizzeria', 'pizza', '#C8432F', '1 pizza offerte', 't-pizza.jpg'],
      ['Café', 'cafe', '#6B4226', '1 café offert', 't-cafe.jpg'], ['Boulangerie', 'bakery', '#B7791F', '1 croissant offert', 't-bakery.jpg'], ['Sushi', 'sushi', '#1E3A34', '1 plateau offert', 't-sushi.jpg'],
      ['Salle de sport', 'sport', '#2F5BB7', '1 séance offerte', 't-gym.jpg'], ['Fleuriste', 'flower', '#2D7A55', '1 bouquet offert', 't-flowers.jpg']] as [string, keyof typeof IC, string, string, string][],
    more: ['Parrainage', 'Statistiques', 'Apple Wallet', 'Google Wallet'], end: ['Ta carte de fidélité,', 'dans le téléphone', 'de tes clients.'], offer: '1er mois offert',
    now: 'maintenant', stamps: 'TAMPONS', newStamp: 'Nouveau tampon\u00a0!', newStampS: 'Plus que 3 passages avant votre cadeau', counter: 'Scannez-moi',
    reg: [['Léa', '9/10', 'Cadeau bientôt'], ['Yossi', '6/10', 'Hier'], ['Sarah', '10/10', 'Cadeau prêt'], ['David', '3/10', 'Il y a 2 jours']] },
  he: { paper: ['כרטיס מקרטון?'], tableT: ['ואפילו', 'שולחנות.'], sent: 'לקוחות קיבלו', send: 'שליחה לכולם', lost: ['הולך לאיבוד.', 'נשכח.', 'נזרק.'], ifq: ['ומה אם הוא היה', 'בטלפון שלהם?'], scan: 'הוא סורק.', opens: 'הדף נפתח.',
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
// Téléphone recentré (patron, 29/11 : « trop collé en bas ») : réduit à 86 %, haut à 470 px, bas à ~1580 px, centré sous le titre
const PH = 0.86;
const Phone: React.FC<{ src?: string; from?: number; rate?: number; y?: number; scale?: number; x?: number; children?: React.ReactNode; rot?: number }> = ({ src, from = 0, rate = 1, y = 0, scale = 1, x = 0, children, rot = 0 }) => (
  <div style={{ position: 'absolute', left: 540 - 310, top: 340, width: 620, height: 1290, transform: `translate(${x}px, ${y}px) scale(${scale * PH}) rotate(${rot}deg)`, transformOrigin: '50% 0%',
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
// Fondu enchaîné : chaque scène dure OV images de plus et se fond dans la suivante (plus de passage par le blanc)
const Scene: React.FC<{ id: string; children: React.ReactNode; first?: boolean }> = ({ id, children, first }) => {
  const s = sc(id), OV = T.ov;
  return <Sequence from={s.from} durationInFrames={s.dur + OV}><Fade dur={s.dur} ov={OV} first={first}>{children}</Fade></Sequence>;
};
const Fade: React.FC<{ children: React.ReactNode; dur: number; ov: number; first?: boolean }> = ({ children, dur, ov, first }) => {
  const f = useCurrentFrame();
  const i = first ? 1 : ramp(f, 2, ov - 2, EASE.smooth), o = 1 - ramp(f, dur, ov - 3, EASE.smooth);
  return <AbsoluteFill style={{ opacity: i * o, transform: `translateY(${(1 - i) * 24}px) scale(${1 - (1 - o) * 0.02})` }}>{children}</AbsoluteFill>;
};

// ---------- Scènes ----------
// ACCROCHE (refaite, patron 29/11 : « le début n'est pas très beau ») : nuit bleue, la carte en carton tombe sur la table,
// trois coups de tampon rouges « PERDUE / OUBLIÉE / JETÉE » (l'image tremble à chaque coup), la carte est balayée avec un flou de vitesse,
// puis un cercle blanc s'ouvre, le téléphone monte avec la carte du commerce dans le Wallet et la notification « Nouveau tampon ! ».
const PaperCard: React.FC<{ lang: Lang }> = ({ lang }) => (
  <div style={{ width: 780, height: 470, borderRadius: 26, background: '#F1E4CB', position: 'relative', overflow: 'hidden', direction: lang === 'he' ? 'rtl' : 'ltr',
    boxShadow: '0 50px 90px -30px rgba(0,0,0,.6), inset 0 0 80px rgba(120,90,50,.18)' }}>
    <div style={{ position: 'absolute', inset: 0, background: 'repeating-linear-gradient(115deg, rgba(120,90,50,.035) 0 3px, transparent 3px 9px)' }} />
    <div style={{ position: 'absolute', right: lang === 'he' ? undefined : 90, left: lang === 'he' ? 90 : undefined, top: 170, width: 230, height: 230, borderRadius: '50%', border: '14px solid rgba(110,70,30,.16)' }} />
    <div style={{ padding: '44px 50px 0', font: `800 50px/1 ${F}`, color: '#7A5A36' }}>{lang === 'he' ? 'כרטיס מועדון' : 'Carte de fidélité'}</div>
    <div style={{ padding: '10px 50px 0', font: `500 30px/1 ${F}`, color: '#A08463' }}>{lang === 'he' ? LILA.he : LILA.fr}</div>
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24, padding: '44px 50px' }}>{Array.from({ length: 10 }, (_, i) => (
      <div key={i} style={{ width: 96, height: 96, borderRadius: 48, border: '3px dashed #C4A57E', display: 'grid', placeItems: 'center' }}>
        {i < 3 ? <div style={{ width: 74, height: 74, borderRadius: 37, border: '5px solid rgba(40,70,140,.55)', transform: `rotate(${i * 40}deg)`, opacity: .8 }} /> : null}</div>))}</div>
    <div style={{ position: 'absolute', right: 0, bottom: 0, width: 90, height: 90, background: 'linear-gradient(135deg, #E2D0AF 50%, #0F1F3D 50%)' }} />
  </div>
);
const Hook: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), H = sc('hook'), W = H.words!, c2 = H.cues[1], he = lang === 'he';
  const drop = pop(f, 2, fps, { damping: 13, stiffness: 120, mass: 0.9 });
  let shake = 0; W.forEach((w, i) => { if (f >= w) shake += Math.exp(-(f - w) / 4) * (16 + i * 6) * Math.sin((f - w) * 2.6); });
  const away = ramp(f, W[2] + 12, 16, EASE.fall);
  const iris = ramp(f, c2 - 6, 20, EASE.smooth);
  const ph = pop(f, c2 - 2, fps, { damping: 15, stiffness: 110, mass: 0.9 }), card = pop(f, c2 + 16, fps, { damping: 14, stiffness: 130, mass: 0.8 }), nt = pop(f, c2 + 34, fps);
  const stampCols = ['#E5484D', '#E5484D', K.act];
  return (<AbsoluteFill>
    <AbsoluteFill style={{ background: K.navy }} />
    <div style={{ position: 'absolute', inset: 0, transform: `translate(${shake}px, ${shake * 0.6}px)` }}>
      <Title lines={s.paper} lang={lang} size={92} top={250} color="#fff" at={6} />
      <div style={{ position: 'absolute', left: 150, top: 720, transform: `translateY(${(1 - drop) * -1100 + away * 1500}px) rotate(${-7 + drop * 3 + away * 38}deg) scale(${1.06 - f * 0.0006})`,
        filter: `blur(${away * 10}px)` }}>
        <PaperCard lang={lang} />
        {s.lost.map((w, i) => { const k = f < W[i] ? 0 : spring({ frame: f - W[i], fps, config: { damping: 11, stiffness: 320, mass: 0.5 } });
          return <div key={i} style={{ position: 'absolute', left: 0, right: 0, top: 40 + i * 140, display: 'flex', justifyContent: 'center', opacity: Math.min(1, k * 3) }}>
            <div style={{ border: `9px solid ${stampCols[i]}`, color: stampCols[i], borderRadius: 18, padding: '6px 34px 12px', font: `800 ${i === 2 ? 118 : 104}px/1 ${F}`, letterSpacing: he ? 0 : '0.02em',
              textTransform: 'uppercase', transform: `scale(${2.3 - 1.3 * k}) rotate(${[-11, 8, -5][i]}deg)`, background: 'rgba(241,228,203,.25)', mixBlendMode: 'multiply' }}>{w.replace('.', '')}</div></div>; })}
      </div>
    </div>
    <div style={{ position: 'absolute', left: 540 - 2400 * iris, top: 1900 - 2400 * iris, width: 4800 * iris, height: 4800 * iris, borderRadius: '50%', background: '#fff' }} />
    {f >= c2 - 6 ? <>
      <Deco />
      <Title lines={s.ifq} lang={lang} hl={1} size={90} top={150} at={c2} />
      <LockPhone y={(1 - ph) * 1100 + 130}>
        <div style={{ position: 'absolute', left: 34, right: 34, top: 600, transform: `translateY(${(1 - card) * 900}px) rotate(${(1 - card) * 8}deg)` }}>
          <div style={{ borderRadius: 34, overflow: 'hidden', background: LILA.col, color: '#fff', boxShadow: '0 30px 60px -20px rgba(0,0,0,.6)', direction: he ? 'rtl' : 'ltr' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: '22px 24px' }}><div style={{ width: 60, height: 60, borderRadius: 30, background: '#fff', display: 'grid', placeItems: 'center' }}><Ico d={IC[LILA.ic]} s={34} c={LILA.col} w={2} /></div>
              <span style={{ font: `700 32px/1 ${F}`, flex: 1 }}>{he ? LILA.he : LILA.fr}</span><span style={{ font: `600 32px/1 ui-monospace, Menlo, monospace`, direction: 'ltr' }}>{3}/{LILA.n}</span></div>
            <div style={{ height: 210 }}><Img src={staticFile(LILA.cover)} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></div>
            <div style={{ display: 'flex', gap: 10, padding: '20px 24px 24px' }}>{Array.from({ length: LILA.n }, (_, i) => <div key={i} style={{ width: 36, height: 36, borderRadius: 18,
              background: i < 3 ? '#fff' : 'transparent', border: i < 3 ? 'none' : '2.5px solid rgba(255,255,255,.6)', display: 'grid', placeItems: 'center' }}>{i < 3 ? <Ico d={IC[LILA.ic]} s={22} c={LILA.col} w={2.4} /> : null}</div>)}</div>
          </div></div>
      </LockPhone>
      <div style={{ position: 'absolute', top: 780, left: 110, opacity: nt, transform: `translateY(${(1 - nt) * -200}px) scale(${0.9 + 0.1 * nt})` }}>
        <Notif ic={IC.stamp} bg={K.green} t1={(he ? LILA.he : LILA.fr) + ' · ' + s.newStamp} t2={s.newStampS} lang={lang} now={s.now} /></div>
    </> : null}
  </AbsoluteFill>);
};
const LockPhone: React.FC<{ children?: React.ReactNode; y?: number; scale?: number }> = ({ children, y = 0, scale = 1 }) => (
  <Phone y={y} scale={scale}>
    <AbsoluteFill><Img src={staticFile(LILA.cover)} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(14px) brightness(.62)', transform: 'scale(1.15)' }} /></AbsoluteFill>
    <div style={{ position: 'absolute', top: 110, left: 0, right: 0, textAlign: 'center', color: '#fff' }}>
      <div style={{ font: `500 32px/1 ${F}`, opacity: .85 }}>{'09:41'}</div><div style={{ font: `700 140px/1 ${F}`, marginTop: 8, letterSpacing: '-0.03em' }}>9:41</div></div>
    {children}
  </Phone>
);
const Scan: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), S = sc('scan');
  const standIn = pop(f, 0, fps), standOut = interpolate(f, [26, 42], [0, 1], { ...clamp, easing: ease });
  const phoneY = interpolate(f, [0, 24, 42], [1000, 420, 130], { ...clamp, easing: ease }), phoneRot = interpolate(f, [0, 24, 42], [-12, -7, 0], clamp);
  const flash = interpolate(f, [26, 31, 42], [0, 1, 0], clamp);
  return (<AbsoluteFill>
    <Title lines={[s.scan]} lang={lang} size={110} top={210} />
    <div style={{ position: 'absolute', left: 300, top: 640, width: 480, transform: `translateY(${(1 - standIn) * 600 + standOut * 400}px) scale(${1 - standOut * 0.3})`, opacity: 1 - standOut,
      background: '#fff', border: `2px solid ${K.line}`, borderRadius: 40, padding: '34px 40px 34px', textAlign: 'center', boxShadow: '0 30px 60px -30px rgba(15,31,61,.3)' }}>
      <div style={{ font: `700 34px/1 ${F}`, color: LILA.col }}>{lang === 'he' ? LILA.he : LILA.fr}</div>
      <div style={{ font: `800 46px/1 ${F}`, color: K.ink, marginTop: 14 }}>{s.counter}</div>
      <div style={{ margin: '26px auto 0', width: 300, height: 300 }}><Img src={staticFile('fid3/qr.png')} style={{ width: 300, height: 300 }} /></div>
    </div>
    <Phone src={clipSrc('open', lang)} from={S.clipFrom} rate={S.rate} y={phoneY} rot={phoneRot} />
    <AbsoluteFill style={{ background: '#fff', opacity: flash * 0.55, pointerEvents: 'none' }} />
  </AbsoluteFill>);
};
const ClipScene: React.FC<{ lines: string[]; lang: Lang; src: string; from: number; rate?: number; hl?: number; chip?: string; children?: React.ReactNode; still?: boolean; lines2?: string[]; at2?: number }> =
  ({ lines, lang, src, from, rate = 1, hl = 1, chip, children, still = true, lines2, at2 = 0 }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig();
  const k = pop(f, 0, fps, { damping: 16, stiffness: 120, mass: 0.8 }), ck = pop(f, 30, fps);
  const two = lines2 && f >= at2, sw = lines2 ? ramp(f, at2 - 6, 6, EASE.smooth) : 0;
  return (<AbsoluteFill>
    <div style={{ opacity: 1 - sw }}><Title lines={lines} lang={lang} hl={hl} size={88} top={150} /></div>
    {two ? <Title lines={lines2!} lang={lang} hl={hl} size={88} top={150} at={at2} /> : null}
    <Phone src={src} from={from} rate={rate} y={still ? 130 : (1 - k) * 900 + 130} />
    {chip ? <div style={{ position: 'absolute', top: 470, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}><div style={{ background: K.green, color: '#1E5B3A', font: `700 34px/1 ${F}`,
      padding: '16px 28px', borderRadius: 999, opacity: ck, transform: `scale(${0.8 + 0.2 * ck})`, display: 'flex', gap: 12, alignItems: 'center' }}><Ico d={IC.check} s={30} c="#1E5B3A" w={2.6} />{chip}</div></div> : null}
    {children}
  </AbsoluteFill>);
};
const Join: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const S = sc('join');
  return <ClipScene lines={[s.opens]} lines2={s.card20} at2={S.cues[1]} lang={lang} src={clipSrc('join', lang)} from={S.clipFrom!} rate={S.rate} hl={-1} chip={undefined} />;
};
// picker-carousel-feature-cycle : sélecteur vertical, la pastille reste fixe, les choix défilent et s'arrêtent sur le dernier
const Picker: React.FC<{ f: number; items: string[]; lang: Lang; top: number }> = ({ f, items, lang, top }) => {
  const rowH = 96, N = items.length, steps = N - 1, T0 = 4, stepLen = Math.round(44 / steps);
  const p = Math.max(0, Math.min(1, (f - T0) / (steps * stepLen))), pos = steps * (1 - Math.pow(1 - p, 3));
  return (<div style={{ position: 'absolute', left: 120, right: 120, top, height: rowH * 5, overflow: 'hidden' }}>
    <div style={{ position: 'absolute', left: 0, right: 0, top: rowH * 2, height: rowH, borderRadius: 999, background: '#fff', border: `2px solid ${K.ink}` }} />
    <div style={{ position: 'absolute', left: 0, right: 0, top: 0, transform: `translateY(${rowH * 2 - pos * rowH}px)` }}>
      {items.map((t, i) => { const d = Math.abs(i - pos), op = d <= 1 ? 1 - 0.45 * d : Math.max(0, 0.55 - 0.37 * (d - 1));
        return <div key={i} style={{ height: rowH, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 18, opacity: op, direction: lang === 'he' ? 'rtl' : 'ltr',
          font: `${d < 0.5 ? 800 : 600} ${46 - Math.min(1, d / 2) * 10}px/1 ${F}`, color: d < 0.5 ? K.ink : d < 1.5 ? K.muted : '#B9B9BE' }}>
          <span style={{ opacity: Math.max(0, 1 - d * 1.6) }}><Ico d={IC[LILA.ic]} s={40} c={LILA.col} w={2} /></span>{t}</div>; })}
    </div></div>);
};
const Book: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), S = sc('book'), out = ramp(f, 58, 12, EASE.smooth), ph = pop(f, 58, fps, { damping: 16, stiffness: 120, mass: 0.8 });
  const table = LILA.kind === 'table', cp = clipPlay(1.4, 12.2, S.dur + T.ov - 60);
  const two = table && f >= S.cues[1], sw = table ? ramp(f, S.cues[1] - 6, 6, EASE.smooth) : 0;
  return (<AbsoluteFill>
    <div style={{ opacity: 1 - sw }}><Title lines={table ? s.tableT : s.rdv} lang={lang} hl={1} size={88} top={150} /></div>
    {two ? <Title lines={s.table} lang={lang} hl={1} size={88} top={150} at={S.cues[1]} /> : null}
    <div style={{ opacity: 1 - out, transform: `translateY(${-out * 80}px)` }}><Picker f={f} items={LILA.pick[lang]} lang={lang} top={720} /></div>
    {f >= 56 ? <Sequence from={56}><Phone src={clipSrc('book', lang)} from={cp.from} rate={cp.rate} y={(1 - ph) * 900 + 130} /></Sequence> : null}
  </AbsoluteFill>);
};
const Stamp: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), S = sc('stamp'), nk = pop(f, Math.round(S.dur * 0.6), fps);
  return (<ClipScene lines={s.stamp} lang={lang} src={clipSrc('stamp', lang)} from={S.clipFrom!} rate={S.rate}>
    <div style={{ position: 'absolute', top: 640, left: 110, transform: `translateY(${(1 - nk) * -260}px)`, opacity: nk }}>
      <Notif ic={IC.stamp} bg={K.green} t1={(lang === 'he' ? LILA.he : LILA.fr) + ' · ' + s.newStamp} t2={s.newStampS} lang={lang} now={s.now} /></div>
  </ClipScene>);
};
const MenuWifi: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), D = sc('menuwifi').dur, sw = Math.round(D / 2);
  const m = clipPlay(1.2, 4.2, sw + 6), w = clipPlay(1.6, 4.7, D - sw + T.ov);
  const x = ramp(f, sw - 6, 12, EASE.smooth);
  return (<AbsoluteFill>
    <div style={{ opacity: 1 - x }}><Title lines={[s.menuwifi[0]]} lang={lang} size={110} top={200} /></div>
    {f >= sw - 6 ? <Title lines={[s.menuwifi[1]]} lang={lang} size={110} top={200} at={sw - 4} /> : null}
    <Sequence durationInFrames={sw + 6}><Phone src={clipSrc('menu', lang)} from={m.from} rate={m.rate} y={130} /></Sequence>
    <Sequence from={sw - 6}><div style={{ opacity: x }}><Phone src={clipSrc('wifi', lang)} from={w.from} rate={w.rate} y={130} /></div></Sequence>
  </AbsoluteFill>);
};
const Auto: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), cu = sc('auto').cues;
  const ics = [[IC.star, K.yellow], [IC.cake, K.pink], [IC.back, K.blue], [IC.pin, K.green]];
  return (<AbsoluteFill>
    <Title lines={s.auto} lang={lang} hl={1} size={88} top={150} />
    <LockPhone y={130} />
    {s.n.map((x, i) => (LILA.notif && (i === 1 || i === 2) ? LILA.notif[lang][i - 1] : x)).map(([a, b], i) => { const k = pop(f, cu[i], fps, { damping: 15, stiffness: 160, mass: 0.7 });
      // la plus récente arrive en haut (sous l'heure), les autres glissent vers le bas en douceur
      const slot = cu.reduce((acc, c, j) => acc + (j > i ? pop(f, c, fps, { damping: 16, stiffness: 140, mass: 0.8 }) : 0), 0);
      return <div key={i} style={{ position: 'absolute', left: 110, top: 780 + slot * 172, opacity: k * Math.max(0, 1 - Math.max(0, slot - 2.2) * 2), transform: `translateY(${(1 - k) * -90}px) scale(${(0.92 + 0.08 * k) * (1 - slot * 0.02)})` }}>
        <Notif ic={ics[i][0]} bg={ics[i][1]} t1={a} t2={b} lang={lang} now={s.now} /></div>; })}
  </AbsoluteFill>);
};
// Une promo (refaite) : le commerçant tape son message, appuie sur « Envoyer à tous », les téléphones des clients s'allument un à un
// et le compteur de clients prévenus monte.
const Promo: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), he = lang === 'he';
  const typed = s.promoMsg.slice(0, Math.max(0, Math.min(s.promoMsg.length, Math.floor((f - 10) / 1.3))));
  const press = f >= 50 && f < 56 ? 0.94 : 1, sent = ramp(f, 54, 10, EASE.smooth);
  const card = pop(f, 0, fps, { damping: 16, stiffness: 120, mass: 0.8 });
  const count = Math.round(248 * ramp(f, 60, 40, EASE.out));
  return (<AbsoluteFill>
    <Title lines={s.promo} lang={lang} hl={1} size={88} top={150} />
    <div style={{ position: 'absolute', left: 110, right: 110, top: 520, transform: `translateY(${(1 - card) * 500 - sent * 40}px) scale(${1 - sent * 0.12})`, opacity: 1 - sent * 0.15,
      background: '#fff', border: `1px solid ${K.line}`, borderRadius: 44, padding: 36, direction: he ? 'rtl' : 'ltr', boxShadow: '0 30px 70px -40px rgba(15,31,61,.35)' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}><div style={{ width: 70, height: 70, borderRadius: 22, background: LILA.col, display: 'grid', placeItems: 'center' }}><Ico d={IC[LILA.ic]} s={40} c="#fff" w={2} /></div>
        <div style={{ font: `700 38px/1 ${F}`, color: K.ink, flex: 1 }}>{he ? LILA.he : LILA.fr}</div><Ico d={IC.send} s={40} c={K.muted} /></div>
      <div style={{ marginTop: 28, background: K.soft, borderRadius: 26, padding: '28px 30px', minHeight: 110, font: `600 42px/1.25 ${F}`, color: K.ink }}>{typed}
        <span style={{ display: 'inline-block', width: 4, height: 46, background: K.ink, marginInlineStart: 4, verticalAlign: 'middle', opacity: f < 52 && Math.floor(f / 8) % 2 === 0 ? 1 : 0 }} /></div>
      <div style={{ marginTop: 26, background: K.act, color: '#fff', borderRadius: 999, padding: '28px 0', textAlign: 'center', font: `800 42px/1 ${F}`, transform: `scale(${press})` }}>{s.send}</div>
    </div>
    {[0, 1, 2].map(i => { const k = pop(f, 60 + i * 7, fps, { damping: 14, stiffness: 150, mass: 0.7 }), nk = pop(f, 66 + i * 7, fps);
      return <div key={i} style={{ position: 'absolute', left: 110 + i * 300, top: 1120, width: 260, height: 520, borderRadius: 46, background: '#0B0F14', padding: 8,
        opacity: f < 60 + i * 7 ? 0 : 1, transform: `translateY(${(1 - k) * 700}px) rotate(${(i - 1) * 4}deg)`, boxShadow: '0 30px 60px -30px rgba(15,31,61,.5)' }}>
        <div style={{ width: '100%', height: '100%', borderRadius: 40, overflow: 'hidden', position: 'relative', background: K.navy }}>
          <Img src={staticFile(LILA.cover)} style={{ width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(8px) brightness(.55)' }} />
          <div style={{ position: 'absolute', top: 40, left: 0, right: 0, textAlign: 'center', color: '#fff', font: `700 56px/1 ${F}` }}>9:41</div>
          <div style={{ position: 'absolute', left: 12, right: 12, top: 130, background: '#fff', borderRadius: 20, padding: 14, opacity: nk, transform: `translateY(${(1 - nk) * -50}px)`, direction: he ? 'rtl' : 'ltr' }}>
            <div style={{ font: `700 22px/1.15 ${F}`, color: K.ink }}>{he ? LILA.he : LILA.fr}</div><div style={{ font: `500 20px/1.25 ${F}`, color: K.muted, marginTop: 4 }}>{s.promoMsg}</div></div>
        </div></div>; })}
    <div style={{ position: 'absolute', top: 1700, left: 0, right: 0, textAlign: 'center', opacity: ramp(f, 60, 8, EASE.out), direction: he ? 'rtl' : 'ltr' }}>
      <span style={{ font: `800 64px/1 ${F}`, color: K.ink, direction: 'ltr', display: 'inline-block' }}>{count}</span>
      <span style={{ font: `600 40px/1 ${F}`, color: K.muted, marginInlineStart: 16 }}>{s.sent}</span></div>
  </AbsoluteFill>);
};
const Socials: React.FC<{ s: typeof STR.fr; lang: Lang }> = ({ s, lang }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), S = sc('socials'), k = pop(f, Math.round(S.dur * 0.45), fps);
  return (<ClipScene lines={s.insta} lang={lang} src={clipSrc('socials', lang)} from={S.clipFrom!} rate={S.rate} still={false}>
    <div style={{ position: 'absolute', top: 1440, left: 0, right: 0, display: 'flex', justifyContent: 'center', opacity: k, transform: `scale(${0.6 + 0.4 * k})` }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 18, background: '#fff', borderRadius: 999, padding: '18px 34px 18px 20px', boxShadow: '0 20px 50px -20px rgba(15,31,61,.4)', border: `1px solid ${K.line}` }}>
        <svg width="64" height="64" viewBox="0 0 24 24"><defs><linearGradient id="ig" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stopColor="#FEDA75" /><stop offset=".35" stopColor="#FA7E1E" /><stop offset=".6" stopColor="#D62976" /><stop offset="1" stopColor="#4F5BD5" /></linearGradient></defs>
          <rect x="2" y="2" width="20" height="20" rx="6" fill="url(#ig)" /><rect x="6.5" y="6.5" width="11" height="11" rx="5.5" fill="none" stroke="#fff" strokeWidth="1.8" /><circle cx="17" cy="7" r="1.1" fill="#fff" /></svg>
        <span style={{ font: `700 42px/1 ${F}`, color: K.ink }}>@{LILA.insta}</span></div></div>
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 20, padding: '30px 32px 10px' }}><div style={{ width: 70, height: 70, borderRadius: 35, background: '#fff', display: 'grid', placeItems: 'center' }}><Ico d={IC[LILA.ic]} s={40} c={LILA.col} w={2} /></div>
            <span style={{ font: `500 34px/1 ${F}` }}>{he ? LILA.he : LILA.fr}</span></div>
          <div style={{ font: `500 44px/1.2 ${F}`, padding: '6px 32px 20px' }}>{s.prog}</div>
          <div style={{ display: 'flex', gap: 60, padding: '0 32px 26px' }}>
            <div><div style={{ font: `500 24px/1 ${F}`, color: '#C9D2E3' }}>{s.stamps.charAt(0) + s.stamps.slice(1).toLowerCase()}</div><div style={{ font: `500 40px/1.3 ${F}`, direction: 'ltr' }}>1 / {LILA.n}</div></div>
            <div><div style={{ font: `500 24px/1 ${F}`, color: '#C9D2E3' }}>{s.gifts}</div><div style={{ font: `500 40px/1.3 ${F}` }}>0</div></div></div>
          <div style={{ padding: '0 0 0' }}><div style={{ margin: '0 32px 28px', background: '#fff', borderRadius: 24, padding: 22, display: 'grid', placeItems: 'center' }}>
            <Img src={staticFile('fid3/qr.png')} style={{ width: 240, height: 240 }} /></div></div>
          <div style={{ height: 230 }}><Img src={staticFile(LILA.cover)} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /></div>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', padding: '20px 24px 26px', direction: 'ltr' }}>{Array.from({ length: LILA.n }, (_, i) => <div key={i} style={{ width: 40, height: 40, borderRadius: 20, background: i < 1 ? '#fff' : 'transparent', border: i < 1 ? 'none' : '2.5px solid rgba(255,255,255,.65)', display: 'grid', placeItems: 'center' }}>{i < 1 ? <Ico d={IC[LILA.ic]} s={24} c={LILA.col} w={2.4} /> : null}</div>)}</div>
        </div>
        <div style={{ position: 'absolute', bottom: 70, left: 40, right: 40, background: '#323232', color: '#fff', borderRadius: 18, padding: '26px 30px', font: `500 32px/1 ${F}`,
          display: 'flex', alignItems: 'center', gap: 16, opacity: toast, transform: `translateY(${(1 - toast) * 60}px)`, direction: he ? 'rtl' : 'ltr' }}><Ico d={IC.check} s={36} c="#8BE36A" w={2.6} />{s.added}</div>
        <AbsoluteFill style={{ background: '#05080D', opacity: 1 - lit }} />
      </AbsoluteFill>
    </Phone>
    <NeonFrame f={f} x={259} y={456} w={561} h={1137} r={95} />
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
  const lila: [string, keyof typeof IC, string, string, string] = [he ? LILA.he : LILA.fr, LILA.ic, LILA.col, he ? LILA.gift.he : LILA.gift.fr, LILA.cover.replace('fid3/', '')];
  const nailbar: [string, keyof typeof IC, string, string, string] = ['Nail Bar', 'beauty', '#7C3AED', he ? 'מניקור מתנה' : '1 manucure offerte', 't-nails2.jpg'];
  const o = [3, 2, 0, 5, 1, 4, 6, 7].filter(i => i !== LILA.trade).map(i => s.T[i]);
  const list = [o[0], o[1], o[2], o[3], lila, o[4], o[5], o[6], nailbar];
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
      {s.reg.map(([n, st0, sub], i) => { const st = st0.replace(/^(\d+)\/10$/, (_, x) => `${Math.round(+x * LILA.n / 10)}/${LILA.n}`); const k = pop(f, 10 + i * 7, fps);
        void k; return <div key={i} style={{ marginBottom: 24 }}><Drop f={f} at={8 + i * 6} radius={36}><div style={{ display: 'flex', alignItems: 'center', gap: 28, background: '#fff', border: `1px solid ${K.line}`, borderRadius: 36, padding: '28px 34px' }}>
          <div style={{ width: 92, height: 92, borderRadius: 46, background: cols[i], display: 'grid', placeItems: 'center', font: `800 42px/1 ${F}`, color: K.navy }}>{n.charAt(0)}</div>
          <div style={{ flex: 1 }}><div style={{ font: `700 44px/1.1 ${F}`, color: K.ink }}>{n}</div><div style={{ font: `500 32px/1.2 ${F}`, color: K.muted, marginTop: 4 }}>{sub}</div></div>
          <div style={{ font: `800 50px/1 ${F}`, color: st0 === '10/10' ? K.act : K.ink, direction: 'ltr' }}>{st}</div></div></Drop></div>; })}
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
  const n = LILA.n, sz = n > 8 ? 54 : 62, filled = Math.max(0, Math.min(n - 1, Math.floor((f - 34) / 6) + 1)), gift = pop(f, 34 + (n - 1) * 6 + 6, fps, { damping: 9, stiffness: 180, mass: 0.6 });
  const shine = interpolate(f, [20, 70], [-60, 160], clamp), shine2 = interpolate(f, [110, 150], [-60, 160], clamp);
  const navy = K.navy, he = lang === 'he';
  return (
    <div style={{ width: 860, borderRadius: 60, overflow: 'hidden', background: LILA.col, color: '#fff', position: 'relative', direction: he ? 'rtl' : 'ltr',
      boxShadow: '0 70px 120px -40px rgba(15,31,61,.55), 0 0 0 1px rgba(255,255,255,.06) inset' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 28, padding: '38px 44px 30px' }}>
        <div style={{ width: 104, height: 104, borderRadius: 30, background: '#fff', display: 'grid', placeItems: 'center' }}><Ico d={IC[LILA.ic]} s={60} c={LILA.col} w={2} /></div>
        <div style={{ flex: 1 }}><div style={{ font: `800 54px/1 ${F}` }}>{he ? LILA.he : LILA.fr}</div><div style={{ font: `500 28px/1.2 ${F}`, color: '#B9C4D8', marginTop: 8 }}>{he ? 'כרטיס מועדון' : 'Carte de fidélité'}</div></div>
        <div style={{ textAlign: he ? 'left' : 'right' }}><div style={{ font: `600 24px/1 ${F}`, letterSpacing: '.1em', color: '#B9C4D8' }}>{s.stamps}</div>
          <div style={{ font: `600 60px/1.1 ui-monospace, Menlo, monospace`, marginTop: 6, direction: 'ltr' }}>{Math.min(n, filled + (gift > 0.5 ? 1 : 0))}/{n}</div></div>
      </div>
      <div style={{ height: 330, overflow: 'hidden', position: 'relative' }}><Img src={staticFile(LILA.cover)} style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${1.08 - f * 0.0005})` }} /></div>
      <div style={{ padding: '32px 44px 44px' }}>
        <div style={{ font: `700 28px/1.2 ${F}`, letterSpacing: he ? 0 : '.08em', color: '#DCE3EF', textTransform: 'uppercase', marginBottom: 22 }}>{he ? LILA.gift.he + ` · ${n} חותמות` : LILA.gift.fr + ` · ${n} tampons`}</div>
        <div style={{ display: 'flex', gap: n > 8 ? 14 : 16 }}>
          {Array.from({ length: n }, (_, i) => {
            const last = i === n - 1, on = last ? gift : (i < filled ? pop(f, 34 + i * 5, fps, { damping: 10, stiffness: 220, mass: 0.5 }) : 0);
            return <div key={i} style={{ width: sz, height: sz, borderRadius: sz / 2, position: 'relative', display: 'grid', placeItems: 'center',
              border: on > 0.05 ? 'none' : `3.5px ${last ? 'dashed' : 'solid'} rgba(255,255,255,.55)` }}>
              <div style={{ position: 'absolute', inset: 0, borderRadius: sz / 2, background: last ? '#FFC542' : '#fff', transform: `scale(${on})` }} />
              <div style={{ position: 'relative', transform: `scale(${last ? 0.7 + 0.3 * Math.max(on, 0.001) : on})` }}><Ico d={last ? IC.gift : IC[LILA.ic]} s={sz * 0.55} c={last ? LILA.col : LILA.col} w={2.4} /></div>
              {last && gift > 0.05 ? Array.from({ length: 10 }, (_, j) => { const a = (j / 10) * Math.PI * 2, d = 30 + gift * 70, o = Math.max(0, 1 - (f - 85) / 30);
                return <div key={j} style={{ position: 'absolute', left: sz / 2 + Math.cos(a) * d - 5, top: sz / 2 + Math.sin(a) * d - 5, width: 10, height: 10, borderRadius: 5,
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

export const Fidelite3: React.FC<{ lang?: Lang; audio?: boolean; brand?: Brand }> = ({ lang = 'fr', audio = true, brand = 'lila' }) => {
  BRAND = brand; T = TIMES[brand]; LILA = BRANDS[brand];
  const s = STR[lang];
  return (
    <AbsoluteFill style={{ background: '#fff', fontFamily: F }}>
      <Deco />
      <Scene id="hook" first><Hook s={s} lang={lang} /></Scene>
      <Scene id="scan"><Scan s={s} lang={lang} /></Scene>
      <Scene id="join"><Join s={s} lang={lang} /></Scene>
      <Scene id="wallet"><Wallet s={s} lang={lang} /></Scene>
      <Scene id="stamp"><Stamp s={s} lang={lang} /></Scene>
      <Scene id="menuwifi"><MenuWifi s={s} lang={lang} /></Scene>
      <Scene id="ideas"><ClipScene lines={s.ideas} lang={lang} src={clipSrc('ideas', lang)} from={sc('ideas').clipFrom!} rate={sc('ideas').rate} /></Scene>
      <Scene id="sudoku"><ClipScene lines={s.sudoku} lang={lang} src={clipSrc('sudoku', lang)} from={sc('sudoku').clipFrom!} rate={sc('sudoku').rate} /></Scene>
      <Scene id="book"><Book s={s} lang={lang} /></Scene>
      <Scene id="auto"><Auto s={s} lang={lang} /></Scene>
      <Scene id="promo"><Promo s={s} lang={lang} /></Scene>
      <Scene id="socials"><Socials s={s} lang={lang} /></Scene>
      <Scene id="trades"><Trades s={s} lang={lang} /></Scene>
      <Scene id="colors"><Colors s={s} lang={lang} /></Scene>
      <Scene id="regulars"><Regulars s={s} lang={lang} /></Scene>
      <Scene id="more"><More s={s} lang={lang} /></Scene>
      <Scene id="end"><End s={s} lang={lang} /></Scene>
      {audio ? <Audio src={staticFile(`fid3-mix-${brand}-${lang}.wav`)} /> : null}
    </AbsoluteFill>
  );
};
