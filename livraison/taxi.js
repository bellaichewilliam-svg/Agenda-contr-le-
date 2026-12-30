// ============================================================================
// HOP! Taxi moto (22/12, demande du patron) : très simple. La carte en haut avec le
// trajet ; en bas le départ (position du téléphone), l'arrivée, le prix et
// « Commander ». Prix = taxi estimé moins 20 % (CONFIG.taxiMoto, Pricing.taxiMotoPrice).
// La commande part comme une course (service colis, ride = true).
// ============================================================================
(function () {
"use strict";
const $ = s => document.querySelector(s);
const T = {
  fr: {
    brand: "Taxi moto", newT: "Nouveau", hero: "Le taxi moto.", lang: "עברית", fromPh: "Votre position…", toPh: "Où allez-vous ?", gps: "Ma position", gpsWait: "On vous localise…",
    gpsNo: "Position introuvable : tapez votre adresse de départ.", name: "Prénom", phone: "Téléphone",
    wait: "{free} min d'attente offertes, puis {price} par {step}", minute: "minute", card: "Estimation du prix", pay: "Espèces ou Bit au pilote · 1 passager · casque fourni",
    go: "Commander", sending: "On envoie…", addStop: "+ Ajouter un arrêt", stopPh: "Arrêt en route (adresse)", errStop: "Choisissez l'adresse de l'arrêt dans la liste, ou retirez-le.",
    errAddr: "Choisissez l'adresse d'arrivée dans la liste.", errFrom: "Choisissez votre adresse de départ dans la liste.",
    errWho: "Indiquez votre prénom et votre numéro (10 chiffres).", errSend: "La commande n'est pas partie. Réessayez.",
    done: "C'est commandé !", doneS: "Dès qu'un pilote accepte, vous voyez dans combien de minutes la moto arrive.", track: "Suivre mon pilote",
    here: "Ma position actuelle", share: "📲 Envoyer le prix au client", copy: "🔗 Copier le lien", copied: "✅ Lien copié", moto: "Une moto libre à ≈ {min} min de vous", patron: "Espace patron : prix à envoyer au client", waHead: "🏍️ HOP! Taxi moto", waFrom: "Départ", waStop: "Arrêt", waTo: "Arrivée", waPrice: "Prix", waBook: "Réservez en 1 clic (tout est déjà rempli)", soon: "Bientôt sur HOP!", soonS: "Le taxi moto arrive très vite à Netanya.", test: "Page d'essai : pas encore visible des clients.", km: "{km} km"
  },
  he: {
    brand: "מונית אופנוע", newT: "חדש", hero: "מונית אופנוע.", lang: "Français", fromPh: "המיקום שלכם…", toPh: "לאן נוסעים?", gps: "המיקום שלי", gpsWait: "מאתרים אתכם…",
    gpsNo: "לא מצאנו את המיקום: כתבו את כתובת היציאה.", name: "שם פרטי", phone: "טלפון",
    wait: "{free} דק׳ המתנה חינם, ואז {price} לכל {step}", minute: "דקה", card: "הערכת מחיר", pay: "מזומן או ביט לנהג · נוסע אחד · קסדה כלולה",
    go: "להזמין", sending: "שולחים…", addStop: "+ להוסיף עצירה", stopPh: "עצירה בדרך (כתובת)", errStop: "בחרו את כתובת העצירה מהרשימה, או הסירו אותה.",
    errAddr: "בחרו את כתובת היעד מהרשימה.", errFrom: "בחרו את כתובת היציאה מהרשימה.",
    errWho: "כתבו שם פרטי ומספר טלפון (10 ספרות).", errSend: "ההזמנה לא נשלחה. נסו שוב.",
    done: "הוזמן!", doneS: "ברגע שנהג מאשר, תראו בעוד כמה דקות האופנוע מגיע.", track: "לעקוב אחרי הנהג",
    here: "המיקום הנוכחי שלי", share: "📲 לשלוח את המחיר ללקוח", copy: "🔗 להעתיק קישור", copied: "✅ הקישור הועתק", moto: "אופנוע פנוי במרחק ≈ {min} דק׳ מכם", patron: "אזור המנהל: מחיר לשליחה ללקוח", waHead: "🏍️ HOP! מונית אופנוע", waFrom: "יציאה", waStop: "עצירה", waTo: "יעד", waPrice: "מחיר", waBook: "הזמינו בלחיצה (הכול כבר מולא)", soon: "בקרוב ב־HOP!", soonS: "מונית האופנוע מגיעה בקרוב לנתניה.", test: "דף ניסיון: עוד לא גלוי ללקוחות.", km: "{km} ק״מ"
  }
};
const lg = () => (I18N.lang === "he" ? "he" : "fr");
const t = (k, v) => String(T[lg()][k] || k).replace(/\{(\w+)\}/g, (m, x) => (v && v[x] != null ? v[x] : m));
const esc = x => String(x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
// « HOP! » toujours isolé de gauche à droite (sinon « !HOP » en hébreu)
const put = (sel, s) => { $(sel).innerHTML = esc(s).replace(/HOP!/g, '<bdi dir="ltr">HOP!</bdi>'); };
const digits = v => { let d = String(v || "").replace(/\D/g, ""); if (d.startsWith("972")) d = "0" + d.slice(3); return d; };
const phoneOk = v => /^0(5\d{8}|7\d{8}|[2-489]\d{7})$/.test(digits(v));
const fmtPhone = v => { const d = digits(v); return /^0[57]\d{8}$/.test(d) ? `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}` : v; };
const f = $("#f");
const pt = { from: null, to: null };
const QS = new URLSearchParams(location.search);
// ?patron=1 : le patron calcule un prix et envoie le lien ; ?r=… : lien envoyé au client, trajet déjà rempli
const PATRON = QS.get("patron") === "1";
let ROUTE = null; try { ROUTE = QS.get("r") ? JSON.parse(QS.get("r")) : null; } catch (e) { ROUTE = null; }
const open = CONFIG.taxiMoto && (CONFIG.taxiMoto.ouvert || PATRON || !!ROUTE || /[?&]essai=1/.test(location.search));
// (patron, 30/12) taxi retiré : la page et les anciens liens ramènent à l'accueil
if (!(CONFIG.taxiMoto && CONFIG.taxiMoto.ouvert)) location.replace("index.html");
const stops = [];   // arrêts en route (option, 2 au plus) : { el, ac, p }
let quote = null, sending = false, whoShown = false, map = null, layer = null;

function texts() {
  $("#brand").innerHTML = `<bdi dir="ltr">HOP<i>!</i></bdi> ${esc(t("brand"))}`;
  put("#tNew", t("newT")); put("#tHero", t("hero")); put("#lang", t("lang")); put("#gps", t("gps")); put("#tName", t("name")); put("#tPhone", t("phone"));
  put("#tCard", t("card")); put("#tPay", t("pay")); put("#tDone", t("done")); put("#tDoneS", t("doneS")); put("#track", t("track"));
  put("#share", t("share")); put("#copy", t("copy")); put("#patronNote", t("patron"));
  put("#addStop", t("addStop")); stops.forEach(x => { x.input.placeholder = t("stopPh"); });
  put("#tSoon", t("soon")); put("#tSoonS", t("soonS")); put("#test", t("test"));
  f.from.placeholder = t("fromPh"); f.to.placeholder = t("toPh");
  document.title = lg() === "he" ? "HOP! מונית אופנוע" : "HOP! Taxi moto";
  render();
}
function err(k) { const m = $("#msg"); m.textContent = k ? t(k) : ""; m.classList.toggle("hidden", !k); }

// Le nom et le téléphone viennent du compte ou d'une commande précédente : on ne les redemande pas
function who() {
  const p = Store.getProfile() || {}, a = (Store.clientAccount && Store.clientAccount()) || {};
  return { name: String(f.name.value || p.contact_name || a.name || "").trim(), phone: String(f.phone.value || p.contact_phone || a.phone || "").trim() };
}
// Temps d'arrivée de la moto : le pilote libre le plus proche du départ (rien d'affiché s'il n'y en a pas : on ne promet pas)
let nearby = [];
async function loadNearby() { if (document.hidden) return; try { nearby = (await Store.couriersNearby()) || []; } catch (e) { nearby = []; } renderMoto(); }
function renderMoto() {
  const m = pt.from ? nearby.filter(c => c.free && c.lat != null).map(c => Pricing.etaMinutes({ lat: Number(c.lat), lon: Number(c.lon) }, pt.from)).sort((a, b) => a - b)[0] : null;
  $("#moto").classList.toggle("hidden", m == null || m > 45);
  if (m != null) $("#moto").textContent = t("moto").replace("{min}", m);
}
// Attente du passager : même règle que les livraisons (décision du patron, 22/12), lue dans les réglages en ligne
let waitSt = null;
function renderWait() {
  const w = waitSt, el = $("#tWait");
  el.classList.toggle("hidden", !quote || !w);
  if (!w) return;
  const n = Number(w.wait_step_min);
  el.textContent = t("wait").replace("{free}", w.wait_free_min).replace("{price}", `${Number(w.wait_step_price)} ₪`).replace("{step}", n === 1 ? t("minute") : `${n} ${lg() === "he" ? "דק׳" : "min"}`);
}
function render() {
  renderMoto();
  quote = pt.from && pt.to ? Pricing.taxiMotoPrice(CONFIG, pt.from, pt.to, stops.map(x => x.p)) : null;
  $("#addStop").classList.toggle("hidden", stops.length >= 2);
  $("#card").classList.toggle("hidden", !quote);
  renderWait();
  if (quote) $("#amount").textContent = `${quote.price} ₪`;
  const w0 = who();
  $("#who").classList.toggle("hidden", !!(w0.name && phoneOk(w0.phone)) && !whoShown);
  const btn = $("#go");
  btn.disabled = sending || !quote;
  if (PATRON) { $("#who").classList.add("hidden"); btn.classList.add("hidden"); $("#tools").classList.toggle("hidden", !quote); }
  btn.textContent = sending ? t("sending") : t("go");
  drawMap();
}

// --- La carte : départ (orange), arrivée (noir), le trajet entre les deux ---------------
function initMap() {
  if (!window.L || map) return;
  const c = Pricing.cityById(CONFIG, CONFIG.homeCity) || { lat: 32.3215, lon: 34.8532 };
  map = L.map("map", { zoomControl: false, attributionControl: true }).setView([c.lat, c.lon], 14);
  map.attributionControl.setPrefix(false);
  UI.mapTiles(map, false, true);
  layer = L.layerGroup().addTo(map);
  drawMap();
}
function drawMap() {
  const hero = $("#hero"); if (hero) hero.classList.toggle("off", !!(pt.to && map));
  if (!map) return;
  layer.clearLayers();
  const icon = cls => L.divIcon({ className: "", html: `<div class="pin ${cls}"></div>`, iconSize: [18, 18], iconAnchor: [9, 9] });
  const pts = [];
  if (pt.from) { L.marker([pt.from.lat, pt.from.lon], { icon: icon("from") }).addTo(layer); pts.push([pt.from.lat, pt.from.lon]); }
  stops.forEach(x => { if (x.p) { L.marker([x.p.lat, x.p.lon], { icon: icon("st") }).addTo(layer); pts.push([x.p.lat, x.p.lon]); } });
  if (pt.to) {
    L.marker([pt.to.lat, pt.to.lon], { icon: icon("to") }).addTo(layer); pts.push([pt.to.lat, pt.to.lon]);
    if (quote) L.marker([pt.to.lat, pt.to.lon], { icon: L.divIcon({ className: "", html: `<div class="eta">${esc(t("km", { km: String(quote.km).replace(".", lg() === "fr" ? "," : ".") }))}</div>`, iconSize: [80, 30], iconAnchor: [40, 46] }) }).addTo(layer);
  }
  if (pts.length >= 2 && pt.from && pt.to) {
    L.polyline(pts, { color: "#E8590C", weight: 5, opacity: .9 }).addTo(layer);
    map.fitBounds(pts, { paddingTopLeft: [50, 90], paddingBottomRight: [50, 70], maxZoom: 16 });
  } else if (pts.length) map.setView(pts[0], 15);
}

// (numéro tapé mais absent de la carte : gardé, le pilote en a besoin)
const label = p => [p.brand, p.street && p.typedNo && !p.housenumber ? `${p.street} ${p.typedNo}` : p.street, p.city].filter(Boolean).filter((x, i, l) => l.indexOf(x) === i).join(", ");
const point = p => ({ lat: p.lat, lon: p.lon, label: label(p), city: p.cityId || Places.matchCity(p.city) || null, exact: !!p.exact, brand: p.brand || null });
let acFrom, acTo;
// Les villes (« Kfar Yona », « Tel Aviv », « Merkaz »…) : proposées en premier, au centre-ville
const norm = s => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’\-]/g, " ").replace(/\s+/g, " ").trim();
const CENTRE = { fr: "centre-ville", he: "מרכז העיר" };
function cityItem(which, c) {
  const name = c[lg()] || c.fr;
  return { quick: true, icon: "📍", title: `${name} · ${CENTRE[lg()]}`, sub: lg() === "he" ? c.fr : c.he,
    apply: () => {
      setPt(which, { lat: c.lat, lon: c.lon, label: `${c.he} (${CENTRE.he})`, city: c.id, exact: false });
      acOf(which).setPicked(`${name} · ${CENTRE[lg()]}`); err(""); render(); if (document.activeElement) document.activeElement.blur();
    } };
}
function citySuggest(which, q) {
  const n = norm(q).replace(/^(merkaz|centre|center|מרכז)\s*/, "");
  const all = CONFIG.cities.filter(c => c.lat != null);
  if (!n) return /^(merkaz|centre|center|מרכז)/.test(norm(q)) ? [cityItem(which, all[0])] : [];
  const hit = names => c => names(c).some(x => norm(x).startsWith(n) || norm(x).includes(" " + n));
  let found = all.filter(hit(c => [c.fr, c.he]));
  if (!found.length) found = all.filter(hit(c => c.aliases || []));
  return found.slice(0, 3).map(c => cityItem(which, c));
}
const acOf = w => (w === "from" ? acFrom : w === "to" ? acTo : w.ac);
function setPt(w, v) { if (typeof w === "string") pt[w] = v; else w.p = v; }
// « + Ajouter un arrêt » : une ligne d'adresse de plus entre le départ et l'arrivée
function addStop(pre) {
  if (stops.length >= 2) return;
  if (pre && pre.type) pre = null;   // (clic sur le bouton)
  const row = document.createElement("div");
  row.className = "row stop";
  row.innerHTML = `<span class="ico"><s class="st"></s></span><label><input /></label><button type="button" class="x" aria-label="Effacer">✕</button><button type="button" class="rm" aria-label="×">✕</button>`;
  $("#stops").appendChild(row);
  const x = { el: row, input: row.querySelector("input"), p: null };
  x.input.placeholder = t("stopPh");
  x.ac = Places.attach(x.input, acOpts(x));
  row.querySelector(".rm").addEventListener("click", () => { stops.splice(stops.indexOf(x), 1); row.remove(); render(); });
  stops.push(x);
  if (pre) { x.p = pre; x.ac.setPicked(pre.show || pre.label); } else x.input.focus();
  render();
}
const QUICK = ["netanya", "tel-aviv", "herzliya", "kfar-yona", "raanana"];
const acOpts = which => ({
  lang: () => I18N.lang,
  texts: () => ({ none: lg() === "he" ? "לא נמצאה כתובת" : "Aucune adresse trouvée", down: lg() === "he" ? "אין חיבור כרגע, נסו שוב" : "Pas de connexion, réessayez" }),
  onPick: p => { const q = point(p); setPt(which, q); setTimeout(() => acOf(which).setPicked(q.label), 0); err(""); render(); if (which === "from" && !pt.to) f.to.focus(); else document.activeElement.blur(); },
  onClear: () => { setPt(which, null); render(); },
  suggest: q => citySuggest(which, q),
  quick: () => (which === "to" ? QUICK.map(id => CONFIG.cities.find(c => c.id === id)).filter(c => c && c.lat != null).map(c => cityItem(which, c)) : [])
});

// Départ : la position du téléphone, transformée en adresse (le pilote vient là)
function locate() {
  if (!navigator.geolocation) return err("gpsNo");
  f.from.value = ""; f.from.placeholder = t("gpsWait");
  navigator.geolocation.getCurrentPosition(pos => {
    const c = { lat: pos.coords.latitude, lon: pos.coords.longitude };
    // Tout de suite « Ma position » (le pilote a le point GPS exact) ; l'adresse s'écrit dès qu'on la trouve
    pt.from = { lat: c.lat, lon: c.lon, label: t("here"), city: null, exact: true, gps: true };
    if (acFrom) acFrom.setPicked(t("here")); else f.from.value = t("here");
    f.from.placeholder = t("fromPh"); render();
    const nearCity = CONFIG.cities.filter(x => x.lat != null).sort((a, b) => Pricing.haversineKm(c, a) - Pricing.haversineKm(c, b))[0];
    if (nearCity) pt.from.city = nearCity.id;
    Places.reverse(c.lat, c.lon, I18N.lang, pos.coords.accuracy).then(list => {
      const r = (list || [])[0];
      if (!r || !pt.from || !pt.from.gps || pt.from.lat !== c.lat) return;
      const street = [r.streetName, r.housenumber].filter(Boolean).join(" ") || r.street || r.brand || "";
      if (!street) return;
      pt.from.label = [street, r.city].filter(Boolean).join(", ");
      pt.from.city = r.cityId || Places.matchCity(r.city) || pt.from.city;
      if (acFrom) acFrom.setPicked(pt.from.label);
    }).catch(() => {});
  }, () => { f.from.placeholder = t("fromPh"); err("gpsNo"); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 });
}

async function send(e) {
  e.preventDefault();
  if (sending) return;
  if (!pt.from) return err("errFrom");
  if (!pt.to) return err("errAddr");
  const bad = stops.find(x => !x.p);
  if (bad) { bad.input.focus(); return err("errStop"); }
  const w = who();
  if (!w.name || !phoneOk(w.phone)) { whoShown = true; $("#who").classList.remove("hidden"); (w.name ? f.phone : f.name).focus(); return err("errWho"); }
  sending = true; err(""); render();
  const home = CONFIG.homeCity, ph = fmtPhone(w.phone);
  const order = {
    lang: I18N.lang, service: "colis", ride: true, urgency: "asap", pickup_at: new Date().toISOString(), size: "petit",
    from_city: pt.from.city || home, to_city: pt.to.city || home,
    pickup_address: pt.from.label === t("here") ? `📍 GPS ${pt.from.lat.toFixed(5)}, ${pt.from.lon.toFixed(5)}` : pt.from.label, pickup_lat: pt.from.lat, pickup_lon: pt.from.lon, pickup_exact: pt.from.exact, pickup_place: pt.from.brand || null,
    dropoff_address: pt.to.label, dropoff_lat: pt.to.lat, dropoff_lon: pt.to.lon, dropoff_exact: pt.to.exact, dropoff_place: pt.to.brand || null,
    extra_stops: stops.length, stops: stops.length ? stops.map(x => ({ address: x.p.label, city: x.p.city || null, lat: x.p.lat, lon: x.p.lon, todo: "passer", note: null, on_way: true })) : null,
    distance_km: quote.km, price: quote.price, discount: 0, payment_method: "cash", payer: "moi",
    contact_name: w.name, contact_phone: ph, dropoff_contact: w.name, dropoff_phone: ph, pickup_contact: w.name, pickup_phone: ph,
    notes: "🏍️ TAXI MOTO · 1 passager à transporter : prendre le 2ᵉ casque\n🏍️ מונית אופנוע · נוסע אחד: לקחת קסדה שנייה" + (stops.length ? `\n📌 ${stops.length} arrêt(s) en route demandé(s) par le passager` : "")
  };
  try {
    const saved = await Store.createOrder(order);
    try { Store.saveProfile(Object.assign({}, Store.getProfile(), { contact_name: w.name, contact_phone: ph })); } catch (e2) { /* ignore */ }
    if (UI.track) UI.track("order_sent", { order_ref: saved.ref, amount: quote.price, shop_code: "TAXIMOTO" });
    f.classList.add("hidden");
    $("#track").href = UI.trackUrl(saved);
    $("#done").classList.remove("hidden");
  } catch (e2) {
    sending = false; render(); err("errSend");
  }
}

// --- Lien avec le trajet déjà rempli (envoyé par le patron) ------------------------------
const pack = (p, input) => p && [Math.round(p.lat * 1e5) / 1e5, Math.round(p.lon * 1e5) / 1e5, p.label === t("here") || / \(מרכז העיר\)$/.test(p.label) ? "" : p.label, input.value || "", p.city || ""];
const unpack = a => {
  if (!Array.isArray(a) || a.length < 2 || !isFinite(a[0]) || !isFinite(a[1])) return null;
  const c = !a[2] && a[4] ? CONFIG.cities.find(x => x.id === a[4]) : null;   // centre-ville : l'adresse se refait toute seule
  return { lat: +a[0], lon: +a[1], label: String(a[2] || (c ? `${c.he} (${CENTRE.he})` : a[3]) || ""), show: String(a[3] || a[2] || ""), city: a[4] || null, exact: !c };
};
function routeLink() {
  const r = { f: pack(pt.from, f.from), t: pack(pt.to, f.to), s: stops.filter(x => x.p).map(x => pack(x.p, x.input)) };
  if (!r.s.length) delete r.s;
  return `${location.origin}${location.pathname}?r=${encodeURIComponent(JSON.stringify(r))}&lang=${lg()}`;
}
function routeText() {
  const lines = [t("waHead"), `${t("waFrom")} : ${f.from.value}`];
  stops.forEach(x => { if (x.p) lines.push(`${t("waStop")} : ${x.input.value}`); });
  lines.push(`${t("waTo")} : ${f.to.value}`, `${t("waPrice")} : ${quote.price} ₪`, "", `${t("waBook")} :`, routeLink());
  return lines.join("\n");
}
function prefill() {
  const a = unpack(ROUTE.f), b = unpack(ROUTE.t);
  if (a) { pt.from = a; acFrom.setPicked(a.show); }
  if (b) { pt.to = b; acTo.setPicked(b.show); }
  (Array.isArray(ROUTE.s) ? ROUTE.s : []).map(unpack).filter(Boolean).slice(0, 2).forEach(addStop);
  render();
}

function init() {
  const q = new URLSearchParams(location.search).get("lang");
  if (q === "he" || q === "fr") I18N.setLang(q); else I18N.apply();
  $("#lang").addEventListener("click", () => { I18N.setLang(lg() === "he" ? "fr" : "he"); texts(); });
  try { initMap(); } catch (e) { console.warn("carte", e); /* carte indisponible : la commande marche quand même */ }
  if (!open) { f.classList.add("hidden"); $("#soon").classList.remove("hidden"); texts(); return; }
  if (!CONFIG.taxiMoto.ouvert && !ROUTE && !PATRON) $("#test").classList.remove("hidden");
  if (PATRON) $("#patronNote").classList.remove("hidden");
  acFrom = Places.attach(f.from, acOpts("from"));
  acTo = Places.attach(f.to, acOpts("to"));
  $("#gps").addEventListener("click", locate);
  $("#addStop").addEventListener("click", () => addStop());
  $("#share").addEventListener("click", () => { if (!quote) return; const u = UI.waPersonal("", routeText()); if (u.startsWith("intent:")) location.href = u; else window.open(u, "_blank"); });
  $("#copy").addEventListener("click", () => {
    if (!quote) return;
    const done = () => { const c = $("#copy"); c.textContent = t("copied"); setTimeout(() => { c.textContent = t("copy"); }, 2000); };
    if (navigator.clipboard) navigator.clipboard.writeText(routeText()).then(done, done); else done();
  });
  // Champ d'adresse actif : lui seul à l'écran avec sa liste ; ✕ efface, la flèche du haut referme
  const isAddr = el => el && el.matches && el.matches(".row input");
  document.addEventListener("focusin", e => {
    if (!isAddr(e.target)) return;
    document.querySelectorAll(".row.on").forEach(r => r.classList.remove("on"));
    e.target.closest(".row").classList.add("on"); document.body.classList.add("typing"); scrollTo(0, 0);
  });
  const shut = () => { if (isAddr(document.activeElement)) return; document.querySelectorAll(".row.on").forEach(r => r.classList.remove("on")); if (document.body.classList.contains("typing")) { document.body.classList.remove("typing"); if (map) setTimeout(() => { map.invalidateSize(); drawMap(); }, 60); } };
  document.addEventListener("focusout", () => setTimeout(shut, 160));
  f.addEventListener("mousedown", e => { if (e.target.closest(".x")) e.preventDefault(); });   // (garder le clavier)
  f.addEventListener("click", e => {
    const x = e.target.closest(".x"); if (!x) return;
    const i = x.closest(".row").querySelector("input");
    if (!i.value) return i.blur();
    i.value = ""; i.dispatchEvent(new Event("input", { bubbles: true })); i.focus();
  });
  document.querySelector(".fab.back").addEventListener("click", e => { if (document.body.classList.contains("typing")) { e.preventDefault(); document.activeElement.blur(); } });
  Store.getSettings().then(s => { if (s && s.wait_step_price != null) { waitSt = s; renderWait(); } }).catch(() => {});
  loadNearby(); setInterval(loadNearby, 45000);
  f.addEventListener("submit", send);
  ["name", "phone"].forEach(k => f[k].addEventListener("input", render));
  texts();
  if (ROUTE) prefill(); else if (!PATRON) locate();
  if (UI.track) UI.track("taxi_open");
}
init();
})();
