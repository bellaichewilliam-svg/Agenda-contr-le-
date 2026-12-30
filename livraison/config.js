// ============================================================================
// CONFIGURATION — c'est le seul fichier à modifier pour personnaliser l'app.
// ============================================================================

window.CONFIG = {
  // --- Identité --------------------------------------------------------------
  businessName: "HOP! Livraison",
  businessNameHe: "הופ! משלוחים",
  // Adresse officielle du site : tous les liens et QR codes partagés y mènent
  // (même si l'appli est ouverte depuis l'ancienne adresse GitHub)
  siteUrl: "https://hop-livraison.vercel.app/",
  // Numéro WhatsApp du coursier, format international SANS "+" ni espaces.
  whatsapp: "972527790361",
  phoneDisplay: "052-779-0361",
  // Numéro de téléphone sur lequel les clients paient avec Bit
  bitPhone: "052-779-0361",
  // Notifications push (même appli fermée) : clé publique VAPID (la clé privée est dans Supabase, table push_config)
  push: { publicKey: "BD0sjiF6QaklSSq7MN4CBXrpBUUQdA_P6ux42nXBDg2Fjgr6U8NEgY3CVo9bI7BDFHGqOfMPw_lIaWwfdhdKHiA" },
  email: "contact@exemple.com",

  // --- Reçus (קבלה) : vos informations légales ------------------------------
  // Un עוסק פטור émet des reçus (קבלה), pas de חשבונית מס, et ne facture pas la TVA.
  // ⚠️ Ce fichier est public : n'écrivez ici que ce qui doit figurer sur un reçu.
  business: {
    legalName: "בלאיש ויליאם אברהם",
    tradeName: "HOP",
    status: "עוסק פטור",
    number: "332342807",
    address: "יהודה הלוי 20, נתניה",
    email: ""                 // email affiché sur le reçu (facultatif)
  },

  // --- Monnaie / pays --------------------------------------------------------
  currency: "₪",
  timezone: "Asia/Jerusalem",
  countryCode: "il",          // pour chercher les adresses (OpenStreetMap)
  phoneCountryPrefix: "972",  // ajouté aux numéros 05x… pour WhatsApp
  defaultLang: "fr",          // "fr" ou "he" (sinon langue du téléphone)

  // --- Horaires (0 = dimanche … 6 = samedi) : [ouverture, fermeture] ou null --
  hours: {
    0: [8, 23], 1: [8, 23], 2: [8, 23], 3: [8, 23], 4: [8, 23],
    5: [8, 14],
    6: null
  },
  minLeadMinutes: 30,         // délai minimum pour une course programmée

  // --- Villes desservies : le prix se calcule entre les centres-villes -------
  cities: [
    { id: "netanya",      fr: "Netanya",        he: "נתניה",        lat: 32.3215, lon: 34.8532 },
    // Sharon (grille de prix du groupe, colonnes moto / voiture)
    { id: "nordia",       fr: "Nordia",         he: "נורדיה",       lat: 32.3122, lon: 34.8935 },
    { id: "havatselet",   fr: "Havatselet HaSharon", he: "חבצלת השרון", lat: 32.3600, lon: 34.8640, aliases: ["Havatselet Hasharon"] },
    { id: "beit-yitzhak", fr: "Beit Yitzhak",   he: "בית יצחק",     lat: 32.3280, lon: 34.8870, aliases: ["בית יצחק-שער חפר", "Beit Yitzhak-Sha'ar Hefer"] },
    { id: "yakum",        fr: "Yakum",          he: "יקום",         lat: 32.2490, lon: 34.8410, aliases: ["Yaqum"] },
    { id: "wingate",      fr: "Wingate",        he: "וינגייט",      lat: 32.2770, lon: 34.8340, aliases: ["מכון וינגייט", "Wingate Institute"] },
    { id: "even-yehuda",  fr: "Even Yehuda",    he: "אבן יהודה",    lat: 32.2700, lon: 34.8870, aliases: ["Even Yehuda"] },
    { id: "kadima",       fr: "Kadima-Tzoran",  he: "קדימה-צורן",   lat: 32.2780, lon: 34.9150, aliases: ["Kadima Zoran", "Kadima"] },
    // Lev HaSharon (patron, 19/11 : demandé par une cliente) : le conseil régional et ses villages, 80 ₪ depuis Netanya (patron, 29/11 : 55 → 80)
    { id: "lev-hasharon", fr: "Lev HaSharon",   he: "לב השרון",     lat: 32.2960, lon: 34.9260, aliases: ["Lev Hasharon", "Lev HaSharon", "מועצה אזורית לב השרון", "Lev HaSharon Regional Council", "צור משה", "Tzur Moshe", "כפר יעבץ", "Kfar Yabetz", "חירות", "Herut", "עין ורד", "Ein Vered", "עין שריד", "Ein Sarid", "בני דרור", "Bnei Dror", "גאולים", "Geulim", "תנובות", "Tnuvot", "ינוב", "Yanuv", "כפר הס", "Kfar Hess"] },
    { id: "pardesia",     fr: "Pardesia",       he: "פרדסיה",       lat: 32.3060, lon: 34.9090 },
    { id: "kfar-yona",    fr: "Kfar Yona",      he: "כפר יונה",     lat: 32.3170, lon: 34.9350 },
    { id: "tel-mond",     fr: "Tel Mond",       he: "תל מונד",      lat: 32.2550, lon: 34.9180 },
    { id: "beit-yanai",   fr: "Beit Yanai / Kfar Vitkin", he: "בית ינאי / כפר ויתקין", lat: 32.3820, lon: 34.8680, aliases: ["בית ינאי", "Beit Yanai", "כפר ויתקין", "Kfar Vitkin"] },
    { id: "shefayim",     fr: "Shefayim",       he: "שפיים",        lat: 32.2230, lon: 34.8240 },
    { id: "emek-hefer",   fr: "Emek Hefer",     he: "עמק חפר",      lat: 32.3700, lon: 34.9000, aliases: ["מועצה אזורית עמק חפר", "Emek Hefer Regional Council", "Hefer Valley"] },
    { id: "nitzanei-oz",  fr: "Nitzanei Oz",    he: "ניצני עוז",    lat: 32.3060, lon: 35.0090 },
    { id: "shaar-efraim", fr: "Sha'ar Efraim",  he: "שער אפרים",    lat: 32.2650, lon: 35.0000, aliases: ["Shaar Efraim", "שער אפריים"] },
    { id: "hadera",       fr: "Hadera",         he: "חדרה",         lat: 32.4340, lon: 34.9190, aliases: ["גבעת אולגה", "אולגה", "Givat Olga", "Olga"] },
    { id: "or-akiva",     fr: "Or Akiva",       he: "אור עקיבא",    lat: 32.5080, lon: 34.9200, aliases: ["Or Aqiva"] },
    { id: "caesarea",     fr: "Césarée",        he: "קיסריה",       lat: 32.5190, lon: 34.9040, aliases: ["Caesarea", "Qesarya"] },
    { id: "kalansawe",    fr: "Kalansawe",      he: "קלנסווה",      lat: 32.2850, lon: 34.9810, aliases: ["Qalansawe", "קלנסואה"] },
    { id: "tira",         fr: "Tira",           he: "טירה",         lat: 32.2340, lon: 34.9500, aliases: ["At-Tira", "Et Tira"] },
    { id: "raanana",      fr: "Ra'anana",       he: "רעננה",        lat: 32.1848, lon: 34.8713, aliases: ["Raanana"] },
    { id: "kfar-saba",    fr: "Kfar Saba",      he: "כפר סבא",      lat: 32.1750, lon: 34.9070, aliases: ["Kefar Sava", "Kfar Sava"] },
    { id: "hod-hasharon", fr: "Hod HaSharon",   he: "הוד השרון",    lat: 32.1500, lon: 34.8880, aliases: ["Hod Hasharon"] },
    { id: "herzliya",     fr: "Herzliya",       he: "הרצליה",       lat: 32.1624, lon: 34.8443, aliases: ["Herzliyya", "Herzliya Pituah", "הרצליה פיתוח"] },
    { id: "ramat-hasharon", fr: "Ramat HaSharon", he: "רמת השרון",  lat: 32.1460, lon: 34.8390 },
    { id: "tel-aviv", zone: "tlv",     fr: "Tel Aviv",       he: "תל אביב",      lat: 32.0853, lon: 34.7818, aliases: ["Tel Aviv-Yafo", "Tel Aviv-Jaffa", "Jaffa", "יפו"] },
    { id: "ramat-gan", zone: "tlv",    fr: "Ramat Gan",      he: "רמת גן",       lat: 32.0823, lon: 34.8107 },
    { id: "givatayim", zone: "tlv",    fr: "Givatayim",      he: "גבעתיים",      lat: 32.0722, lon: 34.8120, aliases: ["Giv'atayim", "Givataim"] },
    { id: "bnei-brak", zone: "tlv",    fr: "Bnei Brak",      he: "בני ברק",      lat: 32.0807, lon: 34.8338, aliases: ["Bene Beraq", "Bnei Brak"] },
    { id: "petah-tikva", zone: "petah-tikva",  fr: "Petah Tikva",    he: "פתח תקווה",    lat: 32.0840, lon: 34.8878, aliases: ["Petah Tiqwa", "Petach Tikva", "Petah Tikva"] },
    { id: "holon", zone: "tlv",        fr: "Holon",          he: "חולון",        lat: 32.0158, lon: 34.7874, closed: true },
    { id: "bat-yam", zone: "tlv",      fr: "Bat Yam",        he: "בת ים",        lat: 32.0171, lon: 34.7454 },
    { id: "rishon", zone: "rishon",       fr: "Rishon LeZion",  he: "ראשון לציון",  lat: 31.9730, lon: 34.7925, aliases: ["Rishon LeTsiyyon", "Rishon Lezion"] }
  ],
  homeCity: "netanya",

  // --- Zones de livraison : le Sharon, Tel Aviv – Gush Dan, Petah Tikva, Rishon ---
  // Les villes sans « zone » sont dans le Sharon. active: false ferme une zone ; closed: true sur une ville la ferme seule
  // Seule HaSharon est ouverte ici ; le patron ouvre ou ferme les autres depuis son espace (« 🗺️ Zones ouvertes »,
  // settings.zones_open), ce qui prend le pas sur ces valeurs.
  // Zones de TRAVAIL des livreurs (à part de ce que les clients peuvent commander) : seulement le Sharon / Netanya
  // pour l'instant ; les autres zones s'affichent « à venir » dans l'appli livreur (règle du patron, 05/11/2026).
  // Les courses vers Tel Aviv… restent possibles côté client (settings.zones_open) : le patron les accepte lui-même.
  riderZones: ["sharon"],
  zones: [
    { id: "sharon",      fr: "HaSharon",                he: "השרון",                active: true },
    { id: "tlv",         fr: "Tel Aviv – Gush Dan",     he: "תל אביב – גוש דן",      active: false },
    { id: "petah-tikva", fr: "Petah Tikva",             he: "פתח תקווה",            active: false },
    { id: "rishon",      fr: "Rishon LeZion & Shfela",  he: "ראשון לציון והשפלה",   active: false }
  ],
  // Regroupement : deux courses d'un coup quand les arrivées sont proches (mêmes règles que la base, pair_ok)
  grouping: { dropKm: 1.2, pickupKm: 0.6, shopsKm: 1.5, minutes: 15, detourKm: 1, maxOrders: 3, maxBags: 4 },
  // Boutiques HOP! : c'est le livreur HOP! qui fait les courses (achat : 25 ₪ dans Netanya + 5 ₪, minutes d'achats comprises,
  // puis l'attente annoncée ; 6 articles compris, puis +2 ₪ l'article). Pendant ses achats, il peut prendre d'autres commandes
  // du même magasin : 3 au plus en tout, s'il reste de la place dans le top case, et si sa plus ancienne course en cours a été
  // acceptée il y a moins de hopJoinMinutes min. Mêmes règles dans la base (supabase/hop-boutiques-achat.sql).
  hopShops: ["HOPCARREFOUR", "HOPBOOOM", "HOPPANZER", "HOPRAMILEVY", "HOPVICTORY", "HOPLALINE", "HOPLAHAV", "HOPYOHANANOF", "HOPOSHERAD", "HOPTIVTAAM", "HOPUNIVERSE", "HOPSHUFERSAL", "HOPMAXSTOCK"],
  // Boutiques HOP! où l'on achète aussi tout ce qui n'est pas dans la liste (le client l'écrit dans la note)
  hopAnyItem: ["HOPLALINE"],
  // Commerces où l'on livre toujours sur créneau (le calendrier de la semaine s'ouvre : jour + heure)
  slotShops: ["HOPROLADIN"],
  hopJoinMinutes: 15,   // shopsKm : départs de commerces différents ; maxBags : place dans le top case
  // Heures de pointe habituelles, affichées aux livreurs
  peakHours: { fr: "12\u00a0h–14\u00a0h et 18\u00a0h–21\u00a0h", he: "12:00–14:00 ו-18:00–21:00" },

  // --- Tarifs ----------------------------------------------------------------
  // Prix depuis/vers votre ville : fixés à la main ci-dessous.
  // fixedFromHome = scooter / moto (petit et moyen colis), fixedCarFromHome = voiture
  // (gros colis). Sharon : grille de prix du groupe. Autres trajets : base + perKm
  // × distance à vol d'oiseau, arrondi à 5 ₪.
  // (patron, 30/12) taxi retiré partout : ouvert false. Pour le remettre : ouvert true.
  // Taxi moto (22/12) : réglé sur 3 prix Yango du patron (nuit, 22/12 2 h : IKEA 70,7 ; Kfar Yona 74 ; Tel Aviv 214,3), prix d'un taxi estimé (prise en charge + km de route,
  // minimum), moins 20 %. Distance de route ≈ vol d'oiseau × road. ouvert:false = page visible seulement par son lien.
  // minPrice : jamais moins de 35 ₪, même un petit trajet en ville (patron, 22/12)
  taxiMoto: { ouvert: false, base: 29, perKm: 5, minTaxi: 40, off: 0.20, road: 1.3, minPrice: 35 },
  pricing: {
    // Course prête : prix fixe. Si le livreur attend sur place (commande pas prête) ou fait les achats :
    // minutes offertes, puis un supplément par tranche commencée, plafonné ; versé en entier au livreur.
    // (En ligne : wait_free_min, wait_step_min, wait_step_price, wait_max dans la table settings.)
    waiting: { freeMinutes: 5, stepMinutes: 1, stepPrice: 1, max: 60 },
    // Pas encore de voiture : l'option « Gros colis » est cachée. Mettez true pour l'ouvrir
    // (les prix voiture ci-dessous sont déjà prêts).
    carAvailable: false,
    // Vaisselle au mikvé (tevilat kelim, patron 18/11) : prix fixe, aller-retour chez le client + le service (on trempe pour lui)
    mikve: { trip: 35, service: 50 },
    fixedFromHome: {
      "netanya": 25,
      "nordia": 35, "havatselet": 40, "beit-yitzhak": 40, "yakum": 40,
      "wingate": 50, "even-yehuda": 50, "kadima": 50, "lev-hasharon": 80, "kfar-yona": 50, "pardesia": 50, "tel-mond": 50, "beit-yanai": 50,
      "shefayim": 60, "emek-hefer": 70, "nitzanei-oz": 80,
      "shaar-efraim": 100, "hadera": 100, "raanana": 100, "kfar-saba": 100, "herzliya": 100, "hod-hasharon": 100,
      "ramat-hasharon": 110, "or-akiva": 120, "caesarea": 120, "kalansawe": 130, "tira": 150,
      "tel-aviv": 120, "ramat-gan": 120, "givatayim": 120, "bnei-brak": 120, "petah-tikva": 120,
      "holon": 145, "bat-yam": 145, "rishon": 160
    },
    fixedCarFromHome: {
      "netanya": 40,
      "nordia": 50, "havatselet": 50, "beit-yitzhak": 50, "yakum": 50,
      "wingate": 80, "even-yehuda": 60, "kadima": 60, "kfar-yona": 60, "pardesia": 70, "tel-mond": 60, "beit-yanai": 60,
      "shefayim": 80, "emek-hefer": 80, "nitzanei-oz": 100,
      "shaar-efraim": 120, "hadera": 120, "raanana": 120, "kfar-saba": 120, "herzliya": 120, "hod-hasharon": 120,
      "ramat-hasharon": 130, "or-akiva": 140, "caesarea": 140, "kalansawe": 150, "tira": 170
    },
    base: 25,
    perKm: 3.5,
    roundTo: 5,
    minimum: 25,
    sizes: {
      petit: 0,     // enveloppe, sac, petit colis (< 5 kg)
      moyen: 10,    // 5 à 15 kg
      gros: 25      // 15 à 30 kg (voiture) — remplacé par fixedCarFromHome quand il existe
    },
    express: 20,        // en moins d'une heure
    pickupPoint: 5,     // « Récupérer un colis » (poste, Super-Pharm, point relais, colis prêt) : +5 ₪, soit 30 ₪ dans Netanya (règle du patron, 04/11) ; l'attente au-delà de 10 min reste payée au temps
    purchase: 5,        // « J'achète pour vous » : 5 ₪ pour l'arrêt et l'achat, toujours (même sans queue, même un paquet de cigarettes) ;
    purchaseMinutes: 5, // 5 min sur place comprises, puis 1 ₪ la minute (attente habituelle). En ligne : settings.purchase_min
    // Vrai achat en boutique (vêtements, sandwich pas commandé, pharmacie, boulangerie, cadeaux, bébé, animaux, maison…) :
    // 8 ₪, 8 min sur place comprises (sans file d'attente), puis l'attente annoncée avec photo. En ligne : settings.purchase_min_shop.
    // Le prix « petit achat » ci-dessus reste pour la makolet / le supermarché et les cigarettes (rayons purchaseSmall).
    // Fleuriste (rayon « gift ») : faire composer un bouquet = petit achat (+5 ₪, 5 min comprises, puis l'attente) ;
    // bouquet déjà commandé et prêt = simple retrait au prix de la livraison (bouton « déjà prête » du devis).
    purchaseShop: 5, purchaseShopMinutes: 8,   // (patron, 30/11) achat en boutique : 5 ₪ comme le petit achat (8 min sur place gardées)
    purchaseSmall: ["shop", "tabac", "tabacMix", "gift"],   // tabacMix : cigarettes + autre chose (patron, 30/11) = petit achat +5 ₪
    // (patron, 12/11) Rayons sans supplément d'achat : makolet (boisson, lait…) et tabac = le prix de la livraison seul
    purchaseFree: ["shop", "tabac"],
    // Articles cochés dans les rayons (pharmacie, makolet, boulangerie, tabac & alcool) : 10 compris dans le prix,
    // puis +2 ₪ par article (1 ₪ pour le livreur, 1 ₪ pour HOP!, retiré de son crédit), 24 au plus ;
    // place dans le top case (40 × 40 × 35 cm, 15 kg) : 30 « places » (un article = 1 à 4 selon sa taille).
    // (La base compte la part HOP! de la même façon : orders_money_guard.)
    purchaseItems: { included: 10, max: 24, extraCourier: 1, extraHop: 1, topcase: 30 },
    // Boutiques HOP! (hopShops) : 6 articles compris, puis les mêmes +2 ₪ l'article, même maximum, même top case
    hopIncluded: 6,
    // (patron, 30/12) « Si on fait les courses au supermarché, c'est 35 ₪ » : livraison + achat, partout dans la ville (puis +2 ₪ l'article après 6)
    marketPrice: 35,
    extraStop: 10,      // (ancien) par arrêt supplémentaire sans adresse
    // Arrêt en plus, avec son adresse : sur le chemin (détour d'au plus onWayKm km) → onWayPercent % du
    // prix d'une course ; sinon le prix d'une course (base). Au plus maxStops arrêts.
    stop: { onWayKm: 1.5, onWayPercent: 50, maxStops: 2 },
    returnTripPercent: 50,
    // (10/11 : zone ancienne élargie d'un point pour englober BOOOM, האורזים 42 — accord du patron)
    // Zones à part de Netanya : une course entre la ville et une de ces zones (ou d'une zone à l'autre)
    // coûte price au lieu du prix « dans Netanya », dans les deux sens ; dans la même zone, prix normal.
    // Sauf si un livreur libre est déjà dans la zone (course pour maintenant) : prix normal. nearKm = la marge de
    // l'arrondi des positions des livreurs (≈ 150 m, pour leur vie privée), pas plus. Contours : vraies limites (Overture Maps / OpenStreetMap), élargies de ≈ 30 m, en [lat, lon].
    areas: {
      price: 30,
      nearKm: 0.2,
      // (patron, 30/11 : « la distance, c'est 30 ») plus de prix normal quand un livreur est tout près : toujours 30 ₪
      nearDiscount: false,
      list: [
        { id: "ezor-hadash", city: "netanya", fr: "zone industrielle nouvelle (Poleg)", he: "אזור התעשייה החדש (פולג)",
          poly: [[32.2871, 34.85984], [32.2898, 34.86043], [32.29326, 34.86179], [32.29299, 34.86693], [32.29128, 34.86751], [32.28665, 34.8673], [32.28314, 34.86661], [32.27362, 34.86364], [32.27191, 34.85986], [32.27274, 34.85722], [32.27398, 34.85541]] },
        { id: "ezor-yashan", city: "netanya", fr: "zone industrielle ancienne", he: "אזור התעשייה הישן",
          poly: [[32.32271, 34.88286], [32.31838, 34.88238], [32.31103, 34.87611], [32.31192, 34.87299], [32.31245, 34.87274], [32.31325, 34.87312], [32.31357, 34.87244], [32.31416, 34.87232], [32.31385, 34.8708], [32.31473, 34.87065], [32.31607, 34.86869], [32.318, 34.8689], [32.31987, 34.87014], [32.32447, 34.87065], [32.32364, 34.8745], [32.32303, 34.88262]] },
        // Quartier Agamim (limites OpenStreetMap) : 30 ₪ depuis le reste de Netanya
        { id: "agamim", city: "netanya", fr: "Agamim", he: "אגמים",
          poly: [[32.28767, 34.84679], [32.28769, 34.84878], [32.28777, 34.85491], [32.288, 34.85526], [32.28755, 34.8572], [32.28805, 34.85782], [32.28832, 34.85811], [32.28853, 34.85851], [32.28862, 34.85903], [32.28882, 34.85943], [32.28903, 34.85964], [32.28933, 34.85982], [32.29063, 34.86023], [32.29094, 34.8588], [32.29153, 34.85871], [32.29198, 34.85869], [32.29255, 34.85842], [32.29316, 34.8581], [32.29403, 34.85758], [32.29478, 34.85701], [32.29401, 34.85594], [32.29411, 34.85422], [32.29321, 34.85366], [32.29321, 34.85234], [32.29327, 34.84857], [32.29209, 34.84899], [32.29052, 34.84954], [32.28988, 34.84948], [32.2884, 34.84898], [32.28841, 34.84684]] },
        // Neot Shaked et Ir Yamim (sud de Netanya, limites OpenStreetMap) : 30 ₪ depuis le reste de la ville, comme Agamim
        { id: "neot-shaked", city: "netanya", fr: "Neot Shaked", he: "נאות שקד",
          poly: [[32.29328, 34.8392], [32.29302, 34.84071], [32.29322, 34.84115], [32.29311, 34.84195], [32.2934, 34.84202], [32.29337, 34.84873], [32.29309, 34.84881], [32.29309, 34.85263], [32.29835, 34.85366], [32.29983, 34.84874], [32.30056, 34.84555], [32.30093, 34.84411], [32.30131, 34.84331], [32.30183, 34.84257], [32.29915, 34.84093], [32.2941, 34.83928]] },
        { id: "ir-yamim", city: "netanya", fr: "Ir Yamim", he: "עיר ימים",
          poly: [[32.28, 34.83683], [32.27965, 34.83686], [32.27903, 34.83709], [32.27666, 34.83859], [32.27524, 34.83972], [32.27481, 34.84045], [32.27431, 34.84056], [32.27402, 34.84123], [32.27537, 34.8444], [32.27816, 34.84972], [32.28374, 34.84523], [32.2828, 34.84277]] },
        { id: "kiryat-hasharon", city: "netanya", fr: "Kiryat HaSharon", he: "קריית השרון",
          poly: [[32.31112, 34.87618], [32.30354, 34.87413], [32.30273, 34.88054], [32.30227, 34.88248], [32.30187, 34.88263], [32.29873, 34.87987], [32.29836, 34.87892], [32.29537, 34.87823], [32.29425, 34.86885], [32.31055, 34.86942], [32.31081, 34.87204], [32.31192, 34.87207], [32.31214, 34.87241]] }
      ]
    }
  },

  // --- Livreurs partenaires --------------------------------------------------
  platform: {
    // Commission sur les courses que l'appli apporte au livreur : commissionPercent % du prix,
    // au moins commissionPerCourse, arrondie au demi-shekel : 25 ₪ → 4 ₪, 50 ₪ → 7,50 ₪, 100 ₪ → 15 ₪
    // (en ligne : settings.commission_pct et settings.commission_min). Les clients paient le livreur directement ;
    // la commission est déduite du crédit HOP que le livreur recharge à l'avance.
    commissionPerCourse: 3,
    commissionPercent: 15,
    // Courses de son réseau (un commerce qu'il a amené) : networkPercent %, au moins networkMin
    // 25 ₪ → 2 ₪, 100 ₪ → 8 ₪ (en ligne : settings.network_pct et settings.network_min)
    networkPercent: 8,
    networkMin: 2,
    // Pourboires proposés au client après la livraison : 100 % pour le livreur
    tips: [5, 10, 15, 20],
    // Après ce nombre de courses refusées d'affilée (refus ou pas de réponse en 40 s), le livreur passe
    // hors ligne tout seul ; il repasse en ligne quand il est prêt (en ligne : settings.decline_streak_max)
    declineStreakMax: 3,
    // En service : on reste en ligne ce nombre de minutes sans nouvelle position (le temps d'être sur Waze)
    // ; « Terminer le service » met hors ligne tout de suite (en ligne : settings.duty_grace_min)
    dutyGraceMinutes: 60,
    // Au-delà de ce solde dû (commissions − courses payées à HOP − bonus), le livreur ne
    // peut plus accepter de course tant qu'il n'a pas réglé (en ligne : settings.max_debt)
    maxDebt: 50,
    // Courses proposées d'abord au livreur en service le plus proche, puis au 2e après
    // ces secondes, puis à tous (en ligne : settings.wave_seconds)
    waveSeconds: 45,
    // « Livré » accepté seulement si le livreur est à moins de ces mètres de l'adresse
    // de livraison (position GPS du téléphone ; en ligne : settings.deliver_radius)
    deliverRadius: 200,
    settlementDay: 0          // jour du paiement hebdomadaire (0 = dimanche)
  },

  // --- Commerces partenaires amenés par les livreurs ---------------------------
  // Le livreur qui amène un commerce gagne bonusPerDelivery à chaque course livrée
  // au départ de ce commerce (même si un autre livreur la fait), tant qu'il reste
  // actif (au moins une livraison dans les activeDays derniers jours), et a
  // priorityMinutes d'avance pour prendre ces courses. Le bonus est déduit de sa
  // commission chaque semaine. (En ligne : colonnes referral_bonus et
  // priority_minutes de la table settings.)
  partners: {
    // Programme « Gagner plus » côté livreur (amener des commerces, avantages réseau, bonus) :
    // caché tant que le patron ne le débloque pas. true pour le remettre.
    courierProgram: false,
    bonusPerDelivery: 2,
    priorityMinutes: 3,
    // Bonus versés seulement si le parrain a livré au moins une course ces N derniers jours
    // (en ligne : settings.referral_active_days)
    activeDays: 21,
    // Niveaux du livreur selon le nombre de commerces amenés
    levels: [
      { min: 1, name: "🌱 Premier commerce" },
      { min: 3, name: "🔥 Chasseur" },
      { min: 5, name: "🚀 Ambassadeur" },
      { min: 10, name: "👑 Légende HOP!" }
    ],
    kinds: ["restaurant", "boutique", "pharmacie", "bureau", "autre"],
    // Catalogue HOP! Pro : catégories proposées au commerce selon son type (il les renomme comme il veut)
    catalogCategories: {
      restaurant: ["Entrées · מנות ראשונות", "Plats · מנות עיקריות", "Desserts · קינוחים", "Boissons · שתייה"],
      boutique: ["Nouveautés · חדש", "Vêtements · ביגוד", "Accessoires · אביזרים", "Promotions · מבצעים"],
      pharmacie: ["Pharmacie · בית מרקחת", "Hygiène · היגיינה", "Bébé · תינוקות", "Beauté · יופי"],
      bureau: ["Fournitures · ציוד משרדי", "Impression · הדפסה"],
      autre: ["Produits · מוצרים", "Promotions · מבצעים"]
    },
    // Carnet pro : 10 courses dans Netanya payées d'avance (en ligne : settings.carnet_unit = price / courses)
    // offered: false = le carnet n'est plus proposé aux commerces (mis de côté par le patron, pour une promo de relance) ;
    // les commerces qui en ont encore l'utilisent normalement. Remettre true pour le proposer de nouveau.
    carnet: { courses: 10, price: 200, offered: false }
  },

  // HOP! Pro : abonnement mensuel des commerces (0 % de commission sur leurs ventes). Leurs clients
  // commandent dans l'appli ; le commerce paie une part fixe de chaque livraison (shopShare, dont hopShare
  // pour HOP), le client paie le reste (25 − 10 = 15 ₪ dans Netanya) ; le livreur est envoyé leadMinutes
  // avant que ce soit prêt. Le livreur qui a amené le commerce touche referrerPercent % de chaque mois
  // d'abonnement payé, pendant referrerMonths mois.
  // (En ligne : pro_monthly, pro_shop_share, pro_hop_share, pro_lead_min, pro_referrer_pct, pro_referrer_months.)
  // hopShareClient : part de HOP quand le commerce a choisi « le client paie la livraison » : 0 (était 1 ₪, pris sur le crédit du livreur)
  pro: { monthly: 299, shopShare: 12, hopShare: 2, hopShareClient: 0, leadMinutes: 8, prepChoices: [10, 15, 20, 30], referrerPercent: 0, referrerMonths: 12 },   // part livreur des abonnements : 0 % tant que le patron ne la débloque pas (était 20 %)

  // Rangées de commerces sur l'accueil (valeur de départ) : le patron les allume ou les éteint lui-même dans
  // Espace patron → 🏪 Commerces → « 🏠 Accueil des clients » (enregistré dans settings.home_rows)
  homeRows: { popular: false, fresh: false, all: false },

  // Messages prêts à envoyer aux livreurs depuis l'espace patron
  courierMessages: [
    { kind: "rush", text: "🔥 Ça vaut le coup de sortir : beaucoup de commandes en ce moment !" },
    { kind: "rush", text: "🍔 Rush du soir à Netanya : passez en ligne maintenant !" },
    { kind: "info", text: "🌧️ Il pleut : prudence sur la route, prenez votre temps." },
    { kind: "info", text: "📍 Des courses attendent au centre-ville de Netanya." },
    { kind: "info", text: "😴 Calme pour le moment, pas besoin de sortir." }
  ],

  // --- Offres de lancement ----------------------------------------------------
  promos: {
    // Codes promo : percent (avec max) ou amount ; firstOrderOnly = 1re commande
    codes: {
      // Bienvenue : -10 ₪ (Netanya → Netanya à 15 ₪), une seule fois par numéro / téléphone / IP
      BIENVENUE: { amount: 10, firstOrderOnly: true, welcome: true },
      BRUCHIM:   { amount: 10, firstOrderOnly: true, welcome: true },  // « Bienvenue » en hébreu
      NETANYA:   { amount: 5 }
    },
    // Première course à prix réduit (BIENVENUE / BRUCHIM) : arrêtée par le patron le 05/11/2026 (welcomeOn: false)
    welcomeOn: false,
    // Parrainage : chaque client a un code AMI + 4 derniers chiffres de son téléphone
    referral: { prefix: "AMI", amount: 10 },
    // Carte de fidélité : la Nième course est offerte (jusqu'à max ₪)
    // Carte de fidélité (une course offerte toutes les 10) : arrêtée par le patron le 01/11/2026 (on: false)
    loyalty: { every: 10, max: 30, on: false },
    // Offres professionnelles affichées sur la page (commande par WhatsApp) ; la ligne du carnet seulement si partners.carnet.offered
    business: [
      { fr: "Commerces et restaurants : la course dans Netanya, à l'unité, 0 % sur vos ventes", he: "עסקים ומסעדות: משלוח בתוך נתניה, לפי משלוח, 0% מהמכירות", price: { fr: "25 ₪", he: "25 ₪" } },
      // Abonnement du catalogue en ligne (prix : pro.monthly)
      { pro: true, fr: "HOP! Pro : votre catalogue en ligne, vos clients commandent chez vous (abonnement)", he: "HOP! Pro: הקטלוג שלכם באפליקציה, הלקוחות מזמינים אצלכם (מנוי)" },
      { carnet: true, fr: "Carnet pro de 10 courses dans Netanya, au lieu de 250 ₪ (25 ₪ × 10)", he: "כרטיסייה לעסקים: 10 משלוחים בתוך נתניה, במקום 250 ₪ (25 ₪ × 10)", price: { fr: "200 ₪ les 10", he: "200 ₪ ל-10" } },
      { fr: "Tournée quotidienne fixe (avocats, comptables, labos)", he: "סבב יומי קבוע (עורכי דין, רואי חשבון, מעבדות)", price: { fr: "sur devis", he: "בהצעת מחיר" } }
    ]
  },

  // --- Base de données en ligne (Supabase, gratuit) --------------------------
  // Vide = mode démo (commandes envoyées par WhatsApp, pas de suivi à distance).
  // Base en ligne (clé publique « anon » : faite pour être dans le site, la sécurité est dans les règles de la base)
  supabase: {
    url: "https://qwabzgmlpkazzvwhzfki.supabase.co",
    anonKey: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF3YWJ6Z21scGthenp2d2h6ZmtpIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTI0MTQ3MDAsImV4cCI6MjEwNzk5MDcwMH0.O-MhDJnHp8h8XamlgwEL_Bxm3EIzQufySPwAiGLRrOs"
  },
  demoAdminPin: "1234"
};

// Ancienne adresse (GitHub) : on passe tout de suite à l'adresse officielle, même page (l'espace livreur
// et l'espace patron y ont leur propre adresse, pour s'installer comme des applis à part)
(function () {
  // Sur le site officiel : l'appli client vit dans /app/, l'espace livreur dans /livreur/, le patron dans /patron/
  // (trois applis séparées : Android installe chacune avec son icône, sans les confondre)
  if (/\.vercel\.app$/.test(location.hostname) && !/^\/(app|livreur|patron)\//.test(location.pathname)) {
    const page = location.pathname.split("/").pop() || "";
    const to = page === "coursier.html" ? "/livreur/" : page === "admin.html" ? "/patron/" : "/app/" + (page === "index.html" ? "" : page);
    location.replace(to + location.search + location.hash);
    return;
  }
  if (!/\.github\.io$/.test(location.hostname)) return;
  const page = location.pathname.split("/").pop() || "index.html";
  const to = page === "coursier.html" ? "livreur/" : page === "admin.html" ? "patron/" : "app/" + (page === "index.html" ? "" : page);
  location.replace(window.CONFIG.siteUrl + to + location.search + location.hash);
})();
