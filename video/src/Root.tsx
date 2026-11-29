import React from 'react';
import { Composition, Still } from 'remotion';
import { Fidelite3, fid3Frames } from './Fidelite3';
import { SimpleHop, SIMPLEHOP_FRAMES } from './SimpleHop';
import { Revolution5, REVO5_FRAMES } from './Revolution5';
import { Choc, CHOC_FRAMES } from './Choc';
import { Fidelite, FID_FRAMES } from './Fidelite';
import { Bureau, BUREAU_FRAMES } from './Bureau';
import { Gta, GTA_FRAMES } from './Gta';
import { Voix, VOIX_FRAMES } from './Voix';
import './fonts';
import { Promo, totalFrames } from './Promo';
import { Reel, REEL_FRAMES } from './Reel';
import { Fly, FLY_FPS, FLY_FRAMES } from './Fly';
import { Pay, PAY_FRAMES } from './Pay';
import { Route, ROUTE_FRAMES } from './Route';
import { Cycle, CYCLE_FRAMES } from './Cycle';
import { Grid } from './Grid';
import { Grid2 } from './Grid2';
import { MascotHero, MascotSheet } from './Mascot';
import { HoppyPhoto } from './HoppyPhoto';
import { HoppyFleurs } from './HoppyFleurs';
import { AdoptHop, ADOPT_FRAMES } from './Adopt';
import { Tout, TOUT_FRAMES } from './Tout';
import { Lancement, LANCEMENT_FRAMES } from './Lancement';
import { Stop, STOP_FRAMES } from './Stop';
import { SpotSac, SPOT_SAC_FRAMES, SpotSoda, SPOT_SODA_FRAMES, SpotPluie, SPOT_PLUIE_FRAMES, SpotLivraison, SPOT_LIVRAISON_FRAMES, SpotFilm, SPOT_FILM_FRAMES } from './Spots';
import { Promos, PROMOS_FRAMES } from './Promos';
import { Mezouzot, MEZOUZOT_FRAMES } from './Mezouzot';
import { Mikve, MIKVE_FRAMES } from './Mikve';
import { Revolution, REVO_FRAMES } from './Revolution';

