// ============================================================================
// Recherche d'adresses et d'enseignes pendant la frappe (Photon, données
// OpenStreetMap, gratuit, sans clé). Le client choisit dans la liste : on
// garde l'adresse exacte, ses coordonnées, la ville et le nom de l'enseigne.
// ============================================================================

(function () {
"use strict";

const API = "https://photon.komoot.io/api/";
// Israël (pour ne proposer que des adresses du pays)
const BBOX = "34.2,29.4,35.95,33.4";
// Catégories OpenStreetMap qui correspondent à une enseigne / un lieu nommé
const POI_KEYS = ["amenity", "shop", "office", "tourism", "healthcare", "leisure", "craft", "building", "public_transport", "aeroway"];

let lastOk = false;   // le service a répondu au moins une fois
const cache = {};
let near = null;      // position du client (pour classer les enseignes de la plus proche à la plus loin)
let local = null;     // enseignes connues de HOP (commerces partenaires), proposées en premier

function km(a, b) {
  const R = 6371, r = x => x * Math.PI / 180;
  const h = Math.sin(r(b.lat - a.lat) / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(r(b.lon - a.lon) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function distText(p) {
  if (!near || p.lat == null) return "";
  const d = km(near, p);
  return d < 1 ? `${Math.max(50, Math.round(d * 20) * 50)} m` : `${d.toFixed(1).replace(".", ",")} km`;
}

// Adresse hors d'Israël ou écrite en arabe (Jordanie, Cisjordanie…) : jamais proposée
const FOREIGN = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;
function foreign(p) {
  return (p.cc && p.cc !== "IL") || FOREIGN.test([p.label, p.brand, p.street, p.city].join(" "));
}

function normalize(s) {
  return String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\s'’"\-־.]/g, "");
}

// Ville de la liste config.js correspondant au nom renvoyé par la carte
function matchCity(name) {
  const n = normalize(name);
  if (!n) return null;
  const c = CONFIG.cities.find(c => [c.fr, c.he, c.id, ...(c.aliases || [])].some(x => {
    const v = normalize(x);
    return v && (n === v || n.startsWith(v) || v.startsWith(n));
  }));
  return c ? c.id : null;
}

function toPlace(f) {
  const p = f.properties || {};
  const [lon, lat] = f.geometry.coordinates;
  const isPoi = POI_KEYS.includes(p.osm_key) && p.name && p.osm_value !== "yes";
  const streetLine = [p.street || (!isPoi && p.type !== "city" ? p.name : ""), p.housenumber].filter(Boolean).join(" ");
  const city = p.city || p.town || p.village || p.locality || p.district || p.county || "";
  return {
    lat, lon, city, type: p.type, cc: String(p.countrycode || "").toUpperCase(),
    streetName: p.street || (!isPoi ? p.name : "") || "",
    housenumber: p.housenumber || "",
    cityId: matchCity(city) || matchCity(p.district) || matchCity(p.county),
    brand: isPoi ? p.name : null,
    poi: isPoi,   // commerce trouvé sur la carte : HOP! l'apprend s'il n'est pas dans son annuaire
    osm: isPoi && p.osm_id ? { type: p.osm_type, id: p.osm_id } : null,
    street: streetLine || p.name || "",
    exact: !!(p.housenumber || isPoi),
    // Le numéro a sa propre case : il n'est pas répété dans le libellé
    // (sauf pour une enseigne : son adresse complète est affichée telle quelle)
    label: [isPoi ? p.name : null, isPoi ? streetLine : p.street || p.name, city].filter(Boolean).join(", ")
  };
}

// ---------------------------------------------------------------------------
// Annuaire HOP! des commerces (annuaire.json : restaurants, makolets, épiceries…
// de Netanya, avec adresse, téléphone et position) : cherché en premier, tout de
// suite, même si un commerce n'est pas sur la carte. Chargé à la première recherche.
// ---------------------------------------------------------------------------
let dir = null;
// Deux fiches du même commerce (même adresse, même point, un mot du nom en commun : « Pizzeria La Italia » et
// « La Italia Netanya ») : on n'en garde qu'une, l'autre nom servant encore à la recherche
// (les mots génériques ne comptent pas : pizza, burger, café, casher, le nom de la ville… ; même nom = même commerce)
const GENERIC_WORDS = new RegExp("^(netanya|נתניה|natanya|ltd|בעמ|the|la|le|les|de|du|des|bar|cafe|café|coffee|קפה|pizza|pizzeria|פיצריה|פיצה|מסעדת|מסעדה|restaurant|burger|בורגר|המבורגר|falafel|פלאפל|houmous|hummus|חומוס|chawarma|shawarma|שווארמה|schnitzel|שניצל|sushi|סושי|grill|גריל|kitchen|bakery|מאפייה|express|chicken|kebab|קבב|snack|shop|traiteur|קייטרינג|כשר|casher|kosher|zone|industrielle|center|centre|mall|קניון|herzl|הרצל|saveurs|maman|chef|house|street|salad|סלט|בריבוע|carré|carrée|bourekas|בורקס|פוקי|poke|baba|באבא|מאמא|mama|קדימה|כפר|יונה|אבן|יהודה|kadima|pita|פיתה|brochettes|שיפודי|tabun|טאבון|fricassé|פריקסה|הפריקסה)$");
const normName = v => String(v || "").toLowerCase().replace(/[^a-z\u00e0-\u00ff\u0590-\u05ff0-9]/g, "");
const nameWords = e => [e.n, e.fr].join(" ").toLowerCase().split(/[^a-z\u00e0-\u00ff\u0590-\u05ff0-9]+/).filter(w => w.length >= 4 && !GENERIC_WORDS.test(w));
const sameShop = (a, b) => (normName(a.fr) && normName(a.fr) === normName(b.fr)) || normName(a.n) === normName(b.n)
  || nameWords(a).some(w => nameWords(b).includes(w));
function dedupeDir(list) {
  const out = [], byPlace = {};
  list.forEach(e => {
    const k = e.lat + "," + e.lon + "," + String(e.s || "").trim();
    const twin = (byPlace[k] || []).find(o => sameShop(o, e));
    if (twin) { twin.alt = (twin.alt || []).concat([e.n, e.fr].filter(Boolean), e.alt || []); if (!twin.p && e.p) twin.p = e.p; if (!twin.w && e.w) twin.w = e.w; return; }
    (byPlace[k] = byPlace[k] || []).push(e);
    out.push(e);
  });
  return out;
}
function loadDir() {
  if (!dir) dir = fetch("annuaire.json?v=" + DIR_VERSION).then(r => (r.ok ? r.json() : [])).then(list => dedupeDir(list).map(e => Object.assign(e, {
    keys: [e.n, e.fr].concat(e.alt || []).map(normalize).filter(Boolean),
    sk: [e.n, e.fr || ""].concat(e.alt || []).join(" ").split(/[\s\-–,()]+/).map(skel).filter(Boolean)
  }))).catch(() => []);
  return dir;
}
// Squelette phonétique d'un mot, le même en hébreu et en lettres latines : « Oshi » et « אושי » → « _s »
// (consonnes seulement, voyelle de tête notée « _ »), pour trouver un nom hébreu tapé en français
const HE_SK = { "ב": "b", "ג": "g", "ד": "d", "ז": "z", "ח": "k", "ט": "t", "כ": "k", "ך": "k", "ל": "l", "מ": "m", "ם": "m",
  "נ": "n", "ן": "n", "ס": "s", "פ": "p", "ף": "p", "צ": "c", "ץ": "c", "ק": "k", "ר": "r", "ש": "s", "ת": "t" };
function skel(w) {
  w = String(w || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’"׳״.]/g, "");
  if (!w) return "";
  if (/[\u0590-\u05FF]/.test(w)) {
    const lead = /^[אע]/.test(w) ? "_" : "";
    return lead + [...w].map(ch => HE_SK[ch] || "").join("");
  }
  if (!/[a-z]/.test(w)) return "";
  const lead = /^[aeiouy]/.test(w) ? "_" : "";
  w = w.replace(/ph/g, "p").replace(/sh/g, "s").replace(/ch|kh/g, "k").replace(/tz|ts/g, "§").replace(/ck/g, "k");
  return lead + [...w].map(ch => ({ b: "b", v: "b", w: "b", g: "g", j: "g", d: "d", z: "z", k: "k", c: "k", q: "k", x: "k", t: "t",
    l: "l", m: "m", n: "n", s: "s", "§": "c", p: "p", f: "p", r: "r" })[ch] || "").join("");
}
// Icône d'un restaurant selon son nom et son type (pas un burger pour tout le monde)
function foodIcon(name, kind) {
  const t = (String(name || "") + " " + String(kind || "")).toLowerCase();
  const rules = [[/sushi|סושי|יפני|japan/, "🍣"], [/pizz|פיצ/, "🍕"], [/burger|בורגר|המבורגר|mcdonald|מקדונלד/, "🍔"],
    [/סלט|salad|טבעונ|vegan/, "🥗"], [/asia|אסיי|סיני|chin|wok|ווק|thai|תאי|נודל|noodle|chung|ramen|ראמן/, "🥡"],
    [/shawarma|שווארמ|שווארמה|falafel|פלאפל|חומוס|hummus|kebab|קבב|סביח|sabich|אוכל רחוב|street/, "🥙"],
    [/גלידה|גלידר|gelat|glace|ice ?cream|יוגורט/, "🍦"], [/bagel|בייגל|מאפ|bakery|boulang|patiss|קונדיטור|עוגה|cake|donut|סופגני|croissant/, "🥐"],
    [/איטלק|ital|pasta|פסטה/, "🍝"], [/בשר|grill|גריל|steak|סטייק|אסאדו|מעשנ|smoke|bbq/, "🥩"],
    [/עוף|chicken|שניצל|schnitzel/, "🍗"], [/דגים|דג |fish|פירות ים/, "🐟"], [/כריך|sandwich|טוסט|deli|דלי/, "🥪"],
    [/פאב|pub|בירה|beer|bar\b/, "🍺"], [/קפה|cafe|café|coffee|ארומה|aroma|קופיקס|cofix|espresso/, "☕"]];
  for (const [rx, ico] of rules) if (rx.test(t)) return ico;
  return "🍽️";
}
// Recherche par type : « sushi », « pizza », « falafel », « pharmacie »… → tous les commerces de ce type
// (q : ce que le client tape, en français, anglais ou hébreu ; rx : ce qu'on cherche dans le nom et la catégorie)
const KINDS = [
  ["sushi japonais japon japanese סושי יפני", /sushi|סושי|יפני|japan/],
  ["pizza pizzeria pizzas פיצה פיצריה פיצות", /pizz|פיצ/],
  ["burger burgers hamburger hamburgers בורגר המבורגר", /burger|בורגר|המבורגר/],
  ["falafel פלאפל", /falafel|פלאפל/],
  ["shawarma chawarma kebab שווארמה שוארמה קבב", /shawarma|שווארמ|שוארמ|kebab|קבב|לאפה/],
  ["houmous humus hummus חומוס", /hummus|חומוס|houmous/],
  ["salade salades salad vegan vegetarien טבעוני סלט סלטים", /סלט|salad|טבעונ|vegan|צמחונ/],
  ["asiatique chinois thai wok nouilles noodles ramen אסייתי סיני תאילנדי ווק נודלס ראמן", /asia|אסיי|אסייא|סיני|chin|wok|ווק|thai|תאי|נודל|noodle|ramen|ראמן/],
  ["glace glaces gelato icecream גלידה גלידריה", /גלידה|גלידר|gelat|glace|ice ?cream|יוגורט/],
  ["boulangerie boulangeries bakery pain viennoiserie croissant מאפייה מאפיה לחם", /bagel|בייגל|מאפ|bakery|boulang|לחם|בולנז|croissant|קרואסון/],
  ["patisserie patisseries gateau gateaux cake dessert desserts קונדיטוריה עוגות קינוחים", /patiss|קונדיטור|עוגה|עוגות|cake|קינוח|dessert|שוקולד/],
  ["bagel bagels בייגל", /bagel|בייגל/],
  ["italien italienne pasta pates פסטה איטלקי", /איטלק|ital|pasta|פסטה/],
  ["viande viandes grill steak bbq בשר בשרים גריל סטייק", /בשר|בשרים|grill|גריל|steak|סטייק|אסאדו|מעשנ|smoke|bbq/],
  ["poulet chicken schnitzel עוף שניצל", /עוף|chicken|שניצל|schnitzel|poulet/],
  ["poisson poissons fish דגים", /דגים|fish|פירות ים|poisson/],
  ["sandwich sandwichs sandwiches deli כריך כריכים טוסט", /כריך|sandwich|טוסט|deli|דלי/],
  ["bar bars biere bieres beer pub pubs בירה פאב פאבים", /פאב|pub|בירה|beer|bar\b|ברים/],
  ["cafe cafes coffee קפה", /קפה|cafe|café|coffee|ארומה|aroma|קופיקס|cofix|espresso/],
  ["petitdejeuner breakfast brunch ארוחתבוקר", /ארוחת בוקר|breakfast|brunch|בית קפה|בתי קפה/],
  ["fastfood מזוןמהיר", /מזון מהיר|fast ?food/],
  ["pharmacie pharmacies pharmacy פארם ביתמרקחת", /בית מרקחת|פארם|pharm/],
  ["fleurs fleur fleuriste flowers פרחים", /פרח|fleur|flower/],
  ["supermarche supermarches supermarket סופר סופרמרקט", /סופרמרקט|supermarket|שופרסל|רמי לוי|יוחננוף|ויקטורי|אושר עד/],
  ["epicerie makolet מכולת", /מכולת|מינימרקט|makolet/],
  ["vetements vetement mode fashion בגדים אופנה", /בגדים|אופנה|fashion/],
  ["pressing laverie מכבסה ניקוייבש", /מכבס|ניקוי יבש|pressing|laundr|dry ?clean/],
  ["traiteur catering קייטרינג", /קייטרינג|traiteur|catering/],
  ["cacher casher kosher כשר", /כשר|kosher/]
].map(([w, rx]) => [new Set(w.split(" ").map(normalize)), rx]);
// Le mot tapé est un type (tel quel, ou presque en entier : « pizz », « sush ») → ce qu'on cherche
function kindRx(q) {
  const nq = normalize(q);
  if (nq.length < 3) return null;
  const k = KINDS.find(([ws]) => ws.has(nq) || (nq.length >= 4 && [...ws].some(w => w.startsWith(nq) && nq.length >= w.length - 3)));
  return k ? k[1] : null;
}
const DIR_VERSION = "17";
// Ce que les clients tapent en français / anglais → le nom en hébreu (chaînes, mots courants)
const ALIASES = [
  ["mcdonalds", "מקדונלד"], ["mcdonald", "מקדונלד"], ["mcdo", "מקדונלד"], ["macdo", "מקדונלד"], ["burgerking", "בורגרקינג"],
  ["kfc", "kfc"], ["dominos", "דומינו"], ["domino", "דומינו"], ["pizzahut", "פיצההאט"], ["superpharm", "סופרפארם"],
  ["shufersal", "שופרסל"], ["ramilevy", "רמילוי"], ["yochananof", "יוחננוף"], ["victory", "ויקטורי"], ["osherad", "אושרעד"],
  ["aroma", "ארומה"], ["cofix", "קופיקס"], ["landwer", "לנדוור"], ["greg", "גרג"], ["cafecafe", "קפהקפה"], ["japanika", "ג'פניקה"],
  ["sushi", "סושי"], ["pizza", "פיצה"], ["pizzeria", "פיצריה"], ["shawarma", "שווארמה"], ["chawarma", "שווארמה"], ["falafel", "פלאפל"],
  ["burger", "בורגר"], ["hamburger", "המבורגר"], ["makolet", "מכולת"], ["epicerie", "מכולת"], ["pharmacie", "פארם"], ["pharmacy", "פארם"],
  ["boulangerie", "מאפיה"], ["bakery", "מאפיה"], ["patisserie", "קונדיטוריה"], ["fleurs", "פרחים"], ["fleuriste", "פרחים"],
  ["cafe", "קפה"], ["nina", "נינה"], ["samaki", "סימאקי"], ["simaki", "סימאקי"], ["golda", "גולדה"], ["humus", "חומוס"], ["houmous", "חומוס"]
].map(([a, b]) => [normalize(a), normalize(b)]);
function variants(nq) {
  const out = [nq];
  let t = nq;
  for (const [a, b] of ALIASES) if (t.includes(a)) t = t.split(a).join(b);
  if (t !== nq) out.push(t);
  return out;
}
// Nom affiché en français et en hébreu : « Nina Sushi · נינה סושי » (l'hébreu d'abord en hébreu)
function dirName(e, lang) {
  if (!e.fr || normalize(e.fr) === normalize(e.n) || e.n.includes(e.fr)) return e.n;
  return lang === "he" ? `${e.n} · ${e.fr}` : `${e.fr} · ${e.n}`;
}
// Distance d'édition (lettre oubliée, en trop, changée ou inversée) : « Samaki » ≈ « Simaki »
function editDist(a, b) {
  const m = a.length, n = b.length;
  if (Math.abs(m - n) > 2) return 9;
  let prev2 = null, prev = Array.from({ length: n + 1 }, (_, j) => j);
  for (let i = 1; i <= m; i++) {
    const cur = [i];
    for (let j = 1; j <= n; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (prev2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], prev2[j - 2] + 1);
    }
    prev2 = prev; prev = cur;
  }
  return prev[n];
}
// Commerces partenaires HOP! (avec catalogue) : leur fiche de l'annuaire disparaît partout (recherche, carte,
// enseignes près de vous), pour qu'on ne les trouve jamais « hors catalogue »
let partners = [];
function setPartners(list) {
  partners = (list || []).filter(p => p.lat != null && p.name).map(p => ({ lat: Number(p.lat), lon: Number(p.lon),
    keys: [p.name].concat(String(p.name).split(/[·|\-–]/)).map(normalize).filter(k => k.length >= 3) }));
}
function partnerDup(e) {
  if (!partners.length || e.lat == null) return false;
  const keys = (e.keys || [e.n, e.fr].concat(e.alt || []).map(normalize)).filter(k => k && k.length >= 3);
  return partners.some(p => km(p, e) < 0.3 && p.keys.some(k => keys.some(x => x.includes(k) || k.includes(x))));
}
async function dirSearch(q, at, lang) {
  const nq = normalize(q);
  if (nq.length < 2) return [];
  const list = (await loadDir()).filter(e => !partnerDup(e));
  const vs = variants(nq);
  const words = String(q).split(/[\s,]+/).map(normalize).filter(w => w.length >= 2);
  // Mots tapés en lettres latines : on compare aussi leur squelette à celui des mots du nom (« Oshi » → אושי)
  const qsk = /[a-z]/i.test(q) && !/\d/.test(q) ? q.split(/[\s\-–,]+/).filter(w => w.length >= 2).map(skel).filter(Boolean) : [];
  const score = e => {
    let best = 9;
    for (const k of e.keys) for (const v of vs) {
      if (k === v) best = Math.min(best, 0);
      else if (k.startsWith(v)) best = Math.min(best, 1);
      else if (k.includes(v)) best = Math.min(best, 2);
    }
    // Plusieurs mots (« מקדונלד כשר », « pizza herzl ») : chaque mot se trouve dans le nom
    if (best === 9 && words.length > 1 && words.every(w => e.keys.some(k => k.includes(w)))) best = 2.5;
    if (best === 9 && qsk.length) {
      const hits = qsk.filter(x => e.sk.includes(x));
      if (hits.length >= Math.ceil(qsk.length / 2) && hits.some(x => x.length >= 2)) best = 3 + (qsk.length - hits.length) * 0.5;
    }
    return best;
  };
  const hits = list.map(e => ({ e, sc: score(e) })).filter(x => x.sc < 9);
  // Un type de cuisine ou de commerce (« sushi », « pizza »…) : tous ceux de ce type, du plus proche au plus loin
  const krx = kindRx(q);
  if (krx) list.forEach(e => { if (!hits.some(x => x.e === e) && krx.test(`${e.n} ${e.fr || ""} ${e.k || ""} ${(e.alt || []).join(" ")}`.toLowerCase())) hits.push({ e, sc: 2.8 }); });
  // Rien de trouvé : une faute de frappe ? On propose les noms les plus proches (« Vouliez-vous dire… »)
  // (aussi quand seuls des noms vaguement ressemblants sortent : une lettre de travers compte plus)
  if (!hits.some(x => x.sc <= 2.5) && nq.length >= 4 && !/\d/.test(nq)) {
    const tol = nq.length <= 6 ? 1 : 2;
    list.forEach(e => {
      const d = Math.min(...e.keys.map(k => Math.min(editDist(nq, k), k.length > nq.length ? editDist(nq, k.slice(0, nq.length)) : 9)));
      if (d > 0 && d <= tol && !hits.some(x => x.e === e)) hits.push({ e, sc: 2.6 + d * 0.2, fuzzy: true });
    });
  }
  // Type de commerce : ceux dont le nom contient le mot d'abord, puis tous les autres de ce type par distance
  return hits.sort((a, b) => (Math.min(a.sc, 2.8) - Math.min(b.sc, 2.8)) || (km(at, a.e) - km(at, b.e))).slice(0, krx ? 40 : 8)
    .map(({ e, fuzzy }) => Object.assign(dirPlace(e, lang), fuzzy ? { fuzzy: true } : {}));
}
// Une fiche de l'annuaire → une adresse choisie (recherche, ou rond 🍴 touché sur la carte)
function dirPlace(e, lang) {
  const m = String(e.s || "").match(/^(.*?)\s+(\d+\S*)$/);
  const streetName = m ? m[1] : e.s || "", housenumber = m ? m[2] : "";
  const city = e.c || "נתניה";
  const name = dirName(e, lang);
  return { lat: e.lat, lon: e.lon, city, type: "house", streetName, housenumber, hit: true, dir: true,
    cityId: matchCity(city) || nearestCity(e.lat, e.lon), brand: name, street: e.s || e.n, exact: true,
    phone: e.p || null, website: e.w || null, hours: e.h || null, kind: e.k || null, food: e.t !== "shop",
    label: [name, e.s, city].filter(Boolean).join(", ") };
}

// (patron, 11/12 : une cliente écrit « ice coffee roladin ir yamim » dans « J'achète pour vous », le livreur n'avait pas l'adresse)
// Un commerce de l'annuaire nommé dans un texte libre (liste de courses) : ses adresses, de la plus proche à la plus loin
// (mot distinctif d'au moins 4 lettres, en hébreu ou en lettres latines ; pas les mots génériques : café, pizza, casher…)
// (mots de courses courants : jamais pris pour un nom de commerce, « pain » n'est pas « Pain Artisan »)
const ITEM_WORDS = new RegExp("^(pain|pains|lait|eau|eaux|minerale|minérale|mineral|glace|glaces|gelato|גלידה|גלידות|קפה|coffee|light|elite|עלית|ice|briquet|briquets|cigarette|cigarettes|סיגריות|סיגריה|chocolat|שוקולד|fromage|גבינה|viande|בשר|poulet|עוף|fruits|legumes|légumes|פירות|ירקות|לחם|חלב|ביצים|oeufs|œufs|croissant|croissants|salade|bière|biere|bieres|bières|בירה|vin|vins|יין|bouteille|bouteilles|בקבוק|בקבוקים|paquet|paquets|חבילה|grand|grande|petit|petite|gros|גדול|קטן|frais|fraiche|fraîche|bio|nature|cola|coca|sprite|fanta|bamba|במבה|tnuva|תנובה|tara|טרה|strauss|שטראוס|osem|אסם|elit|nestle|נסטלה|pharmacie|בית|מרקחת|makolet|מכולת|super|supermarché|סופר|fleurs|פרחים|gâteau|gateau|עוגה|עוגות|tarte|pizza|sushi|burger|sandwich|toast|טוסט|cafe|café|thé|tea|תה|sucre|סוכר|sel|riz|אורז|pates|pâtes|פסטה|huile|שמן|beurre|חמאה|cottage|קוטג|yaourt|יוגורט|savon|סבון|shampoing|שמפו|couches|חיתולים|papier|נייר|toilette|mouchoirs|lessive|כביסה|chips|צ׳יפס|ציפס|cornflakes|קורנפלקס)$", "i");
async function brandsIn(text, at, lang) {
  // (hébreu : « מגולדה » = « de Golda » : on enlève aussi la lettre collée devant, מ ב ל ה ו ש)
  const raw = String(text || "").toLowerCase().split(/[^a-z\u00e0-\u00ff\u0590-\u05ff0-9]+/);
  const words = raw.concat(raw.filter(w => /^[מבלהוש][\u0590-\u05ff]{4,}$/.test(w)).map(w => w.slice(1)))
    .filter(w => w.length >= 4 && !GENERIC_WORDS.test(w) && !ITEM_WORDS.test(w));
  if (!words.length) return [];
  // (prononciation : seulement d'une écriture à l'autre, « roladin » ↔ « רולדין »)
  const sk = new Set(words.filter(w => w.length >= 5 && /[a-z]/.test(w)).map(skel).filter(x => x.length >= 4));
  const skHe = new Set(words.filter(w => w.length >= 5 && /[\u0590-\u05ff]/.test(w)).map(skel).filter(x => x.length >= 4));
  const list = await loadDir();
  const hit = e => {
    const own = [e.n, e.fr].concat(e.alt || []).join(" ").toLowerCase().split(/[^a-z\u00e0-\u00ff\u0590-\u05ff0-9]+/).filter(w => w.length >= 4 && !GENERIC_WORDS.test(w) && !ITEM_WORDS.test(w));
    return own.find(w => words.includes(w) || (w.length >= 5 && (/[a-z]/.test(w) ? skHe : sk).has(skel(w))));
  };
  const found = [];
  list.forEach(e => { if (e.lat == null) return; const w = hit(e); if (w) found.push({ e, w: skel(w) || w }); });
  if (!found.length) return [];
  // Le nom le plus cité d'abord (une seule enseigne), ses adresses autour du client (8 km au plus)
  const top = found.reduce((m, f) => (m[f.w] = (m[f.w] || 0) + 1, m), {});
  const best = Object.keys(top).sort((a, b) => top[b] - top[a])[0];
  const here = at && at.lat != null ? at : CONFIG.cities.find(c => c.id === CONFIG.homeCity);
  return found.filter(f => f.w === best).map(f => Object.assign(dirPlace(f.e, lang), { km: km(here, f.e) }))
    .filter(p => p.cityId === CONFIG.homeCity ? p.km <= 10 : p.km <= 3).sort((a, b) => a.km - b.km).slice(0, 3);
}

async function search(q, lang) {
  const at = near || CONFIG.cities.find(c => c.id === CONFIG.homeCity);
  const mine = local ? await Promise.resolve(local(q)).catch(() => []) : [];
  const known = await dirSearch(q, at, lang).catch(() => []);
  const ms = new Set(mine.map(p => normalize(p.brand)));
  const extra = mine.concat(known.filter(p => !ms.has(normalize(p.brand))));
  const list = await searchMap(q, lang).catch(e => { if (!extra.length) throw e; return []; });
  // Même commerce déjà proposé (même nom, à moins de 150 m) : pas en double
  const dup = p => p.brand && extra.some(x => x.lat != null && normalize(x.brand) === normalize(p.brand) && km(x, p) < 0.15);
  return extra.concat(list.filter(p => !dup(p)));
}
// (22/12) Photon refuse souvent les demandes de notre site (403) : les rues et numéros viennent d'abord de NOTRE base
// (Store.addrSearch / addrNear). Photon ne sert plus qu'en complément, pour les noms de lieux, et son absence ne bloque rien.
function fetchT(url, ms) {
  const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), ms || 3000);
  return fetch(url, { signal: ctl.signal }).finally(() => clearTimeout(timer));
}
function ownPlace(r, lang) {
  if (!r || r.lat == null || !r.he) return null;
  const he = lang === "he", name = (he ? r.he : r.en || r.he).split(";")[0], city = (he ? r.v : r.ve || r.v) || "";
  const no = r.n && r.ok !== false ? String(r.n) : "";
  return { lat: r.lat, lon: r.lon, city, type: no ? "house" : "street", cc: "IL", streetName: name, housenumber: no,
    cityId: matchCity(r.v) || matchCity(r.ve), brand: null, poi: false, osm: null, typedNo: r.n && !no ? String(r.n) : undefined, street: [name, no].filter(Boolean).join(" "), exact: !!no,
    label: [name, city].filter(Boolean).join(", "), own: true };
}
const ownStore = () => (typeof Store !== "undefined" && Store.addrSearch ? Store : null);
async function searchMap(q, lang) {
  const home = CONFIG.cities.find(c => c.id === CONFIG.homeCity);
  const at = near || home;
  const key = lang + "|" + q.trim().toLowerCase() + "|" + at.lat.toFixed(2) + "," + at.lon.toFixed(2);
  if (cache[key]) return cache[key];
  // Priorité forte à la distance : « Golda » donne d'abord la Golda du quartier, pas la plus connue du pays
  const base = `${API}?bbox=${BBOX}&lat=${at.lat}&lon=${at.lon}&location_bias_scale=0.1&zoom=14`
    + (lang === "fr" ? "&lang=fr" : "") + "&q=" + encodeURIComponent(q);
  const db = ownStore();
  const mine = db ? ((await db.addrSearch(q, at.lat, at.lon).catch(() => null)) || []).map(r => ownPlace(r, lang)).filter(Boolean) : [];
  let data = { features: [] }, pdata = null, up = false;
  // Rue + numéro trouvés chez nous : pas besoin d'aller plus loin
  if (!(mine.length && /\d/.test(q))) {
    // En plus, les commerces seulement : un nom court (« Nina ») n'est plus noyé sous les rues et les lieux homonymes
    const [res, poi] = await Promise.all([mine.length ? null : fetchT(base + "&limit=15").catch(() => null),
      fetchT(base + "&limit=15&" + ["amenity", "shop", "craft", "office", "healthcare"].map(k => "osm_tag=" + k).join("&")).catch(() => null)]);
    if (res && res.ok) { up = true; data = await res.json().catch(() => data); }
    if (poi && poi.ok) { up = true; pdata = await poi.json().catch(() => null); }
    if (!up && !mine.length && !db) throw new Error("adresses");
  }
  lastOk = true;
  // Pas de doublons (même libellé), pas de pays/régions entières
  const seen = new Set();
  const nq = normalize(q);
  // Seulement en Israël, en hébreu / français / anglais, et pas à l'autre bout du pays (60 km au plus)
  const ok = p => !foreign(p) && km(at, p) <= 60;
  const shops = ((pdata && pdata.features) || []).map(toPlace).filter(p => p.brand && ok(p));
  const named = shops.filter(p => normalize(p.brand).includes(nq)).sort((a, b) => km(at, a) - km(at, b));
  const list = named.concat(mine, (data.features || []).map(toPlace).filter(ok), shops.filter(p => !named.includes(p))).filter(p => {
    // Seulement des rues, adresses ou enseignes (pas des villes ou régions entières)
    if (!p.brand && (!p.streetName || ["city", "district", "county", "state", "country", "locality"].includes(p.type))) return false;
    if (!p.label || seen.has(p.label)) return false;
    seen.add(p.label);
    return true;
  });
  // Enseigne d'une chaîne (Super-Pharm, poste…) : l'agence la plus proche du client d'abord
  // (les rues gardent leur place : seules les enseignes sont reclassées entre elles)
  if (near) {
    const slots = list.map((p, i) => (p.brand ? i : -1)).filter(i => i >= 0);
    const hit = p => (normalize(p.brand).includes(nq) ? 0 : 1);
    const brands = slots.map(i => list[i]).sort((a, b) => (hit(a) - hit(b)) || (km(near, a) - km(near, b)));
    slots.forEach((i, k) => { list[i] = brands[k]; });
  }
  cache[key] = list.slice(0, 20);
  return cache[key];
}

// Aucune enseigne de ce nom près du client : on cherche le nom autour de lui sur OpenStreetMap
// (Photon ne renvoie parfois que les agences les plus connues, loin du client). Plus lent : la liste
// s'affiche d'abord, ces enseignes proches s'ajoutent en tête quand elles arrivent.
const nearCache = {};
async function moreNearby(q, lang, list) {
  const at = near || CONFIG.cities.find(c => c.id === CONFIG.homeCity);
  const nq = normalize(q);
  if (!at || q.trim().length < 3 || list.some(p => p.brand && p.lat != null && km(at, p) < 4 && (p.hit || normalize(p.brand).includes(nq)))) return [];
  const key = lang + "|" + q.trim().toLowerCase() + "|" + at.lat.toFixed(2) + "," + at.lon.toFixed(2);
  if (!nearCache[key]) nearCache[key] = nearbyByName(q, lang, at).catch(() => []);
  const extra = await nearCache[key];
  const sig = p => normalize(p.brand) + "|" + p.lat.toFixed(3) + "," + p.lon.toFixed(3);
  const seen = new Set(list.filter(p => p.brand && p.lat != null).map(sig));
  return extra.filter(p => !seen.has(sig(p)));
}

// Enseignes dont le nom (français, hébreu, anglais ou marque) contient le texte, à moins de 6 km
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
function nearestCity(lat, lon) {
  const c = CONFIG.cities.filter(c => c.lat != null).sort((a, b) => km({ lat, lon }, a) - km({ lat, lon }, b))[0];
  return c && km({ lat, lon }, c) < 8 ? c.id : null;
}
async function nearbyByName(q, lang, at) {
  const rx = q.trim().replace(/[\\^$.*+?()[\]{}|"]/g, ".");
  const query = `[out:json][timeout:8];nwr[~"^(name|brand)(:(he|en|fr|ru))?$"~"${rx}",i](around:6000,${at.lat},${at.lon});out center tags 8;`;
  let data = null;
  for (const url of OVERPASS) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 6000);
    try {
      const res = await fetch(url, { method: "POST", body: "data=" + encodeURIComponent(query), signal: ctl.signal,
        headers: { "Content-Type": "application/x-www-form-urlencoded" } });
      if (res.ok) { data = await res.json(); break; }
    } catch (e) { /* serveur suivant */ } finally { clearTimeout(timer); }
  }
  if (!data) return [];
  const out = [];
  for (const e of data.elements || []) {
    const g = e.tags || {};
    const lat = e.lat != null ? e.lat : e.center && e.center.lat, lon = e.lon != null ? e.lon : e.center && e.center.lon;
    const name = g["name:" + lang] || (lang === "fr" && g["name:en"]) || g.name || g["name:he"] || g["name:en"] || g.brand;
    if (!name || lat == null || FOREIGN.test(name + " " + (g["addr:street"] || "")) || !(g.amenity || g.shop || g.office || g.tourism || g.healthcare || g.leisure || g.craft)) continue;
    const streetName = g["addr:street"] || "", housenumber = g["addr:housenumber"] || "";
    const city = g["addr:city"] || "";
    const streetLine = [streetName, housenumber].filter(Boolean).join(" ");
    out.push({
      lat, lon, city, type: "house", streetName, housenumber,
      cityId: matchCity(city) || nearestCity(lat, lon), brand: name, street: streetLine || name, exact: true, poi: true,
      phone: g.phone || g["contact:phone"] || g.mobile || g["contact:mobile"] || null,
      label: [name, streetLine, city].filter(Boolean).join(", ")
    });
  }
  return out.sort((a, b) => km(at, a) - km(at, b));
}

// Vrai numéro de téléphone d'une enseigne (OpenStreetMap), pour la commander par téléphone
const phoneCache = {};
async function phoneOf(p) {
  if (!p) return null;
  if (p.phone) return p.phone;
  if (!p.osm || !p.osm.id) return null;
  const kind = { N: "node", W: "way", R: "relation" }[p.osm.type] || "node";
  const key = kind + p.osm.id;
  if (!(key in phoneCache)) {
    phoneCache[key] = (async () => {
      for (const url of OVERPASS) {
        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), 6000);
        try {
          const res = await fetch(url, { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: "data=" + encodeURIComponent(`[out:json][timeout:6];${kind}(${Number(p.osm.id)});out tags;`) });
          if (!res.ok) continue;
          const g = (((await res.json()).elements || [])[0] || {}).tags || {};
          return g.phone || g["contact:phone"] || g.mobile || g["contact:mobile"] || null;
        } catch (e) { /* serveur suivant */ } finally { clearTimeout(timer); }
      }
      return null;
    })();
  }
  return phoneCache[key];
}

// Adresse la plus proche d'une position GPS (« 📍 Ma position »)
// « Ma position » : d'abord l'adresse avec numéro la plus proche, sinon la rue la plus proche
// (si aucune n'a de numéro, on demande à Nominatim, qui le connaît plus souvent)
async function reverse(lat, lon, lang, acc) {
  const db = ownStore(), r0 = db ? await db.addrNear(lat, lon).catch(() => null) : null;
  const o = ownPlace(r0, lang);
  // Numéro connu à moins de 60 m : c'est lui, tout de suite
  if (o) { o.d = Number(r0.d) || 0; o.nearNums = []; if (o.housenumber && o.d < 0.06) { lastOk = true; return [o]; } }
  // Pas (encore) de numéro chez nous : OpenStreetMap, une seule demande par appui sur « Ma position » (autorisé, contrairement à la frappe)
  const nm = await nomiReverse(lat, lon, lang).catch(() => null);
  // En français, le nom de rue arrive parfois en hébreu : on prend le nom latin de notre base
  if (nm && db && lang === "fr" && /[\u0590-\u05FF]/.test(nm.streetName)) {
    const m = ((await db.addrSearch(nm.streetName, lat, lon).catch(() => null)) || []).find(x => x.he && x.en && x.he.split(";")[0].trim() === nm.streetName && km({ lat, lon }, x) < 4);
    if (m) { nm.streetName = m.en.split(";")[0]; nm.street = [nm.streetName, nm.housenumber].filter(Boolean).join(" "); nm.label = [nm.streetName, nm.city].filter(Boolean).join(", "); }
  }
  if (nm && (nm.housenumber || !o)) { lastOk = true; return [nm]; }
  let data = { features: [] };
  try {
    const res = await fetchT(`${API.replace("/api/", "/reverse")}?lat=${lat}&lon=${lon}&limit=10&radius=0.15` + (lang === "fr" ? "&lang=fr" : ""));
    if (res.ok) data = await res.json(); else if (!o) throw new Error("photon " + res.status);
  } catch (e) { if (!o) throw e; }
  if (o && !(data.features || []).length) { lastOk = true; return [o]; }
  lastOk = true;
  const here = { lat, lon };
  const list = (data.features || []).map(toPlace).filter(p => (p.streetName || p.brand) && !foreign(p))
    .map(p => Object.assign(p, { d: km(here, p) }))
    .sort((a, b) => (!!b.housenumber - !!a.housenumber) || (!!a.brand - !!b.brand) || a.d - b.d);
  const best = list.find(p => !p.brand) || list[0];
  // Le numéro le plus juste : l'immeuble numéroté le plus proche du téléphone (pas seulement le plus proche connu du moteur de recherche)
  const near = await numbersAround(lat, lon, acc && acc > 40 ? Math.min(acc + 30, 120) : 70).catch(() => null);
  if (best && !best.brand && near && near.length) {
    const n0 = near[0];
    if (n0.d <= 0.035 || !best.housenumber || best.d > 0.08) {
      best.streetName = n0.street;
      best.housenumber = n0.number;
      best.street = [n0.street, n0.number].join(" ");
      best.label = [n0.street, best.city].filter(Boolean).join(", ");
      best.exact = true;
    }
    best.nearNums = streetNumbers(near, best.streetName);
    return [best].concat(list.filter(p => p !== best));
  }
  if (best && !best.brand && (!best.housenumber || best.d > 0.08)) {
    const n = await houseNumberAt(lat, lon, lang).catch(() => null);
    if (n && (!n.street || !best.streetName || n.street === best.streetName || !best.housenumber)) {
      if (n.street) best.streetName = n.street;
      best.housenumber = n.number;
      best.street = [best.streetName, n.number].join(" ");
      best.label = [best.streetName, best.city].filter(Boolean).join(", ");
      best.exact = true;
    }
  }
  return best ? [best].concat(list.filter(p => p !== best)) : list;
}

// Les vrais numéros autour d'une position (OpenStreetMap : immeubles et entrées qui ont un numéro), du plus proche au plus loin
async function numbersAround(lat, lon, radius) {
  const q = `[out:json][timeout:6];nwr(around:${Math.round(radius || 70)},${Number(lat)},${Number(lon)})["addr:housenumber"]["addr:street"];out center tags;`;
  for (const url of OVERPASS) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 6000);
    try {
      const res = await fetch(url, { method: "POST", signal: ctl.signal, headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: "data=" + encodeURIComponent(q) });
      if (!res.ok) continue;
      const here = { lat, lon };
      return ((await res.json()).elements || []).map(e => {
        const c = e.center || e, g = e.tags || {};
        return { street: g["addr:street"], number: String(g["addr:housenumber"]).trim(), lat: +c.lat, lon: +c.lon };
      }).filter(x => x.street && x.number && isFinite(x.lat)).map(x => Object.assign(x, { d: km(here, x) })).sort((a, b) => a.d - b.d);
    } catch (e) { /* serveur suivant */ } finally { clearTimeout(timer); }
  }
  return null;
}
const sameStreet = (a, b) => !!a && !!b && normalize(a).replace(/^(rehov|rue|רחוב)\s+/, "") === normalize(b).replace(/^(rehov|rue|רחוב)\s+/, "");
// Numéros voisins dans la même rue, dans l'ordre (pour corriger d'un geste : 22 · 24 · 26 · 28)
function streetNumbers(list, street) {
  const nums = [...new Set(list.filter(x => sameStreet(x.street, street)).map(x => x.number))];
  return nums.sort((a, b) => (parseInt(a, 10) - parseInt(b, 10)) || String(a).localeCompare(String(b))).slice(0, 12);
}

