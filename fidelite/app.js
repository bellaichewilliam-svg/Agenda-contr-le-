// Carte fidélité Wallet (projet séparé de HOP!) : page client (carte.html), espace commerçant (pro.html), accueil (index.html).
(() => {
const C = window.FCFG, ICO = window.FIcons;
async function rpc(fn, body) {
  const r = await fetch(C.sb + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: C.key, Authorization: "Bearer " + C.key, "Content-Type": "application/json" }, body: JSON.stringify(body || {}) });
  const t = await r.text();
  if (!r.ok) { let m = t; try { m = JSON.parse(t).message || t; } catch (e) { /* brut */ } throw new Error(m); }
  return t ? JSON.parse(t) : null;
}
async function wallet(body) {
  const r = await fetch(C.fn, { method: "POST", headers: { "Content-Type": "application/json", apikey: C.key }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j.error || "wallet");
  return j;
}
let ws = null;
const walletStatus = async () => ws || (ws = await fetch(C.fn).then(r => r.json()).catch(() => ({ google: false, apple: false })));
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ltr = s => `<bdi dir="ltr">${esc(s)}</bdi>`;
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && "ontouchend" in document);
const SITE = location.origin + location.pathname.replace(/[^/]*$/, "");

const T = {
  fr: {
    lang: "עברית", stamps: "Tampons", gifts: "Cadeaux", member: "Membre", eq: "{n} tampons =",
    joinT: "Votre carte de fidélité", joinS: "Dans votre téléphone. Jamais perdue, jamais oubliée.", name: "Votre prénom", phone: "Votre téléphone",
    bday: "Votre anniversaire", opt: "(facultatif)", bdayHint: "Un petit cadeau vous attend ce jour-là : {gift}", create: "Créer ma carte",
    wait: "Un instant…", errName: "Écrivez votre prénom.", errPhone: "Ce numéro ne semble pas correct.", errTaken: "Ce numéro a déjà une carte avec un autre prénom : écrivez celui de la première fois.",
    errGen: "Oups, ça n'a pas marché. Réessayez.", unknown: "Cette carte n'existe pas ou n'est plus active.",
    welcome: "Bienvenue ! {n} tampon(s) offert(s) pour commencer.", left: "Plus que {n} passage(s) avant : {r}", ready: "Votre cadeau vous attend ! Montrez cette carte au comptoir.",
    show: "Montrez ce QR code à chaque passage : on vous ajoute un tampon.", addG: "Ajouter à Google Wallet", addA: "Ajouter à Apple Wallet",
    soon: "L'ajout au Wallet arrive très bientôt. En attendant, gardez cette page (ajoutez-la à l'écran d'accueil).",
    call: "Appeler", wa: "WhatsApp", map: "Itinéraire", web: "Site", insta: "Instagram",
    refT: "Invitez un ami", refS: "Il reçoit sa carte, vous gagnez {n} tampon(s).", refMsg: "Je te recommande {shop} ! Prends ta carte de fidélité ici, c'est gratuit : {url}",
    revT: "Vous avez aimé ?", revS: "Un petit avis Google, ça aide beaucoup.", revB: "Laisser un avis",
    bdayOn: "Anniversaire : {gift}", keep: "Votre carte est toujours ici :", demo: "Exemple de carte", powered: "Carte fidélité dans le Wallet",
    proT: "Votre carte de fidélité", proS: "Dans le téléphone de vos clients, en 2 minutes.", shopName: "Nom du commerce", yourPhone: "Votre téléphone", kind: "Votre activité",
    start: "Créer ma carte", keepLink: "Gardez bien ce lien : c'est l'accès à votre espace.", tabStamp: "Tamponner", tabClients: "Clients", tabCard: "Ma carte", tabShare: "Mon QR code",
    findPh: "4 derniers chiffres, téléphone ou prénom", find: "Chercher", scan: "Scanner la carte du client", none: "Aucune carte trouvée.", plus1: "+1 tampon", redeem: "Cadeau donné",
    stamped: "Tampon ajouté !", won: "Carte pleine : {r} à offrir !", redeemed: "Cadeau noté.", tooFast: "Déjà tamponnée il y a quelques secondes.", camErr: "Caméra indisponible : tapez les 4 derniers chiffres du téléphone.",
    sCards: "Cartes", sMonth: "Nouveaux ce mois", sStamps: "Tampons ce mois", sGifts: "Cadeaux ce mois", sWallet: "Dans le Wallet", sRef: "Parrainages",
    msgT: "Message à tous vos clients", msgS: "Une notification sur leur téléphone (une fois par jour au plus).", msgPh: "Ex. : Ce week-end, tampons doublés !", send: "Envoyer",
    sent: "Envoyé à {n} téléphone(s).", msgWait: "Un seul message par jour : réessayez demain.", short: "Message trop court.",
    sleepT: "Clients à relancer", sleepS: "Pas venus depuis {n} jours.", sleepNone: "Personne à relancer pour l'instant.", relTxt: "Coucou {name} ! Ça fait longtemps qu'on ne vous a pas vu chez {shop}. Plus que {left} tampon(s) avant votre cadeau. À très vite !",
    last: "Dernier passage : {d}", never: "Pas encore venu", allT: "Tous vos clients ({n})",
    look: "Apparence", logo: "Logo", logoB: "Choisir une image", nameHe: "Nom en hébreu (facultatif)", color: "Couleur", theme: "Icône des tampons",
    rules: "La récompense", need: "Nombre de tampons", reward: "Le cadeau (français)", rewardHe: "Le cadeau (hébreu)", rewardPh: "Ex. : un café offert", welcomeSt: "Tampons offerts à l'inscription", refSt: "Tampons offerts au parrain",
    auto: "Messages automatiques", bdayGift: "Cadeau d'anniversaire (français)", bdayGiftHe: "Cadeau d'anniversaire (hébreu)", bdayPh: "Ex. : un dessert offert",
    relDays: "Relancer un client absent depuis (jours, 0 = jamais)", relMsg: "Message de relance (français)", relMsgHe: "Message de relance (hébreu)", relPh: "Ex. : Ça fait longtemps ! −10 % cette semaine",
    geo: "Rappel quand le client passe devant", geoS: "Le téléphone du client affiche un petit message quand il passe près de votre boutique (iPhone et Android).",
    geoB: "Je suis dans ma boutique : enregistrer ma position", geoOk: "Position enregistrée.", geoErr: "Position impossible : autorisez la localisation.", nearMsg: "Message (français)", nearMsgHe: "Message (hébreu)", nearPh: "Ex. : Un petit café ? Votre tampon vous attend",
    links: "Liens sur la carte", review: "Lien de vos avis Google", tel: "Téléphone de la boutique", whatsapp: "WhatsApp", insta2: "Instagram (@nom)", site: "Site internet", addr: "Adresse",
    save: "Enregistrer", saved: "Enregistré !", preview: "Aperçu de la carte", active: "Carte active",
    shareT: "Votre QR code de comptoir", shareS: "Posez-le près de la caisse : vos clients le scannent et ont leur carte en 20 secondes.", print: "Imprimer l'affiche", copy: "Copier le lien", copied: "Copié !",
    posterT: "Votre carte de fidélité", posterS: "Scannez-moi · sans appli · 20 secondes", walletState: "Wallet : {g} · {a}", gOn: "Google prêt", gOff: "Google en préparation", aOn: "Apple prêt", aOff: "Apple en préparation",
    badLink: "Le lien doit commencer par https://", logoBig: "Image trop lourde, choisissez-en une plus petite.",
    tagline: "Petite phrase (français)", taglineHe: "Petite phrase (hébreu)", taglinePh: "Ex. : Le meilleur café de Netanya", wifiSsid: "Nom du réseau", wifiPass: "Mot de passe",
    tiktok2: "TikTok (@nom)", fb2: "Facebook (nom de la page)", yt2: "YouTube (@chaîne)", coverBig: "Photo trop lourde, choisissez-en une autre.",
    powered0: "Carte fidélité", prog: "{a} / {b} tampons", nextGift: "Votre cadeau", tpl: "Idées de messages", csv: "Télécharger la liste (Excel)", shareWa: "Envoyer le lien par WhatsApp",
    tpls: ["Ce week-end, tampons doublés !", "Nouveauté au menu : venez goûter !", "Happy hour de 16 h à 18 h aujourd'hui.", "Merci d'être fidèle : une surprise vous attend au comptoir."],
    joinPerks: ["Un tampon à chaque passage", "Votre cadeau au bout", "Rien à télécharger"], walletT: "Rangez-la dans votre téléphone", saveHint: "Elle se met à jour toute seule à chaque tampon."
  },
  he: {
    lang: "Français", stamps: "חותמות", gifts: "מתנות", member: "חבר/ה", eq: "{n} חותמות =",
    joinT: "כרטיס המועדון שלכם", joinS: "בטלפון. לא הולך לאיבוד, לא נשכח.", name: "השם הפרטי", phone: "הטלפון",
    bday: "יום ההולדת", opt: "(לא חובה)", bdayHint: "מתנה קטנה מחכה לכם ביום הזה: {gift}", create: "ליצור את הכרטיס שלי",
    wait: "רגע…", errName: "כתבו את השם הפרטי.", errPhone: "המספר לא נראה תקין.", errTaken: "למספר הזה כבר יש כרטיס עם שם אחר: כתבו את השם מהפעם הראשונה.",
    errGen: "אופס, משהו השתבש. נסו שוב.", unknown: "הכרטיס הזה לא קיים או לא פעיל.",
    welcome: "ברוכים הבאים! {n} חותמות מתנה להתחלה.", left: "עוד {n} ביקורים עד: {r}", ready: "המתנה מחכה לכם! הציגו את הכרטיס בקופה.",
    show: "הציגו את קוד ה-QR בכל ביקור: מוסיפים לכם חותמת.", addG: "הוספה ל-Google Wallet", addA: "הוספה ל-Apple Wallet",
    soon: "ההוספה לארנק תגיע בקרוב מאוד. בינתיים שמרו את הדף (הוסיפו למסך הבית).",
    call: "להתקשר", wa: "וואטסאפ", map: "איך מגיעים", web: "אתר", insta: "אינסטגרם",
    refT: "הזמינו חבר", refS: "הוא מקבל כרטיס, ואתם מרוויחים {n} חותמות.", refMsg: "ממליץ/ה לך על {shop}! קח/י כרטיס מועדון כאן, בחינם: {url}",
    revT: "נהניתם?", revS: "ביקורת קטנה בגוגל עוזרת לנו מאוד.", revB: "להשאיר ביקורת",
    bdayOn: "יום הולדת: {gift}", keep: "הכרטיס שלכם תמיד כאן:", demo: "כרטיס לדוגמה", powered: "כרטיס מועדון בארנק",
    proT: "כרטיס המועדון שלכם", proS: "בטלפון של הלקוחות, תוך 2 דקות.", shopName: "שם העסק", yourPhone: "הטלפון שלכם", kind: "סוג העסק",
    start: "ליצור את הכרטיס", keepLink: "שמרו את הקישור הזה: זו הכניסה לאזור שלכם.", tabStamp: "להחתים", tabClients: "לקוחות", tabCard: "הכרטיס שלי", tabShare: "קוד ה-QR",
    findPh: "4 ספרות אחרונות, טלפון או שם", find: "חיפוש", scan: "לסרוק את הכרטיס של הלקוח", none: "לא נמצא כרטיס.", plus1: "חותמת +1", redeem: "המתנה ניתנה",
    stamped: "החותמת נוספה!", won: "הכרטיס מלא: {r} במתנה!", redeemed: "המתנה נרשמה.", tooFast: "הכרטיס הוחתם לפני כמה שניות.", camErr: "המצלמה לא זמינה: הקלידו 4 ספרות אחרונות של הטלפון.",
    sCards: "כרטיסים", sMonth: "חדשים החודש", sStamps: "חותמות החודש", sGifts: "מתנות החודש", sWallet: "בארנק", sRef: "המלצות",
    msgT: "הודעה לכל הלקוחות", msgS: "התראה בטלפון שלהם (לכל היותר פעם ביום).", msgPh: "לדוגמה: בסוף השבוע חותמות כפולות!", send: "שליחה",
    sent: "נשלח ל-{n} טלפונים.", msgWait: "הודעה אחת ביום: נסו שוב מחר.", short: "ההודעה קצרה מדי.",
    sleepT: "לקוחות לתזכורת", sleepS: "לא הגיעו כבר {n} ימים.", sleepNone: "אין למי להזכיר כרגע.", relTxt: "היי {name}! מזמן לא ראינו אותך ב-{shop}. עוד {left} חותמות עד המתנה. נתראה בקרוב!",
    last: "ביקור אחרון: {d}", never: "עוד לא ביקר/ה", allT: "כל הלקוחות ({n})",
    look: "עיצוב", logo: "לוגו", logoB: "לבחור תמונה", nameHe: "השם בעברית (לא חובה)", color: "צבע", theme: "אייקון החותמות",
    rules: "המתנה", need: "מספר חותמות", reward: "המתנה (צרפתית)", rewardHe: "המתנה (עברית)", rewardPh: "לדוגמה: קפה מתנה", welcomeSt: "חותמות מתנה בהרשמה", refSt: "חותמות מתנה לממליץ",
    auto: "הודעות אוטומטיות", bdayGift: "מתנת יום הולדת (צרפתית)", bdayGiftHe: "מתנת יום הולדת (עברית)", bdayPh: "לדוגמה: קינוח מתנה",
    relDays: "תזכורת ללקוח שלא הגיע (ימים, 0 = אף פעם)", relMsg: "הודעת תזכורת (צרפתית)", relMsgHe: "הודעת תזכורת (עברית)", relPh: "לדוגמה: מתגעגעים! 10% הנחה השבוע",
    geo: "תזכורת כשהלקוח עובר ליד", geoS: "הטלפון של הלקוח מציג הודעה קטנה כשהוא עובר ליד החנות (אייפון ואנדרואיד).",
    geoB: "אני בחנות: לשמור את המיקום", geoOk: "המיקום נשמר.", geoErr: "אין מיקום: אשרו גישה למיקום.", nearMsg: "הודעה (צרפתית)", nearMsgHe: "הודעה (עברית)", nearPh: "לדוגמה: קפה? החותמת מחכה לך",
    links: "קישורים בכרטיס", review: "קישור לביקורות בגוגל", tel: "טלפון החנות", whatsapp: "וואטסאפ", insta2: "אינסטגרם (@שם)", site: "אתר", addr: "כתובת",
    save: "שמירה", saved: "נשמר!", preview: "תצוגה מקדימה", active: "הכרטיס פעיל",
    shareT: "קוד ה-QR לדלפק", shareS: "שימו ליד הקופה: הלקוחות סורקים ומקבלים כרטיס תוך 20 שניות.", print: "להדפיס את השלט", copy: "להעתיק קישור", copied: "הועתק!",
    posterT: "כרטיס המועדון שלכם", posterS: "סרקו אותי · בלי אפליקציה · 20 שניות", walletState: "ארנק: {g} · {a}", gOn: "Google מוכן", gOff: "Google בהכנה", aOn: "Apple מוכן", aOff: "Apple בהכנה",
    badLink: "הקישור צריך להתחיל ב-https://", logoBig: "התמונה כבדה מדי, בחרו קטנה יותר.",
    tagline: "משפט קצר (צרפתית)", taglineHe: "משפט קצר (עברית)", taglinePh: "לדוגמה: הקפה הכי טוב בנתניה", wifiSsid: "שם הרשת", wifiPass: "סיסמה",
    tiktok2: "טיקטוק (@שם)", fb2: "פייסבוק (שם הדף)", yt2: "יוטיוב (@ערוץ)", coverBig: "התמונה כבדה מדי, בחרו אחרת.",
    powered0: "כרטיס מועדון", prog: "{a} / {b} חותמות", nextGift: "המתנה שלכם", tpl: "רעיונות להודעות", csv: "להוריד את הרשימה (Excel)", shareWa: "לשלוח את הקישור בוואטסאפ",
    tpls: ["בסוף השבוע: חותמות כפולות!", "חדש בתפריט: בואו לטעום!", "האפי האוור היום 16:00–18:00.", "תודה על הנאמנות: הפתעה מחכה לכם בקופה."],
    joinPerks: ["חותמת בכל ביקור", "מתנה בסוף", "בלי להוריד כלום"], walletT: "שמרו אותו בטלפון", saveHint: "הוא מתעדכן לבד בכל חותמת."
  }
};
let L = "fr";
function initLang() {
  const q = new URLSearchParams(location.search);
  let l = q.get("lang");
  if (!l) { try { l = localStorage.getItem("fc.lang"); } catch (e) { /* bloqué */ } }
  if (!l) l = /^he|^iw/.test(navigator.language || "") ? "he" : "fr";
  setLang(l);
}
function setLang(l) {
  L = l === "he" ? "he" : "fr";
  document.documentElement.lang = L; document.documentElement.dir = L === "he" ? "rtl" : "ltr";
  try { localStorage.setItem("fc.lang", L); } catch (e) { /* bloqué */ }
}
const t = (k, v) => { const s = T[L][k] != null ? T[L][k] : T.fr[k]; return String(s == null ? k : s).replace(/\{(\w+)\}/g, (_, x) => (v && v[x] != null ? v[x] : "")); };
const ta = k => T[L][k] || T.fr[k];
const shopName = s => (L === "he" && s.name_he) || s.name;
const rewardOf = s => (L === "he" ? s.reward_he || s.reward : s.reward || s.reward_he) || (L === "he" ? "מתנה" : "un cadeau");
const giftOf = s => (L === "he" ? s.birthday_gift_he || s.birthday_gift : s.birthday_gift || s.birthday_gift_he);
const logoSrc = s => s.logo ? `${C.fn}/logo/${s.code}.png?v=${s.logo_v}` : "";

