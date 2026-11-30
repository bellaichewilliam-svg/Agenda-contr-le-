# Carte fidélité Wallet : le dossier (projet séparé de HOP!)

## Les liens
- **Présentation (pour les commerçants)** : https://carte-fidelite-wallet.vercel.app/
- **Exemple à montrer : ta carte HOP!** : https://carte-fidelite-wallet.vercel.app/carte.html?c=c123e923-89f3-4fd8-a736-6dcf3a00b440
- **Ton espace commerçant « HOP! » (secret, ne pas partager)** : https://carte-fidelite-wallet.vercel.app/pro.html?k=e8a1f9e1-09d9-48ef-a178-3f46396a57eb
- **Page d'inscription des clients HOP!** (ce que montre le QR code) : https://carte-fidelite-wallet.vercel.app/carte.html?s=HOPDEMO
- **Exemples par métier** (accueil, « Voir des exemples », 29/11) : Trattoria CEB699 (restaurant), Studio Lila 79179D (manucure), Barber Shop E869BB, Studio Move 9C41F0 (salle de sport, agenda) ; sans agenda : Pétale 1EA62D (fleuriste), Café Lumière 6D562B, Le Fournil 7077DA (boulangerie), Sushi Kai 572DEA. Lien : `carte.html?s=<code>&ex=1` (pastille « Exemple de carte » + « Recommencer la démo »). L'accueil ne montre plus HOP!.
- Un nouveau commerçant crée sa carte lui-même : https://carte-fidelite-wallet.vercel.app/pro.html

