import { continueRender, delayRender, Easing } from 'remotion';
import '@fontsource/bricolage-grotesque/600.css';
import '@fontsource/bricolage-grotesque/800.css';
import '@fontsource/geist/500.css';
import '@fontsource/geist/600.css';
import '@fontsource/geist/700.css';

export const C = {
  nuit: '#12151C', nuit2: '#1D222D', papier: '#F1EFE8', blanc: '#FFFFFF', encre: '#15181F',
  cobalt: '#2448F5', soleil: '#FFC83D', perdu: '#E2553D', gris: '#6C7280', ligne: '#E3E2DC', vert: '#12805C', pale: '#E7ECFF',
};
export const TITRE = '"Bricolage Grotesque"', UI = 'Geist';
export const E = { out: Easing.bezier(0.16, 1, 0.3, 1), inOut: Easing.bezier(0.65, 0, 0.35, 1), in: Easing.bezier(0.5, 0, 0.9, 0.4) };
export const S = { doux: { damping: 22, stiffness: 120 }, vif: { damping: 16, stiffness: 190 } };

const h = delayRender('Polices');
Promise.all(['600 80px "Bricolage Grotesque"', '800 80px "Bricolage Grotesque"', '500 40px Geist', '600 40px Geist', '700 40px Geist'].map(f => document.fonts.load(f, 'Aéœ’0')))
  .then(() => continueRender(h), () => continueRender(h));