export const Root: React.FC = () => (
  <>
    <Composition id="HopRevo5" component={Revolution5} durationInFrames={REVO5_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopRevo5He" component={Revolution5} durationInFrames={REVO5_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="Fidelite3Lila" component={Fidelite3} durationInFrames={fid3Frames('lila')} fps={30} width={1080} height={1920} defaultProps={{ lang: 'fr' as const, audio: false, brand: 'lila' as const }} />
    <Composition id="Fidelite3LilaHe" component={Fidelite3} durationInFrames={fid3Frames('lila')} fps={30} width={1080} height={1920} defaultProps={{ lang: 'he' as const, audio: false, brand: 'lila' as const }} />
    <Composition id="Fidelite3Resto" component={Fidelite3} durationInFrames={fid3Frames('resto')} fps={30} width={1080} height={1920} defaultProps={{ lang: 'fr' as const, audio: false, brand: 'resto' as const }} />
    <Composition id="Fidelite3RestoHe" component={Fidelite3} durationInFrames={fid3Frames('resto')} fps={30} width={1080} height={1920} defaultProps={{ lang: 'he' as const, audio: false, brand: 'resto' as const }} />
    <Composition id="Fidelite3Barber" component={Fidelite3} durationInFrames={fid3Frames('barber')} fps={30} width={1080} height={1920} defaultProps={{ lang: 'fr' as const, audio: false, brand: 'barber' as const }} />
    <Composition id="Fidelite3BarberHe" component={Fidelite3} durationInFrames={fid3Frames('barber')} fps={30} width={1080} height={1920} defaultProps={{ lang: 'he' as const, audio: false, brand: 'barber' as const }} />
    <Composition id="SimpleHop" component={SimpleHop} durationInFrames={SIMPLEHOP_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ lang: 'fr' as const }} />
    <Composition id="SimpleHopHe" component={SimpleHop} durationInFrames={SIMPLEHOP_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ lang: 'he' as const }} />
    <Composition id="Fidelite" component={Fidelite} durationInFrames={FID_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: false, lang: 'fr' as const }} />
    <Composition id="FideliteHe" component={Fidelite} durationInFrames={FID_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: false, lang: 'he' as const }} />
    <Composition id="HopChoc" component={Choc} durationInFrames={CHOC_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: false, lang: 'fr' as const }} />
    <Composition id="HopChocHe" component={Choc} durationInFrames={CHOC_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: false, lang: 'he' as const }} />
    <Composition id="HopGta" component={Gta} durationInFrames={GTA_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopGtaHe" component={Gta} durationInFrames={GTA_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="HopBureau" component={Bureau} durationInFrames={BUREAU_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: false, lang: 'fr' as const }} />
    <Composition id="HopBureauHe" component={Bureau} durationInFrames={BUREAU_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: false, lang: 'he' as const }} />
    <Composition id="HopRevo" component={Revolution} durationInFrames={REVO_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopRevoHe" component={Revolution} durationInFrames={REVO_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="HopPromo" component={Promo} durationInFrames={totalFrames} fps={30} width={1080} height={1920} defaultProps={{ lang: 'fr' as const, music: true }} />
    <Composition id="HopPromoHe" component={Promo} durationInFrames={totalFrames} fps={30} width={1080} height={1920} defaultProps={{ lang: 'he' as const, music: true }} />
    <Composition id="HopReel" component={Reel} durationInFrames={REEL_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopReelHe" component={Reel} durationInFrames={REEL_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="HopFly" component={Fly} durationInFrames={FLY_FRAMES} fps={FLY_FPS} width={1440} height={1152} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopFlyHe" component={Fly} durationInFrames={FLY_FRAMES} fps={FLY_FPS} width={1440} height={1152} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="HopPay" component={Pay} durationInFrames={PAY_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopPayHe" component={Pay} durationInFrames={PAY_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="HopRoute" component={Route} durationInFrames={ROUTE_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopRouteHe" component={Route} durationInFrames={ROUTE_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="HopCycle" component={Cycle} durationInFrames={CYCLE_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopCycleHe" component={Cycle} durationInFrames={CYCLE_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="HopAdopt" component={AdoptHop} durationInFrames={ADOPT_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopAdoptHe" component={AdoptHop} durationInFrames={ADOPT_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="HopTout" component={Tout} durationInFrames={TOUT_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopToutHe" component={Tout} durationInFrames={TOUT_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="HopLancement" component={Lancement} durationInFrames={LANCEMENT_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopLancementHe" component={Lancement} durationInFrames={LANCEMENT_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="HopStop" component={Stop} durationInFrames={STOP_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopStopHe" component={Stop} durationInFrames={STOP_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="SpotSac" component={SpotSac} durationInFrames={SPOT_SAC_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="SpotSacHe" component={SpotSac} durationInFrames={SPOT_SAC_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="SpotSoda" component={SpotSoda} durationInFrames={SPOT_SODA_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="SpotSodaHe" component={SpotSoda} durationInFrames={SPOT_SODA_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="SpotPluie" component={SpotPluie} durationInFrames={SPOT_PLUIE_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="SpotPluieHe" component={SpotPluie} durationInFrames={SPOT_PLUIE_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="SpotLivraison" component={SpotLivraison} durationInFrames={SPOT_LIVRAISON_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="SpotLivraisonHe" component={SpotLivraison} durationInFrames={SPOT_LIVRAISON_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="SpotFilm" component={SpotFilm} durationInFrames={SPOT_FILM_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="SpotFilmHe" component={SpotFilm} durationInFrames={SPOT_FILM_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="HopPromos" component={Promos} durationInFrames={PROMOS_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopPromosHe" component={Promos} durationInFrames={PROMOS_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="HopVoix" component={Voix} durationInFrames={VOIX_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopVoixHe" component={Voix} durationInFrames={VOIX_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="HopMezouzot" component={Mezouzot} durationInFrames={MEZOUZOT_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopMezouzotHe" component={Mezouzot} durationInFrames={MEZOUZOT_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Composition id="HopMikve" component={Mikve} durationInFrames={MIKVE_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'fr' as const }} />
    <Composition id="HopMikveHe" component={Mikve} durationInFrames={MIKVE_FRAMES} fps={30} width={1080} height={1920} defaultProps={{ music: true, lang: 'he' as const }} />
    <Still id="HopGrid1" component={Grid} width={1080} height={1350} defaultProps={{ tile: 0 }} />
    <Still id="HopGrid2" component={Grid} width={1080} height={1350} defaultProps={{ tile: 1 }} />
    <Still id="HopGrid3" component={Grid} width={1080} height={1350} defaultProps={{ tile: 2 }} />
    <Still id="HopGrid4" component={Grid2} width={1080} height={1350} defaultProps={{ tile: 0 }} />
    <Still id="HopGrid5" component={Grid2} width={1080} height={1350} defaultProps={{ tile: 1 }} />
    <Still id="HopGrid6" component={Grid2} width={1080} height={1350} defaultProps={{ tile: 2 }} />
    <Still id="HoppyHero" component={MascotHero} width={1080} height={1350} />
    <Still id="HoppySheet" component={MascotSheet} width={2160} height={1350} />
    <Still id="HoppyPost" component={HoppyPhoto} width={1080} height={1350} defaultProps={{ story: false }} />
    <Still id="HoppyStory" component={HoppyPhoto} width={1080} height={1920} defaultProps={{ story: true }} />
    <Still id="HoppyFleurs" component={HoppyFleurs} width={1080} height={1350} defaultProps={{ theme: 'fleurs' as const }} />
    <Still id="HoppyCourses" component={HoppyFleurs} width={1080} height={1350} defaultProps={{ theme: 'courses' as const }} />
    <Still id="HoppyMagasins" component={HoppyFleurs} width={1080} height={1350} defaultProps={{ theme: 'magasins' as const }} />
  </>
);