async function nomiReverse(lat, lon, lang) {
  const res = await fetchT(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lon}&accept-language=${lang === "fr" ? "fr" : "he"}`, 6000);
  if (!res.ok) return null;
  const a = (await res.json()).address || {}, name = a.road || a.pedestrian || a.footway || "";
  if (!name) return null;
  const city = a.city || a.town || a.village || "", no = String(a.house_number || "");
  return { lat, lon, city, type: no ? "house" : "street", cc: String(a.country_code || "").toUpperCase(), streetName: name, housenumber: no, cityId: matchCity(city) || nearestCity(lat, lon),
    brand: null, poi: false, osm: null, street: [name, no].filter(Boolean).join(" "), exact: !!no, label: [name, city].filter(Boolean).join(", "), d: 0, nearNums: [] };
}
// Numéro de rue à une position (Nominatim, OpenStreetMap)
async function houseNumberAt(lat, lon, lang) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 5000);
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&lat=${lat}&lon=${lon}&accept-language=${lang === "fr" ? "fr" : "he"}`, { signal: ctl.signal });
    if (!res.ok) return null;
    const a = (await res.json()).address || {};
    return a.house_number ? { number: a.house_number, street: a.road || null } : null;
  } finally { clearTimeout(timer); }
}

// Branche la recherche sur un champ texte.
// Ce qui s'affiche dans la case une fois l'adresse choisie : court, pour que rien ne soit coupé
// (nom de l'enseigne dans la langue de l'écran, sans la ville qui a sa propre case)
const HEB = /[\u0590-\u05FF]/;
function shortLabel(label, lang) {
  const parts = String(label || "").split(", ");
  const last = normalize(parts[parts.length - 1]);
  if (parts.length > 1 && CONFIG.cities.some(c => [c.fr, c.he, c.id, ...(c.aliases || [])].some(x => normalize(x) === last))) parts.pop();
  const names = parts[0].split(/\s+[•·]\s+/);
  if (names.length > 1) parts[0] = (lang === "he" ? names.find(n => HEB.test(n)) : names.find(n => !HEB.test(n))) || names[0];
  return parts.join(", ");
}
// Encore trop long pour la case : la police rapetisse un peu (jusqu'à 12 px) au lieu de couper le texte
function fitText(input) {
  input.style.fontSize = "";
  requestAnimationFrame(() => {
    if (!input.value || !input.clientWidth) return;
    let size = parseFloat(getComputedStyle(input).fontSize);
    while (input.scrollWidth > input.clientWidth + 1 && size > 12) { size -= 1; input.style.fontSize = size + "px"; }
    // Toujours trop long (nom d'enseigne très long) : on garde seulement le nom
    if (input.scrollWidth > input.clientWidth + 1 && input.value.includes(", ") && input.dataset.picked === input.value) {
      input.value = input.dataset.picked = input.value.split(", ")[0];
      fitText(input);
    }
  });
}

