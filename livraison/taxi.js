// ============================================================================
// HOP! Taxi moto (22/12, demande du patron) : le client donne sa position et
// l'adresse d'arrivée, rien d'autre. Prix = taxi estimé moins 20 % (CONFIG.taxiMoto,
// Pricing.taxiMotoPrice). La commande part comme une course (service colis, ride = true).
// ============================================================================
(function () {
"use strict";
const $ = s => document.querySelector(s);
const T = {
  fr: {
    title: "Votre taxi moto", sub: "Moins cher qu'un taxi, et on passe partout.", lang: "עברית",
    from: "Départ", to: "Arrivée", fromPh: "Votre position…", toPh: "Où allez-vous ?", gps: "Ma position", gpsWait: "On vous localise…",
    gpsNo: "Position introuvable : tapez votre adresse de départ.", name: "Prénom", phone: "Téléphone",
    priceT: "Prix de la course", pay: "En espèces ou Bit au pilote · 1 passager",
    go: "Commander mon taxi moto", goP: "Commander · {p}", sending: "On envoie…",
    note: "Un pilote HOP! vient vous chercher en scooter confortable, avec un casque pour vous.",
    errAddr: "Choisissez l'adresse d'arrivée dans la liste.", errFrom: "Choisissez votre adresse de départ dans la liste.",
    errWho: "Indiquez votre prénom et votre numéro (10 chiffres).", errSend: "La commande n'est pas partie. Réessayez.",
    done: "C'est commandé !", doneS: "Un pilote HOP! accepte votre course et vous appelle. Restez près de l'adresse de départ.", track: "Suivre mon pilote",
    soon: "Bientôt sur HOP!", soonS: "Le taxi moto arrive très vite à Netanya.", test: "Page d'essai : pas encore visible des clients."
  },
  he: {
    title: "מונית האופנוע שלכם", sub: "זול יותר ממונית, ועוברים בכל מקום.", lang: "Français",
    from: "יציאה", to: "יעד", fromPh: "המיקום שלכם…", toPh: "לאן נוסעים?", gps: "המיקום שלי", gpsWait: "מאתרים אתכם…",
    gpsNo: "לא מצאנו את המיקום: כתבו את כתובת היציאה.", name: "שם פרטי", phone: "טלפון",
    priceT: "מחיר הנסיעה", pay: "במזומן או בביט לנהג · נוסע אחד",
    go: "להזמין מונית אופנוע", goP: "להזמין · {p}", sending: "שולחים…",
    note: "נהג HOP! אוסף אתכם בקטנוע נוח, עם קסדה בשבילכם.",
    errAddr: "בחרו את כתובת היעד מהרשימה.", errFrom: "בחרו את כתובת היציאה מהרשימה.",
    errWho: "כתבו שם פרטי ומספר טלפון (10 ספרות).", errSend: "ההזמנה לא נשלחה. נסו שוב.",
    done: "הוזמן!", doneS: "נהג HOP! מקבל את הנסיעה ומתקשר אליכם. הישארו ליד כתובת היציאה.", track: "לעקוב אחרי הנהג",
    soon: "בקרוב ב־HOP!", soonS: "מונית האופנוע מגיעה בקרוב לנתניה.", test: "דף ניסיון: עוד לא גלוי ללקוחות."
  }
};
const L = () => (I18N.lang === "he" ? "he" : "fr");
const t = (k, v) => String(T[L()][k] || k).replace(/\{(\w+)\}/g, (m, x) => (v && v[x] != null ? v[x] : m));
const money = n => `${n} ₪`;
const digits = v => { let d = String(v || "").replace(/\D/g, ""); if (d.startsWith("972")) d = "0" + d.slice(3); return d; };
const phoneOk = v => /^0(5\d{8}|7\d{8}|[2-489]\d{7})$/.test(digits(v));
const fmtPhone = v => { const d = digits(v); return /^0[57]\d{8}$/.test(d) ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : v; };
const f = $("#f");
const pt = { from: null, to: null };
const open = CONFIG.taxiMoto && (CONFIG.taxiMoto.ouvert || /[?&]essai=1/.test(location.search));
let quote = null, sending = false, whoShown = false;

// « HOP! » toujours isolé de gauche à droite (sinon « !HOP » en hébreu)
const esc = x => String(x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const put = (sel, s) => { $(sel).innerHTML = esc(s).replace(/HOP!/g, '<bdi dir="ltr">HOP!</bdi>'); };
function texts() {
  put("#tTitle", t("title")); put("#tSub", t("sub")); put("#lang", t("lang"));
  put("#tFrom", t("from")); put("#tTo", t("to"));
  f.from.placeholder = t("fromPh"); f.to.placeholder = t("toPh"); $("#gps").textContent = t("gps");
  put("#tName", t("name")); put("#tPhone", t("phone"));
  put("#tPrice", t("priceT")); put("#tPay", t("pay")); put("#tNote", t("note"));
  put("#tDone", t("done")); put("#tDoneS", t("doneS")); put("#track", t("track"));
  put("#tSoon", t("soon")); put("#tSoonS", t("soonS")); put("#test", t("test"));
  document.title = (L() === "he" ? "HOP! מונית אופנוע" : "HOP! Taxi moto");
  render();
}
function err(k) { const m = $("#msg"); m.textContent = k ? t(k) : ""; m.classList.toggle("hidden", !k); }

// Le nom et le téléphone viennent du compte ou d'une commande précédente : on ne les redemande pas
function who() {
  const p = Store.getProfile() || {}, a = (Store.clientAccount && Store.clientAccount()) || {};
  return { name: String(f.name.value || p.contact_name || a.name || "").trim(), phone: String(f.phone.value || p.contact_phone || a.phone || "").trim() };
}
function render() {
  quote = pt.from && pt.to ? Pricing.taxiMotoPrice(CONFIG, pt.from, pt.to) : null;
  $("#price").classList.toggle("hidden", !quote);
  if (quote) $("#amount").textContent = money(quote.price);
  const prof = Store.getProfile() || {};
  $("#who").classList.toggle("hidden", !!(prof.contact_name && phoneOk(prof.contact_phone)) && !whoShown);
  const btn = $("#go");
  btn.disabled = sending || !quote;
  btn.textContent = sending ? t("sending") : quote ? t("goP", { p: money(quote.price) }) : t("go");
}
const label = p => [p.brand, p.street, p.city].filter(Boolean).filter((x, i, l) => l.indexOf(x) === i).join(", ");
const point = p => ({ lat: p.lat, lon: p.lon, label: label(p), city: p.cityId || Places.matchCity(p.city) || null, exact: !!p.exact, brand: p.brand || null });

const acOpts = which => ({
  lang: () => I18N.lang,
  texts: () => ({ none: L() === "he" ? "לא נמצאה כתובת" : "Aucune adresse trouvée" }),
  onPick: p => { pt[which] = point(p); setTimeout(() => (which === "from" ? acFrom : acTo).setPicked(pt[which].label), 0); err(""); render(); if (which === "from" && !pt.to) f.to.focus(); },
  onClear: () => { pt[which] = null; render(); }
});
let acFrom, acTo;

// Départ : la position du téléphone, transformée en adresse (le pilote vient là)
function locate() {
  if (!navigator.geolocation) return err("gpsNo");
  f.from.value = ""; f.from.placeholder = t("gpsWait");
  navigator.geolocation.getCurrentPosition(async pos => {
    const c = { lat: pos.coords.latitude, lon: pos.coords.longitude };
    let r = null;
    try { r = ((await Promise.race([Places.reverse(c.lat, c.lon, I18N.lang, pos.coords.accuracy), new Promise(ok => setTimeout(() => ok([]), 6000))])) || [])[0]; } catch (e) { r = null; }
    const lbl = r ? [[r.streetName, r.housenumber].filter(Boolean).join(" "), r.city].filter(Boolean).join(", ") : "";
    pt.from = { lat: c.lat, lon: c.lon, label: lbl || `${c.lat.toFixed(5)}, ${c.lon.toFixed(5)}`, city: r ? (r.cityId || Places.matchCity(r.city)) : null, exact: true, gps: true };
    if (acFrom && lbl) acFrom.setPicked(lbl); else f.from.value = pt.from.label;
    f.from.placeholder = t("fromPh"); render();
    if (!f.to.value) f.to.focus();
  }, () => { f.from.placeholder = t("fromPh"); err("gpsNo"); f.from.focus(); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}

async function send(e) {
  e.preventDefault();
  if (sending) return;
  if (!pt.from) return err("errFrom");
  if (!pt.to) return err("errAddr");
  const w = who();
  if (!w.name || !phoneOk(w.phone)) { whoShown = true; $("#who").classList.remove("hidden"); (w.name ? f.phone : f.name).focus(); return err("errWho"); }
  sending = true; err(""); render();
  const home = CONFIG.homeCity;
  const order = {
    lang: I18N.lang, service: "colis", ride: true, urgency: "asap", pickup_at: new Date().toISOString(), size: "petit",
    from_city: pt.from.city || home, to_city: pt.to.city || home,
    pickup_address: pt.from.label, pickup_lat: pt.from.lat, pickup_lon: pt.from.lon, pickup_exact: pt.from.exact, pickup_place: pt.from.brand || null,
    dropoff_address: pt.to.label, dropoff_lat: pt.to.lat, dropoff_lon: pt.to.lon, dropoff_exact: pt.to.exact, dropoff_place: pt.to.brand || null,
    distance_km: quote.km, price: quote.price, discount: 0, payment_method: "cash", payer: "moi",
    contact_name: w.name, contact_phone: fmtPhone(w.phone), dropoff_contact: w.name, dropoff_phone: fmtPhone(w.phone),
    pickup_contact: w.name, pickup_phone: fmtPhone(w.phone),
    notes: "🏍️ TAXI MOTO · 1 passager à transporter : prendre le 2ᵉ casque\n🏍️ מונית אופנוע · נוסע אחד: לקחת קסדה שנייה"
  };
  try {
    const saved = await Store.createOrder(order);
    try { Store.saveProfile(Object.assign({}, Store.getProfile(), { contact_name: w.name, contact_phone: fmtPhone(w.phone) })); } catch (e2) { /* ignore */ }
    UI.track && UI.track("order_sent", { order_ref: saved.ref, amount: quote.price, shop_code: "TAXIMOTO" });
    f.classList.add("hidden");
    $("#track").href = UI.trackUrl(saved);
    $("#done").classList.remove("hidden");
    window.scrollTo(0, 0);
  } catch (e2) {
    sending = false; render(); err("errSend");
  }
}

function init() {
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "he" || q === "fr") I18N.setLang(q); else I18N.apply();
  $("#lang").addEventListener("click", () => { I18N.setLang(L() === "he" ? "fr" : "he"); texts(); });
  if (!open) { f.classList.add("hidden"); $("#soon").classList.remove("hidden"); texts(); return; }
  if (!CONFIG.taxiMoto.ouvert) $("#test").classList.remove("hidden");
  acFrom = Places.attach(f.from, acOpts("from"));
  acTo = Places.attach(f.to, acOpts("to"));
  $("#gps").addEventListener("click", locate);
  f.addEventListener("submit", send);
  ["name", "phone"].forEach(k => f[k].addEventListener("input", render));
  texts();
  locate();
  UI.track && UI.track("taxi_open");
}
init();
})();