## Séparé de HOP!
- Dossier `fidelite/` du dépôt, site Vercel à part (`carte-fidelite-wallet`, dossier racine `fidelite`). Mise en ligne : `create_deployment` avec `gitSource` (GitHub, branche + commit) sur le projet `prj_MW67xDRVR8juT7lbCjh377fC0RA4`, cible production. Le projet n'est pas relié au dépôt : un changement dans HOP! ne touche pas ce site, et inversement.
- Design (refonte du 26/11/2026, demande du patron) : même style que le côté client de HOP! (fond blanc, Heebo, lignes fines, carrés pastel, un seul orange pour l'action, onglet actif bleu nuit, pas d'ombre ni d'émoji). Accueil avec démo interactive, 10 fonctions, étapes, prix, questions ; espace commerçant avec idées de messages, liste des clients en Excel, lien par WhatsApp.
- Base : tables `fid_shops`, `fid_cards`, `fid_events`, `fid_apple_devices` (aucun lien avec les tables de HOP!). Même projet Supabase, mais rien de partagé.
- Fonction serveur `fid-wallet` (Google + Apple + images des tampons). Tâche du matin `fid-daily` (7 h 17 UTC : anniversaires, relances).

## Ce qui manque : les clés Google et Apple
Elles se collent dans **Supabase → Edge Functions → Secrets** (jamais dans l'appli, jamais dans le chat).
Vérifier : https://qwabzgmlpkazzvwhzfki.supabase.co/functions/v1/fid-wallet → `{"google":true,"apple":true}`.
Tant qu'elles ne sont pas là, tout marche dans le navigateur (carte, tampons, parrainage, QR…), seul le bouton « Ajouter au Wallet » est grisé.

### A. Google Wallet (tu as le compte)
1. pay.google.com/business/console → **Google Wallet API** → noter l'**Issuer ID**.
2. console.cloud.google.com (même compte) : créer un projet → **API et services → Bibliothèque** → « Google Wallet API » → **Activer**.
3. **IAM → Comptes de service → Créer** (`fidelite-wallet`, aucun rôle) → le compte → **Clés → Ajouter une clé → JSON** (un fichier se télécharge).
4. Console Wallet → **Utilisateurs → Inviter** l'adresse du compte de service (`…iam.gserviceaccount.com`), rôle **Développeur**.
5. Supabase → Secrets : `GOOGLE_WALLET_ISSUER_ID` = l'Issuer ID ; `GOOGLE_WALLET_SA_JSON` = tout le contenu du fichier JSON.
6. Console Wallet → **demander l'accès Production** (nom, site `carte-fidelite-wallet.vercel.app`, une capture de la carte). Avant ça, seuls les comptes « testeurs » ajoutés dans la console peuvent enregistrer la carte : ajoute ton Gmail comme testeur pour essayer tout de suite.

### B. Apple Wallet (iPhone)
Il faut un **compte Apple Developer** : 99 $ / an.
1. developer.apple.com/programs → **Enroll** (identifiant Apple avec double authentification). En particulier : 1–2 jours. En société : numéro D-U-N-S gratuit, ~1 semaine.
2. developer.apple.com/account → **Membership** : noter le **Team ID** (10 caractères).
3. **Certificates, IDs & Profiles → Identifiers → +** → **Pass Type IDs** → description « Carte fidélité », identifiant `pass.com.cartefidelite.wallet` → Register.
4. **Le certificat** (sans Mac, je le fais avec toi) : je te prépare une demande de certificat (`.csr`) ; dans ton Pass Type ID → **Create Certificate** → tu envoies le `.csr` → tu télécharges `pass.cer` et tu me le donnes (ce n'est pas secret). Je le convertis.
5. Télécharger le certificat intermédiaire Apple **WWDR G4** (apple.com/certificateauthority).
6. Supabase → Secrets : `APPLE_PASS_TYPE_ID`, `APPLE_TEAM_ID`, `APPLE_PASS_CERT_PEM`, `APPLE_PASS_KEY_PEM`, `APPLE_WWDR_PEM`.
7. Pas de validation Apple à attendre. Le certificat dure 1 an : à renouveler chaque année.

## Parcours client (refonte du 28/11/2026, sur le modèle de la vidéo envoyée par le patron)
- **Page du commerce** (`carte.html?s=CODE`) : grande photo, logo rond, petite phrase, puis une liste de boutons :
  tampons + « Montrer mon QR code », avis Google, menu, Wi-Fi (nom + mot de passe à copier), boîte à idées (anonyme, avec photo), Sudoku, inviter un ami ; réseaux en bas (Instagram, TikTok, Facebook, YouTube, WhatsApp, appel, itinéraire, site).
- **Inscription** dans un panneau qui monte du bas (prénom, téléphone, anniversaire mois + jour), puis **« Création de votre carte… »** (la carte se construit) et **« Votre carte est prête »** + bouton Wallet.
- **La carte** (page et Wallet) : en-tête logo + nom + TAMPONS x/n, photo du commerce, ronds des tampons (dernier = cadeau), QR code.
- Commerçant (`pro.html`, onglet « Ma carte ») : photo de couverture, petite phrase FR/HE, menu (catégories + plats + prix), Wi-Fi, TikTok / Facebook / YouTube, boîte à idées et Sudoku activables. Onglet **« Idées »** : les messages anonymes (avec photo).
- Base : `supabase/fidelite-v2.sql` (colonnes ajoutées à `fid_shops`, table `fid_feedback`, fonctions `fid_cover`, `fid_menu`, `fid_pro_save_v2`, `fid_feedback_send`, `fid_pro_feedback`, `fid_pro_feedback_photo`, `fid_pro_extra`).

## Agenda : rendez-vous et réservations (29/11/2026, formule Agenda 149 ₪)
- Client : bouton « Prendre rendez-vous » (ou « Réserver une table ») sur la page du commerce -> prestation -> qui (équipe, ou « peu importe ») -> jour (bande de jours) -> créneau -> confirmer (prénom / téléphone pris de la carte) -> « C'est réservé ! » + « Ajouter à mon agenda » (.ics). « Mes rendez-vous » : la liste, annulation. Rappel Wallet le matin du rendez-vous (tâche fid-daily).
- Commerçant : onglet « Agenda » : jour par jour (Venu / Absent / Annuler, WhatsApp du client), rendez-vous pris par téléphone, réglages (type : rendez-vous ou tables, horaires par jour, pas des créneaux, jours à l'avance, prestations durée + prix, équipe, nombre de tables, durée d'une table, personnes max, petit mot).
- Base : `supabase/fidelite-v3-agenda.sql` (tables `fid_services`, `fid_bookings` ; fonctions `fid_booking_info`, `fid_slots`, `fid_book`, `fid_my_bookings`, `fid_cancel_booking`, `fid_pro_booking_get`, `fid_pro_booking_status`, `fid_pro_booking_save`, `fid_pro_book`).
- Exemples : barbier `carte.html?s=E869BB` (espace `pro.html?k=ccf51b52-7071-4915-b1e4-c7350d96f437`), restaurant `carte.html?s=CEB699` (espace `pro.html?k=28b63914-9a5a-4180-80d0-4ec5e9e24552`).

## Google Agenda (29/11/2026, sans connexion compliquée)
- Google -> carte : le commerçant colle l'« adresse secrète au format iCal » de son agenda Google (onglet Agenda). La fonction `fid-cal` relit son agenda toutes les 15 min (tâche `fid-cal-sync`) : ses rendez-vous bloquent les créneaux (table `fid_busy`, seule la dernière lecture compte).
- Carte -> Google : il ajoute dans Google Agenda (« Autres agendas » → « À partir de l'URL ») l'adresse `…/functions/v1/fid-cal/feed/<cal_token>.ics` : les réservations faites sur la carte y apparaissent (Google rafraîchit de lui-même, souvent toutes les quelques heures).
- Le client voit les créneaux déjà pris (grisés, barrés) : `fid_slots_all`.

## Back-office du patron (29/11/2026)
- `admin.html` (lien secret avec la clé : jamais partager ; la clé est dans le coffre Vault `fid_admin_key`).
- Tous les commerçants : formule (Essai, Essentiel 79, Pro 129, Agenda 149, Plusieurs boutiques 199), options (Agenda en option, Assistant WhatsApp), statut (Essai / Actif / En retard / Arrêté), essai jusqu'au, payé jusqu'au, infos de facture (nom, ע.מ / ח.פ, e-mail), note, nombre de clients, tampons et réservations sur 30 jours, liens vers son espace et sa page.
- En haut : revenu mensuel (actifs), actifs, essais, « à relancer » (essai fini, payé jusqu'au dépassé, en retard).
- Paiements : « + Enregistrer un paiement » (montant pré-rempli, Bit / PayBox / virement / espèces / carte, période) -> le commerce passe « Actif » et « payé jusqu'au » avance.
- Facture : bouton « Facture » sur chaque paiement. Le patron est **עוסק פטור** (29/11) : pas de TVA, on émet une **קבלה** (reçu) du montant payé. Aujourd'hui le bouton copie le texte du reçu et on note le numéro ; dès que le logiciel de facturation est choisi (Morning / Green Invoice, iCount…), il créera et enverra le vrai reçu par e-mail en un clic (API du logiciel).
- L'agenda (prise de rendez-vous, tables) n'est ouvert qu'en formule Agenda, Plusieurs boutiques (un agenda par boutique), pendant l'essai, ou avec l'option « Agenda » cochée.

## Option « Assistant WhatsApp » (prix validé par le patron le 29/11 : 99 ₪ / mois ; pas encore construit)
Le WhatsApp du commerce répond tout seul à ses clients, jour et nuit, en français et en hébreu, et peut prendre le rendez-vous ou réserver la table directement dans l'agenda.
- Ce qu'il sait faire : horaires, adresse, menu et prix, Wi-Fi, état de la carte de fidélité (« il vous reste 2 tampons »), proposer les créneaux libres et réserver, déplacer ou annuler un rendez-vous, confirmer et rappeler la veille, passer la main au commerçant (« je transmets à Noa ») dès que la question sort du cadre.
- Comment : API WhatsApp officielle de Meta (WhatsApp Cloud API) sur un numéro du commerce + un « cerveau » (IA) qui lit les infos du commerce et l'agenda, et utilise nos fonctions de réservation. Le commerçant voit toutes les conversations et peut reprendre la main.
- Ce qu'il faut du commerçant : un numéro dédié (ou son numéro professionnel, qui passe alors sur l'API), un compte Meta Business vérifié (on le fait avec lui), son accord pour le message d'accueil.
- Coûts pour nous : messages de service (le client écrit le premier) gratuits côté Meta ; messages envoyés par le commerce (rappels) environ 0,01 à 0,03 $ ; IA quelques agorot par conversation.
- Prix : **+99 ₪ / mois** (option, sur Pro, Agenda ou Plusieurs boutiques). Pas encore affiché sur la page des prix tant qu'il n'est pas construit.

## Ce que le client a dans sa carte
1. **Sa carte dans le téléphone** (Google Wallet sur Android, Apple Wallet sur iPhone) : nom et logo du commerce, ses couleurs, les tampons dessinés (petites icônes : café, pizza, fleur…), le cadeau doré au bout.
2. **Le QR code** à montrer au comptoir : le commerçant le scanne (ou tape les 4 derniers chiffres du téléphone) et ajoute le tampon.
3. **Les notifications** sur l'écran verrouillé : « Nouveau tampon ! », « Ton cadeau t'attend 🎁 », messages du commerce (une promo, au plus une fois par jour).
4. **Le rappel quand il passe devant** (environ 100 mètres) : « Tu es tout près ! Ton tampon t'attend 👋 ». La distance exacte est choisie par Apple / Google ; le commerçant enregistre sa position en un clic dans son espace.
5. **Son anniversaire** : un cadeau le jour J (s'il a donné sa date).
6. **La relance** s'il ne vient plus (après 30 jours par défaut, réglable) : « Ça fait un moment… ».
7. **Parrainage** : il envoie sa carte à un ami par WhatsApp ; l'ami a sa carte, lui gagne un tampon.
8. **Avis Google** : un bouton pour laisser des étoiles.
9. **Contacter le commerce** : appeler, WhatsApp, itinéraire, Instagram, site.
10. **Français ou hébreu**, au choix.
Sans le Wallet (avant les clés), la même carte existe en page web (lien gardé sur le téléphone).

## Les prix (validés par le patron le 26/11/2026), sans TVA (עוסק פטור), sans engagement
- **Essentiel 79 ₪ / mois** · **Pro 129 ₪ / mois** (recommandé) · **Agenda 149 ₪ / mois** (Pro + prise de rendez-vous ou réservation de tables, ajoutée le 29/11/2026) · **Plusieurs boutiques 199 ₪ / mois** (2 à 3 adresses, agenda inclus pour chaque boutique, 29/11) · option **Assistant WhatsApp +99 ₪ / mois**.
- 1er mois offert, mise en place offerte, chevalet de comptoir en option 49 ₪.
- Pas de prix « à vie », pas d'offre « 10 premiers », pas de mois offerts à l'année.
- Sur le site : `prix.js` (sous l'accueil). Pour l'instant toutes les fonctions marchent pour tous : la limite Essentiel / Pro n'est pas encore appliquée dans l'appli.

## Vidéos de présentation (v3, 29/11/2026, validées par le patron)
- 3 versions × 2 langues dans `fidelite/video/` : `carte-fidelite-<lila|resto|barber>-<fr|he>.mp4` (≈ 1 min 38, voix Gemini Sulafat, musique synthétisée).
- Montage : `video/src/Fidelite3.tsx` (compositions `Fidelite3Lila`, `Fidelite3Resto`, `Fidelite3Barber` + `He`), son et minutage : `python3 video/scripts/fid3_mix.py`.
- Clips de l'appli filmés puis convertis en 60 i/s (fluide), téléphone centré, notifications propres à chaque métier.

## Demande de tampon avec validation (30/11/2026)
- Option du commerçant (onglet Tamponner, « Tampon en libre-service ») : le client scanne le QR du comptoir, appuie sur « Demander mon tampon » ; le commerçant voit « Demandes en attente » (son + vibration, liste mise à jour toutes les 4 s) et accepte ✓ ou refuse ✗.
- Anti-triche : une demande à la fois, 1 à 3 tampons acceptés par client et par jour (réglable), 6 demandes / jour max, une demande sans réponse expire au bout de 10 min.
- Commerces exemples : si personne ne valide dans les 8 s, la demande est acceptée toute seule (pour la démonstration).
- Base : `supabase/fidelite-v7-demande-tampon.sql` (table `fid_stamp_requests`, fonctions `fid_request_stamp`, `fid_request_status`, `fid_request_cancel`, `fid_pro_requests`, `fid_pro_request_decide`, `fid_pro_self_stamp`).