// opts : { lang(): "fr"|"he", onPick(place), onClear(), texts: { none, pick } }
function attach(input, opts) {
  const box = document.createElement("div");
  box.className = "ac-list hidden";
  box.setAttribute("role", "listbox");
  input.parentNode.style.position = "relative";
  input.parentNode.appendChild(box);
  input.setAttribute("autocomplete", "off");
  let items = [], active = -1, timer = null, seq = 0;
  // Enseigne absente de la carte : le client donne son nom, puis son adresse (rue et numéro)
  let pendingBrand = null;
  const notOnMap = q => ({ quick: true, icon: "🏪", title: (opts.texts().notOnMap || "« {q} » n'est pas sur la carte : indiquez son adresse").replace("{q}", q),
    sub: opts.texts().notOnMapSub || "", apply: () => {
      pendingBrand = q;
      input.value = "";
      input.placeholder = (opts.texts().brandAddr || "Adresse de « {q} » : rue et numéro").replace("{q}", q);
      input.focus();
    } });

  const close = () => { box.classList.add("hidden"); active = -1; };
  const render = () => {
    // (23/11, patron : « Aucun résultat » sous un champ vide) Une recherche finie après que le champ a été vidé
    // (croix, ⇅, effacé) ne doit rien montrer : champ vide = les raccourcis ou rien, jamais « Aucun résultat »
    if (!items.length && input.value.trim().length < 3) return close();
    box.innerHTML = items.length
      ? items.map((p, i) => p.quick
        // Raccourci (« Ma position », adresse enregistrée Maison / Travail…)
        ? `<button type="button" class="ac-item quick${i === active ? " on" : ""}" data-i="${i}">
            <span class="ac-ico">${p.icon || "⭐"}</span><span><b>${UI.esc(p.title)}</b>${p.sub ? `<small>${UI.esc(p.sub)}</small>` : ""}</span></button>`
        : `<button type="button" class="ac-item${i === active ? " on" : ""}" data-i="${i}">
          <span class="ac-ico">${p.partner ? "⭐" : p.dir && p.food ? foodIcon(p.brand, p.kind) : p.brand ? "🏪" : "📍"}</span>
          <span><b>${UI.esc(UI.bi(p.brand || (p.street && p.typedNo && !p.housenumber ? `${p.street} ${p.typedNo}` : p.street) || p.city))}</b><small>${p.fuzzy && opts.texts().didYouMean ? `<i class="ac-fuzzy">${UI.esc(opts.texts().didYouMean)}</i> ` : ""}${p.partner ? `<i class="ac-partner">${UI.esc(opts.texts().partner || "")}</i> ` : p.dir && opts.texts().soon ? `<i class="ac-soon">${UI.esc(opts.texts().soon)}</i> ` : ""}${UI.esc((p.brand ? [p.street, p.city].filter(Boolean).join(", ") : p.city) + (distText(p) ? " · " + distText(p) : ""))}</small></span>
        </button>`).join("")
      : `<div class="ac-empty">${UI.esc(opts.texts().none)}</div>`;
    // Résultats arrivés après que le client a quitté le champ : on ne rouvre pas la liste par-dessus le reste de la page
    if (document.activeElement !== input) return close();
    box.classList.remove("hidden");
  };
  const pick = i => {
    let p = items[i];
    if (!p) return;
    if (p.apply) { close(); p.apply(); return; }
    // Le n° tapé par le client (« Weizmann 5 », « 5 Weizmann ») n'est pas perdu quand la carte ne connaît que la rue
    if (!p.housenumber && !p.brand) {
      const tv = String(input.value || "").trim(), m = tv.match(/\D[\s,]+(\d{1,4}[a-zA-Z\u05D0-\u05EA]?)$/) || tv.match(/^(\d{1,4}[a-zA-Z\u05D0-\u05EA]?)[\s,]+\D/);
      if (m) p = Object.assign({}, p, { typedNo: m[1] });
    }
    // Adresse de l'enseigne absente de la carte : la course garde son nom (et HOP! l'apprend)
    if (pendingBrand && !p.brand) {
      p = Object.assign({}, p, { brand: pendingBrand, learned: true, exact: !!p.housenumber,
        label: [pendingBrand, p.street, p.city].filter(Boolean).join(", ") });
      pendingBrand = null;
      input.placeholder = "";
    }
    input.value = shortLabel(p.label, opts.lang());
    input.dataset.picked = input.value;
    input.dataset.full = p.label;
    input.classList.add("ac-ok");
    fitText(input);
    close();
    opts.onPick(p);
  };

  input.addEventListener("input", () => {
    if (input.dataset.picked && input.value !== input.dataset.picked) {
      delete input.dataset.picked;
      input.style.fontSize = "";
      input.classList.remove("ac-ok");
      opts.onClear();
    }
    clearTimeout(timer);
    const q = input.value.trim();
    if (q.length < 3) { seq++; if (!showQuick()) close(); return; }
    // Le client tape une adresse : les raccourcis disparaissent jusqu'aux résultats
    if (items.length && items[0].quick) { items = []; close(); }
    timer = setTimeout(async () => {
      const mine = ++seq;
      try {
        const list = await search(q, opts.lang());
        if (mine !== seq) return;
        // Pas d'enseigne trouvée : on propose d'indiquer son adresse (le client n'est jamais bloqué)
        const offer = () => !pendingBrand && !items.some(p => p.brand && (p.hit || normalize(p.brand).includes(normalize(q)))) && /[a-zA-Z\u0590-\u05FF]{3}/.test(q) && !/\d/.test(q);
        // Ses adresses déjà utilisées (Simaki Sushi, Maison…) qui correspondent au texte : en premier
        const nq = normalize(q);
        const saved = (opts.quick ? opts.quick() : []).filter(x => x.match && normalize(x.match).includes(nq));
        // Un produit tapé (« eau », « couches », « sushi ») : les rayons HOP! et les catalogues qui l'ont, en premier
        const sugg = opts.suggest ? opts.suggest(q) : [];
        // Un produit de nos rayons (eau, lait, couches…) : pas de restaurants dans la liste, on ne va pas chercher l'eau au resto
        // (« Où acheter ? » avec un produit tapé : pareil, seulement les magasins qui le vendent, sans la ligne du produit)
        const grocery = !!(opts.groceryOnly && opts.groceryOnly(q));
        const noFood = sugg.length > 0 || grocery;
        // … seulement les supermarchés, makolets, kiosques, pharmacies (pas un salon de beauté qui ressemble au mot tapé)
        const GROCERY = /super|market|makolet|grocery|convenience|kiosk|pharm|carrefour|am:?pm|tiv ?taam|shufersal|rami ?levy|victory|yochananof|keshet|osher|מכולת|סופר|קיוסק|פארם|מרקחת|שופרסל|רמי לוי|ויקטורי|יוחננוף|קשת טעמים|טיב טעם|אושר עד|יש חסד|קרפור|מגה|פיצוציה/i;
        const keep = p => !noFood || p.quick || (!p.food && GROCERY.test(`${p.kind || ""} ${p.brand || ""} ${(p.partner && p.partner.kind) || ""}`));
        // Adresse de livraison (Maison, Travail, bureau…) : seulement des rues, jamais les commerces ni les points de retrait
        const street = p => !opts.streetsOnly || (!p.brand && !p.dir && !p.partner && !p.prod);
        items = sugg.concat(saved, list.filter(keep)).filter(street); active = -1;
        if (!opts.streetsOnly && offer() && !saved.length && !sugg.length && !grocery) items = items.concat([notOnMap(q)]);
        render();
        if (opts.suggestLater) opts.suggestLater(q).then(more => {
          if (mine !== seq || !more || !more.length) return;
          // (vrais catalogues avec articles et prix : en tête de liste)
          const at = more[0] && more[0].top ? 0 : items.findIndex(p => !p.prod);
          items.splice(at < 0 ? items.length : at, 0, ...more);
          if (active >= 0) active += more.length;
          render();
        }).catch(() => {});
        const extra = opts.streetsOnly ? [] : (await moreNearby(q, opts.lang(), list)).filter(keep);
        if (mine !== seq || !extra.length) return;
        const found = extra.some(p => normalize(p.brand).includes(normalize(q)));
        items = extra.concat(items.filter(p => !(found && p.apply)));
        if (active >= 0) active += extra.length;
        render();
      } catch (e) {
        // Service injoignable : on le dit, et l'adresse tapée sera acceptée telle quelle
        if (mine !== seq) return;
        items = [];
        box.innerHTML = `<div class="ac-empty">⚠️ ${UI.esc(opts.texts().down)}</div>`;
        if (document.activeElement === input) box.classList.remove("hidden");
      }
    }, 300);
  });
  input.addEventListener("keydown", e => {
    if (box.classList.contains("hidden")) return;
    if (e.key === "ArrowDown") { active = Math.min(items.length - 1, active + 1); render(); e.preventDefault(); }
    else if (e.key === "ArrowUp") { active = Math.max(0, active - 1); render(); e.preventDefault(); }
    else if (e.key === "Enter" && items.length) { pick(active < 0 ? 0 : active); e.preventDefault(); }
    else if (e.key === "Escape") close();
  });
  box.addEventListener("mousedown", e => e.preventDefault()); // garder le focus
  box.addEventListener("click", e => { const b = e.target.closest("[data-i]"); if (b) pick(Number(b.dataset.i)); });
  input.addEventListener("blur", () => setTimeout(close, 150));
  // En touchant le champ : « Ma position » et les adresses enregistrées, tout de suite
  function showQuick() {
    const list = opts.quick ? opts.quick() : [];
    if (!list.length) return false;
    items = list; active = -1; render();
    return true;
  }
  input.addEventListener("focus", () => { if (input.value.trim().length < 3 || input.dataset.picked) showQuick(); });

  return {
    isPicked: () => !!input.dataset.picked,
    // Adresse tapée sans toucher la liste (patron, 13/11 : des clients bloqués là) : on prend nous-mêmes la meilleure
    // adresse de la carte (la 1ʳᵉ vraie adresse trouvée), au lieu de refuser « Continuer ». false si rien de sûr.
    async autoPick(allowBrand) {
      if (input.dataset.picked) return true;
      const q = input.value.trim();
      if (q.length < 3) return false;
      let list = [];
      try { list = await search(q, opts.lang()); } catch (e) { return false; }
      // (une vraie rue d'abord, jamais un commerce pour la livraison ; le n° tapé, s'il existe sur la carte, en premier)
      const ok = x => x && !x.quick && !x.apply && x.lat != null;
      const no = (q.match(/\d+/) || [""])[0];
      let i = list.findIndex(x => ok(x) && !x.brand && x.streetName && no && x.housenumber === no);
      if (i < 0) i = list.findIndex(x => ok(x) && !x.brand && x.streetName);
      if (i < 0 && allowBrand) i = list.findIndex(x => ok(x) && x.brand);
      if (i < 0 || input.value.trim() !== q) return false;
      items = list; pick(i);
      return !!input.dataset.picked;
    },
    // Enseigne absente de la carte, nommée ailleurs (Hoppy) : le client n'a plus qu'à donner sa rue et son numéro
    askBrand(q) { notOnMap(String(q || "").trim().slice(0, 80)).apply(); },
    // Adresse reprise du carnet : considérée comme choisie sur la carte
    setPicked(label) { seq++; clearTimeout(timer); input.value = shortLabel(label, opts.lang()); input.dataset.picked = input.value; input.dataset.full = label; input.classList.add("ac-ok"); fitText(input); close(); },
    // Libellé complet de l'adresse choisie (la case n'en montre qu'une version courte)
    pickedLabel: () => (input.dataset.picked && input.value === input.dataset.picked ? input.dataset.full : null),
    reset() { seq++; clearTimeout(timer); delete input.dataset.picked; input.style.fontSize = ""; input.classList.remove("ac-ok"); close(); }
  };
}

window.Places = {
  kindRx,
  attach, search, brandsIn, moreNearby, phoneOf, reverse, matchCity, km, distText, foodIcon, dirName, dirPlace, directory: () => loadDir().then(l => l.filter(e => !partnerDup(e))), setPartners, partnerDup,
  setNear(p) { near = p && p.lat != null ? { lat: p.lat, lon: p.lon } : null; },
  setLocal(fn) { local = fn; },
  get near() { return near; },
  get serviceOk() { return lastOk; }
};

})();