function shade(hex, k) {
  const m = parseInt(String(hex || "#7A3E1D").replace("#", ""), 16) || 0x7a3e1d;
  const ch = v => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return "#" + [m >> 16 & 255, m >> 8 & 255, m & 255].map(v => ch(v).toString(16).padStart(2, "0")).join("");
}
function heroSvg(s, stamps, gifts, pop) {
  const W = 1032, H = 336, n = s.stamps_needed, cols = n <= 5 ? n : n <= 12 ? Math.ceil(n / 2) : Math.ceil(n / 3), rows = Math.ceil(n / cols);
  const pad = H * 0.12, cell = Math.min((W - pad * 2) / cols, (H - pad * 2) / rows), r = cell * 0.38, gx = (W - cols * cell) / 2, gy = (H - rows * cell) / 2;
  const base = s.color || "#7A3E1D", dark = shade(base, -0.25), cream = "#FFF6EA", gold = "#FFC542", icon = ICO.I[s.theme] || ICO.I.heart;
  let cells = "";
  for (let i = 0; i < n; i++) {
    const col = L === "he" ? cols - 1 - (i % cols) : i % cols, cx = gx + col * cell + cell / 2, cy = gy + Math.floor(i / cols) * cell + cell / 2, on = i < stamps, last = i === n - 1;
    const sc = (r * 1.32) / 24, rot = on ? ((i * 37) % 13) - 6 : 0, q = r * 0.42, anim = on && i === pop ? ' class="stp"' : "";
    const ic = (st, op, d, w) => `<g transform="translate(${cx} ${cy}) rotate(${rot}) translate(${-12 * sc} ${-12 * sc}) scale(${sc})" fill="none" stroke="${st}" stroke-opacity="${op}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></g>`;
    const tile = (f, fo, st = "none", sw = 0) => `<rect x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" rx="${q}" fill="${f}" fill-opacity="${fo}" stroke="${st}" stroke-width="${sw}" transform="rotate(${rot} ${cx} ${cy})"/>`;
    if (on) cells += `<g${anim} style="transform-origin:${cx}px ${cy}px"><rect x="${cx - r}" y="${cy - r + r * 0.12}" width="${2 * r}" height="${2 * r}" rx="${q}" fill="${dark}" opacity=".35" transform="rotate(${rot} ${cx} ${cy})"/>${tile(cream, 1)}${ic(base, 1, icon, 2.2)}</g>`;
    else if (last) cells += tile(gold, 0.18, gold, r * 0.09) + ic(gold, 1, ICO.I.gift, 2);
    else cells += tile("#ffffff", 0.14) + ic(cream, 0.45, icon, 1.9);
  }
  const glow = gifts > 0 ? `<rect x="${W * 0.02}" y="${H * 0.04}" width="${W * 0.96}" height="${H * 0.92}" rx="${H * 0.12}" fill="none" stroke="${gold}" stroke-width="${H * 0.025}"/>` : "";
  return `<svg class="fc-hero" viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg"><style>.stp{animation:stp .6s cubic-bezier(.2,.9,.3,1.4) both}@keyframes stp{0%{transform:scale(1.8);opacity:0}60%{transform:scale(.92);opacity:1}100%{transform:scale(1)}}</style>
    <rect width="${W}" height="${H}" fill="${base}"/>${glow}${cells}</svg>`;
}
// Couleur du texte sur la couleur du commerce (foncé sur une couleur claire, comme une carte dorée)
function inkOn(hex) {
  const m = parseInt(String(hex || "#7A3E1D").replace("#", ""), 16) || 0;
  const [r, g, b] = [m >> 16 & 255, m >> 8 & 255, m & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#111418" : "#FFFFFF";
}
// Bandeau sans photo : motif discret des icônes du commerce sur sa couleur
function coverPattern(s) {
  const ink = inkOn(s.color), d = ICO.I[s.theme] || ICO.I.heart; let g = "";
  for (let i = 0; i < 18; i++) { const x = (i % 6) * 70 + (Math.floor(i / 6) % 2) * 35 + 12, y = Math.floor(i / 6) * 44 + 8;
    g += `<g transform="translate(${x} ${y}) rotate(${(i * 23) % 30 - 15} 12 12)"><path d="${d}" fill="none" stroke="${ink}" stroke-opacity=".16" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></g>`; }
  return `<svg viewBox="0 0 420 140" preserveAspectRatio="xMidYMid slice" width="100%" height="100%" aria-hidden="true"><rect width="420" height="140" fill="${esc(s.color)}"/>${g}</svg>`;
}
// La carte (même allure que dans le Wallet) : en-tête, photo du commerce, ronds des tampons, QR code
function cardHtml(s, c, opts = {}) {
  const lg = opts.logo || logoSrc(s), n = s.stamps_needed, st = c ? c.stamps : Math.min(3, n - 1), gifts = c ? c.rewards_ready : 0, ink = inkOn(s.color);
  const dots = Array.from({ length: n }, (_, i) => {
    const on = i < st || gifts > 0, last = i === n - 1;
    return `<i class="dot${on ? " on" : ""}${last ? " last" : ""}${on && i === opts.popIndex ? " stp" : ""}">${on ? ICO.svg(s.theme, 13, s.color, 2.4) : last ? sv(P.gift, 12, ink, 2) : ""}</i>`;
  }).join("");
  return `<div class="fc${opts.pop ? " pop" : ""}" style="--c:${esc(s.color)};--fci:${ink}">
    <div class="fc-head"><span class="fc-logo">${lg ? `<img src="${esc(lg)}" alt="">` : ICO.svg(s.theme, 24, s.color, 2)}</span>
      <b class="fc-name"><bdi>${esc(shopName(s))}</bdi></b>
      <span class="fc-kv"><small>${esc(t("stamps"))}</small><b>${ltr(st + "/" + n)}</b></span></div>
    <div class="fc-cover">${opts.cover ? `<img src="${esc(opts.cover)}" alt="">` : coverPattern(s)}</div>
    <div class="fc-rw"><small>${esc(rewardOf(s))} · ${esc(t("eq", { n }).replace(/\s*=\s*$/, ""))}</small><div class="dots">${dots}</div></div>
    ${opts.qr ? `<div class="fc-qr"><div><div id="fcQr"></div><span>${esc(c ? c.name : "")}</span></div></div>` : `<div style="height:16px"></div>`}
  </div>`;
}
function qr(el, text, size) { if (el && window.QRCode) { el.innerHTML = ""; new QRCode(el, { text, width: size, height: size, colorDark: "#111418", colorLight: "#FFFFFF", correctLevel: QRCode.CorrectLevel.M }); } }
function confetti(host) {
  const cols = ["#E8590C", "#0F1F3D", "#F5C24B", "#7CC6A4", "#9DB7F5"];
  const box = document.createElement("div");
  box.style.cssText = "position:fixed;inset:0;pointer-events:none;z-index:50;overflow:hidden";
  for (let i = 0; i < 60; i++) {
    const p = document.createElement("i"), x = Math.random() * 100, d = 1.6 + Math.random() * 1.6;
    p.style.cssText = `position:absolute;top:-20px;left:${x}%;width:10px;height:16px;border-radius:2px;background:${cols[i % 5]};animation:cf ${d}s ${Math.random() * .5}s ease-in forwards`;
    box.appendChild(p);
  }
  const st = document.createElement("style");
  st.textContent = "@keyframes cf{to{transform:translateY(110vh) rotate(720deg)}}";
  box.appendChild(st); (host || document.body).appendChild(box);
  setTimeout(() => box.remove(), 4000);
}
const sv = (d, sz = 22, st = "#111418", w = 1.9) => `<svg width="${sz}" height="${sz}" viewBox="0 0 24 24" fill="none" stroke="${st}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const P = {
  mark: "M7 4h10a3 3 0 0 1 3 3v10a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z M8.5 12.2l2.4 2.4 4.8-5",
  cam: "M4 8h3l1.5-2h7L17 8h3v11H4z M12 16.5a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4",
  pin: "M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z M12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4",
  share: "M12 3v12 M7.5 7.5 12 3l4.5 4.5 M5 13v6h14v-6",
  star: "M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z",
  gift: "M4 10h16v10H4z M3 7h18v3H3z M12 7v13 M12 7c-1.5-3-5-3-5-1s3 1 5 1c2 0 5 1 5-1s-3.5-2-5 1",
  users: "M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2.5 20a6.5 6.5 0 0 1 13 0 M16 4.5a3.5 3.5 0 0 1 0 6.5 M18 14a6 6 0 0 1 3.5 6",
  stamp: "M9 4h6v5l3 3v3H6v-3l3-3z M5 19h14",
  card: "M3 6h18v12H3z M3 10h18",
  qr: "M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h2v2h-2z M18 14h2 M14 18h2 M18 18h2v2",
  dl: "M12 4v11 M7.5 10.5 12 15l4.5-4.5 M5 20h14",
  bell: "M6 16V11a6 6 0 0 1 12 0v5l2 2H4z M10 20a2 2 0 0 0 4 0",
  cake: "M4 20h16v-7H4z M4 15c2 1.5 4 1.5 6 0s4-1.5 6 0 4 1.5 4 0 M12 9v4 M12 5.5v.5",
  back: "M4 12a8 8 0 1 0 2.5-5.8 M4 4v4h4",
  heart: "M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z",
  chart: "M4 20V10 M10 20V4 M16 20v-7 M22 20H2",
  send: "M4 12 20 4l-6 16-3-7z M11 13l9-9",
  lock: "M6 11h12v9H6z M8.5 11V8a3.5 3.5 0 0 1 7 0v3",
  check: "M5 12.5l4.5 4.5L19 7.5"
};
const MARK = `<i>${sv(P.check, 20, "#fff", 2.6)}</i>`;
const GW = '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="5" rx="2" fill="#4285F4"/><rect x="3" y="8" width="18" height="5" rx="2" fill="#EA4335"/><rect x="3" y="12" width="18" height="5" rx="2" fill="#FBBC04"/><rect x="3" y="15" width="18" height="5" rx="2" fill="#34A853"/></svg>';
const AW = '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3.5" fill="#fff"/><rect x="5" y="6.5" width="14" height="3" rx="1" fill="#34C759"/><rect x="5" y="9.5" width="14" height="3" rx="1" fill="#FF9500"/><rect x="5" y="12.5" width="14" height="3" rx="1" fill="#FF2D55"/></svg>';
const ICS = {
  call: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#111418" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h3l2 5-2.5 1.5a11 11 0 0 0 6 6L15 14l5 2v3a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',
  wa: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#111418" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20l1.3-3.9A8 8 0 1 1 8 19z"/><path d="M9 9.5c.5 2 2.5 4 4.5 4.5l1-1.5 2 1-.5 1.5c-3 .5-7-3.5-6.5-6.5L11 8l1 2z"/></svg>',
  map: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#111418" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-6-5.5-6-11a6 6 0 0 1 12 0c0 5.5-6 11-6 11z"/><circle cx="12" cy="10" r="2.2"/></svg>',
  web: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#111418" stroke-width="1.9" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>',
  insta: '<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#111418" stroke-width="1.9"><rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.8" cy="7.2" r="1" fill="#111418"/></svg>',
};
const wa = (ph, txt) => "https://wa.me/" + (ph ? String(ph).replace(/\D/g, "").replace(/^0/, "972") : "") + "?text=" + encodeURIComponent(txt || "");

// ===== Page client (carte.html) : la page du commerce, comme une petite appli =====
// Photo + logo rond + accroche, puis une liste : tampons et QR code, avis Google, menu, Wi-Fi, boîte à idées, Sudoku, réseaux.
// Inscription dans un panneau qui monte du bas, puis « Création de votre carte… » et « Votre carte est prête » (+ Wallet).
const X = {
  fr: { start: "Commencer à cumuler des tampons", startS: "{n} tampons = {r}", towards: "{a} / {b} tampons avant : {r}", showQr: "Montrer mon QR code", ask: "Demander mon tampon", askWait: "Demande envoyée", askWaitS: "{shop} valide sur son téléphone. Gardez cette page ouverte.", askOk: "Tampon ajouté !", askOkS: "Plus que {n} passage(s) avant : {r}", askWon: "Bravo, votre cadeau est prêt !", askNo: "Demande refusée", askNoS: "Demandez au comptoir si besoin.", askExp: "Demande expirée", askExpS: "Le commerce n'a pas répondu. Vous pouvez redemander.", askDaily: "Déjà un tampon aujourd'hui", askDailyS: "À votre prochain passage !", askCancel: "Annuler la demande", askAgain: "Redemander", review: "Laisser un avis Google",
    menu: "Voir le menu", wifi: "Se connecter au Wi-Fi", ideas: "Boîte à idées", sudoku: "Jouer au Sudoku", invite: "Inviter un ami", inviteS: "Vous gagnez {n} tampon(s)",
    demoReset: "Recommencer la démo", already: "Déjà une carte ? Tapez le même prénom et le même téléphone : on la retrouve.", open: "Ouvrir", clipS: "Votre carte de fidélité", done: "Terminé", earnT: "Cumulez des récompenses", earnS: "Collectez {n} tampons pour : {r}", bdayL: "Votre anniversaire, pour recevoir un cadeau ce jour-là", month: "Mois", day: "Jour",
    privacy: "{shop} utilise votre prénom et votre téléphone pour gérer votre carte. Rien d'autre.", get: "Obtenir ma carte", building: "Création de votre carte…", ready: "Votre carte est prête",
    menuT: "Notre menu", search: "Rechercher dans le menu", noMenu: "Le menu arrive bientôt.", wifiT: "Wi-Fi", net: "Réseau", pass: "Mot de passe", copyPass: "Copier le mot de passe", copied: "Copié !",
    wifiHow: "Ouvrez les réglages Wi-Fi de votre téléphone, choisissez « {s} » et collez le mot de passe.", ideasT: "Votre avis, en toute franchise", ideasS: "C'est anonyme : le commerce ne sait pas qui écrit.",
    ideasPh: "Ce que vous avez aimé, ou ce qu'on pourrait faire mieux.", photo: "Joindre une photo", send: "Envoyer", thanks: "Merci ! Votre message est bien arrivé.", tooMany: "Vous avez déjà envoyé plusieurs messages aujourd'hui.",
    sudokuT: "Sudoku", sudokuS: "Remplissez la grille : chaque ligne, colonne et carré contient 1 à 9.", newGame: "Nouvelle grille", win: "Bravo, grille terminée !", erase: "Effacer",
    bkRdv: "Prendre rendez-vous", bkTable: "Réserver une table", bkMine: "Mes rendez-vous", bkMineS: "{n} à venir", bkService: "Choisissez une prestation", bkStaff: "Avec qui ?", bkAny: "Peu importe",
    bkParty: "Combien de personnes ?", bkWhen: "Choisissez le jour et l'heure", bkNoSlot: "Plus de place ce jour-là. Essayez un autre jour.", bkClosed: "Fermé", bkConfirm: "Confirmer le rendez-vous", bkConfirmT: "Confirmer la réservation",
    bkNote: "Un mot pour le commerce (facultatif)", bkDone: "C'est réservé !", bkDoneS: "On vous attend. Un rappel arrive sur votre carte le jour même.", bkIcs: "Ajouter à mon agenda", bkCancel: "Annuler",
    bkCancelQ: "Annuler ce rendez-vous ?", bkNone: "Aucun rendez-vous à venir.", bkTaken: "Ce créneau vient d'être pris. Choisissez-en un autre.", bkTooMany: "Vous avez déjà 3 rendez-vous à venir.",
    bkTakenS: "Déjà réservé", bkPeople: "{n} pers.", bkMin: "{n} min", bkBack: "Retour", bkNeedCard: "Votre prénom et votre téléphone, pour confirmer :",
    days: ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."], daysL: ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"],
    gift: "Votre cadeau vous attend !", giftS: "Montrez votre QR code au comptoir.", follow: "Suivez-nous", keep: "Gardez cette page : votre carte est toujours ici.",
    months: ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août", "septembre", "octobre", "novembre", "décembre"] },
  he: { start: "להתחיל לצבור חותמות", startS: "{n} חותמות = {r}", towards: "{a} / {b} חותמות עד: {r}", showQr: "להציג את קוד ה-QR שלי", ask: "לבקש חותמת", askWait: "הבקשה נשלחה", askWaitS: "{shop} מאשרים בטלפון. השאירו את הדף פתוח.", askOk: "החותמת נוספה!", askOkS: "עוד {n} ביקורים עד: {r}", askWon: "כל הכבוד, המתנה מחכה לך!", askNo: "הבקשה נדחתה", askNoS: "אפשר לשאול בקופה.", askExp: "הבקשה פגה", askExpS: "העסק לא ענה. אפשר לבקש שוב.", askDaily: "כבר קיבלתם חותמת היום", askDailyS: "נתראה בביקור הבא!", askCancel: "לבטל את הבקשה", askAgain: "לבקש שוב", review: "להשאיר ביקורת בגוגל",
    menu: "לראות את התפריט", wifi: "להתחבר ל-Wi-Fi", ideas: "תיבת הצעות", sudoku: "לשחק סודוקו", invite: "להזמין חבר", inviteS: "מרוויחים {n} חותמות",
    demoReset: "להתחיל את ההדגמה מחדש", already: "כבר יש לכם כרטיס? כתבו את אותו שם ואותו טלפון: נמצא אותו.", open: "לפתוח", clipS: "כרטיס המועדון שלכם", done: "סיום", earnT: "צוברים מתנות", earnS: "אוספים {n} חותמות ומקבלים: {r}", bdayL: "יום ההולדת שלכם, כדי לקבל מתנה ביום הזה", month: "חודש", day: "יום",
    privacy: "{shop} משתמש בשם ובטלפון שלכם רק כדי לנהל את הכרטיס.", get: "לקבל את הכרטיס", building: "יוצרים את הכרטיס שלכם…", ready: "הכרטיס שלכם מוכן",
    menuT: "התפריט שלנו", search: "חיפוש בתפריט", noMenu: "התפריט יגיע בקרוב.", wifiT: "Wi-Fi", net: "רשת", pass: "סיסמה", copyPass: "להעתיק את הסיסמה", copied: "הועתק!",
    wifiHow: "פתחו את הגדרות ה-Wi-Fi בטלפון, בחרו «{s}» והדביקו את הסיסמה.", ideasT: "הדעה שלכם, בכנות", ideasS: "זה אנונימי: העסק לא יודע מי כתב.",
    ideasPh: "מה אהבתם, או מה אפשר לעשות טוב יותר.", photo: "לצרף תמונה", send: "שליחה", thanks: "תודה! ההודעה התקבלה.", tooMany: "כבר שלחתם כמה הודעות היום.",
    sudokuT: "סודוקו", sudokuS: "מלאו את הלוח: בכל שורה, עמודה וריבוע יש 1 עד 9.", newGame: "לוח חדש", win: "כל הכבוד, סיימתם!", erase: "מחיקה",
    bkRdv: "לקבוע תור", bkTable: "להזמין שולחן", bkMine: "התורים שלי", bkMineS: "{n} קרובים", bkService: "בחרו שירות", bkStaff: "אצל מי?", bkAny: "לא משנה",
    bkParty: "כמה אנשים?", bkWhen: "בחרו יום ושעה", bkNoSlot: "אין מקום ביום הזה. נסו יום אחר.", bkClosed: "סגור", bkConfirm: "לאשר את התור", bkConfirmT: "לאשר את ההזמנה",
    bkNote: "מילה לעסק (לא חובה)", bkDone: "ההזמנה נקבעה!", bkDoneS: "מחכים לכם. תזכורת תגיע לכרטיס ביום עצמו.", bkIcs: "להוסיף ליומן", bkCancel: "ביטול",
    bkCancelQ: "לבטל את התור?", bkNone: "אין תורים קרובים.", bkTaken: "המקום הזה נתפס עכשיו. בחרו שעה אחרת.", bkTooMany: "כבר יש לכם 3 תורים קרובים.",
    bkTakenS: "כבר תפוס", bkPeople: "{n} אנשים", bkMin: "{n} דק׳", bkBack: "חזרה", bkNeedCard: "השם והטלפון שלכם, כדי לאשר:",
    days: ["א׳", "ב׳", "ג׳", "ד׳", "ה׳", "ו׳", "ש׳"], daysL: ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"],
    gift: "המתנה מחכה לכם!", giftS: "הציגו את קוד ה-QR בקופה.", follow: "עקבו אחרינו", keep: "שמרו את הדף: הכרטיס שלכם תמיד כאן.",
    months: ["ינואר", "פברואר", "מרץ", "אפריל", "מאי", "יוני", "יולי", "אוגוסט", "ספטמבר", "אוקטובר", "נובמבר", "דצמבר"] }
};
const x = (k, v) => { const s = X[L][k] != null ? X[L][k] : X.fr[k]; return typeof s === "string" ? s.replace(/\{(\w+)\}/g, (_, y) => (v && v[y] != null ? v[y] : "")) : s; };
const SOC = {
  insta: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#111418" stroke-width="1.9"><rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="3.6"/><circle cx="16.8" cy="7.2" r="1" fill="#111418"/></svg>',
  tiktok: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#111418" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4v10.5a3.5 3.5 0 1 1-3.5-3.5 M14 4c.5 2.5 2.3 4 5 4.2"/></svg>',
  fb: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#111418" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 8H17V4.5h-2.5A3.5 3.5 0 0 0 11 8v2.5H8.5V14H11v6h3.5v-6H17l.5-3.5h-3V8.5a.5.5 0 0 1 .5-.5z"/></svg>',
  yt: '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#111418" stroke-width="1.9" stroke-linejoin="round"><rect x="3" y="6" width="18" height="12" rx="4"/><path d="M10.5 9.5v5l4-2.5z" fill="#111418"/></svg>',
  g: '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.7 3-4.3 3-7.3z" fill="#4285F4"/><path d="M12 22c2.7 0 5-.9 6.6-2.4l-3.2-2.5c-.9.6-2 1-3.4 1-2.6 0-4.8-1.8-5.6-4.1H3.1v2.6A10 10 0 0 0 12 22z" fill="#34A853"/><path d="M6.4 14a6 6 0 0 1 0-3.9V7.5H3.1a10 10 0 0 0 0 9z" fill="#FBBC04"/><path d="M12 6c1.5 0 2.8.5 3.8 1.5l2.8-2.8A10 10 0 0 0 3.1 7.5L6.4 10C7.2 7.8 9.4 6 12 6z" fill="#EA4335"/></svg>'
};
// Dates de l'agenda : chaînes « AAAA-MM-JJ » (heure d'Israël côté serveur)
const dAdd = (d, n) => { const t = new Date(d + "T12:00:00Z"); t.setUTCDate(t.getUTCDate() + n); return t.toISOString().slice(0, 10); };
const dDow = d => new Date(d + "T12:00:00Z").getUTCDay();
const dNum = d => +d.slice(8, 10);
const dLong = (d, L) => new Date(d + "T12:00:00Z").toLocaleDateString(L === "he" ? "he-IL" : "fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const PX = { cal: "M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4", table: "M4 9h16 M6 9v10 M18 9v10 M9 5h6", menu: "M6 3h12v18H6z M9 7h6 M9 11h6 M9 15h4", wifi: "M2.5 9a14 14 0 0 1 19 0 M5.5 12.5a9.5 9.5 0 0 1 13 0 M8.7 16a5 5 0 0 1 6.6 0 M12 19.5h.01",
  box: "M4 7h16v13H4z M3 4h18v3H3z M9.5 11h5", grid: "M4 4h4v4H4z M10 4h4v4h-4z M16 4h4v4h-4z M4 10h4v4H4z M10 10h4v4h-4z M16 10h4v4h-4z M4 16h4v4H4z M10 16h4v4h-4z M16 16h4v4h-4z",
  chev: "M9 6l6 6-6 6", heartF: "M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z" };

// Petit Sudoku (grille générée, ~38 chiffres donnés)
function sudokuNew() {
  const g = Array(81).fill(0), ok = (i, v) => { const r = Math.floor(i / 9), c = i % 9, br = r - r % 3, bc = c - c % 3;
    for (let k = 0; k < 9; k++) { if (g[r * 9 + k] === v || g[k * 9 + c] === v || g[(br + Math.floor(k / 3)) * 9 + bc + k % 3] === v) return false; } return true; };
  const fill = i => { if (i === 81) return true; const ns = [1, 2, 3, 4, 5, 6, 7, 8, 9].sort(() => Math.random() - 0.5);
    for (const v of ns) { if (ok(i, v)) { g[i] = v; if (fill(i + 1)) return true; g[i] = 0; } } return false; };
  fill(0);
  const sol = g.slice(), given = Array(81).fill(true), idx = [...Array(81).keys()].sort(() => Math.random() - 0.5);
  idx.slice(0, 43).forEach(i => { given[i] = false; });
  return { sol, given, cur: sol.map((v, i) => given[i] ? v : 0), sel: -1 };
}

async function pageCard() {
  initLang();
  const root = document.getElementById("app"), q = new URLSearchParams(location.search);
  const code0 = (q.get("s") || "").toUpperCase(), ref = q.get("ref");
  try { if (window.self !== window.top) document.documentElement.classList.add("framed"); } catch (e) { document.documentElement.classList.add("framed"); }
  let token = q.get("c") || (q.get("demo") && C.demo), data = null, shop = null, cover = null, menu = null, sheet = null, popIdx, sdk = null, fbPhoto = null, building = false;
  // Petite carte d'ouverture (comme une « mini-appli » sur iPhone) : à chaque scan du QR code du comptoir, une fois par visite
  let bk = null, myb = null;   // réservation en cours, mes rendez-vous
  let rq = null, rqT = null;   // demande de tampon (validée par le commerçant)
  let intro = !!code0 && !q.get("c") && !q.get("noclip"); try { if (sessionStorage.getItem("fc.intro." + code0)) intro = false; } catch (e) { /* bloqué */ }
  const KEY = c => "fc.card." + c;
  if (!token && code0) { try { token = localStorage.getItem(KEY(code0)); } catch (e) { /* bloqué */ } }
  const st = await walletStatus();
  const S = () => (data && data.shop) || shop, card = () => data && data.card;

  function rowHtml(attr, ic, bg, label, sub) {
    return `<button class="lrow" ${attr}><span class="lic" style="background:${bg}">${ic}</span><span class="grow"><b>${esc(label)}</b>${sub ? `<small>${esc(sub)}</small>` : ""}</span>${sv(PX.chev, 18, "#9AA1AB", 2)}</button>`;
  }
  function draw() {
    const s = S();
    if (!s) { root.innerHTML = `<div class="top"><span class="brandmini">${MARK}</span><button class="chip" data-lang>${esc(t("lang"))}</button></div><div class="box" style="margin-top:30px"><b>${esc(t("unknown"))}</b></div>`; return; }
    const c = card(), n = s.stamps_needed, demo = s.code === "HOPDEMO" || q.get("demo") || q.get("ex");
    const tag = (L === "he" ? s.tagline_he || s.tagline : s.tagline || s.tagline_he) || "";
    const askBtn = c && s.self_stamp ? `<button class="btn orange big" style="margin-top:14px" data-ask>${sv(P.stamp, 18, "#fff")}${esc(x("ask"))}</button>` : "";
    const reward = c ? (c.rewards_ready > 0
      ? `<div class="lcard"><div class="line-act"><span class="lic" style="background:var(--p-yellow)">${sv(P.gift)}</span><span class="grow"><b>${esc(x("gift"))}</b><small>${esc(x("giftS"))}</small></span></div>
         ${askBtn}<button class="btn dark big" style="margin-top:${askBtn ? 10 : 14}px" data-sh="qr">${sv(P.qr, 18, "#fff")}${esc(x("showQr"))}</button></div>`
      : `<div class="lcard"><div class="line-act"><span class="lic" style="background:var(--p-pink)">${sv(PX.heartF, 20, "#D6336C")}</span><span class="grow"><b>${esc(x("towards", { a: c.stamps, b: n, r: rewardOf(s) }))}</b></span></div>
         <div class="dots big">${Array.from({ length: n }, (_, i) => `<i class="dot${i < c.stamps ? " on" : ""}${i === popIdx ? " stp" : ""}"></i>`).join("")}</div>
         ${askBtn}<button class="btn dark big" style="margin-top:${askBtn ? 10 : 14}px" data-sh="qr">${sv(P.qr, 18, "#fff")}${esc(x("showQr"))}</button></div>`)
      : rowHtml('data-sh="join"', sv(PX.heartF, 20, "#D6336C"), "var(--p-pink)", x("start"), x("startS", { n, r: rewardOf(s) }));
    const rows = [reward];
    if (s.review_url) rows.push(`<a class="lrow" target="_blank" rel="noopener" href="${esc(s.review_url)}"><span class="lic" style="background:var(--soft)">${SOC.g}</span><span class="grow"><b>${esc(x("review"))}</b></span>${sv(PX.chev, 18, "#9AA1AB", 2)}</a>`);
    if (s.booking_kind === "rdv" || s.booking_kind === "table") {
      rows.push(rowHtml('data-sh="book"', sv(s.booking_kind === "table" ? PX.table : PX.cal, 20, "#0F1F3D"), "var(--p-yellow)", x(s.booking_kind === "table" ? "bkTable" : "bkRdv")));
      if (myb && myb.length) rows.push(rowHtml('data-sh="mybk"', sv(PX.cal, 20, "#2F5BB7"), "var(--p-blue)", x("bkMine"), x("bkMineS", { n: myb.length })));
    }
    if (s.has_menu) rows.push(rowHtml('data-sh="menu"', sv(PX.menu, 20, "#B4580F"), "var(--p-peach)", x("menu")));
    if (s.wifi_ssid) rows.push(rowHtml('data-sh="wifi"', sv(PX.wifi, 20, "#1E7A46"), "var(--p-green)", x("wifi")));
    if (s.feedback_on) rows.push(rowHtml('data-sh="ideas"', sv(PX.box, 20, "#2F5BB7"), "var(--p-blue)", x("ideas")));
    if (s.game_on) rows.push(rowHtml('data-sh="sudoku"', sv(PX.grid, 20, "#6B3FB5", 1.7), "var(--p-violet)", x("sudoku")));
    if (c && s.referral_stamps > 0) rows.push(rowHtml("data-share", sv(P.users, 20, "#8A5A00"), "var(--p-yellow)", x("invite"), x("inviteS", { n: s.referral_stamps })));
    const soc = [];
    if (s.instagram) soc.push(`<a class="soc" target="_blank" rel="noopener" aria-label="Instagram" href="https://instagram.com/${esc(s.instagram)}">${SOC.insta}</a>`);
    if (s.tiktok) soc.push(`<a class="soc" target="_blank" rel="noopener" aria-label="TikTok" href="https://www.tiktok.com/@${esc(String(s.tiktok).replace(/^@/, ""))}">${SOC.tiktok}</a>`);
    if (s.facebook) soc.push(`<a class="soc" target="_blank" rel="noopener" aria-label="Facebook" href="https://facebook.com/${esc(s.facebook)}">${SOC.fb}</a>`);
    if (s.youtube) soc.push(`<a class="soc" target="_blank" rel="noopener" aria-label="YouTube" href="https://youtube.com/${esc(/^@|^channel\//.test(s.youtube) ? s.youtube : "@" + s.youtube)}">${SOC.yt}</a>`);
    if (s.whatsapp) soc.push(`<a class="soc" target="_blank" rel="noopener" aria-label="WhatsApp" href="${esc(wa(s.whatsapp, ""))}">${ICS.wa}</a>`);
    if (s.phone) soc.push(`<a class="soc" aria-label="${esc(t("call"))}" href="tel:${esc(s.phone)}">${ICS.call}</a>`);
    if (s.address) soc.push(`<a class="soc" target="_blank" rel="noopener" aria-label="${esc(t("map"))}" href="https://maps.google.com/?q=${encodeURIComponent(s.address)}">${ICS.map}</a>`);
    if (s.website) soc.push(`<a class="soc" target="_blank" rel="noopener" aria-label="${esc(t("web"))}" href="${esc(s.website)}">${ICS.web}</a>`);
    const lg = logoSrc(s);
    root.innerHTML = `<div class="shop-cover">${cover ? `<img src="${esc(cover)}" alt="">` : coverPattern(s)}
        <div class="cover-bar">${demo ? `<span class="chip demo">${esc(t("demo"))}</span>` : "<span></span>"}<button class="chip glass" data-lang>${esc(t("lang"))}</button></div></div>
      <div class="shop-id"><span class="shop-logo" style="background:${esc(s.color)}">${lg ? `<img src="${esc(lg)}" alt="">` : ICO.svg(s.theme, 34, inkOn(s.color), 2)}</span>
        <div class="grow"><h1><bdi>${esc(shopName(s))}</bdi></h1>${tag ? `<p>${esc(tag)}</p>` : ""}</div></div>
      <div class="lrows rise">${rows.join("")}</div>
      ${soc.length ? `<div class="socs">${soc.join("")}</div>` : ""}
      ${c ? `<p class="muted small" style="text-align:center;margin:18px 0 0">${esc(x("keep"))}</p>` : ""}
      ${demo ? `<div style="text-align:center;margin-top:16px"><button class="btn sm" data-demoreset>${sv(P.back, 16)}${esc(x("demoReset"))}</button></div>` : ""}
      <p class="foot" style="border:0;margin-top:22px"><span class="brandmini" style="justify-content:center;font-size:13px;color:#5A6270">${MARK.replace("<i>", '<i style="width:22px;height:22px;border-radius:6px">').replace('width="20" height="20"', 'width="14" height="14"')}${esc(t("powered"))}</span></p>
      <div class="sheet-bg${sheet ? " on" : ""}" data-close></div><div class="sheet${sheet ? " on" : ""}" id="sheet">${sheet ? sheetHtml() : ""}</div>
      ${intro ? `<div class="clip-bg"></div><div class="clip" role="dialog"><div class="clip-top" style="background:${esc(s.color)}">
          <button class="clip-x" data-introclose aria-label="${esc(x("done"))}">${sv("M6 6l12 12M18 6L6 18", 18, inkOn(s.color), 2.2)}</button>
          <span class="clip-logo">${lg ? `<img src="${esc(lg)}" alt="">` : ICO.svg(s.theme, 64, s.color, 1.8)}</span></div>
        <div class="clip-bot"><div class="grow"><b><bdi>${esc(shopName(s))}</bdi></b><small>${esc(tag || x("clipS"))}</small></div><button class="clip-go" data-introclose>${esc(x("open"))}</button></div></div>` : ""}`;
    afterSheet();
  }
  function sheetHtml() {
    const s = S(), c = card(), n = s.stamps_needed, head = (title, close = true) => `<div class="sh-grab"></div><div class="sh-head"><b><bdi>${esc(title || "")}</bdi></b>${close ? `<button class="chip" data-close>${esc(x("done"))}</button>` : ""}</div>`;
    if (sheet === "ask") {
      const st0 = rq ? rq.status : "sending", shopN = "\u2068" + shopName(s) + "\u2069";
      if (st0 === "sending" || st0 === "pending") return head("", false) + `<div class="sh-body ask-b"><span class="ask-ring">${sv(P.stamp, 34, "#0F1F3D", 1.8)}</span>
        <h2 class="h2">${esc(x("askWait"))}</h2><p class="muted">${esc(x("askWaitS", { shop: shopN }))}</p>
        <button class="btn big" style="margin-top:18px" data-askcancel>${esc(x("askCancel"))}</button></div>`;
      if (st0 === "ok") { const left = c ? n - c.stamps : 0, won = c && c.rewards_ready > 0;
        return head("") + `<div class="sh-body ask-b"><span class="ask-ic ok">${sv(P.check, 38, "#fff", 2.6)}</span><h2 class="h2">${esc(won ? x("askWon") : x("askOk"))}</h2>
          ${c && !won ? `<p class="muted">${esc(x("askOkS", { n: left, r: rewardOf(s) }))}</p><div class="dots big" style="justify-content:center">${Array.from({ length: n }, (_, i) => `<i class="dot${i < c.stamps ? " on" : ""}${i === c.stamps - 1 ? " stp" : ""}"></i>`).join("")}</div>` : ""}
          <button class="btn dark big" style="margin-top:18px" data-close>${esc(x("done"))}</button></div>`; }
      const k2 = st0 === "refused" ? ["askNo", "askNoS"] : st0 === "daily" ? ["askDaily", "askDailyS"] : ["askExp", "askExpS"];
      return head("") + `<div class="sh-body ask-b"><span class="ask-ic">${sv(st0 === "daily" ? P.check : "M6 6l12 12M18 6L6 18", 34, "#5A6270", 2.2)}</span><h2 class="h2">${esc(x(k2[0]))}</h2><p class="muted">${esc(x(k2[1]))}</p>
        ${st0 === "expired" ? `<button class="btn orange big" style="margin-top:18px" data-ask>${esc(x("askAgain"))}</button>` : ""}<button class="btn big" style="margin-top:10px" data-close>${esc(x("done"))}</button></div>`;
    }
    if (sheet === "join") {
      const gift = giftOf(s);
      return head("") + `<form id="join" novalidate class="sh-body" style="text-align:center">
        <span class="big-ic">${sv(PX.heartF, 30, "#D6336C")}</span><h2 class="h2" style="font-size:24px;margin-top:10px">${esc(x("earnT"))}</h2>
        <p class="muted" style="margin:0 0 16px">${esc(x("earnS", { n, r: rewardOf(s) }))}</p>
        <input class="in soft" name="name" autocomplete="given-name" maxlength="30" placeholder="${esc(t("name"))}">
        <input class="in soft" name="phone" type="tel" inputmode="tel" autocomplete="tel" dir="ltr" placeholder="${esc(L === "he" ? t("phone") : t("phone") + " · 05X XXX XXXX")}" style="margin-top:10px${L === "he" ? ";text-align:right" : ""}">
        <p class="muted small" style="text-align:start;margin:14px 2px 6px">${esc(x("bdayL"))}${gift ? ` : ${esc(gift)}` : ""} <span class="muted">${esc(t("opt"))}</span></p>
        <div class="row" style="gap:10px"><select class="in soft grow" name="bm"><option value="">${esc(x("month"))}</option>${x("months").map((m, i) => `<option value="${i + 1}">${esc(m)}</option>`).join("")}</select>
          <select class="in soft" name="bd" style="width:110px"><option value="">${esc(x("day"))}</option>${Array.from({ length: 31 }, (_, i) => `<option>${i + 1}</option>`).join("")}</select></div>
        <p class="muted small" style="text-align:start;margin:14px 2px">${esc(x("privacy", { shop: "\u2068" + shopName(s) + "\u2069" }))}</p>
        <div class="err hidden" id="err"></div>
        <button class="btn dark big" type="submit">${esc(x("get"))}</button>
        <p class="muted small" style="margin:12px 0 0">${esc(x("already"))}</p></form>`;
    }
    if (sheet === "build") {
      const showA = isApple() || !st.google, showG = !isApple();
      return head(building ? x("building") : x("ready"), !building) + `<div class="sh-body"><div class="build${building ? " go" : " done"}">${cardHtml(s, c, { qr: true, cover, popIndex: popIdx })}</div>
        ${building ? "" : `<div class="rise">${showA ? `<button class="wbtn" data-apple${st.apple ? "" : " disabled"}>${AW}${esc(t("addA"))}</button>` : ""}
        ${showG ? `<button class="wbtn" data-google${st.google ? "" : " disabled"}>${GW}${esc(t("addG"))}</button>` : ""}
        ${(showA && !st.apple) || (showG && !st.google) ? `<p class="muted small" style="text-align:center;margin:10px 0 0">${esc(t("soon"))}</p>` : ""}
        <button class="btn big" style="margin-top:10px" data-close>${esc(x("done"))}</button></div>`}</div>`;
    }
    if (sheet === "qr") {
      const showA = isApple() || !st.google, showG = !isApple();
      return head(shopName(s)) + `<div class="sh-body">${cardHtml(s, c, { qr: true, cover })}
        <p class="muted small" style="text-align:center;margin:12px 0 4px">${esc(t("show"))}</p>
        ${showA ? `<button class="wbtn" data-apple${st.apple ? "" : " disabled"}>${AW}${esc(t("addA"))}</button>` : ""}
        ${showG ? `<button class="wbtn" data-google${st.google ? "" : " disabled"}>${GW}${esc(t("addG"))}</button>` : ""}</div>`;
    }
    if (sheet === "menu") {
      const m = menu || [], cats = m.filter(k => k.items && k.items.length);
      return head(x("menuT")) + `<div class="sh-body">${cats.length ? `<input class="in soft" id="msearch" placeholder="${esc(x("search"))}">
        <div class="mchips">${cats.map((k, i) => `<button data-mcat="${i}">${esc(k.cat || "")}</button>`).join("")}</div>
        <div id="mlist">${cats.map((k, i) => `<section class="mcat" id="mc${i}"><h3>${esc(k.cat || "")}</h3>${k.items.map(it => `<div class="mitem" data-q="${esc(((it.n || "") + " " + (it.d || "")).toLowerCase())}">
          <div class="grow"><b>${esc(it.n || "")}</b>${it.d ? `<small>${esc(it.d)}</small>` : ""}</div>${it.p ? `<span class="mp">${ltr(String(it.p).replace(/\s*₪?\s*$/, "") + " ₪")}</span>` : ""}</div>`).join("")}</section>`).join("")}</div>`
        : `<p class="muted">${esc(menu ? x("noMenu") : t("wait"))}</p>`}</div>`;
    }
    if (sheet === "book") return bookHtml(head);
    if (sheet === "mybk") return head(x("bkMine")) + `<div class="sh-body">${(myb || []).length ? myb.map(m => `<div class="lcard" style="margin-bottom:10px"><div class="line-act">
        <span class="lic" style="background:var(--p-yellow)">${sv(PX.cal, 20, "#0F1F3D")}</span><span class="grow"><b>${esc(dLong(m.start.slice(0, 10), L))} · ${ltr(m.start.slice(11, 16))}</b>
        <small>${esc([L === "he" ? m.service_he || m.service : m.service, m.staff, m.party > 1 ? x("bkPeople", { n: m.party }) : ""].filter(Boolean).join(" · "))}</small></span>
        <button class="btn sm" data-bkcancel="${esc(m.id)}">${esc(x("bkCancel"))}</button></div></div>`).join("") : `<p class="muted">${esc(x("bkNone"))}</p>`}</div>`;
    if (sheet === "wifi") return head(x("wifiT")) + `<div class="sh-body" style="text-align:center"><span class="big-ic" style="background:var(--p-green)">${sv(PX.wifi, 30, "#1E7A46")}</span>
      <div class="box" style="text-align:start;margin-top:16px"><small class="muted">${esc(x("net"))}</small><div style="font-weight:700;font-size:18px"><bdi>${esc(s.wifi_ssid)}</bdi></div>
      ${s.wifi_pass ? `<hr class="sep"><small class="muted">${esc(x("pass"))}</small><div style="font-weight:700;font-size:18px;overflow-wrap:anywhere" dir="ltr">${esc(s.wifi_pass)}</div>` : ""}</div>
      ${s.wifi_pass ? `<button class="btn dark big" data-copywifi>${esc(x("copyPass"))}</button>` : ""}<p class="muted small" style="margin-top:12px">${esc(x("wifiHow", { s: s.wifi_ssid }))}</p></div>`;
    if (sheet === "ideas") return head("") + `<form id="ideas" class="sh-body" novalidate><h2 class="h2" style="font-size:24px">${esc(x("ideasT"))}</h2><p class="muted" style="margin:0 0 14px">${esc(x("ideasS"))}</p>
      <textarea class="in soft" name="body" maxlength="1000" rows="5" placeholder="${esc(x("ideasPh"))}"></textarea>
      <label class="photo-pick">${sv(P.cam, 20)}<span>${esc(fbPhoto ? "✓ " + x("photo") : x("photo"))}</span><input type="file" accept="image/*" id="fbIn" hidden></label>
      ${fbPhoto ? `<img src="${fbPhoto}" alt="" style="width:84px;height:84px;object-fit:cover;border-radius:12px;display:block;margin:4px 0 10px">` : ""}
      <div class="err hidden" id="err"></div><div class="ok hidden" id="okm"></div>
      <button class="btn dark big" type="submit">${esc(x("send"))}</button></form>`;
    if (sheet === "sudoku") {
      if (!sdk) sdk = sudokuNew();
      const won = sdk.cur.every((v, i) => v === sdk.sol[i]);
      const bad = i => { const v = sdk.cur[i]; if (!v || sdk.given[i]) return false; const r = Math.floor(i / 9), cc = i % 9;
        for (let k = 0; k < 81; k++) { if (k !== i && sdk.cur[k] === v) { const r2 = Math.floor(k / 9), c2 = k % 9; if (r2 === r || c2 === cc || (Math.floor(r2 / 3) === Math.floor(r / 3) && Math.floor(c2 / 3) === Math.floor(cc / 3))) return true; } } return false; };
      return head(x("sudokuT")) + `<div class="sh-body"><p class="muted small" style="margin:0 0 12px">${esc(x("sudokuS"))}</p>
        <div class="sdk" dir="ltr">${sdk.cur.map((v, i) => `<button class="${sdk.given[i] ? "g" : ""}${i === sdk.sel ? " sel" : ""}${bad(i) ? " bad" : ""}${Math.floor(i / 9) % 3 === 2 && i < 72 ? " bb" : ""}${i % 9 % 3 === 2 && i % 9 < 8 ? " br" : ""}" data-cell="${i}">${v || ""}</button>`).join("")}</div>
        ${won ? `<div class="ok" style="text-align:center">${esc(x("win"))}</div>` : `<div class="pad" dir="ltr">${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(k => `<button data-num="${k}">${k}</button>`).join("")}<button data-num="0">${esc(x("erase"))}</button></div>`}
        <button class="btn big" style="margin-top:12px" data-newgame>${esc(x("newGame"))}</button></div>`;
    }
    return "";
  }
  function bookHtml(head) {
    const s = S(), c = card(), I = bk && bk.info;
    if (!I) return head(x(s.booking_kind === "table" ? "bkTable" : "bkRdv")) + `<div class="sh-body"><p class="muted">${esc(t("wait"))}</p></div>`;
    const svc = I.services.find(v => v.id === bk.service), sname = v => (L === "he" && v.name_he) || v.name;
    const back = bk.hist.length ? `<button class="chip" data-bkback style="margin-bottom:10px">${sv(PX.chev, 14, "#111418", 2).replace('d="M9 6l6 6-6 6"', L === "he" ? 'd="M9 6l6 6-6 6"' : 'd="M15 6l-6 6 6 6"')}${esc(x("bkBack"))}</button>` : "";
    const sum = () => `<div class="box soft" style="margin:0 0 14px"><b style="display:block;font-size:17px">${esc(dLong(bk.day, L))} · ${ltr(bk.time)}</b>
      <span class="muted small">${esc([svc ? sname(svc) + (svc.minutes ? " · " + x("bkMin", { n: svc.minutes }) : "") : "", bk.staff, I.kind === "table" ? x("bkPeople", { n: bk.party }) : ""].filter(Boolean).join(" · "))}</span></div>`;
    let body = "";
    if (bk.step === "service") body = `<h2 class="h2" style="margin-bottom:12px">${esc(x("bkService"))}</h2>${I.services.map(v => `<button class="lrow" style="margin-bottom:8px" data-bksvc="${esc(v.id)}">
      <span class="grow"><b>${esc(sname(v))}</b><small>${esc(x("bkMin", { n: v.minutes }))}${v.price ? " · " : ""}${v.price ? ltr(String(v.price).replace(/\s*₪?\s*$/, "") + " ₪") : ""}</small></span>${sv(PX.chev, 18, "#9AA1AB", 2)}</button>`).join("") || `<p class="muted">${esc(t("errGen"))}</p>`}`;
    if (bk.step === "staff") body = `<h2 class="h2" style="margin-bottom:12px">${esc(x("bkStaff"))}</h2>${[""].concat(I.staff).map(n => `<button class="lrow" style="margin-bottom:8px" data-bkstaff="${esc(n)}">
      <span class="lic" style="background:var(--p-blue)">${n ? `<b style="font-size:17px;color:#0F1F3D">${esc(n.charAt(0))}</b>` : sv(P.users, 20, "#0F1F3D")}</span><span class="grow"><b>${esc(n || x("bkAny"))}</b></span>${sv(PX.chev, 18, "#9AA1AB", 2)}</button>`).join("")}`;
    if (bk.step === "party") body = `<h2 class="h2" style="margin-bottom:12px">${esc(x("bkParty"))}</h2><div class="bk-party">${Array.from({ length: I.table_max }, (_, i) => `<button data-bkparty="${i + 1}">${i + 1}</button>`).join("")}</div>`;
    if (bk.step === "when") {
      const days = Array.from({ length: I.days + 1 }, (_, i) => dAdd(I.today, i));
      body = `<h2 class="h2" style="margin-bottom:12px">${esc(x("bkWhen"))}</h2><div class="bk-days" dir="${L === "he" ? "rtl" : "ltr"}">${days.map(d => { const open = (I.hours[String(dDow(d))] || []).length > 0;
        return `<button data-bkday="${d}" class="${d === bk.day ? "on" : ""}"${open ? "" : " disabled"}><small>${esc(x("days")[dDow(d)])}</small><b>${dNum(d)}</b></button>`; }).join("")}</div>
        ${bk.day ? (bk.slots == null ? `<p class="muted">${esc(t("wait"))}</p>` : bk.slots.some(h => h.free) ? `<div class="bk-slots">${bk.slots.map(h => h.free ? `<button data-bktime="${h.t}">${ltr(h.t)}</button>`
          : `<button class="taken" disabled aria-label="${esc(x("bkTakenS"))}">${ltr(h.t)}</button>`).join("")}</div><p class="muted small" style="margin:10px 0 0"><span class="bk-key"></span>${esc(x("bkTakenS"))}</p>` : `<p class="muted">${esc(x("bkNoSlot"))}</p>`) : ""}`;
    }
    if (bk.step === "confirm") body = `${sum()}<form id="bkform" novalidate>${c ? "" : `<p class="muted small" style="margin:0 0 8px">${esc(x("bkNeedCard"))}</p>
      <input class="in soft" name="name" maxlength="30" placeholder="${esc(t("name"))}"><input class="in soft" name="phone" type="tel" dir="ltr" placeholder="05X XXX XXXX" style="margin-top:10px">`}
      <textarea class="in soft" name="note" rows="2" maxlength="200" placeholder="${esc(x("bkNote"))}" style="margin-top:10px"></textarea>
      <div class="err hidden" id="err"></div><button class="btn dark big" type="submit" style="margin-top:12px">${esc(x(I.kind === "table" ? "bkConfirmT" : "bkConfirm"))}</button></form>`;
    if (bk.step === "done") body = `<div style="text-align:center"><span class="big-ic" style="background:var(--p-green)">${sv(P.check, 34, "#1E7A46", 2.6)}</span>
      <h2 class="h2" style="font-size:26px;margin:12px 0 4px">${esc(x("bkDone"))}</h2><p class="muted" style="margin:0 0 14px">${esc(x("bkDoneS"))}</p></div>${sum()}
      <button class="btn big" data-bkics>${sv(PX.cal, 18)}${esc(x("bkIcs"))}</button><button class="btn dark big" style="margin-top:10px" data-close>${esc(x("done"))}</button>`;
    const note = (L === "he" ? I.note_he || I.note : I.note || I.note_he);
    return head(x(I.kind === "table" ? "bkTable" : "bkRdv")) + `<div class="sh-body">${bk.step !== "done" ? back : ""}${body}${note && bk.step !== "done" ? `<p class="muted small" style="margin-top:14px">${esc(note)}</p>` : ""}</div>`;
  }
  function bkGo(step) { bk.hist.push(bk.step); bk.step = step; redrawSheet(); const el = document.getElementById("sheet"); if (el) el.scrollTop = 0; }
  function bkSlots() {
    bk.slots = null; redrawSheet();
    rpc("fid_slots_all", { p_code: S().code, p_day: bk.day, p_service: bk.service || null, p_staff: bk.staff || null, p_party: bk.party || 2 })
      .then(r => { bk.slots = r || []; if (sheet === "book") redrawSheet(); }).catch(() => { bk.slots = []; redrawSheet(); });
  }
  function loadMine() { if (!card() || !S() || S().booking_kind === "none") return; rpc("fid_my_bookings", { p_card: card().token }).then(r => { myb = r || []; if (!sheet) draw(); else if (sheet === "mybk") redrawSheet(); }).catch(() => {}); }
  function ics() {
    const s = S(), I = bk.info, svc = I.services.find(v => v.id === bk.service), mins = I.kind === "table" ? I.table_minutes : (svc ? svc.minutes : 30);
    const st = bk.day.replace(/-/g, "") + "T" + bk.time.replace(":", "") + "00", e = new Date(bk.day + "T" + bk.time + ":00Z"); e.setUTCMinutes(e.getUTCMinutes() + mins);
    const en = e.toISOString().slice(0, 16).replace(/[-:]/g, "") + "00";
    const txt = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Carte fidelite//FR", "BEGIN:VEVENT", "UID:" + (bk.res && bk.res.id || Date.now()) + "@carte-fidelite", "DTSTAMP:" + new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z",
      "DTSTART;TZID=Asia/Jerusalem:" + st, "DTEND;TZID=Asia/Jerusalem:" + en, "SUMMARY:" + shopName(s) + (svc ? " · " + svc.name : ""), s.address ? "LOCATION:" + s.address : "", "END:VEVENT", "END:VCALENDAR"].filter(Boolean).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([txt], { type: "text/calendar" })); a.download = "rendez-vous.ics"; a.click();
  }
  function afterSheet() {
    if ((sheet === "qr" || sheet === "build") && card()) qr(document.getElementById("fcQr"), card().token, 150);
  }
  function redrawSheet() { const el = document.getElementById("sheet"); if (!el) return draw(); el.innerHTML = sheetHtml(); afterSheet(); }
  function open(k) {
    sheet = k; draw();
    const el = document.getElementById("sheet"), bg = root.querySelector(".sheet-bg");
    el.classList.remove("on"); bg.classList.remove("on"); el.scrollTop = 0;
    requestAnimationFrame(() => requestAnimationFrame(() => { el.classList.add("on"); bg.classList.add("on"); }));
    if (k === "book") {
      bk = { step: "service", hist: [], info: null, party: 2 };
      rpc("fid_booking_info", { p_code: S().code }).then(I => { if (!I) return close(); bk.info = I; bk.step = I.kind === "table" ? "party" : (I.services.length === 1 ? (bk.service = I.services[0].id, I.staff.length ? "staff" : "when") : "service"); redrawSheet(); }).catch(e => { console.error("book", e); close(); });
    }
    if (k === "menu" && !menu) rpc("fid_menu", { p_code: S().code }).then(m => { menu = m || []; if (sheet === "menu") redrawSheet(); }).catch(() => { menu = []; if (sheet === "menu") redrawSheet(); });
  }
  // Demande de tampon : le client demande, le commerçant accepte ou refuse sur son téléphone ; on regarde la réponse toutes les 2,5 s
  async function askStart() {
    clearInterval(rqT); rq = { status: "sending" };
    if (sheet === "ask") redrawSheet(); else open("ask");
    try { const r = await rpc("fid_request_stamp", { p_card: card().token }); rq = { id: r.id, status: r.status }; }
    catch (y) { rq = { status: /self_daily/.test(y.message) ? "daily" : "expired" }; return redrawSheet(); }
    redrawSheet();
    rqT = setInterval(async () => {
      try { const r = await rpc("fid_request_status", { p_card: card().token, p_id: rq.id });
        if (r.status === "pending") return;
        clearInterval(rqT); rq.status = r.status; if (r.card) data.card = r.card;
        if (sheet !== "ask") open("ask"); else redrawSheet();
        if (r.status === "ok") { confetti(); if (navigator.vibrate) navigator.vibrate(120); }
      } catch (y) { /* réseau : on réessaie */ }
    }, 2500);
  }
  function close() {
    const el = document.getElementById("sheet"), bg = root.querySelector(".sheet-bg");
    if (el) { el.classList.remove("on"); bg.classList.remove("on"); }
    sheet = null; setTimeout(() => { if (!sheet) draw(); }, 260);
  }
  function shrink(file, max, q) {
    return new Promise((res, rej) => { const img = new Image(), fr = new FileReader();
      fr.onload = () => { img.onload = () => { const k = Math.min(1, max / Math.max(img.width, img.height)), cv = document.createElement("canvas");
        cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k); cv.getContext("2d").drawImage(img, 0, 0, cv.width, cv.height); res(cv.toDataURL("image/jpeg", q)); };
        img.onerror = rej; img.src = fr.result; }; fr.onerror = rej; fr.readAsDataURL(file); });
  }
  root.addEventListener("click", async e => {
    const b = e.target.closest("button, a, [data-close]");
    if (!b) return;
    if (b.dataset.demoreset != null) {
      const cd = S().code;
      try { localStorage.removeItem(KEY(cd)); sessionStorage.removeItem("fc.intro." + cd); } catch (y) { /* bloqué */ }
      location.href = "carte.html?s=" + cd + "&lang=" + L + (q.get("ex") ? "&ex=1" : ""); return;
    }
    if (b.dataset.introclose != null) { intro = false; try { sessionStorage.setItem("fc.intro." + S().code, "1"); } catch (y) { /* bloqué */ }
      const cl = root.querySelector(".clip"), bg = root.querySelector(".clip-bg"); if (cl) { cl.classList.add("out"); bg.classList.add("out"); }
      setTimeout(() => { draw(); }, 330); return; }
    if (b.dataset.ask != null) return askStart();
    if (b.dataset.askcancel != null) { clearInterval(rqT); if (rq && rq.id) rpc("fid_request_cancel", { p_card: card().token, p_id: rq.id }).catch(() => {}); rq = null; return close(); }
    if (b.dataset.close != null) return close();
    if (b.dataset.bksvc) { bk.service = b.dataset.bksvc; return bkGo(bk.info.staff.length ? "staff" : "when"); }
    if (b.dataset.bkstaff != null) { bk.staff = b.dataset.bkstaff; return bkGo("when"); }
    if (b.dataset.bkparty) { bk.party = +b.dataset.bkparty; return bkGo("when"); }
    if (b.dataset.bkday) { bk.day = b.dataset.bkday; return bkSlots(); }
    if (b.dataset.bktime) { bk.time = b.dataset.bktime; return bkGo("confirm"); }
    if (b.dataset.bkback != null) { bk.step = bk.hist.pop(); if (bk.step === "when" && bk.day) return bkSlots(); return redrawSheet(); }
    if (b.dataset.bkics != null) return ics();
    if (b.dataset.bkcancel) { if (!confirm(x("bkCancelQ"))) return; b.disabled = true; try { await rpc("fid_cancel_booking", { p_card: card().token, p_id: b.dataset.bkcancel }); } catch (y) { /* déjà annulé */ } return loadMine(); }
    if (b.dataset.lang != null) { setLang(L === "he" ? "fr" : "he"); return draw(); }
    if (b.dataset.sh) return open(b.dataset.sh);
    if (b.dataset.google != null) { b.disabled = true; try { location.href = (await wallet({ action: "google", token: card().token })).url; } catch (y) { alert(t("errGen")); } b.disabled = false; return; }
    if (b.dataset.apple != null) { location.href = C.fn + "?apple=" + encodeURIComponent(card().token); return; }
    if (b.dataset.share != null) {
      const s = S(), url = SITE + "carte.html?s=" + s.code + "&ref=" + card().token, msg = t("refMsg", { shop: shopName(s), url });
      if (navigator.share) navigator.share({ text: msg }).catch(() => {}); else window.open(wa("", msg), "_blank"); return;
    }
    if (b.dataset.copywifi != null) { try { await navigator.clipboard.writeText(S().wifi_pass); b.textContent = x("copied"); } catch (y) { prompt("", S().wifi_pass); } return; }
    if (b.dataset.mcat != null) { const el = document.getElementById("mc" + b.dataset.mcat); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    if (b.dataset.cell != null) { const i = +b.dataset.cell; if (!sdk.given[i]) { sdk.sel = i; redrawSheet(); } return; }
    if (b.dataset.num != null && sdk && sdk.sel >= 0) { sdk.cur[sdk.sel] = +b.dataset.num; redrawSheet(); if (sdk.cur.every((v, i) => v === sdk.sol[i])) confetti(); return; }
    if (b.dataset.newgame != null) { sdk = sudokuNew(); redrawSheet(); return; }
  });
  root.addEventListener("input", e => {
    if (e.target.id !== "msearch") return;
    const v = e.target.value.trim().toLowerCase();
    root.querySelectorAll(".mitem").forEach(it => { it.style.display = !v || it.dataset.q.includes(v) ? "" : "none"; });
    root.querySelectorAll(".mcat").forEach(sc => { sc.style.display = [...sc.querySelectorAll(".mitem")].some(it => it.style.display !== "none") ? "" : "none"; });
  });
  root.addEventListener("change", async e => {
    if (e.target.id !== "fbIn" || !e.target.files[0]) return;
    const body = (root.querySelector("#ideas textarea") || {}).value || "";
    try { fbPhoto = await shrink(e.target.files[0], 1100, 0.72); if (fbPhoto.length > 290000) fbPhoto = await shrink(e.target.files[0], 800, 0.6); } catch (y) { fbPhoto = null; }
    redrawSheet(); const ta = root.querySelector("#ideas textarea"); if (ta) ta.value = body;
  });
  root.addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, err = document.getElementById("err"), btn = f.querySelector("button[type=submit]"), bad = m => { err.textContent = m; err.classList.remove("hidden"); };
    if (f.id === "bkform") {
      const nm = f.name ? f.name.value.trim() : "", ph = f.phone ? f.phone.value.replace(/\D/g, "").replace(/^972/, "0") : "";
      if (f.name && !nm) return bad(t("errName"));
      if (f.phone && !/^0(5\d{8}|7\d{8}|[2-489]\d{7})$/.test(ph)) return bad(t("errPhone"));
      btn.disabled = true;
      try {
        bk.res = await rpc("fid_book", { p_code: S().code, p_card: card() ? card().token : null, p_day: bk.day, p_time: bk.time, p_service: bk.service || null, p_staff: bk.staff || null,
          p_party: bk.party || 2, p_note: f.note.value, p_name: nm || null, p_phone: ph || null, p_lang: L });
        if (bk.res && bk.res.staff) bk.staff = bk.res.staff;
        bk.hist = []; bk.step = "done"; redrawSheet(); confetti(); loadMine();
      } catch (y) { const m = String(y.message); bad(/slot_taken/.test(m) ? x("bkTaken") : /too_many/.test(m) ? x("bkTooMany") : /bad_phone/.test(m) ? t("errPhone") : t("errGen")); btn.disabled = false; }
      return;
    }
    if (f.id === "ideas") {
      const body = f.body.value.trim(); if (body.length < 3) return bad(t("short"));
      btn.disabled = true;
      try { await rpc("fid_feedback_send", { p_code: S().code, p_body: body, p_photo: fbPhoto, p_card: card() ? card().token : null, p_lang: L });
        fbPhoto = null; f.body.value = ""; const ok = document.getElementById("okm"); ok.textContent = x("thanks"); ok.classList.remove("hidden"); err.classList.add("hidden"); setTimeout(() => { if (sheet === "ideas") close(); }, 1600); }
      catch (y) { bad(/too_many/.test(y.message) ? x("tooMany") : t("errGen")); btn.disabled = false; }
      return;
    }
    if (f.id !== "join") return;
    if (!f.name.value.trim()) return bad(t("errName"));
    const ph = f.phone.value.replace(/\D/g, "").replace(/^972/, "0");
    if (!/^0(5\d{8}|7\d{8}|[2-489]\d{7})$/.test(ph)) return bad(t("errPhone"));
    const bm = +f.bm.value, bd = +f.bd.value, bday = bm && bd ? `2000-${String(bm).padStart(2, "0")}-${String(Math.min(bd, new Date(2000, bm, 0).getDate())).padStart(2, "0")}` : null;
    btn.disabled = true; btn.textContent = t("wait");
    try {
      data = await rpc("fid_join", { p_code: S().code, p_phone: ph, p_name: f.name.value.trim(), p_birthday: bday, p_ref: /^[0-9a-f-]{36}$/i.test(ref || "") ? ref : null, p_lang: L });
      popIdx = data.card.stamps - 1;
      try { localStorage.setItem(KEY(data.shop.code), data.card.token); } catch (y) { /* bloqué */ }
      history.replaceState(null, "", "carte.html?c=" + data.card.token);
      building = true; draw(); open("build");
      setTimeout(() => { building = false; if (sheet === "build") { redrawSheet(); if (data.card.stamps > 0) confetti(); } }, 3400);
    } catch (y) {
      const m = String(y.message);
      bad(/phone_taken/.test(m) ? t("errTaken") : /bad_phone/.test(m) ? t("errPhone") : t("errGen"));
      btn.disabled = false; btn.textContent = x("get");
    }
  });
  try {
    if (token) data = await rpc("fid_card", { p_token: token });
    if (data && data.card && !q.get("lang") && data.card.lang && !localStorage.getItem("fc.lang")) setLang(data.card.lang);
    if (!data && code0) shop = await rpc("fid_public", { p_code: code0 });
  } catch (y) { /* page d'erreur */ }
  draw();
  const s = S();
  loadMine();
  if (s && s.cover) rpc("fid_cover", { p_code: s.code }).then(cv => { if (cv) { cover = cv; draw(); } }).catch(() => {});
  if (card() && card().rewards_ready > 0) confetti();
}

const THEMES = ["cafe", "pizza", "burger", "sushi", "bakery", "beauty", "barber", "flower", "shop", "sport", "pet", "heart"];
const COLORS = ["#8A5A3C", "#E2574C", "#E0803A", "#C98B3E", "#2F7D6D", "#2D9C6A", "#3D5A80", "#5B6CF0", "#B05FA8", "#D9668F", "#E25775", "#111418"];
async function pagePro() {
  initLang();
  const root = document.getElementById("app"), q = new URLSearchParams(location.search);
  let k = q.get("k");
  if (!k) { try { k = localStorage.getItem("fc.pro"); } catch (e) { /* bloqué */ } if (k) history.replaceState(null, "", "pro.html?k=" + k); }
  const S = { d: null, tab: "stamp", found: null, note: "", draft: null, theme: "cafe", rq: [] };
  const top = () => `<div class="top"><span class="brandmini">${MARK}${S.d ? `<bdi>${esc(shopName(S.d.shop))}</bdi>` : `<span>${esc(t("powered0"))}</span>`}</span><button class="chip" data-lang>${esc(t("lang"))}</button></div>`;
  if (!/^[0-9a-f-]{36}$/i.test(k || "")) return signup();

  function signup() {
    root.innerHTML = top() + `<div class="hero-l rise"><span class="eyebrow">${esc(L === "he" ? "חודש ראשון חינם" : "1er mois offert")}</span><h1 class="h1" style="font-size:34px">${esc(t("proT"))}</h1>
      <p class="sub">${esc(t("proS"))}</p></div>
      <form class="box" id="sign" novalidate>
        <label class="f"><span>${esc(t("shopName"))}</span><input class="in" name="name" maxlength="40"></label>
        <label class="f"><span>${esc(t("yourPhone"))}</span><input class="in" name="phone" type="tel" dir="ltr" placeholder="05X XXX XXXX"></label>
        <label class="f"><span>${esc(t("kind"))}</span><div class="themes">${THEMES.map(x => `<button type="button" data-th="${x}" class="${x === S.theme ? "on" : ""}">${ICO.svg(x, 24, "#111418", 1.8)}</button>`).join("")}</div></label>
        <div class="err hidden" id="err"></div>
        <button class="btn orange big" type="submit">${esc(t("start"))}</button></form>`;
  }
  async function load() {
    try { S.d = await rpc("fid_pro_get", { p_token: k }); try { localStorage.setItem("fc.pro", k); } catch (e) { /* bloqué */ } }
    catch (e) { try { localStorage.removeItem("fc.pro"); } catch (x) { /* bloqué */ } k = null; return signup(); }
    if (!S.d.shop.configured && !S.draft) S.tab = "card";
    S.w = await walletStatus();
    try { S.x = await rpc("fid_pro_extra", { p_token: k }); } catch (e) { S.x = { menu: [], unseen: 0 }; }
    pollRq();
    if (S.d.shop.cover && !S.cover) rpc("fid_cover", { p_code: S.d.shop.code }).then(c => { S.cover = c; if (S.tab === "card") preview(); }).catch(() => {});
    draw();
  }
  const fmtD = d => new Date(d).toLocaleDateString(L === "he" ? "he-IL" : "fr-FR");
  // Demandes de tampon des clients (option « tampon en libre-service ») : on regarde toutes les 4 s, petit son à chaque nouvelle demande
  function beep() { try { const a = new (window.AudioContext || window.webkitAudioContext)(), o = a.createOscillator(), g = a.createGain(); o.frequency.value = 880; o.connect(g); g.connect(a.destination);
    g.gain.setValueAtTime(0.0001, a.currentTime); g.gain.exponentialRampToValueAtTime(0.3, a.currentTime + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + 0.35); o.start(); o.stop(a.currentTime + 0.4); } catch (e) { /* pas de son */ }
    if (navigator.vibrate) navigator.vibrate([120, 80, 120]); }
  async function pollRq() {
    clearTimeout(window.__rqT);
    if (!S.d || !S.d.shop.self_stamp) { S.rq = []; return; }
    try { const r = await rpc("fid_pro_requests", { p_token: k }) || [], old = new Set(S.rq.map(x => x.id)), fresh = r.some(x => !old.has(x.id));
      const changed = r.length !== S.rq.length || fresh; S.rq = r;
      if (fresh) beep();
      if (changed && S.tab === "stamp") draw();
      document.title = (r.length ? `(${r.length}) ` : "") + document.title.replace(/^\(\d+\) /, "");
    } catch (e) { /* réseau */ }
    window.__rqT = setTimeout(pollRq, 4000);
  }
  function rqHtml() {
    const s = S.d.shop, he = L === "he";
    if (!s.self_stamp) return "";
    const ago = d => { const m = Math.max(0, Math.round((Date.now() - new Date(d)) / 60000)); return m < 1 ? (he ? "עכשיו" : "à l'instant") : (he ? `לפני ${m} דק׳` : `il y a ${m} min`); };
    return `<div class="box rq-box"><div class="row" style="margin-bottom:4px"><span class="lic" style="background:var(--p-peach)">${sv(P.bell, 20, "#B4580F")}</span>
        <div class="grow"><div class="h2" style="margin:0">${he ? "בקשות ממתינות" : "Demandes en attente"}</div><small class="muted">${S.rq.length ? (he ? `${S.rq.length} ממתינות לאישור` : `${S.rq.length} à valider`) : (he ? "אין בקשות כרגע" : "Aucune demande pour l'instant")}</small></div></div>
      ${S.rq.map(r => `<div class="mem rq" data-rqcard="${esc(r.token)}"><span class="av">${esc((r.name || "?").trim().charAt(0).toUpperCase())}</span>
        <div class="grow"><b>${esc(r.name || "—")}</b> <span class="muted small">${ltr("···" + String(r.phone || "").slice(-4))}</span><small>${esc(ago(r.at))} · ${ltr(r.stamps + "/" + s.stamps_needed)}</small></div>
        <button class="btn rq-no" data-rqno="${r.id}" aria-label="${he ? "לדחות" : "Refuser"}">${sv("M6 6l12 12M18 6L6 18", 20, "#C92A2A", 2.4)}</button>
        <button class="btn rq-ok" data-rqok="${r.id}" aria-label="${he ? "לאשר" : "Accepter"}">${sv(P.check, 22, "#fff", 2.6)}</button></div>`).join("")}</div>`;
  }
  function selfHtml() {
    const s = S.d.shop, he = L === "he";
    return `<div class="box"><label class="row" style="gap:12px;cursor:pointer;align-items:flex-start"><input type="checkbox" data-selfon${s.self_stamp ? " checked" : ""} style="width:22px;height:22px;margin-top:2px;accent-color:#0F1F3D">
      <span class="grow"><b>${he ? "חותמת בשירות עצמי" : "Tampon en libre-service"}</b><small class="muted" style="display:block;margin-top:2px">${he ? "הלקוח סורק את קוד ה-QR בקופה ולוחץ «לבקש חותמת». אתם מאשרים או דוחים כאן, בלחיצה." : "Le client scanne le QR code du comptoir et appuie sur « Demander mon tampon ». Vous acceptez ou refusez ici, en un geste."}</small></span></label>
      ${s.self_stamp ? `<label class="row" style="gap:10px;margin-top:12px"><span class="grow small">${he ? "מקסימום חותמות ללקוח ביום" : "Tampons maximum par client et par jour"}</span>
        <select class="in" data-selfdaily style="width:90px">${[1, 2, 3].map(n => `<option${n === (s.self_stamp_daily || 1) ? " selected" : ""}>${n}</option>`).join("")}</select></label>` : ""}</div>`;
  }
  function memRow(c, actions) {
    const s = S.d.shop;
    return `<div class="mem" data-card="${esc(c.token)}"><span class="av">${esc((c.name || "?").trim().charAt(0).toUpperCase())}</span><div class="grow"><b>${esc(c.name || "—")}</b> <span class="muted small">${ltr("···" + String(c.phone || "").slice(-4))}</span>
      <small>${esc(c.last_visit_at ? t("last", { d: fmtD(c.last_visit_at) }) : t("never"))}</small></div>
      <div class="st">${ltr(c.stamps + "/" + s.stamps_needed)}${c.rewards_ready > 0 ? `<em>${esc(t("gifts"))} : ${c.rewards_ready}</em>` : ""}</div>
      ${actions ? `<div class="acts2"><button class="btn orange" data-stamp="1">${esc(t("plus1"))}</button><button class="btn" data-stamp="2">+2</button>
        ${c.rewards_ready > 0 ? `<button class="btn dark" data-redeem>${esc(t("redeem"))}</button>` : ""}</div>` : ""}</div>`;
  }
  function draw() {
    if (root.contains(document.activeElement) && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    const s = S.d.shop, st = S.d.stats || {};
    const tabs = [["stamp", t("tabStamp"), P.stamp], ["agenda", (L === "he" ? "יומן" : "Agenda") + (S.bkd && S.bkd.upcoming ? ` (${S.bkd.upcoming})` : ""), PX.cal], ["clients", t("tabClients"), P.users], ["card", t("tabCard"), P.card], ["share", t("tabShare"), P.qr], ["ideas", (L === "he" ? "הצעות" : "Idées") + (S.x && S.x.unseen ? ` (${S.x.unseen})` : ""), P.send]];
    let body = "";
    if (S.tab === "stamp") body = rqHtml() + `
      <div class="box"><div class="h2">${esc(t("tabStamp"))}</div>
        <form class="row" id="find"><input class="in grow" name="q" placeholder="${esc(t("findPh"))}" autocomplete="off"><button class="btn orange" type="submit">${esc(t("find"))}</button></form>
        <button class="btn big dark" style="margin-top:12px" data-scan>${sv(P.cam, 20, "#fff")}${esc(t("scan"))}</button><video class="scan hidden" id="vid" playsinline muted></video>
        ${S.note ? `<div class="ok pop">${esc(S.note)}</div>` : ""}
        <div>${S.found ? (S.found.length ? S.found.map(c => memRow(c, true)).join("") : `<p class="muted">${esc(t("none"))}</p>`) : ""}</div></div>
      <div class="box"><div class="stats">
        <div class="stat"><b>${st.cards || 0}</b><small>${esc(t("sCards"))}</small></div><div class="stat"><b>${st.stamps_month || 0}</b><small>${esc(t("sStamps"))}</small></div>
        <div class="stat"><b>${st.rewards_month || 0}</b><small>${esc(t("sGifts"))}</small></div></div></div>` + selfHtml();
    if (S.tab === "clients") {
      const sl = (S.d.members || []).filter(m => m.sleeping);
      body = `
      <div class="box"><div class="stats">
        <div class="stat"><b>${st.new_month || 0}</b><small>${esc(t("sMonth"))}</small></div><div class="stat"><b>${st.wallet || 0}</b><small>${esc(t("sWallet"))}</small></div>
        <div class="stat"><b>${st.referrals || 0}</b><small>${esc(t("sRef"))}</small></div></div></div>
      <div class="box"><div class="h2">${esc(t("msgT"))}</div><p class="muted small">${esc(t("msgS"))}</p>
        <div class="small muted" style="margin-top:8px">${esc(t("tpl"))}</div><div class="chips">${ta("tpls").map(x => `<button type="button" data-tpl="${esc(x)}">${esc(x)}</button>`).join("")}</div>
        <textarea class="in" id="msg" maxlength="200" placeholder="${esc(t("msgPh"))}"></textarea><div style="height:10px"></div>
        <button class="btn orange" data-send>${sv(P.send, 18, "#fff")}${esc(t("send"))}</button></div>
      <div class="box"><div class="h2">${esc(t("sleepT"))}</div>${s.relance_days > 0 ? `<p class="muted small">${esc(t("sleepS", { n: s.relance_days }))}</p>` : ""}
        ${sl.length ? sl.slice(0, 40).map(c => `<div class="mem"><div class="grow"><b>${esc(c.name)}</b><small>${esc(c.last_visit_at ? t("last", { d: fmtD(c.last_visit_at) }) : t("never"))}</small></div>
          <a class="btn sm" target="_blank" rel="noopener" data-rel="${esc(c.token)}" href="${esc(wa(c.phone, (L === "he" ? s.relance_msg_he : s.relance_msg) || t("relTxt", { name: c.name, shop: shopName(s), left: s.stamps_needed - c.stamps })))}">${esc(t("wa"))}</a></div>`).join("")
          : `<p class="muted">${esc(t("sleepNone"))}</p>`}</div>
      <div class="box"><div class="row" style="margin-bottom:6px"><div class="h2 grow" style="margin:0">${esc(t("allT", { n: (S.d.members || []).length }))}</div>
        ${(S.d.members || []).length ? `<button class="btn sm" data-csv>${sv(P.dl, 16)}${esc(t("csv"))}</button>` : ""}</div>${(S.d.members || []).map(c => memRow(c, false)).join("")}</div>`;
    }
    if (S.tab === "card") body = cardForm();
    if (S.tab === "agenda") body = agendaHtml();
    if (S.tab === "ideas") body = `<div class="box"><div class="h2">${L === "he" ? "תיבת ההצעות" : "Boîte à idées"}</div>
      <p class="muted small">${L === "he" ? "הודעות אנונימיות מהלקוחות (מהדף של הכרטיס). אתם לא יודעים מי כתב: ככה הם כותבים בכנות." : "Les messages anonymes de vos clients (depuis la page de la carte). Vous ne savez pas qui écrit : c'est ce qui les rend francs."}</p>
      ${S.fb == null ? `<p class="muted">${esc(t("wait"))}</p>` : S.fb.length ? S.fb.map(f => `<div class="mem" style="display:block"><small class="muted">${esc(fmtD(f.at))}</small>
        <div style="white-space:pre-wrap;margin-top:4px">${esc(f.body)}</div>${f.photo ? `<div id="fbp${f.id}"><button class="btn sm" style="margin-top:8px" data-fbphoto="${f.id}">${sv(P.cam, 16)}${L === "he" ? "לראות את התמונה" : "Voir la photo"}</button></div>` : ""}</div>`).join("")
        : `<p class="muted">${L === "he" ? "עוד אין הודעות." : "Pas encore de message."}</p>`}</div>`;
    if (S.tab === "share") body = `
      <div class="box"><div class="h2">${esc(t("shareT"))}</div><p class="muted small">${esc(t("shareS"))}</p>
        <div class="poster" style="--c:${esc(s.color)}"><b><bdi>${esc(s.name)}</bdi></b>${s.name_he && s.name_he !== s.name ? `<b dir="rtl">${esc(s.name_he)}</b>` : ""}
          <span dir="ltr">${esc(T.fr.posterT)}</span><span dir="rtl">${esc(T.he.posterT)}</span>
          <div class="qrb" id="pq"></div>
          <span dir="ltr"><b style="display:inline;font-size:18px">${esc(s.stamps_needed + " tampons = " + (s.reward || s.reward_he || ""))}</b></span>
          ${s.reward_he ? `<span dir="rtl"><b style="display:inline;font-size:18px">${esc(s.stamps_needed + " חותמות = " + s.reward_he)}</b></span>` : ""}
          <span dir="ltr">${esc(T.fr.posterS)}</span><span dir="rtl">${esc(T.he.posterS)}</span></div>
        <div class="btns" style="margin-top:16px"><button class="btn orange" data-print>${esc(t("print"))}</button><button class="btn" data-copy>${esc(t("copy"))}</button>
          <a class="btn" target="_blank" rel="noopener" href="${esc(wa("", (L === "he" ? "כרטיס המועדון של " : "Votre carte de fidélité ") + shopName(s) + " : " + SITE + "carte.html?s=" + s.code))}">${esc(t("shareWa"))}</a></div>
        <p class="muted small" style="overflow-wrap:anywhere">${ltr(SITE + "carte.html?s=" + s.code)}</p></div>
      <div class="box small muted">${esc(t("walletState", { g: t(S.w.google ? "gOn" : "gOff"), a: t(S.w.apple ? "aOn" : "aOff") }))}<br>${esc(t("keepLink"))}<br>${ltr(location.href)}</div>`;
    root.innerHTML = top() + `<div class="tabs">${tabs.map(([id, n, ic]) => `<button data-tab="${id}" class="${S.tab === id ? "on" : ""}">${sv(ic, 17, S.tab === id ? "#fff" : "#111418")}${esc(n)}</button>`).join("")}</div>` + body;
    if (S.tab === "share") qr(document.getElementById("pq"), SITE + "carte.html?s=" + s.code, 190);
    if (S.tab === "card") preview();
    if (S.tab === "agenda" && !S.bkd) loadAgenda();
    if (S.tab === "ideas" && S.fb == null) rpc("fid_pro_feedback", { p_token: k }).then(r => { S.fb = r || []; if (S.x) S.x.unseen = 0; draw(); }).catch(() => { S.fb = []; draw(); });
  }
  // ===== Agenda (formule Agenda) =====
  async function loadAgenda() {
    try { S.bkd = await rpc("fid_pro_booking_get", { p_token: k, p_day: S.bkDay || null, p_days: 1 }); if (!S.bkDay) S.bkDay = S.bkd.today;
      S.gcal = await rpc("fid_pro_gcal", { p_token: k }).catch(() => null);
      if (!S.bset) S.bset = JSON.parse(JSON.stringify({ kind: S.bkd.kind, hours: S.bkd.hours, step: S.bkd.step, days: S.bkd.days, staff: S.bkd.staff, note: S.bkd.note || "", note_he: S.bkd.note_he || "",
        table_capacity: S.bkd.table_capacity, table_minutes: S.bkd.table_minutes, table_max: S.bkd.table_max, services: S.bkd.services }));
    } catch (e) { S.bkd = { kind: "none", bookings: [], services: [], staff: [], hours: {}, today: new Date().toISOString().slice(0, 10) }; }
    if (S.tab === "agenda") draw();
  }
  function agendaHtml() {
    const he = L === "he", D = S.bkd, B = S.bset;
    if (!D || !B) return `<div class="box"><p class="muted">${esc(t("wait"))}</p></div>`;
    const day = S.bkDay || D.today, list = D.bookings || [];
    const stLab = { ok: he ? "מאושר" : "Confirmé", done: he ? "הגיע" : "Venu", noshow: he ? "לא הגיע" : "Absent", cancelled: he ? "בוטל" : "Annulé" };
    const stCol = { ok: "var(--p-blue)", done: "var(--p-green)", noshow: "var(--p-pink)", cancelled: "var(--soft)" };
    const dayBox = D.kind === "none" ? `<div class="box"><div class="h2">${he ? "תורים והזמנות אונליין" : "Rendez-vous et réservations en ligne"}</div>
        <p class="muted small">${he ? "הלקוחות קובעים תור (מספרה, מניקור…) או מזמינים שולחן (מסעדה) ישירות מהכרטיס. בחרו את סוג היומן למטה ושמרו." : "Vos clients prennent rendez-vous (barbier, manucure…) ou réservent une table (restaurant) directement depuis leur carte. Choisissez le type d'agenda plus bas et enregistrez."}</p></div>`
      : `<div class="box"><div class="row" style="justify-content:space-between"><button class="btn sm" data-bkd="-1" aria-label="-1">‹</button>
          <div style="text-align:center"><b style="display:block;font-size:18px">${esc(dLong(day, L))}</b>${day === D.today ? `<span class="muted small">${he ? "היום" : "Aujourd'hui"}</span>` : ""}</div>
          <button class="btn sm" data-bkd="1" aria-label="+1">›</button></div>
        ${list.length ? list.map(b => `<div class="mem" style="align-items:flex-start"><div style="min-width:58px;font-weight:800;font-size:18px">${ltr(b.start.slice(11, 16))}</div>
          <div class="grow"><b>${esc(b.name || "—")}</b>${b.party > 1 ? ` <span class="muted small">· ${esc(x("bkPeople", { n: b.party }))}</span>` : ""}
            <small>${esc([b.service, b.staff, b.note].filter(Boolean).join(" · "))}</small>
            <span style="display:inline-block;margin-top:6px;font-size:12px;font-weight:700;padding:2px 10px;border-radius:999px;background:${stCol[b.status]}">${esc(stLab[b.status] || b.status)}</span></div>
          ${b.phone ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(wa(b.phone, ""))}">WhatsApp</a>` : ""}
          ${b.status === "ok" ? `<div class="acts2"><button class="btn sm" data-bks="done" data-bkid="${b.id}">${esc(stLab.done)}</button><button class="btn sm" data-bks="noshow" data-bkid="${b.id}">${esc(stLab.noshow)}</button>
            <button class="btn sm" data-bks="cancelled" data-bkid="${b.id}">${he ? "ביטול" : "Annuler"}</button></div>` : ""}</div>`).join("")
          : `<p class="muted" style="text-align:center;margin:18px 0 6px">${he ? "אין תורים ביום הזה." : "Aucun rendez-vous ce jour-là."}</p>`}
        <details style="margin-top:12px"><summary class="btn sm" style="list-style:none">+ ${he ? "תור ידני (טלפון)" : "Ajouter un rendez-vous (téléphone)"}</summary>
          <form id="probk" class="row" style="flex-wrap:wrap;gap:8px;margin-top:10px"><input class="in" name="time" type="time" required style="width:120px" dir="ltr">
            <input class="in grow" name="name" placeholder="${esc(t("name"))}" required><input class="in" name="phone" type="tel" placeholder="05X XXX XXXX" dir="ltr" style="width:170px">
            ${D.kind === "rdv" && D.services.length ? `<select class="in grow" name="service">${D.services.map(v => `<option value="${v.id}">${esc(v.name)} · ${v.minutes} min</option>`).join("")}</select>` : ""}
            ${D.kind === "rdv" && D.staff.length ? `<select class="in" name="staff"><option value="">${esc(x("bkAny"))}</option>${D.staff.map(n => `<option>${esc(n)}</option>`).join("")}</select>` : ""}
            ${D.kind === "table" ? `<input class="in" name="party" type="number" min="1" max="50" value="2" style="width:90px">` : ""}
            <button class="btn orange" type="submit">${he ? "להוסיף" : "Ajouter"}</button></form></details></div>`;
    const dn = he ? ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"] : ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"];
    const hrs = dn.map((n, i) => { const r = (B.hours[String(i)] || [])[0];
      return `<div class="row" style="gap:8px;margin:8px 0"><label class="row" style="gap:6px;width:104px;flex:none;cursor:pointer;font-size:14px"><input type="checkbox" data-bh="${i}"${r ? " checked" : ""} style="width:20px;height:20px;accent-color:#0F1F3D">${esc(n)}</label>
        <input class="in" type="time" data-bho="${i}" value="${r ? r[0] : "09:00"}" dir="ltr" style="flex:1;min-width:0;padding:10px 8px;font-size:15px"${r ? "" : " disabled"}><span>–</span><input class="in" type="time" data-bhc="${i}" value="${r ? r[1] : "19:00"}" dir="ltr" style="flex:1;min-width:0;padding:10px 8px;font-size:15px"${r ? "" : " disabled"}></div>`; }).join("");
    const kinds = [["none", he ? "בלי" : "Aucun"], ["rdv", he ? "תורים (מספרה, יופי…)" : "Rendez-vous (barbier, beauté…)"], ["table", he ? "שולחנות (מסעדה)" : "Tables (restaurant)"]];
    const settings = `<div class="box"><div class="h2">${he ? "הגדרות היומן" : "Réglages de l'agenda"}</div>
      <div class="chips">${kinds.map(([v, n]) => `<button type="button" data-bkind="${v}" style="${B.kind === v ? "background:#0F1F3D;color:#fff;border-color:#0F1F3D" : ""}">${esc(n)}</button>`).join("")}</div>
      ${B.kind === "none" ? "" : `<label class="f"><span>${he ? "שעות פתיחה" : "Horaires d'ouverture"}</span>${hrs}</label>
      <div class="row" style="gap:10px;flex-wrap:wrap"><label class="f" style="margin:6px 0"><span>${he ? "קפיצות (דק׳)" : "Créneaux toutes les (min)"}</span><select class="in" data-bnum="step">${[10, 15, 20, 30, 45, 60].map(v => `<option${+B.step === v ? " selected" : ""}>${v}</option>`).join("")}</select></label>
        <label class="f" style="margin:6px 0"><span>${he ? "כמה ימים מראש" : "Jours à l'avance"}</span><input class="in" type="number" min="1" max="90" data-bnum="days" value="${B.days}" style="width:110px"></label></div>
      ${B.kind === "rdv" ? `<label class="f"><span>${he ? "שירותים" : "Prestations"}</span>${(B.services || []).map((v, i) => `<div class="row" style="gap:6px;margin:6px 0">
          <input class="in grow" data-bsv="${i}.name" value="${esc(v.name || "")}" placeholder="${he ? "שם (למשל: תספורת)" : "Nom (ex. : Coupe homme)"}"><input class="in" style="width:64px;padding:10px 8px" data-bsv="${i}.minutes" type="number" min="5" max="480" value="${v.minutes || 30}" title="min">
          <input class="in" style="width:64px;padding:10px 8px" data-bsv="${i}.price" value="${esc(v.price || "")}" placeholder="₪" dir="ltr"><button type="button" class="btn sm" data-bsvdel="${i}">×</button></div>`).join("")}
          <button type="button" class="btn sm" data-bsvadd>+ ${he ? "שירות" : "Une prestation"}</button></label>
        <label class="f"><span>${he ? "צוות (שמות מופרדים בפסיק, לא חובה)" : "Équipe (prénoms séparés par une virgule, facultatif)"}</span><input class="in" data-bstaff value="${esc((B.staff || []).join(", "))}" placeholder="Avi, Dana"></label>`
      : `<div class="row" style="gap:10px;flex-wrap:wrap"><label class="f" style="margin:6px 0"><span>${he ? "שולחנות לכל משבצת" : "Tables par créneau"}</span><input class="in" type="number" min="1" max="200" data-bnum="table_capacity" value="${B.table_capacity}" style="width:110px"></label>
        <label class="f" style="margin:6px 0"><span>${he ? "משך שולחן (דק׳)" : "Durée d'une table (min)"}</span><input class="in" type="number" min="15" max="300" data-bnum="table_minutes" value="${B.table_minutes}" style="width:110px"></label>
        <label class="f" style="margin:6px 0"><span>${he ? "מקסימום אנשים" : "Personnes max"}</span><input class="in" type="number" min="1" max="50" data-bnum="table_max" value="${B.table_max}" style="width:110px"></label></div>`}
      <label class="f"><span>${he ? "הודעה ללקוחות (צרפתית)" : "Petit mot aux clients (français)"}</span><input class="in" data-btxt="note" value="${esc(B.note || "")}" placeholder="${he ? "לדוגמה: ביטול עד 3 שעות לפני" : "Ex. : annulation jusqu'à 3 h avant"}"></label>
      <label class="f"><span>${he ? "הודעה ללקוחות (עברית)" : "Petit mot aux clients (hébreu)"}</span><input class="in" data-btxt="note_he" dir="rtl" value="${esc(B.note_he || "")}"></label>`}
      <div class="err hidden" id="err"></div><button class="btn orange big" data-bksave>${esc(t("save"))}</button>
      <p class="muted small" style="margin:10px 0 0">${he ? "מסלול «יומן»: 149 ₪ לחודש." : "Formule « Agenda » : 149 ₪ / mois."}</p></div>`;
    const G = S.gcal || {}, feed = C.sb + "/functions/v1/fid-cal/feed/" + (G.cal_token || "") + ".ics";
    const gbox = D.kind === "none" ? "" : `<div class="box"><div class="h2">Google Agenda</div>
      <p class="muted small">${he ? "שני הכיוונים: הפגישות ביומן Google שלכם חוסמות את המשבצות בכרטיס, וההזמנות מהכרטיס מופיעות ביומן Google שלכם." : "Dans les deux sens : les rendez-vous de votre agenda Google bloquent les créneaux de la carte, et les réservations faites sur la carte apparaissent dans votre agenda Google."}</p>
      <label class="f"><span>1. ${he ? "הכתובת הסודית בפורמט iCal של היומן שלכם" : "L'adresse secrète au format iCal de votre agenda"}</span>
        <input class="in" id="gcalIn" dir="ltr" placeholder="https://calendar.google.com/calendar/ical/…/basic.ics" value="${esc(G.ics || "")}">
        <small>${he ? "ב-Google Calendar במחשב: ⚙ הגדרות ← היומן שלכם ← «שילוב היומן» ← «כתובת סודית בפורמט iCal»." : "Dans Google Agenda sur ordinateur : ⚙ Paramètres → votre agenda → « Intégrer l'agenda » → « Adresse secrète au format iCal »."}</small></label>
      <div class="btns"><button class="btn dark sm" data-gcalsave>${esc(t("save"))}</button>${G.ics ? `<button class="btn sm" data-gcalsync>${he ? "לסנכרן עכשיו" : "Synchroniser maintenant"}</button>` : ""}</div>
      ${G.synced_at ? `<p class="muted small">${he ? "סונכרן לאחרונה: " : "Dernière lecture : "}${esc(new Date(G.synced_at).toLocaleString(he ? "he-IL" : "fr-FR"))} · ${he ? "כל 15 דקות" : "toutes les 15 min"}</p>` : ""}
      <label class="f" style="margin-top:16px"><span>2. ${he ? "ההזמנות מהכרטיס ביומן Google: הוסיפו את הכתובת הזו" : "Les réservations de la carte dans Google Agenda : ajoutez cette adresse"}</span>
        <div class="row"><input class="in grow" readonly dir="ltr" value="${esc(feed)}"><button class="btn sm" data-copyfeed>${esc(t("copy"))}</button></div>
        <small>${he ? "ב-Google Calendar: «יומנים אחרים» + ← «מכתובת URL»." : "Dans Google Agenda : « Autres agendas » + → « À partir de l'URL »."}</small></label></div>`;
    return dayBox + settings + gbox;
  }
  function cardForm() {
    const s = S.draft || (S.draft = Object.assign({}, S.d.shop, { menu: JSON.parse(JSON.stringify((S.x && S.x.menu) || [])) }));
    const he = L === "he", chk = (k2, label) => `<label class="row" style="gap:10px;margin:10px 0;cursor:pointer"><input type="checkbox" data-kb="${k2}"${s[k2] !== false ? " checked" : ""} style="width:20px;height:20px;accent-color:#0F1F3D"><span>${esc(label)}</span></label>`;
    const menuEd = (s.menu || []).map((c, ci) => `<div class="box soft" style="padding:12px;margin:10px 0"><div class="row"><input class="in grow" data-mc="${ci}" value="${esc(c.cat || "")}" placeholder="${he ? "קטגוריה (למשל: שתייה חמה)" : "Catégorie (ex. : Boissons chaudes)"}">
        <button type="button" class="btn sm" data-mdelc="${ci}" aria-label="x">×</button></div>
      ${(c.items || []).map((it, ii) => `<div class="row" style="gap:6px;margin-top:8px"><input class="in grow" data-mi="${ci}.${ii}.n" value="${esc(it.n || "")}" placeholder="${he ? "שם" : "Nom"}">
        <input class="in" style="width:78px" data-mi="${ci}.${ii}.p" value="${esc(it.p || "")}" placeholder="₪" inputmode="decimal" dir="ltr"><button type="button" class="btn sm" data-mdel="${ci}.${ii}" aria-label="x">×</button></div>
        <input class="in" style="margin-top:6px;font-size:14px;padding:9px 12px" data-mi="${ci}.${ii}.d" value="${esc(it.d || "")}" placeholder="${he ? "תיאור (לא חובה)" : "Détail (facultatif)"}">`).join("")}
      <button type="button" class="btn sm" style="margin-top:10px" data-madd="${ci}">+ ${he ? "מנה" : "Un plat"}</button></div>`).join("");
    const f = (k2, label, ph, dir, type) => `<label class="f"><span>${esc(t(label))}</span><input class="in" data-k="${k2}" value="${esc(s[k2] == null ? "" : s[k2])}"${ph ? ` placeholder="${esc(t(ph))}"` : ""}${dir ? ` dir="${dir}"` : ""}${type ? ` type="${type}"` : ""}></label>`;
    return `<div class="grid2"><div>
      <div class="box"><div class="h2">${esc(t("look"))}</div>
        <label class="f"><span>${esc(t("logo"))}</span><div class="row"><span class="fc-logo" style="border:var(--line)">${s._logo || logoSrc(s) ? `<img src="${esc(s._logo || logoSrc(s))}" alt="">` : ICO.svg(s.theme, 28, s.color, 2)}</span>
          <label class="btn sm">${esc(t("logoB"))}<input type="file" accept="image/*" id="logoIn" hidden></label></div></label>
        ${f("name", "shopName")}${f("name_he", "nameHe", "", "rtl")}
        <label class="f"><span>${esc(t("color"))}</span><div class="colors">${COLORS.map(c => `<button type="button" data-col="${c}" class="${c === s.color ? "on" : ""}" style="background:${c}"></button>`).join("")}</div></label>
        <label class="f"><span>${esc(t("theme"))}</span><div class="themes">${THEMES.map(x => `<button type="button" data-th2="${x}" class="${x === s.theme ? "on" : ""}">${ICO.svg(x, 24, "#111418", 1.8)}</button>`).join("")}</div></label></div>
      <div class="box"><div class="h2">${he ? "דף העסק" : "Votre page"}</div><p class="muted small">${he ? "מה שהלקוח רואה כשהוא סורק: תמונה גדולה, הלוגו, משפט קצר." : "Ce que le client voit en scannant : une grande photo, votre logo, une petite phrase."}</p>
        <label class="f"><span>${he ? "תמונת שער (החזית, האולם…)" : "Photo de couverture (votre devanture, la salle…)"}</span>
          ${s._cover || S.cover ? `<img src="${esc(s._cover || S.cover)}" alt="" style="width:100%;height:120px;object-fit:cover;border-radius:12px;display:block;margin-bottom:8px">` : ""}
          <label class="btn sm">${sv(P.cam, 16)}${he ? "לבחור תמונה" : "Choisir une photo"}<input type="file" accept="image/*" id="coverIn" hidden></label></label>
        ${f("tagline", "tagline", "taglinePh", "ltr")}${f("tagline_he", "taglineHe", "taglinePh", "rtl")}</div>
      <div class="box"><div class="h2">${esc(t("rules"))}</div>
        <label class="f"><span>${esc(t("need"))} : <b id="needV">${s.stamps_needed}</b></span><input type="range" min="3" max="20" data-k="stamps_needed" value="${s.stamps_needed}" style="width:100%"></label>
        ${f("reward", "reward", "rewardPh", "ltr")}${f("reward_he", "rewardHe", "rewardPh", "rtl")}
        ${f("welcome_stamps", "welcomeSt", "", "ltr", "number")}${f("referral_stamps", "refSt", "", "ltr", "number")}</div>
      <div class="box"><div class="h2">${esc(t("auto"))}</div>
        ${f("birthday_gift", "bdayGift", "bdayPh", "ltr")}${f("birthday_gift_he", "bdayGiftHe", "bdayPh", "rtl")}
        ${f("relance_days", "relDays", "", "ltr", "number")}${f("relance_msg", "relMsg", "relPh", "ltr")}${f("relance_msg_he", "relMsgHe", "relPh", "rtl")}</div>
      <div class="box"><div class="h2">${esc(t("geo"))}</div><p class="muted small">${esc(t("geoS"))}</p>
        <button type="button" class="btn" data-geo style="white-space:normal">${sv(P.pin, 18)}${esc(t("geoB"))}</button>${s.lat != null ? `<div class="ok">${esc(t("geoOk"))} ${ltr(Number(s.lat).toFixed(4) + ", " + Number(s.lon).toFixed(4))}</div>` : ""}
        ${f("near_msg", "nearMsg", "nearPh", "ltr")}${f("near_msg_he", "nearMsgHe", "nearPh", "rtl")}</div>
      <div class="box"><div class="h2">${he ? "תפריט" : "Menu"}</div><p class="muted small">${he ? "הלקוח רואה אותו בכפתור «לראות את התפריט»." : "Le client le voit avec le bouton « Voir le menu »."}</p>
        ${menuEd}<button type="button" class="btn sm" data-maddc>+ ${he ? "קטגוריה" : "Une catégorie"}</button></div>
      <div class="box"><div class="h2">Wi-Fi</div>${f("wifi_ssid", "wifiSsid", "", "ltr")}${f("wifi_pass", "wifiPass", "", "ltr")}</div>
      <div class="box"><div class="h2">${esc(t("links"))}</div>
        ${f("review_url", "review", "", "ltr", "url")}${f("phone", "tel", "", "ltr", "tel")}${f("whatsapp", "whatsapp", "", "ltr", "tel")}${f("instagram", "insta2", "", "ltr")}
        ${f("tiktok", "tiktok2", "", "ltr")}${f("facebook", "fb2", "", "ltr")}${f("youtube", "yt2", "", "ltr")}${f("website", "site", "", "ltr", "url")}${f("address", "addr")}</div>
      <div class="box"><div class="h2">${he ? "אפשרויות בדף" : "Options de la page"}</div>${chk("feedback_on", he ? "תיבת הצעות אנונימית" : "Boîte à idées anonyme")}${chk("game_on", he ? "סודוקו להעביר את הזמן" : "Sudoku pour patienter")}</div>
      <div class="err hidden" id="err"></div>
      <button class="btn orange big" data-save>${esc(t("save"))}</button>
    </div><div style="position:sticky;top:12px"><div class="box soft"><div class="h2">${esc(t("preview"))}</div><div id="pv"></div></div></div></div>`;
  }
  function preview() { const pv = document.getElementById("pv"); if (pv) pv.innerHTML = cardHtml(Object.assign({}, S.draft, { logo: !!(S.draft._logo || S.draft.logo) }), null, { cover: S.draft._cover || S.cover }); if (pv && S.draft._logo) { const im = pv.querySelector(".fc-logo"); if (im) im.innerHTML = `<img src="${S.draft._logo}" alt="">`; } }
  async function find(qq) { S.note = ""; try { S.found = await rpc("fid_pro_find", { p_token: k, p_q: qq }); } catch (e) { S.found = []; } draw(); }
  let stream = null;
  const stop = () => { if (stream) stream.getTracks().forEach(x => x.stop()); stream = null; const v = document.getElementById("vid"); if (v) v.classList.add("hidden"); };
  async function scan() {
    const v = document.getElementById("vid");
    if (!("BarcodeDetector" in window) || !navigator.mediaDevices) { S.note = t("camErr"); return draw(); }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
      v.srcObject = stream; v.classList.remove("hidden"); await v.play();
      const det = new BarcodeDetector({ formats: ["qr_code"] }), until = Date.now() + 30000;
      while (stream && Date.now() < until) { const cs = await det.detect(v).catch(() => []); if (cs.length) { stop(); return find(cs[0].rawValue); } await new Promise(r => setTimeout(r, 250)); }
      stop();
    } catch (e) { stop(); S.note = t("camErr"); draw(); }
  }
  function shrinkLogo(file) {
    return new Promise((res, rej) => { const img = new Image(), fr = new FileReader();
      fr.onload = () => { img.onload = () => { const cv = document.createElement("canvas"), n = 256, sd = Math.min(img.width, img.height); cv.width = cv.height = n;
        const x = cv.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, n, n); x.drawImage(img, (img.width - sd) / 2, (img.height - sd) / 2, sd, sd, 0, 0, n, n); res(cv.toDataURL("image/png")); };
        img.onerror = rej; img.src = fr.result; }; fr.onerror = rej; fr.readAsDataURL(file); });
  }
  function shrinkCover(file, max, qq) {
    return new Promise((res, rej) => { const img = new Image(), fr = new FileReader();
      fr.onload = () => { img.onload = () => { const kk = Math.min(1, max / img.width), cv = document.createElement("canvas"), w = Math.round(img.width * kk), h = Math.round(Math.min(img.height * kk, w * 0.75));
        cv.width = w; cv.height = h; const sy = (img.height - h / kk) / 2; cv.getContext("2d").drawImage(img, 0, Math.max(0, sy), img.width, h / kk, 0, 0, w, h); res(cv.toDataURL("image/jpeg", qq)); };
        img.onerror = rej; img.src = fr.result; }; fr.onerror = rej; fr.readAsDataURL(file); });
  }
  function printPoster() {
    const s = S.d.shop, img = document.querySelector("#pq img"), cv = document.querySelector("#pq canvas"), src = (img && img.src) || (cv && cv.toDataURL()) || "";
    const w = window.open("", "_blank"); if (!w) return;
    w.document.write(`<!doctype html><meta charset="utf-8"><title>${esc(s.name)}</title><link href="https://fonts.googleapis.com/css2?family=Heebo:wght@500;700;800&display=swap" rel="stylesheet"><style>
      body{margin:0;font-family:Heebo,Arial,sans-serif;display:flex;justify-content:center;padding:24px;background:#fff}
      .c{width:150mm;border-radius:24px;background:${esc(s.color)};color:#fff;text-align:center;padding:30px 24px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .t{display:inline-block;background:#fff;color:#111418;border-radius:999px;padding:6px 20px;font-weight:800;font-size:22px;letter-spacing:.5px}
      h1{margin:18px 0 4px;font-size:40px;font-weight:800;letter-spacing:-.5px}p{margin:4px 0;font-size:19px;opacity:.92}img{background:#fff;padding:14px;border-radius:18px;width:66mm;height:66mm;margin:16px 0}b{display:block;font-size:24px;margin:4px 0}</style>
      <div class="c"><span class="t">SCANNEZ-MOI · סרקו אותי</span><h1>${esc(s.name)}</h1>${s.name_he && s.name_he !== s.name ? `<h1 dir="rtl" style="margin-top:0">${esc(s.name_he)}</h1>` : ""}
      <p>${esc(T.fr.posterT)}</p><p dir="rtl">${esc(T.he.posterT)}</p><img src="${src}">
      <b>${esc(s.stamps_needed + " tampons = " + (s.reward || s.reward_he || ""))}</b>${s.reward_he ? `<b dir="rtl">${esc(s.stamps_needed + " חותמות = " + s.reward_he)}</b>` : ""}
      <p>Sans appli · 20 secondes</p><p dir="rtl">בלי אפליקציה · 20 שניות</p></div><script>setTimeout(()=>print(),700)<\/script>`);
    w.document.close();
  }
  root.addEventListener("input", e => {
    const el = e.target;
    if (S.bset) {
      if (el.dataset.bsv) { const [i, f2] = el.dataset.bsv.split("."); S.bset.services[+i][f2] = el.value; return; }
      if (el.dataset.bnum) { S.bset[el.dataset.bnum] = +el.value; return; }
      if (el.dataset.btxt) { S.bset[el.dataset.btxt] = el.value; return; }
      if (el.dataset.bstaff != null) { S.bset.staff = el.value.split(",").map(v => v.trim()).filter(Boolean).slice(0, 12); return; }
      if (el.dataset.bho != null || el.dataset.bhc != null) { const i = el.dataset.bho != null ? el.dataset.bho : el.dataset.bhc, r = (S.bset.hours[i] = S.bset.hours[i] || [["09:00", "19:00"]]);
        if (!r[0]) r[0] = ["09:00", "19:00"]; r[0][el.dataset.bho != null ? 0 : 1] = el.value; return; }
    }
    if (el.dataset.mc != null && S.draft) { S.draft.menu[+el.dataset.mc].cat = el.value; return; }
    if (el.dataset.mi && S.draft) { const [ci, ii, fk] = el.dataset.mi.split("."); S.draft.menu[+ci].items[+ii][fk] = el.value; return; }
    if (el.dataset.kb && S.draft) { S.draft[el.dataset.kb] = el.checked; return; }
    if (el.dataset.k && S.draft) { S.draft[el.dataset.k] = el.type === "range" ? Number(el.value) : el.value; if (el.type === "range") document.getElementById("needV").textContent = el.value; preview(); }
  });
  root.addEventListener("change", async e => {
    if (e.target.dataset.bh != null && S.bset) { const i = e.target.dataset.bh; if (e.target.checked) S.bset.hours[i] = [[root.querySelector(`[data-bho="${i}"]`).value || "09:00", root.querySelector(`[data-bhc="${i}"]`).value || "19:00"]]; else delete S.bset.hours[i]; document.activeElement.blur(); return draw(); }
    if (e.target.dataset.bnum && S.bset) { S.bset[e.target.dataset.bnum] = +e.target.value; return; }
    if (e.target.dataset.selfon != null || e.target.dataset.selfdaily != null) {
      const on = e.target.dataset.selfon != null ? e.target.checked : S.d.shop.self_stamp, daily = e.target.dataset.selfdaily != null ? +e.target.value : (S.d.shop.self_stamp_daily || 1);
      try { const r = await rpc("fid_pro_self_stamp", { p_token: k, p_on: on, p_daily: daily }); S.d.shop.self_stamp = r.self_stamp; S.d.shop.self_stamp_daily = r.self_stamp_daily; } catch (x) { alert(t("errGen")); }
      document.activeElement.blur(); draw(); pollRq(); return;
    }
    if (e.target.dataset.kb && S.draft) { S.draft[e.target.dataset.kb] = e.target.checked; return; }
    if (e.target.id === "coverIn" && e.target.files[0]) {
      try { let c = await shrinkCover(e.target.files[0], 1200, 0.74); if (c.length > 310000) c = await shrinkCover(e.target.files[0], 900, 0.62); if (c.length > 310000) { alert(t("coverBig")); c = null; } S.draft._cover = c; } catch (x) { alert(t("errGen")); }
      document.activeElement.blur(); return draw();
    }
    if (e.target.id !== "logoIn" || !e.target.files[0]) return;
    try { S.draft._logo = await shrinkLogo(e.target.files[0]); if (S.draft._logo.length > 190000) { S.draft._logo = null; alert(t("logoBig")); } } catch (x) { alert(t("errGen")); }
    document.activeElement.blur(); draw();
  });
  root.addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target;
    if (f.id === "find") return find(f.q.value.trim());
    if (f.id === "probk") {
      try { await rpc("fid_pro_book", { p_token: k, p_day: S.bkDay, p_time: f.time.value, p_name: f.name.value, p_phone: f.phone.value || null, p_service: f.service ? f.service.value : null,
        p_staff: f.staff ? f.staff.value : null, p_party: f.party ? +f.party.value : 1, p_note: null }); } catch (x2) { alert(t("errGen")); }
      return loadAgenda();
    }
    if (f.id === "sign") {
      const err = document.getElementById("err"), bad = m => { err.textContent = m; err.classList.remove("hidden"); };
      if (!f.name.value.trim()) return bad(t("errName"));
      const btn = f.querySelector("button[type=submit]"); btn.disabled = true;
      try {
        const r = await rpc("fid_signup", { p_name: f.name.value.trim(), p_phone: f.phone.value, p_theme: S.theme });
        k = r.token; history.replaceState(null, "", "pro.html?k=" + k);
        await rpc("fid_pro_save", { p_token: k, p: { name: f.name.value.trim(), theme: S.theme, color: ICO.COLORS[S.theme], stamps_needed: 10, relance_days: 30, referral_stamps: 1 } });
        load();
      } catch (x) { bad(/bad_phone/.test(x.message) ? t("errPhone") : t("errGen")); btn.disabled = false; }
    }
  });
  root.addEventListener("click", async e => {
    const b = e.target.closest("button, a");
    if (!b) return;
    if (b.dataset.lang != null) { setLang(L === "he" ? "fr" : "he"); return S.d ? draw() : signup(); }
    if (b.dataset.th) { S.theme = b.dataset.th; root.querySelectorAll("[data-th]").forEach(x => x.classList.toggle("on", x === b)); return; }
    if (b.dataset.tab) { stop(); S.tab = b.dataset.tab; S.note = ""; return draw(); }
    if (b.dataset.th2 && S.draft) { S.draft.theme = b.dataset.th2; root.querySelectorAll("[data-th2]").forEach(x => x.classList.toggle("on", x === b)); return preview(); }
    if (b.dataset.col && S.draft) { S.draft.color = b.dataset.col; root.querySelectorAll("[data-col]").forEach(x => x.classList.toggle("on", x === b)); return preview(); }
    if (b.dataset.gcalsave != null) { const v = document.getElementById("gcalIn").value.trim(); b.disabled = true;
      try { S.gcal = await rpc("fid_pro_gcal", { p_token: k, p_ics: v }); if (v) await fetch(C.sb + "/functions/v1/fid-cal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "sync", token: k }) }).catch(() => {});
        S.gcal = await rpc("fid_pro_gcal", { p_token: k }); } catch (x2) { alert(/bad_ics/.test(x2.message) ? (L === "he" ? "הכתובת צריכה להתחיל ב-https://calendar.google.com/calendar/ical/ ולהסתיים ב-.ics" : "L'adresse doit commencer par https://calendar.google.com/calendar/ical/ et finir par .ics") : t("errGen")); }
      return draw(); }
    if (b.dataset.gcalsync != null) { b.disabled = true; await fetch(C.sb + "/functions/v1/fid-cal", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "sync", token: k }) }).catch(() => {});
      S.gcal = await rpc("fid_pro_gcal", { p_token: k }).catch(() => S.gcal); return loadAgenda(); }
    if (b.dataset.copyfeed != null) { const v = C.sb + "/functions/v1/fid-cal/feed/" + (S.gcal && S.gcal.cal_token) + ".ics"; try { await navigator.clipboard.writeText(v); b.textContent = t("copied"); } catch (x2) { prompt("", v); } return; }
    if (b.dataset.bkd) { S.bkDay = dAdd(S.bkDay || S.bkd.today, +b.dataset.bkd); S.bkd = Object.assign({}, S.bkd, { bookings: null }); return loadAgenda(); }
    if (b.dataset.bks) { b.disabled = true; try { await rpc("fid_pro_booking_status", { p_token: k, p_id: b.dataset.bkid, p_status: b.dataset.bks }); } catch (x2) { /* réessayer */ } return loadAgenda(); }
    if (b.dataset.bkind && S.bset) { S.bset.kind = b.dataset.bkind; if (S.bset.kind !== "none" && !Object.keys(S.bset.hours || {}).length) { S.bset.hours = {}; [0, 1, 2, 3, 4].forEach(i => { S.bset.hours[i] = [["09:00", "19:00"]]; }); S.bset.hours[5] = [["09:00", "14:00"]]; }
      if (S.bset.kind === "rdv" && !(S.bset.services || []).length) S.bset.services = [{ name: "", minutes: 30, price: "" }]; document.activeElement.blur(); return draw(); }
    if (b.dataset.bsvadd != null && S.bset) { S.bset.services.push({ name: "", minutes: 30, price: "" }); document.activeElement.blur(); return draw(); }
    if (b.dataset.bsvdel != null && S.bset) { S.bset.services.splice(+b.dataset.bsvdel, 1); document.activeElement.blur(); return draw(); }
    if (b.dataset.bksave != null && S.bset) { b.disabled = true; const err = document.getElementById("err");
      try { await rpc("fid_pro_booking_save", { p_token: k, p: S.bset }); S.bset = null; S.bkd = null; b.textContent = t("saved"); await loadAgenda(); const d = await rpc("fid_pro_get", { p_token: k }).catch(() => null); if (d) S.d = d; }
      catch (x2) { err.textContent = t("errGen"); err.classList.remove("hidden"); b.disabled = false; } return; }
    if (b.dataset.maddc != null && S.draft) { (S.draft.menu = S.draft.menu || []).push({ cat: "", items: [{ n: "", p: "", d: "" }] }); document.activeElement.blur(); return draw(); }
    if (b.dataset.madd != null && S.draft) { S.draft.menu[+b.dataset.madd].items.push({ n: "", p: "", d: "" }); document.activeElement.blur(); return draw(); }
    if (b.dataset.mdel && S.draft) { const [ci, ii] = b.dataset.mdel.split(".").map(Number); S.draft.menu[ci].items.splice(ii, 1); document.activeElement.blur(); return draw(); }
    if (b.dataset.mdelc != null && S.draft) { S.draft.menu.splice(+b.dataset.mdelc, 1); document.activeElement.blur(); return draw(); }
    if (b.dataset.fbphoto) { const id = b.dataset.fbphoto, box = document.getElementById("fbp" + id); b.disabled = true;
      try { const ph = await rpc("fid_pro_feedback_photo", { p_token: k, p_id: Number(id) }); if (ph && box) box.innerHTML = `<img src="${esc(ph)}" alt="" style="width:100%;max-width:360px;border-radius:12px;margin-top:8px">`; } catch (x) { b.disabled = false; } return; }
    if (b.dataset.tpl) { const m = document.getElementById("msg"); if (m) { m.value = b.dataset.tpl; m.focus(); } return; }
    if (b.dataset.csv != null) {
      const rows = [["Prénom", "Téléphone", "Tampons", "Cadeaux", "Dernier passage", "Anniversaire"]].concat((S.d.members || []).map(c => [c.name, c.phone, c.stamps, c.rewards_ready, c.last_visit_at ? fmtD(c.last_visit_at) : "", c.birthday || ""]));
      const csv = "\ufeff" + rows.map(r => r.map(v => '"' + String(v == null ? "" : v).replace(/"/g, '""') + '"').join(";")).join("\r\n");
      const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = "clients-" + S.d.shop.code + ".csv"; a.click(); return;
    }
    if (b.dataset.scan != null) return scan();
    if (b.dataset.print != null) return printPoster();
    if (b.dataset.copy != null) { try { await navigator.clipboard.writeText(SITE + "carte.html?s=" + S.d.shop.code); b.textContent = t("copied"); } catch (x) { prompt("", SITE + "carte.html?s=" + S.d.shop.code); } return; }
    if (b.dataset.rel) { rpc("fid_pro_relanced", { p_token: k, p_card: b.dataset.rel }).catch(() => {}); return; }
    if (b.dataset.geo != null) {
      if (!navigator.geolocation) return alert(t("geoErr"));
      navigator.geolocation.getCurrentPosition(p => { S.draft.lat = p.coords.latitude; S.draft.lon = p.coords.longitude; draw(); }, () => alert(t("geoErr")), { enableHighAccuracy: true, timeout: 15000 });
      return;
    }
    if (b.dataset.send != null) {
      const m = (document.getElementById("msg").value || "").trim();
      if (m.length < 5) return alert(t("short"));
      b.disabled = true;
      try { const r = await wallet({ action: "message", k, text: m }); document.getElementById("msg").value = ""; alert(t("sent", { n: r.sent || 0 })); }
      catch (x) { alert(/broadcast_wait/.test(x.message) ? t("msgWait") : t("errGen")); }
      b.disabled = false; return;
    }
    if (b.dataset.save != null) {
      const d = S.draft, err = document.getElementById("err");
      if (!d.reward && !d.reward_he) { err.textContent = t("rewardPh"); err.classList.remove("hidden"); return; }
      const p = {}; ["name", "name_he", "theme", "color", "stamps_needed", "reward", "reward_he", "welcome_stamps", "referral_stamps", "birthday_gift", "birthday_gift_he", "relance_days",
        "relance_msg", "relance_msg_he", "review_url", "phone", "whatsapp", "instagram", "website", "address", "lat", "lon", "near_msg", "near_msg_he"].forEach(x => { p[x] = d[x] == null ? "" : d[x]; });
      if (d._logo) p.logo = d._logo;
      p.active = true;
      b.disabled = true;
      const menuClean = (d.menu || []).map(c => ({ cat: String(c.cat || "").trim().slice(0, 40), items: (c.items || []).map(it => ({ n: String(it.n || "").trim().slice(0, 60), p: String(it.p || "").trim().slice(0, 12), d: String(it.d || "").trim().slice(0, 120) })).filter(it => it.n) })).filter(c => c.items.length);
      const p2 = { menu: menuClean, feedback_on: d.feedback_on !== false, game_on: d.game_on !== false };
      ["tagline", "tagline_he", "wifi_ssid", "wifi_pass", "youtube", "tiktok", "facebook"].forEach(x2 => { p2[x2] = d[x2] == null ? "" : d[x2]; });
      if (d._cover) p2.cover = d._cover;
      try { await rpc("fid_pro_save", { p_token: k, p }); await rpc("fid_pro_save_v2", { p_token: k, p: p2 }); if (d._cover) S.cover = d._cover; S.draft = null; b.textContent = t("saved"); await load(); }
      catch (x) { err.textContent = /bad_link/.test(x.message) ? t("badLink") : /logo/.test(x.message) ? t("logoBig") : t("errGen"); err.classList.remove("hidden"); b.disabled = false; }
      return;
    }
    if (b.dataset.rqok || b.dataset.rqno) {
      const ok = !!b.dataset.rqok, id = +(b.dataset.rqok || b.dataset.rqno), tok = b.closest("[data-rqcard]").dataset.rqcard; b.disabled = true;
      try { const c = await rpc("fid_pro_request_decide", { p_token: k, p_id: id, p_ok: ok });
        S.note = !ok ? (L === "he" ? "הבקשה נדחתה" : "Demande refusée") : c.won ? t("won", { r: rewardOf(S.d.shop) }) : t("stamped");
        if (ok) { if (c.won) confetti(); wallet({ action: "sync", token: tok, won: !!c.won }).catch(() => {}); }
      } catch (x) { S.note = L === "he" ? "הבקשה כבר טופלה" : "Demande déjà traitée"; }
      S.rq = S.rq.filter(r => r.id !== id); const d = await rpc("fid_pro_get", { p_token: k }).catch(() => null); if (d) S.d = d; draw(); return;
    }
    const row = b.closest("[data-card]");
    if (!row) return;
    const card = row.dataset.card; b.disabled = true;
    try {
      if (b.dataset.stamp) {
        const c = await rpc("fid_pro_stamp", { p_token: k, p_card: card, p_n: Number(b.dataset.stamp) });
        S.found = (S.found || []).map(x => x.token === card ? c : x);
        S.note = c.won ? t("won", { r: rewardOf(S.d.shop) }) : t("stamped");
        if (c.won) confetti();
        wallet({ action: "sync", token: card, won: !!c.won }).catch(() => {});
      } else if (b.dataset.redeem != null) {
        const c = await rpc("fid_pro_redeem", { p_token: k, p_card: card });
        S.found = (S.found || []).map(x => x.token === card ? c : x);
        S.note = t("redeemed");
        wallet({ action: "sync", token: card }).catch(() => {});
      }
      const d = await rpc("fid_pro_get", { p_token: k }).catch(() => null); if (d) S.d = d;
      draw();
    } catch (x) { S.note = /too_fast/.test(x.message) ? t("tooFast") : t("errGen"); draw(); }
  });
  load();
}

function pageHome() {
  initLang();
  const root = document.getElementById("app"), he = L === "he";
  const demoShop = { code: "X", name: he ? "פיצה נאפולי" : "Pizza Napoli", theme: "pizza", color: "#C8432F", stamps_needed: 10, reward: "Une pizza offerte", reward_he: "פיצה מתנה" };
  const NEW = he ? [["cal", "תורים ושולחנות", "הלקוח קובע תור או מזמין שולחן מהכרטיס. יומן מלא בשבילכם, תזכורת ביום עצמו."], ["card", "דף העסק שלכם", "תמונה גדולה, הלוגו, משפט קצר, וכל הכפתורים במקום אחד."], ["menu", "תפריט ו-Wi-Fi", "התפריט עם המחירים, והסיסמה ל-Wi-Fi בלחיצה."],
      ["box", "תיבת הצעות אנונימית", "הלקוחות כותבים בכנות, אפילו עם תמונה."], ["grid", "סודוקו", "משחק קטן כדי להעביר את הזמן בהמתנה."], ["insta", "הרשתות שלכם", "אינסטגרם, טיקטוק, פייסבוק, יוטיוב, וואטסאפ."]]
    : [["cal", "Rendez-vous et tables", "Le client prend rendez-vous ou réserve une table depuis sa carte. Un vrai agenda pour vous, rappel le jour même."], ["card", "Votre page à vous", "Grande photo, votre logo, une petite phrase, et tous les boutons au même endroit."], ["menu", "Menu et Wi-Fi", "Votre menu avec les prix, et le mot de passe du Wi-Fi en un clic."],
      ["box", "Boîte à idées anonyme", "Vos clients disent tout franchement, même avec une photo."], ["grid", "Sudoku", "Un petit jeu pour patienter pendant l'attente."], ["insta", "Vos réseaux", "Instagram, TikTok, Facebook, YouTube, WhatsApp."]];
  const F = he ? [
    ["bell", "התראות במסך הנעילה", "חותמת, מתנה מוכנה, מבצע: הלקוח רואה הכול, גם בלי לפתוח כלום."],
    ["pin", "כשהוא עובר ליד", "תזכורת אוטומטית כשהלקוח עובר ליד העסק."],
    ["cake", "ימי הולדת", "המתנה נשלחת לבד, ביום הנכון."],
    ["back", "תזכורת אוטומטית", "לקוח שלא חזר 30 יום? הכרטיס מזכיר לו."],
    ["users", "חבר מביא חבר", "הלקוח שולח את הכרטיס לחבר ומרוויח חותמת."],
    ["star", "ביקורות בגוגל", "כפתור על הכרטיס, והכוכבים מגיעים."],
    ["send", "הודעה לכל הלקוחות", "מבצע? הודעה אחת, וכולם יודעים."],
    ["chart", "סטטיסטיקות", "כמה לקוחות, כמה חותמות, מי לא חזר."],
    ["card", "בצבעים שלכם", "לוגו, צבע, אייקון ומתנה: הכרטיס נראה כמו העסק."],
    ["dl", "הלקוחות שלכם", "הרשימה שייכת לכם: מורידים אותה ב-Excel בכל רגע."]]
  : [["bell", "Notifications sur l'écran verrouillé", "Tampon, cadeau prêt, promo : le client voit tout, sans rien ouvrir."],
    ["pin", "Quand il passe devant", "Un rappel automatique quand le client passe près de chez vous."],
    ["cake", "Anniversaires", "Le cadeau part tout seul, le bon jour."],
    ["back", "Relance automatique", "Un client ne revient plus depuis 30 jours ? La carte le relance."],
    ["users", "Parrainage", "Le client envoie la carte à un ami et gagne un tampon."],
    ["star", "Avis Google", "Un bouton sur la carte, et les étoiles arrivent."],
    ["send", "Message à tous vos clients", "Une promo ? Un message, et tout le monde est prévenu."],
    ["chart", "Statistiques", "Combien de clients, de tampons, qui ne revient plus."],
    ["card", "À vos couleurs", "Logo, couleur, icône et cadeau : la carte vous ressemble."],
    ["dl", "Vos clients, à vous", "La liste vous appartient : téléchargez-la en Excel quand vous voulez."]];
  const STEPS = he ? [["יוצרים את הכרטיס", "שם, צבע, לוגו ומתנה. 2 דקות."], ["שמים את ה-QR בקופה", "מדפיסים את השלט, או מזמינים מעמד."], ["הלקוח סורק", "הכרטיס בארנק שלו תוך 20 שניות."], ["חותמת בכל ביקור", "סורקים את הכרטיס שלו, לחיצה אחת."]]
    : [["Vous créez la carte", "Nom, couleur, logo et cadeau. 2 minutes."], ["Le QR code à la caisse", "Vous imprimez l'affiche, ou on vous envoie un chevalet."], ["Le client scanne", "Sa carte est dans son Wallet en 20 secondes."], ["Un tampon à chaque passage", "Vous scannez sa carte, en un clic."]];
  const FAQ = he ? [
    ["הלקוח צריך להוריד אפליקציה?", "לא. הכרטיס נשמר ב-Google Wallet (אנדרואיד) או ב-Apple Wallet (אייפון), שכבר נמצאים בטלפון."],
    ["ומה אם אין לו ארנק בטלפון?", "הכרטיס קיים גם כדף אינטרנט: הוא שומר את הקישור ומציג את קוד ה-QR בקופה."],
    ["כמה זמן לוקח להתחיל?", "2 דקות ליצור את הכרטיס. אנחנו עוזרים לכם בהקמה, בחינם."],
    ["אפשר להפסיק מתי שרוצים?", "כן, בלי התחייבות. החודש הראשון חינם."],
    ["של מי הנתונים של הלקוחות?", "שלכם. אפשר להוריד את הרשימה בכל רגע (Excel)."],
    ["איך מוסיפים חותמת?", "סורקים את הכרטיס של הלקוח עם הטלפון, או מקלידים 4 ספרות אחרונות של הטלפון שלו."]]
  : [["Le client doit-il télécharger une appli ?", "Non. La carte va dans Google Wallet (Android) ou Apple Wallet (iPhone), déjà présents dans le téléphone."],
    ["Et s'il n'a pas de Wallet ?", "La carte existe aussi en page web : il garde le lien et montre son QR code au comptoir."],
    ["Combien de temps pour démarrer ?", "2 minutes pour créer la carte. On vous aide à la mettre en place, gratuitement."],
    ["Je peux arrêter quand je veux ?", "Oui, sans engagement. Le premier mois est offert."],
    ["À qui sont les données des clients ?", "À vous. Vous pouvez télécharger la liste à tout moment (Excel)."],
    ["Comment j'ajoute un tampon ?", "Vous scannez la carte du client avec votre téléphone, ou vous tapez les 4 derniers chiffres de son numéro."]];
  const ROT = he ? ["שוב ושוב.", "לבד.", "עם החברים.", "בשביל המתנה."] : ["plus souvent.", "tout seuls.", "avec leurs amis.", "pour leur cadeau."];
  const NUMS = he ? [["20 שנ׳", "לקבל את הכרטיס"], ["0", "אפליקציות להוריד"], ["2 דק׳", "ליצור את שלכם"]] : [["20 s", "pour avoir sa carte"], ["0", "appli à télécharger"], ["2 min", "pour créer la vôtre"]];
  const BUB = he ? [[P.stamp, "var(--p-green)", "חותמת חדשה!", "עוד 3 ביקורים עד המתנה"], [P.gift, "var(--p-yellow)", "המתנה מחכה לך", "הציגו את הכרטיס בקופה"], [P.cake, "var(--p-pink)", "יום הולדת שמח, נועה", "מתנה מחכה לך היום"]]
    : [[P.stamp, "var(--p-green)", "Nouveau tampon !", "Plus que 3 passages avant ton cadeau"], [P.gift, "var(--p-yellow)", "Ton cadeau t'attend", "Montre ta carte au comptoir"], [P.cake, "var(--p-pink)", "Joyeux anniversaire, Léa", "Un cadeau t'attend aujourd'hui"]];
  // Exemples par métier (patron, 29/11 : « pas l'exemple de HOP, plusieurs exemples : restaurant, manucure, fleuriste… »)
  const EX = [["CEB699", "resto", "Restaurant", "מסעדה", "Trattoria", "טרטוריה", "Réservation de table", "הזמנת שולחן"],
    ["79179D", "nails", "Manucure", "מניקור", "Studio Lila", "סטודיו לילה", "Prise de rendez-vous", "קביעת תורים"],
    ["E869BB", "barber", "Barbier", "ברבר", "Barber Shop", "ברבר שופ", "Prise de rendez-vous", "קביעת תורים"],
    ["9C41F0", "gym", "Salle de sport", "חדר כושר", "Studio Move", "סטודיו מוב", "Réserver un cours", "הזמנת שיעור"],
    ["1EA62D", "flowers", "Fleuriste", "חנות פרחים", "Pétale", "פטאל", "Un bouquet offert", "זר מתנה"],
    ["6D562B", "cafe", "Café", "בית קפה", "Café Lumière", "קפה לומייר", "Menu et Wi-Fi", "תפריט ו-Wi-Fi"],
    ["7077DA", "bakery", "Boulangerie", "מאפייה", "Le Fournil", "לה פורניל", "Une viennoiserie offerte", "מאפה מתנה"],
    ["572DEA", "sushi", "Sushi", "סושי", "Sushi Kai", "סושי קאי", "Un plateau offert", "מגש מתנה"]];
  const TR = he ? ["בלי אפליקציה", "בלי התחייבות", "חודש ראשון חינם", "עברית וצרפתית"] : ["Sans appli", "Sans engagement", "1er mois offert", "Français et hébreu"];
  const cls = ["", " c2", " c3", " c4", " c5", " c6", "", " c2", " c3", " c4"];
  let n = 6;
  const notifTxt = k => k >= 10 ? [he ? "המתנה מחכה לך!" : "Ton cadeau t'attend !", he ? "פיצה מתנה בביקור הבא" : "Une pizza offerte à ton prochain passage"]
    : [he ? "חותמת חדשה!" : "Nouveau tampon !", he ? `עוד ${10 - k} ביקורים עד פיצה מתנה` : `Plus que ${10 - k} passage(s) avant ta pizza offerte`];
  const notif = k => { const [a, b] = notifTxt(k); return `<div class="nlogo" style="background:${demoShop.color}">${ICO.svg("pizza", 18, "#fff", 2)}</div><div class="grow"><b><bdi>${esc(demoShop.name)}</bdi> · ${esc(a)}</b><span>${esc(b)}</span></div><time>${he ? "עכשיו" : "maintenant"}</time>`; };
  const demoCard = (pop) => cardHtml(demoShop, { name: he ? "נועה כ." : "Julie M.", stamps: n, rewards_ready: n >= 10 ? 1 : 0 }, { popIndex: pop });
  root.innerHTML = `<div class="top dark"><span class="brandmini">${MARK}<span>${he ? "כרטיס מועדון" : "Carte fidélité"}</span></span>
      <span class="nav-l"><a class="lnk" href="#fonctions">${he ? "מה יש" : "Fonctions"}</a><a class="lnk" href="#prix">${he ? "מחירים" : "Prix"}</a><a class="lnk" href="#faq">${he ? "שאלות" : "Questions"}</a>
      <button class="chip" data-lang>${esc(t("lang"))}</button></span></div>
    <section class="hx"><div class="hx-in">
      <div class="hx-txt rise"><span class="hx-eyebrow">Google Wallet · Apple Wallet</span>
        <h1 class="hx-h1">${he ? "הלקוחות שלכם חוזרים" : "Vos clients reviennent"}<br><span class="hx-rot" id="hxRot">${esc(ROT[0])}</span></h1>
        <p class="hx-sub">${he ? "כרטיס המועדון בטלפון שלהם. בלי קרטון, בלי אפליקציה: סורקים, ותוך 20 שניות הכרטיס מוכן." : "La carte de fidélité dans leur téléphone. Sans carton, sans appli : ils scannent, et en 20 secondes c'est prêt."}</p>
        <div class="btns"><a class="btn orange big hx-cta" href="pro.html">${he ? "ליצור את הכרטיס שלי · חודש ראשון חינם" : "Créer ma carte · 1er mois offert"}</a>
          <a class="btn hx-ghost" href="#exemples">${he ? "לראות דוגמאות" : "Voir des exemples"}</a></div>
        <div class="hx-nums">${NUMS.map(([v, l]) => `<div><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join("")}</div></div>
      <div class="hx-stage rise" style="animation-delay:.12s">
        <div class="phone"><div class="phone-in" id="hxSl">${EX.map(([c, , tf, th, nf, nh], i) => `<iframe ${i < 2 ? "src" : "data-src"}="carte.html?s=${c}&lang=${L}&ex=1&noclip=1" class="${i ? "" : "on"}" title="${esc(he ? th + " · " + nh : tf + " · " + nf)}" tabindex="-1"></iframe>`).join("")}</div></div>
        <div class="hx-tr" id="hxTr">${EX.map(([, , tf, th], i) => `<button type="button" data-sl="${i}" class="${i ? "" : "on"}">${esc(he ? th : tf)}</button>`).join("")}</div>
        ${BUB.map(([ic, bg, t1, t2], i) => `<div class="bub b${i}"><span class="bub-ic" style="background:${bg}">${sv(ic, 18)}</span><div><b>${esc(t1)}</b><small>${esc(t2)}</small></div></div>`).join("")}
      </div></div></section>
    <section class="sec" id="exemples"><div class="sec-h"><h2 class="h3s">${he ? "דוגמאות לפי סוג עסק" : "Des exemples pour chaque métier"}</h2><p>${he ? "פתחו את הכרטיס האמיתי של עסק, בדיוק כמו הלקוחות שלכם." : "Ouvrez la vraie carte d'un commerce, comme vos clients."}</p></div>
      ${[[0, 4, he ? "עם היומן" : "Avec l'agenda", he ? "מסלול יומן · 149 ₪ לחודש: הלקוחות קובעים תור או מזמינים שולחן ישר מהכרטיס" : "Formule Agenda · 149 ₪ / mois : vos clients prennent rendez-vous ou réservent une table depuis la carte", true],
        [4, 8, he ? "בלי היומן" : "Sans l'agenda", he ? "מסלול פרו · 129 ₪ לחודש: הכרטיס, החותמות, התפריט וההודעות, בלי קביעת תורים" : "Formule Pro · 129 ₪ / mois : la carte, les tampons, le menu et les messages, sans prise de rendez-vous", false]].map(([a0, a1, ti, sub, ag]) => `
      <div class="ex-h"><b>${esc(ti)}</b><small>${esc(sub)}</small></div>
      <div class="exs">${EX.slice(a0, a1).map(([c, img, tf, th, nf, nh, xf, xh]) => `<a class="ex" href="carte.html?s=${c}&lang=${L}&ex=1"><img src="img/ex-${img}.webp" alt="" loading="lazy" width="560" height="348"><span class="ex-b"><span class="ex-t">${esc(he ? th : tf)}</span><b><bdi>${esc(he ? nh : nf)}</bdi></b><small>${esc(he ? xh : xf)}</small><span class="ex-ag${ag ? " on" : ""}">${sv(ag ? PX.cal : P.card, 14, "currentColor", 2.2)}${esc(ag ? (he ? "עם יומן" : "Avec agenda") : (he ? "בלי יומן" : "Sans agenda"))}</span></span></a>`).join("")}</div>`).join("")}</section>
    <section class="sec" id="fonctions"><div class="sec-h"><h2 class="h3s">${he ? "כל מה שכרטיס קרטון לא יודע לעשות" : "Tout ce qu'une carte en carton ne sait pas faire"}</h2><p>${he ? "הכרטיס עובד בשבילכם, גם כשאתם עסוקים." : "La carte travaille pour vous, même quand vous êtes occupé."}</p></div>
      <div class="feat">${NEW.concat(F).map(([i, ti, tx], k) => `<div class="box"><span class="ico${cls[k % cls.length]}">${i === "insta" ? SOC.insta : sv(P[i] || PX[i], 22, "#111418", i === "grid" ? 1.6 : 1.9)}</span><b>${esc(ti)}</b><small>${esc(tx)}</small></div>`).join("")}</div></section>
    <section class="sec"><div class="sec-h"><h2 class="h3s">${he ? "ככה זה עובד" : "Comment ça marche"}</h2></div>
      <div class="steps">${STEPS.map(([a, b]) => `<div><span><b>${esc(a)}</b><small>${esc(b)}</small></span></div>`).join("")}</div></section>
    <div id="prix"></div>
    <section class="sec" id="faq"><div class="sec-h"><h2 class="h3s">${he ? "שאלות נפוצות" : "Questions fréquentes"}</h2></div>
      ${FAQ.map(([q, r]) => `<details class="faq"><summary>${esc(q)}</summary><p>${esc(r)}</p></details>`).join("")}</section>
    <div class="cta-end"><h2 class="h3s">${he ? "הלקוחות שלכם כבר מחזיקים טלפון." : "Vos clients ont déjà leur téléphone en main."}</h2><p>${he ? "הכרטיס שלכם מוכן תוך 2 דקות. החודש הראשון חינם." : "Votre carte est prête en 2 minutes. Le premier mois est offert."}</p>
      <a class="btn orange big" style="max-width:340px" href="pro.html">${he ? "ליצור את הכרטיס שלי" : "Créer ma carte"}</a></div>
    <p class="foot">${he ? "כרטיס מועדון בארנק" : "Carte fidélité dans le Wallet"} · ${new Date().getFullYear()}</p>`;
  // Le téléphone de l'accueil fait défiler les métiers (patron, 29/11 : « pas que les ongles en première page »)
  clearInterval(window.__hxS); let si = 0;
  const slide = i => { const fr = document.querySelectorAll("#hxSl iframe"), bt = document.querySelectorAll("#hxTr button"); if (!fr.length) return clearInterval(window.__hxS);
    si = (i + fr.length) % fr.length;
    [si, (si + 1) % fr.length].forEach(k => { const f = fr[k]; if (f.dataset.src) { f.src = f.dataset.src; delete f.dataset.src; } });
    fr.forEach((f, k) => f.classList.toggle("on", k === si)); bt.forEach((b, k) => b.classList.toggle("on", k === si)); };
  window.__hxS = setInterval(() => slide(si + 1), 5000);
  clearInterval(window.__hxT); let ri = 0;
  window.__hxT = setInterval(() => { const el = document.getElementById("hxRot"); if (!el) return clearInterval(window.__hxT);
    el.classList.add("out"); setTimeout(() => { ri = (ri + 1) % ROT.length; el.textContent = ROT[ri]; el.className = "hx-rot c" + ri; }, 280); }, 2400);
  const paint = pop => {
    const nb = document.getElementById("dNotif"); nb.classList.add("out");
    document.getElementById("dCard").innerHTML = demoCard(pop);
    setTimeout(() => { nb.innerHTML = notif(n); nb.classList.remove("out"); }, 180);
  };
  root.onclick = e => {
    if (e.target.closest("[data-lang]")) { setLang(L === "he" ? "fr" : "he"); return pageHome(); }
    const sl = e.target.closest("[data-sl]"); if (sl) { clearInterval(window.__hxS); slide(+sl.dataset.sl); return; }

  };
}

window.FC = { pageCard, pagePro, pageHome, heroSvg, cardHtml };
})();
