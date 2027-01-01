// ============================================================================
// Page client : accueil, exemples, offres, commande avec prix en direct,
// codes promo / parrainage / fidélité, suivi des courses.
// ============================================================================

(function () {
"use strict";

// Icônes dessinées (le design épuré retire les émojis : 🤍 et ✏️ laissaient un rond blanc vide, patron 26/11)
const HEART_IC = `<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M12 20.5s-7.5-4.6-7.5-10.1A4.4 4.4 0 0 1 12 7.6a4.4 4.4 0 0 1 7.5 2.8c0 5.5-7.5 10.1-7.5 10.1z" fill="var(--fav-fill,none)" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;
// Fiche d'un vêtement / textile (Max Stock, patron 26/11 : « au minimum les compositions des tissus ») : bloc « Matière »
const isMatTxt = d => /Composition exacte|Matière :|הרכב המדויק|חומר:/.test(String(d || ""));
const PEN_IC = `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM14 6l4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/></svg>`;
const $ = s => document.querySelector(s);
// Paramètres de l'adresse au lancement (l'adresse est nettoyée ensuite : ?cart=1 de la notification « panier » s'y perdait)
const BOOT_Q = new URLSearchParams(location.search);
const t = I18N.t;
const form = $("#orderForm");
const P = CONFIG.pricing;
const PROMOS = CONFIG.promos;
const OTHER = "__other";
// Commande en 3 petits écrans (1. quoi et où · 2. précisions · 3. vous et le paiement)
const wiz = { on: !!(form && form.querySelector("[data-wiz]")), step: 1, n: 2, probe: false, lastTarget: null, toast: null };
const state = { pharma: {}, pharmaCat: "", shop: null, pro: null, promo: null, promoMsg: "", fromPoint: null, toPoint: null, mine: [], settings: { accepting: true }, pick: { from: null, to: null }, stops: [] };
const ac = {};

// --- Écrans : l'accueil ne garde que l'essentiel ; la commande, « Mes courses » et « Tout savoir »
// (tarifs, autres distances, idées, offres, FAQ) s'ouvrent à part, au moment voulu ---------------
const VIEW_OF = { accueil: "home", commander: "order", "mes-courses": "mine" };
const VIEW_HASH = { order: "commander", mine: "mes-courses", infos: "infos" };
const viewOf = el => { const sec = el && el.closest && el.closest("body > section"); return sec ? VIEW_OF[sec.id] || "infos" : null; };
// (22/11) Dans un commerce, tant qu'on choisit les articles : le nom du magasin en titre (pas « Ma commande »)
const shopTitle = () => { try { return state.shop && wiz.step === 1 && !ckOn() ? mgShort(state.shop.name) : ""; } catch (e) { return ""; } };
const viewTitle = () => { $("#viewTitle").textContent = { order: shopTitle() || t("ordTitle"), mine: t("navMine"), infos: t("infosTitle") }[document.body.dataset.view] || ""; };
// Retour du téléphone : chaque écran retrouve l'endroit où on l'avait laissé (pas de retour en haut, rien de perdu)
const scrollMem = {};
try { history.scrollRestoration = "manual"; } catch (e) { /* vieux navigateur */ }
// (patron, 11/12 : 4 clients ont commencé une commande et sont partis sans rien envoyer, sans savoir où ils s'arrêtaient)
// En quittant « Ma commande » sans l'envoyer (autre écran ou appli fermée), on note où on en était, sans aucune donnée perso :
// « s1 achat D a t L » = écran 1, service, Départ / Arrivée / Téléphone / Liste ou pN articles (majuscule = rempli)
let orderSentNow = false;
function orderSnap() {
  const f = n => { const el = form.elements[n]; return !!(el && !el.length && String(el.value || "").trim()); };
  const items = Object.values(state.cart || {}).reduce((a, q) => a + (Number(q) || 0), 0);
  return ["s" + (wiz.on ? wiz.step : 0), val("service") || "?", f("pickup_address") ? "D" : "d", f("dropoff_address") ? "A" : "a", f("phone") ? "T" : "t",
    items ? "p" + items : ["shopping_list", "what_item", "shop_order", "description"].some(f) ? "L" : "l"].join(" ").slice(0, 40);
}
function orderLeave() {
  try {
    if (orderSentNow || !UI.track || sessionStorage.getItem("hop.left")) return;
    sessionStorage.setItem("hop.left", "1");
    UI.track("order_leave", { page: orderSnap(), shop_code: state.shop ? state.shop.code : null });
  } catch (e) { /* jamais bloquant */ }
}
document.addEventListener("visibilitychange", () => { if (document.hidden && document.body.dataset.view === "order") orderLeave(); });
function setView(v, push) {
  if (!v || document.body.dataset.view === v) return false;
  if (document.body.dataset.view) scrollMem[document.body.dataset.view] = window.scrollY;
  if (v !== "order" && document.body.dataset.view === "order") orderLeave();
  document.body.dataset.view = v;
  viewTitle();
  try { d6ShopColor(); } catch (e) { /* design 5 */ }
  if (v === "home") { try { d6Resume(); } catch (e) { /* ignore */ } }
  // Analytique : la commande ouverte (une fois par visite)
  if (v === "order") setTimeout(fillKnown, 0);
  if (v === "order") setTimeout(() => { try { shopListAuto(); } catch (e) { /* jamais bloquant */ } }, 50);
  if (v === "order") { let s = null; try { s = sessionStorage.getItem("hop.started"); sessionStorage.setItem("hop.started", "1"); } catch (e) { /* ignore */ } if (!s) UI.track("order_start"); }
  if (push) { history.pushState(null, "", v === "home" ? location.pathname : "#" + VIEW_HASH[v]); here = location.href; }
  window.scrollTo(0, 0);
  // (retour en arrière : on redescend là où on était, une fois l'écran dessiné)
  const back = !push && scrollMem[v];
  if (back) requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, back)));
  // La carte de l'accueil était cachée : elle reprend sa vraie taille (sinon des bandes restent vides)
  if (v === "home") requestAnimationFrame(() => { if (home.map) home.map.invalidateSize(); try { ensureDefaultTo(); } catch (e) { /* ignore */ } if (!push) try { magicBack(); } catch (e) { /* pas encore prêt */ } });
  if (v === "order") requestAnimationFrame(() => { if (wiz.on) wizLabels(); });
  return true;
}
// Un champ de l'adresse repliée en fiche doit être corrigé (erreur à l'envoi) : les champs reviennent
const nativeFocus = HTMLElement.prototype.focus;
HTMLElement.prototype.focus = function (o) {
  // Vérification d'un écran (« Continuer ») : on note seulement le champ à corriger, sans y aller
  // Adresse enregistrée sans code d'entrée : on le demande dans sa fiche résumée, sans rouvrir toute l'adresse
  const door = /^dropoff_(floor|apt|code)$/.exec(this.name || "");
  const sumCode = door && form.classList.contains("to-saved") ? $(`#toSum [data-sum-${door[1]}]`) : null;
  if (wiz.probe && form.contains(this)) { wiz.lastTarget = sumCode || this; return; }
  if (sumCode) { if (wiz.on) wizReveal(sumCode); sumCode.closest(".sum-code").classList.add("need"); return nativeFocus.call(sumCode, o); }
  if (wiz.on && form.contains(this)) wizReveal(this);
  if (this.closest && this.closest(".drop-addr") && form.classList.contains("to-saved")) { state.toOpen = true; renderToSum(); }
  if (form.contains(this)) needLast = { el: this, at: Date.now() };
  return nativeFocus.call(this, o);
};
// ===== Une case obligatoire manque (patron, 15/11 : « que ça remonte à l'endroit, le client est perdu ») =====
// L'écran défile jusqu'à la case, elle est entourée en orange et clignote quelques secondes (cases à cocher comprises)
let needLast = null;
function hopFlag(el) {
  if (!el || !el.getClientRects) return;
  let box = el.closest && el.closest("label.check, .check, .f, .sum-code, .sd-kind, .adult-box, [data-kind], .ch-chips, .soft-box") || el;
  if (!box.getClientRects().length) box = el;
  if (!box.getClientRects().length) { const v = el.closest && [...document.querySelectorAll("fieldset, .card")].find(x => x.contains(el) && x.getClientRects().length); if (!v) return; box = v; }
  const bar = document.querySelector(".topbar"), wb = $("#wizBar"), off = ((bar && bar.offsetHeight) || 0) + ((wb && wb.getClientRects().length && getComputedStyle(wb).position === "sticky") ? wb.offsetHeight : 0);
  const r = box.getBoundingClientRect(), y = r.top + window.scrollY - off - Math.max(16, (window.innerHeight - off - r.height) / 3);
  window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  document.querySelectorAll(".hop-need").forEach(x => x.classList.remove("hop-need"));
  void box.offsetWidth; box.classList.add("hop-need");
  clearTimeout(hopFlag.t); hopFlag.t = setTimeout(() => box.classList.remove("hop-need"), 6000);
  // (une case à cocher : la toucher n'importe où dans son cadre la coche)
  const inp = el.matches && el.matches("input[type=text], input[type=tel], input:not([type]), textarea") ? el : null;
  if (inp) setTimeout(() => { try { nativeFocus.call(inp, { preventScroll: true }); } catch (e) { /* ignore */ } }, 450);
}
// (le client corrige : le cadre orange ET le message rouge s'effacent tout de suite, plus de vieux message qui traîne)
const hopFixed = e => { const b = e.target.closest && e.target.closest(".hop-need"); if (!b) return; b.classList.remove("hop-need"); if (b.id === "rulesOkBox") $("#rulesErr").classList.add("hidden"); try { wizShowErr(""); $("#formError").classList.add("hidden"); } catch (x) { /* ignore */ } };
document.addEventListener("input", hopFixed, true);
document.addEventListener("change", hopFixed, true);
document.addEventListener("click", e => { if (e.target.closest && e.target.closest(".hop-need [data-sum-kind], .hop-need .ch-chip, .hop-need button")) hopFixed(e); }, true);
// Tout ce qui « fait défiler jusqu'à » une partie de la page ouvre d'abord le bon écran
const nativeScrollIntoView = Element.prototype.scrollIntoView;
Element.prototype.scrollIntoView = function (o) {
  if (wiz.probe && form.contains(this)) { wiz.lastTarget = this; return; }
  if (wiz.on && form.contains(this)) wizReveal(this);
  if (form.contains(this)) needLast = { el: this, at: Date.now() };
  setView(viewOf(this), true); return nativeScrollIntoView.call(this, o);
};
function routeHash() {
  if (document.documentElement.classList.contains("vit")) {
    const ch = document.getElementById("accueil"), c = location.hash === "#course";
    if (ch && ch.classList.contains("course") !== c) {
      ch.classList.toggle("course", c);
      if (!c) {
        ch.classList.remove("when-open"); try { setMapOpen(false); } catch (e) { /* accueil pas encore prêt */ }
        // Retour de la carte : la vitrine reprend là où on l'avait laissée
        const y = typeof state !== "undefined" && state.vitY;
        if (y && document.body.dataset.view === "home") requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y)));
      }
    }
  }
  const el = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
  setView(el ? viewOf(el) || "home" : "home");
  if (el && !/^(accueil|commander|mes-courses|infos)$/.test(el.id)) requestAnimationFrame(() => nativeScrollIntoView.call(el, { block: "start" }));
}
// Bouton retour du téléphone : il ferme d'abord la fenêtre ouverte (vérification des adresses, panier,
// fiche article…) et on reste sur le même écran, au lieu de changer de page sous la fenêtre
let here = location.href;
const MODAL_CLOSE = { checkModal: "#checkBack", itemSheet: "#itemClose", cartSheet: "#cartClose", ensModal: "#ensClose", buyInfo: "#biClose",
  noticeModal: "#noticeClose", addrSheet: "#asClose", dropSheet: "#dsClose", rulesModal: "#rulesClose", reqModal: "#reqClose", doneModal: "#doneClose" };
function closeTopModal() {
  const open = [...document.querySelectorAll("body > .modal:not(.hidden)")].pop();
  if (!open) return false;
  const btn = MODAL_CLOSE[open.id] && document.querySelector(MODAL_CLOSE[open.id]);
  if (btn) btn.click(); else open.classList.add("hidden");
  return true;
}
function onBack() {
  const popped = location.href;
  // (si la fenêtre emmène ailleurs en se fermant, comme « Voir mes courses », on la laisse faire)
  if (closeTopModal()) { if (location.href === popped && popped !== here) history.pushState(null, "", here); return; }
  if (paIsOpen()) { closePromosAll(true); return; }
  routeHash();
  // Commande en 3 écrans : le retour revient à l'écran d'avant (pas à l'accueil)
  if (wiz.on && location.hash === "#commander") {
    const n = (history.state && history.state.wiz) || 1, y = history.state && history.state.y;
    if (n !== wiz.step) { wizGo(n, y != null, true); if (y != null) requestAnimationFrame(() => requestAnimationFrame(() => window.scrollTo(0, y))); }
  }
}
window.addEventListener("hashchange", () => { if (location.href !== here) routeHash(); here = location.href; });
window.addEventListener("popstate", () => { onBack(); here = location.href; });
routeHash();

// Nouveau design (html.d2) : icônes 3D du kit (img/k2), même cadre pour toutes les catégories
const D2 = document.documentElement.classList.contains("d2");
// Accueil vitrine (demande du patron du 06/11/2026) : adresse et heure en haut, recherche, rubriques en grandes vignettes
// colorées, bandeaux qui défilent (commerces à la une + rayons), commerces ; la carte ne s'ouvre que pour une course libre
const VIT = document.documentElement.classList.contains("vit");
function vitOn() { const ch = document.getElementById("accueil"); return VIT && !!ch && !ch.classList.contains("course"); }
// Petit scooter décoratif du bouton Commander (le libellé reste le vrai texte traduit)
const SCOOT_SVG = `<svg class="k2-scoot" viewBox="1 2 35 20" overflow="visible" aria-hidden="true" focusable="false"><path fill="currentColor" d="M20 3h4.2c.6 0 1 .3 1.2.8l2.4 6.4a5.5 5.5 0 1 1-2.2 1l-.7-1.8-4.3 6.1a1 1 0 0 1-.8.4h-6.9a5.5 5.5 0 1 1-10.6-2.6A3 3 0 0 1 4.8 10H15l3.6-4H20V5h-1V3zM6.8 15.5a2.6 2.6 0 1 0 5.1.6zM26.3 13a2.6 2.6 0 1 0 1.2-.2l.9 2.3-1.9.7zM9 4h5a1 1 0 0 1 0 2H9a1 1 0 0 1 0-2z"/></svg>`;
const K2_BG = { pharm: ["#013335", "#027363"], tabac: ["#28071E", "#531A3E"], bakery: ["#411C05", "#B35D1B"], shop: ["#081F39", "#0E2847"], baby: ["#021D3E", "#0F365C"],
  pets: ["#013936", "#106D61"], home: ["#051932", "#0D2D4F"], gift: ["#2E071E", "#45112F"] };
const K2_FOND = { pharm: "pharmacie", tabac: "cigarettes-alcool", bakery: "boulangerie", shop: "courses", baby: "bebe-enfants", pets: "animaux", home: "maison-depannage", gift: "fleurs-cadeaux" };
const K2_ICON = { ta: 1,  pharm: 1, tabac: 1, bakery: 1, shop: 1, baby: 1, pets: 1, home: 1, gift: 1, pressing: 1, poste: 1, resto: 1, docs: 1, yad2: 1, keys: 1, mezouza: 1 };
const k2Icon = (id, e) => `<span class="k2-ic${e ? " k2-e" : ""}"><img src="img/k2/${e ? "e" : "i"}-${id}.webp" alt="" loading="lazy" decoding="async" /></span>`;
// Exemples cliquables : ils pré-remplissent le formulaire
const EXAMPLES = [
  // Nouveautés en tête : boulangeries (petit-déjeuner) et pressing
  // Boulangerie : on achète pour le client, comme la pharmacie ou la makolet (même prix)
  { id: "bakery", icon: "🥐", set: { service: "achat" } },
  // Récupération de mezouzot (patron, 15/11) : une course normale (dès 25 ₪ en ville), on sait tout de suite quoi récupérer ;
  // l'aller-retour chez le sofer reste possible (case « aller-retour »)
  { id: "mezouza", icon: "📜", set: { service: "colis" } },
  { id: "pressing", icon: "👔", set: { service: "colis" } },
  { id: "poste", icon: "📮", set: { service: "retrait", place_kind: "poste" } },
  // Pharmacie : « Acheter pour moi » ; la commande s'écrit dans le message au livreur (pas encore de catalogue)
  { id: "pharm", icon: "💊", set: { service: "achat" } },
  // Cigarettes & alcool : « Acheter pour moi » (18 ans et plus), produits à cocher
  { id: "tabac", icon: "🍾", set: { service: "achat" } },
  // Nouvelles rubriques à cocher : bébé & enfants, animaux, maison & dépannage (fleurs & cadeaux plus bas)
  { id: "baby", icon: "👶", set: { service: "achat" } },
  { id: "pets", icon: "🐾", set: { service: "achat" } },
  { id: "home", icon: "🔌", set: { service: "achat" } },
  { id: "resto", icon: "🍔", set: { service: "repas", urgency: "express" } },
  { id: "docs",  icon: "📄", set: { service: "colis" } },
  { id: "yad2",  icon: "🛋️", set: { service: "colis", size: "moyen" } },
  { id: "keys",  icon: "🔑", set: { service: "colis", urgency: "express" } },
  { id: "shop",  icon: "🛒", set: { service: "achat" } },
  // Fleurs & cadeaux : on achète pour le client (rayon à cocher), livré à l'heure choisie
  { id: "gift",  icon: "💐", set: { service: "achat", urgency: "programmee" } },
  { id: "ta",    icon: "🏙️", set: { service: "colis", from_city: CONFIG.homeCity, to_city: "raanana" } }
];

function val(name) { const el = form.elements[name]; return el ? el.value : ""; }
function money(n) { return UI.money(n); }
function cityLabel(id) { return CONFIG.cities.some(c => c.id === id) ? I18N.cityName(id) : id; }

// --- Listes de villes ---------------------------------------------------------
function fillCitySelects() {
  document.querySelectorAll(".city-select").forEach(sel => {
    const current = sel.value;
    // Villes des zones pas encore ouvertes : visibles mais « bientôt »
    const opts = CONFIG.cities.map(c => UI.cityActive(c.id) ? `<option value="${c.id}">${UI.esc(c[I18N.lang])}</option>`
      : `<option value="${c.id}" disabled>${UI.esc(c[I18N.lang])} · ${UI.esc(t("soon"))}</option>`);
    if (sel.classList.contains("with-other")) opts.push(`<option value="${OTHER}">${UI.esc(t("otherCity"))}</option>`);
    sel.innerHTML = opts.join("");
    sel.value = current || CONFIG.homeCity;
  });
}

// --- Sections d'accueil ----------------------------------------------------------
function renderStatic() {
  $("#brandName").innerHTML = UI.wordmark();
  $("#footerName").textContent = I18N.businessName();
  document.title = `${I18N.businessName()} · ${t("orderTitle")}`;
  $("#perkWelcome").textContent = PROMOS.welcomeOn === false ? "" : t("perkWelcome", { price: money(welcomePrice()) });
  $("#perkWelcome").classList.toggle("hidden", PROMOS.welcomeOn === false);
  const avail = state.settings.accepting;
  // Accueil vitrine : la pastille « Commandez maintenant, on vous livre dès l'ouverture » suffit (pas de doublon),
  // sauf si le patron a écrit son propre message de fermeture
  $("#availBanner").classList.toggle("hidden", avail || (vitOn() && !(state.settings.message || "").trim()));
  $("#availText").textContent = (state.settings.message || "").trim() || t(dayTake() ? "dayTake" : "closedBanner");
  renderOpenBadge();
  $("#expressSmall").textContent = `${t("w_express_d")} · +${money(P.express)}`;
  renderWhenHints();
  $("#bitSmall").textContent = t("pay_bit_d", { phone: CONFIG.bitPhone });
  $("#footerContact").innerHTML = `<a href="#" data-support="1">💬 ${UI.esc(t("chatFab"))}</a>`;

  const home = CONFIG.homeCity;
  $("#examples").innerHTML = EXAMPLES.map(ex => {
    const q = Pricing.computeQuote({
      fromCity: ex.set.from_city || home, toCity: ex.set.to_city || home,
      service: ex.set.service, urgency: ex.set.urgency, size: ex.set.size || "petit", roundTrip: ex.set.round_trip, purchaseKind: ex.id
    }, CONFIG);
    return `<button type="button" class="example" data-ex="${ex.id}">
      <span class="ex-ico">${ex.icon}</span>
      <b>${UI.esc(t("ex_" + ex.id + "_t"))}</b>
      <small>${UI.esc(t("ex_" + ex.id + "_d"))}</small>
      <span class="ex-price">${UI.esc(t("from"))} ${money(q.total)}</span>
    </button>`;
  }).join("");

  const proPrice = b => b.pro ? `${money(CONFIG.pro.monthly)} / ${I18N.lang === "he" ? "חודש" : "mois"}` : typeof b.price === "object" ? b.price[I18N.lang] || b.price.fr : b.price;
  const pro = PROMOS.business.filter(b => !b.carnet || CONFIG.partners.carnet.offered).map(b => `<li><span>${UI.esc(b[I18N.lang] || b.fr)}</span><b>${UI.esc(proPrice(b))}</b></li>`).join("");
  $("#offers").innerHTML = `
    ${PROMOS.welcomeOn === false ? "" : `<div class="card offer hot"><div class="ico">🎁</div><h3>${UI.esc(t("offWelcome_t", { price: money(welcomePrice()) }))}</h3><p>${UI.esc(t("offWelcome_d", { amount: money(PROMOS.codes.BIENVENUE.amount) }))}</p></div>`}
    <div class="card offer"><div class="ico">🤝</div><h3>${t("offRef_t")}</h3><p>${UI.esc(t("offRef_d", { amount: money(PROMOS.referral.amount) }))}</p></div>
    ${PROMOS.loyalty.on ? `<div class="card offer"><div class="ico">⭐</div><h3>${t("offLoyal_t")}</h3><p>${UI.esc(t("offLoyal_d", { every: PROMOS.loyalty.every, max: money(PROMOS.loyalty.max) }))}</p></div>` : ""}
    <div class="card offer"><div class="ico">🏢</div><h3>${t("offPro_t")}</h3><ul class="pro-list">${pro}</ul>
      <button type="button" class="btn btn-sm btn-primary" style="margin-top:10px" data-devis="tournee">${t("offPro_cta")}</button></div>`;

  // Zones ouvertes d'abord (par prix), puis les villes « bientôt »
  const rows = CONFIG.cities.map(c => ({ c, price: Pricing.cityToCity(CONFIG, home, c.id), open: UI.cityActive(c.id) }))
    .sort((a, b) => (b.open - a.open) || (a.price - b.price));
  $("#priceGrid").innerHTML = rows.map(r => `<div class="pg-row"><span>${r.c.id === home
    ? UI.esc(t("within", { city: I18N.cityName(home) }))
    : `${UI.esc(I18N.cityName(home))} ⇄ ${UI.esc(r.c[I18N.lang])}`}</span><b>${!UI.cityActive(r.c.id) ? `<small class="muted">${UI.esc(t("soon"))}</small>` : money(r.price)}${Pricing.carPrice(CONFIG, home, r.c.id) != null
      ? ` <small class="muted" title="${UI.esc(t("xBig"))}">🚗 ${money(Pricing.carPrice(CONFIG, home, r.c.id))}</small>` : ""}</b></div>`).join("");
  // Les zones à part (zones industrielles, Kiryat HaSharon) juste sous « Dans Netanya »
  const A = P.areas, areaRows = A ? A.list.filter(z => z.city === home).map(z => `<div class="pg-row pg-area"><span>${UI.esc(I18N.cityName(home))} ⇄ ${UI.esc(z[I18N.lang] || z.fr)}
      <small class="muted">${UI.esc(t("pgAreaNear", { price: money(P.fixedFromHome[home] || P.base) }))}</small></span><b>${money(A.price)}</b></div>`).join("") : "";
  if (areaRows) { const first = $("#priceGrid .pg-row"); if (first) first.insertAdjacentHTML("afterend", areaRows); }

  const extras = [["xExpress", "+ " + money(P.express)], ...(P.pickupPoint ? [["xPickup", "+ " + money(P.pickupPoint)]] : []), ...(P.purchase ? [["xPurchase", "+ " + money(P.purchase)]] : []),
    ["xMedium", "+ " + money(P.sizes.moyen)], ...(P.carAvailable === false ? [] : [["xBig", t("xBigCar")]]), ["xStop", "+ " + money(P.extraStop)], ["xReturn", `+ ${P.returnTripPercent} %`]];
  $("#extrasTable").innerHTML = extras.map(e => `<tr><td>${UI.esc(t(e[0]))}</td><td>${e[1]}</td></tr>`).join("");

  const days = t("days");
  $("#hoursTable").innerHTML = days.map((d, i) => {
    const h = CONFIG.hours[i];
    return `<tr><td>${d}</td><td dir="ltr">${h ? `${Pricing.hourTxt(h[0])} – ${Pricing.hourTxt(h[1])}` : `<span class="muted">${t("closed")}</span>`}</td></tr>`;
  }).join("");
}

// Prix d'une course dans la ville principale avec l'offre de bienvenue (15 ₪)
function welcomePrice() {
  return Pricing.computeQuote({ fromCity: CONFIG.homeCity, toCity: CONFIG.homeCity, size: "petit",
    discount: Object.assign({ kind: "promo", code: "BIENVENUE" }, PROMOS.codes.BIENVENUE) }, CONFIG).total;
}

// Offre de 1re course (arrêtée par le patron le 05/11/2026 : PROMOS.welcomeOn = false) : encore possible pour ce client ?
const welcomeOpen = () => PROMOS.welcomeOn !== false && !state.welcomeUsed;
// Code de bienvenue selon la langue (BIENVENUE / BRUCHIM)
function welcomeCode() { return I18N.lang === "he" ? "BRUCHIM" : "BIENVENUE"; }

// Prix d'appel : prix barré + prix de la première course si le client n'a encore rien commandé
function renderQuick() {
  const from = $("#quickFrom").value, to = $("#quickTo").value;
  const full = Pricing.cityToCity(CONFIG, from, to);
  const first = activeOrders().length === 0 && welcomeOpen();
  const code = welcomeCode();
  const promo = Object.assign({ kind: "promo", code }, PROMOS.codes[code]);
  const withPromo = first ? Pricing.computeQuote({ fromCity: from, toCity: to, size: "petit", discount: promo }, CONFIG).total : full;
  const priceEl = $("#quickPrice");
  priceEl.textContent = money(withPromo);
  priceEl.classList.remove("pop"); void priceEl.offsetWidth; priceEl.classList.add("pop");
  $("#quickOld").textContent = money(full);
  $("#quickOld").classList.toggle("hidden", withPromo === full);
  $("#quickWelcome").textContent = t("quickWelcome", { code });
  $("#quickWelcome").classList.toggle("hidden", withPromo === full);
}

// --- Formulaire -----------------------------------------------------------------
function pad(n) { return String(n).padStart(2, "0"); }

function firstSlot() {
  const d = new Date(Date.now() + CONFIG.minLeadMinutes * 60000);
  d.setSeconds(0, 0);
  d.setMinutes(Math.ceil(d.getMinutes() / 15) * 15);
  for (let i = 0; i < 14 * 24 * 4; i++) {
    if (!Pricing.checkSchedule(d, CONFIG)) return d;
    d.setMinutes(d.getMinutes() + 15);
  }
  return d;
}

function fillDefaults() {
  const slot = firstSlot();
  form.date.value = `${slot.getFullYear()}-${pad(slot.getMonth() + 1)}-${pad(slot.getDate())}`;
  form.date.min = new Date().toISOString().slice(0, 10);
  form.time.value = `${pad(slot.getHours())}:${pad(slot.getMinutes())}`;
  form.from_city.value = form.to_city.value = CONFIG.homeCity;
  $("#quickFrom").value = CONFIG.homeCity;
  $("#quickTo").value = CONFIG.homeCity;
  $("#quickDate").value = form.date.value;
  $("#quickDate").min = form.date.min;
  $("#quickTime").value = form.time.value;
  const p = Store.getProfile();
  ["company", "contact_name", "contact_phone", "contact_email"].forEach(k => { if (p[k]) form[k].value = p[k]; });
}

// Numéro et site d'une enseigne (bulle de la carte, fiche « Infos », commande par téléphone) :
// on appelle d'un geste, et le site s'ouvre à côté (son adresse courte : « aroma.co.il », ou « Instagram »)
const telOf = n => String(n || "").split(/[;,]/)[0].trim();
const telHref = n => "tel:" + telOf(n).replace(/[^\d+]/g, "");
const webOf = u => { u = String(u || "").trim(); if (u && !/^https?:\/\//i.test(u)) u = "https://" + u; return /^https?:\/\/[^\s"'<>]{4,}$/i.test(u) ? u : ""; };
function siteLabel(u) {
  try { const h = new URL(u).hostname.replace(/^(www|m)\./, ""); return /(^|\.)instagram\.com$/.test(h) ? "Instagram" : /(^|\.)facebook\.com$/.test(h) ? "Facebook" : h; }
  catch (e) { return t("shSite"); }
}
// Numéro d'un commerce partenaire : son téléphone, sinon son WhatsApp (enregistré en 972…)
const shopNum = s => (s && s.cash_ok && !/^HOP/.test(s.code || "") ? CONFIG.bitPhone : s && (s.phone || (s.whatsapp ? "0" + String(s.whatsapp).replace(/^972/, "") : ""))) || "";
// WhatsApp affiché : celui de HOP! pour un commerce géré par HOP! (c'est HOP! qui répond), sinon celui du commerce
const shopWa = s => String((s && s.cash_ok && !/^HOP/.test(s.code || "") ? CONFIG.whatsapp : s && s.whatsapp) || "").replace(/\D/g, "");
function contactRow(num, web) {
  const tel = telOf(num), url = webOf(web);
  if (!tel && !url) return "";
  return `<div class="rp-contact">${tel ? `<a href="${UI.esc(telHref(tel))}" data-shop-call>📞 <bdi dir="ltr">${UI.esc(tel)}</bdi></a>` : ""}${url
    ? `<a href="${UI.esc(url)}" target="_blank" rel="noopener">🌐 <bdi dir="ltr">${UI.esc(siteLabel(url))}</bdi></a>` : ""}</div>`;
}
// Commande par téléphone chez un commerce pas sur HOP! : repas, ou départ d'une enseigne (pas pour les achats)
const PH_READY = [0, 10, 15, 20, 30, 45, 60];
function phoneOrderOk() { return !proShopOn() && val("service") !== "achat" && (val("service") === "repas" || !!(state.pick.from && state.pick.from.brand)); }
// Le vrai numéro de l'enseigne (carte OpenStreetMap) : on appelle d'ici, la commande en cours reste enregistrée
let callFor = null;
function renderShopCall() {
  const p = state.pick.from, box = $("#shopCall");
  if (!phoneOrderOk() || !p || !p.brand) { box.classList.add("hidden"); return; }
  box.classList.remove("hidden");
  const show = num => {
    if (state.pick.from !== p) return;
    const url = webOf(p.website);
    box.innerHTML = (num
      ? `<a class="btn btn-sm btn-wa" href="${UI.esc(telHref(num))}" data-shop-call>📞 ${UI.esc(t("phCall", { name: p.brand }))} · <bdi dir="ltr">${UI.esc(telOf(num))}</bdi></a>`
      : `<small class="muted">${UI.esc(t("phNoNumber", { name: p.brand }))}</small>`)
      + (url ? `<a class="btn btn-sm shop-site" href="${UI.esc(url)}" target="_blank" rel="noopener">🌐 ${UI.esc(t("phSite"))} · <bdi dir="ltr">${UI.esc(siteLabel(url))}</bdi></a>` : "");
  };
  if (callFor === p) return;
  callFor = p;
  box.innerHTML = `<small class="muted">${UI.esc(t("phFinding"))}</small>`;
  Places.phoneOf(p).then(show, () => show(null));
}
function phoneOn() { return phoneOrderOk() && form.phone_order.checked; }
// Commerce HOP! sans paiement en ligne (on commande et on paie directement chez lui) : « Appelez le commerce », puis
// « Elle sera prête dans… » (10, 20, 30 min…) : le livreur est envoyé pour arriver quand c'est prêt (comme une commande par téléphone)
const noPayReadyOn = () => !!(proShopOn() && shopNoPay());
function renderNoPayReady() {
  const box = $("#noPayReady");
  if (!box) return;
  const on = noPayReadyOn();
  box.classList.toggle("hidden", !on);
  if (!on) { box.innerHTML = ""; box.dataset.html = ""; return; }
  const sh = state.shop, name = UI.bi(sh.name), tel = sh.phone || (sh.whatsapp ? "0" + String(sh.whatsapp).replace(/\D/g, "").replace(/^972/, "") : "");
  const html = `<b class="npr-h">📞 ${UI.esc(t("nprTitle", { name }))}</b>
    <small>${UI.esc(t("nprSub", { name }))}</small>
    <div class="npr-btns">${tel ? `<a class="btn btn-primary npr-call" href="${UI.esc(telHref(tel))}" data-shop-call><span>📞 ${UI.esc(t("phCall", { name }))}</span><small dir="ltr">${UI.esc(telOf(tel))}</small></a>` : ""}
      ${sh.whatsapp ? `<a class="btn btn-wa" target="_blank" rel="noopener" href="${UI.esc(UI.waLink(sh.whatsapp, t("nopayMsg", { name })))}">💬 WhatsApp</a>` : ""}</div>
    <b class="npr-h">⏱️ ${UI.esc(t("nprReady"))}</b>
    <div class="rate-tags npr-chips">${PH_READY.map(n => `<button type="button" class="ch-chip${state.phoneReady === n ? " on" : ""}" data-ready="${n}">${UI.esc(n ? (n === 60 ? t("nprHour") : t("phMin", { n })) : t("phNow"))}</button>`).join("")}</div>
    <small>${UI.esc(t("nprRule"))}</small>`;
  if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
}
function renderPhone() {
  $("#phoneBox").classList.toggle("hidden", !phoneOrderOk());
  renderShopCall();
  $("#phoneFields").classList.toggle("hidden", !phoneOn());
  // Boutons créés une fois (par langue) puis seulement mis à jour : un toucher n'est jamais perdu
  const box = $("#phReadyChips");
  if (box.dataset.lang !== I18N.lang) {
    box.innerHTML = PH_READY.map(n => `<button type="button" class="ch-chip" data-ready="${n}">${UI.esc(n ? t("phMin", { n }) : t("phNow"))}</button>`).join("");
    box.dataset.lang = I18N.lang;
  }
  box.querySelectorAll("[data-ready]").forEach(el => el.classList.toggle("on", Number(el.dataset.ready) === state.phoneReady));
  // (patron 25/11) pas encore payée : c'est permis, le livreur avance ; on le dit clairement au client
  const un = $("#phUnpaid"); if (un) { un.classList.toggle("hidden", !phoneOn() || form.phone_paid.checked); un.textContent = t("phUnpaid", { max: money(ADVANCE_MAX) }); }
}

// --- Colis à récupérer : les documents demandés selon le lieu (photos), envoyés avec la commande ---------
const docs = {};
let docsKey = "";
function renderDocs() {
  const box = $("#docsBox");
  if (!box) return;
  const need = Store.docsFor(curOrderKind());
  box.classList.toggle("hidden", !need.length);
  const rx = val("service") === "achat" && form.rx.checked;
  const key = need.map(k => k + (docs[k] ? "+" : "")).join(",") + I18N.lang;
  if (key === docsKey) return;
  docsKey = key;
  box.innerHTML = need.length ? `<h4>${UI.esc(t("docsTitle"))}</h4><p>${UI.esc(t("docsWhy"))}</p>
    ${need.map(k => `<div class="doc-row${docs[k] ? " ok" : ""}">
      ${docs[k] ? `<img src="${docs[k]}" alt="" />` : `<span class="doc-ph">📄</span>`}
      <span class="doc-label">${UI.esc(t(k === "identite" && rx ? "doc_identite_rx" : "doc_" + k))}${docs[k] ? `<br><b>${UI.esc(t("docOk"))}</b>` : ""}</span>
      <label class="btn btn-sm${docs[k] ? "" : " btn-primary"}">${UI.esc(t(docs[k] ? "docChange" : "docAdd"))}<input type="file" accept="image/*" data-doc="${k}" hidden /></label>
    </div>`).join("")}
    <p style="margin-top:8px">${UI.esc(t("docsPrivacy"))}</p>` : "";
}
// Ce que demande la course en cours de saisie (même règle que la base : order_docs_needed)
function curOrderKind() {
  return { service: val("service"), place_kind: val("place_kind"), rx: form.rx.checked, post_send: form.post_send.checked };
}
function docsMissing() {
  return Store.docsFor(curOrderKind()).find(k => !docs[k]);
}

// « C'est moi qui reçois » : pas besoin de redonner son nom et son numéro (ceux de « Vos coordonnées »)
function syncDropMe() {
  const me = form.drop_me.checked;
  form.querySelectorAll(".drop-other").forEach(el => el.classList.toggle("hidden", me));
  const name = val("contact_name").trim(), phone = val("contact_phone").trim();
  $("#dropMeWho").textContent = !me ? "" : name || phone ? t("dropMeWho", { who: [name, phone].filter(Boolean).join(" · ") }) : t("dropMeNote");
  const sn = $("#dropShopNote");
  if (sn) sn.classList.toggle("hidden", !(state.shopPhone && !me));
}
// Un commerce qui commande avec son propre numéro (ex. un snack qui fait livrer son client) : ce n'est pas lui qui
// reçoit. On décoche « C'est moi qui reçois » et le numéro du client devient obligatoire (patron, 21/12 : le livreur
// avait le numéro du snack à l'arrivée au lieu de celui du client)
let shopPhoneSeen = "";
async function shopPhoneCheck() {
  const ph = val("contact_phone").replace(/\D/g, "");
  if (ph.length < 9 || ph === shopPhoneSeen) return;
  shopPhoneSeen = ph;
  const isShop = await Store.phoneIsShop(ph);
  if (ph !== val("contact_phone").replace(/\D/g, "")) return;
  state.shopPhone = isShop;
  if (isShop && form.drop_me.checked) { form.drop_me.checked = false; }
  syncDropMe();
}
const readyAsk = () => ["colis", "repas"].includes(val("service")) && val("urgency") !== "programmee" && !proShopOn() && !phoneOn() && !noPayReadyOn() && !shopMode();
function pickReady(v) {
  form.querySelectorAll('input[name="pickup_ready"]').forEach(r => { r.checked = r.value === String(v); r.closest(".ch-chip").classList.toggle("on", r.checked); });
}
form.addEventListener("change", e => { if (e.target.name === "pickup_ready") pickReady(e.target.value); });
form.addEventListener("change", e => { if (e.target.name === "phone_paid") { const un = $("#phUnpaid"); if (un) un.classList.toggle("hidden", e.target.checked); } });
// Colis : « Qu'est-ce qu'on transporte ? » (clés, documents, sac…), écrit en tête du mot pour le livreur
const WHAT = [["🔑", "whatKeys"], ["✉️", "whatDocs"], ["🛍️", "whatBag"], ["📦", "whatBox"], ["👕", "whatClothes"], ["🎁", "whatGift"]];
const whatOn = () => val("service") === "colis" && !state.shop;
// (29/12, accord du patron) facultatif : rien écrit = « à voir avec le client » pour le livreur, on ne bloque plus personne
const whatTxt = () => (whatOn() ? val("what_item").trim() || t("whatAny") : "");
function renderWhat() {
  const box = $("#whatBox");
  if (!box) return;
  box.classList.toggle("hidden", !whatOn());
  const cur = val("what_item").trim().toLowerCase();
  const html = WHAT.map(([e, k]) => { const w = t(k); return `<button type="button" class="what-chip${cur.includes(w.toLowerCase()) ? " on" : ""}" data-what="${UI.esc(w)}">${e} ${UI.esc(w)}</button>`; }).join("");
  if ($("#whatChips").dataset.html !== html) { $("#whatChips").innerHTML = html; $("#whatChips").dataset.html = html; }
}
$("#whatChips").addEventListener("click", e => {
  const b = e.target.closest("[data-what]");
  if (!b) return;
  const w = b.dataset.what, inp = form.what_item, cur = inp.value.trim();
  const parts = cur ? cur.split(/\s*,\s*/) : [];
  const i = parts.findIndex(x => x.toLowerCase() === w.toLowerCase());
  if (i >= 0) parts.splice(i, 1); else parts.push(w);
  inp.value = parts.join(", ");
  inp.dispatchEvent(new Event("input", { bubbles: true }));
  renderWhat(); saveDraft();
});
form.what_item.addEventListener("input", renderWhat);
$("#whatBox").addEventListener("click", e => {
  if (!e.target.closest("[data-what-retrait]")) return;
  const r = form.querySelector('input[name="service"][value="retrait"]');
  r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true }));
  requestAnimationFrame(() => { const s = form.place_kind; if (s) s.scrollIntoView({ block: "center", behavior: "smooth" }); });
});
// Colis à la poste (09/11, patron) : la poste exige la VRAIE carte d'identité. Le livreur passe d'abord la prendre
// chez le client, va à la poste, puis rapporte le colis et la carte : c'est un aller-retour (imposé)
const posteIdOn = () => val("service") === "retrait" && val("place_kind") === "poste";
function syncPosteId() {
  const on = posteIdOn(), rt = form.round_trip;
  $("#posteId").classList.toggle("hidden", !on);
  if (on && !rt.disabled) { state.rtWas = rt.checked; rt.checked = true; rt.disabled = true; }
  else if (!on && rt.disabled) { rt.disabled = false; rt.checked = !!state.rtWas; }
}
function syncVisibility() {
  const svc = val("service");
  renderWhat();
  syncPosteId();
  form.notes.closest("label").toggleAttribute("data-more", !!(state.shop && proShopOn()) && !val("notes").trim());
  renderPhone();
  syncDropMe();
  // Gros colis (voiture) : seulement quand une voiture est disponible
  const gros = form.querySelector('input[name=size][value=gros]');
  gros.closest(".choice").classList.toggle("hidden", P.carAvailable === false);
  if (P.carAvailable === false && gros.checked) form.querySelector('input[name=size][value=moyen]').checked = true;
  form.classList.remove("svc-colis", "svc-retrait", "svc-achat", "svc-repas", "place-poste");
  form.classList.add("svc-" + svc);
  form.classList.remove("place-locker", "post-send", "place-home");
  if (svc === "colis" && form.post_send.checked) form.classList.add("post-send");
  form.querySelector(".sale-paid").classList.toggle("hidden", !(svc === "colis" && form.p2p_sale.checked));
  $("#apptNote").textContent = t(svc === "colis" ? "apptNoteSend" : "apptNote");
  if (svc === "retrait" && val("place_kind") === "poste") form.classList.add("place-poste");
  if (svc === "retrait" && val("place_kind") === "locker") form.classList.add("place-locker");
  // (patron, 03/12) Colis à récupérer chez quelqu'un : type de lieu, bâtiment, étage, appartement et code, comme pour la livraison
  if (svc === "retrait" && val("place_kind") === "particulier") form.classList.add("place-home");
  renderDocs();
  // Supermarché : rappel « petites courses seulement » (le top case du scooter)
  const sp = state.pick.from && (state.pick.from.brand || state.pick.from.streetName || "");
  $("#superNote").classList.toggle("hidden", !(svc === "achat" && /rami|רמי|shufersal|שופרסל|victory|ויקטורי|yochananof|יוחננוף|osher|אושר עד|tiv ta|טיב טעם|carrefour|קרפור|yeinot|יינות|mega|מגה|super|סופר/i.test(sp || "")));
  const near = nearMode();
  form.classList.toggle("near-mode", near);
  $("#nearNote").classList.toggle("hidden", !near);
  if (near) $("#nearNote").textContent = t("nearNote", { shop: t("near_" + state.homeKind) });
  $("#pickupLegend").textContent = t(near ? "s2_near" : svc === "retrait" ? "s2_retrait" : svc === "achat" ? "s2_achat" : svc === "colis" && ["keys", "docs"].includes(state.homeKind) && !state.shop ? "s2_what" : "s2");
  $("#pickupSub").textContent = near || svc === "retrait" ? "" : t("pkSub");
  form.pickup_address.placeholder = svc === "retrait" ? t("placeAddrPh") : t("pkSearchPh");
  $("#whenFields").classList.toggle("hidden", val("urgency") !== "programmee");
  try { renderSlots(); } catch (e) { /* au tout début du chargement : redessiné au passage suivant */ }
  // « Le colis est prêt : tout de suite / dans 15, 30 min, 1 h » : course dès que possible, colis ou repas à récupérer
  // (pas pour un commerce HOP! Pro ni une commande par téléphone : ils ont déjà leur heure « prête »)
  const readyOn = readyAsk();
  $("#readyChips").classList.toggle("hidden", !readyOn);
  pickReady(readyOn ? val("pickup_ready") || "0" : "0");
  // Commande chez une enseigne (HOP! Pro ou vitrine) : seulement l'essentiel (articles, adresse du client, heure, mot pour le livreur, paiement)
  const side = shopMode();
  form.classList.toggle("shop-mode", !!side);
  form.classList.toggle("shop-from", side === "from");
  form.classList.toggle("shop-to", side === "to");
  $("#sizeLegend").textContent = t(side ? "s5Shop" : "s5");
  const sched = val("urgency") === "programmee";
  // Livraison offerte par le commerce : pas de choix de paiement (le commerce paie le livreur par Bit)
  const gift = shopGift();
  $("#giftNote").classList.toggle("hidden", !gift);
  if (gift) {
    $("#giftNote").textContent = t("giftNote", { name: UI.bi(state.shop.name) });
    if (val("payment_method") !== "bit") form.querySelector('input[name=payment_method][value=bit]').checked = true;
    form.payer.value = "moi";
  }
  $("#payChoices").classList.toggle("hidden", gift);
  // « Qui paie la course ? » retiré (demande du patron, 04/11) : c'est toujours le client qui commande
  const payerOn = false;
  form.payer.closest("label").classList.toggle("hidden", !payerOn);
  if (!payerOn) form.payer.value = "moi";
  // Carnet pro proposé seulement quand il s'applique
  const carnet = carnetOk();
  $("#carnetChoice").classList.toggle("hidden", !carnet);
  if (carnet) $("#carnetSmall").textContent = t("pay_carnet_d", { n: state.pro.credits });
  const carnetOn = carnet && val("payment_method") === "carnet";
  // Bit ou PayBox directement au livreur, espèces (montant exact, billet du client), ou carnet pro du commerce
  if (!carnet && val("payment_method") === "carnet") form.querySelector('input[name=payment_method][value=bit]').checked = true;
  $("#bitSmall").textContent = t("pay_bit_d", { phone: CONFIG.bitPhone });
  renderCash();
  $("#prepayNote").classList.add("hidden");
  document.querySelectorAll(".other-city").forEach(el => {
    el.classList.toggle("hidden", val(el.dataset.for + "_city") !== OTHER);
  });
}

function cityOf(which) {
  const v = val(which + "_city");
  return v === OTHER ? val(which + "_other").trim() : v;
}

function pickupDate() {
  const u = val("urgency");
  if (u === "express") return new Date();
  if (u === "asap") return openNow() ? new Date() : firstSlot();
  const [y, m, d] = val("date").split("-").map(Number);
  const [hh, mm] = val("time").split(":").map(Number);
  if (!y || isNaN(hh)) return null;
  return new Date(y, m - 1, d, hh, mm);
}

// Commerce de la course (départ ou arrivée) : le livreur y passe à l'heure de départ, ou ~25 min après pour l'y déposer
function shopVisitAt(at) {
  const side = shopSide();
  return at && side ? (side === "to" ? new Date(at.getTime() + 25 * 60000) : at) : null;
}
// Le commerce est-il ouvert quand le livreur y passe ? (pas d'horaires renseignés : toujours oui)
function shopOpenAt(at) {
  const s = state.shop, when = shopVisitAt(at);
  if (!when || !s || !s.hours) return true;
  const st = UI.openState(s.hours, when);
  return !st || st.open;
}
const shopShortName = () => String(UI.bi(state.shop.name)).split(" · ")[0];
function scheduleError() {
  const u = val("urgency");
  if (!state.settings.accepting && u !== "programmee") return { key: "errNotAccepting" };
  // Pas de course chez un commerce fermé à cette heure-là
  if (!shopOpenAt(pickupDate())) return { key: "errShopClosed", vars: { name: shopShortName(), opens: openLabel(UI.openState(state.shop.hours)) } };
  if (u === "asap") return null;
  if (u === "express") return openNow() ? null : { key: "errExpressClosed" };
  return Pricing.checkSchedule(pickupDate(), CONFIG);
}

// --- Réductions -------------------------------------------------------------------
function activeOrders() { return state.mine.filter(o => !["annulee", "refusee"].includes(o.status)); }
function deliveredCount() { return state.mine.filter(o => o.status === "livree").length; }
function ownReferralCode(phone) {
  const d = String(phone || "").replace(/\D/g, "");
  return d.length >= 4 ? PROMOS.referral.prefix + d.slice(-4) : null;
}
function loyaltyDue() { return !!PROMOS.loyalty.on && (deliveredCount() + 1) % PROMOS.loyalty.every === 0; }

function validatePromo(raw) {
  const code = String(raw || "").trim().toUpperCase().replace(/\s+/g, "");
  if (!code) return { promo: null, msg: "" };
  const first = activeOrders().length === 0;
  const def = PROMOS.codes[code];
  if (def && def.welcome && PROMOS.welcomeOn === false) return { promo: null, msg: t("promoBad"), bad: true };
  if (def) {
    if (def.firstOrderOnly && !first) return { promo: null, msg: t("promoFirstOnly"), bad: true };
    if (def.welcome && state.welcomeUsed) return { promo: null, msg: t("errWelcomeUsed"), bad: true };
    return { promo: Object.assign({ kind: "promo", code }, def), msg: t("promoOk") };
  }
  const ref = PROMOS.referral;
  if (new RegExp("^" + ref.prefix + "\\d{4}$").test(code)) {
    if (code === ownReferralCode(val("contact_phone"))) return { promo: null, msg: t("promoOwn"), bad: true };
    if (!first) return { promo: null, msg: t("promoFirstOnly"), bad: true };
    return { promo: { kind: "referral", code, amount: ref.amount }, msg: t("promoOk") };
  }
  return { promo: null, msg: t("promoBad"), bad: true };
}

function refuseWelcome(kind) {
  state.promo = null;
  // Même bureau / même maison (même porte) déjà livré avec l'offre : on le dit gentiment, avec une astuce
  const msg = (kind && (t("errWelcomeAddr") || {})[kind]) || t("errWelcomeUsed");
  $("#promoMsg").textContent = msg;
  $("#promoMsg").className = "promo-msg bad";
  renderQuote();
  renderQuick();
  showError(msg);
}

function applyPromo() {
  const r = validatePromo(val("promo"));
  state.promo = r.promo;
  $("#promoMsg").textContent = r.msg;
  $("#promoMsg").className = "promo-msg " + (r.bad ? "bad" : "ok");
  renderQuote();
}

function currentDiscount() {
  if (loyaltyDue()) return { kind: "loyalty", code: "FIDELITE", max: PROMOS.loyalty.max };
  if (!state.promo && cartGiftDue()) return { kind: "gift", code: "PANIER", amount: CART_GIFT.off };
  return state.promo;
}
// 🎁 Panier retrouvé (règle du patron, 02/11) : un client qui a DÉJÀ fait sa 1re commande (celle à prix réduit) et revient
// finir un panier laissé depuis 30 min à 24 h : −5 ₪ sur la livraison. Au plus une fois par semaine sur ce téléphone.
const CART_GIFT = { off: 5, minMin: 30, maxH: 24, everyDays: 7 }, LS_GIFT = "livraison.cartGift.v1";
var cartAtStart;   // panier retrouvé au lancement de l'appli (rempli plus bas, une fois le panier lu)
function cartGiftDue(atHome) {
  const c = cartAtStart;
  if (!c || !(c.snap && c.snap.count)) return false;
  const age = Date.now() - c.at;
  if (age < CART_GIFT.minMin * 60000 || age > CART_GIFT.maxH * 3600000) return false;
  if (!Array.isArray(state.mine) || !state.mine.some(o => o.status === "livree")) return false;
  let last = 0;
  try { last = Number(localStorage.getItem(LS_GIFT)) || 0; } catch (e) { /* ignore */ }
  if (Date.now() - last < CART_GIFT.everyDays * 86400000) return false;
  return atHome ? true : cartSnap().count > 0;
}

// Carnet pro : le commerce lui-même (sa clé sur cet appareil), course simple dans Netanya
function carnetOk() {
  const pf = state.pick.from;
  return !!(state.pro && state.pro.credits > 0 && state.shop && pf && pf.shopId === state.shop.id
    && cityOf("from") === CONFIG.homeCity && cityOf("to") === CONFIG.homeCity && val("size") === "petit"
    && val("urgency") !== "express" && !form.round_trip.checked && !state.stops.length
    && ["colis", "repas"].includes(val("service")));
}
const carnetUnit = () => Number(state.settings.carnet_unit || CONFIG.partners.carnet.price / CONFIG.partners.carnet.courses);

// Livraison offerte par le commerce : le client ne paie rien, le commerce paie toute la course au livreur
const shopGift = () => !!(proShopOn() && state.shop.shop_pays);
// Ajout à une commande en cours (autre commerce, même adresse) : livraison au prix fixe, pendant 15 min
const addonOn = () => !!(state.addon && proShopOn() && Date.now() < new Date(state.addon.until).getTime() + 60000);
async function initAddon(tok) {
  const info = await Store.orderAddonInfo(tok).catch(() => null);
  if (!info || !info.ok) return;
  const p = await Store.trackOrder(tok).catch(() => null);
  if (!p) return;
  state.addon = { id: info.id, ref: info.ref, until: info.until, price: Number(info.price) || 10 };
  // Même client, même adresse : rien à retaper
  if (p.contact_name && !val("contact_name").trim()) form.contact_name.value = p.contact_name;
  if (p.contact_phone && !val("contact_phone").trim()) form.contact_phone.value = p.contact_phone;
  const m = String(p.dropoff_address || "").match(/^(.*?)\s+(\d+[\w/-]*)$/);
  applySavedAddr("to", { street: m ? m[1] : p.dropoff_address, number: m ? m[2] : "", cityId: p.to_city, city: p.to_city, lat: p.dropoff_lat, lon: p.dropoff_lon,
    brand: p.dropoff_place || null, exact: !!p.dropoff_exact, building: p.dropoff_building, floor: p.dropoff_floor, apt: p.dropoff_apt, code: p.dropoff_code,
    note: p.dropoff_note, kind: p.dropoff_apt ? "appartement" : p.dropoff_floor ? "bureau" : "maison" });
  if (p.dropoff_phone && String(p.dropoff_phone).replace(/\D/g, "").slice(-9) !== String(p.contact_phone || "").replace(/\D/g, "").slice(-9)) {
    form.drop_me.checked = false; form.dropoff_contact.value = p.dropoff_contact || ""; form.dropoff_phone.value = p.dropoff_phone;
  }
  renderAddonBar(); renderQuote();
}
function renderAddonBar() {
  const bar = $("#addonBar");
  if (!bar) return;
  const on = addonOn(), s = on ? Math.max(0, Math.floor((new Date(state.addon.until) - Date.now()) / 1000)) : 0;
  bar.classList.toggle("hidden", !on || !s);
  if (on && s) bar.textContent = t("aoBar", { ref: state.addon.ref, price: money(state.addon.price), time: `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` });
  if (state.addon && !s && bar.dataset.on) { bar.dataset.on = ""; renderQuote(); }
  if (on && s) bar.dataset.on = "1";
}
setInterval(renderAddonBar, 1000);
function currentQuote() {
  if (addonOn()) return { total: state.addon.price, known: true, distanceKm: 0, lines: [{ key: "qAddon", vars: { ref: state.addon.ref }, amount: state.addon.price }] };
  let q = baseQuote();
  if (!proShopOn()) return q;
  // Boutique HOP! : c'est un achat, déjà compté dans baseQuote (petit achat + articles au-delà des 6 compris)
  // Restaurant dont la commande est déjà prête (« Déjà prête » : le livreur la prend sans attendre) : pas les 5 ₪
  // d'achat (règle du patron, 14/11) ; s'il faut attendre ou commander sur place, les 5 ₪ restent
  const restoReady = /resto|restaurant|traiteur|pizz|sushi|burger|grill|cafe|café|snack/i.test(String((state.shop && state.shop.kind) || "")) && state.phoneReady === 0;
  if (shopBuy() && !shopGift() && !hopBuyOn() && !restoReady) {
    const fee = Number(CONFIG.pricing.purchase || 5);
    q = Object.assign({}, q, { total: q.total + fee, lines: q.lines.concat([{ key: "qShopBuy", vars: { name: UI.bi(state.shop.name) }, amount: fee }]) });
  }
  if (shopGift()) return Object.assign({}, q, { total: 0, course: q.total, gift: true,
    lines: q.lines.concat([{ key: "qShopGift", vars: { name: UI.bi(state.shop.name) }, amount: -q.total, discount: true }]) });
  // Le commerce paie sa part (12 − 2 = 10 ₪ de moins pour le client), sauf s'il a choisi « le client paie »
  const share = Math.min(q.total, state.shop.client_pays ? 0
    : Number(state.shop.shop_share != null ? state.shop.shop_share : CONFIG.pro.shopShare - CONFIG.pro.hopShare));
  if (!(share > 0)) return q;
  return Object.assign({}, q, { total: q.total - share, lines: q.lines.concat([{ key: "qShopShare", vars: { name: UI.bi(state.shop.name) }, amount: -share, discount: true }]) });
}
// Achats : ce que couvre le supplément (articles et minutes compris) et ce qui s'ajoute seulement si nécessaire.
// Tout vient des vraies règles (config / réglages en ligne) : rien n'est changé dans les prix.
function buyInfo(q) {
  const lines = (q || {}).lines || [], buy = lines.find(l => l.key === "qPurchase" || l.key === "qPurchaseShop");
  if (!buy) return null;
  const PI = CONFIG.pricing.purchaseItems || {}, st = state.settings || {};
  const items = PI.included && (hopBuyOn() || rayonOn()) ? { inc: hopBuyOn() ? HOP_INC : PI.included, each: PI.extraCourier + PI.extraHop, max: PI.max } : null;
  return { buy, base: lines.find(l => /^qBase/.test(l.key)), items, min: Math.max(Number(st.wait_free_min || 0), Number((buy.vars || {}).min || 0)),
    wait: st.wait_step_price != null ? { price: Number(st.wait_step_price), step: Number(st.wait_step_min || 1) } : null };
}
// Zones à part d'une ville (Agamim, zones industrielles…) : prix fixe dans la ville, areas.price entre la ville et une zone
function zoneInfo(city) {
  const A = CONFIG.pricing.areas || {}, list = (A.list || []).filter(z => z.city === city);
  return list.length && A.price ? { names: list.map(z => z[I18N.lang] || z.fr), price: Number(A.price), city } : null;
}
function openBuyInfo() {
  const q = currentQuote(), bi = buyInfo(q) || {}, base = bi.base || (q.lines || []).find(l => /^qBase/.test(l.key));
  const zi = base && zoneInfo((base.vars || {}).city || (base.vars || {}).from);
  if (!bi.buy && !zi) return;
  const row = (ico, title, sub, amt) => `<div class="bi-row"><i aria-hidden="true">${ico}</i><span><b>${UI.esc(title)}</b>${sub ? `<small>${UI.esc(sub)}</small>` : ""}</span>${amt ? `<em>${amt}</em>` : ""}</div>`;
  const m = n => `<bdi dir="ltr">${UI.esc(money(n))}</bdi>`;   // montant toujours lisible, en hébreu aussi
  const incl = !bi.buy ? [] : [bi.items ? t("biInclItems", { n: bi.items.inc }) : "", t("biInclMin", { n: bi.min }), t("biInclTicket"), t("biInclFees")].filter(Boolean);
  const ifs = !bi.buy ? "" : [bi.items ? row("🧺", t("biIfItem"), t("biIfItemSub", { max: bi.items.max }), UI.esc(t("biIfItemV", { each: "§" })).replace("§", m(bi.items.each))) : "",
    bi.wait ? row("⏱️", t("biIfWait"), t("biIfWaitSub", { min: bi.min }), bi.wait.step === 1 ? UI.esc(t("biIfWaitV", { price: "§" })).replace("§", m(bi.wait.price)) : UI.esc(t("biIfWaitVN", { price: "§", n: bi.wait.step })).replace("§", m(bi.wait.price))) : ""].join("");
  $("#biBody").innerHTML = `<h3 class="bi-title">${UI.esc(t("biTitle"))}</h3>
    <div class="bi-card">${base ? row("🛵", lineLabel(base), zi ? t("biDelivCity", { city: cityLabel(zi.city) }) : t("biDelivSub"), m(base.amount)) : ""}${bi.buy ? row("🛒", t("biBuy"), t("biBuySub"), "+ " + m(bi.buy.amount)) : ""}</div>
    ${zi ? `<p class="bi-h">${UI.esc(t("biZonesH"))}</p><div class="bi-card bi-if">${row("📍", zi.names.join(", "), t("biZonesSub", { city: cityLabel(zi.city) }), m(zi.price))}</div>` : ""}
    ${incl.length ? `<p class="bi-h">${UI.esc(t("biIncl"))}</p><ul class="bi-incl">${incl.map(x => `<li>${UI.esc(x)}</li>`).join("")}</ul>` : ""}
    ${ifs ? `<p class="bi-h">${UI.esc(t("biIf"))}</p><div class="bi-card bi-if">${ifs}</div>` : ""}
    <button type="button" class="btn btn-primary btn-lg bi-ok" data-bi-ok>${UI.esc(t("biOk"))}</button>`;
  $("#buyInfo").classList.remove("hidden");
  biOpenedAt = Date.now();
}
// (un « toucher fantôme » juste après l'ouverture ne referme pas la fenêtre par le fond)
let biOpenedAt = 0;
document.addEventListener("click", e => {
  if (e.target.closest("[data-buy-info]")) { e.preventDefault(); return openBuyInfo(); }
  if ((e.target.id === "buyInfo" && Date.now() - biOpenedAt > 400) || e.target.closest("#biClose") || e.target.closest("[data-bi-ok]")) $("#buyInfo").classList.add("hidden");
});
// Boutique HOP! en zone industrielle (Max Stock, BOOOM…), adresse du client pas encore choisie : on compte une livraison
// en ville (zone → ville = 30 ₪ + 5 ₪ d'achat = 35 ₪), le même prix que la pastille du haut (patron, 26/11 : « 35 partout »)
function hopZoneTo() {
  const s = state.shop;
  if (!s || !proShopOn() || !isHopShop(s) || !hopZone(s)) return null;
  const c = (CONFIG.cities || []).find(x => x.id === CONFIG.homeCity);
  return c && c.lat != null ? { lat: c.lat, lon: c.lon } : null;
}
function baseQuote() {
  if (val("payment_method") === "carnet" && carnetOk()) {
    return { total: carnetUnit(), known: true, distanceKm: 0, lines: [{ key: "qCarnet", vars: { n: state.pro.credits - 1 }, amount: carnetUnit() }] };
  }
  return Pricing.computeQuote({
    fromCity: nearMode() ? cityOf("to") : cityOf("from"), toCity: cityOf("to"),
    fromPoint: nearMode() ? state.toPoint : state.fromPoint, toPoint: state.toPoint || hopZoneTo(),
    service: hopBuyOn() ? "achat" : val("service"), urgency: val("urgency"), size: val("size"), quickBuy: tobaccoOnly(),
    units: hopBuyOn() ? cartCount() + hopExtraUnits() : rayonUnits(), purchaseKind: hopBuyOn() ? "shop" : purchaseKind(), hopShop: hopBuyOn() || rayonHasCf(), market: hopBuyOn() && isMarket(state.shop), itemsIncluded: hopBuyOn() ? HOP_INC : null,
    couriers: (home.nearby || []).filter(c => c.free),
    roundTrip: form.round_trip.checked, stops: state.stops.map(s => ({ onWay: stopOnWay(s) })),
    discount: currentDiscount()
  }, CONFIG);
}
// Boutique HOP! : articles que le client écrit lui-même (pas dans le catalogue), un par ligne.
// Comptés comme les autres : 6 compris, puis 2 ₪ l'article (accord du patron du 17/11/2026) ; la base fait le même compte.
function hopExtraUnits() {
  if (!hopBuyOn() || !form.shop_order) return 0;
  // (patron, 30/12) une ligne = 1 article, quelle que soit la quantité (« 6 œufs » = 1)
  const n = form.shop_order.value.split(/\n+/).map(x => x.replace(/^💬\s*/, "").trim())
    .filter(x => x && !/prendre aussi|לקנות גם/.test(x) && !/:\s*$/.test(x)).length;
  return Math.min(24, n);
}
// Genre de l'achat : rayon makolet / supermarché ou tabac = petit achat (5 ₪) ; tout le reste = vrai achat en boutique (8 ₪)
function purchaseKind() {
  if (val("service") !== "achat") return null;
  const r = rayonOn();
  // Commerce précis choisi dans la liste (Roladin…) qui n'est pas du rayon (makolet, tabac…) : vrai achat en boutique
  if (r && nearMode() && state.nearPick && !rayonRe(r).test(`${state.nearPick.brand} ${state.nearPick.kind || ""}`)) return null;
  // (patron, 30/11) cigarettes seules : la livraison seule (25 ₪ en ville) ; dès qu'il y a autre chose à acheter
  // (bière, vin, apéro, briquet…) : l'achat est compté en plus (30 ₪ en ville)
  if (r && r.kind === "tabac" && !rayonTobaccoOnly(r)) return "tabacMix";
  return r ? r.kind : tobaccoOnly() ? "tabac" : null;
}
function rayonTobaccoOnly(r) {
  const picked = rayonPicked(r);
  const extra = val("shopping_list").trim();
  if (!picked.length && !extra) return true;
  const allCig = picked.every(([k]) => { const e = rayonEntry(r, k); return !!(e && e.x && e.x.adult === "tabac"); });
  const extraCig = !extra || extra.split(/[\n,;+]|\bet\b/).map(x => x.trim()).filter(Boolean).every(x => TOBACCO_RE.test(x));
  return allCig && extraCig;
}
const boutiqueBuy = () => val("service") === "achat" && !proShopOn() && Pricing.purchaseTier(CONFIG, { purchaseKind: purchaseKind() }) === "boutique";
// Seulement des cigarettes (« 2 Marlboro ») : achat express, pas de temps d'achats compté
function tobaccoOnly() {
  if (val("service") !== "achat") return false;
  const parts = shopListText().split(/[\n,;+]|\bet\b/).map(x => x.trim()).filter(Boolean);
  return parts.length > 0 && parts.every(x => TOBACCO_RE.test(x));
}

// « Pourquoi 30 ₪ et pas 25 ? » : la course touche un quartier hors du centre
// Première course : -10 ₪ quel que soit le prix (25 → 15 ₪ ; quartier à 30 → 20 ₪), expliqué au client
const welcomeLine = q => (q.lines || []).find(l => l.discount && l.vars && /^(BIENVENUE|BRUCHIM)$/i.test(l.vars.code || ""));
function welcomeWhy(q) {
  const l = welcomeLine(q);
  if (!l) return "";
  const off = Math.abs(l.amount);
  return `<li class="area-why"><span>${UI.esc(t("qWelcomeWhy", { off: money(off), before: money(Number(q.total) + off), price: money(q.total) }))}</span></li>`;
}
function areaWhy(q) {
  const l = q.lines.find(x => x.key === "qBaseArea");
  if (!l) return "";
  const z = (CONFIG.pricing.areas.list || []).find(x => x.id === l.vars.area);
  const base = CONFIG.pricing.fixedFromHome[l.vars.city] || CONFIG.pricing.base;
  return `<li class="area-why"><span>${UI.esc(t("qAreaWhy", { area: z ? z[I18N.lang] || z.fr : "", city: cityLabel(l.vars.city), price: money(l.amount), base: money(base) }))}</span></li>`;
}
function lineLabel(l) {
  const v = Object.assign({}, l.vars);
  if (v.from) v.from = cityLabel(v.from);
  if (v.to) v.to = cityLabel(v.to);
  if (v.city) v.city = cityLabel(v.city);
  if (v.area) { const z = (CONFIG.pricing.areas.list || []).find(x => x.id === v.area); v.area = z ? z[I18N.lang] || z.fr : v.area; }
  let s = t(l.key, v);
  if (l.key === "qBase" && l.vars.km) s += ` · ${t("qDist", { km: l.vars.km })}`;
  return s;
}

// --- Remplissage rapide et fun : progression, ✅ par étape, défilement automatique ---
const fieldsetOf = sel => { const el = form.querySelector(sel); return el && el.closest("fieldset"); };
function stepStates() {
  const filled = n => !!val(n).trim();
  return [
    [fieldsetOf('legend[data-i18n="s1"]'), true],
    [fieldsetOf('legend[data-i18n="s4"]'), !scheduleError()],
    [fieldsetOf("#pickupLegend"), nearMode() ? rayonUnits() > 0 || shopListText().trim().length >= 3 : filled("pickup_address") && (filled("pickup_number") || !!(state.pick.from && state.pick.from.brand))],
    // (✅ seulement quand le livreur trouvera la porte : type de lieu, étage, appartement, code ; jamais à côté d'une erreur)
    [fieldsetOf('legend[data-i18n="s3"]'), filled("dropoff_address") && (!!(state.pick.to && state.pick.to.brand)
      || (filled("dropoff_number") && (() => { const k = kindOf("dropoff"), flat = k === "appartement";
        return !!k && (!(flat || k === "bureau") || filled("dropoff_floor")) && (!flat || (filled("dropoff_apt") && filled("dropoff_code"))); })()))],
    [$("#coordsBox"), filled("contact_name") && phoneOk(val("contact_phone"))],
    ...(proShopOn() ? [[$("#shopOrderBox"), filled("shop_order") || cartCount() > 0]] : [])
  ];
}
function updateProgress() {
  const steps = stepStates();
  steps.forEach(([fs, ok]) => fs && fs.classList.toggle("step-done", ok));
  const done = steps.filter(s => s[1]).length, left = steps.length - done;
  const pct = Math.round(done / steps.length * 100);
  $("#fpFill").style.width = pct + "%";
  $("#fpScooter").style.insetInlineStart = `calc(${pct}% - 14px)`;
  $("#fpText").textContent = left ? t("fpLeft", { n: left }) : t("fpDone");
  $("#formProgress").classList.toggle("complete", !left);
}
function goNext(fs) {
  if (wiz.on) return;
  let next = fs && fs.nextElementSibling;
  while (next && next.tagName !== "FIELDSET") next = next.nextElementSibling;
  if (next) setTimeout(() => next.scrollIntoView({ behavior: "smooth", block: "start" }), 180);
}

// Pluie d'emojis quand la commande part
function confetti() {
  const box = $("#confetti");
  if (!box || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  box.innerHTML = Array.from({ length: 36 }, () => {
    const e = ["🎉", "📦", "🛵", "✨", "🧡", "🎁"][Math.floor(Math.random() * 6)];
    return `<i style="left:${Math.random() * 100}%;animation-delay:${(Math.random() * .6).toFixed(2)}s;animation-duration:${(1.6 + Math.random()).toFixed(2)}s">${e}</i>`;
  }).join("");
  setTimeout(() => { box.innerHTML = ""; }, 3200);
}

// --- Espèces : le client paie tout au livreur (articles + livraison) ; il dit avec quel billet ---------
const cashMax = () => Number((state.settings && state.settings.cash_max) || 200);
// Marge sur les plafonds des espèces (patron, 15/11 : « on dit 100, mais 102, 104, 108, ça va ») — même marge dans la base
const CASH_SLACK = 10;
// Le commerce a un lien de paiement ou un Bit : les articles lui sont payés d'avance (jamais avancés par le livreur)
// Commerce Pro sans paiement en ligne (ni lien, ni Bit) : le client commande et paie chez lui par WhatsApp,
// demande l'heure exacte où c'est prêt, puis commande ici la livraison (pas d'attente, pas de supplément)
const shopNoPay = () => !!((proShopOn() || shopDropOn()) && state.shop && !state.shop.pay_link && !state.shop.pay_bit && !state.shop.cash_ok);
// Boutique HOP! (commerce « payé au livreur ») : le client paie tout au livreur à la livraison, en espèces (articles + livraison)
const shopCashOnly = () => !!(proShopOn() && state.shop && state.shop.cash_ok && !state.shop.pay_link && !state.shop.pay_bit);
// Articles achetés pour le client (l'argent des articles passe par le livreur) : c'est un achat, + le prix d'un petit achat (5 ₪)
// Commerce non partenaire (HOP! commande pour le client, ex. McDonald's) : le client choisit comment payer ses articles :
// 🔗 le lien de paiement du commerce (envoyé par HOP!, livraison normale), 📱 Bit à HOP! avant, ou 💵 espèces au livreur.
// Les boutiques HOP! (code HOP…, ex. les jus) restent en espèces au livreur.
// (patron, 21/11 : « le lien de paiement ne marche pour l'instant que pour McDonald's ») : seulement McDonald's
const linkOk = () => shopCashOnly() && /^MCD/i.test(state.shop.code || "");
const hasShopGoods = () => cartCount() > 0 || !!val("shop_order").trim();
// Boutique HOP! (jus, Carrefour, BOOOM) : Bit au livreur (choisi d'office, demande du patron) ou espèces (pas de lien) ;
// McDonald's : lien, Bit au livreur ou espèces
const goodsChoiceRaw = () => (!shopCashOnly() ? null : !linkOk() ? (["bit", "especes"].includes(state.goodsChoice) ? state.goodsChoice : "bit")
  : ["lien", "bit", "especes"].includes(state.goodsChoice) ? state.goodsChoice : "lien");
// Le livreur n'avance jamais plus de 100 ₪ d'articles de sa poche (règle du patron, 14/11) : au-delà, pas d'espèces
// pour les articles (Bit, ou le lien du commerce)
const ADVANCE_MAX = 100;
const goodsChoice = () => { const g = goodsChoiceRaw(); return g === "especes" && cartTotal() > ADVANCE_MAX ? (linkOk() ? "lien" : "bit") : g; };
// (aussi une commande écrite à la main dans un commerce « payé au livreur ») ; avec le lien, le client paie le commerce lui-même
const shopBuy = () => !!(proShopOn() && !linkOk() && (cartCount() > 0 || (shopCashOnly() && !!val("shop_order").trim())) && !shopPrepay()
  && (shopCashOnly() ? goodsChoice() !== "lien" : val("payment_method") === "cash"));
function applyCashOnly() {
  if (shopCashOnly() && hasShopGoods() && goodsChoice() === "bit" && val("payment_method") !== "bit") form.querySelector('input[name=payment_method][value=bit]').checked = true;
  // Bit reste toujours proposé à côté d'Espèces (le client peut changer d'avis) ; seul un commerce à lien de paiement
  // (McDonald's…) le cache quand les articles sont payés en espèces au livreur
  const only = shopCashOnly() && linkOk() && hasShopGoods() && goodsChoice() === "especes", bit = form.querySelector('input[name=payment_method][value=bit]');
  bit.closest(".choice").classList.toggle("hidden", only);
  if (only && val("payment_method") !== "cash") form.querySelector('input[name=payment_method][value=cash]').checked = true;
}
// Texte de la ligne « vos articles » : payés au commerce, au livreur, par lien ou par Bit à HOP!
const itemsKey = base => (hopBuyOn() ? base + "Hop" + (goodsChoice() === "especes" ? "Cash" : "Bit") : linkOk() && goodsChoice() === "lien" ? base + "Link" : shopCashOnly() && goodsChoice() === "bit" ? base + "Bit" : shopBuy() ? base + "Cash" : base);
function renderGoodsChoice() {
  const box = $("#goodsChoiceBox");
  if (!box) return;
  const on = proShopOn() && shopCashOnly();
  box.classList.toggle("hidden", !on);
  if (!on) { box.innerHTML = ""; box.dataset.html = ""; return; }
  const c = goodsChoice(), name = UI.bi(state.shop.name), fee = Number(CONFIG.pricing.purchase || 5);
  const opt = (v, ic, title, sub, best) => `<button type="button" class="gc-opt${c === v ? " on" : ""}" data-goods-choice="${v}" aria-pressed="${c === v}"><i aria-hidden="true">${ic}</i>
    <span><b>${UI.esc(title)}${best ? ` <em>${UI.esc(t("gcBest"))}</em>` : ""}</b><small>${UI.esc(sub)}</small></span></button>`;
  const html = `<p class="gc-title">${UI.esc(t("gcTitle"))}</p>`
    + (linkOk() ? opt("lien", "🔗", t("gcLink", { name }), t("gcLinkSub", { name }), true) : "") + opt("bit", "📱", t("gcBit"), t(hopBuyOn() ? "gcBitSubHop" : "gcBitSub", { fee })) + opt("especes", "💵", t("gcCash"), t(hopBuyOn() ? "gcCashSubHop" : "gcCashSub", { fee }));
  if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-goods-choice]");
  if (!b) return;
  state.goodsChoice = b.dataset.goodsChoice;
  renderQuote();
});
// Le client touche « Espèces » ou « Bit » en bas : c'est aussi le choix pour les articles (sinon Bit, choisi d'office,
// reviendrait tout seul et Espèces ne se cocherait jamais)
// (noté dès le toucher : « click » et « input » arrivent avant « change », et le prix recalculé entre-temps recochait Bit)
["click", "input", "change"].forEach(ev => form.addEventListener(ev, e => {
  if (e.target.name !== "payment_method" || !e.target.checked || !shopCashOnly() || linkOk()) return;
  if (e.target.value === "cash") state.goodsChoice = "especes";
  else if (e.target.value === "bit") state.goodsChoice = "bit";
}, true));
function noPayBox(titleKey, noTitle) {
  const sh = state.shop, name = UI.bi(sh.name), num = sh.whatsapp || sh.phone || "";
  const shown = num ? (String(num).replace(/\D/g, "").replace(/^972/, "0")) : "";
  return `<div class="nopay${noTitle ? " bare" : ""}">${noTitle ? "" : `<b>💬 ${UI.esc(t(titleKey || "nopayTitle", { name }))}</b>`}
    <p><i>1</i><span>${UI.esc(t("nopay1", { name }))}</span></p>
    <p><i>2</i><span>${UI.esc(t("nopay2"))}</span></p>
    <p><i>3</i><span>${UI.esc(t("nopay3"))}</span></p>
    ${num ? `<a class="btn btn-wa btn-block" target="_blank" rel="noopener" href="${UI.esc(UI.waLink(num, t("nopayMsg", { name })))}">${UI.esc(t("nopayBtn", { name }))}</a>
      <small class="nopay-num">WhatsApp : <bdi>${UI.esc(shown)}</bdi></small>` : `<small>${UI.esc(t("nopayNoNum"))}</small>`}</div>`;
}
// Le même mode d'emploi, replié en une ligne au-dessus du catalogue : les produits passent en premier
function noPayMini() {
  const name = UI.bi(state.shop.name);
  return `<details class="nopay-mini"><summary><i>💬</i><span><b>${UI.esc(t("nopayMini", { name }))}</b><small>${UI.esc(t("nopayMiniSub"))}</small></span></summary>${noPayBox(null, true)}</details>`;
}
const shopPrepay = () => !!(proShopOn() && (state.shop.pay_link || state.shop.pay_bit) && (cartCount() || val("shop_order").trim()));
const cashGoods = () => (proShopOn() && cartCount() && !shopPrepay() && !(shopCashOnly() && goodsChoice() !== "especes") ? cartTotal() : goodsPrepay() ? goodsBudget() : 0);
// Espèces impossibles pour cette commande (mêmes règles que le serveur : plafond, et articles avancés par le livreur
// seulement après une 1re course livrée) : dit sous le choix « Espèces » tout de suite, pas en erreur après l'envoi
// Nouveaux clients : en espèces, tout compris (articles + livraison), au plus cash_first_max (100 ₪) tant qu'ils n'ont pas
// cash_first_orders (3) courses livrées. 0 = pas de plafond « nouveau client » (règle coupée, ou historique inconnu : la base décide)
function cashFirstCap() {
  const s = state.settings || {}, n = Number(s.cash_first_orders), max = Number(s.cash_first_max);
  if (!(n > 0) || !(max > 0) || !Array.isArray(state.mine) || state.mineError) return 0;
  return state.mine.filter(o => o.status === "livree").length < n ? max : 0;
}
function cashIssue(q) {
  // Le plafond ne concerne que ce que le livreur avance lui-même (achats) ; les articles d'un commerce partenaire sont encaissés
  // chez le client et rapportés au commerce, sans avance
  const adv = goodsPrepay() ? goodsBudget() : 0;
  // Articles payés par le livreur au magasin puis remboursés en espèces : au plus 100 ₪
  if (shopBuy() && cartCount() && cartTotal() > ADVANCE_MAX) return { hard: true, text: t("errAdvance", { max: money(ADVANCE_MAX) }), small: t("payCashAdv", { max: money(ADVANCE_MAX) }) };
  if (Number(q.total) + adv > cashMax() + CASH_SLACK) return { hard: true, text: t("errCashMax", { max: money(cashMax()) }) };
  const cap = cashFirstCap();
  // (on dit pourquoi sous « Espèces », jamais un choix grisé sans explication — patron, 15/11)
  if (cap && Number(q.total) + cashGoods() > cap + CASH_SLACK) return { hard: true, text: t("errCashNew", { max: money(cap), n: Number(state.settings.cash_first_orders) }), small: t("pay_cash_new", { max: money(cap), n: Number(state.settings.cash_first_orders) }) };
  return null;
}
function renderCash() {
  const on = val("payment_method") === "cash";
  const issue = cashIssue(currentQuote());
  $("#cashChoice").classList.toggle("choice-off", !!(issue && issue.hard));
  const advOver = shopCashOnly() && hasShopGoods() && cartTotal() > ADVANCE_MAX && goodsChoiceRaw() !== "lien";
  $("#cashChoice").classList.toggle("choice-off", !!(issue && issue.hard) || advOver);
  $("#cashSmall").textContent = advOver && !(issue && issue.hard) ? t("payCashAdv", { max: money(ADVANCE_MAX) }) : issue && issue.hard ? (issue.small || t("pay_cash_off", { max: money(cashMax()) })) : t("pay_cash_d2", { max: money(Number((state.settings || {}).cash_first_max) || 100) });
  // Espèces pas possibles pour cette commande (au-dessus du plafond) : on passe tout seul sur Bit, jamais
  // « Espèces » coché avec un message qui dit le contraire (patron, 14/11)
  if (on && issue && issue.hard) {
    const b = form.querySelector('input[name=payment_method][value=bit]');
    if (b && !b.disabled) { b.checked = true; $("#cashBox").classList.add("hidden"); b.dispatchEvent(new Event("change", { bubbles: true })); return; }
  }
  $("#cashBox").classList.toggle("hidden", !on);
  if (!on) return;
  const q = currentQuote(), goods = cashGoods(), total = Number(q.total) + goods;
  $("#cashIssue").classList.toggle("hidden", !issue);
  $("#cashIssue").textContent = issue ? issue.text : "";
  $("#cashTotal").textContent = t(goods ? (goodsPrepay() ? "cashTotalMax" : "cashTotalGoods") : "cashTotal", { total: money(total), goods: money(goods), course: money(q.total) });
  // (le billet choisi reste choisi ; s'il ne suffit plus, on le dit au moment d'envoyer)
  const cur = Number(form.cash_note.value) || 0;
  const notes = [0, 50, 100, 200].filter(n => n === 0 || n >= total || n === cur);
  // Redessiné seulement si ça change (sinon un toucher pendant la sortie d'un champ serait perdu)
  const chips = notes.map(n => `<button type="button" class="ch-chip${(Number(form.cash_note.value) || 0) === n ? " on" : ""}" data-cash-note="${n}">${n ? money(n) : UI.esc(t("cashExact"))}</button>`).join("");
  if ($("#cashNotes").dataset.html !== chips) { $("#cashNotes").innerHTML = chips; $("#cashNotes").dataset.html = chips; }
  const n = Number(form.cash_note.value) || 0;
  $("#cashRule").textContent = (n && n < total ? t("errCashNote") + " " : n ? t("cashChange", { change: money(n - total) }) + " " : "") + t("cashRule", { max: money(cashMax()) });
}
// Étape « Paiement » d'une commande chez un commerce : combien on paie au commerce, comment, et la livraison à part
function renderGoodsBox(q) {
  const box = $("#goodsBox");
  const on = proShopOn() && (cartCount() > 0 || !!val("shop_order").trim());
  box.classList.toggle("hidden", !on);
  if (!on) { box.innerHTML = ""; return; }
  const name = UI.bi(state.shop.name), goods = cartCount() ? cartTotal() : 0, cash = val("payment_method") === "cash";
  const bit = String(state.shop.pay_bit || "");
  const how = [state.shop.pay_link ? t("gbHowLink") : "", bit ? t("gbHowBit", { phone: bit }) : ""].filter(Boolean).join(t("gbHowOr"));
  // Commerce où HOP! commande pour le client (McDonald's…) : le choix du client (lien de paiement par carte, Bit au livreur, espèces)
  const gc = shopCashOnly() ? goodsChoice() : null;
  const goodsHow = hopBuyOn() ? t("gbHopTicket") : shopPrepay() ? t("gbPrepay", { name, how }) : gc === "lien" ? t("gbLinkAfter", { name }) : gc === "bit" ? t("gbBitCourier")
    : cash && cashGoods() ? t("gbCash") : t("gbAsk", { name });
  box.innerHTML = `<b class="gb-h">${UI.esc(t("gbTitle"))}</b>
    <div class="gb-row"><span><b>${UI.esc(t("gbGoods", { name }))}</b><small>${UI.esc(goodsHow)}</small></span>${goods ? `<b class="gb-amt" dir="ltr">${money(goods)}</b>` : `<small class="gb-free">${UI.esc(t("gbGoodsFree", { name }))}</small>`}</div>
    <div class="gb-row"><span><b>${UI.esc(t("gbRide"))}</b><small>${UI.esc(t(cash ? "gbRideCash" : "gbRideHow"))}</small></span><b class="gb-amt" dir="ltr">${money(q.total)}</b></div>
    ${goods ? `<div class="gb-row gb-total"><span><b>${UI.esc(t("gbTotal"))}</b></span><b class="gb-amt" dir="ltr">${money(goods + Number(q.total))}</b></div>` : ""}
    <small class="gb-never">${UI.esc(t("gbNever"))}</small>`;
}
// ===== « Ma commande » (maquette validée par le patron, 09/11) ======================================================
// Commande chez un magasin avec un panier, dernier écran : une seule page claire. Où et quand, les courses magasin par
// magasin (photos), le paiement en 2 grandes cases, UN seul ticket (articles, livraison, 2ᵉ magasin, total), vous,
// et « Commander · total ». Les champs, contrôles et l'envoi ne changent pas : c'est l'écran qui change.
const ckOn = () => !!(wiz.on && proShopOn() && state.shop && cartCount() > 0 && !addonOn());
function ckTotals(q) {
  let others = [];
  try { others = multiList().filter(m => Number(m.count) > 0); } catch (e) { others = []; }
  // (articles pris dans ce magasin par le livreur : comptés tant qu'ils sont dans la précision, quelle que soit la langue)
  const ex = (state.extras || []).filter(Boolean), exOn = ex.length && !!form.shop_order.value.trim();
  const exSum = exOn ? ex.reduce((a, x) => a + (Number(x.p) || 0), 0) : 0;
  const fees = others.map(m => ({ m, f: multiFee(m) }));
  const goods = cartTotal() + others.reduce((a, m) => a + (Number(m.total) || 0), 0) + exSum;
  const del = Number(q.total) + fees.reduce((a, x) => a + x.f.price, 0);
  const approx = isHopShop(state.shop) || !!others.length || !!exSum;
  return { others, fees, ex: exOn ? ex : [], exSum, goods, del, all: Math.round((goods + del) * 10) / 10, approx };
}
function renderCheckout(q) {
  const on = ckOn();
  form.classList.toggle("ck", on);
  form.classList.toggle("ck-last", on && wiz.step === wiz.n);
  let top = $("#ckTop");
  if (!on) { if (top) top.innerHTML = ""; const tk = $("#ckTicket"); if (tk) tk.innerHTML = ""; return; }
  if (!top) { top = document.createElement("div"); top.id = "ckTop"; top.className = "ck-top"; $("#wizBar").after(top); }
  const T = ckTotals(q), shop = state.shop, main = mgShort(shop.name), r1 = x => Math.round(x * 10) / 10;
  const ap = x => `${T.approx ? "≈ " : ""}<bdi dir="ltr">${UI.esc(money(r1(x)))}</bdi>`;
  // Où et quand
  const street = [val("dropoff_address").trim(), val("dropoff_number").trim()].filter(Boolean).join(" ");
  const apt = val("dropoff_apt").trim(), city = val("to_city") ? cityLabel(val("to_city") === OTHER ? val("to_other") : val("to_city")) : "";
  const addr = [street + (apt ? `, ${t("ckApt", { n: apt })}` : ""), city].filter(Boolean).join(" · ") || t("ckNoAddr");
  const urg = val("urgency"), sched = urg === "programmee";
  const when = sched && state.shopSched ? UI.fmtDateTime(state.shopSched) : "";
  // Les vignettes d'un magasin (photo + quantité), 5 au plus, puis « +N »
  const thumbs = list => { const sh = list.slice(0, 5), more = list.length - sh.length;
    return `<div class="ck-th">${sh.map(x => `<span class="ck-t">${x.ph ? `<img src="${UI.esc(x.ph)}"${UI.imgCors(x.ph)} alt="" loading="lazy" />` : `<i class="ck-e">${UI.esc(x.e || "🛍️")}</i>`}${x.q > 1 ? `<em>${x.q}</em>` : ""}</span>`).join("")}${more > 0 ? `<span class="ck-t more">+${more}</span>` : ""}</div>`; };
  const mine = cartLines().filter(l => !isAddon(l.p)).map(l => ({ ph: UI.safeImg(l.p.photo), q: l.qty, n: pName(l.p) }));
  const nItems = mine.reduce((a, x) => a + x.q, 0);
  const logo = UI.safeImg(shop.logo);
  const shopCard = `<div class="ck-card ck-shop"><div class="ck-row"><span class="ck-logo">${logo ? `<img src="${logo}" alt="" />` : "🛒"}</span>
      <span class="ck-grow"><b>${escHop(UI.bi(shop.name))}</b><small>${UI.esc(t(nItems === 1 ? "ckItems1" : "ckItems", { n: nItems }))}</small></span><span class="ck-price">${ap(cartTotal())}</span></div>
    ${thumbs(mine)}
    <p class="ck-names">${UI.esc(mine.map(x => (x.q > 1 ? `${x.n} ×${x.q}` : x.n)).join(" · "))} <button type="button" class="ck-link" data-ck-cart>${UI.esc(t("ckEdit"))}</button></p>
    ${T.ex.length ? `<div class="ck-also"><small>${escHop(t("ckAlso", { main }))}</small>${thumbs(T.ex.map(x => ({ ph: x.ph, q: x.q, e: x.e })))}<p class="ck-names">${UI.esc(T.ex.map(x => x.n).join(" · "))}</p></div>` : ""}</div>`;
  const otherCards = T.fees.map(({ m, f }) => `<div class="ck-card ck-shop ck-2"><div class="ck-row"><span class="ck-logo">${(sc => sc && UI.safeImg(sc.logo) ? `<img src="${UI.safeImg(sc.logo)}" alt="" />` : "🛍️")(mgSc(m.code))}</span>
      <span class="ck-grow"><b>${escHop(m.short || m.name)} <em class="ck-tag">${UI.esc(t("ckTag2"))}</em></b><small>${UI.esc(t(m.count === 1 ? "ckItems1" : "ckItems", { n: m.count }))}</small></span><span class="ck-price">${ap(Number(m.total) || 0)}</span></div>
    ${thumbs((m.lines || []).map(x => ({ ph: x.ph, q: x.q })))}
    <p class="ck-names">${UI.esc((m.lines || []).map(x => (x.q > 1 ? `${x.n} ×${x.q}` : x.n)).join(" · "))}</p>
    <p class="ck-info">➕ ${escHop(t(f.near ? "ckOther" : "ckOtherFar", { main, fee: money(f.price) }))}</p>
    <div class="ck-acts"><button type="button" class="ck-link" data-multi-go="${UI.esc(m.code)}">${UI.esc(t("ckSee"))}</button><button type="button" class="ck-link ck-del" data-multi-del="${UI.esc(m.code)}">${UI.esc(t("ckRemove"))}</button></div></div>`).join("");
  const nShops = 1 + T.others.length;
  top.innerHTML = `<div class="ck-card ck-where">
      <div class="ck-row"><span class="ck-ico">📍</span><span class="ck-grow"><small class="ck-lbl">${UI.esc(t("mcTo"))}</small><b>${UI.esc(addr)}</b></span><button type="button" class="ck-link" data-ck-edit="to">${UI.esc(t("ckEdit"))}</button></div>
      <div class="ck-sep"></div>
      <div class="ck-row"><span class="ck-ico">🛵</span><span class="ck-grow"><small class="ck-lbl">${UI.esc(t("ckWhen"))}</small>
        <span class="ck-chips"><button type="button" class="ck-chip${sched ? "" : " on"}" data-ck-when="asap">${UI.esc(t("ckAsap"))}</button><button type="button" class="ck-chip${sched ? " on" : ""}" data-ck-when="sched">${UI.esc(when || t("ckSched"))}</button></span></span></div></div>
    <h3 class="ck-h">${UI.esc(t("ckShops"))}<small>${UI.esc(nShops > 1 ? t("ckShopsN", { n: nShops }) : "")}</small></h3>
    ${shopCard}${otherCards}`;
  // Le ticket : un seul total
  let tk = $("#ckTicket");
  if (!tk) { tk = document.createElement("div"); tk.id = "ckTicket"; tk.className = "ck-ticket"; $("#quoteLines").before(tk); }
  const detOpen = form.classList.contains("ck-det");
  tk.innerHTML = `<div class="ck-l"><span>${UI.esc(t("ckArt"))}</span><b>${ap(T.goods)}</b></div>
    <div class="ck-l"><span>${UI.esc(t("ckDel", { name: main }))} <button type="button" class="ck-det-b" data-ck-det>${UI.esc(t(detOpen ? "mgClose" : "ckDetails"))}</button></span><b>${q.known ? "" : UI.esc(t("from")) + " "}<bdi dir="ltr">${UI.esc(money(q.total))}</bdi></b></div>
    ${T.fees.map(({ m, f }) => `<div class="ck-l"><span>${escHop(t("ckDel2", { name: m.short || m.name }))}</span><b>+<bdi dir="ltr">${UI.esc(money(f.price))}</bdi></b></div>`).join("")}
    <div class="ck-dash"></div>
    <div class="ck-tot"><span>${UI.esc(t("gtTotal"))}</span><b>${ap(T.goods + T.del)}</b></div>
    <small>${UI.esc(t(isHopShop(shop) ? "ckNote" : "ckNote2"))}</small>
    ${shopPrepay() ? "" : `<p class="ck-safe">${UI.esc(t("ckSafe"))}</p>`}`;
  if (wiz.step === wiz.n) {
    const lbl = t("ckGo", { total: (T.approx ? "≈ " : "") + money(T.all) });
    $("#submitBtn").textContent = lbl;
    $("#mobileTotal").textContent = (T.approx ? "≈ " : "") + money(T.all);
    $("#mobileLbl").textContent = t("gtTotal");
    // (le total compte déjà les articles : plus de « + articles … » en dessous)
    $("#mobileHint").classList.add("hidden");
  }
}
form.addEventListener("click", e => {
  const ed = e.target.closest("[data-ck-edit]"), wh = e.target.closest("[data-ck-when]"), ca = e.target.closest("[data-ck-cart]"), dt = e.target.closest("[data-ck-det]");
  if (!ed && !wh && !ca && !dt) return;
  e.preventDefault();
  if (ca) return openCart();
  if (dt) { form.classList.toggle("ck-det"); return renderQuote(); }
  if (ed) { wizGo(1, true); requestAnimationFrame(() => { const fs = form.querySelector(".fs-to"); if (fs) nativeScrollIntoView.call(fs, { block: "start", behavior: "smooth" }); }); return; }
  const v = wh.dataset.ckWhen === "asap" ? "asap" : "programmee";
  const r = form.querySelector(`input[name=urgency][value=${v}]`);
  if (r && !r.checked) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }
  // Programmer : le jour et l'heure se choisissent sur l'écran d'avant
  if (v === "programmee") { wizGo(1, true); requestAnimationFrame(() => { const fs = form.querySelector(".fs-when"); if (fs) nativeScrollIntoView.call(fs, { block: "center", behavior: "smooth" }); }); }
  else renderQuote();
});
// Carte « Le livreur avance vos courses » : espèces / Bit et l'appoint choisis directement ici (mêmes champs que l'étape paiement)
$("#goodsModeBox").addEventListener("click", e => {
  const pay = e.target.closest("[data-gm-pay]"), nb = e.target.closest("[data-gm-note]");
  if (!pay && !nb) return;
  e.preventDefault();
  if (pay) {
    if (pay.classList.contains("off")) return;
    const r = form.querySelector(`input[name=payment_method][value=${pay.dataset.gmPay}]`);
    if (r) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }
  } else form.cash_note.value = nb.dataset.gmNote;
  renderCash();
  renderQuote();
});
$("#cashNotes").addEventListener("click", e => {
  const b = e.target.closest("[data-cash-note]");
  if (!b) return;
  form.cash_note.value = b.dataset.cashNote;
  renderCash();
});

// --- Rayons à cocher (pharmacie, tabac & alcool, boulangerie, makolet) : pour les magasins qui n'ont pas
// encore leur catalogue. state.pharma = { "pharm:huggies|2": 1, "tabac:marlboro|0": 2 } (rayon:produit|variante → quantité)
const rayonRe = r => new RegExp(r.re, "i");
// Le rayon de la commande : celui de la tuile choisie ; sans tuile, celui du magasin de départ (d'après son nom)
function rayonOn() {
  if (!window.Rayons || proShopOn()) return null;
  const k = Rayons.byKind(state.homeKind);
  const p = state.pick.from, name = p ? String(p.brand || p.label || "") : "";
  const r = k || (!state.homeKind && name && Rayons.ALL.find(x => rayonRe(x).test(name))) || null;
  return r && val("service") === "achat" ? r : null;
}
const pharmaOn = () => !!rayonOn();
// Rayon choisi par sa tuile (pharmacie, tabac, makolet, bébé…) : le client ne choisit pas le magasin,
// le livreur va au plus proche de l'adresse de livraison (ouvert). Pas d'adresse de départ à remplir.
const nearMode = () => !!state.homeKind && RAYON_KINDS.includes(state.homeKind) && !state.shop && val("service") === "achat";
// Le magasin du rayon le plus proche de l'adresse de livraison (3 km au plus) : le point Waze du livreur
const NEAR_CAT = { pharm: "pharm", tabac: "kiosk", bakery: "breakfast", shop: "super", baby: "baby", pets: "pet", home: "home", gift: "flower" };
// (patron, 11/12 : « ice coffee roladin ir yamim » écrit dans « J'achète pour vous », le livreur n'avait pas l'adresse de Roladin)
// Le client nomme un commerce dans sa liste : on lui propose ses adresses (annuaire), la choisie devient le départ
// (Waze direct pour le livreur ; prix d'un vrai achat en boutique s'il ne s'agit pas du rayon : makolet, tabac…)
let brandHintQ = "";
const brandHintOn = () => val("service") === "achat" && !state.shop && (nearMode() || (form.nearest_store && form.nearest_store.checked));
const brandHintShown = () => { const b = $("#brandHint"); return !!(b && !b.classList.contains("hidden")); };
const bhAddr = p => [p.streetName, p.housenumber].filter(Boolean).join(" ") || cityLabel(p.cityId || CONFIG.homeCity);
async function refreshBrandHint() {
  const box = $("#brandHint");
  if (!box) return;
  const txt = [val("shopping_list"), val("what_item")].join(" ").trim();
  if (!brandHintOn() || txt.length < 4 || !window.Places || !Places.brandsIn) {
    brandHintQ = ""; state.brandList = []; if (!brandHintOn()) state.nearPick = null; return renderBrandHint();
  }
  if (txt === brandHintQ) return;
  brandHintQ = txt;
  const list = await Places.brandsIn(txt, state.toPoint || state.pick.to, I18N.lang).catch(() => []);
  if (txt !== brandHintQ) return;
  const was = (state.brandList || [])[0];
  state.brandList = list;
  if (!list.length || (was && list[0].brand !== was.brand)) { state.brandNo = false; }
  if (state.nearPick && !list.some(p => p.lat === state.nearPick.lat && p.lon === state.nearPick.lon)) { state.nearPick = null; renderQuote(); }
  renderBrandHint();
}
function renderBrandHint() {
  const box = $("#brandHint");
  if (!box) return;
  const list = state.brandList || [];
  if (!list.length || state.brandNo) { box.classList.add("hidden"); box.innerHTML = ""; return; }
  const on = p => state.nearPick && p.lat === state.nearPick.lat && p.lon === state.nearPick.lon;
  box.classList.remove("hidden");
  // Le nom court de l'enseigne dans la langue du client (« Roladin », « רולדין »), sans la ville
  const latin = I18N.lang !== "he", parts = list.flatMap(p => String(p.brand).split(" · "));
  const title = (parts.find(x => /[a-z]/i.test(x) === latin) || parts[0]).replace(/\s+(netanya|נתניה)$/i, "");
  const far = !(state.toPoint || state.pick.to);
  const dist = p => (far || p.km == null ? "" : " · " + (p.km < 0.975 ? Math.max(50, Math.round(p.km * 20) * 50) + " m" : p.km.toFixed(1).replace(".", ",") + " km"));
  box.innerHTML = `<p class="bh-t">${UI.esc(t("bhTitle", { name: title }))}</p><div class="bh-list">${list.map((p, i) =>
    `<button type="button" class="bh-opt${on(p) ? " on" : ""}" data-bh="${i}" aria-pressed="${on(p)}"><b>${UI.esc(p.brand)}</b><small>${UI.esc(bhAddr(p) + dist(p))}</small></button>`).join("")}
    <button type="button" class="bh-opt bh-no" data-bh="no">${UI.esc(t("bhNo"))}</button></div>`;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-bh]");
  if (!b) return;
  const p = (state.brandList || [])[Number(b.dataset.bh)];
  if (b.dataset.bh === "no" || !p) { state.nearPick = null; state.brandNo = true; renderBrandHint(); renderQuote(); return; }
  showError("");
  if (!nearMode()) {
    // « Le plus proche de chez moi » coché : ce commerce devient simplement l'adresse de départ
    form.nearest_store.checked = false; applyNearest();
    onPlacePicked("from", Object.assign({}, p, { label: p.label }));
    state.brandList = []; renderBrandHint(); renderQuote(); return;
  }
  state.nearPick = p; renderBrandHint(); renderQuote();
});
async function nearestShop(kind, at) {
  if (!window.Enseignes || !at || at.lat == null || !NEAR_CAT[kind]) return null;
  try {
    const items = await Promise.race([Enseignes.list(NEAR_CAT[kind], { lat: at.lat, lon: at.lon }, I18N.lang), new Promise(r => setTimeout(() => r([]), 6000))]);
    // (patron, 30/11 : « en ville, on a des magasins de travaux ») le client n'a pas choisi de magasin : on prend d'abord un
    // magasin en ville ; la zone industrielle (Home Center…) seulement s'il n'y a rien en ville à moins de 3 km
    const city = (at && (at.cityId || at.city)) || cityOf("to") || CONFIG.homeCity;
    const all = (items || []).filter(x => x.lat != null).map(x => Object.assign({}, x, { km: Places.km(at, x) })).filter(x => x.km <= 3).sort((a, b) => a.km - b.km);
    const inZone = x => { try { return !!Pricing.areaOf(CONFIG, city, { lat: x.lat, lon: x.lon }); } catch (e) { return false; } };
    return all.find(x => !inZone(x)) || all[0] || null;
  } catch (e) { return null; }
}
const NEAR_FR = { pharm: "Pharmacie", tabac: "Kiosque / tabac", bakery: "Boulangerie", shop: "Makolet / supermarché", baby: "Magasin bébé ou pharmacie", pets: "Animalerie", home: "Quincaillerie / bazar", gift: "Fleuriste" };
const phName = x => (I18N.lang === "he" ? x.he : x.fr) || x.fr || x.he || "";
const NEAR_HE = { pharm: "בית מרקחת", tabac: "קיוסק", bakery: "מאפייה", shop: "מכולת / סופר", baby: "חנות תינוקות או בית מרקחת", pets: "חנות חיות", home: "כלי בית / בזאר", gift: "חנות פרחים" };
// Produit Carrefour des rayons (importé du site, id « cf… ») : le livreur le prend chez Carrefour
const isCfItem = x => /^cf\d+$/.test(String((x && x.id) || ""));
// Grands magasins HOP! proposés depuis la makolet (« Faites vos vraies courses »)
const MAK_BIG = [["HOPCARREFOUR", "Carrefour", "קרפור"], ["HOPBOOOM", "BOOOM", "BOOOM"], ["HOPMAXSTOCK", "Max Stock", "מקס סטוק"], ["HOPRAMILEVY", "Rami Lévy", "רמי לוי"], ["HOPVICTORY", "Victory", "ויקטורי"]];
const rayonHasCf = () => { try { const r = rayonOn(); return !!r && rayonPicked(r).some(([k]) => /^cf\d+/.test(k.slice(r.id.length + 1))); } catch (e) { return false; } };
// Où le livreur achète les articles du rayon : le magasin choisi, sinon le plus proche du client
function rayonWhere(r) {
  const f = state.pick.from, name = f && !nearMode() ? String(f.brand || f.label || "").trim() : "";
  if (name) return name;
  return t("phWhereNear", { shop: (I18N.lang === "he" ? NEAR_HE : NEAR_FR)[r.kind] || t("phWhereShop") });
}
// Mode patron : d'où vient la photo de l'article (seulement sur le téléphone du patron)
function rayPicSrc(x) {
  const ph = String(x.photo || "");
  if (/cloudfront\.net\//.test(ph)) return ["ok", "📷 Vraie photo"];
  if (/booomisrael/.test(ph)) return ["ok", "📷 Photo BOOOM"];
  if (/cdn\.shopify/.test(ph)) return ["ok", "📷 Photo du magasin"];
  if (/^(data:image|rp:)/.test(ph)) return ["ok", "📷 Votre photo"];
  return ["no", "⚠️ Pas de vraie photo"];
}
const rayonPicked = r => Object.entries(state.pharma).filter(([k, q]) => q > 0 && k.startsWith(r.id + ":"));
// Produit + variante d'une clé « rayon:produit|variante » ; son prix indicatif et sa place (la variante peut avoir les siens)
function rayonEntry(r, k) {
  const [id, o] = k.slice(r.id.length + 1).split("|"), x = r.items.find(i => i.id === id);
  if (!x) return null;
  const v = x.opt && x.opt[Number(o)];
  // pb : prix caché (tabac), compté dans le total mais jamais affiché sur le produit
  return { x, v, p: (v && v.p) || x.p || null, pb: (v && v.pb) || x.pb || null, sz: (v && v.sz) || x.sz || 1 };
}
const PI = CONFIG.pricing.purchaseItems || { included: 10, max: 24, extraCourier: 1, extraHop: 1, topcase: 30 };
const rayonUnits = () => { const r = rayonOn(); return r ? rayonPicked(r).reduce((a, [, q]) => a + q, 0) : 0; };
const rayonPlace = () => { const r = rayonOn(); return r ? rayonPicked(r).reduce((a, [k, q]) => a + q * ((rayonEntry(r, k) || {}).sz || 1), 0) : 0; };
// Ce que coûteront les articles au magasin (fourchette, prix indicatifs ; le tabac n'a pas de prix)
function rayonGoods() {
  const r = rayonOn();
  if (!r) return null;
  let lo = 0, hi = 0, mid = 0, any = false;
  rayonPicked(r).forEach(([k, q]) => { const e = rayonEntry(r, k), p = e && (e.p || e.pb); if (p) { lo += p[0] * q; hi += p[1] * q; mid += priceMid(p) * q; any = true; } });
  return any ? { lo, hi, mid } : null;
}
// Un seul prix indicatif affiché (le milieu de la fourchette relevée en magasin) ; le maximum (hi) sert au budget
const priceMid = p => Math.round((Number(p[0]) + Number(p[1])) / 2);
const priceTxt = p => `${priceMid(p)} ₪`;
// « Acheter pour moi » sans partenaire : le client paie la course d'avance par Bit (ça l'engage), le livreur avance
// les articles (au plus le budget), envoie la photo du ticket, et le client lui envoie le montant exact avant la
// livraison (goods_after). Au plus 200 ₪ d'articles, 100 ₪ tant que le client a moins de 3 courses livrées (la base
// vérifie aussi). En espèces : le client paie la course + le ticket exact à la livraison.
const goodsPrepay = () => val("service") === "achat" && !proShopOn() && val("goods_mode") !== "self";
const goodsAfter = () => goodsPrepay() && val("payment_method") !== "cash";
const goodsCap = () => ADVANCE_MAX;   // (patron, 14/11 : le livreur avance au plus 100 ₪, même pour un client fidèle)
// (le haut des fourchettes, mais ramené au plafond quand ce que le client voit, le prix du milieu, y entre : sinon un
// nouveau client était bloqué à 105 ₪ pour 84 ₪ d'articles affichés, sans pouvoir baisser)
const goodsMin = () => { const g = rayonGoods(); if (!g) return 0; const hi = Math.ceil(g.hi), cap = goodsCap(); return hi > cap && Math.ceil(g.mid) <= cap ? cap : hi; };
const goodsBudget = () => Math.max(goodsMin(), Math.round(parseFloat(val("budget")) || 0));
const capVars = () => ({ cap: money(goodsCap()), more: goodsCap() < 200 ? t("gmCapNew") : "" });
function renderGoodsMode(q) {
  const box = $("#goodsModeBox"), achat = val("service") === "achat" && !proShopOn(), pre = achat && goodsPrepay();
  box.classList.toggle("hidden", !achat);
  box.classList.toggle("gm-pre", pre);
  if (!achat) return;
  // Le maximum des articles suit les produits cochés (prix indicatifs les plus hauts) tant que le client ne l'a pas changé
  // (jamais moins que les produits cochés : le chiffre affiché est celui payé)
  if (document.activeElement !== form.budget && (form.budget.dataset.manual !== "1" || (parseFloat(val("budget")) || 0) < goodsMin())) form.budget.value = goodsMin() || "";
  const sum = $("#goodsSum");
  if (!pre) { sum.innerHTML = `<p class="notice">${UI.esc(t("budgetNote"))}</p>`; return; }
  const b = goodsBudget(), cap = goodsCap(), over = b > cap, cash = val("payment_method") === "cash";
  // Espèces (même règle que les catalogues) : le livreur avance les articles, le client paie la course + le ticket exact
  // à la livraison ; total ≤ plafond des espèces, et seulement après une 1re course livrée
  const cashErr = !cash ? "" : b + Number(q.total) > cashMax() + CASH_SLACK ? t("errCashMax", { max: money(cashMax()) }) : "";
  form.budget.closest("label").querySelector("span").textContent = t("gmGoods") + " (₪)";
  // « Le livreur avance vos courses » : 3 étapes, le total à payer, puis espèces / Bit et l'appoint, au même endroit
  const g = rayonGoods(), mid = g ? Math.round(g.mid) : 0, ride = Number(q.total) || 0;
  const cashOff = b + ride > cashMax() + CASH_SLACK, note = Number(form.cash_note.value) || 0;
  const notes = [50, 100, 200].filter(n => n >= (mid || b) + ride);
  const step = (n, txt) => `<div class="gm-st"><span>${n}</span><p>${txt}</p></div>`;
  const strong = (txt, bold) => UI.esc(txt).replace(UI.esc(bold), `<b>${UI.esc(bold)}</b>`);
  sum.innerHTML = `<div class="gm-steps">
      ${step(1, b ? strong(t("gmStep1", { max: money(b) }), money(b)) : UI.esc(t("gmGoodsFree")))}
      ${step(2, UI.esc(t("gmStep2")))}
      ${step(3, UI.esc(t(cash ? "gmStep3Cash" : "gmStep3Bit")))}
    </div>
    <div class="gm-total">
      <div><span>🛵 ${UI.esc(t("gmRide"))}</span><b dir="ltr">${money(ride)}</b></div>
      <div><span>🧾 ${UI.esc(t("gmArts"))}</span><b class="o" dir="ltr">${mid ? "≈ " + money(mid) : b ? "≤ " + money(b) : "—"}</b></div>
      <div class="tot"><span>${UI.esc(t("gmToPay"))}</span><b dir="ltr">${mid ? "≈ " + money(mid + ride) : b ? "≤ " + money(b + ride) : money(ride)}</b></div>
    </div>
    <span class="kind-label">${UI.esc(t("gmPayQ"))}</span>
    <div class="gm-pays">
      <button type="button" class="gm-pay${cash ? " on" : ""}${cashOff ? " off" : ""}" data-gm-pay="cash"><i>💵</i>${UI.esc(t("gmCash"))}</button>
      <button type="button" class="gm-pay${!cash ? " on" : ""}" data-gm-pay="bit"><i>📱</i>${UI.esc(t("gmBit"))}</button>
    </div>
    ${cashOff ? `<small class="gm-cap bad">${UI.esc(t("gmCashOff", { max: money(cashMax()) }))}</small>` : ""}
    ${cash && !cashOff ? `<span class="kind-label">${UI.esc(t("gmChangeQ"))}</span>
      <div class="gm-notes"><button type="button" class="ch-chip${!note ? " on" : ""}" data-gm-note="0">${!note ? "✓ " : ""}${UI.esc(t("gmExact"))}</button>${notes.map(n =>
        `<button type="button" class="ch-chip${note === n ? " on" : ""}" data-gm-note="${n}">${note === n ? "✓ " : ""}${UI.esc(t("gmNote", { n: money(n) }))}</button>`).join("")}</div>
      <p class="gm-ok">${UI.esc(note ? t("gmOkNote", { change: money(Math.max(0, note - (mid || b) - ride)) }) : t("gmOkExact"))}</p>` : ""}
    ${cashErr && !cashOff ? `<small class="gm-cap bad">${UI.esc(cashErr)}</small>` : ""}
    <small class="gm-how">${UI.esc(t("gmBudgetLine", { max: b ? money(b) : "—" }))}</small>
    <small class="gm-cap${over ? " bad" : ""}">${UI.esc(t(over ? "errGoodsCap" : "gmCap", capVars()))}</small>`;
}
function pharmaLines() {
  const r = rayonOn();
  if (!r) return [];
  return rayonPicked(r).map(([k, q]) => {
    const e = rayonEntry(r, k);
    if (!e) return null;
    // (le prix indicatif aide le livreur à voir un prix anormal ; « ×N » reste en fin de ligne : la base compte les articles)
    return `${e.x.e} ${phName(e.x)}${e.v ? " · " + phName(e.v) : ""}${isCfItem(e.x) ? " [Carrefour]" : ""}${e.p || e.pb ? ` (≈ ${priceTxt(e.p || e.pb)})` : ""} ×${q}`;
  }).filter(Boolean);
}
// Tabac / alcool cochés : les cases « 18 ans et plus » suivent
function rayonAdult() {
  const r = rayonOn();
  if (!r) return;
  const kinds = new Set(rayonPicked(r).map(([k]) => (Rayons.items(r).find(i => i.id === k.slice(r.id.length + 1).split("|")[0]) || {}).adult).filter(Boolean));
  // Coché par les produits du rayon, décoché quand ils partent (un autre rayon, un article enlevé) ; ce que le
  // client a coché lui-même reste
  const auto = state.adultAuto || (state.adultAuto = {});
  [["tabac", form.has_tobacco], ["alcool", form.has_alcohol]].forEach(([k, f]) => {
    if (kinds.has(k)) { if (!f.checked) { f.checked = true; auto[k] = true; } }
    else if (auto[k]) { f.checked = false; auto[k] = false; }
  });
  syncAdult();
}
// Ce que lit le livreur : les produits cochés, puis ce que le client a écrit
const shopListText = () => pharmaLines().concat(val("shopping_list").trim() ? [val("shopping_list").trim()] : []).join("\n");
// Une heure écrite dans le mot au livreur (« à partir de 16 h ») : dite tout de suite, et envoyée comme « pas avant »
function noteNotBefore() { return val("urgency") === "programmee" ? null : UI.noteTime(val("notes")); }
function renderNoteTime() {
  const d = noteNotBefore(), el = $("#noteTime");
  el.classList.toggle("hidden", !d);
  el.textContent = d ? t("noteTime", { time: UI.fmtTime(d) }) : "";
}
// Article sans photo : le petit logo du commerce (jamais une illustration au hasard), sinon l'illustration par nom
// Produit sans photo (patron, 22/11 : « tu mets des fictifs qui ressemblent, pas le carré HOP! ») : un dessin 3D de l'appli
// (img/qc/…) choisi d'après le nom du produit (français ou hébreu), puis d'après son rayon
const QC_ART = [
  [/acamol|advil|nurofen|paracétamol|paracetamol|ibupro|aspirin|optalgin|דקסמול|אקמול|אדוויל|נורופן|כדור|קפסול|comprim|sirop|סירופ|vitamine|ויטמין|antihist|pastille|לכסני/i, "pill"], [/thermom|מדחום/i, "thermometer"], [/pansement|plaster|פלסטר/i, "bandage"],
  [/avocat|avocado|אבוקדו/i, "avocado"], [/[ée]chalote|oignon|onion|בצל|שאלוט/i, "onion"], [/\bail\b|garlic|שום/i, "garlic"],
  [/tomate|tomato|עגבני|רסק/i, "tomato"], [/concombre|cornichon|מלפפון/i, "cucumber"], [/carotte|גזר/i, "carrot"], [/pomme de terre|potato|תפוח אדמה|תפו"א/i, "potato"],
  [/poivron|פלפל/i, "bellpepper"], [/champignon|פטרי/i, "mushroom"], [/brocoli|ברוקולי/i, "broccoli"], [/salade|laitue|חסה|עלים/i, "leafy"], [/ma[ïi]s|corn|תירס/i, "corn"],
  [/herbe|persil|coriandre|menthe|aneth|תבלין|פטרוזיליה|כוסברה|נענע/i, "herb"], [/citron|לימון/i, "lemon"], [/orange|clementine|mandarine|תפוז|קלמנטינה/i, "orange"],
  [/banane|בננ/i, "banana"], [/pomme|תפוח/i, "apple"], [/raisin sec|raisin|ענב/i, "grapes"], [/fraise|תות/i, "strawberry"], [/mangue|מנגו/i, "mango"], [/past[eè]que|אבטיח/i, "watermelon"],
  [/olive|זית/i, "olive"], [/baguette|באגט/i, "baguette"], [/croissant|קרואסון/i, "croissant"], [/bagel|בייגל/i, "bagel"], [/pita|laffa|tortilla|פית|לאפה|טורטיה/i, "flatbread"],
  [/pain|petits pains|brioche|challah|לחם|לחמני|חלה/i, "bread"], [/cookie|biscuit|petit-beurre|עוגי|ביסקוויט/i, "cookie"], [/g[âa]teau|cake|עוג/i, "shortcake"], [/gaufre|wafer|waffle|וופל/i, "waffle"], [/c[ée]r[ée]ale|cornflakes|muesli|granola|דגני|קורנפלקס|גרנולה/i, "bowl"],
  [/chocolat|שוקולד/i, "chocolate"], [/bonbon|candy|sucette|סוכרי|ממתק|טופי/i, "candy"], [/chips|bamba|bissli|במבה|ביסלי|צ'יפס|חטיף/i, "popcorn"], [/bretzel|pretzel|בייגלה/i, "pretzel"],
  [/cacahu[eè]te|arachide|בוטנ/i, "peanuts"], [/noix|amande|pistache|noisette|אגוז|שקד|פיסטוק/i, "nut"], [/miel|דבש/i, "honey"], [/confiture|pâte à tartiner|ריבה|ממרח/i, "jar"],
  [/fromage|cheddar|mozzarella|feta|bulgare|ricotta|גבינ|צפתית|מוצרלה/i, "cheese"], [/yaourt|yogourt|dessert lact|יוגורט|מעדן|דנונה/i, "yogurt"], [/beurre|חמאה/i, "butter"],
  [/lait|milk|חלב/i, "milk"], [/[œo]uf|ביצ/i, "egg"], [/poulet|dinde|schnitzel|עוף|הודו|שניצל|פרגית/i, "chicken"], [/thon|saumon|poisson|sardine|hareng|טונה|סלמון|דג|הרינג/i, "fish"],
  [/viande|b[œo]uf|steak|entrec[ôo]te|saucisse|kebab|בשר|בקר|אנטריקוט|נקניק|קבב/i, "meat"], [/riz|אורז/i, "rice"], [/p[âa]tes|spaghetti|nouilles|noodles|פסטה|ספגטי|אטריות|נודלס/i, "spaghetti"],
  [/semoule|couscous|farine|flocons|avoine|quaker|קמח|סולת|קוסקוס|שיבולת/i, "bowl"], [/conserve|haricot|pois chiche|lentille|שימור|חומוס|שעועית|עדשים/i, "canned"],
  [/huile|שמן/i, "olive"], [/sel\b|מלח/i, "salt"], [/sucre|סוכר/i, "salt"], [/[ée]pice|paprika|cumin|curcuma|תבלינ/i, "herb"],
  [/caf[ée]|נס קפה|קפה/i, "coffee"], [/th[ée]\b|infusion|תה|חליטה/i, "tea"], [/jus|nectar|מיץ|נקטר/i, "juice"], [/eau|soda|מים|סודה/i, "water"],
  [/cola|boisson|limonade|schweppes|sprite|fanta|משקה|קולה/i, "cupstraw"], [/vin\b|יין/i, "wine"], [/glace|גליד|ארטיק/i, "icecream"], [/surgel|קפוא/i, "snowflake"],
  [/couche|lingette|b[ée]b[ée]|חיתול|מגבונ|תינוק/i, "baby"], [/brosse à dents|dentifrice|משחת שיניים|מברשת שיניים/i, "toothbrush"],
  [/shampo|apr[èe]s-shampo|gel douche|cr[èe]me|lotion|d[ée]odorant|שמפו|מרכך שיער|קרם|תחליב|דאודורנט/i, "lotion"], [/savon|סבון/i, "soap"],
  [/papier|mouchoir|essuie|serviette|טואלט|ממחטות|מגבות נייר|מפיות|טישו/i, "paper"], [/[ée]ponge|chiffon|lavette|ספוג|מטלית/i, "sponge"],
  [/javel|nettoyant|d[ée]tergent|lessive|adoucissant|vaisselle|spray|אקונומיקה|ניקוי|כביסה|מרכך|כלים|ספריי|מסיר/i, "bubbles"],
  [/sac poubelle|poubelle|שקיות אשפה|אשפה/i, "wastebasket"], [/bougie|נר/i, "candle"], [/pile|battery|סוללות/i, "battery"], [/ampoule|נורה/i, "bulb"],
  [/assiette|soupi[èe]re|bol|plat|צלחת|קערה|מרקיה/i, "plate"], [/verre|tasse|gobelet|pichet|carafe|כוס|קנקן/i, "tumbler"], [/couvert|cuill|fourchette|סכו"ם|כפית|מזלג/i, "spoon"],
  [/chat|חתול/i, "cat"], [/chien|כלב/i, "dog"], [/chaussette|גרב/i, "socks"], [/couverture|plaid|שמיכה/i, "yarn"]];
const QC_CAT = [[/fruit|légume|ירק|פיר/i, "apple"], [/viande|poisson|בשר|דג/i, "meat"], [/lait|laitier|fromage|חלב/i, "milk"], [/pain|gâteau|boulang|לחם|מאפ/i, "bread"],
  [/épicerie|מזווה/i, "canned"], [/snack|douceur|חטיף|מתוק/i, "cookie"], [/boisson|café|eau|משק|מים/i, "cupstraw"], [/surgel|קפוא/i, "snowflake"],
  [/hygi|beaut|טיפוח/i, "lotion"], [/maison|ménage|ניקיון|בית/i, "bubbles"], [/bébé|תינוק/i, "baby"]];
const qcKeyOf = nm => { const h = QC_ART.find(([rx]) => rx.test(String(nm || ""))); return h ? h[1] : ""; };
const RAY_ART = { pharm: "pill", pharmacy: "pill", baby: "baby", home: "bubbles", bakery: "bread", shop: "cart", super: "cart" };
function qcArt(p) {
  const nm = String((p && p.name) || ""), hit = QC_ART.find(([rx]) => rx.test(nm));
  let k = hit && hit[1];
  if (!k) { const c = ((state.catalog && state.catalog.categories) || []).find(x => x.id === p.category_id); const ch = c && QC_CAT.find(([rx]) => rx.test(c.name || "")); k = ch && ch[1]; }
  return k ? `<span class="item-art qc-art"><img src="img/qc/${k}.webp" alt="" loading="lazy" /></span>` : "";
}
function shopArt(p) {
  const qa = qcArt(p);
  if (qa) return qa;
  const logo = state.shop && UI.safeImg(state.shop.logo);
  return logo ? `<span class="item-art logo-art"><img src="${logo}" alt="" loading="lazy" /></span>` : UI.itemArt(p.name, state.shop && state.shop.kind);
}
const notesText = () => (val("service") === "achat" ? val("notes").trim()
  : pharmaLines().concat(whatTxt() ? [`📦 ${t("whatNote")} : ${whatTxt()}`] : [], posteIdOn() ? [POSTE_ID_NOTE] : [], smsNote(), val("notes").trim() ? [val("notes").trim()] : []).join("\n"));
// SMS de la poste collé ou partagé : il part tel quel avec la course (le livreur et le patron ont les liens cliquables)
function smsNote() {
  const sms = val("service") === "retrait" && form.parcel_sms ? form.parcel_sms.value.trim() : "";
  return sms ? [`📩 SMS de la poste :\n${sms.slice(0, 900)}`] : [];
}
// (pour le livreur et le patron, en français comme leur appli, avec l'hébreu)
const POSTE_ID_NOTE = "🪪 POSTE : passer D'ABORD chez le client prendre sa vraie carte d'identité (et la procuration signée), puis la poste, puis rapporter le colis + la carte au client (aller-retour) · קודם לאסוף מהלקוח את תעודת הזהות המקורית";
// Rayon façon grande appli de courses : recherche, rubriques en une ligne collante, produits en grille (3 par ligne)
const phNorm = x => String(x || "").toLowerCase().normalize("NFD").replace(/[̀-֑ͯ-ׇ]/g, "");
function renderPharma() {
  const box = $("#pharmaBox"), r = rayonOn();
  box.classList.toggle("hidden", !r);
  if (!r) return;
  const rEdit = bossEditOn();
  let cats = Rayons.cats(r), items = rEdit ? r.items.filter(i => !r.cats.some(c => c.id === i.c && c.hidden)) : Rayons.items(r);
  // Makolet (patron, 12/11) : la page ne montre QUE les produits de base de la makolet (livraison seule, sans supplément) ;
  // tout le reste (produits de supermarché, au prix du magasin) est dans un 2e onglet, jamais mélangé.
  // Makolet (patron, 15/11) : seulement les petits produits de tous les jours ; les produits Carrefour restent dans « HOP! chez Carrefour »
  if (r.kind === "shop") { items = items.filter(x => !isCfItem(x)); cats = cats.filter(c => items.some(x => x.c === c.id)); }
  const split = false;
  const src = split ? (state.phSrc === "cf" ? "cf" : "mak") : "";
  // (patron, 22/11 : « même disposition pour tous les magasins, comme Rami Lévy ») : cartes à grande photo, 2 par ligne ;
  // un produit sans photo prend un dessin qui lui ressemble (le tabac reste une liste sans image : la loi)
  if (r.id !== "tabac") items = items.map(x => (x.img || UI.safeImg(x.photo)) ? x : Object.assign({}, x, { img: qcKeyOf(`${x.fr} ${x.he}`) || RAY_ART[r.kind] || RAY_ART[r.id] || "cart" }));
  const allItems = items;
  if (src) { items = items.filter(x => (src === "cf") === isCfItem(x)); cats = cats.filter(c => items.some(x => x.c === c.id)); }
  if (!cats.some(c => c.id === state.pharmaCat)) state.pharmaCat = (cats[0] || {}).id;
  // Le cadre (avec la recherche) n'est construit qu'une fois par rayon : on peut taper sans perdre le clavier
  if (box.dataset.ray !== r.id || !box.querySelector(".ph-shell")) {
    state.phQ = "";
    box.innerHTML = `<div class="ph-shell"><div class="ph-top"></div>
      <label class="ph-search"><span aria-hidden="true">🔎</span><input type="search" data-ph-q enterkeyhint="search" autocomplete="off" /></label>
      <div class="ph-rest"></div></div>`;
    box.dataset.ray = r.id; box.dataset.top = ""; box.dataset.rest = "";
  }
  const qIn = box.querySelector("[data-ph-q]");
  qIn.placeholder = t("phSearchPh");
  // Image d'un produit ou d'une catégorie : photo du patron, sinon pictogramme, sinon emoji
  const pic = x => (UI.safeImg(x.photo) ? `<img src="${UI.safeImg(x.photo)}" alt="" loading="lazy" />` : x.img ? `<img src="img/qc/${x.img}.webp" alt="" loading="lazy" />` : `<i>${x.e}</i>`);
  const picked = rayonPicked(r), n = picked.reduce((a, [, q]) => a + q, 0);
  const inCat = c => picked.filter(([k]) => (r.items.find(i => i.id === k.slice(r.id.length + 1).split("|")[0]) || {}).c === c).reduce((a, [, q]) => a + q, 0);
  const key = (x, o) => `${r.id}:${x.id}|${o}`;
  const top = `<div class="ph-head"><b>${UI.esc(phName(r.title))}</b><small>${UI.esc(t(val("service") === "achat" ? "phSub" : "phSubNotes"))}</small>${r.id === "tabac" ? "" : `<button type="button" class="ph-share" data-share-ray="${UI.esc(r.id)}" aria-label="${UI.esc(t("shareShop"))}">${SHARE_SVG}</button>`}</div>
    ${state.boss ? rayBossBar(r) : ""}
    ${val("service") === "achat" ? `<p class="ph-where">🛵 ${UI.esc(t("phWhere"))} <b dir="auto">${UI.esc(rayonWhere(r))}</b>${(r.kind !== "shop" && (src ? src === "cf" : r.items.some(isCfItem))) ? `<small>${UI.esc(t("phWhereCf"))}</small>` : ""}</p>` : ""}
    ${src ? `<div class="ph-src-tabs" role="tablist"><button type="button" role="tab" class="${src === "mak" ? "on" : ""}" data-ph-src="mak"><b>${UI.esc(t("phSrcMak"))}</b><small>${UI.esc(t("phSrcMakS"))}</small></button><button type="button" role="tab" class="${src === "cf" ? "on" : ""}" data-ph-src="cf"><b>${UI.esc(t("phSrcCf"))}</b><small>${UI.esc(t("phSrcCfS"))}</small></button></div>` : ""}
    ${rayonMeter(n)}`;
  // Recherche : dans tout le rayon (français et hébreu), sinon la rubrique choisie
  const q = phNorm((state.phQ || "").trim());
  const shown = q ? items.filter(x => phNorm(x.fr + " " + x.he + " " + (x.opt || []).map(o => o.fr + " " + o.he).join(" ")).includes(q)) : items.filter(x => x.c === state.pharmaCat);
  const cur = cats.find(c => c.id === state.pharmaCat);
  const rows = shown.length > 0 && shown.every(x => !x.img && !UI.safeImg(x.photo));
  // Makolet (patron, 16/11) : seulement l'essentiel de la makolet à l'écran (6 par rubrique, + ce qui est déjà dans le panier) ;
  // le reste s'ouvre au toucher ou se trouve par la recherche. Pour les vraies courses : les grands magasins HOP!.
  const MAK_MAX = 6, mak = r.kind === "shop" && !rEdit;
  state.makAll = state.makAll || {};
  const inCart = x => (x.opt || [0]).some((o, i) => state.pharma[key(x, i)]);
  const list = mak && !q && !state.makAll[state.pharmaCat] && shown.length > MAK_MAX ? shown.filter((x, i) => i < MAK_MAX || inCart(x)) : shown;
  const makMore = shown.length - list.length;
  const bigs = mak ? MAK_BIG.filter(([code]) => (state.showcase || []).some(x => x.code === code)) : [];
  const bigHtml = bigs.length ? `<div class="mak-big"><b>${UI.esc(t("makBigT"))}</b><small>${UI.esc(t("makBigS"))}</small><div class="mak-big-row">${bigs.map(([code, fr, he]) => `<button type="button" data-mak-shop="${code}"><bdi>${UI.esc(I18N.lang === "he" ? he : fr)}</bdi></button>`).join("")}</div></div>` : "";
  const card = x => {
    const sel = Number((state.pharmaOpt || {})[r.id + ":" + x.id] || 0), k = key(x, x.opt ? sel : 0), qn = state.pharma[k] || 0;
    // Prix indicatif affiché sur chaque produit (tabac compris : prix approximatif du paquet, demande du patron)
    const o = x.opt && x.opt[sel], pr = (o && o.p) || x.p || (o && o.pb) || x.pb;
    const step = qn ? `<span class="cg-qty"><button type="button" data-ph-minus="${k}" aria-label="−">−</button><b>${qn}</b><button type="button" data-ph-plus="${k}" aria-label="+">+</button></span>`
      : `<button type="button" class="cg-plus" data-ph-plus="${k}" aria-label="${UI.esc(t("cgAdd"))} ${UI.esc(phName(x))}">+</button>`;
    const sel2 = x.opt ? `<select data-ph-opt="${r.id}:${x.id}" aria-label="${UI.esc(phName(x))}">${x.opt.map((o2, i) => `<option value="${i}"${i === sel ? " selected" : ""}>${UI.esc(phName(o2))}${state.pharma[key(x, i)] ? ` (×${state.pharma[key(x, i)]})` : ""}</option>`).join("")}</select>` : "";
    // Rubrique sans images (tabac : la loi interdit les visuels) : une liste nette, une ligne par produit, prix bien visible
    if (rows) return `<div class="ph-line${qn ? " in" : ""}${x.hidden ? " off" : ""}">${rEdit ? `<button type="button" class="pl-boss" data-ray-edit="${UI.esc(x.id)}" aria-label="Modifier">${PEN_IC}</button>` : ""}<span class="pl-txt"><b>${UI.esc(phName(x))}${x.adult ? ` <i class="ph-18">18+</i>` : ""}</b>${sel2}</span>
      ${pr ? `<span class="pl-price"><b>≈ ${priceTxt(pr)}</b>${x.c === "cig" && x.id !== "cartouche" ? `<small>${UI.esc(t("phPerPack"))}</small>` : ""}</span>` : ""}
      <span class="pl-act">${step}</span></div>`;
    const src = state.boss && rEdit ? rayPicSrc(x) : null;
    return `<div class="ph-item${qn ? " in" : ""}${x.hidden ? " off" : ""}" data-ph-open="${UI.esc(x.id)}">
      <div class="ph-pic${x.photo ? " photo" : ""}${UI.extPic(x.photo) ? " pack" : ""}">${pic(x)}
        ${rEdit ? `<button type="button" class="cg-boss" data-ray-edit="${UI.esc(x.id)}" aria-label="Modifier">${PEN_IC}</button>` : ""}
        ${isCfItem(x) ? `<span class="ph-store">Carrefour</span>` : ""}
        ${qn ? `<span class="cg-qty"><button type="button" data-ph-minus="${k}" aria-label="−">−</button><b>${qn}</b><button type="button" data-ph-plus="${k}" aria-label="+">+</button></span>`
          : `<button type="button" class="cg-plus" data-ph-plus="${k}" aria-label="${UI.esc(t("cgAdd"))} ${UI.esc(phName(x))}">+</button>`}</div>
      <div class="ph-info"><span class="ph-price">${pr ? `≈ ${priceTxt(pr)}` : ""}</span>
      <b class="ph-name">${UI.esc(phName(x))}${x.adult ? ` <i class="ph-18">18+</i>` : ""}</b>
      ${src ? `<span class="ph-src ${src[0]}">${src[1]}${x.hidden ? " · 🙈 masqué" : ""}</span>` : ""}
      <span class="ph-slot">${x.opt ? `<select data-ph-opt="${r.id}:${x.id}" aria-label="${UI.esc(phName(x))}">${x.opt.map((o, i) => `<option value="${i}"${i === sel ? " selected" : ""}>${UI.esc(phName(o))}${state.pharma[key(x, i)] ? ` (×${state.pharma[key(x, i)]})` : ""}</option>`).join("")}</select>` : ""}</span></div>
    </div>`;
  };
  const rest = `<div class="ph-cats" role="tablist">${cats.map(c => { const k = inCat(c.id), on = !q && state.pharmaCat === c.id;
      return `<button type="button" class="ph-cat${on ? " on" : ""}" role="tab" data-ph-cat="${c.id}" aria-selected="${on}">${pic(c)}<span>${UI.esc(phName(c))}</span>${k ? `<em>${k}</em>` : ""}</button>`; }).join("")}</div>
    <p class="ph-cur">${q ? `<b>${UI.esc(t("phFound", { n: shown.length, q: state.phQ.trim() }))}</b>` : cur ? `${pic(cur)}<b>${UI.esc(phName(cur))}</b><small>${UI.esc(t("phCount2", { n: shown.length }))}</small>` : ""}</p>
    ${rows && shown.some(x => x.pb) ? `<p class="ph-pnote">${UI.esc(t("phPriceNote"))}</p>` : ""}
    ${shown.length ? `<div class="ph-list${rows ? " ph-lines" : " ph-tiles"}">${list.map(card).join("")}</div>` : `<p class="ph-none">${UI.esc(t("phNone"))}</p>`}
    ${makMore > 0 ? `<button type="button" class="mak-more" data-mak-all="${UI.esc(state.pharmaCat)}">${UI.esc(t("makMore", { n: makMore }))}</button>` : ""}
    ${bigHtml}
    ${(nn => nn ? `<button type="button" class="ph-more-cf" data-ph-src="cf" data-keep-q="1">${UI.esc(t("phMoreCf", { n: nn }))}</button>` : "")(src === "mak" && q ? allItems.filter(x => isCfItem(x) && phNorm(x.fr + " " + x.he).includes(q)).length : 0)}
    ${q ? "" : (i => { const prev = cats[i - 1], next = cats[i + 1];
      // En bas de la liste : passer au rayon suivant (ou revenir) sans remonter
      return `<div class="ph-nav">${prev ? `<button type="button" class="ph-prev" data-ph-cat="${prev.id}" data-ph-nav="1">‹ ${UI.esc(phName(prev))}</button>` : "<span></span>"}
        ${next ? `<button type="button" class="ph-next" data-ph-cat="${next.id}" data-ph-nav="1">${UI.esc(t("phNext"))} : ${UI.esc(phName(next))} ›</button>` : ""}</div>`; })(cats.findIndex(c => c.id === state.pharmaCat))}
    ${n ? `<div class="ph-sum"><b>${UI.esc(t("phSum", { n }))}</b>${(g => g ? `<span class="ph-goods">${UI.esc(t("phGoods", { mid: g.mid }))}</span>` : "")(rayonGoods())}<small>${pharmaLines().map(UI.esc).join("<br>")}</small>${supportWho() ? "" : `<button type="button" class="btn btn-ghost btn-block cs-keep" data-cart-keep>📲 ${UI.esc(t("cartKeepBtn"))}</button>`}<button type="button" class="cs-clear" data-cart-clear>🗑 ${UI.esc(t("cartClear"))}</button></div>` : ""}`;
  box.style.setProperty("--rc", r.color);
  if (box.dataset.top !== top) { box.querySelector(".ph-top").innerHTML = top; box.dataset.top = top; }
  if (box.dataset.rest !== rest) { box.querySelector(".ph-rest").innerHTML = rest; box.dataset.rest = rest; }
  // Les rubriques restent collées sous la barre du haut ; la rubrique choisie reste visible dans la ligne
  const bar = ["#viewBar", ".topbar"].map(s2 => document.querySelector(s2)).find(el => el && el.offsetHeight);
  if (bar) box.style.setProperty("--ph-top", (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight - 1 + "px");
  const on = box.querySelector(".ph-cat.on"), row = box.querySelector(".ph-cats");
  if (on && row) { const a2 = on.getBoundingClientRect(), b2 = row.getBoundingClientRect(); if (a2.left < b2.left || a2.right > b2.right) row.scrollLeft += (a2.left + a2.width / 2) - (b2.left + b2.width / 2); }
}
// Jauge : combien d'articles (10 compris, puis +2 ₪ l'article, 24 au plus) et la place prise dans le top case
function rayonMeter(n) {
  const place = Math.min(100, Math.round(rayonPlace() / PI.topcase * 100)), extra = Math.max(0, n - PI.included);
  const lvl = place >= 100 || n >= PI.max ? "full" : place >= 75 || n > PI.included ? "warn" : "ok";
  return `<div class="ph-meter ${lvl}"><div class="pm-row"><b>🛵 ${UI.esc(t("phTopcase", { p: place }))}</b><span>${UI.esc(t("phCount", { n, max: PI.max }))}</span></div>
    <div class="pm-bar"><i style="width:${place}%"></i></div>
    <small>${UI.esc(extra ? t("phExtra", { n: extra, each: PI.extraCourier + PI.extraHop, inc: PI.included }) : t("phIncluded", { inc: PI.included, each: PI.extraCourier + PI.extraHop, max: PI.max }))}</small>
    ${state.pharmaMsg ? `<p class="pm-msg">${UI.esc(state.pharmaMsg)}</p>` : ""}</div>`;
}
// ===== Mode patron dans les rayons (08/11) : comme dans les magasins, un crayon sur chaque article =====
function rayBossBar(r) {
  const all = r.items.filter(i => !r.cats.some(c => c.id === i.c && c.hidden));
  const noPic = all.filter(i => !i.hidden && rayPicSrc(i)[0] === "no").length, hid = all.filter(i => i.hidden).length;
  return `<div class="boss-bar"><span><b>Mode patron</b>${bossEditOn() ? `&nbsp;· touchez le crayon sur un article${noPic ? ` · ${noPic} sans vraie photo` : ""}${hid ? ` · ${hid} masqué${hid > 1 ? "s" : ""}` : ""}` : " · vue client"}</span>
    <button type="button" class="btn btn-sm" data-ray-boss-toggle>${bossEditOn() ? "Vue client" : "Modifier"}</button></div>`;
}
// Photo prise sur le téléphone : carrée, légère (comme dans le panneau patron)
function rayPhotoCrop(file) {
  return new Promise((resolve, reject) => {
    const img = new Image(), url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const w = 240, k = Math.max(w / img.width, w / img.height), sw = w / k, sh = w / k, c = document.createElement("canvas");
      c.width = c.height = w;
      const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, w, w);
      g.drawImage(img, (img.width - sw) / 2, (img.height - sh) / 2, sw, sh, 0, 0, w, w);
      for (const q of [0.85, 0.7, 0.55, 0.4]) { const d = c.toDataURL("image/jpeg", q); if (d.length < 80000) return resolve(d); }
      reject(new Error("too_big"));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("bad_image")); };
    img.src = url;
  });
}
function rayBossEdit(id) {
  const r = rayonOn(), x = r && r.items.find(i => i.id === id);
  if (!x) return;
  let photo;   // undefined = inchangée, "" = enlevée, sinon la nouvelle
  const box = document.createElement("div");
  box.className = "boss-sheet";
  const cur = () => (photo !== undefined ? photo : x.photo || "");
  const draw = () => {
    const ph = cur(), shown = UI.safeImg(ph), src = rayPicSrc({ photo: ph }), pr = x.p || [];
    box.innerHTML = `<form class="bs-card" novalidate>
      <div class="bs-head"><b>✏️ Modifier l'article</b><button type="button" class="bs-x" data-bs-close aria-label="Fermer">✕</button></div>
      <div class="bs-pic">${shown ? `<img src="${shown}" alt="" />` : x.img ? `<img src="img/qc/${UI.esc(x.img)}.webp" alt="" />` : `<i>${UI.esc(x.e || "🛒")}</i>`}
        <span class="ph-src ${src[0]}">${src[1]}</span></div>
      <div class="bs-row"><label class="btn btn-sm bs-file">📷 Choisir une photo<input type="file" accept="image/*" data-bs-file hidden /></label>
        ${ph ? `<button type="button" class="btn btn-sm" data-bs-nopic>🗑 Enlever la photo</button>` : ""}</div>
      <label class="f">Ou le lien d'une photo (site Carrefour ou BOOOM)<input name="url" inputmode="url" placeholder="https://…" value="${UI.extPic(ph) ? UI.esc(ph) : ""}" /></label>
      <label class="f">Nom en français<input name="fr" maxlength="80" value="${UI.esc(x.fr || "")}" /></label>
      <label class="f">Nom en hébreu<input name="he" maxlength="80" dir="rtl" value="${UI.esc(x.he || "")}" /></label>
      <div class="bs-row"><label class="f">Prix min (₪)<input name="lo" inputmode="decimal" value="${pr[0] != null ? UI.esc(String(pr[0]).replace(".", ",")) : ""}" /></label>
        <label class="f">Prix max (₪)<input name="hi" inputmode="decimal" value="${pr[1] != null ? UI.esc(String(pr[1]).replace(".", ",")) : ""}" /></label></div>
      <label class="bs-vis"><input type="checkbox" name="vis"${x.hidden ? "" : " checked"} /> <span>Visible pour les clients</span></label>
      <p class="bs-err hidden"></p>
      <div class="bs-btns"><button type="submit" class="btn btn-primary btn-block">Enregistrer</button></div>
      <small class="bs-note">${isCfItem(x) ? "Produit Carrefour : le prix et l'hébreu se remettent à jour au prochain import ; votre nom français, votre photo et « masqué » restent." : "Le livreur l'achète au magasin de la commande, ou au plus proche."}</small>
    </form>`;
  };
  draw();
  document.body.appendChild(box);
  const close = () => box.remove();
  const err = m => { const el = box.querySelector(".bs-err"); el.textContent = m; el.classList.remove("hidden"); };
  box.addEventListener("click", e => {
    if (e.target === box || e.target.closest("[data-bs-close]")) return close();
    if (e.target.closest("[data-bs-nopic]")) { e.preventDefault(); photo = ""; draw(); }
  });
  box.addEventListener("change", async e => {
    if (!e.target.matches("[data-bs-file]") || !e.target.files[0]) return;
    try { photo = await rayPhotoCrop(e.target.files[0]); draw(); } catch (ex) { err("Photo illisible ou trop lourde."); }
  });
  box.addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, fr = f.fr.value.trim().replace(/\s+/g, " "), he = f.he.value.trim().replace(/\s+/g, " "), url = f.url.value.trim();
    const num = v => (String(v).trim() === "" ? null : Number(String(v).replace(",", ".").replace(/[^\d.]/g, "")));
    let lo = num(f.lo.value), hi = num(f.hi.value);
    if (!fr) return err("Le nom en français ne peut pas être vide.");
    if (url && !UI.extPic(url)) return err("Ce lien n'est pas une photo du site Carrefour ou BOOOM.");
    if ((lo != null && !(lo >= 0 && lo <= 5000)) || (hi != null && !(hi >= 0 && hi <= 5000))) return err("Prix invalide.");
    if (lo == null && hi != null) lo = hi;
    if (lo != null && (hi == null || hi < lo)) hi = lo;
    const p = { rayon: r.id, item_id: x.id, name_fr: fr, name_he: he || null, hidden: !f.vis.checked };
    if (lo != null) { p.price_lo = lo; p.price_hi = hi; }
    if (url && url !== x.photo) p.photo = url; else if (photo !== undefined) p.photo = photo || null;
    f.querySelectorAll("button").forEach(b => { b.disabled = true; });
    try {
      await Store.adminRayonSave("item", p);
      Rayons.apply({ items: [p] });
      close();
      renderPharma(); renderQuote();
      toastCart("✅ Enregistré : vos clients le voient tout de suite");
    } catch (ex) {
      f.querySelectorAll("button").forEach(b => { b.disabled = false; });
      err("Pas enregistré (connexion ?). Réessayez.");
    }
  });
}
// Accueil : les rayons mis en avant (pharmacie, tabac & alcool, boulangerie, makolet), en cartes qui défilent
// Les changements du patron (produits ajoutés, photos, prix) : le cache local tout de suite, la base ensuite
function loadRayonsLive() {
  if (!window.Rayons) return;
  Rayons.apply(Store.rayonsCached());
  Store.rayonsLive().then(live => { if (!live) return; Rayons.apply(live); renderHomePharma(); if (rayonOn()) renderQuote(); }).catch(() => {});
}
// Encart : texte court et complet (3 exemples, puis le nombre de produits), jamais coupé : la carte garde sa taille
function k2Sub(text) {
  const [list, rest] = String(text).split("…");
  if (rest == null) return text;
  const items = list.split(",").map(x => x.trim()).filter(Boolean).slice(0, 3).join(", ");
  const count = rest.trim().split(/[.,]/)[0].trim();
  return count || items;
}
function renderHomePharma() {
  if (!window.Rayons) return;
  if (D2) {
    // Grands encarts façon maquette : illustration du kit, vrai titre et vrai texte des rayons, bouton visible
    // (accueil vitrine : les commerces à la une passent devant, avec leur photo et leur logo)
    const bans = VIT ? vitBanners() : [];
    // Mezouzot (patron, 15/11) : un grand encart aussi, avec le sofer (image de la vidéo validée)
    bans.push(`<button type="button" class="k2-card vit-ban vit-mez${state.homeKind === "mezouza" ? " on" : ""}" data-kind-go="mezouza">
        <img class="vb-cover" src="img/k2/b-mezouza.webp" alt="" loading="lazy" decoding="async" />
        <span class="k2-txt"><em>${UI.esc(t("hpTag"))}</em><b>${UI.esc(t("mezBanT"))}</b><small>${UI.esc(t("mezBanS"))}</small>
          <span class="k2-go">${UI.esc(t("k2Discover"))} <i aria-hidden="true">›</i></span></span></button>`);
    const html = `<div class="hp-row k2-row">${bans.join("")}${Rayons.ALL.map(r => {
      const on = state.homeKind === r.kind, title = phName(r.card).replace(/^\P{L}+/u, "");
      const bg = K2_BG[r.kind] || ["#0F1D36", "#1C3157"];
      return `<button type="button" class="k2-card${K2_FOND[r.kind] ? " hop-fond-" + K2_FOND[r.kind] : ""}${on ? " on" : ""}" data-pharma-go="${r.id}" style="--c1:${bg[0]};--c2:${bg[1]}">
        <span class="k2-txt"><em>${UI.esc(t(on ? "hpOnTag" : "hpTag"))}</em><b>${UI.esc(title)}</b>
          <small>${UI.esc(on ? t("hpOnSub") : k2Sub(phName(r.cardSub).replace("{n}", Rayons.items(r).length)))}</small>
          <span class="k2-go">${UI.esc(t("k2Discover"))} <i aria-hidden="true">›</i></span></span>
        <img class="k2-img" src="img/k2/e-${r.kind}.webp" alt="" loading="lazy" decoding="async" /></button>`;
    }).join("")}</div><div class="k2-dots" aria-hidden="true">${bans.concat(Rayons.ALL).map((_, i) => `<i${i ? "" : ' class="on"'}></i>`).join("")}</div>`;
    if ($("#homePharma").dataset.html === html) return;
    $("#homePharma").innerHTML = html; $("#homePharma").dataset.html = html;
    const row = $("#homePharma .k2-row");
    row.addEventListener("scroll", () => {
      const w = row.firstElementChild ? row.firstElementChild.offsetWidth + 12 : 1, i = Math.round(Math.abs(row.scrollLeft) / w);
      $("#homePharma .k2-dots").querySelectorAll("i").forEach((d, j) => d.classList.toggle("on", j === i));
    }, { passive: true });
    return;
  }
  $("#homePharma").innerHTML = `<div class="hp-row">${Rayons.ALL.map(r => {
    const on = state.homeKind === r.kind;
    return `<button type="button" class="hp-card${on ? " on" : ""}" data-pharma-go="${r.id}" style="--rc:${r.color}">
    <span class="hp-imgs">${r.show.map(k => `<img src="img/qc/${k}.webp" alt="" />`).join("")}</span>
    <span class="hp-txt"><em>${UI.esc(t(on ? "hpOnTag" : "hpTag"))}</em><b>${UI.esc(phName(r.card))}</b><small>${UI.esc(on ? t("hpOnSub") : phName(r.cardSub).replace("{n}", Rayons.items(r).length))}</small></span>
    <span class="hp-go">${UI.esc(t("hpGo"))} ›</span></button>`;
  }).join("")}</div>`;
}
// (01/01, accord du patron) « Documents » : aller simple d'office, et la case « Aller-retour » bien visible sous les adresses, avec son prix
function rtBox() {
  const el = form.round_trip, lb = el && el.closest("label"); if (!lb) return;
  let box = $("#rtDocs");
  if (!box) {
    box = document.createElement("label"); box.id = "rtDocs"; box.className = "rt-docs full"; box.dataset.wiz = "1";
    box.innerHTML = `<input type="checkbox" id="rtDocsIn" /><span><b></b><small></small></span>`;
    document.querySelector(".fs-to .fields").append(box);
    // (« input » : il passe avant le recalcul du formulaire, qui remettrait la case comme avant)
    $("#rtDocsIn").addEventListener("input", e => { el.checked = e.target.checked; el.dispatchEvent(new Event("change", { bubbles: true })); renderQuote(); });
  }
  box.classList.toggle("hidden", state.homeKind !== "docs" || !!state.shop);
  $("#rtDocsIn").checked = el.checked;
  const q0 = baseQuote(), one = el.checked; el.checked = !one; const q1 = baseQuote(); el.checked = one;
  const diff = q0 && q1 ? Math.abs(Number(q1.total) - Number(q0.total)) : 0;
  box.querySelector("b").textContent = t("rtDocsT") + (diff ? ` · +${money(diff)}` : "");
  box.querySelector("small").textContent = t("rtDocsS");
}
function goPharma() {
  setView("order", true);
  renderQuote();
  requestAnimationFrame(() => { const b = $("#pharmaBox"); if (b && !b.classList.contains("hidden")) b.scrollIntoView({ block: "start", behavior: "smooth" });
    // (31/12) clés, documents : on sait déjà quoi, on arrive droit sur « Où les prendre ? »
    else if (["keys", "docs"].includes(state.homeKind) && !state.shop) { const l = $("#pickupLegend").closest("fieldset"), bar = document.querySelector(".topbar"); window.scrollTo(0, Math.max(0, l.getBoundingClientRect().top + window.scrollY - ((bar && bar.offsetHeight) || 0) - 84)); }
    else window.scrollTo(0, 0); });
}
// « Qu'est-ce qu'on livre ? » (tuiles) et cartes des rayons : on choisit, et on avance — d'abord le magasin
// le plus proche quand il y a une liste (pharmacie, boulangerie, poste…), puis la commande avec ses produits
// « Collez le SMS de la poste » (ou partagé vers HOP! depuis Messages / WhatsApp) : on remplit tout ce qu'on peut
// (n° du colis, poste, adresse du point relais à confirmer dans la liste de la carte) et on montre ce qu'on a trouvé
function applyPostSms(txt, focusAddr) {
  const r = UI.parsePostSms(txt), box = $("#smsFound");
  if (!r.ok) { box.classList.add("hidden"); box.innerHTML = ""; return r; }
  if (r.tracking && !val("tracking_number").trim()) form.tracking_number.value = r.tracking;
  if (r.post && form.place_kind.value !== "poste") { form.place_kind.value = "poste"; syncVisibility(); }
  if (r.street && !(ac.from && ac.from.isPicked())) {
    form.pickup_address.value = r.street;
    if (r.number) form.pickup_number.value = r.number;
    const cid = r.city && Places.matchCity(r.city);
    if (cid && form.from_city) form.from_city.value = cid;
    if (focusAddr) form.pickup_address.focus({ preventScroll: true });
    form.pickup_address.dispatchEvent(new Event("input", { bubbles: true }));
  }
  if (r.place && form.pickup_note && !form.pickup_note.value.trim()) form.pickup_note.value = r.place + (r.shelf ? ` · ${r.shelf}` : "");
  const li = (k, v) => v ? `<li><span>${UI.esc(t(k))}</span><b dir="auto">${UI.esc(v)}</b></li>` : "";
  box.innerHTML = `<p class="sms-ok">✅ ${UI.esc(t("smsFound"))}</p><ul>${li("smsTracking", r.tracking)}${li("smsShelf", r.shelf)}${li("smsPlace", r.place)}${li("smsAddr", r.address)}</ul>`
    + (r.links.length ? `<p class="sms-links">🔗 ${UI.esc(t("smsLinks", { n: r.links.length }))}</p>` : "")
    + (r.appt ? `<p class="sms-appt">⏰ ${UI.esc(t("smsAppt"))}</p>` : "")
    + (r.street && !(ac.from && ac.from.isPicked()) ? `<p class="sms-pick">👉 ${UI.esc(t("smsPickAddr"))}</p>` : "");
  box.classList.remove("hidden");
  return r;
}
let smsTimer = null;
if (form.parcel_sms) form.parcel_sms.addEventListener("input", () => { clearTimeout(smsTimer); smsTimer = setTimeout(() => applyPostSms(form.parcel_sms.value, true), 400); });
function goKind(id) {
  // (en premier : même si « restaurant » était déjà choisi avant, on montre les restaurants, pas la commande)
  // Accueil vitrine : « Repas de restaurant » montre les restaurants sur HOP! (leurs vrais menus), pas la carte
  if (vitOn() && id === "resto" && (state.showcase || []).some(x => x.kind === "restaurant")) {
    Object.assign(scFilter, { kind: "restaurant", open: false, kosher: false });
    renderShowcase(); $("#homeFilters").classList.remove("hidden");
    // (le filtre « Restaurant » bien en vue dans sa rangée)
    requestAnimationFrame(() => { const r = $("#homeFilters"), on = r && r.querySelector(".ch-chip.on"); if (on) { const a = r.getBoundingClientRect(), b = on.getBoundingClientRect(); r.scrollLeft += (b.left + b.width / 2) - (a.left + a.width / 2); } });
    requestAnimationFrame(() => { const b = $("#homeProBox"), bar = document.querySelector(".topbar");
      if (b) window.scrollTo({ top: Math.max(0, b.getBoundingClientRect().top + window.scrollY - ((bar && bar.offsetHeight) || 0) - 8), behavior: "smooth" }); });
    UI.track("home_resto");
    return;
  }
  // Même type de course, rien d'autre de choisi : on reprend la commande
  if (state.homeKind === id && !state.shop) return goPharma();
  // Sinon on repart de la liste : le commerce ouvert avant (la fiche Nini…) ou le magasin choisi avant
  // (une pharmacie pour une commande de pain…) est oublié
  if (state.shop) leaveShop(true);
  const f = state.pick.from;
  if (f && f.brand) clearHomeAddr("from", true);
  if (state.homeKind === id) state.homeKind = null;   // (applyKind le remet, sans l'enlever)
  // Pharmacie, tabac, makolet… : pas de magasin à choisir, on va droit aux produits (le livreur va au plus proche)
  if (RAYON_KINDS.includes(id)) {
    applyKind(id);
    // Livré chez le client : son adresse enregistrée (la dernière livrée, sinon Maison) est mise d'office
    if (!state.pick.to && !val("dropoff_address").trim()) { const d = defaultDropAddr(); if (d) applySavedAddr("to", d); }
    return goPharma();
  }
  // Nouveau design : « Repas de restaurant » ouvre la grande carte des restaurants (logos, numéro, site),
  // on touche le sien et la commande remonte ; pas de liste par-dessus l'accueil
  if (D2 && id === "resto" && !state.pick.from) { applyKind(id); if (vitOn()) enterCourse(); setMapOpen(true); return; }
  state.pharmaGo = true;
  applyKind(id);
  if (state.pick.from || $("#ensModal").classList.contains("hidden")) { state.pharmaGo = false; goPharma(); }
}
$("#homePharma").addEventListener("click", e => {
  const k = e.target.closest("[data-kind-go]");
  if (k) return goKind(k.dataset.kindGo);
  const b = e.target.closest("[data-pharma-go]");
  if (!b) return;
  goKind(Rayons.byId(b.dataset.pharmaGo).kind);
});
$("#ensClose").addEventListener("click", () => { if (state.pharmaGo) { state.pharmaGo = false; goPharma(); } });
$("#ensModal").addEventListener("click", e => { if (e.target.id === "ensModal" && state.pharmaGo) { state.pharmaGo = false; goPharma(); } });
$("#pharmaBox").addEventListener("input", e => {
  if (!e.target.matches("[data-ph-q]")) return;
  e.stopPropagation();
  state.phQ = e.target.value;
  renderPharma();
});
$("#pharmaBox").addEventListener("click", e => {
  const be = e.target.closest("[data-ray-edit]"), bt = e.target.closest("[data-ray-boss-toggle]");
  if (!be && !bt) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (be) return rayBossEdit(be.dataset.rayEdit);
  state.bossEdit = !bossEditOn(); renderPharma();
}, true);
$("#pharmaBox").addEventListener("keydown", e => { if (e.target.matches("[data-ph-q]") && e.key === "Enter") { e.preventDefault(); e.target.blur(); } });
$("#pharmaBox").addEventListener("click", e => {
  const mkA = e.target.closest("[data-mak-all]"), mkS = e.target.closest("[data-mak-shop]");
  if (mkA) { state.makAll = state.makAll || {}; state.makAll[mkA.dataset.makAll] = true; renderPharma(); return; }
  if (mkS) { UI.track("mak_big", { code: mkS.dataset.makShop }); state.shopDir = ""; state.findItem = null; loadShop(mkS.dataset.makShop); return; }
  const sr = e.target.closest("[data-ph-src]");
  if (sr) { state.phSrc = sr.dataset.phSrc; if (!sr.dataset.keepQ) { state.phQ = ""; const qi0 = $("#pharmaBox [data-ph-q]"); if (qi0) qi0.value = ""; } state.pharmaCat = null; renderPharma(); return; }
  const c = e.target.closest("[data-ph-cat]"), plus = e.target.closest("[data-ph-plus]"), minus = e.target.closest("[data-ph-minus]");
  state.pharmaMsg = "";
  if (c) {
    state.pharmaCat = c.dataset.phCat;
    // Changé depuis le bas de la liste : on remonte au début du rayon
    state.phQ = ""; const qi = $("#pharmaBox [data-ph-q]"); if (qi) qi.value = "";
    // (23/11, patron : « Rayon suivant ne nous amène pas en haut de la liste ») : après le dessin du nouveau rayon,
    // on remonte au début de la liste, sous la barre du haut et la bande des rayons (qui restent collées en haut)
    setTimeout(() => {
      const h = $("#pharmaBox .ph-rest") || $("#pharmaBox");
      if (!h || !(c.dataset.phNav || h.getBoundingClientRect().top < 0)) return;
      let off = 8;
      document.querySelectorAll(".topbar, header, #pharmaBox .ph-cats, #pharmaBox .ph-tabs, .ph-sticky").forEach(el => {
        const st = getComputedStyle(el).position, r = el.getBoundingClientRect();
        if ((st === "sticky" || st === "fixed") && r.top < 200 && r.height < 200) off = Math.max(off, r.bottom + 8);
      });
      window.scrollTo({ top: Math.max(0, window.scrollY + h.getBoundingClientRect().top - off), behavior: "smooth" });
    }, 60);
  }
  else if (plus) {
    // 24 articles au plus, et tout doit tenir dans le top case
    const r = rayonOn(), e = r && rayonEntry(r, plus.dataset.phPlus);
    if (rayonUnits() >= PI.max) state.pharmaMsg = t("phMax", { max: PI.max });
    else if (e && rayonPlace() + e.sz > PI.topcase) state.pharmaMsg = t("phFull");
    else state.pharma[plus.dataset.phPlus] = (state.pharma[plus.dataset.phPlus] || 0) + 1;
  }
  else if (minus) { const k = minus.dataset.phMinus; state.pharma[k] = Math.max(0, (state.pharma[k] || 0) - 1); if (!state.pharma[k]) delete state.pharma[k]; }
  else return;
  if (plus) rayonAdult();
  // Les articles cochés tiennent dans le top case (la jauge le vérifie) : la case est cochée pour le client
  if (rayonUnits() > 0) form.fits_topcase.checked = true;
  renderPharma();
  renderQuote();
  saveDraft();  cartPersist();
});
// Toucher un produit (pas son « + » ni son choix) : sa fiche s'ouvre, comme dans les catalogues des commerces
$("#pharmaBox").addEventListener("click", e => {
  const it = e.target.closest("[data-ph-open]");
  if (!it || e.target.closest("button, select, input, a")) return;
  openRayItem(it.dataset.phOpen);
});
const rayIt = { id: null, opt: 0, qty: 1 };
function openRayItem(id) {
  const r = rayonOn(), x = r && r.items.find(i => i.id === id);
  if (!x) return;
  rayIt.id = id; rayIt.opt = Number((state.pharmaOpt || {})[r.id + ":" + id] || 0); rayIt.qty = 1;
  renderRayItem();
  $("#rayItem").classList.remove("hidden");
}
function renderRayItem() {
  let m = $("#rayItem");
  if (!m) {
    m = document.createElement("div"); m.id = "rayItem"; m.className = "modal hidden item-sheet ray-item"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true");
    m.innerHTML = `<div class="modal-box"><button type="button" class="it-x" data-ri-close aria-label="✕">✕</button><div id="rayItemBody"></div>
      <p class="ri-msg hidden" id="rayItemMsg"></p>
      <div class="it-bar"><div class="it-qty"><button type="button" data-ri-qty="-1" aria-label="−">−</button><b id="rayItemQty">1</b><button type="button" data-ri-qty="1" aria-label="+">+</button></div>
      <button type="button" class="btn btn-primary it-add" data-ri-add></button></div></div>`;
    document.body.appendChild(m);
    m.addEventListener("click", e => {
      if (e.target === m || e.target.closest("[data-ri-close]")) return m.classList.add("hidden");
      const q = e.target.closest("[data-ri-qty]"), o = e.target.closest("[data-ri-opt]");
      if (q) { rayIt.qty = Math.max(1, Math.min(20, rayIt.qty + Number(q.dataset.riQty))); return renderRayItem(); }
      if (o) { rayIt.opt = Number(o.dataset.riOpt); return renderRayItem(); }
      if (!e.target.closest("[data-ri-add]")) return;
      // Même règle que le « + » : 24 articles au plus, et tout doit tenir dans le top case
      const r = rayonOn(), k = `${r.id}:${rayIt.id}|${rayIt.opt}`, en = rayonEntry(r, k);
      let added = 0, msg = "";
      for (let i = 0; i < rayIt.qty; i++) {
        if (rayonUnits() >= PI.max) { msg = t("phMax", { max: PI.max }); break; }
        if (en && rayonPlace() + en.sz > PI.topcase) { msg = t("phFull"); break; }
        state.pharma[k] = (state.pharma[k] || 0) + 1; added++;
      }
      if (added) {
        state.pharmaOpt = Object.assign(state.pharmaOpt || {}, { [r.id + ":" + rayIt.id]: rayIt.opt });
        rayonAdult();
        if (rayonUnits() > 0) form.fits_topcase.checked = true;
        renderPharma(); renderQuote(); saveDraft(); cartPersist(); renderCartIcon();
      }
      if (msg) { $("#rayItemMsg").textContent = msg; $("#rayItemMsg").classList.remove("hidden"); if (!added) return; }
      if (!msg) m.classList.add("hidden");
    });
  }
  const r = rayonOn(), x = r && r.items.find(i => i.id === rayIt.id);
  if (!x) return;
  const o = x.opt && x.opt[rayIt.opt], pr = (o && o.p) || x.p || (o && o.pb) || x.pb, ph = UI.safeImg(x.photo);
  const k = `${r.id}:${x.id}|${x.opt ? rayIt.opt : 0}`, inCart = state.pharma[k] || 0;
  const other = I18N.lang === "he" ? x.fr : x.he;
  $("#rayItemBody").innerHTML = `<div class="it-pic${ph ? " ri-photo" : " ri-picto"}">${ph ? `<img src="${ph}"${UI.imgCors(ph)} alt="" />` : x.img ? `<img src="img/qc/${x.img}.webp" alt="" />` : `<i>${UI.esc(x.e || "🛒")}</i>`}</div>
    <div class="it-txt"><h3><bdi>${UI.esc(phName(x))}</bdi>${x.adult ? ` <i class="ph-18">18+</i>` : ""}</h3>${other && other !== phName(x) ? `<p class="ri-other"><bdi>${UI.esc(other)}</bdi></p>` : ""}
      <div class="it-prow"><span class="cg-price">${pr ? `≈ ${UI.esc(priceTxt(pr))}` : UI.esc(t("ryNoPrice"))}</span>${inCart ? `<span class="it-unit">🛒 ${inCart}</span>` : ""}</div>
      ${x.opt ? `<p class="it-size-h">${UI.esc(t("riChoose"))}</p><div class="it-sizes" role="radiogroup">${x.opt.map((v, i) => `<button type="button" class="it-size${i === rayIt.opt ? " on" : ""}" role="radio" aria-checked="${i === rayIt.opt}" data-ri-opt="${i}"><b>${UI.esc(phName(v))}</b>${v.p ? `<small>≈ ${UI.esc(priceTxt(v.p))}</small>` : ""}${state.pharma[`${r.id}:${x.id}|${i}`] ? `<em>${state.pharma[`${r.id}:${x.id}|${i}`]}×</em>` : ""}</button>`).join("")}</div>` : ""}
      <p class="ri-note">${UI.esc(t("ryCartNote"))}</p></div>`;
  $("#rayItemQty").textContent = rayIt.qty;
  $("#rayItemMsg").classList.add("hidden");
  const each = pr ? priceMid(pr) : 0;
  m.querySelector("[data-ri-add]").innerHTML = `<span>${UI.esc(t("itAdd"))}</span>${each ? `<b>≈ ${UI.esc(money(each * rayIt.qty))}</b>` : ""}`;
}
$("#pharmaBox").addEventListener("change", e => {
  const s = e.target.closest("[data-ph-opt]");
  if (!s) return;
  state.pharmaOpt = Object.assign(state.pharmaOpt || {}, { [s.dataset.phOpt]: Number(s.value) });
  saveDraft();
  renderPharma();
});
// « Acheter pour moi » : tant que le magasin n'a pas son catalogue sur HOP!, la commande s'écrit dans le message au livreur
function renderShopList() {
  const p = state.pick.from, name = p && p.brand ? UI.bi(String(p.brand).split(",")[0]) : "";
  const r = rayonOn();
  $("#shopListLabel").textContent = r ? phName(r.more) : name ? t("shopListAt", { name }) : t("shoppingList");
  // Chaque rayon a son exemple (pas « Acamol » dans Animaux) ; la note « pas de catalogue » n'a pas lieu d'être avec un rayon
  form.shopping_list.placeholder = r && r.ph ? phName(r.ph) : t("shoppingListPh");
  $("#noCatNote").textContent = name ? t("shopNoCat", { name }) : t("shopNoCatAny");
  $("#noCatNote").classList.toggle("hidden", !!r);
  // Tabac / alcool : seulement là où on en vend ; ordonnance : seulement en pharmacie (sans rayon : tout reste possible)
  const svcAchat = val("service") === "achat";
  if (r) rayonAdult();   // (à chaque rendu : changement de rayon, article ajouté ou enlevé)
  const noAdult = !exAdult().length && (!svcAchat || (r && !Rayons.items(r).some(i => i.adult)));
  document.querySelector(".adult-box").classList.toggle("hidden", noAdult);
  // Cases invisibles : rien ne doit rester coché (sinon la commande serait bloquée sans que le client voie pourquoi)
  if (noAdult && (form.has_tobacco.checked || form.has_alcohol.checked)) { form.has_tobacco.checked = form.has_alcohol.checked = form.adult_ok.checked = false; syncAdult(); }
  form.rx.closest("label").classList.toggle("hidden", !svcAchat || (r && r.id !== "pharm"));
}
function renderQuote() {
  rtBox();
  try { renderMulti(); } catch (e) { /* (pas encore prêt au tout début) */ }
  // Des articles en plus (panier, rayon) : ce total-là est celui de la livraison (le total articles + livraison est
  // dans l'encart du paiement) : deux « Total » différents sur le même écran perdaient le client
  try { const lb = $("#summary .total > span"); if (lb) lb.textContent = t(cartCount() > 0 || rayonGoods() ? "totalDeliv" : "total"); } catch (e) { /* ignore */ }
  applyCashOnly();
  renderGoodsChoice();
  renderShopBanner();
  renderShopList();
  renderPharma();
  const q = currentQuote();
  // Courses faites par HOP (ou commande chez un commerce Pro) : les articles au prix du magasin, en plus
  const goods = val("service") === "achat" || proShopOn();
  const bi = buyInfo(q);
  $("#quoteLines").innerHTML = q.lines.map(l => bi && l === bi.buy
    // Achat : un intitulé simple, et en petit ce qui est compris ; le détail au toucher
    ? `<li class="q-buy"><span><span>${UI.esc(t("qBuyT"))}</span><small class="q-sub">${UI.esc(bi.items ? t("qBuySubItems", { n: bi.items.inc, min: bi.min }) : t("qBuySubMin", { min: bi.min }))}
        · <button type="button" class="q-more" data-buy-info>${UI.esc(t("qBuyMore"))}</button></small></span><span dir="ltr">${money(l.amount)}</span></li>`
    : l.key === "qBaseSame" && zoneInfo(l.vars.city)
    // Prix fixe dans la ville ; les zones à part (30 ₪) expliquées au toucher
    ? `<li class="q-buy"><span><span>${UI.esc(lineLabel(l))}</span><small class="q-sub">${UI.esc(t("qFixedCity", { city: cityLabel(l.vars.city) }))}
        · <button type="button" class="q-more" data-buy-info>${UI.esc(t("qBuyMore"))}</button></small></span><span dir="ltr">${money(l.amount)}</span></li>`
    : `<li class="${l.discount ? "disc" : ""}"><span>${UI.esc(lineLabel(l))}</span><span dir="ltr">${l.amount < 0 ? "−" : ""}${money(Math.abs(l.amount))}</span></li>`).join("")
    // Pas de frais cachés : on le montre noir sur blanc
    // (pas pour les courses : articles en plus et attente se paient, on ne met pas « 0 frais » qui tromperait — patron, 10/11)
    + (goods ? "" : `<li class="zero"><span>${UI.esc(t("qService"))}</span><span dir="ltr">${t("qZero")}</span></li>`
    + `<li class="zero"><span>${UI.esc(t("qSmall"))}</span><span dir="ltr">${t("qZero")}</span></li>`)
    + (goods && proShopOn() && cartCount() ? `<li class="goods"><span>${UI.esc(t(itemsKey("qItems"), { total: money(cartTotal()), name: UI.bi(state.shop.name) }))}</span></li>` : "")
    // Achats payés au livreur : le montant des articles (au maximum) est dans le prix, comme la course
    + (goods && goodsPrepay() && !goodsAfter() ? `<li class="goods-amt"><span>${UI.esc(t("qGoodsMax"))}</span><span dir="ltr">${goodsBudget() ? money(goodsBudget()) : "—"}</span></li>` : "")
    + (goods && goodsAfter() ? `<li class="goods"><span>${UI.esc(t("qGoodsAfter", { max: goodsBudget() ? money(goodsBudget()) : "—" }))}</span></li>` : "")
    + (goods && !goodsAfter() && !(proShopOn() && cartCount()) ? `<li class="goods"><span>${UI.esc(t(proShopOn() ? "qGoodsPro" : goodsPrepay() ? "qGoodsPre" : "qGoods"))}</span></li>` : "")
    + (phoneOn() ? `<li class="goods"><span>${UI.esc(t("qGoodsPhone"))}</span></li>` : "")
    // Zone hors centre (Agamim, zones industrielles) : on explique tout de suite pourquoi ce n'est pas le prix habituel
    + areaWhy(q) + welcomeWhy(q);
  // (achats en espèces : course + articles au maximum ; « ticket après » par Bit : la course seule d'avance)
  const all = Number(q.total) + (val("service") === "achat" && goodsPrepay() && !goodsAfter() ? goodsBudget() : 0);
  const total = (q.known ? "" : t("from") + " ") + money(all);
  $("#quoteTotal").textContent = total;
  $("#mobileTotal").textContent = total;
  // Barre du bas : c'est la livraison (les articles se paient à part, ou sont comptés au maximum)
  const withMax = all > Number(q.total), items = proShopOn() && cartCount() ? cartTotal() : 0;
  $("#mobileLbl").textContent = t(withMax ? "barMax" : "barDelivery");
  // Articles d'un rayon : la fourchette des prix indicatifs ; cigarettes (sans prix) : le prix du magasin, sans calcul
  const r0 = goods ? rayonOn() : null, est = r0 ? rayonGoods() : null;
  const unpriced = r0 ? rayonPicked(r0).some(([k]) => { const e = rayonEntry(r0, k); return e && !e.p && !e.pb; }) : false;
  const hint = withMax ? "" : items ? t(itemsKey("barItems"), { total: money(items), name: UI.bi(state.shop.name) })
    : unpriced && r0.id === "tabac" ? t("barGoodsShop") : est && !unpriced ? t("barGoodsEst", { mid: est.mid, tot: Number(q.total) + est.mid }) : goods ? t("barGoodsHint") : "";
  $("#mobileHint").textContent = addonOn() ? t("qAddon", { ref: state.addon.ref }) : hint;
  $("#mobileHint").classList.toggle("hidden", !hint);
  $("#mobileHint").classList.toggle("mb-goods", !!(est && !unpriced && !withMax && !items && !addonOn()));
  // (patron, 22/11, maquette validée « comme Rami Lévy ») : panier rempli = le vrai total en grand (articles + livraison),
  // le détail dessous ; les articles restent au prix du magasin (≈), payés comme le client l'a choisi
  const nArt = items ? cartCount() : est && !unpriced && r0 ? rayonPicked(r0).reduce((x, [, qq]) => x + qq, 0) : 0;
  const artSum = items || (est && !unpriced ? est.mid : 0);
  if (nArt > 0 && artSum > 0 && !withMax && !addonOn()) {
    $("#mobileLbl").textContent = t(nArt === 1 ? "barCart1" : "barCart", { n: nArt });
    $("#mobileTotal").textContent = "≈ " + money(Math.round((Number(q.total) + artSum) * 10) / 10);
    $("#mobileHint").textContent = t("barCartHint", { items: money(artSum), del: (q.known ? "" : t("from") + " ") + money(q.total) });
    $("#mobileHint").classList.remove("hidden", "mb-goods");
  }
  $("#submitBtn").textContent = wiz.on && wiz.step < wiz.n ? t("wizNext") : t("submit", { total: money(all) });
  const notes = [];
  if (!q.known) notes.push(t("qUnknown"));
  if (proShopOn() && state.shop.pay_ask) notes.push(t("askNote", { name: UI.bi(state.shop.name) }));
  if (val("service") === "achat") notes.push(goodsAfter() ? t("qPurchaseNoteAfter", { ride: money(q.total), goods: money(goodsBudget()) })
    : goodsPrepay() ? t("qPurchaseNotePre2", { ride: money(q.total), goods: money(goodsBudget()) }) : t("qPurchaseNote"));
  const st = state.settings;
  if (st.wait_step_price != null) notes.push(t("qWait", { free: st.wait_free_min, step: Number(st.wait_step_min) === 1 ? t("stepMin1") : t("stepMinN", { n: st.wait_step_min }), price: money(st.wait_step_price), max: money(st.wait_max) }));
  const sched = val("urgency") === "programmee";
  notes.push(val("payment_method") === "carnet" ? t("payNoteCarnet")
    : val("payment_method") === "bit" ? t(sched ? "payNoteBit" : "payNoteBitNow", { phone: CONFIG.bitPhone }) : t("payNoteCash2"));
  renderGoodsMode(q);
  renderCash();
  renderGoodsBox(q);
  // L'essentiel visible ; la règle d'attente (longue) derrière « En savoir plus »
  const main = notes.filter(n => !n.startsWith(t("qWait").slice(0, 12))), more = notes.filter(n => !main.includes(n));
  // Vrai achat en boutique : le plus simple et le moins cher, c'est de commander en direct (on ne paie que la livraison)
  // Fleurs : bouquet déjà commandé chez son fleuriste = simple retrait, au prix de la livraison
  const flowers = val("service") === "achat" && !proShopOn() && purchaseKind() === "gift";
  const ridePrice = money(((q.lines || []).find(l => /^qBase/.test(l.key)) || { amount: CONFIG.pricing.base }).amount);
  const direct = boutiqueBuy() || flowers ? `<div class="direct-tip">
    <img class="dt-hoppy" src="img/hoppy-mini.webp" alt="" width="74" height="120" loading="lazy" decoding="async" />
    <div class="dt-body"><em class="dt-tag">${UI.esc(t("qDirectTag"))}</em>
      <b>${escHop(t(flowers ? "qDirectFlowT" : "qDirectT"))}</b>
      <span>${escHop(t(flowers ? "qDirectFlowS" : "qDirectS", { price: ridePrice }))}</span>
      <button type="button" class="dt-btn" data-direct-ready>${escHop(t(flowers ? "qDirectFlowBtn" : "qDirectBtn", { price: ridePrice }))}</button></div>
    <p class="dt-soon">${escHop(t("qDirectSoon"))}</p></div>` : "";
  $("#quoteNote").innerHTML = `${direct}${UI.esc(main.join(" "))}${more.length ? ` <details class="q-more"${$("#quoteNote").querySelector("details[open]") ? " open" : ""}><summary>${UI.esc(t("qMore"))}</summary>${UI.esc(more.join(" "))}</details>` : ""}`;
  try { renderCheckout(q); } catch (e) { /* la page reste comme avant */ }
  updateProgress();
  const err = scheduleError();
  $("#scheduleError").textContent = err ? t(err.key, err.vars) : "";
  $("#scheduleError").classList.toggle("hidden", !err);
  syncHome();
}

$("#doneNotif").addEventListener("click", async e => {
  e.currentTarget.disabled = true;
  const ok = await UI.clientPushSubscribe(e.currentTarget.dataset.token, true);
  e.currentTarget.textContent = t(ok ? "trNotifOn" : "trNotifDenied");
});

// Ville hors liste : on géolocalise le nom de la ville pour estimer le prix
let otherTimer;
function scheduleOtherGeocode() {
  clearTimeout(otherTimer);
  otherTimer = setTimeout(async () => {
    for (const which of ["from", "to"]) {
      const name = val(which + "_city") === OTHER ? val(which + "_other").trim() : "";
      state[which + "Point"] = name.length > 1 ? await Pricing.geocode(name, CONFIG.countryCode, 4000) : null;
    }
    renderQuote();
  }, 800);
}

function applyExample(id) {
  const ex = EXAMPLES.find(e => e.id === id);
  form.reset();
  resetPlaces();
  fillDefaults();
  $("#smsFound").classList.add("hidden");
  Object.entries(ex.set).forEach(([k, v]) => {
    const el = form.elements[k];
    if (el instanceof RadioNodeList) el.value = v;
    else if (el.type === "checkbox") el.checked = v;
    else el.value = v;
  });
  state.promo = null;
  $("#promoMsg").textContent = "";
  syncVisibility();
  renderQuote();
  $("#commander").scrollIntoView({ behavior: "smooth" });
}

// --- Téléphones israéliens : vérification et mise en forme ---------------------------
// Accepte 05X-XXX-XXXX (portable), 0X-XXX-XXXX (fixe), 07X… et +972…
function phoneDigits(v) {
  let d = String(v || "").replace(/\D/g, "");
  if (d.startsWith("972")) d = "0" + d.slice(3);
  return d;
}
function phoneOk(v) { return /^0(5\d{8}|7\d{8}|[2-489]\d{7})$/.test(phoneDigits(v)); }
function formatPhone(v) {
  const d = phoneDigits(v);
  if (/^0[57]\d{8}$/.test(d)) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  if (/^0\d{8}$/.test(d)) return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}`;
  return v;
}

// Coordonnées mémorisées dès la saisie (pas seulement après une commande réussie)
const PROFILE_FIELDS = ["company", "contact_name", "contact_phone", "contact_email"];
function rememberProfile() {
  const p = Store.getProfile();
  PROFILE_FIELDS.forEach(k => { p[k] = val(k).trim(); });
  Store.saveProfile(p);
}

// --- Commande en 2 écrans (patron, 08/11 : 1. quoi et où · 2. précisions, vous et le paiement) -------------------------------------------------------------
// Chaque bloc porte data-wiz="1|2|3" (un bloc à cheval : "1 2"), les options rares data-more (repliées).
// Les règles ne changent pas : « Continuer » lance les mêmes contrôles que l'envoi et s'arrête
// seulement sur un problème de l'écran affiché (ou d'avant).
function wizStepOf(el) {
  const w = el && el.closest && el.closest("[data-wiz]");
  if (!w) return el && el.closest && el.closest("#summary") ? wiz.n : null;
  const st = w.dataset.wiz.split(" ").map(Number);
  return st.includes(wiz.step) ? wiz.step : st[0];
}
// Une option déjà choisie (idée de l'accueil, brouillon, adresse enregistrée) : les options restent ouvertes
function wizUsedMore() {
  if (state.stops.length || val("payer") === "destinataire" || !form.drop_me.checked) return true;
  return ["post_send", "p2p_sale", "handoff", "round_trip", "leave_at_door"].some(n => form.elements[n] && form.elements[n].checked)
    || ["pickup_building", "pickup_floor", "pickup_apt", "pickup_code", "pickup_note"].some(n => val(n).trim());
}
// Un bloc dont tout est caché sur cet écran (ex. « Où récupérer ? » à l'écran 2 pour un colis) disparaît
function wizEmpty() {
  if (!wiz.on) return;
  // Formulaire caché (on est sur l'accueil) : rien n'a de taille, tout paraîtrait vide ; on recalcule à l'ouverture
  // de la commande (sinon « Adresse de livraison » restait cachée jusqu'à un rafraîchissement)
  if (!form.getClientRects().length) { form.querySelectorAll("fieldset.wiz-empty").forEach(fs => fs.classList.remove("wiz-empty")); return; }
  form.querySelectorAll("fieldset[data-wiz]").forEach(fs => {
    fs.classList.remove("wiz-empty");
    const kids = [...fs.children].filter(k => k.tagName !== "LEGEND");
    const inner = kids.flatMap(k => (k.matches(".fields") ? [...k.children] : [k]));
    if (inner.length && !inner.some(k => k.getClientRects().length)) fs.classList.add("wiz-empty");
  });
}
function wizLabels() {
  if (!wiz.on) return;
  wizEmpty();
  const n = wiz.step;
  $("#wizStepTxt").textContent = t("wizStep", { n, of: wiz.n });
  $("#wizTitle").textContent = n === wiz.n && ckOn() ? t("mcTitle") : t("wizT" + n);
  try { viewTitle(); } catch (e) { /* titre */ }
  $("#wizBack").classList.toggle("off", n === 1);
  form.classList.toggle("wiz-s1", n === 1);   // (patron 22/11) page magasin : pas de barre « Étape 1 sur 2 » vide en haut
  form.querySelectorAll(".wiz-seg i").forEach((i, k) => i.classList.toggle("on", k < n));
  const more = form.classList.contains("wiz-more");
  form.querySelectorAll("[data-wiz-more] b").forEach(b => { b.textContent = t(more ? "wizLess" : "wizMore"); });
  if (n < wiz.n) $("#submitBtn").textContent = t("wizNext");
  goLabel();
}
// Un écran sans rien à remplir (adresse enregistrée complète, commande chez un commerce) : on passe par-dessus
function wizStepEmpty(n) {
  const was = form.dataset.step;
  form.dataset.step = String(n);
  wizEmpty();
  const any = [...form.querySelectorAll("fieldset[data-wiz]")].some(fs => fs.dataset.wiz.split(" ").includes(String(n)) && !fs.classList.contains("wiz-empty") && fs.getClientRects().length);
  form.dataset.step = was;
  wizEmpty();
  return !any;
}
function wizGo(n, stay, fromBack) {
  if (!wiz.on) return;
  // (noté avant toute vérification : en vérifiant, l'écran change un instant de hauteur)
  const y0 = wiz.y0 != null ? wiz.y0 : window.scrollY; wiz.y0 = null;
  if (n === 2 && n !== wiz.step && wiz.n >= 3 && proShopOn() && wizStepEmpty(2)) n = wiz.step < 2 ? 3 : 1;
  const was = wiz.step;
  wiz.step = Math.max(1, Math.min(wiz.n, n));
  // Écran suivant : une page de plus dans l'historique (le retour du téléphone revient à l'écran d'avant)
  // (l'endroit de la page est noté sur l'écran qu'on quitte, pour y revenir pile)
  if (!fromBack && wiz.step > was && document.body.dataset.view === "order") {
    try { history.replaceState(Object.assign({}, history.state, { y: y0 }), ""); } catch (e) { /* ignore */ }
    history.pushState({ wiz: wiz.step }, "", "#commander"); here = location.href;
  }
  form.dataset.step = wiz.step;
  cartStepSet("e" + wiz.step + "/" + wiz.n);
  if (wizUsedMore()) form.classList.add("wiz-more");
  wizShowErr("");
  renderQuote();
  wizLabels();
  if (!stay) requestAnimationFrame(() => { const bar = $("#wizBar"); if (bar) window.scrollTo({ top: Math.max(0, bar.getBoundingClientRect().top + window.scrollY - 76), behavior: "smooth" }); });
}
// Un champ d'un autre écran (ou dans les options) doit être corrigé : on l'affiche d'abord
function wizReveal(el) {
  const st = wizStepOf(el);
  if (st && st !== wiz.step) wizGo(st, true);
  if (el.closest && el.closest("[data-more]") && !form.classList.contains("wiz-more")) { form.classList.add("wiz-more"); wizLabels(); }
}
function wizNext() {
  if (!wiz.on) return;
  wiz.y0 = window.scrollY;
  wiz.probe = true; wiz.lastTarget = null;
  let ok = false;
  try { ok = validateOrder(); } finally { wiz.probe = false; }
  const msg = showError.last || "", tgt = wiz.lastTarget;
  const st = ok ? wiz.n + 1 : tgt ? wizStepOf(tgt) || wiz.step : wiz.step;
  if (st > wiz.step) { showError(""); UI.track && UI.track("order_step_" + (wiz.step + 1)); return wizGo(wiz.step + 1); }
  // Le problème est sur cet écran (ou un écran d'avant) : on y va et on le montre
  if (UI.track) UI.track("order_block", { page: ("e" + wiz.step + ":" + (tgt ? tgt.name || tgt.id || tgt.className : "?")).slice(0, 40) });
  if (tgt === form.dropoff_address && !val("dropoff_address").trim()) { showError(""); return openDropSheet(); }
  showError(msg);
  if (tgt) { if (typeof tgt.focus === "function" && tgt.matches("input, select, textarea, button")) tgt.focus({ preventScroll: true }); else tgt.scrollIntoView({ block: "center", behavior: "smooth" }); needLast = null; setTimeout(() => hopFlag(tgt), 160); }
}
function wizShowErr(msg) {
  let box = $("#wizToast");
  if (!box) { box = document.createElement("div"); box.id = "wizToast"; box.className = "wiz-toast hidden"; box.setAttribute("role", "alert"); document.body.appendChild(box); }
  clearTimeout(wiz.toast);
  box.innerHTML = msg ? UI.esc(msg) + (softAsk ? `<br>${softBtn()}` : "") : "";
  box.classList.toggle("hidden", !msg);
  if (msg) wiz.toast = setTimeout(() => box.classList.add("hidden"), softAsk ? 15000 : 7000);
}
if (wiz.on) {
  form.classList.add("wiz");
  form.dataset.step = "1";
  $("#wizBack").addEventListener("click", () => { if (history.state && history.state.wiz === wiz.step && wiz.step > 1) history.back(); else wizGo(wiz.step - 1); });
  form.addEventListener("change", () => requestAnimationFrame(wizEmpty));
  form.addEventListener("click", e => {
    if (!e.target.closest("[data-wiz-more]")) return;
    form.classList.toggle("wiz-more");
    wizLabels();
  });
}

function softBtn() { return softAsk ? `<button type="button" class="btn btn-sm soft-go" data-soft-go="${softAsk}">${UI.esc(t("softGo"))}</button>` : ""; }
function showError(msg) {
  showError.last = msg || "";
  if (msg && !wiz.probe && needLast && Date.now() - needLast.at < 800) { const el = needLast.el; needLast = null; setTimeout(() => hopFlag(el), 120); }
  $("#formError").innerHTML = msg ? UI.esc(msg) + (softAsk ? `<br>${softBtn()}` : "") : "";
  $("#formError").classList.toggle("hidden", !msg);
  // Commande en 3 écrans : le message s'affiche aussi sur l'écran du problème
  if (msg && wiz.on && !wiz.probe) wizShowErr(msg);
  else if (!msg) wizShowErr("");
}
const showErrorFalse = msg => { showError(msg); return false; };
// « Liste de courses » vide (patron, 02/12 : 2 blocages de suite le 30/11) : au lieu d'un simple message d'erreur, la case
// s'ouvre avec des exemples à toucher et le micro (« Dites-la, on l'écrit ») ; ce qui est dit s'ajoute à la liste.
function shopListAdd(txt) {
  const ta = form.shopping_list, cur = ta.value.trim();
  ta.value = cur ? cur + "\n" + txt : txt;
  ta.rows = Math.min(9, Math.max(3, ta.value.split("\n").length + 1));
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}
// (patron, 12/12) liste vide = encore le seul blocage : les exemples et le micro s'affichent dès l'ouverture (sans attendre l'erreur)
function shopListAuto() {
  const help = document.getElementById("slHelp");
  const on = document.body.dataset.view === "order" && val("service") === "achat" && !state.shop && !rayonOn() && !val("shopping_list").trim();
  if (on) shopListNudge(true);
  else if (help && val("service") !== "achat") help.classList.add("hidden");
}
function shopListNudge(quiet) {
  const ta = form.shopping_list, box = ta.closest("label") || ta;
  let help = document.getElementById("slHelp");
  if (!help) {
    help = document.createElement("div"); help.id = "slHelp"; help.className = "sl-help";
    box.insertAdjacentElement("afterend", help);
    help.addEventListener("click", e => {
      const ex = e.target.closest("[data-sl-ex]");
      if (ex) { shopListAdd(ex.dataset.slEx); ex.remove(); return; }
      if (e.target.closest("[data-sl-mic]")) slMic(e.target.closest("[data-sl-mic]"));
    });
  }
  const ex = (t("slEx") || "").split("|").filter(Boolean);
  help.innerHTML = `${SpeechRec ? `<button type="button" class="sl-mic" data-sl-mic><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg><span>${UI.esc(t("slMic"))}</span></button>` : ""}
    <p>${UI.esc(t("slExT"))}</p><div class="sl-ex">${ex.map(x => `<button type="button" data-sl-ex="${UI.esc(x)}">+ ${UI.esc(x)}</button>`).join("")}</div>`;
  help.classList.remove("hidden");
  if (quiet) return;
  box.classList.add("sl-need");
  box.scrollIntoView({ block: "center", behavior: "smooth" });
  try { ta.focus({ preventScroll: true }); } catch (e) { ta.focus(); }
}
let slRec = null;
function slMic(btn) {
  if (slRec) { try { slRec.stop(); } catch (e) { /* déjà arrêté */ } return; }
  let r;
  try { r = new SpeechRec(); } catch (e) { return toastCart(t("micNo")); }
  r.lang = I18N.lang === "he" ? "he-IL" : "fr-FR"; r.interimResults = false; r.continuous = false; r.maxAlternatives = 1;
  const lbl = btn.querySelector("span"), was = lbl.textContent;
  const off = () => { slRec = null; btn.classList.remove("on"); lbl.textContent = was; };
  r.onresult = e => { const said = Array.from(e.results).map(x => x[0].transcript).join(" ").trim(); if (said) shopListAdd(said); };
  r.onerror = e => { off(); if (e.error === "not-allowed" || e.error === "service-not-allowed") toastCart(t("micDenied")); };
  r.onend = off;
  slRec = r; btn.classList.add("on"); lbl.textContent = t("slListen");
  UI.track("voice_start", { page: "shopping_list" });
  try { r.start(); } catch (e) { off(); }
}
let bhTimer = 0;
["shopping_list", "what_item"].forEach(n => form.elements[n] && form.elements[n].addEventListener("input", () => { clearTimeout(bhTimer); bhTimer = setTimeout(refreshBrandHint, 450); }));
form.addEventListener("change", e => { if (e.target && (e.target.name === "service" || e.target.name === "nearest_store")) { setTimeout(refreshBrandHint, 0); setTimeout(shopListAuto, 0); } });
form.shopping_list.addEventListener("input", () => { if (form.shopping_list.value.trim().length >= 3) { const b = form.shopping_list.closest(".sl-need"); if (b) b.classList.remove("sl-need"); } });

// --- Adresses choisies dans la liste (carte) -----------------------------------------
// Repère le type de lieu de retrait d'après le nom de l'enseigne
function detectPlaceKind(brand) {
  if (/super.?pharm|סופר.?פארם/i.test(brand)) return "superpharm";
  if (/דואר|doar|israel post|post office|bureau de poste/i.test(brand)) return "poste";
  if (/locker|לוקר|נקודת איסוף|pick.?up|relais/i.test(brand)) return "relais";
  return null;
}

// Enseigne (magasin, restaurant, poste…) : pas de bâtiment / étage / appt / code, N° facultatif
// Enseigne absente de la carte, indiquée par le client sur une rue sans numéro : on demande le numéro
const needsNo = p => !!(p && p.learned && !p.housenumber);
function setBrandMode(which, on) {
  // À la livraison, bâtiment, étage, appartement et code restent toujours affichés (même chez une enseigne :
  // un client peut habiter au-dessus, un bureau être au 3e) ; seul le départ chez une enseigne les cache
  if (which === "to") on = false;
  const pre = prefixOf(which);
  form.elements[pre + "_address"].closest(".fields").classList.toggle("brand-mode", !!on);
  if (on) DETAIL.forEach(k => { form.elements[pre + "_" + k].value = ""; });
}

function onPlacePicked(which, p, quiet) {
  // Une autre adresse choisie (pas « Ma position ») : les numéros voisins proposés ne valent plus
  if (!p.gps) { const old = document.querySelector(`.num-chips[data-for="${prefixOf(which)}"]`); if (old) old.remove(); }
  // Partenaire avec catalogue (HOP! Pro) choisi dans la recherche ou sur la carte : on ouvre sa boutique
  const stay = pc => !(state.partners.find(x => x.code === pc) || {}).pro;
  if (which === "from" && p.partnerCode) { state.shopDir = "from"; loadShop(p.partnerCode, stay(p.partnerCode)); return; }
  if (which === "to" && p.partnerCode && p.kind && BOTH_WAYS.includes(p.kind)) { state.shopDir = "to"; loadShop(p.partnerCode, stay(p.partnerCode)); return; }
  state.pick[which] = p;
  // Le champ du formulaire porte l'adresse choisie avant le calcul du prix
  if (ac[which] && ac[which].pickedLabel() !== p.label) ac[which].setPicked(p.label);
  setBrandMode(which, !!p.brand && !needsNo(p));
  const sel = form.elements[which + "_city"];
  if (p.cityId) sel.value = p.cityId;
  else if (p.city) { sel.value = OTHER; form.elements[which + "_other"].value = p.city; }
  state[which + "Point"] = { lat: p.lat, lon: p.lon };
  // Numéro de rue : rempli si la carte le connaît, sinon on invite à le saisir (sauf enseigne)
  const num = form.elements[which === "from" ? "pickup_number" : "dropoff_number"];
  num.value = p.housenumber || p.typedNo || "";
  // (sauf si le client est déjà passé à un autre champ entre-temps)
  const addr = form.elements[prefixOf(which) + "_address"];
  if (!quiet && !num.value && (!p.brand || needsNo(p))) setTimeout(() => { const a = document.activeElement; if (!a || a === document.body || a === addr) num.focus(); }, 50);
  // Départ dans un restaurant (annuaire, carte) : c'est un repas, pas un colis
  // Un pressing n'est jamais un repas : c'est une course d'objets (vêtements)
  if (which === "from" && isPressing(p) && val("service") === "repas" && !state.svcChosen) form.elements.service.value = "colis";
  if (which === "from" && p.food && !isPressing(p) && val("service") === "colis" && !state.homeKind && !state.svcChosen) {
    form.elements.service.value = "repas";
    state.homeKind = "resto";
    renderHomeStatic();
  }
  if (which === "from" && val("service") === "retrait" && p.brand) {
    const kind = detectPlaceKind(p.brand);
    if (kind) form.place_kind.value = kind;
  }
  syncVisibility();
  renderQuote();
  renderShopBanner();
  renderSaveBtns();
  if (which === "to" && form.nearest_store.checked) applyNearest();
  if (which === "from") renderWhenHints();
}

// --- Arrêts en plus (au plus CONFIG.pricing.stop.maxStops) : moitié prix s'ils sont sur le chemin ---------
const STOP = CONFIG.pricing.stop || { onWayKm: 1.5, onWayPercent: 50, maxStops: 2 };
const stopPoint = s => (s.place && s.place.lat != null ? { lat: Number(s.place.lat), lon: Number(s.place.lon) } : null);
function stopDetour(s) {
  const c = city => { const x = Pricing.cityById(CONFIG, city); return x ? { lat: x.lat, lon: x.lon } : null; };
  return Pricing.stopDetourKm(state.fromPoint || c(cityOf("from")), stopPoint(s), state.toPoint || c(cityOf("to")));
}
function stopOnWay(s) { const d = stopDetour(s); return d != null && d <= STOP.onWayKm; }
function renderStopInfo() {
  state.stops.forEach((s, i) => {
    const el = $(`#stopsList [data-stop="${i}"] .stop-way`);
    if (!el) return;
    const d = stopDetour(s);
    el.textContent = d == null ? "" : stopOnWay(s) ? t("stOnWay") : t("stOffWay", { km: d.toFixed(1).replace(".", I18N.lang === "he" ? "." : ",") });
    el.classList.toggle("off", d != null && !stopOnWay(s));
  });
  $("#addStop").classList.toggle("hidden", state.stops.length >= STOP.maxStops);
  form.extra_stops.value = state.stops.length;
}
function renderStops() {
  $("#stopsList").innerHTML = state.stops.map((s, i) => `<div class="stop-row" data-stop="${i}">
      <div class="stop-head"><b>📌 ${UI.esc(t("stN", { n: i + 1 }))}</b><span class="stop-way"></span><button type="button" class="btn btn-link btn-sm" data-stop-del="${i}">${UI.esc(t("stRemove"))}</button></div>
      <div class="stop-fields">
        <label class="f"><input data-stop-addr="${i}" value="${UI.esc(s.label || "")}" placeholder="${UI.esc(t("stAddrPh"))}" /></label>
        <label class="f stop-no"><input data-stop-no="${i}" value="${UI.esc(s.number || "")}" placeholder="${UI.esc(t("stNoPh"))}" autocomplete="off" /></label>
      </div>
      <div class="stop-do">${["deposer", "recuperer", "acheter"].map(k => `<button type="button" class="ch-chip${s.todo === k ? " on" : ""}" data-stop-do="${i}" data-v="${k}">${UI.esc(t("stDo_" + k))}</button>`).join("")}</div>
      <label class="f"><input data-stop-note="${i}" value="${UI.esc(s.note || "")}" placeholder="${UI.esc(t("stNotePh"))}" /></label>
    </div>`).join("");
  state.stops.forEach((s, i) => {
    Places.attach($(`#stopsList [data-stop-addr="${i}"]`), {
      lang: () => I18N.lang,
      texts: () => ({ none: t("addrNone"), down: t("addrDown"), partner: t("ensPartner"), notOnMap: t("addrNotOnMap"), notOnMapSub: t("addrNotOnMapSub"), brandAddr: t("addrBrandAddr"), soon: t("addrSoon"), didYouMean: t("addrDidYou") }),
      onPick: p => { s.place = p; s.label = p.label; renderStopInfo(); renderQuote(); },
      onClear: () => { s.place = null; s.label = ""; renderStopInfo(); renderQuote(); }
    });
  });
  renderStopInfo();
}
function stopsForOrder() {
  return state.stops.map(s => ({
    address: [s.place ? (s.place.brand ? s.place.brand + ", " : "") + (s.place.streetName || s.place.street || "") : s.label, s.number].filter(Boolean).join(" ").trim(),
    city: s.place ? s.place.city || null : null, lat: s.place ? s.place.lat : null, lon: s.place ? s.place.lon : null,
    todo: s.todo || "deposer", note: (s.note || "").trim() || null, on_way: stopOnWay(s)
  }));
}

// --- Tabac et alcool : 18 ans et plus, pas d'alcool entre 23 h et 6 h ; achat au plus près du client ---------
const TOBACCO_RE = /cigar|clope|tabac|marlboro|winston|camel|נובלס|סיגרי|טבק|סיגר/i;
const ALCOHOL_RE = /alcool|bi[eè]re|\bvins?\b|vodka|whisk|arak|rhum|champagne|tequila|\bgin\b|liqueur|בירה|יין|וודקה|ערק|ויסקי|אלכוהול|שמפניה/i;
const adultItems = () => [...new Set([form.has_tobacco.checked && "tabac", form.has_alcohol.checked && "alcool"].concat(exAdult()).filter(Boolean))];
// (panier unique) Tabac / alcool ajoutés à la commande d'un magasin (« à prendre aussi ») : 18+ demandé quel que soit le service
const exAdult = () => state.shop ? [...new Set((state.extras || []).filter(x => x && x.adult).map(x => x.adult))] : [];
const adultAsk = () => val("service") === "achat" || exAdult().length > 0;
function alcoholForbiddenAt(d) { if (!d) return false; const h = Pricing.localParts(d, CONFIG.timezone).hour; return h >= 23 || h < 6; }
function syncAdult() {
  const achat = adultAsk();
  form.classList.toggle("adult-on", exAdult().length > 0);
  exAdult().forEach(k => { const f = k === "tabac" ? form.has_tobacco : k === "alcool" ? form.has_alcohol : null; if (f && !f.checked) f.checked = true; });
  // (la case vit dans « Départ », caché pour une commande chez un commerce : elle vient juste avant la fin du formulaire)
  const ab = document.querySelector(".adult-box");
  if (ab) {
    if (!ab._home) ab._home = { parent: ab.parentNode, next: ab.nextSibling };
    const spot = form.querySelector('[data-wiz-more][data-wiz="2"]');
    if (exAdult().length) { ab.classList.remove("hidden"); if (spot && ab.nextSibling !== spot) spot.before(ab); }
    else if (ab.parentNode !== ab._home.parent) ab._home.parent.insertBefore(ab, ab._home.next);
  }
  const any = achat && adultItems().length > 0;
  $("#adultOkBox").classList.toggle("hidden", !any);
  $("#alcoholNote").classList.toggle("hidden", !(achat && form.has_alcohol.checked && alcoholForbiddenAt(pickupDate() || new Date())));
}
// « Le plus proche de chez moi » : le départ devient l'adresse du client, le livreur choisit le magasin
function applyNearest() {
  const on = val("service") === "achat" && form.nearest_store.checked;
  form.classList.toggle("near-on", on);
  // Plus besoin de l'adresse du magasin, ni de contact sur place
  [form.pickup_address, form.pickup_number, form.from_city, form.pickup_contact, form.pickup_phone].forEach(el => el && el.closest("label").classList.toggle("hidden", on));
  ['.saved-addrs[data-for="from"]', '[data-geo="from"]', '[data-kind="pickup"]', '[data-details="pickup"]'].forEach(q => {
    const el = form.querySelector(q); if (el) (el.closest(".addr-tools") || el).classList.toggle("near-hide", on);
  });
  if (!on && state.pick.from && state.pick.from.nearest) {
    state.pick.from = null; state.fromPoint = null; form.pickup_address.value = ""; setBrandMode("from", false); renderQuote();
  }
  if (!on || !state.pick.to) return;
  const p = Object.assign({}, state.pick.to, { brand: t("nearBrand"), partnerCode: null, nearest: true });
  p.label = [p.brand, cityLabel(p.cityId || p.city)].filter(Boolean).join(", ");
  onPlacePicked("from", p, true);
}

// « Récupérer où ? » : le client tape un produit (eau, couches, Acamol, sushi…) au lieu d'un magasin.
// On lui propose le rayon HOP! qui l'a (le livreur va au magasin le plus proche) et les catalogues des commerces.
// Recherche intelligente (06/11/2026) : synonymes FR / HE / translittération (pain = לחם = lehem), singulier / pluriel,
// petites fautes de frappe ; les synonymes viennent de la base (search_synonyms, le patron peut en ajouter)
const synNorm = x => phNorm(String(x || "").replace(/œ/gi, "oe")).replace(/\s+/g, " ").trim();
let SYN = [];
Store.searchSynonyms().then(l => { if (Array.isArray(l)) SYN = l.map(g => (g || []).map(synNorm)); }).catch(() => {});
function searchTerms(q) {
  const n = synNorm(q), out = new Set([n]);
  // (pluriel : pas sur les mots de 4 lettres, sinon « Mars » cherchait « mar » et trouvait « Marlboro »)
  if (n.length > 4 && /[sx]$/.test(n)) out.add(n.slice(0, -1));
  else if (n === "eaux") out.add("eau");
  for (const g of SYN) if ([...out].some(t => g.includes(t))) g.forEach(w => out.add(w));
  return [...out].filter(t => t.length >= 2);
}
// Distance d'édition (fautes de frappe), arrêtée dès qu'elle dépasse max
function editDist(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]; let low = i;
    for (let j = 1; j <= b.length; j++) { cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); low = Math.min(low, cur[j]); }
    if (low > max) return max + 1;
    prev = cur;
  }
  return prev[b.length];
}
const TOP_BREAD = /^(pain|pains|baguette|baguettes|לחם|באגט)$/;
function rayonHits(q, max) {
  const n = synNorm(q);
  if (n.length < 3 || !window.Rayons) return [];
  const terms = searchTerms(q), out = [], seen = new Set();
  // Début d'un mot seulement (« eau » ne trouve pas « gâteau », « מים » pas « קונדומים ») ; les courses du quotidien d'abord
  const at = (txt, k) => k === 0 || /[\s(/'-]/.test(txt[k - 1]);
  // Note du mot trouvé (plus petit = mieux) : 0 = le produit lui-même, en tête du nom ou juste après la marque, mot entier
  // (« Tnuva · Lait 1 % ») ; 1 = mot entier plus loin (« chocolat au lait ») ; 2-3 = début d'un mot plus long (« Milky », « Milka »
  // pour « lait » = milk) ; -1 = rien. Patron, 10/11 : « je tape lait et pas un lait qui ressort »
  const word = txt => { let best = -1; for (const t of terms) for (let k = txt.indexOf(t); k >= 0; k = txt.indexOf(t, k + 1)) if (at(txt, k)) {
    const whole = !/[\p{L}\p{N}]/u.test(txt[k + t.length] || ""), lead = k === 0 || /·\s*$/.test(txt.slice(Math.max(0, k - 3), k));
    const sc = whole ? (lead ? 0 : 1) : (lead ? 2 : 3); if (best < 0 || sc < best) best = sc; } return best; };
  const all = [], catHit = {};
  for (const r of Rayons.ALL) for (const i of Rayons.items(r)) {
    const name = synNorm(`${i.fr} ${i.he}`), opts = synNorm((i.opt || []).map(o => `${o.fr} ${o.he}`).join(" "));
    all.push({ r, i, name, opts });
    const k = word(name), ko = k < 0 ? word(opts) : -1;
    // Notre baguette (Rouah Hamatok, patron, 21/11) : en tête quand on tape « pain » / « לחם », même si le mot n'est pas dans son nom
    const top = i.id === "baguette" && TOP_BREAD.test(n);
    if (top) { if (!seen.has(r.id + ":" + i.id)) out.push({ r, i, s: -1 }); seen.add(r.id + ":" + i.id); continue; }
    if (k < 0 && ko < 0) continue;
    // La rubrique du produit va avec le mot cherché (rubrique « Lait » pour « lait ») : il passe devant
    const ck = r.id + ":" + i.c;
    if (!(ck in catHit)) { const c = (r.cats || []).find(x => x.id === i.c); catHit[ck] = !!c && word(synNorm(`${c.id} ${c.fr || ""} ${c.he || ""}`)) >= 0; }
    out.push({ r, i, s: ((k >= 0 ? k : 4) * 2 + (catHit[ck] ? 0 : 1)) * 2 + (r.id === "super" ? 0 : 1) });
  }
  // Le mot est le nom d'une rubrique (« cigarettes », « bières », « vins ») : tous ses produits (patron, 12/11 : « cigarettes »
  // doit montrer le petit catalogue de cigarettes, pas des gaufrettes)
  if (!out.length) for (const r of Rayons.ALL) for (const c of (r.cats || [])) {
    if (word(synNorm(`${c.fr || ""} ${c.he || ""}`)) < 0) continue;
    Rayons.items(r).filter(i => i.c === c.id).forEach((i, k) => out.push({ r, i, s: 1 + k / 100 }));
  }
  // Rien trouvé : une faute de frappe ? (« chocolta », « bnaane ») : un mot du produit presque pareil
  if (!out.length && n.length >= 4) {
    const lim = n.length >= 7 ? 2 : 1;
    for (const x of all) {
      const ws = `${x.name} ${x.opts}`.split(/[\s(/,'-]+/).filter(w => w.length >= 3);
      let d = lim + 1, at0 = false;
      ws.forEach((w, k) => { const e = editDist(n, w, lim); if (e < d || (e === d && k === 0)) { d = e; at0 = k === 0; } });
      // (le mot presque pareil au début du nom passe devant : « chocolta » → « Chocolat » avant « Lait chocolaté »)
      if (d <= lim) out.push({ r: x.r, i: x.i, s: 10 + d * 4 + (at0 ? 0 : 2) + (x.r.id === "super" ? 0 : 1) });
    }
  }
  return out.sort((a, b) => a.s - b.s).filter(x => { const key = phNorm(x.i.fr); if (seen.has(key)) return false; seen.add(key); return true; }).slice(0, max);
}
// « cigarettes », « bières »… : le nom d'une rubrique d'un rayon (→ on ouvre directement cette rubrique)
function rayonCatHit(q) {
  const n = synNorm(q);
  if (n.length < 3 || !window.Rayons) return null;
  for (const r of Rayons.ALL) for (const c of (r.cats || [])) if (synNorm(`${c.fr || ""} ${c.he || ""}`).split(/[\s,&]+/).some(w => w.length >= 3 && n.length >= 4 && (w === n || w.startsWith(n)))) return { r, c };
  return null;
}
function goRayonFind(r, q) {
  const ch = rayonCatHit(q);
  if (ch && ch.r.id === r.id) { goKind(r.kind); state.pharmaCat = ch.c.id; state.phQ = ""; renderPharma(); return; }
  goKind(r.kind);
  state.phQ = q;
  renderPharma();
  const qIn = document.querySelector("#pharmaBox [data-ph-q]");
  if (qIn) qIn.value = q;
}
const prodSuggest = q => rayonHits(q, 4).map(({ r, i }) => ({ quick: true, prod: true, icon: i.e || "🛒",
  title: I18N.lang === "he" ? i.he || i.fr : i.fr, sub: t("acRayon", { rayon: phName(r.title) }), apply: () => goRayonFind(r, q) }));
// « Où acheter ? » : on cherche un magasin ou une adresse, jamais un produit (demande du patron, 06/11/2026)
const buySuggest = q => (val("service") === "achat" ? [] : prodSuggest(q));
const buySuggestLater = q => (val("service") === "achat" ? Promise.resolve([]) : prodSuggestLater(q));
async function prodSuggestLater(q) {
  if (phNorm(q).trim().length < 3) return [];
  // Produit de nos rayons (eau, lait…) : seulement les commerces qui en vendent vraiment, pas les restaurants
  const staple = rayonHits(q, 1).length > 0;
  // Un résultat par commerce : « 61 articles “eau” chez HOP! chez Carrefour · dès 2,5 ₪ » ; le toucher ouvre le commerce
  // avec la recherche déjà remplie (tous les articles trouvés, pas un seul)
  const shops = ((await Store.productsSearchShops(q)) || []).filter(p => !staple || !/restaurant|resto|cafe/i.test(p.kind || ""));
  const qq = q.trim();
  // Tout le magasin Rami Lévy : s'il a le produit (même hors promos), il apparaît aussi
  if (!shops.some(p => p.code === RL_CODE) && (state.showcase || []).some(x => x.code === RL_CODE)) {
    try { const rl = await Store.rlFind(qq, 20); if (rl.length) shops.splice(Math.min(1, shops.length), 0, { code: RL_CODE, shop: ((state.showcase || []).find(x => x.code === RL_CODE) || {}).name || "HOP! chez Rami Lévy", n: rl.length, min: Math.min(...rl.map(x => Number(x.p))), sample: rl.slice(0, 2).map(x => x.n) }); }
    catch (e) { /* rien */ }
  }
  return shops.slice(0, 4).map(p => ({ quick: true, prod: true, top: true, icon: "⭐",
    title: t(Number(p.n) > 1 ? "acShopHits" : "acShopHit", { n: p.n, q: qq, shop: UI.bi(p.shop) }),
    sub: (Number(p.n) > 1 ? t("acFrom", { price: money(p.min) }) : money(p.min)) + ((p.sample || []).length ? " · " + p.sample.slice(0, 2).map(x => UI.bi(String(x).replace(/\s*\[[^\]]*\]\s*$/, ""))).join(", ") : ""),
    apply: () => { state.findItem = null; state.cgQNext = qq; state.shopDir = ""; loadShop(p.code); } }));
}
// Hauteur réelle de la barre du bas (elle grandit avec le détail du prix) : « Voir la commande » se pose au-dessus, jamais dessous
(function watchMobileBar() {
  const bar = document.getElementById("mobileBar");
  if (!bar || !window.ResizeObserver) return;
  new ResizeObserver(() => { const h = bar.offsetHeight; if (h) document.documentElement.style.setProperty("--mb-h", h + "px"); }).observe(bar);
})();
function attachPlaces() {
  ["from", "to"].forEach(which => {
    ac[which] = Places.attach(form.elements[which === "from" ? "pickup_address" : "dropoff_address"], {
      lang: () => I18N.lang,
      texts: () => ({ none: t("addrNone"), down: t("addrDown"), partner: t("ensPartner"), notOnMap: t("addrNotOnMap"), notOnMapSub: t("addrNotOnMapSub"), brandAddr: t("addrBrandAddr"), soon: t("addrSoon"), didYouMean: t("addrDidYou") }),
      onPick: p => onPlacePicked(which, p),
      quick: () => quickPlaces(which, false),
      suggest: which === "from" ? buySuggest : null,
      groceryOnly: which === "from" ? (q => val("service") === "achat" && rayonHits(q, 1).length > 0) : null,
      suggestLater: which === "from" ? buySuggestLater : null,
      streetsOnly: which === "to",
      onClear: () => { state.pick[which] = null; setBrandMode(which, false); renderQuote(); renderShopBanner(); renderSaveBtns(); }
    });
  });
}

// --- Carnet d'adresses et compte client (enregistrés sur le téléphone) -----------------
const DETAIL = ["building", "floor", "apt", "code"];
const prefixOf = which => (which === "from" ? "pickup" : "dropoff");

function addrLabel(a) {
  const city = cityLabel(a.cityId || a.city);
  return [a.brand, `${a.street} ${a.number}`.trim(), city].filter(Boolean).join(", ") + (a.apt ? ` · ${t("aptShort")} ${a.apt}` : "");
}

// 🏠 Maison, 💼 Travail, ⭐ un nom choisi, 🏪 une enseigne, 📍 une adresse
function addrIcon(a) { return a.tag === "home" ? "🏠" : a.tag === "work" ? "💼" : a.tag ? "⭐" : a.brand ? "🏪" : "📍"; }
function addrChip(a) {
  const name = a.tag === "home" ? t("tagHome") : a.tag === "work" ? t("tagWork") : a.tag ? a.name : "";
  return `${addrIcon(a)} ${name ? `<b>${UI.esc(name)}</b> · ` : ""}${UI.esc(addrLabel(a))}`;
}

// Netanya d'abord : nos clients habitent Netanya, leurs adresses de Netanya (ou de la ville de départ) passent en tête
function cityRank(a) {
  const c = a && (a.cityId || a.city), from = (typeof cityOf === "function" && cityOf("from")) || CONFIG.homeCity;
  return c === from ? 0 : c === CONFIG.homeCity ? 1 : 2;
}
const byCityFirst = (x, y) => cityRank(x.a || x) - cityRank(y.a || y);
function tagName(a) { return a.tag === "home" ? t("tagHome") : a.tag === "work" ? t("tagWork") : a.tag ? a.name : ""; }
// Raccourcis de la liste des adresses : « Ma position » puis les adresses enregistrées
function quickPlaces(which, isHome) {
  const after = () => { const p = state.pick[which]; if (p && home.ac[which]) home.ac[which].setPicked(p.label); if (p && ac[which]) ac[which].setPicked(p.label); syncHome(); };
  // « Où acheter ? » : ni « Ma position » ni la maison, seulement les commerces enregistrés (la recherche trouve les autres)
  if (which === "from" && val("service") === "achat") return (val("shopping_list") + val("notes")).trim() ? [] : Store.getAddresses().filter(a => a.brand).sort(byCityFirst).slice(0, 6).map(a => ({ quick: true, icon: addrIcon(a), title: addrLabel(a), sub: "",
    match: addrLabel(a), apply: () => { applySavedAddr(which, a); after(); } }));
  const list = [{ quick: true, icon: "📍", title: t("myPosChip").replace(/^📍\s*/, ""), sub: t("qpPosSub"), apply: async () => {
    // (patron, 01/12 : « le bouton ne marchait pas du tout, rien ne sortait ») on voit tout de suite que ça cherche,
    // et l'erreur s'affiche en haut de l'écran (plus jamais un message caché plus bas dans la page)
    const busy = toastCart(t("geoLocating"), 15000);
    const err = await Promise.race([locateInto(which), new Promise(r => setTimeout(() => r(inAppBrowser() ? "geoInApp" : "geoNone"), 16000))]);
    if (busy) busy.remove();
    if (err) { toastCart(t(err), 6000); (isHome ? showHomeErr : showError)(t(err)); } else { toastCart(t("geoOk"), 2500); after(); }
  } }];
  // Livraison : chez le client, jamais à l'adresse d'un commerce enregistré (les commerces restent pour « Récupérer où ? »)
  const other = state.pick[which === "from" ? "to" : "from"];
  Store.getAddresses().filter(a => (which !== "to" || !a.brand) && !(other && isSavedPick(other, a))).sort(byCityFirst).slice(0, 10).forEach(a => list.push({ quick: true, icon: addrIcon(a), title: tagName(a) || addrLabel(a), sub: tagName(a) ? addrLabel(a) : "",
    match: [tagName(a), addrLabel(a)].join(" "),
    apply: () => { applySavedAddr(which, a); after(); } }));
  return list;
}

function renderSavedAddrs() {
  const list = Store.getAddresses();
  if (list.length) setTimeout(() => { try { ensureDefaultTo(); } catch (e) { /* ignore */ } }, 0);
  if (home.ac.from) renderHomeStatic();
  // Comme dans les applis : 🏠 Maison et 💼 Travail toujours proposés (à ajouter s'ils manquent), puis les autres adresses
  const slot = tag => { const i = list.findIndex(a => a.tag === tag); return i >= 0
    ? `<button type="button" class="addr-chip tagged" data-addr="${i}">${addrChip(list[i])}</button>`
    : `<button type="button" class="addr-chip add" data-add-tag="${tag}">＋ ${tag === "home" ? "🏠 " + UI.esc(t("tagHome")) : "💼 " + UI.esc(t("tagWork"))}</button>`; };
  const others = list.map((a, i) => ({ a, i })).filter(x => x.a.tag !== "home" && x.a.tag !== "work").sort(byCityFirst).slice(0, 4);
  const html = `<small>${UI.esc(t("savedTitle"))}</small>${slot("home")}${slot("work")}`
    + others.map(x => `<button type="button" class="addr-chip" data-addr="${x.i}">${addrChip(x.a)}</button>`).join("")
    + `<button type="button" class="addr-chip add" data-add-tag="other">＋ ${UI.esc(t("asAddOther"))}</button>`;
  document.querySelectorAll(".saved-addrs").forEach(box => { box.classList.remove("hidden"); box.dataset.key = ""; box.innerHTML = box.dataset.for === "to" ? toAddrsHtml(list) : box.dataset.for === "from" ? fromAddrsHtml(list) : html; });
  markAddrChips();
}
// « Récupérer où ? » : la recherche d'abord (voir styles), puis une liste propre : Ma position, puis les adresses et
// commerces enregistrés (une ligne chacun : nom en gras, adresse dessous) ; celle choisie est cochée
function fromAddrsHtml(list) {
  const sub = a => UI.esc([`${a.street || ""} ${a.number || ""}`.trim(), cityLabel(a.cityId || a.city)].filter(Boolean).join(", ") + (a.apt ? ` · ${t("aptShort")} ${a.apt}` : ""));
  const title = a => a.brand ? UI.bi(a.brand) : tagName(a) || `${a.street || ""} ${a.number || ""}`.trim();
  // adresse sans nom : la rue en titre, seulement la ville (et l'appartement) dessous
  const line = a => a.brand || tagName(a) ? sub(a) : UI.esc(cityLabel(a.cityId || a.city) + (a.apt ? ` · ${t("aptShort")} ${a.apt}` : ""));
  const ico = a => a.brand ? "🏪" : a.tag === "home" ? "🏠" : a.tag === "work" ? "💼" : "📍";
  // « Où acheter ? » : jamais la maison ni « Ma position » ; les magasins qui vont avec la commande (demande du patron, 06/11/2026)
  // (ses commerces enregistrés, restaurants compris, seulement tant qu'il n'a pas dit ce qu'il veut)
  if (val("service") === "achat") return buyShopsHtml((val("shopping_list") + val("notes")).trim() ? [] : list.map((a, i) => ({ a, i })).filter(x => x.a.brand).sort(byCityFirst).slice(0, 4), ico, title, line);
  // (l'adresse déjà choisie pour la livraison n'est jamais proposée comme départ, et inversement)
  const rows = list.map((a, i) => ({ a, i })).filter(x => !(state.pick.to && isSavedPick(state.pick.to, x.a))).sort(byCityFirst).slice(0, 6);
  return `<p class="pk-h">${UI.esc(t("pkSaved"))}</p><div class="pk-list">
    <button type="button" class="pk-row pk-pos" data-geo="from"><i aria-hidden="true">🧭</i><span><b>${UI.esc(t("pkPos"))}</b><small>${UI.esc(t("pkPosSub"))}</small></span></button>
    ${rows.map(x => `<button type="button" class="pk-row" data-addr="${x.i}"><i aria-hidden="true">${ico(x.a)}</i><span><b>${UI.esc(title(x.a))}</b><small>${line(x.a)}</small></span><em class="sa-tick" aria-hidden="true">✓</em></button>`).join("")}
  </div>`;
}
// Les magasins pour la commande : d'après ce qu'il a écrit (lait, pain → supermarchés ; Acamol → pharmacies…),
// les boutiques HOP! qui ont ces produits (HOP! chez Carrefour…), « le plus proche » (le livreur choisit), ses commerces enregistrés
const RAY_ENS = { super: "super", pharm: "pharm", bakery: "breakfast", baby: "baby", pets: "pet", home: "home", gift: "flower", tabac: "super" };
function buyCats() {
  const txt = [val("shopping_list"), val("notes")].join(",");
  const cats = [];
  parseList(txt).concat(txt.trim() && !parseList(txt).length ? [{ name: txt }] : []).forEach(it => {
    const h = rayonHits(it.name, 1)[0], c = h && RAY_ENS[h.r.id];
    if (c && !cats.includes(c)) cats.push(c);
  });
  return cats.length ? cats.slice(0, 3) : ["super"];
}
function buyShopsHtml(saved, ico, title, line) {
  const cats = buyCats();
  const hop = cats.includes("super") ? (state.showcase || []).filter(x => isHopShop(x) && x.products).slice(0, 2) : [];
  const row = (attrs, icon, b, sm) => `<button type="button" class="pk-row" ${attrs}><i aria-hidden="true">${icon}</i><span><b>${b}</b><small>${sm}</small></span></button>`;
  return `<p class="pk-h">${UI.esc(t("pkBuyH"))}</p><div class="pk-list">
    ${hop.map(x => row(`data-pro="${UI.esc(x.code)}"`, "🛒", escHop(UI.bi(x.name)), UI.esc(t("pkHopSub")))).join("")}
    ${cats.map(c => row(`data-buy-ens="${c}"`, "🏪", UI.esc(String(t("ens_" + c)).replace(/^\P{L}+/u, "")), UI.esc(t("pkEnsSub")))).join("")}
    ${row("data-buy-near", "🧭", UI.esc(String(t("pkNear")).replace(/^\P{L}+/u, "")), UI.esc(t("pkNearSub")))}
    ${saved.map(x => `<button type="button" class="pk-row" data-addr="${x.i}"><i aria-hidden="true">${ico(x.a)}</i><span><b>${UI.esc(title(x.a))}</b><small>${line(x.a)}</small></span><em class="sa-tick" aria-hidden="true">✓</em></button>`).join("")}
  </div>`;
}
document.addEventListener("click", e => {
  const en = e.target.closest(".saved-addrs [data-buy-ens]");
  if (en) return openEns(en.dataset.buyEns);
  if (e.target.closest(".saved-addrs [data-buy-near]")) { form.nearest_store.checked = true; form.nearest_store.dispatchEvent(new Event("change", { bubbles: true })); return; }
  const pr = e.target.closest(".saved-addrs [data-pro]");
  if (pr) { state.shopDir = ""; loadShop(pr.dataset.pro); }
});
// « Où livrer ? » : on livre le client chez lui → 🏠 Maison en grande carte, 💼 Travail en plus petit, les autres adresses
// repliées en une ligne ; jamais un commerce enregistré (il reste proposé seulement pour « Récupérer où ? »)
function toAddrsHtml(list) {
  const idx = tag => list.findIndex(a => a.tag === tag && !a.brand);
  const sub = a => UI.esc([`${a.street || ""} ${a.number || ""}`.trim(), cityLabel(a.cityId || a.city)].filter(Boolean).join(", ") + (a.apt ? ` · ${t("aptShort")} ${a.apt}` : ""));
  const h = idx("home"), w = idx("work");
  // Adresse enregistrée déjà choisie : seulement SA carte (pas de « Travail », « Autres adresses »…) ; « Changer d'adresse » rouvre la liste
  const pi = list.findIndex(a => !a.brand && isSavedPick(state.pick.to, a));
  const pickName = a => a.tag === "home" ? t("tagHome") : a.tag === "work" ? t("tagWork") : a.name || t("asOther");
  if (pi >= 0 && !state.toOpen && !state.toChoose) {
    // Au plus simple : UNE carte (où, et les détails en petit) et UN bouton « Changer »
    const a = list[pi], tg = a.tag === "home" || a.tag === "work" ? a.tag : "other", det = addrDet(a);
    return `<div class="sa-card sa-${tg} on sa-picked"><i aria-hidden="true">${tg === "home" ? "🏠" : tg === "work" ? "💼" : "📍"}</i>
      <span><b>${UI.esc(pickName(a))}</b><small>${sub(a)}</small></span>
      <button type="button" class="sa-change" data-sum-change>${UI.esc(t("sumChangeShort"))}</button>${det ? `<small class="sa-det">${UI.esc(det)}</small>` : ""}${farNote(a)}</div>`;
  }
  // Liste propre (comme « Récupérer où ? ») : Maison, Travail, les autres adresses, puis « Une autre adresse »
  const rows = list.map((a, i) => ({ a, i })).filter(x => !x.a.brand && !(state.pick.from && isSavedPick(state.pick.from, x.a)))
    .sort((x, y) => byCityFirst(x, y) || ({ home: 0, work: 1 }[x.a.tag] ?? 2) - ({ home: 0, work: 1 }[y.a.tag] ?? 2)).slice(0, 6);
  const rTitle = a => tagName(a) || `${a.street || ""} ${a.number || ""}`.trim();
  const rLine = a => tagName(a) ? sub(a) : UI.esc(cityLabel(a.cityId || a.city) + (a.apt ? ` · ${t("aptShort")} ${a.apt}` : ""));
  const rIco = a => a.tag === "home" ? "🏠" : a.tag === "work" ? "💼" : "📍";
  const addRow = tag => `<button type="button" class="pk-row pk-add" data-add-tag="${tag}"><i aria-hidden="true">${tag === "home" ? "🏠" : "💼"}</i><span><b>＋ ${UI.esc(t(tag === "home" ? "tagHome" : "tagWork"))}</b><small>${UI.esc(t("pkAddSub"))}</small></span></button>`;
  return `<div class="pk-list">${rows.map(x => `<button type="button" class="pk-row" data-addr="${x.i}" data-addr-tag="${x.a.tag || "other"}"><i aria-hidden="true">${rIco(x.a)}</i><span><b>${UI.esc(rTitle(x.a))}</b><small>${rLine(x.a)}</small></span><em class="sa-tick" aria-hidden="true">✓</em></button>`).join("")}
    ${h < 0 ? addRow("home") : ""}${w < 0 ? addRow("work") : ""}
    <button type="button" class="pk-row pk-new" data-sum-other><i aria-hidden="true">✏️</i><span><b>${UI.esc(t("sumOther"))}</b><small>${UI.esc(t("pkOtherSub"))}</small></span></button></div>
    ${pi >= 0 && state.toChoose ? `<button type="button" class="sa-link sa-edit" data-sum-edit="${pi}">${UI.esc(t("accEdit"))} · ${UI.esc(pickName(list[pi]))}</button>` : ""}`;
}
// Adresse de livraison dans une autre ville que le départ : on le dit clairement sur la carte (prix entre deux villes)
function farNote(a) {
  const to = a.cityId || a.city, from = cityOf("from") || CONFIG.homeCity;
  if (!to || !from || to === from) return "";
  return `<small class="sa-far">🚗 ${UI.esc(t("saFar", { city: cityLabel(to), from: cityLabel(from) }))}</small>`;
}
// Détails d'une adresse enregistrée, en une ligne (type, bâtiment, étage, code, note)
function addrDet(a) {
  return [a.kind ? t("kind_" + a.kind) : "", a.building ? t("building") + " : " + a.building : "", a.floor ? t("floor") + " : " + a.floor : "",
    a.apt ? t("apt") + " : " + a.apt : "", NO_CODE.test(a.code || "") ? t("noCode") : a.code ? t("entryCode") + " : " + a.code : "", a.note || ""].filter(Boolean).join(" · ");
}

// --- Fenêtre « Ajouter / modifier une adresse » (Maison, Travail, autre) ----------------------
const sheet = { tag: null, which: null, idx: -1, pick: null, ac: null };
function openAddrSheet(tag, which, idx) {
  const list = Store.getAddresses(), a = idx >= 0 ? list[idx] : list.find(x => tag !== "other" && x.tag === tag);
  Object.assign(sheet, { tag, which: which || null, idx: a ? list.indexOf(a) : -1, pick: null });
  const titleKey = tag === "home" ? "tagHome" : tag === "work" ? "tagWork" : "asOther";
  $("#asTitle").textContent = (tag === "home" ? "🏠 " : tag === "work" ? "💼 " : "⭐ ") + t(titleKey);
  [["asNameLbl", "tagNamePh"], ["asAddrLbl", "asAddrLbl"], ["asNoLbl", "asNoLbl"], ["asFloorLbl", "floor"], ["asAptLbl", "apt"], ["asCodeLbl", "entryCode"], ["asNoteLbl", "addrNote"]]
    .forEach(([id, k]) => { $("#" + id).textContent = t(k); });
  $("#asPos").textContent = t("myPosChip"); $("#asSave").textContent = t("asSave"); $("#asDel").textContent = "✕ " + t("accDelete");
  document.querySelector("#addrSheet .as-name").classList.toggle("hidden", tag !== "other");
  $("#asName").value = a && a.tag === "other" ? a.name || "" : "";
  $("#asNo").value = a ? a.number || "" : ""; $("#asFloor").value = a ? a.floor || "" : ""; $("#asApt").value = a ? a.apt || "" : "";
  // Le code d'entrée (ou « Pas de code d'entrée ») est gardé dans l'adresse : on ne le redemande plus à la commande
  $("#asNoCodeLbl").textContent = t("noCode"); $("#asNoCode").checked = !!(a && NO_CODE.test(a.code || ""));
  $("#asCode").value = a && !NO_CODE.test(a.code || "") ? a.code || "" : ""; $("#asCode").disabled = $("#asNoCode").checked;
  $("#asNote").value = a ? a.note || "" : "";
  // Immeuble / maison individuelle (/ bureau pour « Travail ») : choisi une fois, étage + porte + code demandés pour un immeuble
  sheet.kind = a && a.kind && a.kind !== "commerce" ? a.kind : a && (a.apt || a.floor) ? (tag === "work" ? "bureau" : "appartement") : null;
  document.querySelectorAll("#asKind [data-as-kind]").forEach(b => {
    const k = b.dataset.asKind; b.textContent = k === "appartement" ? "🏢 " + t("sdFlat") : k === "maison" ? "🏡 " + t("sdHouse") : t("kind_bureau");
    b.classList.toggle("hidden", k === "bureau" && tag !== "work");
  });
  asKindSync();
  $("#asErr").classList.add("hidden");
  $("#asDel").classList.toggle("hidden", sheet.idx < 0);
  if (!sheet.ac) sheet.ac = Places.attach($("#asAddr"), {
    lang: () => I18N.lang, streetsOnly: true,
    texts: () => ({ none: t("addrNone"), down: t("addrDown"), partner: t("ensPartner"), notOnMap: t("addrNotOnMap"), notOnMapSub: t("addrNotOnMapSub"), brandAddr: t("addrBrandAddr"), soon: t("addrSoon"), didYouMean: t("addrDidYou") }),
    onPick: p => { sheet.pick = p; $("#asErr").classList.add("hidden"); if ((p.housenumber || p.typedNo) && !$("#asNo").value) $("#asNo").value = p.housenumber || p.typedNo; if (!$("#asNo").value && !p.brand) setTimeout(() => $("#asNo").focus(), 50); },
    onClear: () => { sheet.pick = null; }
  });
  if (a) {
    sheet.pick = { lat: a.lat, lon: a.lon, streetName: a.street, housenumber: a.number, brand: a.brand, cityId: a.cityId, city: a.city, exact: a.exact,
      label: [a.brand, a.street, cityLabel(a.cityId || a.city)].filter(Boolean).join(", ") };
    sheet.ac.setPicked(sheet.pick.label);
  } else { sheet.ac.reset(); $("#asAddr").value = ""; }
  $("#addrSheet").classList.remove("hidden");
  setTimeout(() => (tag === "other" && !a ? $("#asName") : a ? $("#asNo") : $("#asAddr")).focus(), 80);
}
// (patron, 30/12) Adresse de livraison vide au moment de continuer : une petite fenêtre « Où on vous livre ? »
// (Ma position, une adresse enregistrée, ou sa rue), puis la commande continue toute seule
const drop = { pick: null, ac: null, seq: 0 };
function dropErr(k) { $("#dsErr").textContent = k ? t(k) : ""; $("#dsErr").classList.toggle("hidden", !k); }
function closeDropSheet() { drop.seq++; $("#dropSheet").classList.add("hidden"); }
function dropPicked(p) {
  drop.pick = p; dropErr("");
  if (!p) { $("#dsNoBox").classList.add("hidden"); $("#dsGo").classList.add("hidden"); return; }
  const no = p.housenumber || p.typedNo || "";
  if (no || p.brand) return dropDone(no);
  $("#dsNo").value = ""; $("#dsNoBox").classList.remove("hidden"); $("#dsGo").classList.remove("hidden");
  setTimeout(() => $("#dsNo").focus(), 50);
}
function dropDone(no) {
  const p = drop.pick;
  if (!p) return dropErr("asNeedAddr");
  if (!no && !p.brand) { $("#dsNo").focus(); return dropErr("dsNoErr"); }
  onPlacePicked("to", p, true);
  if (no) { form.dropoff_number.value = no; renderQuote(); }
  dropNext("rue");
}
function dropNext(how) { UI.track("drop_sheet", { page: how }); closeDropSheet(); wizNext(); }
function openDropSheet() {
  if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
  if (!drop.ac) drop.ac = Places.attach($("#dsAddr"), {
    lang: () => I18N.lang, streetsOnly: true,
    texts: () => ({ none: t("addrNone"), down: t("addrDown"), partner: t("ensPartner"), notOnMap: t("addrNotOnMap"), notOnMapSub: t("addrNotOnMapSub"), brandAddr: t("addrBrandAddr"), soon: t("addrSoon"), didYouMean: t("addrDidYou") }),
    onPick: dropPicked, onClear: () => dropPicked(null)
  });
  drop.ac.reset(); $("#dsAddr").value = ""; dropPicked(null);
  const b = $("#dsPos"); b.disabled = false; b.textContent = t("dsPos");
  const list = Store.getAddresses().slice(0, 3), box = $("#dsSaved");
  box.classList.toggle("hidden", !list.length);
  box.innerHTML = list.map((a, i) => `<button type="button" class="btn btn-sm" data-ds-saved="${i}">${UI.esc(a.tag === "home" ? t("tagHome") : a.tag === "work" ? t("tagWork") : a.name || [a.brand || a.street, a.number].filter(Boolean).join(" "))}</button>`).join("");
  $("#dropSheet").classList.remove("hidden");
}
$("#dsClose").addEventListener("click", closeDropSheet);
$("#dropSheet").addEventListener("click", e => {
  if (e.target.id === "dropSheet") return closeDropSheet();
  const s = e.target.closest("[data-ds-saved]"), a = s && Store.getAddresses()[Number(s.dataset.dsSaved)];
  if (a) { applySavedAddr("to", a); dropNext("enregistree"); }
});
$("#dsGo").addEventListener("click", () => dropDone($("#dsNo").value.trim()));
$("#dsNo").addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); dropDone(e.target.value.trim()); } });
$("#dsPos").addEventListener("click", async () => {
  const b = $("#dsPos"), n = ++drop.seq;
  b.disabled = true; b.textContent = t("geoLocating"); dropErr("");
  const err = await Promise.race([locateInto("to"), new Promise(r => setTimeout(() => r(inAppBrowser() ? "geoInApp" : "geoNone"), 15000))]);
  if (n !== drop.seq) return;   // fenêtre fermée ou rue choisie entre-temps
  b.disabled = false; b.textContent = t("dsPos");
  if (err) return dropErr(err);
  dropNext("position");
});
function closeAddrSheet() { $("#addrSheet").classList.add("hidden"); }
function saveAddrSheet() {
  const err = m => { $("#asErr").textContent = m; $("#asErr").classList.remove("hidden"); };
  const p = sheet.pick, name = $("#asName").value.trim();
  if (sheet.tag === "other" && !name) return err(t("asNeedName"));
  if (!p || p.lat == null) return err(t("asNeedAddr"));
  const number = $("#asNo").value.trim() || p.housenumber || "";
  if (!number && !p.brand && !p.gps) return err(t("errHouseNo"));
  // Immeuble : étage, porte et code (ou « Pas de code d'entrée ») obligatoires (patron, 14/11) ; bureau : l'étage
  const code = $("#asNoCode").checked ? t("noCodeVal") : $("#asCode").value.trim();
  if (!sheet.kind) { $("#asKind").classList.add("need"); return err(t("sdNeedKind")); }
  if (sheet.kind !== "maison" && !$("#asFloor").value.trim()) { $("#asFloor").focus(); return err(t("errToFloor")); }
  if (sheet.kind === "appartement" && !$("#asApt").value.trim()) { $("#asApt").focus(); return err(t("errToApt")); }
  if (sheet.kind === "appartement" && !code) { $("#asCode").focus(); return err(t("asNeedCode")); }
  const cityId = p.cityId || cityIdOf(p.city, p);
  const addr = { street: p.streetName || (p.brand ? "" : p.street) || "", number, brand: p.brand || null,
    city: p.city || cityId, cityId: CONFIG.cities.some(c => c.id === cityId) ? cityId : null, lat: p.lat, lon: p.lon, exact: !!(p.exact || number),
    floor: $("#asFloor").value.trim() || null, apt: $("#asApt").value.trim() || null, code: code || null,
    note: $("#asNote").value.trim() || null, building: null, kind: sheet.kind, tag: sheet.tag, name: sheet.tag === "other" ? name : null,
    gps: !!p.gps && !number };
  if (sheet.kind === "maison") { addr.floor = null; addr.apt = null; }
  if (sheet.idx >= 0) Store.deleteAddress(sheet.idx);
  Store.saveAddress(addr);
  closeAddrSheet();
  if (sheet.which) applySavedAddr(sheet.which, addr);
  renderSavedAddrs();
  renderAccount();
}
$("#asClose").addEventListener("click", closeAddrSheet);
$("#addrSheet").addEventListener("click", e => { if (e.target.id === "addrSheet") closeAddrSheet(); });
$("#asSave").addEventListener("click", saveAddrSheet);
function asKindSync() {
  const k = sheet.kind;
  document.querySelectorAll("#asKind [data-as-kind]").forEach(b => b.classList.toggle("on", b.dataset.asKind === k));
  $("#asKind").classList.remove("need");
  $("#asFloor").closest(".f").classList.toggle("hidden", k === "maison");
  $("#asApt").closest(".f").classList.toggle("hidden", k === "maison" || k === "bureau");
}
$("#asKind").addEventListener("click", e => { const b = e.target.closest("[data-as-kind]"); if (!b) return; sheet.kind = b.dataset.asKind; asKindSync(); $("#asErr").classList.add("hidden"); if (sheet.kind !== "maison" && !$("#asFloor").value) $("#asFloor").focus(); });
$("#asNoCode").addEventListener("change", e => { $("#asCode").disabled = e.target.checked; if (e.target.checked) $("#asCode").value = ""; });
$("#asDel").addEventListener("click", async () => { if (sheet.idx >= 0 && (await UI.confirm(t("accDelete") + " ?"))) { Store.deleteAddress(sheet.idx); closeAddrSheet(); renderSavedAddrs(); renderAccount(); } });
$("#asPos").addEventListener("click", async () => {
  const b = $("#asPos"); b.disabled = true; b.textContent = t("geoLocating");
  try {
    let pos;
    try { pos = await myPosition(); } catch (e) { UI.track("geo", { page: "sheet_err:" + ((e && (e.code || e.message)) || "?") }); throw e; }
    setHomePos(pos);
    // (01/12) le nom de la rue a 6 s ; sinon on garde le point GPS exact (jamais « position refusée » quand le GPS a marché)
    let r = null;
    try { r = ((await Promise.race([Places.reverse(pos.lat, pos.lon, I18N.lang, pos.acc), new Promise(ok => setTimeout(() => ok([]), 6000))])) || [])[0]; } catch (e) { r = null; }
    if (!r) {
      UI.track("geo", { page: "sheet_gps_only:" + Math.round(pos.acc || 0) });
      const near = (CONFIG.cities || []).filter(c => c.lat != null).map(c => ({ c, km: Pricing.haversineKm(pos, { lat: c.lat, lon: c.lon }) })).sort((x, y) => x.km - y.km)[0];
      const cityId = near && near.km < 12 ? near.c.id : CONFIG.homeCity;
      r = { label: t("gpsPlace"), streetName: t("gpsPlace"), cityId, city: cityId, gpsOnly: true };
    }
    sheet.pick = Object.assign(r, { lat: pos.lat, lon: pos.lon, exact: true, gps: true });
    sheet.ac.setPicked(r.label);
    if (r.housenumber) $("#asNo").value = r.housenumber;
    numChipsFor($("#asNo"), "as", r.nearNums);
  } catch (e) { $("#asErr").textContent = t(inAppBrowser() ? "geoInApp" : "geoDenied"); showInAppBar(true); $("#asErr").classList.remove("hidden"); }
  b.disabled = false; b.textContent = t("myPosChip");
});
// « ＋ Maison », « ＋ Travail », « ＋ Autre adresse » : partout (commande, compte)
document.addEventListener("click", e => {
  const b = e.target.closest("[data-add-tag]");
  if (!b) return;
  const box = b.closest(".saved-addrs");
  openAddrSheet(b.dataset.addTag, box ? box.dataset.for : null, -1);
});

// --- Type de lieu (maison, appartement, bureau, commerce) : une maison n'a pas d'étage ni d'appartement ---
// Étage, appartement, code : seulement pour un appartement ou un bureau (une maison n'en a pas besoin)
function syncDoorFields() {
  const k = kindOf("dropoff"), box = form.querySelector('[data-details="dropoff"]');
  if (box) box.classList.toggle("door-hide", !(k === "appartement" || k === "bureau"));
}
form.addEventListener("change", e => { if (e.target.name === "dropoff_kind") syncDoorFields(); });
setTimeout(syncDoorFields, 0);
function kindOf(pre) { const r = form.querySelector(`input[name="${pre}_kind"]:checked`); return r ? r.value : null; }
function setKind(pre, v) {
  form.querySelectorAll(`input[name="${pre}_kind"]`).forEach(r => { r.checked = r.value === v; r.closest(".ch-chip").classList.toggle("on", r.checked); });
  const box = form.querySelector(`[data-details="${pre}"]`);
  if (box) { box.classList.toggle("is-house", v === "maison"); box.classList.toggle("is-office", v === "bureau"); }   // bureau : pas de code d'entrée
}
// « Pas de code d'entrée » : la case remplit le code (le livreur le lit sur sa fiche) et le bloque
const NO_CODE = /^(Pas de code|אין קוד)( d['’]entrée| כניסה)?$/;
function syncNoCode() { form.dropoff_code.readOnly = form.dropoff_nocode.checked; }
form.dropoff_nocode.addEventListener("change", () => {
  form.dropoff_code.value = form.dropoff_nocode.checked ? t("noCodeVal") : NO_CODE.test(form.dropoff_code.value) ? "" : form.dropoff_code.value;
  syncNoCode();
});
// Conditions de livraison d'objets : pour tout envoi, sauf un repas ou une commande chez un commerce HOP! Pro
// (conditions de livraison d'objets : pour un colis, pas pour des courses achetées par le livreur ni un repas)
const needsRules = () => !["repas", "achat"].includes(val("service")) && !proShopOn() && !shopMode();
function openRules() { $("#rulesModal").classList.remove("hidden"); }

function applySavedAddr(which, a) {
  const pre = prefixOf(which);
  if (which === "to") { state.toOpen = false; state.toChoose = false; }
  const label = [a.brand, a.street, cityLabel(a.cityId || a.city)].filter(Boolean).join(", ");
  const sel = form.elements[which + "_city"];
  if (a.cityId) sel.value = a.cityId; else { sel.value = OTHER; form.elements[which + "_other"].value = a.city || ""; }
  form.elements[pre + "_number"].value = a.number || "";
  DETAIL.forEach(k => { form.elements[pre + "_" + k].value = a[k] || ""; });
  if (pre === "dropoff") { form.dropoff_nocode.checked = NO_CODE.test(a.code || ""); syncNoCode(); }
  form.elements[pre + "_note"].value = a.note || "";
  // Adresse enregistrée sans type de lieu : appartement s'il y a un étage ou un n° d'appartement, bureau pour « Travail » ;
  // sinon la fiche résumée demande « Immeuble ou maison individuelle » (plus deviné « maison » : patron, 14/11)
  setKind(pre, a.kind || (a.brand ? null : (a.apt || a.floor) ? "appartement" : a.tag === "work" ? "bureau" : null));
  state.pick[which] = { lat: a.lat, lon: a.lon, streetName: a.street, housenumber: a.number, brand: a.brand, cityId: a.cityId, city: a.city, label, exact: a.exact, gps: !!a.gps };
  setBrandMode(which, !!a.brand);
  state[which + "Point"] = a.lat != null ? { lat: a.lat, lon: a.lon } : null;
  if (ac[which]) ac[which].setPicked(label);
  syncVisibility();
  renderQuote();
  renderShopBanner();
  renderSaveBtns();
  // « Le plus proche de chez moi » : le départ suit aussi une adresse enregistrée choisie pour l'arrivée
  if (which === "to" && form.nearest_store.checked) applyNearest();
}

// --- « 📍 Ma position » et « ⭐ Enregistrer cette adresse » -----------------------------------
function renderSaveBtns() {
  markAddrChips();
  ["from", "to"].forEach(w => {
    const b = form.querySelector(`[data-save-addr="${w}"]`);
    if (!b) return;
    b.classList.toggle("hidden", !state.pick[w]);
    b.textContent = t("saveAddr");
    // Plus d'adresse choisie : les choix Maison / Travail disparaissent aussi
    if (!state.pick[w] && b.parentNode) b.parentNode.querySelectorAll(".save-tags").forEach(x => x.remove());
  });
}
// Position du téléphone : on écoute le GPS quelques secondes et on garde la plus précise
// (la 1re réponse vient souvent du Wi-Fi, à 50-100 m près : de quoi tomber sur l'immeuble d'à côté)
// Navigateur intégré d'une appli (Facebook, Instagram, Messenger, TikTok…) : position et adresses enregistrées souvent absentes
const inAppBrowser = () => /FBAN|FBAV|FB_IAB|Instagram|Messenger|musical_ly|TikTok|Line\//i.test(navigator.userAgent || "");
function myPosition(maxMs) {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("nogeo"));
    let best = null, id = null, done = false;
    const finish = () => { if (done) return; done = true; if (id != null) navigator.geolocation.clearWatch(id); best ? resolve(best) : reject(new Error("nogeo")); };
    id = navigator.geolocation.watchPosition(p => {
      const c = p.coords, acc = Number(c.accuracy) || 999;
      if (!best || acc < best.acc) best = { lat: c.latitude, lon: c.longitude, acc };
      if (acc <= 20) finish();
    }, err => { if (!best) { done = true; if (id != null) navigator.geolocation.clearWatch(id); reject(err); } }, { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 });
    setTimeout(finish, maxMs || 7000);
  });
}
// Adresse à la position du téléphone ; renvoie la clé du message d'erreur, ou null
async function locateInto(which) {
  let pos;
  try { pos = await myPosition(); } catch (e) { UI.track("geo", { page: "err:" + ((e && (e.code || e.message)) || "?") + (inAppBrowser() ? ":inapp" : "") }); if (inAppBrowser()) { showInAppBar(true); return "geoInApp"; } return "geoDenied"; }
  setHomePos(pos);
  let list = [];
  // (patron, 01/12 : « même Ma position n'a pas fonctionné ») le nom de la rue a 6 s pour arriver ; sans lui, on garde le point GPS
  try { list = await Promise.race([Places.reverse(pos.lat, pos.lon, I18N.lang, pos.acc), new Promise(r => setTimeout(() => r([]), 6000))]) || []; } catch (e) { list = []; }
  let p = list[0];
  if (!p) {
    UI.track("geo", { page: "gps_only:" + Math.round(pos.acc || 0) });
    const near = (CONFIG.cities || []).filter(c => c.lat != null).map(c => ({ c, km: Pricing.haversineKm(pos, { lat: c.lat, lon: c.lon }) })).sort((a, b) => a.km - b.km)[0];
    const cityId = near && near.km < 12 ? near.c.id : CONFIG.homeCity;
    p = { label: t("gpsPlace"), streetName: t("gpsPlace"), cityId, city: cityId, gpsOnly: true };
  } else UI.track("geo", { page: "ok:" + Math.round(pos.acc || 0) });
  // Le point exact est celui du téléphone (plus précis que le centre de la rue)
  Object.assign(p, { lat: pos.lat, lon: pos.lon, exact: true, gps: true });
  onPlacePicked(which, p, true);
  if (ac[which]) ac[which].setPicked(p.label);
  numChips(which, p.nearNums);
  return null;
}
// Les numéros voisins de la rue, à toucher pour corriger d'un geste (le GPS se trompe parfois d'un immeuble)
function numChips(which, nums) {
  const pre = prefixOf(which), input = form.elements[pre + "_number"];
  if (input) numChipsFor(input, pre, nums);
}
function numChipsFor(input, key, nums) {
  const label = input.closest("label") || input;
  let box = document.querySelector(`.num-chips[data-for="${key}"]`);
  if (!box) { box = document.createElement("div"); box.className = "num-chips full"; box.dataset.for = key; label.after(box); }
  const list = (nums || []).filter(Boolean);
  if (list.length < 2) { box.remove(); return; }
  const cur = input.value.trim();
  box.innerHTML = `<small>${UI.esc(t("numCheck"))}</small>` + list.map(n => `<button type="button" class="ch-chip${n === cur ? " on" : ""}" data-num="${UI.esc(n)}">${UI.esc(n)}</button>`).join("");
  box.onclick = e => {
    const b = e.target.closest("[data-num]");
    if (!b) return;
    input.value = b.dataset.num;
    input.dispatchEvent(new Event("input", { bubbles: true })); input.dispatchEvent(new Event("change", { bubbles: true }));
    box.querySelectorAll("[data-num]").forEach(x => x.classList.toggle("on", x === b));
  };
}
async function useMyPosition(which, btn) {
  btn.disabled = true;
  btn.textContent = t("geoLocating");
  showError("");
  try {
    // Jamais d'attente sans fin (navigateur de Facebook / Instagram : le téléphone ne répond parfois jamais) : 15 s au plus
    const err = await Promise.race([locateInto(which), new Promise(r => setTimeout(() => r(inAppBrowser() ? "geoInApp" : "geoNone"), 15000))]);
    if (err) showError(t(err));
    else if (!val(prefixOf(which) + "_number").trim() && !(state.pick[which] && state.pick[which].gps)) { form.elements[prefixOf(which) + "_number"].focus(); showError(t("errHouseNo")); }
  } finally {
    btn.disabled = false;
    btn.textContent = t("useMyPos");
  }
}
// « ⭐ Enregistrer » : on choisit Maison, Travail ou un autre nom
function askSaveTag(which, btn) {
  const tools = btn.parentNode;
  tools.querySelectorAll(".save-tags").forEach(x => x.remove());
  const box = document.createElement("span");
  box.className = "save-tags";
  box.innerHTML = [["home", "🏠 " + t("tagHome")], ["work", "💼 " + t("tagWork")], ["other", "⭐ " + t("tagOther")]]
    .map(([k, l]) => `<button type="button" class="btn btn-sm" data-save-tag="${k}" data-for="${which}">${UI.esc(l)}</button>`).join("");
  btn.classList.add("hidden");
  tools.appendChild(box);
}
async function saveCurrentAddress(which, btn, tag) {
  const p = state.pick[which];
  if (!p) { btn.closest(".addr-tools") && btn.closest(".addr-tools").querySelectorAll(".save-tags").forEach(x => x.remove()); return showError(t("asNeedAddr")); }
  let name = null;
  if (tag === "other") {
    name = ((await UI.prompt(t("tagNamePh"))) || "").trim().slice(0, 30);
    if (!name) return;
  }
  if (!p) return;
  const pre = prefixOf(which), cityId = cityOf(which);
  Store.saveAddress({
    street: p.streetName || p.brand || "", number: val(pre + "_number").trim(), brand: p.brand || null,
    city: p.city || cityId, cityId: CONFIG.cities.some(c => c.id === cityId) ? cityId : null,
    lat: p.lat, lon: p.lon, exact: !!p.exact,
    building: val(pre + "_building").trim() || null, floor: val(pre + "_floor").trim() || null,
    apt: val(pre + "_apt").trim() || null, code: val(pre + "_code").trim() || null, note: val(pre + "_note").trim() || null,
    kind: kindOf(pre), tag: tag || null, name
  });
  const tools = btn.closest(".addr-tools");
  if (tools) {
    tools.querySelectorAll(".save-tags").forEach(x => x.remove());
    const b = tools.querySelector("[data-save-addr]");
    if (b) { b.classList.remove("hidden"); b.textContent = t("addrSaved"); }
  }
  renderSavedAddrs();
  renderAccount();
}

// --- Vérification des adresses sur la carte avant d'envoyer la commande ------------------------
let checkMap = null;
function confirmAddresses(pick, drop, pAddr, dAddr, fromCity, toCity) {
  return new Promise(resolve => {
    const legs = { pick: Object.assign({}, pick), drop: Object.assign({}, drop) };
    const moved = { pick: false, drop: false };
    const renderLegs = () => {
      $("#checkLegs").innerHTML = `<div><b>${UI.esc(t("ckFrom"))}</b> · <bdi>${UI.esc(pAddr)}</bdi>, ${UI.esc(cityLabel(fromCity))} ${moved.pick ? `<small>${UI.esc(t("ckMoved"))}</small>` : ""}</div>
        <div><b>${UI.esc(t("ckTo"))}</b> · <bdi>${UI.esc(dAddr)}</bdi>, ${UI.esc(cityLabel(toCity))} ${moved.drop ? `<small>${UI.esc(t("ckMoved"))}</small>` : ""}</div>`;
    };
    renderLegs();
    const rules = needsRules();
    $("#rulesOkBox").classList.toggle("hidden", !rules);
    $("#rulesOk").checked = false;
    $("#rulesErr").classList.add("hidden");
    $("#checkModal").classList.remove("hidden");
    const hasMap = window.L && legs.pick && legs.drop && legs.pick.lat != null && legs.drop.lat != null;
    $("#checkMap").classList.toggle("hidden", !hasMap);
    if (hasMap) {
      if (!checkMap) {
        checkMap = L.map("checkMap", { zoomControl: true, attributionControl: false });
        UI.mapTiles(checkMap, false);
      }
      checkMap.eachLayer(l => { if (l instanceof L.Marker) checkMap.removeLayer(l); });
      const pin = e => L.divIcon({ className: "", html: `<div class="check-pin">${e}</div>`, iconSize: [30, 30], iconAnchor: [15, 28] });
      [["pick", "📍"], ["drop", "🏁"]].forEach(([k, e]) => {
        const m = L.marker([legs[k].lat, legs[k].lon], { draggable: true, icon: pin(e) }).addTo(checkMap);
        m.on("dragend", () => { const ll = m.getLatLng(); Object.assign(legs[k], { lat: ll.lat, lon: ll.lng, exact: true }); moved[k] = true; renderLegs(); });
      });
      setTimeout(() => {
        checkMap.invalidateSize();
        checkMap.fitBounds([[legs.pick.lat, legs.pick.lon], [legs.drop.lat, legs.drop.lon]], { padding: [40, 40], maxZoom: 17 });
      }, 60);
    }
    const done = ok => { $("#checkModal").classList.add("hidden"); $("#checkOk").onclick = $("#checkBack").onclick = $("#checkClose").onclick = $("#checkModal").onclick = null; resolve(ok ? legs : null); };
    $("#checkOk").onclick = () => {
      if (rules && !$("#rulesOk").checked) { $("#rulesErr").classList.remove("hidden"); const rb = $("#rulesOkBox"); rb.classList.remove("hop-need"); void rb.offsetWidth; rb.classList.add("hop-need"); nativeScrollIntoView.call(rb, { block: "center", behavior: "smooth" }); return; }
      legs.rulesOk = rules;
      done(true);
    };
    // Corriger, la croix ou un toucher à côté de la fenêtre : retour au formulaire
    $("#checkBack").onclick = $("#checkClose").onclick = () => done(false);
    $("#checkModal").onclick = e => { if (e.target.id === "checkModal") done(false); };
  });
}

function rememberAddresses(o, pf, pt) {
  const save = (which, p, cityId) => {
    const pre = prefixOf(which);
    const number = val(pre + "_number").trim();
    Store.saveAddress({
      street: p ? (p.streetName || p.brand || "") : val(pre + "_address").trim().replace(/\s+\d+[^\s,]*$/, ""),
      number, brand: p ? p.brand : null, city: p ? p.city || cityId : cityId,
      cityId: CONFIG.cities.some(c => c.id === cityId) ? cityId : null,
      lat: o[pre + "_lat"], lon: o[pre + "_lon"], exact: o[pre + "_exact"],
      building: o[pre + "_building"], floor: o[pre + "_floor"], apt: o[pre + "_apt"], code: o[pre + "_code"], note: o[pre + "_note"],
      kind: o[pre + "_kind"]
    });
  };
  if (!o.pickup_near) save("from", pf, o.from_city);
  save("to", pt, o.to_city);
  // La dernière adresse livrée : proposée d'office à la prochaine commande chez une enseigne
  const pre = prefixOf("to");
  try { localStorage.setItem(LS_LAST_DROP, addrKey({ street: pt ? (pt.streetName || pt.brand || "") : val(pre + "_address").trim().replace(/\s+\d+[^\s,]*$/, ""),
    number: val(pre + "_number").trim(), city: pt ? pt.city || o.to_city : o.to_city, apt: o[pre + "_apt"] })); } catch (e) { /* ignore */ }
}
const LS_LAST_DROP = "livraison.lastDrop.v1";
const addrKey = a => [a.street, a.number, a.city, a.apt].join("|").toLowerCase();
// Commande chez une enseigne : on livre d'office à la dernière adresse livrée, sinon à la Maison (le client peut changer)
// L'adresse du client se met toute seule dans « Votre adresse » (dès qu'il en a une : au démarrage, quand ses adresses
// arrivent de son compte, en revenant à l'accueil). Il ne la retape jamais ; il peut la changer. S'il l'a effacée exprès, on ne la remet pas.
function ensureDefaultTo() {
  if (state.toCleared || state.pick.to || val("dropoff_address").trim() || /[?&]c=/.test(location.search)) return;
  const d = defaultDropAddr();
  if (!d) return;
  applySavedAddr("to", d);
  try { syncHome(); } catch (e) { /* accueil pas encore prêt */ }
}
// Adresse proposée d'office : seulement dans la même ville que le départ (ou la ville de HOP!). Jamais une adresse
// d'une autre ville en silence (ex. « Maison » enregistrée à Herzliya → 105 ₪ sans que le client comprenne).
// Ce que le client a déjà donné (patron, 14/11 : « il a déjà mis Trumpeldor, ça doit reprendre son adresse ») :
// adresse enregistrée, sinon celle de sa dernière commande ; nom et téléphone de son profil, sinon de sa dernière commande
function lastOrderDrop() {
  const o = (state.mine || []).filter(x => x && x.dropoff_address && !x.dropoff_place).sort((a, b) => String(b.created_at || "").localeCompare(String(a.created_at || "")))[0];
  if (!o) return null;
  const m = String(o.dropoff_address).match(/^(.*?)\s+(\d+[\w/-]*)$/);
  return { street: m ? m[1] : o.dropoff_address, number: m ? m[2] : "", cityId: o.to_city, city: o.to_city, lat: o.dropoff_lat, lon: o.dropoff_lon,
    exact: o.dropoff_lat != null, building: o.dropoff_building, floor: o.dropoff_floor, apt: o.dropoff_apt, code: o.dropoff_code, note: o.dropoff_note,
    kind: o.dropoff_kind || (o.dropoff_apt ? "appartement" : o.dropoff_floor ? "bureau" : "maison") };
}
function fillKnown() {
  try {
    if (forClient) return;   // (commande saisie par le patron pour un client : rien de pré-rempli)
    if (!state.pick.to && !val("dropoff_address").trim()) { const d = defaultDropAddr() || lastOrderDrop(); if (d) applySavedAddr("to", d); }
    // (23/11, l'adresse bloquait 11 commandes en 14 jours) : nouveau client qui a déjà autorisé la position sur ce téléphone :
    // son adresse se met toute seule (il n'a plus qu'à vérifier le numéro) ; sinon le bouton « Ma position » est bien en vue
    if (!state.pick.to && !val("dropoff_address").trim() && !state.toCleared && navigator.permissions && navigator.geolocation && !state.autoGeoTried) {
      state.autoGeoTried = true;
      navigator.permissions.query({ name: "geolocation" }).then(r => {
        if (r.state === "granted" && !state.pick.to && !val("dropoff_address").trim()) Promise.race([locateInto("to"), new Promise(x => setTimeout(x, 8000))]).catch(() => {});
      }).catch(() => {});
    }
    const p = Store.getProfile() || {}, last = (state.mine || []).find(x => x && x.contact_name) || {};
    if (!val("contact_name").trim() && (p.contact_name || last.contact_name)) form.contact_name.value = p.contact_name || last.contact_name;
    if (!val("contact_phone").trim() && (p.contact_phone || last.contact_phone)) form.contact_phone.value = p.contact_phone || last.contact_phone;
  } catch (e) { /* rien de connu */ }
}
function defaultDropAddr() {
  const city = (state.pick.from && state.pick.from.cityId) || CONFIG.homeCity;
  const list = Store.getAddresses().filter(a => !a.brand && (a.cityId || a.city) === city);
  let last = null;
  try { last = localStorage.getItem(LS_LAST_DROP); } catch (e) { /* ignore */ }
  return (last && list.find(a => addrKey(a) === last)) || list.find(a => a.tag === "home") || list.find(a => a.tag === "work") || null;
}
// L'adresse enregistrée choisie est marquée (pleine, ✓) dans « Mes adresses »
const isSavedPick = (p, a) => !!(p && a && a.lat != null && p.lat === a.lat && p.lon === a.lon && String(p.housenumber || "") === String(a.number || ""));
function markAddrChips() {
  const list = Store.getAddresses();
  // « Récupérer où ? » suit l'adresse de livraison choisie (elle n'y est jamais proposée) et le type de course
  const fk = JSON.stringify([state.pick.to && state.pick.to.label, val("service"), !!(val("shopping_list") + val("notes")).trim(), list.length]);
  document.querySelectorAll('.saved-addrs[data-for="from"]').forEach(box => { if (box.dataset.fk !== fk) { box.dataset.fk = fk; box.innerHTML = fromAddrsHtml(list); } });
  document.querySelectorAll(".saved-addrs").forEach(box => {
    const p = state.pick[box.dataset.for];
    box.querySelectorAll("[data-addr]").forEach(b => b.classList.toggle("on", isSavedPick(p, list[Number(b.dataset.addr)])));
  });
  renderToSum();
}
// Livraison à une adresse enregistrée : une fiche résumée au lieu de tous les champs (on la change dans « Modifier »)
function renderToSum() {
  const list = Store.getAddresses(), i = list.findIndex(a => isSavedPick(state.pick.to, a)), a = list[i];
  const on = !!a && !state.toOpen;
  form.classList.toggle("to-saved", on);
  // La liste « Où livrer » suit : une seule carte quand l'adresse est choisie, toute la liste quand on change
  const key = `${i}|${state.toOpen ? 1 : 0}|${state.toChoose ? 1 : 0}|${a ? addrDet(a) + "|" + addrKey(a) : ""}`;
  document.querySelectorAll('.saved-addrs[data-for="to"]').forEach(box => {
    if (box.dataset.key === key || box.classList.contains("hidden")) return;
    box.dataset.key = key;
    box.innerHTML = toAddrsHtml(list);
    box.querySelectorAll("[data-addr]").forEach(b => b.classList.toggle("on", isSavedPick(state.pick.to, list[Number(b.dataset.addr)])));
  });
  // La carte dit tout ; la fiche en dessous ne sert plus qu'à ce qui manque pour trouver la porte (patron, 14/11 :
  // « adresse maison : il nous faut étage, porte, code ») : immeuble ou maison individuelle, étage, porte, code
  const need = on && !state.toChoose && !a.brand ? doorNeed(a) : null;
  $("#toSum").classList.toggle("hidden", !need);
  if (!need) { $("#toSum").dataset.html = ""; return; }
  const k = a.kind || "", inp = (key, lbl, ph, v, mode) => `<label class="f"><span>${UI.esc(t(lbl))}</span><input data-sum-${key} ${mode ? `inputmode="${mode}"` : ""} autocomplete="off" placeholder="${UI.esc(t(ph))}" value="${UI.esc(v || "")}" /></label>`;
  const flat = k !== "bureau", noCode = NO_CODE.test(a.code || "");
  const html = `<div class="sum-code sum-door" data-i="${i}"><b class="sd-t">🚪 ${UI.esc(t("sdDoorT"))}</b>
      ${!k ? `<div class="sd-kind"><button type="button" data-sum-kind="appartement">🏢 ${UI.esc(t("sdFlat"))}</button><button type="button" data-sum-kind="maison">🏡 ${UI.esc(t("sdHouse"))}</button></div>` : ""}
      <div class="sd-row">${inp("floor", "floor", "floorPh", a.floor, "numeric")}${flat ? inp("apt", "apt", "aptPh", a.apt) : ""}</div>
      ${flat ? `${inp("code", "entryCode", "codePh", noCode ? "" : a.code)}<label class="check"><input type="checkbox" data-sum-nocode ${noCode ? "checked" : ""} /> <span>${UI.esc(t("noCode"))}</span></label>` : ""}</div>`;
  if ($("#toSum").dataset.html !== html) { $("#toSum").innerHTML = html; $("#toSum").dataset.html = html; }
}
// Ce qui manque pour trouver la porte d'une adresse enregistrée (rien pour une maison individuelle ou un commerce)
function doorNeed(a) {
  const k = a.kind || "";
  if (k === "maison" || k === "commerce") return null;
  if (k === "bureau") return a.floor ? null : "floor";
  return !k ? "kind" : !String(a.floor || "").trim() ? "floor" : !String(a.apt || "").trim() ? "apt" : !String(a.code || "").trim() ? "code" : null;
}
// Ce qui est tapé dans la fiche résumée : dans la commande tout de suite, et gardé dans l'adresse (plus jamais redemandé)
$("#toSum").addEventListener("input", e => {
  const f = ["floor", "apt", "code"].find(x => e.target.matches(`[data-sum-${x}]`));
  if (!f) return;
  form.elements["dropoff_" + f].value = e.target.value;
  if (f === "code") { form.dropoff_nocode.checked = false; syncNoCode(); const nc = $("#toSum [data-sum-nocode]"); if (nc) nc.checked = false; }
  e.target.closest(".sum-door").classList.remove("need");
});
const sumSave = (box, patch) => { try { Store.updateAddress(Number(box.dataset.i), patch); } catch (ex) { /* ignore */ } };
$("#toSum").addEventListener("change", e => {
  const box = e.target.closest(".sum-door");
  if (!box) return;
  if (e.target.matches("[data-sum-nocode]")) {
    const none = e.target.checked, c = box.querySelector("[data-sum-code]");
    if (c) { c.value = ""; c.disabled = none; }
    form.dropoff_nocode.checked = none; form.dropoff_code.value = none ? t("noCodeVal") : ""; syncNoCode();
    if (none) sumSave(box, { code: t("noCodeVal") });
  } else {
    const f = ["floor", "apt", "code"].find(x => e.target.matches(`[data-sum-${x}]`));
    if (f) sumSave(box, { [f]: e.target.value.trim() || null });
  }
  // (tout est rempli : la fiche disparaît, la carte affiche les détails)
  const a = Store.getAddresses()[Number(box.dataset.i)];
  if (a && !doorNeed(a)) { renderToSum(); renderSavedAddrs(); }
  renderQuote();
});
$("#toSum").addEventListener("click", e => {
  const b = e.target.closest("[data-sum-kind]");
  if (!b) return;
  const box = b.closest(".sum-door");
  setKind("dropoff", b.dataset.sumKind); syncDoorFields();
  sumSave(box, { kind: b.dataset.sumKind });
  renderToSum(); renderSavedAddrs(); renderQuote();
  const nx = $("#toSum [data-sum-floor]"); if (nx) nx.focus();
});
document.addEventListener("click", e => {
  const ed = e.target.closest("[data-sum-edit]");
  if (ed) { const a = Store.getAddresses()[Number(ed.dataset.sumEdit)]; if (a) openAddrSheet(a.tag || "other", "to", Number(ed.dataset.sumEdit)); return; }
  if (e.target.closest("[data-sum-change]")) { state.toChoose = true; renderToSum(); return; }
});
// Une autre adresse (sans l'enregistrer), depuis la liste « Changer d'adresse » : les champs reviennent, vides
document.addEventListener("click", e => {
  if (!e.target.closest("[data-sum-other]")) return;
  state.toChoose = false;
  state.toOpen = true;
  state.pick.to = null; state.toPoint = null;
  if (ac.to) ac.to.reset();
  form.dropoff_address.value = ""; form.dropoff_number.value = "";
  DETAIL.forEach(k => { form.elements["dropoff_" + k].value = ""; });
  form.dropoff_note.value = ""; form.dropoff_nocode.checked = false; syncNoCode();
  setKind("dropoff", null); setBrandMode("to", false);
  renderQuote(); renderSaveBtns();
  form.dropoff_address.focus();
});

function isReturning() {
  const p = Store.getProfile();
  return !!(p.contact_name && phoneOk(p.contact_phone));
}

// Client connu : ses coordonnées sont repliées en une ligne « Marc · 052-… ✏️ »
// « Installer l'application » (comme dans HOP! Livreur) : dans Mes courses / mon compte, tant que HOP! n'est pas installée
const hopLtr = v => UI.esc(v).replace(/HOP!/g, '<bdi dir="ltr">HOP!</bdi>');
function renderInstallClient() {
  const ic = $("#installClient");
  if (!ic) return;
  // Appli installée mais alertes pas encore autorisées (iPhone : la demande ne peut venir que d'un toucher)
  const askNotif = UI.isStandalone() && window.Notification && Notification.permission !== "granted" && !!(CONFIG.push && CONFIG.push.publicKey);
  if (askNotif) {
    const denied = Notification.permission === "denied";
    ic.classList.remove("hidden");
    ic.innerHTML = `<div class="ic-row"><img src="icon-192.png" alt="" width="48" height="48" /><span><b>${hopLtr(t("notifT"))}</b><small>${hopLtr(t(denied ? "notifDenied" : "notifSub"))}</small></span></div>
      ${denied ? "" : `<button type="button" class="btn btn-primary btn-block" data-notif-client>🔔 ${UI.esc(t("notifBtn"))}</button>`}`;
    return;
  }
  const show = UI.canInstall();
  ic.classList.toggle("hidden", !show);
  if (show) ic.innerHTML = `<div class="ic-row"><img src="icon-192.png" alt="" width="48" height="48" /><span><b>${hopLtr(t("instT"))}</b><small>${hopLtr(t("instSub"))}</small></span></div>
    <button type="button" class="btn btn-primary btn-block" data-install-client>📲 ${UI.esc(t("instBtn"))}</button>`;
}
document.addEventListener("click", e => { if (e.target.closest("[data-install-client]")) UI.installApp("HOP!", "app/").then(ok => { if (ok) renderInstallClient(); }); });
// « Activer les notifications » (appli client installée) : la demande part du toucher (obligatoire sur iPhone),
// puis ce téléphone est inscrit : à sa dernière course (et aux suivantes, par son numéro), sinon au téléphone seul
document.addEventListener("click", async e => {
  if (!e.target.closest("[data-notif-client]")) return;
  try { if (Notification.permission === "default") await Notification.requestPermission(); } catch (x) { /* ignore */ }
  if (Notification.permission === "granted") {
    const last = (state.mine || []).find(o => o && o.token);
    const ok = last ? await UI.clientPushSubscribe(last.token, false) : await UI.cartPushSubscribe(false);
    toastCart(t(ok ? "notifOk" : "notifFail"));
  }
  renderInstallClient();
});
function renderAccount() {
  renderInstallClient();
  // Un livreur connecté sur ce téléphone : son espace en un geste depuis l'appli principale
  let rider = false;
  try { rider = !!localStorage.getItem("livraison.session.coursier.v1"); } catch (e) { /* ignore */ }
  // (plus de bouton livreur en haut : « Devenir livreur » est en bas de l'accueil, rubrique Explorer)
  const nr = $("#navRider");
  if (nr) { nr.classList.toggle("mine", rider); nr.title = rider ? t("navRiderMine") : t("navRider"); }
  const p = Store.getProfile();
  const known = isReturning();
  $("#navMine").textContent = known ? t("hello", { name: p.contact_name.split(" ")[0] }) : t("navMe");
  const editing = $("#coordsBox").dataset.editing === "1";
  $("#coordsSummary").classList.toggle("hidden", !known || editing);
  $("#coordsFields").classList.toggle("hidden", known && !editing);
  syncDropMe();
  $("#coordsText").textContent = known ? `${p.contact_name} · ${p.contact_phone}${p.company ? " · " + p.company : ""}` : "";

  // Le carnet d'adresses s'affiche dès la première adresse enregistrée (même avant la première commande)
  const card = $("#accountCard");
  const addrs = Store.getAddresses();
  card.classList.toggle("hidden", !known && !addrs.length);
  if (!known && !addrs.length) return;
  card.innerHTML = `<h3>${UI.esc(t("accTitle"))}</h3>
    ${known ? `<p class="muted small">${UI.esc(t("accSaved"))}</p>
    <p style="margin-top:8px"><b>${UI.esc(p.contact_name)}</b> · <span dir="ltr">${UI.esc(p.contact_phone)}</span>${p.contact_email ? " · " + UI.esc(p.contact_email) : ""}
      · ${UI.esc(t("accOrders", { n: activeOrders().length }))}</p>` : ""}
    <b style="display:block;margin-top:10px">${UI.esc(t("accAddrs"))}</b>
    <div class="acc-add">${["home", "work"].filter(k => !addrs.some(x => x.tag === k)).map(k =>
      `<button type="button" class="addr-chip add" data-add-tag="${k}">＋ ${k === "home" ? "🏠 " + UI.esc(t("tagHome")) : "💼 " + UI.esc(t("tagWork"))}</button>`).join("")}
      <button type="button" class="addr-chip add" data-add-tag="other">＋ ${UI.esc(t("asAddOther"))}</button></div>
    ${addrs.length ? `<ul>${addrs.map((a, i) => state.editAddr === i ? addrEditForm(a, i) : `<li><span>${addrChip(a)}</span>
        <span class="acc-addr-btns"><button type="button" class="btn btn-sm btn-link" data-edit-addr="${i}">${UI.esc(t("accEdit"))}</button>
        <button type="button" class="btn btn-sm btn-link" data-del-addr="${i}">✕ ${UI.esc(t("accDelete"))}</button></span></li>`).join("")}</ul>`
      : `<p class="muted small">${UI.esc(t("accNoAddr"))}</p>`}`;
}
// Modifier une adresse enregistrée : son nom (Maison, Travail, autre) et les détails pour le livreur
function addrEditForm(a, i) {
  const field = (f, k) => `<label class="f"><span>${UI.esc(t(k))}</span><input data-ae="${f}" value="${UI.esc(a[f] || "")}" /></label>`;
  return `<li class="addr-edit"><div>
    <b>${addrIcon(a)} ${UI.esc(addrLabel(a))}</b>
    <div class="save-tags">${[["home", "🏠 " + t("tagHome")], ["work", "💼 " + t("tagWork")], ["other", "⭐ " + t("tagOther")]].map(([k, l]) =>
      `<button type="button" class="btn btn-sm${a.tag === k ? " btn-primary" : ""}" data-edit-tag="${k}">${UI.esc(l)}</button>`).join("")}</div>
    <label class="f ae-name${a.tag === "other" ? "" : " hidden"}"><span>${UI.esc(t("tagNamePh"))}</span><input data-ae="name" maxlength="30" value="${UI.esc(a.tag === "other" ? a.name || "" : "")}" /></label>
    <div class="ae-grid">${field("floor", "floor")}${field("apt", "apt")}${field("code", "entryCode")}</div>
    ${field("note", "addrNote")}
    <p class="muted small">${UI.esc(t("aeStreetHint"))}</p>
    <div class="btns" style="justify-content:flex-start"><button type="button" class="btn btn-primary btn-sm" data-ae-save="${i}">${UI.esc(t("ctSave"))}</button>
      <button type="button" class="btn btn-sm btn-link" data-ae-cancel>${UI.esc(t("ctCancel"))}</button></div>
  </div></li>`;
}

function resetPlaces() {
  ["from", "to"].forEach(w => { state.pick[w] = null; if (ac[w]) ac[w].reset(); });
}

// Coordonnées exactes de « rue + numéro » choisis (sinon celles de la rue)
async function exactPoint(p, number, cityName) {
  if (!p) return null;
  // « 28/28-1 », « 28 א », « 28, appt 4 » : c'est le n° 28 qu'on cherche sur la carte
  number = (String(number || "").match(/\d+/) || [String(number || "")])[0];
  if ((p.shopId || p.gps) && p.lat != null) return { lat: p.lat, lon: p.lon, exact: true };
  if (p.housenumber && p.housenumber === number) return { lat: p.lat, lon: p.lon, exact: p.exact !== false };
  if (p.streetName) {
    try {
      const list = await Places.search(`${p.streetName} ${number} ${cityName}`, I18N.lang);
      const hit = list.find(x => x.housenumber === number && x.streetName === p.streetName);
      if (hit) return { lat: hit.lat, lon: hit.lon, exact: true };
    } catch (e) { /* on garde la position de la rue */ }
  }
  return { lat: p.lat, lon: p.lon, exact: !!p.brand && !p.streetName };
}

// Adresse enregistrée : rue (ou texte tapé) + numéro
function fullAddress(p, typed, number) {
  const street = p ? (p.streetName || p.brand || p.label) : typed.replace(/\s+\d+[^\s,]*$/, "");
  return `${street} ${number}`.trim();
}

async function locate(address, cityId, point) {
  const c = Pricing.cityById(CONFIG, cityId);
  const name = c ? c.fr : cityId;
  const found = address ? await Pricing.geocode(`${address}, ${name}`, CONFIG.countryCode, 3000) : null;
  return found || (c ? { lat: c.lat, lon: c.lon } : point);
}

// Tous les contrôles de la commande, rangés dans l'ordre des 3 écrans (1. quoi et où · 2. précisions · 3. vous et le paiement) :
// le premier problème trouvé s'affiche sur son écran (mêmes règles qu'avant, seul l'ordre a changé)
// Filet de sécurité (patron, 13/11 : « plus aucun blocage ») : adresse introuvable sur la carte, n° de rue, détails de la
// porte (type de lieu, étage, appartement, code) ne bloquent jamais le client. On le lui demande une fois ; s'il ne sait
// pas ou ne trouve pas, un bouton « Continuer, le livreur m'appellera » laisse passer la commande, avec une note pour le livreur.
let softAsk = null;
const SOFT_NOTE = { addr: "adresse pas trouvée sur la carte", no: "n° de rue non indiqué", door: "détails de la porte non indiqués", ready: "heure où la commande sera prête (appeler le commerce)" };
function softMark(key) { softAsk = key; return false; }
function softNote() {
  const k = Object.keys(state.soft || {}).filter(x => state.soft[x]);
  return k.length ? `⚠️ À confirmer par téléphone avec le client : ${k.map(x => SOFT_NOTE[x]).join(", ")}.` : "";
}
function validateOrder() {
  softAsk = null;
  state.soft = state.soft || {};
  // Vitrine de démonstration (montrée aux commerces) : on peut tout essayer, sauf envoyer une vraie course
  if (state.shop && state.shop.demo) return showErrorFalse(t("errDemoShop"));
  // Commerce mis en pause par le patron : visible, mais pas de commande pour le moment
  if (state.shop && state.shop.paused && proShopOn()) return showErrorFalse(t("shPaused"));
  // Un commerce nommé dans la liste et pas encore choisi : on demande une fois lequel (ou « le plus proche »)
  if (brandHintShown() && !state.nearPick && !state.bhAsked) { state.bhAsked = true; $("#brandHint").scrollIntoView({ block: "center" }); return showErrorFalse(t("bhAsk")); }
  const near = nearMode();
  const fromCity = near ? cityOf("to") : cityOf("from"), toCity = cityOf("to");
  const required = [near ? null : "pickup_address", "dropoff_address"].filter(Boolean);
  const missing = required.find(k => !val(k).trim());
  if (missing || !fromCity || !toCity) {
    if (missing) form.elements[missing].focus();
    // (point du 25/11 : les clients s'arrêtaient à l'adresse vide) le bouton « Ma position » s'allume à côté du message
    if (missing === "dropoff_address") { const g = form.querySelector('[data-geo="to"]'); if (g) { g.classList.remove("geo-hint"); void g.offsetWidth; g.classList.add("geo-hint"); setTimeout(() => g.classList.remove("geo-hint"), 5000); } }
    return showErrorFalse(t(missing === "dropoff_address" ? "errDropAddr" : "errRequired"));
  }
  // Adresses : uniquement celles proposées par la carte (si le service répond)
  if (!state.soft.addr && Places.serviceOk && ((!near && !ac.from.isPicked()) || !ac.to.isPicked())) {
    form.elements[!near && !ac.from.isPicked() ? "pickup_address" : "dropoff_address"].focus();
    softMark("addr"); return showErrorFalse(t("errAddrPick"));
  }
  const isBrand = w => !!(state.pick[w] && state.pick[w].brand && !needsNo(state.pick[w]));
  // (01/12) adresse prise au GPS : le point exact suffit, pas de numéro exigé (le livreur appelle si besoin)
  const missingNo = [["from", "pickup_number"], ["to", "dropoff_number"]].find(([w, k]) => !(near && w === "from") && !isBrand(w) && !(state.pick[w] && state.pick[w].gps) && !val(k).trim());
  if (missingNo && !state.soft.no) { form.elements[missingNo[1]].focus(); softMark("no"); return showErrorFalse(t("errHouseNo")); }
  const err = scheduleError();
  if (err) return showErrorFalse(t(err.key, err.vars));
  // Zones pas encore ouvertes (ex. Tel Aviv) : « bientôt »
  const closedCity = [fromCity, toCity].find(c => !UI.cityActive(c));
  if (closedCity) return showErrorFalse(t("errZone", { city: cityLabel(closedCity) }));
  // Écran 2 : les précisions
  // Catalogue sans article : c'est le panier qu'on montre (la précision reste facultative, jamais signalée) ;
  // boutique HOP! : au moins un article du catalogue (le livreur fait les courses d'après la liste)
  if (proShopOn() && !cartCount() && (hopBuyOn() ? !hopExtraUnits() : !val("shop_order").trim())) {
    if (catalogOn()) { $("#catalogBox").scrollIntoView({ block: "start", behavior: "smooth" }); return showErrorFalse(t("errCartEmpty", { name: UI.bi(state.shop.name) })); }
    form.shop_order.focus(); return showErrorFalse(t("errShopOrder", { name: UI.bi(state.shop.name) }));
  }
  if (shopSelf() && !/^[0-9]{3}$/.test(val("shop_ref").trim())) { form.shop_ref.focus(); return showErrorFalse(t("errShopRef")); }
  if (noPayReadyOn() && state.phoneReady == null && !state.soft.ready) { $("#noPayReady").scrollIntoView({ block: "center" }); softMark("ready"); return showErrorFalse(t("errNprReady", { name: UI.bi(state.shop.name) })); }
  if (phoneOn()) {
    if (!val("pickup_name").trim()) { form.pickup_name.focus(); return showErrorFalse(t("errPhoneName")); }
    if (state.phoneReady == null) { $("#phReadyChips").scrollIntoView({ block: "center" }); return showErrorFalse(t("errPhoneReady")); }
  }
  if (val("service") === "achat" && shopListText().trim().length < 3) { shopListNudge(); return showErrorFalse(t("errShopList2")); }
  // Quelqu'un d'autre reçoit : son numéro est obligatoire (le livreur l'appelle à l'arrivée)
  if (!form.drop_me.checked && !state.stops.length && !val("dropoff_phone").trim()) { form.dropoff_phone.focus(); return showErrorFalse(t(state.shopPhone ? "errRecipShop" : "errRecipPhone")); }
  const badPhone = [form.drop_me.checked ? null : "dropoff_phone", val("service") !== "retrait" && !near ? "pickup_phone" : null]
    .find(k => k && val(k).trim() && !phoneOk(val(k)));
  if (badPhone) { form.elements[badPhone].focus(); return showErrorFalse(t("errPhone")); }
  if (goodsPrepay() && !goodsBudget()) { form.budget.focus(); return showErrorFalse(t("errGoodsBudget")); }
  if (goodsPrepay() && goodsBudget() > goodsCap()) { form.budget.focus(); return showErrorFalse(t("errGoodsCap", capVars())); }
  if (val("service") === "achat" && !form.fits_topcase.checked) { form.fits_topcase.focus(); return showErrorFalse(t("errTopcase")); }
  // Arrivée chez quelqu'un (pas un commerce) : tout ce qu'il faut pour trouver la porte (maison / appartement / bureau,
  // étage, n° d'appartement, code ou « pas de code ») : le patron le veut toujours (08/11), commande en 2 écrans ou non
  if (!(state.pick.to && state.pick.to.brand) && !state.soft.door) {
    const k = kindOf("dropoff"), flat = k === "appartement";
    const miss = !k ? "Kind" : (flat || k === "bureau") && !val("dropoff_floor").trim() ? "Floor"
      : flat && !val("dropoff_apt").trim() ? "Apt" : flat && !val("dropoff_code").trim() ? "Code" : null;
    // Adresse enregistrée affichée en fiche résumée : on la rouvre pour que le client voie les cases à choisir
    if (miss && form.classList.contains("to-saved")) {
      renderToSum();
      const sd = $("#toSum .sum-door");
      if (sd && !$("#toSum").classList.contains("hidden")) {
        sd.classList.add("need");
        const fi = miss === "Kind" ? sd.querySelector("[data-sum-kind]") : sd.querySelector(`[data-sum-${miss.toLowerCase()}]`);
        if (wiz.on && fi) wizReveal(fi);
        if (fi) { if (wiz.probe) wiz.lastTarget = fi; else { fi.scrollIntoView({ block: "center" }); if (miss !== "Kind") nativeFocus.call(fi); } }
        return showErrorFalse(t(miss === "Kind" ? "sdNeedKind" : "errTo" + miss));
      }
      state.toOpen = true; renderToSum();
    }
    if (miss === "Kind") { form.querySelector('[data-kind="dropoff"]').scrollIntoView({ block: "center" }); return showErrorFalse(t("errToKind")); }
    if (miss) { form.elements["dropoff_" + miss.toLowerCase()].focus(); return showErrorFalse(t("errTo" + miss)); }
  }
  // Sans contact : le livreur doit pouvoir arriver jusqu'à la porte (type de lieu, code d'entrée, n° d'appartement)
  if (form.leave_at_door.checked) {
    const k = kindOf("dropoff");
    if (!k) { form.querySelector('[data-kind="dropoff"]').scrollIntoView({ block: "center" }); return showErrorFalse(t("errDoorKind")); }
    if (k === "appartement" && !val("dropoff_code").trim()) { form.dropoff_code.focus(); return showErrorFalse(t("errDoorCode")); }
    if (k === "appartement" && !val("dropoff_apt").trim()) { form.dropoff_apt.focus(); return showErrorFalse(t("errDoorCode")); }
  }
  // Colis à récupérer : tout ce qu'il faut au guichet, avant d'envoyer la commande
  if (val("service") === "retrait") {
    const place = val("place_kind"), locker = place === "locker";
    if (!val("tracking_number").trim()) { form.tracking_number.focus(); return showErrorFalse(t("errTracking")); }
    if (locker ? !val("retrait_code").trim() : !val("parcel_name").trim()) { (locker ? form.retrait_code : form.parcel_name).focus(); return showErrorFalse(t(locker ? "errRetraitCode" : "errParcelName")); }
    if (place === "poste") {
      const a = new Date(val("appt_at")).getTime();
      if (!(a >= Date.now() - 15 * 60000 && a <= Date.now() + 30 * 86400000)) { form.appt_at.focus(); return showErrorFalse(t("errAppt")); }
    }
  }
  // Dépôt à la poste : rendez-vous ; vente entre particuliers : déjà payée au vendeur
  if (val("service") === "colis" && form.post_send.checked) {
    const a = new Date(val("appt_at")).getTime();
    if (!(a >= Date.now() - 15 * 60000 && a <= Date.now() + 30 * 86400000)) { form.appt_at.focus(); return showErrorFalse(t("errPostAppt")); }
  }
  if (val("service") === "colis" && form.p2p_sale.checked && !form.sale_paid.checked) { form.sale_paid.focus(); return showErrorFalse(t("errSaleUnpaid")); }
  // Les photos demandées (colis à récupérer, ordonnance, dépôt à la poste)
  const missDoc = docsMissing();
  if (missDoc) {
    $("#docsBox").scrollIntoView({ block: "center" });
    return showErrorFalse(t("errDoc", { doc: t(missDoc === "identite" && val("service") === "achat" ? "doc_identite_rx" : "doc_" + missDoc) }));
  }
  if (adultAsk() && adultItems().length) {
    syncAdult();
    if (!form.adult_ok.checked) { form.adult_ok.focus(); return showErrorFalse(t("errAdult")); }
    if (form.has_alcohol.checked && alcoholForbiddenAt(pickupDate() || new Date())) return showErrorFalse(t("errAlcoholHours"));
  }
  const badStop = state.stops.findIndex(s => !stopPoint(s));
  if (badStop >= 0) { $(`#stopsList [data-stop-addr="${badStop}"]`).focus(); return showErrorFalse(t("errStopPick")); }
  // Écran 3 : vos coordonnées
  const missMe = ["contact_name", "contact_phone"].find(k => !val(k).trim());
  if (missMe) { form.elements[missMe].focus(); return showErrorFalse(t(missMe === "contact_name" ? "errMeName" : "errMePhone")); }
  if (!phoneOk(val("contact_phone"))) { form.contact_phone.focus(); return showErrorFalse(t("errPhone")); }
  // Espèces au-dessus du plafond : refusé ici (le serveur le refuserait aussi), le client choisit Bit sans perdre sa commande
  if (val("payment_method") === "cash") { const ci = cashIssue(currentQuote()); if (ci && ci.hard) { $("#cashBox").scrollIntoView({ block: "center" }); return showErrorFalse(ci.text); } }
  return true;
}

// Adresse tapée mais pas choisie dans la liste : on la choisit pour le client (au lieu de lui refuser « Continuer »)
// (avant chaque « Continuer » / « Commander », par le bouton du formulaire comme par celui du bas de l'écran)
let autoPickBusy = false;
async function autoPickAll() {
  if (!Places.serviceOk && !["pickup_address", "dropoff_address"].some(k => val(k).trim().length >= 3)) return;
  if (autoPickBusy) return;
  const near = nearMode(), todo = [near ? null : "from", "to"].filter(w => w && ac[w] && !ac[w].isPicked() && val(w === "from" ? "pickup_address" : "dropoff_address").trim().length >= 3);
  if (!todo.length) return;
  autoPickBusy = true;
  try { for (const w of todo) await ac[w].autoPick(w === "from"); } catch (e) { /* la vérification habituelle prend le relais */ } finally { autoPickBusy = false; }
  // Toujours pas sur la carte : le n° tapé dans la rue (« Herzl 12 ») va dans la case « N° », pour ne pas le perdre
  todo.forEach(w => {
    const a = w === "from" ? "pickup" : "dropoff", inp = form.elements[a + "_address"], no = form.elements[a + "_number"];
    if (!ac[w].isPicked() && no && !no.value.trim()) {
      const m = inp.value.trim().match(/^(.*\D)\s+(\d{1,4}[a-zA-Z\u05D0-\u05EA]?)$/);
      if (m) { inp.value = m[1].replace(/[\s,]+$/, ""); no.value = m[2]; }
    }
  });
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-soft-go]");
  if (!b) return;
  state.soft = state.soft || {}; state.soft[b.dataset.softGo] = true;
  UI.track("order_block", { page: "soft:" + b.dataset.softGo });
  showError(""); const box = $("#wizToast"); if (box) box.classList.add("hidden");
  form.requestSubmit ? form.requestSubmit() : submit(new Event("submit"));
});
// Personne en ligne au moment d'envoyer (29/12, accord du patron : le 27/12 un nouveau client a attendu 57 min, puis annulé) :
// on le dit AVANT, et on propose une heure ; il peut quand même envoyer. Renvoie true = on continue l'envoi.
async function noRiderAsk() {
  if (val("urgency") === "programmee" || state.noRiderOk || addonOn()) return true;
  try { home.nearby = (await Promise.race([Store.couriersNearby(), new Promise((_, no) => setTimeout(no, 3000))])) || []; } catch (e) { return true; }
  if (home.nearby.length) return true;
  const opts = whenOptions().filter(o => o.d), box = document.createElement("div");
  const name = o => t({ in1h: "hmIn1h", tonight: "hmTonight", tomorrow: "hmTomorrow", opens: "hmOpens" }[o.id], { h: o.h || hhmm(o.d) }).replace(/^[^\p{L}\p{N}]+/u, "");
  box.className = "modal nr-modal"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
  box.innerHTML = `<div class="modal-box"><b class="nr-t">${UI.esc(t("nrT"))}</b><p class="nr-s">${UI.esc(t("nrS"))}</p>
    <div class="nr-o">${opts.map(o => `<button type="button" data-nr="${o.id}">${UI.esc(name(o))}</button>`).join("")}</div>
    <button type="button" class="nr-go" data-nr="go"><b>${UI.esc(t("nrGo"))}</b><small>${UI.esc(t("nrGoS"))}</small></button>
    <button type="button" class="nr-x" data-nr="x">${UI.esc(t("nrX"))}</button></div>`;
  document.body.appendChild(box);
  const id = await new Promise(ok => box.addEventListener("click", e => { const b = e.target.closest("[data-nr]"); if (b) ok(b.dataset.nr); else if (e.target === box) ok("x"); }));
  box.remove();
  UI.track("order_block", { page: "soft:norider-" + id });
  if (id === "x") return false;
  if (id === "go") { state.noRiderOk = true; return true; }
  const before = currentQuote().total;
  applyWhen(id);
  // L'heure peut changer le prix (soirée…) : dans ce cas le client voit le nouveau prix avant d'envoyer
  if (currentQuote().total !== before) { toastCart(t("nrPrice", { price: money(currentQuote().total) })); return false; }
  return validateOrder();
}
async function submit(e) {
  e.preventDefault();
  await autoPickAll();
  // Écrans 1 et 2 : « Continuer » (Entrée ou bouton) passe à l'écran suivant
  if (wiz.on && wiz.step < wiz.n) { wizNext(); return; }
  // Analytique : bouton « Commander » touché (une fois par visite) : la dernière marche avant l'envoi
  try { if (!sessionStorage.getItem("hop.go")) { sessionStorage.setItem("hop.go", "1"); UI.track("order_step_3"); } } catch (e2) { /* ignore */ }
  showError("");
  cartStepSet("envoi");
  if (!validateOrder()) return;
  const near = nearMode();
  const fromCity = near ? cityOf("to") : cityOf("from"), toCity = cityOf("to");
  if (state.promo) {
    const r = validatePromo(val("promo"));
    state.promo = r.promo;
  }
  // Bienvenue : vérifiée aussi sur le numéro et cet appareil (et l'IP côté base en ligne)
  if (state.promo && state.promo.welcome) {
    try { state.welcomeUsed = await Store.welcomeUsed(val("contact_phone")); } catch (e) { /* la base vérifiera */ }
    if (state.welcomeUsed) { refuseWelcome(); return; }
  }

  if (!(await noRiderAsk())) return;
  const btn = $("#submitBtn");
  // (gardée pour le secours WhatsApp si l'envoi échoue ; dates vérifiées : une date invalide ne doit jamais bloquer une commande)
  let sentOrder = null;
  const isoOk = d => (d instanceof Date && !isNaN(d.getTime()) ? d.toISOString() : null);
  btn.disabled = true;
  btn.textContent = t("sending");
  try {
    const q = currentQuote();
    // Réduction du client (code promo, fidélité, parrainage) : pas la part payée par le commerce Pro
    const disc = q.lines.find(l => l.discount && l.key !== "qShopShare");
    const svc = val("service");
    const pf = near ? null : state.pick.from, pt = state.pick.to;
    const pNo = near ? "" : val("pickup_number").trim(), dNo = val("dropoff_number").trim();
    // (au plus proche : le texte pour le livreur, en français comme son appli)
    const pAddr = near ? `🏪 Au plus proche du client : ${NEAR_FR[state.homeKind] || "magasin"} (au choix du livreur, ouvert)` : fullAddress(pf, val("pickup_address").trim(), pNo);
    const dAddr = fullAddress(pt, val("dropoff_address").trim(), dNo);
    const [pick0, drop0] = await Promise.all([
      near ? null : pf ? exactPoint(pf, pNo, UI.cityFr(fromCity)) : locate(pAddr, fromCity, state.fromPoint),
      pt ? exactPoint(pt, dNo, UI.cityFr(toCity)) : locate(dAddr, toCity, state.toPoint)
    ]);
    // Le client vérifie ses adresses sur la carte (et corrige l'épingle s'il le faut)
    // Le nom du restaurant / commerce d'abord : « Smash It · דגניה 47 », pas seulement la rue
    const named = (p, a) => (p && p.brand && !a.includes(p.brand) ? `${p.brand} · ${a}` : a);
    // Au plus proche : on cherche tout de suite le magasin le plus proche de l'arrivée (le livreur reçoit son point Waze) ;
    // rien trouvé : Waze cherchera ce type de magasin autour du client
    const np = near && state.nearPick, nearShop = np ? { name: np.brand, street: np.streetName || "", number: np.housenumber || "", lat: np.lat, lon: np.lon }
      : near ? await nearestShop(state.homeKind, drop0) : null;
    const nearAddr = nearShop ? (`${nearShop.street || ""} ${nearShop.number || ""}`.trim() || nearShop.name) : "";
    const checked = await confirmAddresses(nearShop ? { lat: nearShop.lat, lon: nearShop.lon, exact: true } : pick0, drop0,
      nearShop ? `🏪 ${nearShop.name} · ${nearAddr}${np ? "" : ` (${t("nearClosest")})`}` : named(pf, pAddr), named(pt, dAddr), fromCity, toCity);
    if (!checked) return;
    const pick = near && !nearShop ? null : checked.pick, drop = checked.drop;
    const pv = k => (near ? "" : val(k).trim());
    // Étage, appartement, code du départ : toujours, sauf un retrait à la poste / un point relais (chez quelqu'un : oui)
    const pickHome = svc !== "retrait" || val("place_kind") === "particulier";
    const order = {
      lang: I18N.lang,
      service: svc,
      urgency: val("urgency"),
      pickup_at: isoOk(pickupDate()) || new Date().toISOString(),
      from_city: fromCity,
      pickup_address: nearShop ? nearAddr : pAddr,
      pickup_place: pf ? pf.brand : nearShop ? nearShop.name : null,
      pickup_near: near && !np ? state.homeKind : null,
      pickup_learned: learnIt(pf),
      pickup_kind: (svc !== "retrait" || val("place_kind") === "particulier") && !near ? kindOf("pickup") : null,
      dropoff_kind: kindOf("dropoff") || (state.soft && state.soft.door ? "maison" : null),
      rules_accepted_at: checked.rulesOk ? new Date().toISOString() : null,
      pickup_building: pickHome ? pv("pickup_building") || null : null,
      pickup_floor: pickHome ? pv("pickup_floor") || null : null,
      pickup_apt: pickHome ? pv("pickup_apt") || null : null,
      pickup_code: pickHome ? pv("pickup_code") || null : null,
      pickup_exact: !!(pick && pick.exact),
      pickup_note: pv("pickup_note") || null,
      pickup_lat: pick && pick.lat != null ? pick.lat : null, pickup_lon: pick && pick.lon != null ? pick.lon : null,
      pickup_contact: svc !== "retrait" ? pv("pickup_contact") || null : null,
      pickup_phone: svc !== "retrait" && pv("pickup_phone") ? formatPhone(pv("pickup_phone")) : null,
      place_kind: svc === "retrait" ? val("place_kind") : null,
      tracking_number: svc === "retrait" ? val("tracking_number").trim() || null : null,
      parcel_name: svc === "retrait" ? val("parcel_name").trim() || null : null,
      has_proxy: svc === "retrait" && val("place_kind") === "poste" && !!docs.procuration,
      retrait_code: svc === "retrait" && val("place_kind") === "locker" ? val("retrait_code").trim() : null,
      appt_at: (svc === "retrait" && val("place_kind") === "poste") || (svc === "colis" && form.post_send.checked) ? isoOk(new Date(val("appt_at"))) : null,
      rx: svc === "achat" && form.rx.checked,
      post_send: svc === "colis" && form.post_send.checked,
      p2p_sale: svc === "colis" && form.p2p_sale.checked,
      sale_paid: svc === "colis" && form.p2p_sale.checked && form.sale_paid.checked,
      handoff: svc === "colis" && form.handoff.checked,
      shopping_list: svc === "achat" ? shopListText() || null : null,
      purchase_min: svc === "achat" && CONFIG.pricing.purchase ? (boutiqueBuy() ? CONFIG.pricing.purchaseShopMinutes || 8 : CONFIG.pricing.purchaseMinutes || 5) : null,
      budget: svc === "achat" ? (goodsPrepay() ? goodsBudget() : parseFloat(val("budget"))) || null : null,
      // Articles : payés d'avance au livreur (avec la course), ou réglés au magasin par le client lui-même
      goods_prepay: goodsPrepay(),
      goods_budget: goodsPrepay() ? goodsBudget() : 0,
      goods_after: goodsAfter(),
      goods_self_pay: svc === "achat" && !goodsPrepay(),
      fits_topcase: svc === "achat" && form.fits_topcase.checked,
      to_city: toCity,
      dropoff_address: dAddr,
      dropoff_place: pt ? pt.brand : null,
      dropoff_learned: learnIt(pt),
      dropoff_building: val("dropoff_building").trim() || null,
      dropoff_floor: val("dropoff_floor").trim() || null,
      dropoff_apt: val("dropoff_apt").trim() || null,
      dropoff_code: val("dropoff_code").trim() || null,
      leave_at_door: form.leave_at_door.checked,
      prepaid_required: val("urgency") === "programmee",
      dropoff_exact: !!(drop && drop.exact),
      dropoff_note: val("dropoff_note").trim() || null,
      dropoff_lat: drop ? drop.lat : null, dropoff_lon: drop ? drop.lon : null,
      dropoff_contact: (form.drop_me.checked ? val("contact_name") : val("dropoff_contact")).trim() || null,
      dropoff_phone: form.drop_me.checked ? (val("contact_phone").trim() ? formatPhone(val("contact_phone").trim()) : null)
        : val("dropoff_phone").trim() ? formatPhone(val("dropoff_phone").trim()) : null,
      size: val("size"),
      round_trip: form.round_trip.checked,
      extra_stops: state.stops.length,
      stops: state.stops.length ? stopsForOrder() : null,
      adult_items: (svc === "achat" || exAdult().length) && adultItems().length ? adultItems().join(",") : null,
      distance_km: q.distanceKm,
      price: q.gift ? q.course : q.total,
      promo_code: disc ? (disc.key === "qLoyalty" ? "FIDELITE" : disc.vars.code) : null,
      discount: disc ? -disc.amount : 0,
      payment_method: val("payment_method"),
      not_before: isoOk(noteNotBefore()),
      cash_note: val("payment_method") === "cash" ? Number(form.cash_note.value) || 0 : null,
      payer: val("payer"),
      notes: [phoneOn() && !form.phone_paid.checked ? `💰 Commande PAS encore payée : le livreur avance au commerce (max ${ADVANCE_MAX} ₪), le client rembourse à la livraison` : "", shopDropOn() && cartCount() ? `🧺 ${t("cgDropNote", { name: state.shop.name })}\n` + cartLines().map(l => `${l.qty} × ${l.p.name}`).join("\n") : "", notesText(), softNote()].filter(Boolean).join("\n") || null,
      // Articles du catalogue : la base reprend noms et prix, et écrit la liste à préparer
      shop_order: proShopOn() ? (cartCount() ? cartLines().map(l => `${l.qty} × ${l.p.name}`).join("\n") + (val("shop_order").trim() ? "\n💬 " + val("shop_order").trim() : "") : val("shop_order").trim()) : null,
      items: proShopOn() && cartCount() ? cartLines().map(l => ({ id: l.p.id, qty: l.qty })) : null,
      extra_units: hopBuyOn() && cartCount() ? hopExtraUnits() || null : null,
      items_note: proShopOn() && cartCount() ? [cartLines().filter(l => modText(l.p.id, "fr")).map(l => `${UI.bi(baseOf(l.p), "fr")}${sizeOf(l.p) ? " (" + UI.bi(sizeOf(l.p), "fr") + ")" : ""} : ${modText(l.p.id, "fr")}`).join(" | "), val("shop_order").trim()].filter(Boolean).join(" | ").slice(0, 300) || null : null,
      goods_choice: proShopOn() && shopCashOnly() && hasShopGoods() ? goodsChoice() : null,
      shop_ref: shopSelf() ? val("shop_ref").trim() : null,
      phone_order: phoneOn() || noPayReadyOn(),
      pickup_name: phoneOn() ? val("pickup_name").trim() : noPayReadyOn() ? (val("contact_name").trim() || null) : null,
      phone_ref: phoneOn() ? val("phone_ref").trim() || null : null,
      phone_paid: (phoneOn() && form.phone_paid.checked) || noPayReadyOn(),
      phone_ready_at: phoneOn() || noPayReadyOn() ? new Date(Date.now() + (state.phoneReady != null ? state.phoneReady : state.soft && state.soft.ready ? 20 : 0) * 60000).toISOString() : null,
      ...(readyAsk() && Number(val("pickup_ready")) > 0 ? { pickup_ready_at: new Date(Date.now() + Number(val("pickup_ready")) * 60000).toISOString() } : {}),
      company: val("company").trim() || null,
      contact_name: val("contact_name").trim(),
      contact_phone: formatPhone(val("contact_phone").trim()),
      contact_email: val("contact_email").trim() || null,
      // Départ = le commerce du lien : la course compte pour lui (et pour le livreur qui l'a amené)
      shop_id: state.shop && pf && pf.shopId === state.shop.id ? state.shop.id : null,
      addon_of: addonOn() ? state.addon.id : null,
      // Course vers le commerce (pressing : on vient chercher les vêtements) : il pourra prévenir le client quand c'est prêt
      drop_shop_id: state.shop && pt && pt.shopId === state.shop.id ? state.shop.id : null,
      // Clé du commerce, seulement pour payer avec son carnet (la base la vérifie puis l'efface)
      shop_token: val("payment_method") === "carnet" && carnetOk() ? state.pro.token : null
    };
    if (!order.shop_token) delete order.shop_token;
    const firstOrder = activeOrders().length === 0;
    // Articles à payer d'avance au commerce : on garde de quoi l'afficher après la commande
    const gp = shopPrepay() ? { name: state.shop.name, link: state.shop.pay_link || null, bit: state.shop.pay_bit || null, total: cartTotal() } : null;
    sentOrder = order;
    const saved = await Store.createOrder(order);
    // (la base marque la livraison offerte ; l'écran de confirmation le sait déjà)
    if (q.gift) saved.shop_pays = true;
    orderSentNow = true;
    UI.track("order_sent", { order_ref: saved.ref, amount: Number(saved.price) || 0, shop_code: state.shop ? state.shop.code : null });
    try { localStorage.removeItem("livraison.list.v1"); } catch (e) { /* ignore */ }
    if (state.shop && order.items) { try { const m = JSON.parse(localStorage.getItem(LS_REORDER) || "{}"); m[saved.ref] = state.shop.code; localStorage.setItem(LS_REORDER, JSON.stringify(m)); } catch (e) { /* ignore */ } }
    if (order.promo_code === "PANIER") { try { localStorage.setItem(LS_GIFT, String(Date.now())); } catch (e) { /* ignore */ } cartAtStart = null; }
    try { sessionStorage.removeItem("hop.started"); } catch (e) { /* ignore */ }
    if (gp) Object.assign(saved, { goods_pay: "a_payer", items_total: gp.total || saved.items_total || 0 });
    // Les photos des documents partent juste après la commande (le patron les vérifie avant d'envoyer un livreur)
    let docsFailed = false;
    if (Store.docsFor(saved).length) {
      $("#submitBtn").textContent = t("docsSending");
      for (const k of Store.docsFor(saved)) {
        if (!docs[k]) continue;
        try { if (!(await Store.addOrderDoc(saved.token, k, docs[k]))) docsFailed = true; } catch (e) { docsFailed = true; }
      }
      Object.keys(docs).forEach(k => delete docs[k]);
      docsKey = "";
      renderDocs();
    }
    clearDraft();
    cartDone();
    rememberAddresses(saved, pf, pt);
    // Paiement direct : le client paiera son livreur (Bit ou PayBox) dès qu'il accepte ; avant : Bit à HOP tout de suite
    // Deux paiements, dans l'ordre : ① les articles au commerce, tout de suite ; ② la livraison au livreur
    // Commerce sans lien ni Bit : on rappelle quand même combien payer pour les articles, et à qui
    // ② la livraison : au livreur, ou offerte par le commerce
    const gift2 = () => (saved.shop_pays ? t("gpStep2Gift", { name: UI.bi(state.shop.name) }) : t("gpStep2", { amount: money(saved.price) }));
    // Commerce non partenaire : ① lien du commerce envoyé par HOP!, ou Bit à HOP! avant la commande
    const gc = order.goods_choice, gcName = UI.bi(state.shop ? state.shop.name : ""), gcAmount = cartCount() ? money(cartTotal()) : t("gpAmountShop");
    if (gc === "lien") Object.assign(saved, { goods_pay: "a_payer", goods_choice: gc, items_total: cartCount() ? cartTotal() : saved.items_total || 0 });
    if (gc === "bit") Object.assign(saved, { goods_choice: gc, items_total: cartCount() ? cartTotal() : saved.items_total || 0 });
    const gcHtml = gc === "lien" ? `<p class="pay2-h">${UI.esc(t("pay2Title"))}</p><div class="goods-pay wait"><b>${UI.esc(t("gcDoneLink", { name: gcName, amount: gcAmount }))}</b></div><p class="gp-step2"><b>${UI.esc(gift2())}</b></p>`
      : gc === "bit" ? `<p class="promo-msg ok">${UI.esc(t("gcDoneBit", { amount: gcAmount }))}</p>` : "";
    const goodsAsk = !gp && !gcHtml && proShopOn() && cartCount() && saved.payment_method !== "cash"
      ? `<p class="pay2-h">${UI.esc(t("pay2Title"))}</p><div class="goods-pay todo"><b class="gp-step">${UI.esc(t("gpStep1", { name: UI.bi(state.shop.name), amount: money(cartTotal()) }))}</b><small>${UI.esc(t("gbAsk", { name: UI.bi(state.shop.name) }))}</small></div><p class="gp-step2"><b>${UI.esc(gift2())}</b></p>` : "";
    $("#donePrepay").innerHTML = gcHtml + goodsAsk + (gp ? `<p class="pay2-h">${UI.esc(t("pay2Title"))}</p>${UI.goodsPay(saved, gp)}<p class="gp-step2"><b>${UI.esc(gift2())}</b></p>` : "")
      + (saved.shop_pays ? `<p class="promo-msg ok">${UI.esc(t("giftNote", { name: UI.bi(state.shop.name) }))}</p>` : saved.payment_method === "bit"
        ? (saved.prepaid_required && !saved.direct_pay ? `<p class="promo-msg bad">${UI.esc(t("trPrepay"))}</p>` : "") + UI.bitPay(saved)
        : gp || gcHtml ? "" : UI.esc(t("donePrepay", { total: money(saved.price), phone: CONFIG.bitPhone, ref: saved.ref })));
    $("#donePrepay").classList.toggle("hidden", !gp && !gcHtml && !goodsAsk && (saved.payment_method === "carnet" || (saved.payment_method !== "bit" && !saved.prepaid_required)));
    if (saved.payment_method === "carnet" && state.pro) state.pro.credits--;
    confetti();
    hopBurst(t("hopSent"));
    if (wiz.on) wizGo(1, true);
    // Pas encore de compte : un mot de passe et c'est fait (nom et téléphone viennent de la commande)
    const da = $("#doneAccount");
    // (09/11, patron) Le compte se crée tout seul avec le nom, le numéro et l'adresse de la commande ;
    // le mot de passe est facultatif (seulement pour retrouver le compte sur un autre téléphone).
    // Jamais sur le téléphone du patron qui saisit la commande d'un client.
    if (Store.ONLINE && !Store.clientAccount() && !document.documentElement.classList.contains("for-client")) {
      da.innerHTML = ""; da.classList.add("hidden");
      Store.clientAuto(order.contact_name, order.contact_phone, order.contact_email).then(() => {
        da.innerHTML = `<b>${UI.esc(t("lgAutoOk"))}</b><p class="small" style="margin:4px 0 8px">${UI.esc(t("lgAutoPw"))}</p>
          <form class="lg-quick" id="doneAccForm" data-auto="1"><input type="password" name="pw" minlength="6" autocomplete="new-password" placeholder="${UI.esc(t("lgPass"))}" required />
          <button class="btn btn-primary btn-sm">${UI.esc(t("lgAutoPwGo"))}</button></form><p class="small lg-msg" id="doneAccMsg"></p>`;
        da.classList.remove("hidden");
        loadMine();
      }).catch(ex => {
        // Ce numéro a déjà un compte : on le dit simplement (la course rejoint le compte dès qu'il se connecte)
        if (/phone_exists/.test((ex && ex.message) || "")) { da.textContent = t("lgAutoExists"); da.classList.remove("hidden"); }
      });
    } else if (document.documentElement.classList.contains("for-client")) {
      da.classList.add("hidden");
    } else {
      da.textContent = t("doneAccount");
      da.classList.toggle("hidden", !firstOrder || !!Store.clientAccount());
    }
    Store.saveProfile({ company: order.company, contact_name: order.contact_name, contact_phone: order.contact_phone, contact_email: order.contact_email });

    $("#doneText").innerHTML = UI.esc(t("doneText", { ref: saved.ref, total: money(saved.shop_pays ? 0 : UI.payTotal(saved)) }));
    $("#doneSub").textContent = t(Store.ONLINE ? "doneOnline" : "doneDemo") + (Store.docsFor(saved).length ? " " + t(docsFailed ? "errDocsUpload" : "doneDocs") : "") + (saved.handoff ? " " + t("doneHandoff") : "");
    $("#doneWa").href = UI.waLink(CONFIG.whatsapp, UI.orderText(saved));
    $("#doneWa").classList.toggle("hidden", Store.ONLINE);
    $("#doneTrack").href = UI.trackUrl(saved);
    // Notifications de la course sur ce téléphone : tout de suite si déjà autorisées, sinon un bouton
    $("#doneNotif").dataset.token = saved.token;
    const canNotif = window.Notification && Store.ONLINE && CONFIG.push;
    $("#doneNotif").classList.toggle("hidden", !canNotif || Notification.permission !== "default");
    // iPhone dans le navigateur (pas de notifications possibles) : on explique comment les avoir
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent), standalone = navigator.standalone || (window.matchMedia && matchMedia("(display-mode: standalone)").matches);
    $("#doneIos").classList.toggle("hidden", !(ios && !standalone && !window.Notification && Store.ONLINE));
    if (canNotif && Notification.permission === "granted") UI.clientPushSubscribe(saved.token, false);
    const shareMsg = I18N.forLang(saved.lang, "trShareMsg", { url: UI.trackUrl(saved) });
    $("#doneShare").href = saved.dropoff_phone ? UI.waLink(saved.dropoff_phone, shareMsg) : UI.waShare(shareMsg);
    // Le suivi est dans l'appli : « Envoyer le suivi » seulement quand quelqu'un d'autre reçoit la course
    const d9 = v => String(v || "").replace(/\D/g, "").slice(-9);
    $("#doneShare").classList.toggle("hidden", !saved.dropoff_phone || d9(saved.dropoff_phone) === d9(saved.contact_phone));
    // Commande saisie par le patron : le suivi part au client sur WhatsApp (son numéro), en français et en hébreu
    if (forClient) {
      const msg = I18N.forLang("fr", "trShareMsg", { url: UI.trackUrl(saved) }) + "\n\n" + I18N.forLang("he", "trShareMsg", { url: UI.trackUrl(saved) });
      $("#doneShare").href = UI.waPersonal(saved.contact_phone, msg);
      $("#doneShare").textContent = t("forClientSend");
      $("#doneShare").classList.remove("hidden");
      form.contact_name.value = ""; form.contact_phone.value = "";
    }
    renderMultiDone(saved);
    $("#doneModal").classList.remove("hidden");
    doneAuto(saved);
    ["notes", "shop_order", "shop_ref", "pickup_name", "phone_ref", "tracking_number", "parcel_name", "retrait_code", "appt_at", "shopping_list", "budget", "promo", "pickup_address", "pickup_number", "pickup_note", "pickup_building", "pickup_floor", "pickup_apt", "pickup_code", "dropoff_address", "dropoff_number", "dropoff_note", "dropoff_building", "dropoff_floor", "dropoff_apt", "dropoff_code", "dropoff_contact", "dropoff_phone"]
      .forEach(k => { form.elements[k].value = ""; });
    form.drop_me.checked = true; shopPhoneSeen = ""; syncDropMe(); shopPhoneCheck();
    setKind("pickup", null); setKind("dropoff", null);
    state.stops = []; renderStops();
    state.promo = null;
    $("#promoMsg").textContent = "";
    resetPlaces();
    applyShop();
    form.leave_at_door.checked = false;
    form.dropoff_nocode.checked = false; syncNoCode();
    form.phone_order.checked = false; form.phone_paid.checked = false; form.fits_topcase.checked = false;
    form.querySelector('input[name=goods_mode][value=prepay]').checked = true; form.budget.dataset.manual = "";
    ["rx", "post_send", "p2p_sale", "sale_paid", "handoff"].forEach(k => { form.elements[k].checked = false; }); state.phoneReady = null;
    state.cart = {}; state.extras = []; renderCatalog();
    state.pharma = {}; state.pharmaOpt = {};
    $("#coordsBox").dataset.editing = "";
    renderSavedAddrs();
    await loadMine();
  } catch (ex) {
    if (/welcome_used/.test(ex.message)) { state.welcomeUsed = true; refuseWelcome((String(ex.message).match(/welcome_used_addr:(\w+)/) || [])[1]); return; }
    if (/carnet_/.test(ex.message)) { if (state.pro) state.pro.credits = 0; syncVisibility(); return showError(t("errCarnet")); }
    if (/cash_max/.test(ex.message)) return showError(t("errCashMax", { max: money(cashMax()) }));
    if (/cash_first_max/.test(ex.message)) return showError(t("errCashNew", { max: money(Number((state.settings || {}).cash_first_max) || 100), n: Number((state.settings || {}).cash_first_orders) || 3 }));
    if (/cash_first/.test(ex.message)) return showError(t("errCashFirst"));
    if (/demo_shop/.test(ex.message)) return showError(t("errDemoShop"));
    if (/cash_note_small/.test(ex.message)) return showError(t("errCashNote"));
    if (/addon_expired/.test(ex.message)) { state.addon = null; renderAddonBar(); renderQuote(); return showError(t("errAddonExpired")); }
    if (/client_blocked/.test(ex.message)) return showError(t("errBlocked"));
    if (/alcohol_hours/.test(ex.message)) return showError(t("errAlcoholHours"));
    if (/phone_name_required/.test(ex.message)) return showError(t("errPhoneName"));
    if (/phone_unpaid/.test(ex.message)) return showError(t("errPhonePaid"));
    if (/goods_pay_required/.test(ex.message)) return showError(t("errGoodsPay"));
    if (/goods_cash/.test(ex.message)) return showError(t("errGoodsCash"));
    if (/shop_paused/.test(ex.message)) return showError(t("shPaused"));
    if (/goods_cap_/.test(ex.message)) { const cap = Number((/goods_cap_(\d+)/.exec(ex.message) || [])[1]) || goodsCap(); return showError(t("errGoodsCap", { cap: money(cap), more: cap < 300 ? t("gmCapNew") : "" })); }
    if (/goods_budget_required/.test(ex.message)) return showError(t("errGoodsBudget"));
    if (/goods_prepay_bit/.test(ex.message)) return showError(t("errGoodsBit"));
    if (/topcase_required/.test(ex.message)) return showError(t("errTopcase"));
    // Commerce fermé (la base refuse « tout de suite ») : on passe en « Programmer », à son ouverture
    if (/shop_closed/.test(ex.message) && state.shop) {
      const st = UI.openState(state.shop.hours), at = UI.nextOpenDate(st);
      if (at) { const d = new Date(at.getTime() + 15 * 60000); form.elements.urgency.value = "programmee"; form.date.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; form.time.value = `${pad(d.getHours())}:${pad(d.getMinutes())}`; state.shopSched = d; syncVisibility(); renderQuote(); }
      return showError(t("errShopClosed", { name: shopShortName(), opens: openLabel(st) }));
    }
    if (/door_kind/.test(ex.message)) return showError(t("errDoorKind"));
    if (/door_code/.test(ex.message)) return showError(t("errDoorCode"));
    if (/retrait_tracking/.test(ex.message)) return showError(t("errTracking"));
    if (/retrait_name/.test(ex.message)) return showError(t("errParcelName"));
    if (/retrait_code/.test(ex.message)) return showError(t("errRetraitCode"));
    if (/retrait_appt/.test(ex.message)) return showError(t("errAppt"));
    if (/post_appt/.test(ex.message)) return showError(t("errPostAppt"));
    if (/sale_unpaid/.test(ex.message)) return showError(t("errSaleUnpaid"));
    console.warn("envoi", ex && ex.message, ex && ex.stack && ex.stack.split("\n").slice(0, 3).join(" / "));
    // L'erreur exacte part dans les statistiques (patron, 11/11 : un client bloqué sans qu'on sache pourquoi)
    try { UI.track("order_block", { page: ("send:" + (ex && (ex.status || ex.name) || "?") + ":" + String(ex && ex.message || "")).replace(/\s+/g, " ").slice(0, 40) }); } catch (e2) { /* ignore */ }
    // (jamais « vérifiez votre connexion » : le 15/11, la connexion marchait, c'était un filtre internet)
    showError(t(sentOrder ? "errSend" : "errSendRetry", { phone: CONFIG.phoneDisplay }));
    // Secours : jamais de client perdu, la commande toute écrite part sur notre WhatsApp
    if (sentOrder) {
      let txt = "";
      try { txt = UI.orderText(Object.assign({ ref: "—" }, sentOrder)); } catch (e2) { txt = [sentOrder.pickup_address, sentOrder.dropoff_address, sentOrder.contact_name, sentOrder.contact_phone, sentOrder.notes].filter(Boolean).join("\n"); }
      $("#formError").insertAdjacentHTML("beforeend", `<a class="btn btn-wa send-wa" href="${UI.esc(UI.waLink(CONFIG.whatsapp, t("errSendWaMsg") + "\n\n" + txt))}" target="_blank" rel="noopener">${UI.esc(t("errSendWa"))}</a>`);
    }
  } finally {
    btn.disabled = false;
    renderQuote();
  }
}

// --- Mes courses, fidélité, parrainage ------------------------------------------
async function loadMine() {
  try { state.mine = await Store.myOrders(); state.mineError = false; }
  catch (e) { state.mineError = true; }
  try { renderRateAsk(); } catch (e) { /* demande d'avis */ }
  // Offre de bienvenue déjà utilisée avec ce numéro / cet appareil ?
  const phone = Store.getProfile().contact_phone;
  try { state.welcomeUsed = await Store.welcomeUsed(phone || ""); } catch (e) { /* vérifié à l'envoi */ }
  renderCartIcon();
  renderMine();
  renderQuote();
  renderQuick();
  renderAccount();
  renderLogin();
  loadNotices();
}

// --- « C'est prêt » : un commerce prévient son client par HOP (vêtements prêts au pressing…) ----------
state.notices = [];
const noticeShown = new Set();
async function loadNotices() {
  const tokens = (state.mine || []).map(o => o.token).filter(Boolean);
  try { state.notices = (await Store.clientNotices(tokens)) || []; } catch (e) { return; }
  renderNotices();
}
const noticeWhen = n => (n.ready_from && new Date(n.ready_from) > Date.now()
  ? t("ntFrom", { when: UI.fmtDateTime(n.ready_from) }) : t("ntNow"));
function noticeCard(n) {
  // Message du commerce à ses clients (nouveautés, promo) : « Commander chez … »
  if (n.kind === "promo") return `<div class="notice-card promo${n.seen_at ? "" : " new"}">
    <span class="nt-ico">📣</span>
    <div class="nt-txt"><b>${UI.esc(t("ntPromo", { name: UI.bi(n.shop_name) }))}</b>${n.message ? `<p>${UI.esc(n.message)}</p>` : ""}<small>🕘 ${UI.esc(UI.fmtDateTime(n.created_at))}</small></div>
    <div class="nt-btns"><button type="button" class="btn btn-primary btn-sm" data-nt-shop="${UI.esc(n.id)}">${UI.esc(t("ntShop", { name: UI.bi(n.shop_name) }))}</button>
      <button type="button" class="btn btn-link btn-sm" data-nt-later="${UI.esc(n.id)}">${UI.esc(t("ntOk"))}</button></div>
  </div>`;
  return `<div class="notice-card${n.seen_at ? "" : " new"}">
    <span class="nt-ico">${UI.KIND_ICON[n.shop_kind] || "🏪"}</span>
    <div class="nt-txt"><b>${UI.esc(t("ntTitle", { name: n.shop_name }))}</b>
      ${n.message ? `<p>« ${UI.esc(n.message)} »</p>` : ""}<small>🕘 ${UI.esc(noticeWhen(n))}</small></div>
    <div class="nt-btns"><button type="button" class="btn btn-primary btn-sm" data-nt-book="${UI.esc(n.id)}">${UI.calIcon()} ${UI.esc(String(t("ntBook")).replace("📅", "").trim())}</button>
      ${n.seen_at ? "" : `<button type="button" class="btn btn-link btn-sm" data-nt-later="${UI.esc(n.id)}">${UI.esc(t("ntLater"))}</button>`}</div>
  </div>`;
}
function renderNotices() {
  // Sur l'accueil : les avis pas encore traités (7 jours), le plus récent en premier
  const list = state.notices.filter(n => !n.done && Date.now() - new Date(n.created_at) < 7 * 86400000);
  const box = $("#homeNotices"), html = list.slice(0, 3).map(noticeCard).join("");
  if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  // Un nouvel avis : une fenêtre qui ne passe pas inaperçue (une seule fois)
  const fresh = list.find(n => !n.seen_at && !noticeShown.has(n.id));
  if (fresh && $("#noticeModal").classList.contains("hidden")) {
    noticeShown.add(fresh.id);
    $("#noticeBody").innerHTML = noticeCard(fresh);
    $("#noticeModal").classList.remove("hidden");
    if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  }
}
const noticeOf = id => state.notices.find(n => n.id === id);
function noticeSeen(n) { if (!n.seen_at) { n.seen_at = new Date().toISOString(); Store.clientNoticeSeen(n.token, n.id).catch(() => {}); } }
// « Programmer mon Hoper » : départ du commerce, arrivée chez le client (l'adresse de la course d'avant), à l'heure où c'est prêt
async function bookNotice(n) {
  noticeSeen(n); n.done = true;
  $("#noticeModal").classList.add("hidden");
  state.shopDir = "from";
  await loadShop(n.shop_code, true);
  if (n.addr) {
    const m = String(n.addr).match(/^(.*?)\s+(\d+[a-zA-Zא-ת]?)$/);
    const cityId = CONFIG.cities.some(c => c.id === n.city) ? n.city : null;
    applySavedAddr("to", { street: m ? m[1] : n.addr, number: m ? m[2] : "", cityId, city: n.city, lat: n.lat, lon: n.lon, exact: n.lat != null });
  }
  let at = n.ready_from && new Date(n.ready_from);
  // Prêt un jour où le commerce est fermé (chabbat…) : à sa prochaine ouverture
  if (at && state.shop) { const st = UI.openState(state.shop.hours, at), o = UI.nextOpenDate(st, at); if (o) at = new Date(o.getTime() + 15 * 60000); }
  if (at && at - Date.now() > 20 * 60000) {
    const d = new Date(Math.ceil(at.getTime() / 900000) * 900000);
    form.elements.urgency.value = "programmee";
    form.date.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    form.time.value = hhmm(d);
  } else form.elements.urgency.value = "asap";
  syncVisibility();
  renderQuote();
  renderNotices();
  $("#commander").scrollIntoView({ behavior: "smooth" });
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-nt-book], [data-nt-later], [data-nt-shop], #noticeClose");
  if (!b) return;
  if (b.id === "noticeClose") { $("#noticeModal").classList.add("hidden"); return; }
  const n = noticeOf(b.dataset.ntBook || b.dataset.ntLater || b.dataset.ntShop);
  if (!n) return;
  if (b.dataset.ntBook) return bookNotice(n);
  noticeSeen(n);
  if (b.dataset.ntShop) { n.done = true; $("#noticeModal").classList.add("hidden"); renderNotices(); state.shopDir = ""; return loadShop(n.shop_code); }
  if (n.kind === "promo") n.done = true;
  $("#noticeModal").classList.add("hidden");
  renderNotices();
});
setInterval(() => { if (!document.hidden) loadNotices(); }, 60000);

// --- Compte client : téléphone + mot de passe, accepté tout de suite (sans e-mail de confirmation pour l'instant) ---
const loginUi = { mode: "create", open: false };
const ACC_ERR = { phone_exists: "lgErrExists", bad_login: "lgErrBad", locked: "lgErrLocked", weak_password: "lgErrWeak",
  bad_phone: "lgErrPhone", bad_email: "lgErrEmail", name_required: "lgErrName", demo: "lgDemo" };
const accErr = ex => t(ACC_ERR[Object.keys(ACC_ERR).find(k => String(ex && ex.message).includes(k))] || "lgErrNet");
function renderLogin() {
  const box = $("#loginCard"), acct = Store.clientAccount();
  if (!Store.ONLINE) { box.classList.add("hidden"); return; }
  box.classList.remove("hidden");
  const c = acct && acct.client || {};
  const key = (acct ? "on:" + [c.id, c.name, c.phone, c.email, c.blocked].join("|") : "off:" + loginUi.mode) + ":" + I18N.lang;
  if (box.dataset.key === key) return;   // ne pas effacer ce qui est en train d'être tapé
  box.dataset.key = key;
  if (acct) {
    box.innerHTML = `<div class="lg-on"><div><h3>${UI.esc(t("lgOn", { name: c.name || "" }))}</h3>
        <p class="muted small">${UI.esc(t("lgOnSub"))}</p>
        <p class="small" style="margin-top:4px"><span dir="ltr">${UI.esc(c.phone || "")}</span>${c.email ? " · " + UI.esc(c.email) : ""}</p></div>
      <button type="button" class="btn btn-sm" id="lgOut">${UI.esc(t("lgOut"))}</button></div>
      ${c.blocked ? `<p class="notice warn" style="margin-top:8px">${UI.esc(t("lgBlocked"))}</p>` : ""}`;
    return;
  }
  const p = Store.getProfile(), create = loginUi.mode === "create";
  const f = (name, label, attrs, val) => `<label class="f"><span>${UI.esc(t(label))}</span><input name="${name}" ${attrs} value="${UI.esc(val || "")}" /></label>`;
  // Nouvelle page « Créer mon compte » (patron, 17/11 : « hyper jolie, qu'elle donne grave envie ») : Hoppy, les avantages,
  // créer son compte à la voix (Hoppy vérifie l'adresse sur la carte), ou au clavier
  if (document.documentElement.classList.contains("d3")) {
    const perk = (k, n) => `<li class="lgx-p lgx-${k}"><i aria-hidden="true"></i><span><b>${UI.esc(t("lgxP" + n))}</b><small>${UI.esc(t("lgxP" + n + "s"))}</small></span></li>`;
    box.classList.add("lgx-card");
    box.innerHTML = `<div class="lgx">
      <div class="lgx-hero"><div class="lgx-hop"><img src="img/hoppy-vit.webp" alt="" width="86" height="140" /></div>
        <div><h3>${UI.esc(t(create ? "lgxTitle" : "lgxTitleIn")).replace(/HOP!/g, '<bdi dir="ltr">HOP!</bdi>')}</h3><p>${UI.esc(t(create ? "lgxSub" : "lgxSubIn"))}</p></div></div>
      ${create ? `<ul class="lgx-perks">${perk("one", 1)}${perk("live", 2)}${perk("addr", 3)}${perk("all", 4)}</ul>
      ${Store.iaAssist ? `<button type="button" class="lgx-voice" data-lg-voice><i aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg></i>
        <span><b>${UI.esc(t("lgxVoice"))}</b><small>${UI.esc(t("lgxVoiceS"))}</small></span></button>
      <div class="lgx-or"><span>${UI.esc(t("lgxOr"))}</span></div>` : ""}` : ""}
      <form id="lgForm" class="lg-form lgx-form" novalidate>
        ${create ? f("lg_name", "lgName", 'autocomplete="name" maxlength="80"', p.contact_name) : ""}
        ${f("lg_phone", "lgPhone", 'type="tel" inputmode="tel" autocomplete="tel" dir="ltr"', p.contact_phone)}
        ${f("lg_pass", "lgPass", `type="password" minlength="6" autocomplete="${create ? "new-password" : "current-password"}"`, "")}
        ${create ? f("lg_email", "lgEmail", 'type="email" autocomplete="email" dir="ltr"', p.contact_email) : ""}
        <button class="btn btn-primary lgx-go">${UI.esc(t(create ? "lgxGo" : "lgGoLogin"))}</button>
        <p class="small lg-msg" id="lgMsg"></p>
        ${create ? "" : `<p class="muted small">${UI.esc(t("lgForgot"))}</p>`}
      </form>
      <button type="button" class="lgx-switch" data-lg-mode="${create ? "login" : "create"}">${UI.esc(t(create ? "lgxHave" : "lgxNew"))}</button>
    </div>`;
    return;
  }
  box.innerHTML = `<details class="lg-fold"${loginUi.open ? " open" : ""}><summary><h3>${UI.esc(t("lgTitle"))}</h3><p class="muted small">${UI.esc(t("lgSub"))}</p></summary>
    <div class="lg-tabs"><button type="button" class="ch-chip${create ? " on" : ""}" data-lg-mode="create">${UI.esc(t("lgCreate"))}</button>
      <button type="button" class="ch-chip${create ? "" : " on"}" data-lg-mode="login">${UI.esc(t("lgLogin"))}</button></div>
    <form id="lgForm" class="lg-form" novalidate>
      ${create ? f("lg_name", "lgName", 'autocomplete="name" maxlength="80"', p.contact_name) : ""}
      ${f("lg_phone", "lgPhone", 'type="tel" inputmode="tel" autocomplete="tel" dir="ltr"', p.contact_phone)}
      ${f("lg_pass", "lgPass", `type="password" minlength="6" autocomplete="${create ? "new-password" : "current-password"}"`, "")}
      ${create ? f("lg_email", "lgEmail", 'type="email" autocomplete="email" dir="ltr"', p.contact_email) : ""}
      <button class="btn btn-primary">${UI.esc(t(create ? "lgGoCreate" : "lgGoLogin"))}</button>
      <p class="small lg-msg" id="lgMsg"></p>
      ${create ? "" : `<p class="muted small">${UI.esc(t("lgForgot"))}</p>`}
    </form></details>`;
}
async function accountSubmit(fn, msgEl, btn) {
  msgEl.textContent = ""; msgEl.classList.remove("err");
  btn.disabled = true;
  try { await fn(); return true; }
  catch (ex) { msgEl.textContent = accErr(ex); msgEl.classList.add("err"); return false; }
  finally { btn.disabled = false; }
}
$("#loginCard").addEventListener("toggle", e => { if (e.target.matches(".lg-fold")) loginUi.open = e.target.open; }, true);
$("#loginCard").addEventListener("click", async e => {
  const m = e.target.closest("[data-lg-mode]");
  if (m) { loginUi.mode = m.dataset.lgMode; return renderLogin(); }
  if (e.target.closest("[data-lg-voice]")) return hvSignupStart();
  if (e.target.closest("#lgOut")) {
    await Store.clientLogout();
    loginUi.mode = "login";
    return loadMine();
  }
});
$("#loginCard").addEventListener("submit", async e => {
  if (e.target.id !== "lgForm") return;
  e.preventDefault();
  const fm = e.target, v = n => (fm[n] ? fm[n].value.trim() : "");
  const ok = await accountSubmit(() => loginUi.mode === "create"
      ? Store.clientRegister(v("lg_name"), v("lg_phone"), v("lg_email"), fm.lg_pass.value)
      : Store.clientLogin(v("lg_phone"), fm.lg_pass.value), $("#lgMsg"), fm.querySelector("button.btn-primary"));
  if (!ok) return;
  // Ses coordonnées et ses adresses arrivent du compte : la commande est déjà remplie
  const p = Store.getProfile();
  ["contact_name", "contact_phone", "contact_email"].forEach(k => { if (p[k] && !form[k].value) form[k].value = p[k]; });
  renderSavedAddrs();
  await loadMine();
});
$("#doneAccount").addEventListener("submit", async e => {
  if (e.target.id !== "doneAccForm") return;
  e.preventDefault();
  const p = Store.getProfile(), fm = e.target;
  if (fm.dataset.auto) {
    const ok = await accountSubmit(() => Store.clientSetPassword(fm.pw.value), $("#doneAccMsg"), fm.querySelector("button"));
    if (ok) $("#doneAccount").textContent = t("lgAutoPwOk");
    return;
  }
  const ok = await accountSubmit(() => Store.clientRegister(p.contact_name, p.contact_phone, p.contact_email, fm.pw.value), $("#doneAccMsg"), fm.querySelector("button"));
  if (ok) { $("#doneAccount").textContent = t("lgDoneOk"); loadMine(); }
});

function renderClub() {
  const L = PROMOS.loyalty;
  const n = deliveredCount() % L.every;
  const stamps = Array.from({ length: L.every }, (_, i) => `<i class="${i < n ? "on" : ""}${i === L.every - 1 ? " gift" : ""}">${i === L.every - 1 ? "🎁" : i < n ? "✓" : ""}</i>`).join("");
  const code = ownReferralCode(Store.getProfile().contact_phone);
  const url = UI.appUrl();
  const refMsg = code && t("refMsg", { name: I18N.businessName(), code, amount: money(PROMOS.referral.amount), url });
  $("#clubCards").innerHTML = `
    ${L.on ? `<div class="card club"><h3>⭐ ${t("loyaltyTitle")}</h3>
      <div class="stamps">${stamps}</div>
      <p class="muted small">${loyaltyDue() ? t("loyaltyNext") : UI.esc(t("loyaltyText", { n, every: L.every, left: L.every - 1 - n }))}</p></div>` : ""}
    ${code ? `<div class="card club"><h3>🤝 ${t("refTitle")}</h3>
      <div class="ref-code" dir="ltr">${code}</div>
      <p class="muted small">${UI.esc(t("refText", { amount: money(PROMOS.referral.amount) }))}</p>
      <a class="btn btn-sm btn-wa" target="_blank" rel="noopener" href="${UI.waShare(refMsg)}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12v7a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-7M16 6l-4-4-4 4M12 2v13"/></svg>${UI.esc(t("refShare"))}</a></div>` : ""}`;
}

function whenLabel(o) {
  if (o.urgency === "express") return t("expressLabel") + " · " + UI.fmtDay(o.pickup_at);
  if (o.urgency === "asap") return t("asapLabel") + " · " + UI.fmtDay(o.pickup_at);
  return UI.fmtDateTime(o.pickup_at);
}

function renderMine() {
  renderClub();
  const box = $("#myOrders");
  if (state.mineError) { box.innerHTML = `<p class="notice err">${t("loadFail")}</p>`; return; }
  if (!state.mine.length) {
    box.innerHTML = `<div class="empty card">${t("mineEmpty")} <a href="#commander">${t("mineFirst")}</a></div>`;
    return;
  }
  // Annulées : plus affichées ; refusées : 2 h, le temps de lire la raison et de recommander
  const list = state.mine.filter(shownInMine).sort((a, b) => new Date(b.created_at || b.pickup_at) - new Date(a.created_at || a.pickup_at));
  if (!list.length) { box.innerHTML = `<div class="empty card">${t("mineEmpty")} <a href="#commander">${t("mineFirst")}</a></div>`; return; }
  const live = o => ["nouvelle", "confirmee", "recuperee"].includes(o.status);
  box.innerHTML = list.map(o => UI.swipeRow(`
    <article class="mini-order">
      <div class="mo-ico">${{ colis: "📦", retrait: "📮", achat: "🛒", repas: "🍔" }[o.service] || "📦"}</div>
      <div class="mo-main">
        <b>${UI.esc(cityLabel(o.from_city))} → ${UI.esc(cityLabel(o.to_city))}</b>
        <small>${UI.esc(whenLabel(o))}</small>
        <small class="order-no">${UI.esc(t("orderNo", { ref: o.ref }))}</small>
        ${o.status === "refusee" ? `<p class="notice warn" style="margin-top:6px">${UI.esc(t("trRefused"))}${o.admin_note ? " " + UI.esc(t("trReason", { r: o.admin_note })) : ""} <a href="#commander">${UI.esc(t("trRebook"))}</a></p>`
          : o.admin_note ? `<p class="notice" style="margin-top:6px">💬 ${UI.esc(o.admin_note)}</p>` : ""}
        <div class="mo-actions">
          ${["nouvelle", "confirmee", "recuperee"].includes(o.status) ? `<a class="btn btn-sm btn-primary" href="${UI.trackUrl(o)}">${t("track")}</a>` : ""}
          ${o.status === "livree" && o.rating == null && Date.now() - new Date(o.pickup_at) < 7 * 86400000 ? `<a class="btn btn-sm btn-primary" href="${UI.trackUrl(o)}">${UI.esc(t("rtCta"))}</a>` : ""}
          ${o.rating != null ? `<span class="pill paid mo-stars" aria-label="${UI.esc(String(o.rating))}/5">${"★".repeat(o.rating)}</span>` : ""}
          ${UI.receiptNo(o) ? `<a class="btn btn-sm" href="${UI.receiptUrl(o)}">${t("receiptLink")}</a>` : ""}
          ${rateable(o) ? `<button type="button" class="btn btn-sm mo-rate" data-rate-shop="${UI.esc(String(o.id))}">★ ${UI.esc(t("rsBtn", { name: rsName(o) }))}</button>` : ""}
          ${o.status === "livree" && againIdx(o) >= 0 ? `<button type="button" class="btn btn-sm btn-primary mo-again" data-mine-again="${UI.esc(String(o.id))}"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 0 1 15.5-6.3L21 8M21 3v5h-5M21 12a9 9 0 0 1-15.5 6.3L3 16M3 21v-5h5"/></svg>${UI.esc(t("moAgain"))}</button>` : ""}
          <button type="button" class="btn btn-sm${live(o) || chatUnread["o:" + o.id] ? " btn-wa" : " mo-help"}" data-chat="${UI.esc(o.token)}">${UI.esc(t(live(o) ? "chOpen" : "moHelp"))}${chatUnread["o:" + o.id] ? ` <span class="chat-badge">${chatUnread["o:" + o.id]}</span>` : ""}</button>
          ${o.status === "nouvelle" ? `<button class="btn btn-sm btn-link" data-cancel="${UI.esc(o.token)}">${t("cancel")}</button>` : ""}
        </div>
      </div>
      <div class="mo-side"><span class="pill st-${UI.esc(o.status)}">${t("st_" + o.status)}</span><b>${money(o.price)}</b></div>
    </article>`, [
      live(o) ? { icon: "📍", label: t("swTrack"), href: UI.trackUrl(o), cls: "sw-blue" } : UI.receiptNo(o) ? { icon: "🧾", label: t("swReceipt"), href: UI.receiptUrl(o) } : null,
      { icon: "💬", label: t("swChat"), attrs: `data-chat="${UI.esc(o.token)}"`, cls: "sw-green" },
      o.status === "nouvelle" ? { icon: "✖", label: t("cancel"), attrs: `data-cancel="${UI.esc(o.token)}"`, cls: "sw-red" } : null
    ], "sw-order")).join("") + `<p class="sw-hint">${UI.esc(t("swHintOrder"))}</p>`;
}

// ===== Avis sur les commerces (patron 22/11 : notes et recommandations sur les restaurants) =====
// Le client note le commerce : étoiles, points forts, un mot. Depuis « Mes courses » ou la carte « Comment était … ? » de l'accueil.
const RS_TAGS = { gout: ["Très bon", "טעים מאוד"], chaud: ["Arrivé chaud", "הגיע חם"], portions: ["Belles portions", "מנות נדיבות"], emballe: ["Bien emballé", "ארוז היטב"],
  frais: ["Bien frais", "טרי"], prix: ["Bon prix", "מחיר טוב"], choix: ["Beau choix", "מבחר יפה"], accueil: ["Service agréable", "שירות נעים"] };
const rsTag = k => (RS_TAGS[k] || [k])[I18N.lang === "he" ? 1 : 0] || k;
const rsShopOf = o => (state.showcase || []).find(x => o.shop_id && x.id === o.shop_id) || (state.showcase || []).find(x => String(x.name || "").trim().toLowerCase() === String(o.shop_name || "").trim().toLowerCase());
const rsName = o => { const sc = rsShopOf(o); return sc ? (isHopShop(sc) || /^HOP/.test(String(sc.code || "")) ? d4Nm(sc) : d3Name(UI.bi(sc.name))) : d3Name(UI.bi(o.shop_name || "")); };
const rateable = o => o && o.status === "livree" && (o.shop_id || o.shop_name) && o.shop_rating == null && !o.is_test && Date.now() - new Date(o.pickup_at || o.created_at) < 30 * 86400000;
function rsResto(o) { const sc = rsShopOf(o); return !sc || ["restaurant", "traiteur"].includes(sc.kind); }
function openShopRate(o, stars) {
  let box = $("#rsSheet");
  if (!box) { box = document.createElement("div"); box.id = "rsSheet"; box.className = "rs hidden"; box.setAttribute("role", "dialog"); document.body.appendChild(box); }
  const tags = rsResto(o) ? ["gout", "chaud", "portions", "emballe", "prix"] : ["frais", "choix", "prix", "emballe", "accueil"];
  const st = { stars: stars || 0, tags: new Set() };
  const sc = rsShopOf(o), logo = sc && UI.safeImg(sc.logo);
  box.innerHTML = `<div class="rs-card"><button type="button" class="rs-x" data-rs-x aria-label="✕">✕</button>
    <div class="rs-head">${logo ? `<img src="${logo}" alt="" />` : ""}<b>${UI.esc(t("rsQ", { name: rsName(o) }))}</b></div>
    <div class="rs-stars" role="radiogroup" aria-label="${UI.esc(t("rsStarsA"))}">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-rs-s="${n}" aria-label="${n}/5">★</button>`).join("")}</div>
    <small class="rs-lbl"></small>
    <div class="rs-tags">${tags.map(k => `<button type="button" data-rs-t="${k}">${UI.esc(rsTag(k))}</button>`).join("")}</div>
    <textarea class="rs-note" maxlength="300" rows="2" placeholder="${UI.esc(t("rsNotePh"))}"></textarea>
    <button type="button" class="rs-go" data-rs-go disabled>${UI.esc(t("rsGo"))}</button>
    <p class="rs-fine">${UI.esc(t("rsFine"))}</p></div>`;
  const paint = () => {
    box.querySelectorAll("[data-rs-s]").forEach(b => b.classList.toggle("on", Number(b.dataset.rsS) <= st.stars));
    box.querySelectorAll("[data-rs-t]").forEach(b => b.classList.toggle("on", st.tags.has(b.dataset.rsT)));
    box.querySelector(".rs-lbl").textContent = st.stars ? t("rsL" + st.stars) : "";
    box.querySelector("[data-rs-go]").disabled = !st.stars;
  };
  box.onclick = async e => {
    if (e.target === box || e.target.closest("[data-rs-x]")) { box.classList.add("hidden"); return; }
    const s1 = e.target.closest("[data-rs-s]"); if (s1) { st.stars = Number(s1.dataset.rsS); paint(); return; }
    const t1 = e.target.closest("[data-rs-t]"); if (t1) { const k = t1.dataset.rsT; st.tags.has(k) ? st.tags.delete(k) : st.tags.add(k); paint(); return; }
    const go = e.target.closest("[data-rs-go]"); if (!go || !st.stars) return;
    go.disabled = true;
    const ok = await Store.rateShopTags(o.token, st.stars, [...st.tags], box.querySelector(".rs-note").value).catch(() => false);
    if (!ok) { go.disabled = false; return toastCart(t("rsFail"), 3000); }
    o.shop_rating = st.stars;
    UI.track("shop_rated", { stars: st.stars });
    box.querySelector(".rs-card").innerHTML = `<div class="rs-done"><img src="img/hoppy-vit.webp" alt="" /><b>${UI.esc(t("rsThanks"))}</b><small>${UI.esc(t("rsThanksS"))}</small><button type="button" class="rs-go" data-rs-x>${UI.esc(t("rsClose"))}</button></div>`;
    try { renderRateAsk(); if (document.body.dataset.view === "mine") renderMine(); } catch (err) { /* ignore */ }
  };
  paint(); box.classList.remove("hidden");
}
// Accueil : « Comment était … ? » pour la dernière commande livrée d'un commerce (7 jours), une fois par commande
function renderRateAsk() {
  const sheet = $("#homeSheet"); if (!sheet) return;
  let box = $("#rateAsk");
  const skip = id => { try { return localStorage.getItem("hop.rateAskSkip." + id) === "1"; } catch (e) { return false; } };
  const o = (state.mine || []).filter(x => rateable(x) && Date.now() - new Date(x.pickup_at || x.created_at) < 7 * 86400000 && !skip(x.id))
    .sort((a, b) => new Date(b.pickup_at || b.created_at) - new Date(a.pickup_at || a.created_at))[0];
  if (!o) { if (box) box.remove(); return; }
  if (!box) { box = document.createElement("div"); box.id = "rateAsk"; box.className = "rate-ask"; const vt = $("#vitTop"); if (vt) vt.after(box); else sheet.prepend(box); }
  box.dataset.id = String(o.id);
  box.innerHTML = `<span class="ra-t"><b>${UI.esc(t("rsQ", { name: rsName(o) }))}</b><small>${UI.esc(t("rsAskS"))}</small></span>
    <span class="ra-s">${[1, 2, 3, 4, 5].map(n => `<button type="button" data-ra-s="${n}" aria-label="${n}/5">★</button>`).join("")}</span>
    <button type="button" class="ra-x" data-ra-x aria-label="✕">✕</button>`;
}
document.addEventListener("click", e => {
  const r = e.target.closest("[data-rate-shop]");
  if (r) { const o = (state.mine || []).find(x => String(x.id) === r.dataset.rateShop); if (o) openShopRate(o); return; }
  const box = e.target.closest("#rateAsk"); if (!box) return;
  const o = (state.mine || []).find(x => String(x.id) === box.dataset.id); if (!o) return;
  if (e.target.closest("[data-ra-x]")) { try { localStorage.setItem("hop.rateAskSkip." + o.id, "1"); } catch (err) { /* ignore */ } box.remove(); return; }
  const s1 = e.target.closest("[data-ra-s]");
  openShopRate(o, s1 ? Number(s1.dataset.raS) : 0);
});
// Commande livrée (patron 22/11) : « Recommander pareil » à la place de « Écrire au livreur » (plus de livreur après la livraison)
const againGroups = () => reorderList();
function againIdx(o, list) {
  const l = list || againGroups();
  let i = l.findIndex(g => g.o.id === o.id || (g.ids || []).includes(o.id));
  if (i < 0 && o.shop_name) i = l.findIndex(g => g.o.shop_name === o.shop_name && g.o.service === o.service);
  return i;
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-mine-again]"); if (!b) return;
  e.preventDefault();
  const o = (state.mine || []).find(x => String(x.id) === b.dataset.mineAgain); if (!o) return;
  const l = againGroups(), i = againIdx(o, l); if (i < 0) return;
  UI.track("mine_again", { ref: o.ref });
  state.reorder = l;
  if ((document.body.dataset.view || "home") !== "home") setView("home", true);
  setTimeout(() => reorderGo(i), 60);
});
// --- Messagerie : la course (livreur + service client) ou le service client -----------------
let chatUnread = {};
let chatTotal = 0;
function openOrderChat(o) {
  Chat.open({ thread: "o:" + o.id, title: t("chOrder", { ref: o.ref }), sub: t("chOrderSub"), me: "client",
    fetch: () => Store.chatOrder(o.token), send: (b, i) => Store.chatOrderSend(o.token, b, i), onClose: checkChats });
}
// Service client : jamais de message anonyme ; sans nom ni téléphone, on les demande d'abord (gardés sur le téléphone)
function supportWho() {
  const p = Store.getProfile(), acct = (Store.clientAccount() || {}).client;
  const name = String(p.contact_name || (acct && acct.name) || "").trim(), phone = String(p.contact_phone || (acct && acct.phone) || "").trim();
  return name.length >= 2 && phoneOk(phone) ? { name, phone } : null;
}
function askWho(then, kind) {
  const m = $("#whoModal"), fm = $("#whoForm"), p = Store.getProfile();
  // Même petite fenêtre pour le service client et pour le panier (textes adaptés)
  $("#whoTitle").textContent = t(kind === "cart" ? "whoCartTitle" : "whoTitle");
  $("#whoSub").textContent = t(kind === "cart" ? "whoCartSub" : "whoSub");
  fm.who_name.value = p.contact_name || ""; fm.who_phone.value = p.contact_phone || "";
  $("#whoErr").textContent = "";
  m.dir = document.documentElement.dir;
  m.classList.remove("hidden");
  setTimeout(() => (fm.who_name.value ? fm.who_phone : fm.who_name).focus(), 60);
  fm.onsubmit = e => {
    e.preventDefault();
    const name = fm.who_name.value.trim(), phone = fm.who_phone.value.trim();
    if (name.length < 2) { fm.who_name.focus(); $("#whoErr").textContent = t("whoErrName"); return; }
    if (!phoneOk(phone)) { fm.who_phone.focus(); $("#whoErr").textContent = t("errPhone"); return; }
    Store.saveProfile(Object.assign({}, Store.getProfile(), { contact_name: name, contact_phone: formatPhone(phone) }));
    if (form.contact_name && !val("contact_name").trim()) form.contact_name.value = name;
    if (form.contact_phone && !val("contact_phone").trim()) form.contact_phone.value = formatPhone(phone);
    m.classList.add("hidden");
    then();
  };
}
$("#whoClose").addEventListener("click", () => $("#whoModal").classList.add("hidden"));
$("#whoModal").addEventListener("click", e => { if (e.target.id === "whoModal") $("#whoModal").classList.add("hidden"); });
function openSupport(prefill) {
  if (!supportWho()) return askWho(() => openSupport(prefill));
  const p = Object.assign({}, Store.getProfile(), { contact_name: supportWho().name, contact_phone: supportWho().phone });
  Chat.open({ thread: "u:" + Store.deviceId(), title: t("chSupport"), sub: t("chSupportSub"), me: "client", prefill,
    fetch: () => Store.chatSupport(),
    send: (b, i) => Store.chatSupportSend([p.contact_name, p.contact_phone].filter(Boolean).join(" · "), b, i), onClose: checkChats });
}
// Courses à suivre dans la messagerie : en cours, ou terminées depuis moins de 2 jours
function shownInMine(o) {
  if (o.status === "annulee") return false;
  return o.status !== "refusee" || Date.now() - new Date(o.updated_at || o.created_at || o.pickup_at) < 2 * 3600000;
}
const chatOrders = () => state.mine.filter(shownInMine).filter(o => !["annulee"].includes(o.status)
  && (["nouvelle", "confirmee", "recuperee"].includes(o.status) || Date.now() - new Date(o.pickup_at) < 2 * 86400000));
function openChatMenu() {
  const list = chatOrders();
  if (!list.length) return openSupport();
  Chat.choose(t("chWho"), [
    ...list.map(o => ({ label: t("chMyOrder", { ref: o.ref }), badge: chatUnread["o:" + o.id], onClick: () => openOrderChat(o) })),
    { label: "💬 " + t("chSupport"), badge: chatUnread["u:" + Store.deviceId()], onClick: () => openSupport() }
  ]);
}
// --- Bulle ronde de la course en cours : temps restant avant la livraison -----------------------
// La bulle se retrouve aussi en haut du panneau de l'accueil (sans rien cacher)
function mirrorEtaBubble() {
  const el = $("#etaBubble"), card = $("#homeEta");
  card.classList.toggle("hidden", el.classList.contains("hidden"));
  card.href = el.getAttribute("href") || "#";
  // (le dégradé du rond a son propre nom dans la copie : la bulle d'origine peut être cachée)
  card.innerHTML = el.innerHTML.replace(/ id="(?!hrg-)[^"]*"/g, "").replace(/hrg-eb/g, "hrg-home");
}
async function renderEtaBubble() {
  await renderEtaBubbleInner();
  mirrorEtaBubble();
}
async function renderEtaBubbleInner() {
  const live = state.mine.filter(o => ["nouvelle", "confirmee", "recuperee"].includes(o.status))
    .sort((a, b) => ["recuperee", "confirmee", "nouvelle"].indexOf(a.status) - ["recuperee", "confirmee", "nouvelle"].indexOf(b.status))[0];
  const el = $("#etaBubble");
  const toRate = !live && state.mine.filter(o => o.status === "livree" && o.rating == null && Date.now() - new Date(o.pickup_at) < 6 * 3600000)
    .sort((a, b) => new Date(b.pickup_at) - new Date(a.pickup_at))[0];
  el.classList.toggle("hidden", !live && !toRate);
  document.body.classList.toggle("has-eta", !!(live || toRate));
  if (toRate) {
    el.href = UI.trackUrl(toRate);
    $("#ebMin").textContent = "⭐"; $("#ebMin").classList.remove("long");
    $("#ebUnit").textContent = "";
    $("#ebTitle").textContent = t("rtCta");
    $("#ebSub").textContent = t("orderNo", { ref: toRate.ref });
    $("#ebSvg").innerHTML = UI.ringSvg(1, "hrg-eb");
    return;
  }
  if (!live) return;
  let o = live;
  try { o = (await Store.trackOrder(live.token)) || live; } catch (e) { /* on garde la course connue */ }
  const r = UI.etaRange(o);
  el.href = UI.trackUrl(o);
  $("#ebMin").textContent = r ? r.text : o.status === "nouvelle" ? "⏳" : "🛵";
  $("#ebMin").classList.toggle("long", !!r && r.text.length > 4);
  $("#ebUnit").textContent = r ? "min" : "";
  $("#ebTitle").innerHTML = `<span class="eb-scoot">🛵</span> ${UI.esc(t(o.status === "nouvelle" ? "trWaiting" : o.status === "confirmee" ? "trStep2" : "trStep3"))}`;
  $("#ebSub").textContent = t("orderNo", { ref: o.ref });
  $("#ebSvg").innerHTML = UI.ringSvg(UI.PROGRESS[o.status] || 0, "hrg-eb");
}

// Messages non lus : pastille sur le bouton « Nous écrire », vibration à l'arrivée
async function checkChats() {
  try {
    const lists = await Promise.all([Store.chatSupport(), ...chatOrders().map(o => Store.chatOrder(o.token))]);
    chatUnread = Chat.unread(lists.flat(), "client");
  } catch (e) { return; }
  const total = Object.values(chatUnread).reduce((s, n) => s + n, 0);
  $("#fabBadge").textContent = total;
  $("#fabBadge").classList.toggle("hidden", !total);
  if (total > chatTotal && navigator.vibrate) navigator.vibrate([150, 80, 150]);
  chatTotal = total;
  renderMine();
  renderEtaBubble();
}

async function onListClick(e) {
  const chat = e.target.closest("[data-chat]");
  if (chat) { const o = state.mine.find(x => x.token === chat.dataset.chat); if (o) openOrderChat(o); return; }
  const cb = e.target.closest("[data-cancel]"), token = cb && cb.dataset.cancel;
  if (!token || !(await UI.confirm(t("cancelConfirm")))) return;
  try { await Store.cancelMyOrder(token); } catch (ex) { (await UI.alert(t("cancelFail"))); }
  loadMine();
}

// --- Langue et rendu global ---------------------------------------------------------
function renderAll() {
  I18N.apply();
  wizLabels();
  fillCitySelects();
  renderStatic();
  renderQuick();
  syncVisibility();
  renderQuote();
  renderMine();
  renderSavedAddrs();
  renderAccount();
  renderLogin();
  viewTitle();
  renderShopBanner();
  renderHomeStatic();
  renderShowcase();
  syncHome();
  renderLive();
}

async function loadSettings() {
  try { state.settings = await Store.getSettings(); UI.setZonesOpen(state.settings.zones_open); Pricing.applyHours(CONFIG, state.settings.hours); } catch (e) { /* on garde « disponible » */ }
  renderStatic();
  renderQuote();
  renderShowcase();   // les rangées de l'accueil choisies par le patron
}

// --- Catalogue du commerce HOP! Pro : le client choisit ses articles (payés directement au commerce) ---
state.catalog = null; state.cart = {};
// Produit épuisé = hors ligne : le client ne le voit plus du tout (le commerçant le remet en vente dans son espace)
const cgProducts = () => ((state.catalog && state.catalog.products) || []).filter(p => p.available !== false || bossEditOn());
// Mode patron (le téléphone du patron) : un crayon ✏️ sur chaque produit, les produits masqués restent visibles (grisés)
const bossEditOn = () => !!(state.boss && state.bossEdit !== false);
// Photos de produits sur fond blanc (détourées : McDonald's, épicerie…) : montrées en entier et centrées, sur fond blanc,
// au lieu d'être coupées par le cadre. Les vraies photos (plat posé sur une table) restent en plein cadre.
const whitePics = new Map();
function checkWhitePic(img) {
  const src = img.currentSrc || img.src;
  if (!src || !img.naturalWidth) return;
  if (UI.extPic(src)) { img.classList.add("pic-white"); return; }   // photo d'un magasin : produit sur fond blanc
  const k = src.length + ":" + src.slice(-80);
  if (!whitePics.has(k)) {
    try {
      const n = 24, c = document.createElement("canvas");
      c.width = n; c.height = n;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0, n, n);
      const d = g.getImageData(0, 0, n, n).data;
      let white = 0, all = 0;
      for (let i = 0; i < n; i++) for (const [x, y] of [[i, 0], [i, n - 1], [0, i], [n - 1, i]]) {
        const o = (y * n + x) * 4; all++;
        if ((d[o] > 225 && d[o + 1] > 225 && d[o + 2] > 225) || d[o + 3] < 24) white++;
      }
      whitePics.set(k, white / all > 0.6);   // fond blanc sur la plupart des bords (le produit peut toucher un bord)
    } catch (e) { return; }   // photo d'un autre site (lecture interdite) : on la laisse telle quelle
  }
  img.classList.toggle("pic-white", whitePics.get(k));
}
document.addEventListener("load", e => {
  const el = e.target;
  if (el && el.tagName === "IMG" && el.closest(".cg-pic, .cg-tpic, .it-pic, .cs-pic")) { checkWhitePic(el); checkLowPic(el); }
}, true);
// (patron 25/11 : « les photos sont affreuses en qualité ») photo trop petite ou trop compressée pour la place qu'elle a :
// affichée plus petite et centrée au lieu d'être étirée et floue (classe pic-low, design 5)
function checkLowPic(img) {
  const nw = img.naturalWidth, nh = img.naturalHeight; if (!nw) return;
  const need = (img.clientWidth || img.parentNode.clientWidth || 0) * Math.min(2, window.devicePixelRatio || 1);
  // trop petite pour sa place, ou magasin dont les photos sont floues (en attendant de vraies photos)
  const blurry = LOW_PIC_SHOPS.includes(String((state.shop && state.shop.code) || ""));
  img.classList.toggle("pic-low", blurry || (need > 0 && nw < need * 0.8));
}
// Photos floues connues (patron 25/11 : captures agrandies) : Golda, HOP! Jus ; à retirer dès qu'elles sont remplacées
const LOW_PIC_SHOPS = ["GOLDAKIKAR", "HOPJUS"];
// Photo d'article qui ne charge pas (le site du magasin ne l'a pas) : un panier dessiné, sobre, à la place de l'image cassée
// (patron, 21/11 : avocats et échalotes Rami Lévy sans photo)
document.addEventListener("error", e => {
  const el = e.target;
  if (!el || el.tagName !== "IMG" || el.dataset.miss || !el.closest(".cg-pic, .cg-tpic, .it-pic, .cs-pic, .ck-t, .fr-pic")) return;
  // Photo servie par la base déjà gardée par le téléphone sans l'autorisation « crossorigin » (vue avant dans la vitrine,
  // le panier…) : le navigateur la refuse. On la recharge une fois sans « crossorigin » (patron, 25/11 : paninis Rendez-Vous vides)
  if (el.hasAttribute("crossorigin") && !el.dataset.nocors) {
    el.dataset.nocors = "1"; const s = el.src; el.removeAttribute("crossorigin"); el.src = ""; el.src = s; return;
  }
  // Photos de Max Stock : leur site refuse l'image quand elle est demandée depuis HOP! (protection des photos par
  // l'adresse d'origine) ; sans dire d'où on vient, elle passe (patron, 26/11 : « les photos ? »)
  if (!el.dataset.noref && el.referrerPolicy !== "no-referrer" && UI.extPic(el.src)) {
    el.dataset.noref = "1"; const s = el.src; el.referrerPolicy = "no-referrer"; el.src = ""; el.src = s; return;
  }
  el.dataset.miss = "1";
  const m = document.createElement("span");
  m.className = "pic-miss";
  m.innerHTML = '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 9h14l-1.4 9.2a2 2 0 0 1-2 1.8H8.4a2 2 0 0 1-2-1.8L5 9z"/><path d="M9 9l3-5 3 5"/></svg>';
  el.replaceWith(m);
}, true);

// Petites icônes animées des services d'un pressing (patron 25/11, Edmar : « des petits logos qui animent les options ») :
// dessin au trait, une animation par service (le fer glisse, le tambour tourne, le cintre se balance…) ; seulement sans photo, design 5
const SVC_IC = [
  [/repass|גיהוץ/i, "iron", '<path d="M8 32h30c0-8-5-14-14-14h-8"/><path d="M8 32l3-8h13"/><path d="M14 18h6"/><g class="ic-steam"><path d="M15 12c-2-2 2-3 0-6"/><path d="M22 12c-2-2 2-3 0-6"/><path d="M29 12c-2-2 2-3 0-6"/></g><path class="ic-gold" d="M12 37h26"/>'],
  [/nettoyage à sec|ניקוי יבש/i, "dry", '<path d="M24 9a3 3 0 1 1 3 3l-3 2"/><path d="M24 14L8 24h32z"/><path d="M13 24l2 16h18l2-16"/><g class="ic-gold ic-twinkle"><path d="M38 8v6M35 11h6"/><path d="M9 33v4M7 35h4"/></g>'],
  [/poids|משקל/i, "scale", '<path d="M10 40h28"/><path d="M24 40V14"/><path d="M12 18h24"/><g class="ic-tilt"><path d="M12 18l-5 10h10z"/><path d="M36 18l-5 10h10z"/></g><circle class="ic-gold" cx="24" cy="12" r="2"/>'],
  [/manteau|מעיל/i, "coat", '<g class="ic-swing"><path d="M24 6a3 3 0 1 1 3 3l-3 2"/><path d="M24 11l-12 7v24h8V28m4-17l12 7v24h-8V28"/><path d="M20 18l4 6 4-6"/><circle class="ic-gold" cx="24" cy="30" r="1"/><circle class="ic-gold" cx="24" cy="35" r="1"/></g>'],
  [/robe|שמל/i, "dress", '<g class="ic-swing"><path d="M24 5a3 3 0 1 1 3 3l-3 2"/><path d="M19 12h10l-2 8 7 20H14l7-20z"/><path class="ic-gold" d="M21 20h6"/></g>'],
  [/tsitsit|ציצי/i, "tsitsit", '<path d="M10 10h28v18H10z"/><path class="ic-gold" d="M10 15h28M10 23h28"/><g class="ic-fringe"><path d="M13 28v10M17 28v12M31 28v12M35 28v10"/></g>'],
  [/couverture|שמיכ/i, "blanket", '<g class="ic-breathe"><rect x="8" y="12" width="32" height="24" rx="5"/><path d="M8 20h32"/><path class="ic-gold" d="M14 28h20"/></g>'],
  [/tapis|שטיח/i, "rug", '<g class="ic-wave"><rect x="11" y="10" width="26" height="28" rx="2"/><path class="ic-gold" d="M17 16h14v16H17z"/><path d="M14 38v4M19 38v4M24 38v4M29 38v4M34 38v4M14 6v4M19 6v4M24 6v4M29 6v4M34 6v4"/></g>'],
  [/lavage|כביס/i, "washer", '<rect x="9" y="6" width="30" height="36" rx="5"/><path d="M9 14h30"/><circle class="ic-gold" cx="15" cy="10" r="1.2"/><circle cx="24" cy="28" r="9"/><path class="ic-spin" d="M17 28c3-3 5 3 7 0s5 3 7 0"/>'],
  [/./, "spark", '<g class="ic-spin2"><path d="M24 8v8M24 32v8M8 24h8M32 24h8"/><path class="ic-gold" d="M24 18l2 6-2 6-2-6z"/></g><circle class="ic-gold ic-twinkle" cx="36" cy="12" r="1.6"/>'],
];
function svcIcon(p) {
  if (!state.shop || state.shop.kind !== "pressing") return "";
  const n = String((p && p.name) || ""), hit = SVC_IC.find(x => x[0].test(n));
  return hit ? `<span class="cg-ic ic-${hit[1]}" aria-hidden="true"><svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${hit[2]}</svg></span>` : "";
}

// Tailles d'un même menu (ex. McDonald's petit / moyen / grand) : des articles « Nom · שם [Grand · גדולה] » de la même rubrique.
// Une seule carte (« dès 49 ₪ »), la taille se choisit dans la fiche de l'article ; le panier garde la taille choisie
const SIZE_RX = /\s*\[([^\]]+)\]\s*$/;
const baseOf = p => String((p && p.name) || "").replace(SIZE_RX, "");
const sizeOf = p => ((String((p && p.name) || "").match(SIZE_RX) || [])[1] || "");
const sizesOf = p => (sizeOf(p) ? cgProducts().filter(x => x.category_id === p.category_id && sizeOf(x) && baseOf(x) === baseOf(p)) : [p]);
const pName = p => UI.bi(baseOf(p)) + (sizeOf(p) ? " · " + UI.bi(sizeOf(p)) : "");
const groupFirst = list => list.filter((p, i) => !sizeOf(p) || list.findIndex(x => sizeOf(x) && x.category_id === p.category_id && baseOf(x) === baseOf(p)) === i);
const groupQty = p => sizesOf(p).reduce((n, x) => n + (state.cart[x.id] || 0), 0);
const groupPrice = p => { const sz = sizesOf(p); return sz.length > 1 ? t("cgFrom", { price: UI.money(Math.min(...sz.map(x => Number(x.price)))) }) : UI.money(p.price); };
// Burger, menu, tortilla… : le client peut retirer des ingrédients (« sans oignons », « sans ketchup ») et écrire une demande.
// Gardé par article (state.cartMods), écrit en clair dans la commande (le patron le recopie au commerce)
const MODS = ["onion", "pickle", "ketchup", "mustard", "sauce", "lettuce", "tomato", "cheese"];
// « Sans … » seulement pour ce qui est vraiment dans l'article : les ingrédients écrits dans sa description
// (« sans cornichons » n'apparaît que s'il y a des cornichons). Restaurant casher (viande) : jamais de « sans fromage ».
const MOD_RX = {
  onion: /oignon|בצל/i, pickle: /cornichon|pickle|concombre mariné|חמוצ|מלפפון חמוץ/i, ketchup: /ketchup|קטשופ/i, mustard: /moutarde|חרדל/i,
  sauce: /sauce|aïoli|aioli|mayo|רוטב|איולי|מיונז/i, lettuce: /salade|laitue|iceberg|roquette|חסה|רוקט/i, tomato: /tomate|עגבני/i,
  cheese: /fromage|cheddar|cheese|גבינ|צ'דר|צ׳דר/i,
};
const shopMods = p => {
  const txt = String((p && p.description) || "").replace(/rondelles? d'oignons?|oignons? frits?|טבעות בצל/gi, "");
  const kosher = isKosher(state.shop) || /casher|cacher|כשר/i.test((state.shop && state.shop.name) || "");
  return MODS.filter(k => MOD_RX[k].test(txt) && !(k === "cheese" && kosher));
};
// Restaurant casher de viande : le « fromage » de la vitrine est un cheddar végétal (patron 24/11)
const kosherShop = () => isKosher(state.shop) || /casher|cacher|כשר/i.test((state.shop && state.shop.name) || "");
const modLbl = k => (k === "cheese" && kosherShop() ? t("mod_cheeseVeg") : t("mod_" + k));
const modsFor = p => /burger|royal|mac|chicken|cheese|steak|tortilla|wrap|sandwich|crunch|crispy|המבורגר|בורגר|טורטי|צ'יקן|רויאל|סנדוויץ/i.test(`${(p && p.name) || ""} ${(p && p.description) || ""}`);
// Menus McDonald's : le client choisit sa boisson (comprise dans le menu, sans supplément)
// Boissons avec supplément (Fuze Tea, jus d'orange) : un article caché du catalogue « Supplément boisson : … » est ajouté au panier
// avec la même quantité que le menu (le prix est donc compté par la base, comme les autres articles)
const MENU_DRINKS = [["coke", "Coca-Cola", "קוקה קולה"], ["zero", "Coca-Cola Zero", "קוקה קולה זירו"], ["sprite", "Sprite", "ספרייט"],
  ["fanta", "Fanta", "פאנטה"], ["grape", "Raisin", "ענבים"], ["soda", "Eau gazeuse", "סודה"], ["water", "Eau", "מים"],
  ["fuze", "Fuze Tea pêche", "פיוז טי אפרסק", true], ["orange", "Jus d'orange pressé", "תפוזים סחוט", true]];
// Menus tortilla McDonald's : le goût de chaque tortilla est à choisir (2 choix pour « 2 Tortillas »)
const TORT_FLAVORS = [["steak", "Chicken Steak", "צ'יקן סטייק"], ["crispy", "Crispy Chicken", "קריספי צ'יקן"], ["hot", "Crispy Chicken épicé 🌶", "קריספי צ'יקן חריף 🌶"]];
const isMcd = () => /^MCD/i.test((state.shop && state.shop.code) || "");
// Seulement les menus « Tortilla » et « 2 Tortillas » (pas les tortillas seules ni les formules, dont le goût est déjà dans le nom)
const flavorCount = p => (isMcd() && /^(2 )?Tortillas? · /.test((p && p.name) || "") ? (/^2\s/.test(p.name) ? 2 : 1) : 0);
const flavorName = (k, lang) => { const d = TORT_FLAVORS.find(x => x[0] === k); return d ? (lang === "fr" ? `${d[1]} (${d[2]})` : (I18N.lang === "he" ? d[2] : d[1])) : ""; };
// Menus avec frites : frites (comprises) ou potato géant (+9 ₪), et « en plus » : mini chou-fleur (+15 ₪), rondelles d'oignon (+14 ₪)
const MENU_SIDES = [["fries", "Frites", "צ'יפס"], ["potato", "Potato géant", "פוטטו ענק", true]];
const MENU_EXTRAS = [["cauli", "Mini chou-fleur", "מיני כרובית", true], ["rings", "Rondelles d'oignon", "טבעות בצל", true]];
const optName = (list, k, lang) => { const d = list.find(x => x[0] === k); return d ? (lang === "fr" ? `${d[1]} (${d[2]})` : (I18N.lang === "he" ? d[2] : d[1])) : ""; };
const isAddon = p => /^Supplément (boisson|menu)/i.test((p && p.name) || "");
const cgShown = () => cgProducts().filter(p => !isAddon(p));
const addonOf = (list, k) => { const d = list.find(x => x[0] === k); return d && d[3] ? cgProducts().find(p => isAddon(p) && p.name.includes(d[1])) || null : null; };
const drinkAddon = k => addonOf(MENU_DRINKS, k);
const menuDrinks = () => MENU_DRINKS.filter(d => !d[3] || drinkAddon(d[0]));
const menuSides = () => MENU_SIDES.filter(d => !d[3] || addonOf(MENU_SIDES, d[0]));
const menuExtras = () => MENU_EXTRAS.filter(d => addonOf(MENU_EXTRAS, d[0]));
// Les suppléments choisis pour un article (boisson, accompagnement, en plus)
const modAddons = m => [m && m.drink && drinkAddon(m.drink), m && m.side && addonOf(MENU_SIDES, m.side), ...((m && m.extras) || []).map(k => addonOf(MENU_EXTRAS, k))].filter(Boolean);
function syncAddons() {
  const addons = cgProducts().filter(isAddon);
  if (!addons.length) return;
  const want = {};
  for (const [id, q] of Object.entries(state.cart || {})) {
    if (!(q > 0) || addons.some(a => a.id === id)) continue;
    for (const a of modAddons((state.cartMods || {})[id])) want[a.id] = (want[a.id] || 0) + q;
  }
  for (const a of addons) { if (want[a.id]) state.cart[a.id] = want[a.id]; else delete state.cart[a.id]; }
}
// Un vrai menu (boisson comprise) : pas les produits seuls (« sans frites ni boisson »), ni les suppléments
const needsDrink = p => isMcd() && !isAddon(p) && !/ni boisson|sans boisson/i.test((p && p.description) || "") && /boisson|Menu enfant/i.test(`${(p && p.name) || ""} ${(p && p.description) || ""}`);
const needsSide = p => isMcd() && !isAddon(p) && /frites et boisson/i.test((p && p.description) || "");
const drinkName = (k, lang) => { const d = MENU_DRINKS.find(x => x[0] === k); return d ? (lang === "fr" ? `${d[1]} (${d[2]})` : (I18N.lang === "he" ? d[2] : d[1])) : ""; };
// Choix proposés par une boutique (patron, 15/11 : Golda, parfums de glace) : plusieurs au choix + « autre parfum » écrit
const SHOP_CHOICES = {
  GOLDAKIKAR: { re: /glace|גלידה|gift|גיפט|יום הולדת/i, not: /yaourt|יוגורט/i, max: 5, emo: "🍨", list: [
    ["tiramisu", "Tiramisu", "טירמיסו"], ["kadaif", "Chocolat, kadaïf et crème pistache", "שוקולד עם קדאיף וקרם פיסטוק"],
    ["cafe", "Café light", "קפה לייט"], ["bday", "Anniversaire", "עוגת יום הולדת"], ["bretzel", "Bretzel salé et chocolat blanc", "בייגלה מלוח ושוקולד לבן"]] }
};
const choicesOf = code => SHOP_CHOICES[String(code || "").toUpperCase()] || null;
const choicesFor = p => { const c = choicesOf(state.shop && state.shop.code), txt = `${(p && p.name) || ""} ${(p && p.description) || ""}`;
  return c && c.re.test(txt) && !(c.not && c.not.test(txt)) ? c : null; };
const choiceName = (c, k, lang) => { const d = c && c.list.find(x => x[0] === k); return d ? ((lang || I18N.lang) === "he" ? d[2] : d[1]) : k; };
const modText = (id, lang) => {
  const m = (state.cartMods || {})[id];
  if (!m) return "";
  // Dans la commande (lue par le patron), toujours en français ; à l'écran, dans la langue du client
  const fr = { onion: "oignons", pickle: "cornichons", ketchup: "ketchup", mustard: "moutarde", sauce: "sauce", lettuce: "salade", tomato: "tomate", cheese: "fromage", crispy: "crispy", butter: "beurre parvé", cheeseParve: "fromage parvé", mayo: "mayo", dried: "tomates séchées", egg: "œuf", cucumber: "concombre" };
  const lab = k => (lang === "fr" ? "sans " + (k === "cheese" && kosherShop() ? "cheddar végétal" : fr[k]) : t("modNo") + " " + modLbl(k));
  const drink = m.drink ? (lang === "fr" ? "boisson : " : t("drinkLbl") + " : ") + drinkName(m.drink, lang) : "";
  const fl = (m.flavors || []).filter(Boolean);
  const flavor = fl.length ? (lang === "fr" ? "goût : " : t("flavorLbl") + " : ") + fl.map(k => flavorName(k, lang)).join(" + ") : "";
  const side = m.side && m.side !== "fries" ? (lang === "fr" ? "accompagnement : " : t("sideLbl") + " : ") + optName(MENU_SIDES, m.side, lang) : "";
  const extras = (m.extras || []).length ? (lang === "fr" ? "en plus : " : t("extraLbl") + " : ") + m.extras.map(k => optName(MENU_EXTRAS, k, lang)).join(", ") : "";
  const chs = m.ch && (m.ch.keys || []).length ? (lang === "fr" ? "parfums : " : t("chLbl") + " : ") + m.ch.keys.map(k => choiceName(choicesOf(m.ch.code), k, lang === "fr" ? "fr" : I18N.lang)).join(", ") : "";
  return [chs, flavor, drink, side, extras, ...(m.off || []).map(lab), m.note ? "« " + m.note + " »" : ""].filter(Boolean).join(", ");
};
// Taille proposée en ouvrant la fiche : celle déjà au panier, sinon la moyenne / normale, sinon la première
function sizeDefault(p) {
  const sz = sizesOf(p);
  return sz.find(x => state.cart[x.id]) || sz.find(x => /moyen|normal|regular|רגיל|בינוני/i.test(sizeOf(x))) || sz[0] || p;
}
const cartLines = () => { syncAddons(); return cgProducts().filter(p => p.available && state.cart[p.id] > 0).map(p => ({ p, qty: state.cart[p.id] })); };
const cartCount = () => cartLines().filter(l => !isAddon(l.p)).reduce((s, l) => s + l.qty, 0);
const cartTotal = () => cartLines().reduce((s, l) => s + Number(l.p.price) * l.qty, 0);
const shopDropOn = () => !!(state.shop && state.shop.pro && state.pick.to && state.pick.to.shopId === state.shop.id);
const catalogOn = () => (proShopOn() || shopDropOn()) && cgProducts().length > 0;
async function loadCatalogFor(shop) {
  const seq = shopSeq;
  state.catalog = null; state.cart = {};
  renderCatalog();   // l'ancien menu disparaît tout de suite (jamais les plats d'un autre commerce)
  if (!shop || !shop.pro) return;
  // Réseau du téléphone qui coupe : on réessaie (3 fois, de plus en plus espacé) au lieu de laisser le commerce sans menu
  let cat = null;
  state.catLoading = shop.code; renderCatalog();
  for (let i = 0; i < 3 && !cat; i++) {
    if (i) await new Promise(r => setTimeout(r, 1200 * i));
    if (seq !== shopSeq) return;
    try { cat = await Store.shopCatalog(shop.code); } catch (e) { cat = null; }
  }
  if (state.catLoading === shop.code) state.catLoading = null;
  // Le client a touché un autre commerce entre-temps : ce menu-là n'est plus le bon
  if (seq !== shopSeq || !state.shop || state.shop.code !== shop.code) return;
  state.catalog = cat;
  multiRestore(shop.code);
  renderCatalog();
  renderQuote();
  if (state.boss) bossMapLoad(shop.code);
  vtLoad(shop.code, seq);
}

// ===== Vitrine « menu éclaté » d'un restaurant (patron, 24/11) =====================================================
// Ses plats vedettes détourés au centre, leurs ingrédients qui s'envolent autour, une couleur par plat, les couleurs de l'enseigne.
// Le client touche un ingrédient pour l'enlever (« sans oignons » → même note que la fiche produit) ou ajoute une sauce (un vrai
// produit du catalogue, prix compris). Mise en scène dans la base (shop_vitrine) ; noms, prix, descriptions = le catalogue.
// Pleine couleur (patron 24/11) : la page d'un commerce prend la couleur de son enseigne sur tout l'écran (réglée dans sa vitrine,
// sinon une couleur par type de commerce) ; le texte passe en blanc ou en foncé selon la couleur
const D6_KIND_COLOR = { restaurant: "#FF5D73", epicerie: "#1E9BF0", supermarche: "#1E9BF0", pharmacie: "#7ED9A6", boulangerie: "#FFE14A", fleurs: "#FF8FB1", cafe: "#8E6CEF" };
// Le haut de page d'un commerce, version pleine couleur : grand nom, accroche, bulles (ouvert, livraison), la photo qui flotte,
// boutons pilules (infos, WhatsApp, horaire choisi) — mêmes actions qu'avant (data-sh-info, data-sl-goto)
const D6_SCOOT = `<svg class="bi" viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="17" r="2.4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18" cy="17" r="2.4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8.4 17h6.8l2.6-6h-3.6l-1.8-4H9.5M14.2 11H8.2L6 14.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function d6HeroHtml(s, logo, cover) {
  const st = UI.openState(s.hours), wa = shopWa(s), he = I18N.lang === "he";
  const dish = typeof vt !== "undefined" && vt && vt.cfg && vt.code === s.code && vt.cfg.dishes && vt.cfg.dishes[0] ? vt.cfg.dishes[0].img : "";
  const bpic = typeof vt !== "undefined" && vt && vt.all && vt.code === s.code && vt.all.brand && vt.all.brand.pic ? vt.all.brand.pic : "";
  // plat vedette détouré : celui de la vitrine, sinon brand.pic (cfg sans vitrine) ; à défaut la photo de couverture
  const cut = dish || bpic, pic = cut || cover || "";
  // Identité du commerce en haut de sa page (patron 24/11, Rendez-Vous) : son logo, ses couleurs, sa phrase (cfg.brand de sa vitrine)
  const brand = typeof vt !== "undefined" && vt && vt.all && vt.code === s.code ? vt.all.brand : null;
  const at = (() => { try { return val("urgency") === "programmee" && (state.shopSched || form.classList.contains("no-now")) && pickupDate(); } catch (e) { return null; } })();
  return `<div class="d6h${brand ? " d6h-brand" : ""}"${brand ? ` style="${brand.accent ? `--brand-ac:${UI.esc(brand.accent)};` : ""}${brand.font ? `--brand-font:'${UI.esc(brand.font)}';` : ""}${brand.fontHe ? `--brand-font-he:'${UI.esc(brand.fontHe)}';` : ""}${brand.fontLine ? `--brand-font-line:'${UI.esc(brand.fontLine)}';` : ""}"` : ""}>
    <div class="d6h-bubs">${st ? `<span class="d6h-b ${st.open ? "on" : "off"}"><i></i>${UI.esc(openLabel(st))}</span>` : ""}<span class="d6h-b w">${D6_SCOOT}${UI.esc(s.shop_pays ? t("scGift") : t("proDelivery", { price: money(addonOn() ? state.addon.price : proPrice(s)) }))}</span>${isKosher(s) ? `<span class="d6h-b k">${KOSHER_STAR}${UI.esc(he ? "כשר" : "Casher")}</span>` : ""}</div>
    ${brand && brand.logo !== false && (brand.logo || logo) ? `<img class="d6h-blogo${brand.logo ? "" : " auto"}${brand.logoShape === "wide" ? " wide" : ""}" src="${UI.esc(brand.logo || logo)}" alt=""${brand.logoBg ? ` style="background:${UI.esc(brand.logoBg)}"` : ""} />` : ""}
    ${(() => { const nm = (brand && brand.name && (brand.name[he ? "he" : "fr"] || brand.name.fr)) || (D4_NAMES[s.code] || [])[he ? 1 : 0] || UI.bi(s.name); return `<h1 class="d6h-name${Math.max(...nm.split(/\s+/).map(w => w.length)) > 6 ? " long" : ""}">${UI.esc(nm)}</h1>`; })()}
    ${brand && brand.line ? `<p class="d6h-bline">${String(brand.line[he ? "he" : "fr"] || brand.line.fr || "").split(/\s*·\s*/).map((w, i, a) => `<span>${UI.esc(w)}${i < a.length - 1 ? " ·" : ""}</span>`).join(" ")}</p>` : `<p class="d6h-tag">${UI.esc(UI.shopText(s, "tagline") || (t("shKinds") || {})[s.kind] || "")}</p>`}
    ${pic ? `${cut ? `<i class="d6-halo h" aria-hidden="true"></i><i class="d6-ground h" aria-hidden="true"></i>${s.kind === "restaurant" && !(brand && brand.steam === false) ? `<i class="d6-steam" aria-hidden="true"><b></b><b></b><b></b></i>` : ""}` : ""}<img class="d6h-pic${cut ? " cut" : ""}" src="${UI.esc(pic)}" alt="" />` : logo && !brand ? `<img class="d6h-logo" src="${UI.esc(logo)}" alt="" />` : ""}
    <div class="d6h-acts">${listFirst() ? `<button type="button" class="d6h-a when" data-go-list>${UI.esc(t("glBtn"))}</button>` : ""}<button type="button" class="d6h-a" data-sh-info="1">${UI.esc(t("shInfoBtn2"))}</button>${wa ? `<a class="d6h-a wa" href="https://wa.me/${UI.esc(wa)}?text=${encodeURIComponent(t("shWaHello", { name: UI.bi(s.name) }))}" target="_blank" rel="noopener">WhatsApp</a>` : ""}${at ? `<button type="button" class="d6h-a when" data-sl-goto>${UI.esc(vitWhenLong(at))} · ${UI.esc(t("slChange"))}</button>` : ""}</div>
  </div>${shopSheet(s)}`;
}
function d6ShopColor() {
  if (!document.documentElement.classList.contains("d5")) return;
  const s = state.shop, cfg = typeof vt !== "undefined" && vt && vt.all && vt.code === (s && s.code) ? vt.all : null;
  // couleur de l'enseigne : celle réglée dans sa vitrine, sinon lue dans son logo (d6LogoColor), sinon une couleur par type
  if (s && !(cfg && cfg.colors && cfg.colors.page) && s.logo) d6LogoColor(s.code, UI.safeImg(s.logo));
  const c = (cfg && cfg.colors && cfg.colors.page) || (s && D6_LOGO_COLOR[s.code]) || (s && D6_KIND_COLOR[s.kind]) || "#1E9BF0";
  const rgb = c.replace("#", "").match(/../g).map(x => parseInt(x, 16)), lum = (.299 * rgb[0] + .587 * rgb[1] + .114 * rgb[2]) / 255;
  document.body.style.setProperty("--shop", c); document.body.style.setProperty("--shop-ink", lum > .62 ? "#3A1E0E" : "#FFFFFF");
  // (patron 24/11 : la couleur du magasin restait en haut de l'accueil) seulement sur la page du magasin et sa commande
  document.body.classList.toggle("d6-shop", !!s && (document.body.dataset.view || "order") === "order");
  // cartes ivoire et or pour une enseigne chic (Edmar : cfg.brand.style = "lux")
  document.body.classList.toggle("d6-lux", !!(cfg && cfg.brand && cfg.brand.style === "lux"));
}
// La couleur principale d'un logo (patron 24/11 : « faire ça pour toutes les boutiques ») : le logo réduit à 40 × 40, on garde
// la teinte la plus présente parmi les pixels bien colorés (ni blancs, ni noirs, ni gris) ; logo noir et blanc → rien
const D6_LOGO_COLOR = {};
function d6LogoColor(code, src) {
  if (!src || D6_LOGO_COLOR[code] !== undefined) return;
  D6_LOGO_COLOR[code] = "";
  const img = new Image();
  img.onload = () => {
    try {
      const n = 40, cv = document.createElement("canvas"); cv.width = cv.height = n;
      const g = cv.getContext("2d"); g.drawImage(img, 0, 0, n, n);
      const d = g.getImageData(0, 0, n, n).data, bins = {};
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 200) continue;
        const r = d[i], gg = d[i + 1], b = d[i + 2], mx = Math.max(r, gg, b), mn = Math.min(r, gg, b), l = (mx + mn) / 2;
        if (mx - mn < 60 || l > 235 || l < 30) continue;
        const k = [r, gg, b].map(v => v >> 5).join(",");
        (bins[k] = bins[k] || { n: 0, r: 0, g: 0, b: 0 }).n++; bins[k].r += r; bins[k].g += gg; bins[k].b += b;
      }
      const top = Object.values(bins).sort((a, z) => z.n - a.n)[0];
      if (!top || top.n < 12) return;
      const hx = v => Math.round(v / top.n).toString(16).padStart(2, "0");
      D6_LOGO_COLOR[code] = "#" + hx(top.r) + hx(top.g) + hx(top.b);
      if (state.shop && state.shop.code === code) d6ShopColor();
    } catch (e) { /* logo d'un autre domaine : couleur par type */ }
  };
  if (/^https:/.test(src)) img.crossOrigin = "anonymous";
  img.src = src;
}
var vt = { cfg: null, all: null, code: "", cur: 0, off: {}, add: {}, auto: true, timer: 0 };
async function vtLoad(code, seq) {
  vt.cfg = null; vt.all = null; vt.code = code; vt.cur = 0; vt.off = {}; vt.add = {}; vt.auto = true; vtRender();
  let cfg = null;
  try { cfg = await Store.shopVitrine(code); } catch (e) { cfg = null; }
  if (seq !== shopSeq || !state.shop || state.shop.code !== code || !cfg) return;
  const prods = cgProducts();
  cfg.dishes = (Array.isArray(cfg.dishes) ? cfg.dishes : []).filter(d => prods.some(p => p.id === d.product && p.available !== false));
  // sans plat vedette mais avec son identité (cfg.brand / cfg.colors) : le haut de page à ses couleurs, pas de vitrine
  if (!cfg.dishes.length && !cfg.brand && !cfg.colors) return;
  if (!document.getElementById("vtFonts")) { const l = document.createElement("link"); l.id = "vtFonts"; l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?family=Karantina:wght@700&family=Caveat:wght@700&display=swap"; document.head.appendChild(l); }
  // police du commerce (cfg.brand.fonts : familles Google Fonts, ex. « Outfit:wght@600;700 »)
  if (cfg.brand && Array.isArray(cfg.brand.fonts) && cfg.brand.fonts.length && !document.getElementById("brandFonts-" + code)) {
    const l = document.createElement("link"); l.id = "brandFonts-" + code; l.rel = "stylesheet";
    l.href = "https://fonts.googleapis.com/css2?" + cfg.brand.fonts.map(f => "family=" + encodeURIComponent(f).replace(/%3A/g, ":").replace(/%40/g, "@").replace(/%3B/g, ";")).join("&") + "&display=swap";
    document.head.appendChild(l); }
  vt.all = cfg; vtApplySide(); d6ShopColor();
  try { const h = $("#shopHero"); if (h && document.documentElement.classList.contains("d5") && state.shop) { const html = d6HeroHtml(state.shop, UI.safeImg(state.shop.logo), UI.safeImg(state.shop.cover)); h.innerHTML = html; h.dataset.html = html; } } catch (e) { /* le haut reste */ }
}
const vtProd = id => cgProducts().find(p => p.id === id);
// Côté Bassari / Halavi choisi (Rendez-Vous) : la vitrine ne montre que les plats de ce côté (cfg.dishes[].side = "b" | "h")
function vtApplySide() {
  if (!vt.all || !vt.all.dishes.length) return;
  const side = ((state.ksSide || {})[vt.code]) || "", list = vt.all.dishes.filter(d => !side || !d.side || d.side === side);
  vt.cfg = Object.assign({}, vt.all, { dishes: list.length ? list : vt.all.dishes }); vt.cur = 0; vtRender(true);
  try { ksRender(); } catch (e) { /* choix Bassari / Halavi */ }
}
// (patron 24/11 : « le Royal du Smash It devait avoir la sélection ») un plat qui a sa vitrine « menu éclaté » s'ouvre
// dans la vitrine (ingrédients détourés à enlever, sauces à ajouter) au lieu de l'ancienne fiche
function vtOpenFor(id) {
  const box = $("#vitrineBox"), shop = state.shop;
  if (!vt.cfg || !shop || vt.code !== shop.code || !box || box.classList.contains("hidden")) return false;
  const p = cgProducts().find(x => x.id === id), base = p && sizesOf(p)[0];
  const i = vt.cfg.dishes.findIndex(d => d.product === id || (base && d.product === base.id));
  if (i < 0) return false;
  vt.auto = false; clearInterval(vt.timer); vtDish(i);
  const st = box.querySelector(".vt-top") || box;
  const bars = [...document.querySelectorAll(".topbar, .view-bar")].filter(x => getComputedStyle(x).position !== "static").reduce((n, x) => Math.max(n, x.getBoundingClientRect().bottom), 0);
  const top = st.getBoundingClientRect().top + window.scrollY - bars - 8;
  window.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
  UI.track("vt_from_list", { shop_code: shop.code });
  return true;
}
function vtTorn(seed) { let d = "M0 0 L390 0 L390 10 ", x = 390, r = seed; while (x > 0) { r = (r * 9301 + 49297) % 233280; x -= 6 + (r / 233280) * 12; d += `L${Math.max(0, x).toFixed(1)} ${(6 + (r / 233280) * 14).toFixed(1)} `; } return d + "L0 10 Z"; }
function vtRender(full) {
  const box = $("#vitrineBox"); if (!box || typeof vt === "undefined" || !vt) return;
  const on = !!vt.cfg && catalogOn() && !state.cgQ && !bossEditOn();
  box.classList.toggle("hidden", !on);
  clearInterval(vt.timer);
  if (!on) { if (!vt.cfg) box.innerHTML = ""; return; }
  if (full || !box.firstChild) {
    const c = vt.cfg.colors || {}, words = ((vt.cfg.words || {})[I18N.lang] || (vt.cfg.words || {}).fr || []);
    box.style.setProperty("--vt-dark", c.dark || "#16100C");
    const w = words.map(x => `<span>${UI.esc(x)}</span>`).join("");
    box.innerHTML = `${words.length ? `<div class="vt-band"><div class="vt-row">${w.repeat(4)}</div></div>` : ""}
      <div class="vt-top"><div class="vt-chips">${vt.cfg.dishes.map((d, i) => { const p = vtProd(d.product);
        return `<button type="button" class="vt-chip" data-vt-dish="${i}"><img src="${UI.esc(d.img)}" alt="" /><span>${UI.esc(UI.bi(p.name))}<small dir="ltr">${UI.esc(money(p.price))}</small></span></button>`; }).join("")}</div></div>
      <div class="vt-stage"><svg class="vt-torn" viewBox="0 0 390 22" preserveAspectRatio="none"><path d="${vtTorn(7)}" /></svg>
        <div class="vt-plate" id="vtPlate"><div class="vt-wm">${UI.esc(UI.bi(state.shop.name))}</div></div>
        <div class="vt-picks" id="vtPicks"></div>
        <div class="vt-info"><b class="vt-n" id="vtN"></b><p class="vt-d" id="vtD"></p><button type="button" class="vt-add" id="vtAdd" data-vt-add></button></div></div>`;
    vtDish(vt.cur, true);
    const io = new IntersectionObserver(es => es.forEach(e => { clearInterval(vt.timer); if (e.isIntersecting && vt.auto) vt.timer = setInterval(() => { if (vt.auto && vt.cfg) vtDish((vt.cur + 1) % vt.cfg.dishes.length); }, 3600); }), { threshold: .45 });
    io.observe(box.querySelector(".vt-stage"));
  }
}
function vtDish(i, instant) {
  const d = vt.cfg && vt.cfg.dishes[i], plate = $("#vtPlate"); if (!d || !plate) return;
  const rtl = I18N.lang === "he", p = vtProd(d.product); vt.cur = i;
  document.querySelectorAll("#vitrineBox .vt-chip").forEach((c, k) => c.classList.toggle("on", k === i));
  const on = document.querySelector(`#vitrineBox .vt-chip[data-vt-dish="${i}"]`), row = on && on.parentElement;
  // (pas scrollIntoView : il fait aussi glisser la vitrine elle-même de côté, surtout en hébreu)
  if (on && row && !instant) row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
  $("#vitrineBox .vt-stage").style.background = d.bg || "#FFE14A";
  const old = plate.querySelectorAll(".vt-dish, .vt-ing, .vt-tag");
  old.forEach(e => e.classList.add(e.classList.contains("vt-dish") ? "out" : "gone"));
  setTimeout(() => old.forEach(e => e.remove()), instant ? 0 : 320);
  const build = () => {
    const cx = plate.clientWidth / 2 || 190, cy = (plate.clientHeight || 350) / 2 - 5, off = vt.off[d.product] || [], add = vt.add[d.product] || [];
    // (patron 24/11 : « la nourriture autour qui dépasse ») tout le plat rétrécit pour que chaque ingrédient reste dans l'écran
    const ext = Math.max(1, ...(d.ing || []).map(g => Math.abs(g.x) + g.w / 2)), sc = Math.min(1, (cx - 6) / ext);
    const im = new Image(); im.className = "vt-dish out"; im.src = d.img; im.alt = UI.bi(p.name); im.style.width = Math.round((d.w || 220) * sc) + "px"; plate.appendChild(im);
    (d.ing || []).map(g => Object.assign({}, g, { x: g.x * sc, y: g.y * sc, w: Math.round(g.w * sc) })).forEach((g, k) => {
      const tap = g.off || g.add, el = document.createElement(tap ? "button" : "span"), xx = rtl ? -g.x : g.x;
      el.className = "vt-ing gone" + (g.y < -20 ? " up" : "") + (g.front ? " f" : "") + (tap ? " tap" : "") + ((g.off && off.includes(g.off)) ? " x" : "") + ((g.add && add.includes(g.add)) ? " plus" : "");
      if (tap) { el.type = "button"; if (g.off) el.dataset.vtOff = g.off; else el.dataset.vtPlus = g.add;
        el.setAttribute("aria-label", g.off ? `${t("modNo")} ${modLbl(g.off)}` : UI.bi((vtProd(g.add) || {}).name || "")); }
      el.style.cssText = `width:${g.w}px;left:${cx + xx - g.w / 2}px;top:${cy + g.y - g.w / 2}px;--fx:${-xx}px;--fy:${-g.y}px;--r:${g.r || 0}deg`;
      el.innerHTML = `<img src="${UI.esc(g.img)}" alt="" />${tap ? `<i>${g.off ? "−" : "+"}</i>` : ""}${vtIngLbl(g) ? `<b class="vt-lbl">${UI.esc(vtIngLbl(g))}</b>` : ""}`;
      plate.appendChild(el); setTimeout(() => el.classList.remove("gone"), 110 + k * 55);
    });
    const tg = (d.tags || {})[I18N.lang] || (d.tags || {}).fr || [];
    tg.slice(0, 2).forEach((txt, k) => { const s = document.createElement("span"); s.className = "vt-tag gone" + (k ? " w" : ""); s.textContent = txt;
      s.style.cssText = k ? `top:${cy + 134}px;${rtl ? "left" : "right"}:${cx - 128}px` : `top:${cy - 126}px;${rtl ? "right" : "left"}:${cx - 44}px`; plate.appendChild(s); setTimeout(() => s.classList.remove("gone"), 420); });
    requestAnimationFrame(() => requestAnimationFrame(() => im.classList.remove("out")));
    // noms des ingrédients au bord : on les ramène dans l'écran une fois les ingrédients posés
    setTimeout(() => { const P = plate.getBoundingClientRect(); plate.querySelectorAll(".vt-lbl").forEach(l => { l.style.marginLeft = "";
      const r = l.getBoundingClientRect(), d = r.left < P.left + 4 ? P.left + 4 - r.left : r.right > P.right - 4 ? P.right - 4 - r.right : 0;
      if (d) l.style.marginLeft = Math.round(d) + "px"; }); }, 1000);
    $("#vtN").textContent = UI.bi(p.name); $("#vtD").textContent = UI.bi(p.description || "");
    vtPicks();
  };
  instant ? build() : setTimeout(build, 260);
}
// (patron 24/11 : « que ça soit logique avec le sandwich ») chaque ingrédient porte son nom : celui du « sans … » s'il s'enlève,
// la sauce vendue à part, sinon le nom de sa photo (img/<boutique>/<ingrédient>.webp) ; cfg.ing[].lbl {fr, he} pour un autre nom
const VT_ING = { poulet: ["Poulet", "עוף"], saumon: ["Saumon", "סלמון"], charcuterie: ["Jambon de veau", "נקניק עגל"], mozzarella: ["Burrata", "בוראטה"],
  huile: ["Huile d'olive", "שמן זית"], steak: ["Steak", "קציצה"], pain: ["Pain brioché", "לחמניית בריוש"], oignon: ["Oignon", "בצל"], thon: ["Thon", "טונה"], boeuf: ["Bœuf", "בקר"] };
function vtIngLbl(g) {
  const he = I18N.lang === "he";
  if (g.lbl) return g.lbl[he ? "he" : "fr"] || g.lbl.fr || "";
  if (g.off) { const l = modLbl(g.off); return l.charAt(0).toUpperCase() + l.slice(1); }
  if (g.add) { const pr = vtProd(g.add); return pr ? UI.bi(pr.name) : ""; }
  const k = String(g.img || "").split("/").pop().replace(/\.\w+$/, ""), v = VT_ING[k];
  return v ? v[he ? 1 : 0] : "";
}
function vtPicks() {
  const d = vt.cfg.dishes[vt.cur], p = vtProd(d.product), off = vt.off[d.product] || [], add = vt.add[d.product] || [];
  const adds = add.map(vtProd).filter(Boolean), total = Number(p.price) + adds.reduce((s, x) => s + Number(x.price), 0);
  const hasTap = (d.ing || []).some(g => g.off || g.add);
  $("#vtPicks").innerHTML = (off.length || adds.length) ? off.map(k => `<span>${UI.esc(t("modNo"))} ${UI.esc(modLbl(k))}</span>`).join("") + adds.map(x => `<span class="plus">+ ${UI.esc(UI.bi(x.name))}</span>`).join("")
    : hasTap ? `<em>${UI.esc(t("vtHint"))}</em>` : "";
  $("#vtAdd").innerHTML = `${UI.esc(t("vtAdd"))} <b dir="ltr">${UI.esc(money(total))}</b>`;
}
function vtTapIng(el) {
  const d = vt.cfg.dishes[vt.cur]; vt.auto = false; clearInterval(vt.timer);
  if (el.dataset.vtOff) { const k = el.dataset.vtOff, a = vt.off[d.product] = vt.off[d.product] || [];
    if (a.includes(k)) a.splice(a.indexOf(k), 1); else a.push(k); el.classList.toggle("x", a.includes(k)); }
  else { const id = el.dataset.vtPlus, a = vt.add[d.product] = vt.add[d.product] || [];
    if (a.includes(id)) a.splice(a.indexOf(id), 1); else a.push(id); el.classList.toggle("plus", a.includes(id)); }
  vtPicks();
}
function vtAddToCart() {
  const d = vt.cfg.dishes[vt.cur], p = vtProd(d.product), off = (vt.off[d.product] || []).slice(), add = vt.add[d.product] || [];
  if (!p) return;
  if (sizesOf(p).length > 1 || needsDrink(p) || flavorCount(p) || needsSide(p)) return itOpen(p.id);
  state.cart[p.id] = Math.min(50, (state.cart[p.id] || 0) + 1); hopCartFix(p.id);
  state.cartMods = state.cartMods || {};
  if (off.length) state.cartMods[p.id] = Object.assign({ off: [], note: "", drink: "", flavors: [], side: "", extras: [] }, state.cartMods[p.id] || {}, { off });
  add.forEach(id => { if (vtProd(id)) state.cart[id] = Math.min(50, (state.cart[id] || 0) + 1); });
  renderCatalog(); renderQuote(); saveDraft(); cartPersist();
  toastCart(t("vtAdded", { name: UI.bi(p.name) }));
  vt.off[d.product] = []; vt.add[d.product] = []; vtDish(vt.cur, true);
}
document.addEventListener("click", e => {
  if (!e.target.closest || !e.target.closest("#vitrineBox")) return;
  const ch = e.target.closest("[data-vt-dish]"); if (ch) { vt.auto = false; clearInterval(vt.timer); return vtDish(+ch.dataset.vtDish); }
  const ing = e.target.closest(".vt-ing.tap"); if (ing) return vtTapIng(ing);
  if (e.target.closest("[data-vt-add]")) return vtAddToCart();
});
(() => { let sx = 0; document.addEventListener("touchstart", e => { if (e.target.closest && e.target.closest("#vtPlate")) sx = e.touches[0].clientX; else sx = 0; }, { passive: true });
  document.addEventListener("touchend", e => { if (!sx || !vt.cfg) return; const dx = e.changedTouches[0].clientX - sx; sx = 0; if (Math.abs(dx) < 50) return; vt.auto = false; clearInterval(vt.timer);
    const dir = (dx < 0) !== (I18N.lang === "he") ? 1 : -1; vtDish((vt.cur + dir + vt.cfg.dishes.length) % vt.cfg.dishes.length); }, { passive: true }); })();

// ===== Design 5 « affiche de quartier » (patron, 24/11) : l'affiche du haut de l'accueil et le ticket qui défile =====
// (le reste du style est dans d5.css ; ici seulement ce qui n'existait pas dans la page : surtitre, grand titre, Hoppy, repères)
// Ordre choisi par le patron dans son panneau (shops.rank : magasins 1, 2, 3… ; restos 501, 502…) ; sans rang : après
// (patron 26/11 : « comment je choisis l'ordre ? » → réglage « Ordre des magasins » / « Ordre des restos »)
const shopRank = x => (x && x.rank != null && x.rank !== "" && isFinite(Number(x.rank)) ? Number(x.rank) : 1e6);
const byShopRank = l => l.map((x, k) => [x, k]).sort((a, b) => (shopRank(a[0]) - shopRank(b[0])) || (a[1] - b[1])).map(p => p[0]);
const d6RestoList = () => byShopRank((state.showcase || []).filter(x => /restaurant|resto|food|cafe/i.test(x.kind || "") && !x.paused)).slice(0, 10);
const D6_CARD = ["#1E9BF0", "#0B4A6F", "#FF5D73", "#13A88A", "#7C5CE0"];
// Prix de départ d'une carte : boutique HOP! = le prix de sa page (zone industrielle : 35 ₪, patron 26/11 « 35 partout »)
const d6From = x => isHopShop(x) ? proPrice(x) : CONFIG.pricing.fixedFromHome[CONFIG.homeCity];
// (patron 26/11 : « rajoute une pancarte course libre ») la dernière carte : n'importe quel magasin, on y va pour vous
const d6FreeCard = () => `<button type="button" class="d6-rc d6-free" data-d4m-free style="--rc:#0F1F3D"><span class="d6-rp"><img src="img/hoppy-vit.webp" alt="" loading="lazy" /></span><span class="d6-st2">${UI.esc(t("d3Course"))}</span><b>${UI.esc(t("d6FreeT"))}</b><small>${UI.esc(t("d6FreeS", { price: money(CONFIG.pricing.fixedFromHome[CONFIG.homeCity]) }))}</small></button>`;
const d6RestoCards = (list, tag) => list.map((x, k) => { const tg = typeof tag === "function" ? tag(x) : tag; const pic = UI.safeImg(x.cover) || UI.safeImg(x.logo), st = shopState(x), open = !x.paused && (!st || st.open);
  return `<button type="button" class="d6-rc" data-d4-pro="${UI.esc(x.code)}" style="--rc:${D6_CARD[k % D6_CARD.length]}"><span class="d6-rp"${pic ? ` style="background-image:url('${pic}')"` : ""}></span>${tg ? `<span class="d6-st2">${UI.esc(tg)}</span>` : ""}<b>${UI.esc(d4Nm(x))}</b><small>${UI.esc(open ? (I18N.lang === "he" ? `פתוח · החל מ־${d6From(x)} ₪` : `Ouvert · dès ${d6From(x)} ₪`) : (I18N.lang === "he" ? "סגור · אפשר לתזמן" : "Fermé · à programmer"))}</small></button>`; }).join("");
// (patron 26/11 : « montre-leur qu'il y a bien Max Stock ») pastille « Nouveau » (sa place : n° 2 dans l'ordre du patron)
const D6_NEW = ["HOPMAXSTOCK"];
// (l'ordre est maintenant celui du patron ; D6_NEW ne sert plus qu'à la pastille « Nouveau »)
const d6ShopList = () => byShopRank((state.showcase || []).filter(x => !/restaurant|resto|food|cafe/i.test(x.kind || "") && !x.paused)).slice(0, 12);
const d6NewTag = x => D6_NEW.includes(x.code) ? (I18N.lang === "he" ? "חדש" : "Nouveau") : "";
// (patron 26/11 : « je les préférais au milieu, qu'ils comprennent qu'il y a un avant et un après ») la 2e carte centrée au départ
// (28/11, point du jour) Une commande commencée chez un magasin et pas envoyée : à la réouverture, l'accueil la rappelle
// tout en haut (« Votre panier chez Carrefour vous attend · 3 articles · Reprendre »). Panier gardé 7 jours sur le téléphone.
function d6ResumeShop() {
  if (state.shop && cartCount()) return null;
  const c = cartStored();
  if (c && c.shop && c.snap && c.snap.count) return { code: c.shop.code, name: String(c.snap.shop_name || c.shop.code), count: c.snap.count, lines: (c.snap.items || []).map(i => ({ n: i.n, q: i.q })) };
  const now = Date.now();
  return (multiList() || []).filter(m => m && m.count > 0 && now - (m.at || 0) < 7 * 864e5).sort((a, b) => (b.at || 0) - (a.at || 0))[0] || null;
}
function d6Resume() {
  const sl = document.getElementById("d6Slides"); if (!sl) return;
  let box = document.getElementById("d6Resume");
  let m = null; try { if (sessionStorage.getItem("hop.resumeOff") !== "1") m = d6ResumeShop(); } catch (e) { m = d6ResumeShop(); }
  if (!m) { if (box) box.remove(); return; }
  if (!box) { box = document.createElement("section"); box.id = "d6Resume"; box.className = "d6-resume"; }
  // juste avant la grande affiche du haut (l'accueil est rangé par le style : on prend la même place qu'elle)
  if (box.nextElementSibling !== sl) sl.before(box);
  box.style.order = getComputedStyle(sl).order;
  const sc = (state.showcase || []).find(x => x.code === m.code), lg = sc && UI.safeImg(sc.logo);
  const pics = (m.lines || []).map(l => l.ph).filter(Boolean).slice(0, 3); if (!pics.length && lg) pics.push(lg);
  const nm = (D4_NAMES[m.code] || [])[I18N.lang === "he" ? 1 : 0] || d3Name(m.name || "");
  box.innerHTML = `<button type="button" class="d6-res" data-resume="${UI.esc(m.code)}"><span class="d6-res-pics">${pics.length ? pics.map(ph => `<img src="${UI.esc(ph)}"${UI.imgCors(ph)} alt="" loading="lazy" />`).join("") : `<img src="img/hoppy-vit.webp" alt="" />`}</span>
    <span class="d6-res-t"><b>${UI.esc(t("resumeT", { name: nm }))}</b><small>${UI.esc(t(m.count > 1 ? "resumeN" : "resume1", { n: m.count }))}</small></span><em>${UI.esc(t("resumeGo"))}</em></button>
    <button type="button" class="d6-res-x" data-resume-off aria-label="${UI.esc(t("resumeOff"))}">×</button>`;
}
document.addEventListener("click", e => {
  const r = e.target.closest("[data-resume]"); if (r) { UI.track("resume_cart", { shop_code: r.dataset.resume }); openStoredCart(); return; }
  if (e.target.closest("[data-resume-off]")) { try { sessionStorage.setItem("hop.resumeOff", "1"); } catch (x) { /* ignore */ } const b = document.getElementById("d6Resume"); if (b) b.remove(); }
});
function d6Center(row) {
  if (!row || row.dataset.touched) return;
  const c = row.children[1] || row.children[0]; if (!c) return;
  requestAnimationFrame(() => { const r = row.getBoundingClientRect(), b = c.getBoundingClientRect(); if (!r.width) return;
    row.scrollLeft += (b.left + b.width / 2) - (r.left + r.width / 2); });
  if (!row.dataset.cw) { row.dataset.cw = "1"; ["touchstart", "pointerdown", "wheel"].forEach(ev => row.addEventListener(ev, () => { row.dataset.touched = "1"; }, { passive: true })); }
  d6Auto(row);
}
// (patron 27/11) Les deux carrousels défilent tout seuls : une carte à la fois, glissé doux, aller puis retour
// (d'un bout à l'autre, jamais de saut brusque). Le client touche : on s'arrête 8 s puis ça reprend.
// Seulement quand le carrousel est à l'écran ; rien si le téléphone demande moins d'animations.
const D6_EASE = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
function d6Mark(row) {
  const r = row.getBoundingClientRect(), mid = r.left + r.width / 2; let best = null, bd = 1e9;
  [...row.children].forEach(c => { const b = c.getBoundingClientRect(), d = Math.abs(b.left + b.width / 2 - mid); if (d < bd) { bd = d; best = c; } });
  [...row.children].forEach(c => c.classList.toggle("d6-c", c === best));
  return best;
}
function d6Glide(row, to) {
  const from = row.scrollLeft, d = to - from; if (Math.abs(d) < 2) return;
  const t0 = performance.now(), dur = 950; row.classList.add("d6-gliding");
  const step = now => { const k = Math.min(1, (now - t0) / dur); row.scrollLeft = from + d * D6_EASE(k); d6Mark(row);
    if (k < 1 && row.dataset.gl === String(t0)) requestAnimationFrame(step); else row.classList.remove("d6-gliding"); };
  row.dataset.gl = String(t0); requestAnimationFrame(step);
}
function d6Auto(row) {
  if (row.dataset.auto) return; row.dataset.auto = "1";
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  let dir = 1, onScreen = false, rest = 0;
  const hold = () => { rest = Date.now() + 8000; row.dataset.gl = ""; row.classList.remove("d6-gliding"); };
  ["touchstart", "pointerdown", "wheel"].forEach(ev => row.addEventListener(ev, hold, { passive: true }));
  row.addEventListener("scroll", () => { if (!row.classList.contains("d6-gliding")) d6Mark(row); }, { passive: true });
  if ("IntersectionObserver" in window) new IntersectionObserver(es => { onScreen = es[0].isIntersecting; }, { threshold: .5 }).observe(row); else onScreen = true;
  setInterval(() => {
    if (!onScreen || Date.now() < rest || document.hidden || !row.isConnected || row.children.length < 2) return;
    const cur = d6Mark(row); if (!cur) return;
    const kids = [...row.children], i = kids.indexOf(cur);
    if (i + dir < 0 || i + dir >= kids.length) dir = -dir;
    const nx = kids[i + dir]; if (!nx) return;
    const r = row.getBoundingClientRect(), b = nx.getBoundingClientRect();
    d6Glide(row, row.scrollLeft + (b.left + b.width / 2) - (r.left + r.width / 2));
  }, 3400);
}
// (les commerces arrivent après l'accueil : la rangée des restos et la bande de noms se remplissent quand ils sont là)
function d6Fill() {
  const r = document.getElementById("d6RRow"); if (!r) return;
  const html = d6RestoCards(d6RestoList()); if (r.dataset.html !== html) { r.innerHTML = html; r.dataset.html = html; d6Center(r); }
  const m = document.getElementById("d6SRow"); if (m) { const h2 = d6RestoCards(d6ShopList(), d6NewTag) + d6FreeCard(); if (m.dataset.html !== h2) { m.innerHTML = h2; m.dataset.html = h2; d6Center(m); } }
  const b = document.getElementById("d5Tick"); if (b && !b.dataset.names && (state.showcase || []).length) { b.dataset.names = "1"; d5Home(); }
}
function d6OneInfo(he) {
  return `<div class="d6-sup d6-one">${(he ? ["משלוח בעיר מ־25 ₪", "קניות בסופר 35 ₪", "0 דמי שירות", "מזומן או ביט"] : ["En ville dès 25 ₪", "Supermarché 35 ₪", "0 frais de service", "Espèces ou Bit"]).map(x => `<span class="d6-sup-p">${UI.esc(x)}</span>`).join("")}</div>`;
}
function d5Home() {
  if (!document.documentElement.classList.contains("d5")) return;
  const top = document.getElementById("vitTop"), sheet = document.getElementById("homeSheet");
  if (!top || !sheet) return;
  const he = I18N.lang === "he", A = he ? "‹" : "›";
  // 1. Les grands blocs en slides (pleine couleur, photo détourée, titre, bulles) — ils défilent tout seuls, on glisse au doigt
  const S = he ? [
    ["c1", "light", "עושים לכם", "את הקניות", "במחיר הכי טוב, מבטיחים", ["הכי מהר", "החל מ־25 ₪ בעיר"], "img/v4/super-bag.webp", "sup", "d4:super", "לסופרמרקטים"],
    ["c3", "light", "המסעדות", "שלכם", "האוכל מגיע חם", ["סמאש איט", "רפאלו", "ג׳פן ג׳פן"], "img/smashit/burger-royal.webp", "dish", "kind:resto", "למסעדות"],
    ["c2", "dark", "כל המבצעים", "במקום אחד", "עד ‎−50%‎", ["Carrefour", "רמי לוי"], "img/v4/bamba.webp", "prod", "d4:promo", "למבצעים"],
    ["c4", "dark", "בית מרקחת", "בלי לזוז", "בלי מרשם, עד הבית", ["אקמול", "חיתולים"], "", "cross", "d4:pharm", "להזמנה"],
  ] : [
    ["c1", "light", "On fait vos", "courses", "pour vous, promis", ["au plus vite", "dès 25 ₪ en ville"], "img/v4/super-bag.webp", "sup", "d4:super", "Vos supermarchés"],
    ["c3", "light", "Vos restos", "préférés", "votre plat arrive chaud", ["Smash It", "Raffaello", "Japan Japan"], "img/smashit/burger-royal.webp", "dish", "kind:resto", "Voir les restos"],
    ["c2", "dark", "Toutes les", "promos", "jusqu'à −50 %", ["Carrefour", "Rami Lévy"], "img/v4/bamba.webp", "prod", "d4:promo", "Voir les promos"],
    ["c4", "dark", "La pharmacie", "sans bouger", "sans ordonnance, chez vous", ["Acamol", "couches"], "", "cross", "d4:pharm", "Commander"],
  ];
  // (patron, 30/12) « Vos courses à Netanya » en première slide, puis restos, promos, pharmacie (« les slides ont disparu » : elles défilent toujours)
  S.splice(0, 1, he ? ["c1", "light", "הקניות שלכם", "בנתניה", "במחיר החנות", [], "img/v4/super-bag.webp", "sup", "d4:super", "לשלוח רשימה"]
    : ["c1", "light", "Vos courses", "à Netanya", "au prix du magasin", [], "img/v4/super-bag.webp", "sup", "d4:super", "Envoyer ma liste"]);
  let sl = document.getElementById("d6Slides");
  if (!sl) { sl = document.createElement("section"); sl.id = "d6Slides"; sl.className = "d6-slides"; top.after(sl); }
  try { d6Resume(); } catch (e) { /* rappel du panier */ }
  const cross = `<span class="d6-cross"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg></span>`;
  sl.innerHTML = `<div class="d6-track">${S.map(([c, tone, a, b, note, bubs, img, kind, go, btn], k) => `<article class="d6-slide ${tone} k-${kind}" style="--s:var(--${c})">
      <h2 class="d6-st"><span>${UI.esc(a)}</span><span>${UI.esc(b)}</span></h2><p class="d6-sn">${UI.esc(note)}</p>
      ${kind === "sup" ? d6OneInfo(he) : kind === "dish" && d6RestoList().length ? d6RestoList().slice(0, 3).map((x, n) => `<button type="button" class="d6-bub b${n}" data-d4-pro="${UI.esc(x.code)}">${UI.esc(d4Nm(x))}</button>`).join("") : bubs.map((x, n) => `<span class="d6-bub b${n}">${UI.esc(x)}</span>`).join("")}
      ${img ? `<i class="d6-halo" aria-hidden="true"></i><i class="d6-ground" aria-hidden="true"></i><img class="d6-si" src="${img}" alt="" ${k ? 'loading="lazy"' : ""} />` : cross}${kind === "prod" ? `<span class="d6-pg" aria-hidden="true"></span>` : ""}
      <button type="button" class="d6-btn" data-d5go="${go}">${UI.esc(btn)} <i>${A}</i></button></article>`).join("")}</div>
    <div class="d6-dots">${S.map((_, k) => `<i class="${k ? "" : "on"}"></i>`).join("")}</div>
    <svg class="d6-wave" viewBox="0 0 390 36" preserveAspectRatio="none" aria-hidden="true"><path d="M0 22 C 100 0, 210 40, 390 8 L390 36 L0 36 Z"/></svg>`;
  try { d6PromoFill(); } catch (e) { /* promos pas encore là */ }
  const tr = sl.querySelector(".d6-track"), dots = [...sl.querySelectorAll(".d6-dots i")];
  // (patron 24/11 : « pourquoi ça défile pas tout seul ») après un glissement du doigt, le défilement reprend tout seul 6 s plus tard
  let cur = 0, user = 0;
  const paint = () => dots.forEach((d, k) => d.classList.toggle("on", k === cur));
  tr.addEventListener("scroll", () => { const k = Math.round(Math.abs(tr.scrollLeft) / tr.clientWidth); if (k !== cur) { cur = k; paint(); } }, { passive: true });
  ["touchstart", "touchmove", "pointerdown"].forEach(ev => tr.addEventListener(ev, () => { user = Date.now(); }, { passive: true }));
  // (patron 24/11 : « le scroll doit pouvoir ramener à la première image ») glisser encore après la dernière image revient
  // à la première, et glisser en arrière sur la première va à la dernière
  const go = k => { cur = (k + S.length) % S.length; tr.scrollTo({ left: (he ? -1 : 1) * cur * tr.clientWidth, behavior: "smooth" }); paint(); };
  let x0 = null, k0 = 0;
  tr.addEventListener("touchstart", e => { x0 = e.touches[0].clientX; k0 = cur; }, { passive: true });
  tr.addEventListener("touchend", e => {
    if (x0 == null) return; const dx = (e.changedTouches[0].clientX - x0) * (he ? -1 : 1); x0 = null;
    setTimeout(() => { if (cur !== k0) return; if (dx < -40 && k0 === S.length - 1) go(0); else if (dx > 40 && k0 === 0) go(S.length - 1); }, 260);
  }, { passive: true });
  clearInterval(d5Home.t);
  d5Home.t = setInterval(() => { if (Date.now() - user < 6000 || document.hidden || (document.body.dataset.view || "home") !== "home") return; cur = (cur + 1) % S.length; tr.scrollTo({ left: (he ? -1 : 1) * cur * tr.clientWidth, behavior: "smooth" }); paint(); }, 4600);
  // 2. La bande de mots : ce qu'on fait + les restos et magasins qu'il y a
  const names = (state.showcase || []).filter(x => !x.paused).map(x => d4Nm(x)).filter(Boolean).slice(0, 10);
  const words = (he ? ["קניות", "מסעדות", "בית מרקחת", "חבילות", "פרחים", "מאפייה", "הכי מהר"] : ["Courses", "Restos", "Pharmacie", "Colis", "Fleurs", "Boulangerie", "Au plus vite"]);
  const mix = []; words.forEach((w, k) => { mix.push(w); if (names[k]) mix.push(names[k]); });
  let tk = document.getElementById("d5Tick");
  if (!tk) { tk = document.createElement("div"); tk.id = "d5Tick"; tk.className = "d6-band"; tk.setAttribute("aria-hidden", "true"); sl.after(tk); }
  tk.className = "d6-band";
  tk.innerHTML = `<div>${mix.map(w => `<span>${UI.esc(w)}</span>`).join("").repeat(3)}</div>`;
  // 3. Le bloc des promos (jaune, produits qui défilent) et le bloc des restos (turquoise)
  let pr = document.getElementById("d6Promo");
  if (!pr) { pr = document.createElement("section"); pr.id = "d6Promo"; pr.className = "d6-block d6-promo"; sheet.appendChild(pr); }
  const pics = ["lait", "coca", "bamba", "pommes", "chips", "baguette"].map(k => `<img src="img/v4/${k}.webp" alt="" loading="lazy" />`).join("");
  pr.innerHTML = `<svg class="d6-torn" viewBox="0 0 390 16" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H390V7L378 14 364 6 350 15 334 7 320 14 304 5 290 13 274 6 260 15 244 7 230 14 214 5 200 13 184 6 170 15 154 7 140 14 124 5 110 13 94 6 80 15 64 7 50 14 34 5 20 13 0 6Z"/></svg>
    <h2 class="d6-bt">${UI.esc(he ? "המבצעים של השבוע" : "Les promos de la semaine")}</h2><p class="d6-bs">${UI.esc(he ? "כל המבצעים של החנויות שלנו, במקום אחד" : "Toutes les promos de nos magasins, au même endroit")}</p>
    <span class="d6-pill">${UI.esc(he ? "עד ‎−50%‎" : "jusqu'à −50 %")}</span>
    <div class="d6-run"><div>${pics}${pics}</div></div>
    <button type="button" class="d6-btn" data-d5go="d4:promo">${UI.esc(he ? "לכל המבצעים" : "Voir toutes les promos")} <i>${A}</i></button>`;
  let rs = document.getElementById("d6Restos");
  if (!rs) { rs = document.createElement("section"); rs.id = "d6Restos"; rs.className = "d6-block d6-restos"; sheet.appendChild(rs); }
  const restos = d6RestoList();
  rs.innerHTML = `<svg class="d6-torn" viewBox="0 0 390 16" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H390V8L376 15 362 6 348 14 332 5 318 13 302 6 288 15 272 7 258 14 242 5 228 13 212 6 198 15 182 7 168 14 152 5 138 13 122 6 108 15 92 7 78 14 62 5 48 13 32 6 18 15 0 7Z"/></svg>
    <h2 class="d6-bt">${UI.esc(he ? "המסעדות של נתניה" : "Les restos de Netanya")}</h2><p class="d6-bs">${UI.esc(he ? "מזמינים, ואנחנו מביאים חם" : "Vous choisissez, on vous l'apporte chaud")}</p>
    <div class="d6-rrow" id="d6RRow">${d6RestoCards(restos)}</div>
    <button type="button" class="d6-btn light" data-d5go="kind:resto">${UI.esc(he ? "לכל המסעדות" : "Tous les restos")} <i>${A}</i></button>`;
  let sh = document.getElementById("d6Shops");
  if (!sh) { sh = document.createElement("section"); sh.id = "d6Shops"; sh.className = "d6-block d6-shops"; sheet.appendChild(sh); }
  sh.innerHTML = `<svg class="d6-torn" viewBox="0 0 390 16" preserveAspectRatio="none" aria-hidden="true"><path d="M0 0H390V6L374 14 360 5 346 13 330 6 316 15 300 7 286 14 270 5 256 13 240 6 226 15 210 7 196 14 180 5 166 13 150 6 136 15 120 7 106 14 90 5 76 13 60 6 46 15 30 7 16 14 0 6Z"/></svg>
    <h2 class="d6-bt">${UI.esc(he ? "עושים קניות" : "Faites vos courses")}</h2><p class="d6-bs">${UI.esc(he ? "כל החנויות, הכי זול מנצח" : "Tous les magasins, le moins cher gagne")}</p>
    <div class="d6-rrow" id="d6SRow">${d6RestoCards(d6ShopList(), d6NewTag)}${d6FreeCard()}</div>
    <button type="button" class="d6-btn" data-d5go="d4:shops">${UI.esc(he ? "לכל החנויות" : "Tous les magasins")} ${A === "›" ? "<i>›</i>" : "<i>‹</i>"}</button>`;
  // 4. Le dernier bloc : partager HOP!, WhatsApp — en grosses pilules pleine couleur
  let en = document.getElementById("d6End");
  if (!en) { en = document.createElement("section"); en.id = "d6End"; en.className = "d6-block d6-end"; sheet.appendChild(en); }
  en.innerHTML = `<h2 class="d6-bt">${UI.esc(he ? "HOP! עם החברים" : "HOP! entre amis")}</h2><p class="d6-bs">${UI.esc(he ? "שתפו את האפליקציה, או שלחו לנו רשימה בוואטסאפ" : "Partagez l'appli, ou envoyez-nous votre liste sur WhatsApp")}</p>
    <div class="d6-pills"><button type="button" class="d6-big" data-share-app>${UI.esc(he ? "לשתף את HOP!" : "Partager HOP!")}</button><button type="button" class="d6-big wa" data-d6wa>${UI.esc(he ? "רשימה בוואטסאפ" : "Ma liste sur WhatsApp")}</button></div>`;
  en.querySelector("[data-d6wa]").onclick = () => { const a = document.querySelector("#homeSheet .vit-wa, #homeSheet a.wa-list"); if (a) a.click(); };
  d6Center(document.getElementById("d6RRow")); d6Center(document.getElementById("d6SRow"));
}
d5Home(); window.addEventListener("hop:lang", d5Home);
// Accueil en affiches (patron, 24/11 : « on ne fait plus ces tuiles ») : les rubriques en affiches de couleur, mot géant + vraie
// photo ; les autres services en liste nette. Chaque affiche déclenche le bouton d'origine (même parcours qu'avant).
const D5_POSTERS = [
  ["promo", "d4:promo", "#0F1F3D", "img/v4/hoppy.webp", ["Promos", "Les vraies promos"], ["מבצעים", "המבצעים האמיתיים"], 1],
  ["courses", "d4:shops", "#9CD8A8", "img/v4/lait.webp", ["Courses", "Le moins cher"], ["קניות", "הכי זול"]],
  ["restos", "kind:resto", "#FFB283", "img/smashit/frites.webp", ["Restos", "Bien chaud"], ["מסעדות", "חם"]],
  ["pharma", "d4:pharm", "#A9D0FF", "", ["Pharmacie", "Sans ordonnance"], ["בית מרקחת", "ללא מרשם"]],
  ["makolet", "kind:shop", "#FFD54F", "img/v4/bamba.webp", ["Makolet", "Tout de suite"], ["מכולת", "מיד"]],
  ["boulange", "d4:bakery", "#EAD2A8", "img/v4/baguette.webp", ["Boulange", "Baguette, challah"], ["מאפייה", "באגט, חלה"]],
  ["colis", "d4:poste", "#C9B8FF", "img/v4/sac.webp", ["Colis", "Envoi et retrait"], ["חבילות", "שליחה ואיסוף"]],
  ["mezouza", "d4:mezouza", "#BFE3C5", "", ["Mezouzot", "Au sofer et retour"], ["מזוזות", "לסופר וחזרה"]],
  ["mikve", "d4:mikve", "#CFE3FF", "", ["Mikvé", "Vaisselle trempée"], ["טבילת כלים", "הלוך וחזור"]],
];
const D5_MORE = ["tabac", "baby", "pets", "home", "gift", "pressing", "docs", "yad2", "keys"];
function d5Kinds() {
  if (!document.documentElement.classList.contains("d5")) return;
  const tiles = document.querySelector("#d4Tiles"); if (!tiles) return;
  const he = I18N.lang === "he";
  let box = document.querySelector("#d5Kinds");
  if (!box) { box = document.createElement("section"); box.id = "d5Kinds"; box.className = "d5-kinds"; tiles.before(box); }
  const fit = (s, w, mx) => Math.min(mx, Math.floor(w / (Math.max(1, [...s].length) * (he ? .62 : .6))));
  const cross = `<span class="d5-cross"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6v6h6v6h-6v6H9v-6H3V9h6z"/></svg></span>`;
  const posters = D5_POSTERS.map(([k, go, bg, img, fr, hb, dark], i) => { const [w, sub] = he ? hb : fr;
    return `<button type="button" class="d5-poster${dark ? " dark" : ""}" data-d5go="${go}" style="--pbg:${bg}"><span class="d5-pn" dir="ltr">0${i + 1}</span>
      ${img ? `<img src="${img}" alt="" loading="lazy" />` : k === "pharma" ? cross : `<span class="d5-pw2">${UI.esc(w.slice(0, 1))}</span>`}
      <b style="--fs:${fit(w, 172, 60)}px">${UI.esc(w)}</b><span class="d5-pf"><span>${UI.esc(sub)}</span><i>${he ? "‹" : "›"}</i></span></button>`; }).join("");
  const more = D5_MORE.map(k => { const b = document.querySelector(`#homeKinds .ch-kind[data-kind="${k}"] b`); return b ? `<button type="button" class="d5-more-it" data-d5go="kind:${k}" style="--d:${D5_MORE.indexOf(k) * 70}ms"><span>${UI.esc(b.textContent)}</span><img class="d5-mi" src="img/k2/c-${k}.webp" alt="" loading="lazy" decoding="async" /><i>${he ? "‹" : "›"}</i></button>` : ""; }).join("");
  const html = `<h2 class="d5-h2">${UI.esc(he ? "הכול, עד הבית." : "Tout, livré.")}<em>${UI.esc(he ? "בוחרים, ואנחנו הולכים בשבילכם" : "choisissez, on y va pour vous")}</em></h2>
    <div class="d5-posters">${posters}</div>
    ${more ? `<h3 class="d5-h3">${UI.esc(he ? "שירותים נוספים" : "Autres services")}</h3><div class="d5-more">${more}</div>` : ""}`;
  if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; d5MoreIn(box); }
}
// les cartes « Autres services » arrivent l'une après l'autre quand on descend jusqu'à elles
function d5MoreIn(box) {
  const m = box.querySelector(".d5-more"); if (!m) return;
  if (!window.IntersectionObserver) { m.classList.add("in"); return; }
  m.classList.add("wait");
  const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { m.classList.add("in"); io.disconnect(); } }, { threshold: 0, rootMargin: "0px 0px -60px 0px" });
  io.observe(m);
  // filet : si l'animation ne part pas (vieux téléphone, capture), les cartes s'affichent quand même
  setTimeout(() => { const q = m.getBoundingClientRect(); if (q.top < innerHeight) m.classList.add("in"); }, 2500);
  addEventListener("scroll", function once() { const q = m.getBoundingClientRect(); if (q.top < innerHeight) { m.classList.add("in"); removeEventListener("scroll", once); } }, { passive: true });
}
// (patron 24/11 : « on doit pouvoir cliquer sur les slides ») toucher n'importe où sur une grande image = son bouton ;
// les noms de restos dessus ouvrent ce resto (data-d4-pro)
document.addEventListener("click", e => {
  const sl = e.target.closest && e.target.closest(".d6-slide"); if (!sl || e.target.closest("button, a")) return;
  const b = sl.querySelector(".d6-btn"); if (b) b.click();
});
document.addEventListener("click", e => {
  const g = e.target.closest && e.target.closest("[data-d5go]"); if (!g) return;
  const [kind, id] = g.dataset.d5go.split(":");
  e.preventDefault();
  // (patron 24/11 : « les boutons ne marchent pas ») on ouvre directement la bonne page, sans dépendre des anciennes tuiles
  // (la tuile « promo » change de forme selon les promos du jour, le bouton ne la trouvait plus)
  UI.track("d5_go", { page: g.dataset.d5go });
  if (id === "promo") return openPromosAll("");
  if (id === "shops") { d4m.f = ""; d4m.q = ""; return d4MagOpen(); }
  // (patron 26/11 : « quand il clique, il tombe uniquement sur les super ») le slide des courses : nos supermarchés seulement
  if (id === "super") { d4m.f = "super"; d4m.q = ""; return d4MagOpen(); }
  if (id === "mikve") return mikveOpen();
  // (patron 24/11 : « Tous les restos ne fonctionne pas ») la liste des restaurants, directement
  if (id === "resto") { d4m.f = "k:restaurant"; d4m.q = ""; return d4MagOpen(); }
  // (patron 25/11 : l'icône pressing ouvrait une course libre) nos pressings ; un seul → directement sa page
  if (id === "pressing") { const pr = (state.showcase || []).filter(s => s.kind === "pressing" && !s.paused);
    // (patron 25/11 : « on ne peut pas le bloquer à Edmar ») la liste de nos pressings + « Un autre pressing »
    if (pr.length) { d4m.f = "k:pressing"; d4m.q = ""; return d4MagOpen(); } }
  const kb = document.querySelector(`#homeKinds .ch-kind[data-kind="${id}"], #homeKinds [data-kind="${id}"]`);
  if (kb) return kb.click();
  const t4 = document.querySelector(`#d4Tiles [data-d4="${id}"], #d4Shops [data-d4="${id}"]`);
  if (t4) return t4.click();
  const vc = $("#vitCourse"); if (vc) vc.click();
});
(() => { const run = () => { try { d5Kinds(); d6Fill(); } catch (e) { console.warn("d5Kinds", e); } };
  if (window.MutationObserver) { const sheet = document.getElementById("homeSheet"); if (sheet) new MutationObserver(() => { clearTimeout(run.t); run.t = setTimeout(run, 120); }).observe(sheet, { childList: true, subtree: true }); }
  run(); window.addEventListener("hop:lang", () => setTimeout(run, 80)); })();


// ===== Mode patron sur la page client (règle du 04/11) : le patron change un produit là où le client le voit =====
// Nom (français · hébreu), prix, visible ou masqué. Boutiques HOP! (mises à jour toutes seules depuis le magasin) :
// le choix du patron reste par-dessus chaque mise à jour, et « Revenir au magasin » remet ce que dit le magasin.
function bossBar() {
  const n = ((state.catalog && state.catalog.products) || []).filter(p => p.available === false).length;
  return `<div class="boss-bar"><span><b>Mode patron</b>${bossEditOn() ? `&nbsp;· touchez le crayon sur un produit${n ? ` · ${n} masqué${n > 1 ? "s" : ""}` : ""}` : " · vue client"}</span>
    <button type="button" class="btn btn-sm" data-boss-toggle>${bossEditOn() ? "Vue client" : "Modifier"}</button></div>`;
}
async function bossMapLoad(code) {
  try { const m = await Store.adminShopBoss(code); if (state.shop && state.shop.code === code) { state.bossMap = m || {}; renderCatalog(); } } catch (e) { /* le crayon marche quand même */ }
}
const isHeTxt = x => /[\u0590-\u05FF]/.test(x);
function bossEdit(id) {
  const all = (state.catalog && state.catalog.products) || [], p0 = all.find(x => x.id === id);
  if (!p0) return;
  const group = sizeOf(p0) ? all.filter(x => x.category_id === p0.category_id && sizeOf(x) && baseOf(x) === baseOf(p0)) : [p0];
  let p = p0;
  const box = document.createElement("div");
  box.className = "boss-sheet";
  const draw = () => {
    const parts = String(p.name || "").split(/\s+·\s+/), he = parts.filter(isHeTxt).join(" · "), fr = parts.filter(x => !isHeTxt(x)).join(" · ");
    const bm = (state.bossMap || {})[p.id], hop = isHopShop(state.shop);
    box.innerHTML = `<form class="bs-card" novalidate>
      <div class="bs-head"><b>✏️ Modifier le produit</b><button type="button" class="bs-x" data-bs-close aria-label="Fermer">✕</button></div>
      ${group.length > 1 ? `<label class="f">Taille<select data-bs-var>${group.map(x => `<option value="${UI.esc(x.id)}"${x.id === p.id ? " selected" : ""}>${UI.esc(UI.bi(sizeOf(x)) || UI.bi(x.name))} · ${UI.esc(money(x.price))}</option>`).join("")}</select></label>` : ""}
      <label class="f">Nom en français<input name="fr" maxlength="60" value="${UI.esc(fr)}" /></label>
      <label class="f">Nom en hébreu<input name="he" maxlength="60" dir="rtl" value="${UI.esc(he)}" /></label>
      <label class="f">Prix (₪)<input name="price" inputmode="decimal" value="${UI.esc(String(p.price).replace(".", ","))}" /></label>
      ${bm && bm.src_price != null && Number(bm.src_price) !== Number(p.price) ? `<small class="bs-src">Prix du magasin : ${UI.esc(money(bm.src_price))}</small>` : ""}
      <label class="bs-vis"><input type="checkbox" name="vis"${p.available !== false ? " checked" : ""} /> <span>Visible pour les clients</span></label>
      <p class="bs-err hidden"></p>
      <div class="bs-btns"><button type="submit" class="btn btn-primary btn-block">Enregistrer</button>
        ${hop && bm ? `<button type="button" class="btn btn-block" data-bs-reset>↩️ Revenir au magasin</button>` : ""}</div>
      ${hop ? `<small class="bs-note">Boutique HOP! : votre choix reste, même après les mises à jour automatiques du magasin.</small>` : ""}
    </form>`;
  };
  draw();
  document.body.appendChild(box);
  const close = () => box.remove();
  const done = async ch => {
    const err = box.querySelector(".bs-err"), btns = box.querySelectorAll("button");
    btns.forEach(b => { b.disabled = true; });
    try {
      const r = await Store.adminShopProductSet(p.id, ch);
      if (r) Object.assign(p, { name: r.name, price: Number(r.price), available: r.available });
      state.bossMap = state.bossMap || {};
      if (r && r.boss) state.bossMap[p.id] = Object.assign({}, state.bossMap[p.id], { src_price: r.src_price }); else delete state.bossMap[p.id];
      close();
      box.dataset.html = "";
      renderCatalog(); renderQuote();
      toastCart(ch.reset ? "↩️ Remis comme au magasin" : "✅ Enregistré : vos clients le voient tout de suite");
    } catch (ex) {
      btns.forEach(b => { b.disabled = false; });
      err.textContent = "Pas enregistré (connexion ?). Réessayez.";
      err.classList.remove("hidden");
    }
  };
  box.addEventListener("click", e => {
    if (e.target === box || e.target.closest("[data-bs-close]")) return close();
    if (e.target.closest("[data-bs-reset]")) { e.preventDefault(); done({ reset: true }); }
  });
  box.addEventListener("change", e => { if (e.target.matches("[data-bs-var]")) { p = group.find(x => x.id === e.target.value) || p; draw(); } });
  box.addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target, fr = f.fr.value.trim().replace(/\s+/g, " "), he = f.he.value.trim().replace(/\s+/g, " ");
    const price = Number(String(f.price.value).replace(",", ".").replace(/[^\d.]/g, ""));
    const err = box.querySelector(".bs-err");
    if (!fr && !he) { err.textContent = "Le nom ne peut pas être vide."; err.classList.remove("hidden"); return; }
    if (!(price >= 0 && price <= 5000) || String(f.price.value).trim() === "") { err.textContent = "Prix invalide."; err.classList.remove("hidden"); return; }
    const name = [fr, he].filter(Boolean).join(" · ");
    const ch = {};
    if (name !== p.name) ch.name = name;
    if (Math.abs(price - Number(p.price)) > 0.001) ch.price = price;
    if (f.vis.checked !== (p.available !== false)) ch.available = f.vis.checked;
    if (!Object.keys(ch).length) return close();
    done(ch);
  });
}
// Épiceries / supermarchés (HOP! chez Carrefour, BOOOM, Marché Français…) : fiches produits en cartes, 2 par ligne,
// photo sur fond blanc, prix en grand, contenance et prix au 100 g / 100 ml (comme les applis de supermarché)
// (étendu à tous les commerces sauf restaurants et services, demande du patron du 06/11/2026 : pâtisserie, traiteur, boutique…)
const grocShop = () => !!(state.shop && !/restaurant/.test(String(state.shop.kind || "")) && !UI.isService(state.shop));
// Cartes produits dans TOUS les catalogues (restaurants et services compris, demande du patron du 06/11/2026) ;
// la contenance et le prix au 100 g restent pour les commerces de produits (grocShop)
const tileShop = () => !!state.shop;
// Ligne du bas des cartes (2 lignes fixes, toutes les cartes à la même hauteur) : contenance + prix au 100 g,
// sinon les tailles à choisir, sinon (restaurant, service) le début de la description
// (23/11, patron : « chaque boutique d'achat doit être au minimum claire comme ça ») : même présentation que
// « HOP! à vos promos » : prix en gros, ancien prix barré, lot dans un bloc rose, date de fin de la promo
function cgPaPrice(p) {
  const pr = promoOf(p), end = (String(p.description || "").match(/jusqu.au (\d{2}\/\d{2})/) || [])[1];
  if (!pr) return `<span class="cg-price">${UI.esc(groupPrice(p))}</span>`;
  const main = pr.lot > 1 ? `<span class="cg-palot"><bdi>${UI.esc(t("paLot", { n: pr.lot, price: money(pr.price) }))}</bdi></span>` : `<strong class="cg-pap"><bdi dir="ltr">${UI.esc(money(pr.price))}</bdi></strong>`;
  const old = pr.lot > 1 ? money(pr.old) : money(pr.old);
  return `<span class="cg-paw${pr.lot > 1 ? " lot" : ""}">${main}<s dir="ltr">${UI.esc(old)}</s></span>${end ? `<span class="cg-paend">${UI.esc(t("paUntil", { d: end }))}</span>` : ""}`;
}
function tileMeta(p, multi) {
  if (grocShop() && !multi && packInfo(p)) return `<span class="cg-meta"><span dir="ltr">${UI.esc(packInfo(p).label)}</span><span dir="ltr">${UI.esc(unitPrice(p))}</span></span>`;
  if (multi && sizesOf(p).length > 1) return `<span class="cg-meta cg-mtxt">${UI.esc(sizesOf(p).map(x => UI.bi(sizeOf(x))).join(" · "))}</span>`;
  if (!grocShop() && p.description) return `<span class="cg-meta cg-mtxt">${UI.esc(UI.bi(p.description))}</span>`;
  return `<span class="cg-meta"></span>`;
}
// Contenance lue dans le nom (« 6 × 1,5 L », « 200 גרם », « 1 ק"ג ») : total en g ou ml, et un libellé court
const PACK_RE = /(?:(\d+)\s*[×xX*]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|g|gr|grammes?|ml|cl|l|litres?|ליטר|גרם|גר'?|ק[״"]ג|קילו|מ[״"]ל)(?![a-zà-ÿ])/i;
// Pas de « prix au litre / au kilo » sur un appareil (friteuse 8 L, poêle SP3000L…) : seulement l'alimentaire et l'entretien
const NO_PACK_RX = /friteuse|multicuiseur|mixeur|blender|bouilloire|grille-pain|gaufrier|chauffage|radiateur|ventilateur|aspirateur|fer à repasser|robot|enceinte|micro-ondes|cafeti[èe]re|po[êe]le-chemin|\b\d{3,4} ?w\b|סיר|מגהץ|בלנדר|מעבד מזון|מסחטת|רמקול|קיטורית|תנור|מאוורר|קומקום|מיקסר|שואב/i;
function packInfo(p) {
  const raw = String(UI.bi(baseOf(p)) || ""), all = String(p.name || "");
  const catN = (((state.catalog && state.catalog.categories) || []).find(c => c.id === p.category_id) || {}).name || "";
  if (/électro|electro|חשמל/i.test(catN) || NO_PACK_RX.test(all)) return null;
  const m = PACK_RE.exec(raw) || PACK_RE.exec(all);
  if (!m) return null;
  const n = m[1] ? Number(m[1]) : 1, v = Number(String(m[2]).replace(",", ".")), u = m[3].toLowerCase();
  if (!v || !isFinite(v)) return null;
  const kind = /^(kg|g|gr|gramm|גרם|גר|ק|קילו)/.test(u) ? "g" : "ml";
  const per = /^(kg|ק|קילו)/.test(u) ? 1000 : /^(l|litre|ליטר)/.test(u) ? 1000 : /^cl/.test(u) ? 10 : 1;
  const total = n * v * per;
  const fmt = x => String(Math.round(x * 100) / 100).replace(".", ",");
  const unit = kind === "g" ? (per === 1000 ? "kg" : "g") : (per === 1000 ? "L" : per === 10 ? "cl" : "ml");
  return { total, kind, label: (n > 1 ? n + " × " : "") + fmt(v) + " " + unit };
}
// Prix au 100 g / 100 ml (cartes) ou au kg / litre (fiche ouverte)
function unitPrice(p, big) {
  // (patron, 15/11) pas de « ₪/kg » sur une bougie ou une crème : seulement dans les épiceries et supermarchés
  if (state.shop && !/epicerie|super|market/.test(String(state.shop.kind || ""))) return "";
  const k = packInfo(p), price = Number(p.price);
  if (!k || !k.total || !price) return "";
  const base = big ? 1000 : 100, val = price / k.total * base;
  const u = k.kind === "g" ? (big ? "kg" : "100g") : (big ? "L" : "100ml");
  return money(Math.round(val * 100) / 100) + "/" + u;
}
// Favoris (patron, 15/11) : le cœur sur un produit le garde pour la prochaine fois, en tête du magasin (sur ce téléphone)
const LS_FAV = "livraison.favItems.v1";
const favAll = () => { try { return JSON.parse(localStorage.getItem(LS_FAV)) || {}; } catch (e) { return {}; } };
const favOf = code => favAll()[String(code || "").toUpperCase()] || [];
const isFav = id => !!(state.shop && favOf(state.shop.code).includes(id));
function favToggle(id) {
  if (!state.shop) return;
  const all = favAll(), k = String(state.shop.code || "").toUpperCase(), cur = all[k] || [];
  all[k] = cur.includes(id) ? cur.filter(x => x !== id) : [id, ...cur].slice(0, 60);
  if (!all[k].length) delete all[k];
  try { localStorage.setItem(LS_FAV, JSON.stringify(all)); } catch (e) { /* plein ou privé */ }
  UI.track("fav_" + (cur.includes(id) ? "off" : "on"), { shop_code: k });
}
// Panier vide chez un commerce avec catalogue (patron, 18/11 : une cliente a appuyé 3 fois sur « Continuer » chez Roladin
// sans rien choisir) : le bouton du bas dit « Choisir mes articles » et emmène aux produits, les « + » clignotent
const cgNeedPick = () => wiz.on && wiz.step === 1 && !!state.shop && catalogOn() && proShopOn() && !cartCount() && (hopBuyOn() ? !hopExtraUnits() : !val("shop_order").trim());
function goLabel() {
  const g = $("#mobileGo"); if (!g || !wiz.on) return;
  const need = cgNeedPick();
  g.textContent = need ? t("cgPickGo") : wiz.step < wiz.n ? t("wizNext") : t("navOrder");
  g.classList.toggle("go-pick", need);
}
function cgShowPick() {
  const box = $("#catalogBox"); if (!box) return;
  const first = box.querySelector(".cg-sec") || box.querySelector(".cg-grid") || box;
  const bar = document.querySelector(".topbar"), edge = Math.max(cgEdge(), ((bar && bar.offsetHeight) || 0) + 12);
  const y = first.getBoundingClientRect().top + window.scrollY - edge;
  window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
  const plus = [...box.querySelectorAll(".cg-plus")].filter(x => x.getClientRects().length).slice(0, 4);
  box.querySelectorAll(".cg-nudge").forEach(x => x.classList.remove("cg-nudge"));
  plus.forEach(x => { void x.offsetWidth; x.classList.add("cg-nudge"); });
  clearTimeout(cgShowPick.t); cgShowPick.t = setTimeout(() => plus.forEach(x => x.classList.remove("cg-nudge")), 5000);
  toastCart(t("cgPickHint"), 3500);
}
// Restaurant casher avec un côté viande et un côté lait (Rendez-Vous, patron 24/11) : en arrivant sur la boutique, deux grands
// blocs « Bassari » / « Halavi » ; on ne voit ensuite que les rubriques de ce côté (+ boissons, desserts…), « Tout voir » pour tout
const KS_RX = { b: /bassari|בשרי/i, h: /halavi|חלבי/i };
const KS_EXTRA = { RENDEZVOUS: { b: /entrées|מנות ראשונות|formules|קומבינציות/i, h: /nouveauté|החדש של הרגע|petit déjeuner|ארוחת בוקר/i } };
// Articles d'une rubrique mélangée : leur côté d'après le nom (Rendez-Vous : Entrées = hot dogs bassari, navettes / pizza / fricassés au thon ou saumon halavi)
const KS_PROD = { RENDEZVOUS: { b: /hot dog|נקניקיה|charcuterie|נקניקים|poulet|עוף/i, h: /thon|saumon|טונה|סלמון|mozza|מוצרלה|burrata|בוראטה/i } };
function ksRender() {
  const box = $("#catalogBox"), d5 = document.documentElement.classList.contains("d5");
  let pick = document.getElementById("ksPick");
  const cats = ((state.catalog && state.catalog.categories) || []).map(c => c.name || "");
  const both = d5 && box && !box.classList.contains("hidden") && cats.some(n => KS_RX.b.test(n)) && cats.some(n => KS_RX.h.test(n));
  if (!both) { if (pick) pick.remove(); if (box) delete box.dataset.ks; return; }
  const code = (state.shop && state.shop.code) || "", he = I18N.lang === "he";
  state.ksSide = state.ksSide || {};
  const side = state.ksSide[code] || "";
  // rubriques sans « bassari / halavi » dans le nom : le côté donné par le site du restaurant
  const ex = KS_EXTRA[code] || {};
  const secSide = t2 => (KS_RX.b.test(t2) || (ex.b && ex.b.test(t2)) ? "b" : KS_RX.h.test(t2) || (ex.h && ex.h.test(t2)) ? "h" : "");
  // (patron 25/11) chaque produit a son côté : une rubrique mélangée (Entrées : navettes thon / saumon et hot dogs) est triée article par article ;
  // Halavi montre tous les produits Halavi, Bassari tous les produits Bassari (+ boissons, desserts… communs aux deux)
  const pp = KS_PROD[code] || {}, byId = new Map(cgProducts().map(x => [String(x.id), x]));
  const itemSide = (it, k, named) => { if (named) return k; const pr = byId.get(it.dataset.cgOpen || ""), n = String((pr && pr.name) || "");
    return pp.b && pp.b.test(n) ? "b" : pp.h && pp.h.test(n) ? "h" : k; };
  const tabSide = {};
  box.querySelectorAll("h4.cg-sec").forEach(h => { const k = secSide(h.textContent), g = h.nextElementSibling;
    let sides = new Set([k]);
    if (g && g.classList.contains("cg-grid")) { sides = new Set(); g.querySelectorAll(".cg-item").forEach(it => { const s2 = itemSide(it, k, KS_RX.b.test(h.textContent) || KS_RX.h.test(h.textContent)); it.dataset.ksSec = s2; sides.add(s2); }); }
    const all = sides.size === 1 ? [...sides][0] : "";   // rubrique mélangée : visible des deux côtés, articles triés un par un
    h.dataset.ksSec = all; if (g && g.classList.contains("cg-grid")) g.dataset.ksSec = all; tabSide[h.textContent.trim()] = all; });
  box.querySelectorAll(".cg-head-tabs button, .cg-head-tabs [data-cg-cat]").forEach(b => { const n = b.textContent.trim(); b.dataset.ksSec = n in tabSide ? tabSide[n] : secSide(n); });
  box.dataset.ks = side;
  const picOf = k => { const vd = vt.all && vt.code === code && vt.all.dishes.find(d => d.side === k && d.img); if (vd) return UI.esc(vd.img);
    const cat = ((state.catalog && state.catalog.categories) || []).find(c => KS_RX[k].test(c.name || ""));
    const p = cat && cgProducts().find(x => x.category_id === cat.id && x.photo); return p ? UI.safeImg(p.photo) : ""; };
  const card = (k, bg, t1, t2, sub) => { const im = picOf(k);
    return `<button type="button" class="ks-card ks-${k}${side === k ? " on" : ""}" data-ks-pick="${k}" style="--ksbg:${bg}">
      <span class="ks-t"><small>${UI.esc(t1)}</small><b>${UI.esc(t2)}</b><em>${UI.esc(sub)}</em></span>${im ? `<img src="${im}" alt="" loading="lazy" />` : ""}</button>`; };
  const html = `<h3 class="ks-h">${UI.esc(he ? "מה בא לכם היום?" : "Vous avez envie de quoi ?")}</h3>
    <div class="ks-row">${card("b", "#FF5D73", he ? "בשרי" : "Côté viande", he ? "בשרי · Bassari" : "Bassari · בשרי", he ? "עוף, אסאדו, שניצל, נקניקים" : "Poulet, assado, shnitzel, charcuterie")}
    ${card("h", "#1E9BF0", he ? "חלבי" : "Côté lait", he ? "חלבי · Halavi" : "Halavi · חלבי", he ? "סלמון, בוראטה, מוצרלה, טונה" : "Saumon, burrata, mozzarella, thon")}</div>
    ${side ? `<button type="button" class="ks-all" data-ks-pick="">${UI.esc(he ? "להציג את כל התפריט" : "Voir tout le menu")}</button>` : ""}`;
  // au-dessus de la vitrine (on choisit son côté, puis on voit ses plats)
  const before = document.getElementById("vitrineBox") || box;
  if (!pick) { pick = document.createElement("section"); pick.id = "ksPick"; pick.className = "ks-pick"; }
  if (pick.nextElementSibling !== before) before.parentNode.insertBefore(pick, before);
  if (pick.dataset.html !== html) { pick.innerHTML = html; pick.dataset.html = html; }
}
document.addEventListener("click", e => {
  const b = e.target.closest("[data-ks-pick]"); if (!b) return;
  const code = (state.shop && state.shop.code) || ""; state.ksSide = state.ksSide || {};
  state.ksSide[code] = b.dataset.ksPick; UI.track("ks_pick", { shop_code: code, side: b.dataset.ksPick || "all" });
  ksRender();
  if (vt.all && vt.code === code) vtApplySide();
  const first = b.dataset.ksPick && document.querySelector(`#catalogBox h4.cg-sec[data-ks-sec="${b.dataset.ksPick}"]`);
  // avec une vitrine : on descend sur ses plats de ce côté ; sinon sur la 1re rubrique de ce côté
  const vb = document.getElementById("vitrineBox"), vOn = vb && !vb.classList.contains("hidden") && vt.all && vt.code === code;
  const tgt = (b.dataset.ksPick && vOn ? vb : first) || document.getElementById("ksPick");
  if (tgt) { const bars = [...document.querySelectorAll(".topbar, .view-bar, #catalogBox .cg-head")].filter(x => getComputedStyle(x).position === "sticky" || getComputedStyle(x).position === "fixed").reduce((n, x) => n + x.offsetHeight, 0);
    window.scrollTo({ top: Math.max(0, tgt.getBoundingClientRect().top + scrollY - bars - 8), behavior: "smooth" }); }
});
// (patron, 24/11) dès l'arrivée sur un commerce : on comprend tout de suite les deux paiements,
// les articles au commerce (en ligne quand il a son paiement) et la livraison au livreur, en espèces ou par Bit
function rideFee() { const q = currentQuote(); return money(q && q.total != null ? Number(q.total) : proPrice(state.shop)); }
function payTop() {
  if (!state.shop || !proShopOn() || hopBuyOn()) return "";
  const nm = UI.bi(state.shop.name), direct = !!(state.shop.pay_link || state.shop.pay_bit);
  const goods = direct ? t("payTopGoods", { name: nm }) : shopNoPay() ? t("payTopGoodsShop", { name: nm }) : shopCashOnly() ? t("payTopGoodsCash", { name: nm }) : "";
  return `<div class="pay-top"><b>${UI.esc(t(goods ? "payTopT" : "payTopOne"))}</b>${goods ? `<p><i>1</i><span>${UI.esc(goods)}</span></p>` : ""}<p><i>${goods ? 2 : 1}</i><span>${UI.esc(t("payTopRide", { fee: rideFee() }))}</span></p></div>`;
}
// (audit 30/12) Supermarchés HOP! : la liste libre était tout en bas de 250 produits. Elle passe en haut du magasin.
// Prochaine ouverture des livraisons d'après les horaires réglés : « 10 h », « demain 10 h », « dimanche 10 h »
function nextOpenTxt() {
  const now = new Date();
  for (let i = 0; i < 8; i++) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i), h = (CONFIG.hours || {})[d.getDay()];
    if (!h || (i === 0 && now.getHours() + now.getMinutes() / 60 >= h[0])) continue;
    d.setHours(Math.floor(h[0]), Math.round((h[0] % 1) * 60));
    return i === 0 ? hhmm(d) : i === 1 ? t("vitTomorrow", { h: hhmm(d) }).toLowerCase() : `${(DAYS[I18N.lang] || DAYS.fr)[d.getDay()].toLowerCase()} ${hhmm(d)}`;
  }
  return "";
}
function listFirst() { return hopBuyOn() && isMarket(state.shop); }
function isMarket(s) { return !!s && MARKET_LIST.test(String(s.code || "")); }
const MARKET_LIST = /^HOP(RAMILEVY|CARREFOUR|LAHAV|YOHANANOF|OSHERAD|TIVTAAM|UNIVERSE|SHUFERSAL)$/;
function listPlace() {
  const lab = form.shop_order.closest("label"), box = $("#shopOrderBox"), cat = $("#catalogBox"), up = listFirst();
  lab.classList.toggle("list-first", up);
  if (up && lab.nextElementSibling !== cat) box.insertBefore(lab, cat);
  else if (!up && lab.previousElementSibling !== cat) cat.after(lab);
}
function listGo() {
  const lab = form.shop_order.closest("label");
  // (sous la barre du haut ET le nom du magasin, qui restent collés en haut de l'écran)
  const edge = [".topbar", ".view-title", "#viewTitle"].reduce((m, q) => { const e = document.querySelector(q); return e && e.getClientRects().length ? Math.max(m, e.offsetHeight) : m; }, 136);
  window.scrollTo({ top: Math.max(0, lab.getBoundingClientRect().top + window.scrollY - edge - 14), behavior: "smooth" });
  form.shop_order.focus({ preventScroll: true });
}
function renderCatalog() {
  try { viewTitle(); } catch (e) { /* titre */ }
  const box = $("#catalogBox"), on = catalogOn();
  // (28/11) les produits arrivent (réseau lent) : des cartes grises qui respirent, jamais la case « Ex. : 2 shawarma »
  const wait = !on && !!state.shop && state.catLoading === state.shop.code;
  document.body.classList.toggle("cg-wait", wait);
  if (wait) { box.classList.remove("hidden"); box.dataset.html = ""; box.dataset.shell = ""; box.innerHTML = `<div class="cg-skel" role="status" aria-label="${UI.esc(t("cgLoading"))}"><p>${UI.esc(t("cgLoading"))}</p>${"<i></i>".repeat(6)}</div>`; return; }
  box.classList.toggle("hidden", !on);
  vtRender();
  requestAnimationFrame(ksRender);
  $("#shopOrderBox").classList.toggle("with-cg", on);
  document.body.classList.toggle("cg-cart-on", on && cartCount() > 0);
  goLabel(); listPlace();
  form.shop_order.placeholder = on ? t(listFirst() ? "glPh" : hopBuyOn() ? "hopNotePh" : "cgNotePh") : t("spOrderPh");
  $("#shopWa").classList.toggle("hidden", !(state.shop && hopBuyOn()) || document.documentElement.classList.contains("for-client"));
  // (liste déjà écrite : la carte « Envoyez votre liste sur WhatsApp » ne sert plus, la page se raccourcit)
  form.classList.toggle("has-list", !!val("shop_order").trim());
  if (state.shop && proShopOn()) $("#shopOrderLabel").textContent = on ? t(listFirst() ? "glLabel" : hopBuyOn() ? "cgHopExtra" : (CONFIG.hopAnyItem || []).includes(String(state.shop.code || "").toUpperCase()) ? "cgAnyNote" : "cgNoteLabel", { name: UI.bi(state.shop.name) }) : t("spOrderLabel", { name: UI.bi(state.shop.name) });
  if (!on) { box.innerHTML = ""; box.dataset.html = ""; box.dataset.shell = ""; return; }
  const cats = state.catalog.categories.filter(c => cgShown().some(p => p.category_id === c.id));
  const hasLoose = cgShown().some(p => !cats.some(c => c.id === p.category_id));
  // Le menu entier par rubriques ; les onglets mènent à leur rubrique et suivent le défilement
  const favIds = favOf(state.shop && state.shop.code), favItems = favIds.length ? groupFirst(cgShown().filter(p => favIds.includes(p.id))) : [];
  const allSecs = (favItems.length ? [{ id: "_fav", title: t("favTitle"), items: favItems }] : []).concat(cats.map(c => ({ id: c.id, title: UI.bi(c.name), items: groupFirst(cgShown().filter(p => p.category_id === c.id)) })))
    .concat(hasLoose ? [{ id: "_", title: cats.length ? t("cgOther") : "", items: groupFirst(cgShown().filter(p => !cats.some(c => c.id === p.category_id))) }] : []);
  // Recherche dans le catalogue (nom, description, français et hébreu, sans accents)
  let cq = phNorm(state.cgQ || "");
  // (début d'un mot : « eau » trouve « Eau minérale », pas « gâteau » ; le choix entre crochets ne compte pas)
  // (23/11, patron : « pourquoi je n'ai pas les autres produits ? ») chaque mot cherché séparément, dans n'importe quel
  // ordre (« חלב תנובה 1% 1 ל׳ » trouve « Tnuva · Lait 1 % · חלב תנובה 1% ») ; les unités seules ne comptent pas
  const wordHit = (txt, w) => { for (let k = txt.indexOf(w); k >= 0; k = txt.indexOf(w, k + 1)) if (k === 0 || /[\s(/'·-]/.test(txt[k - 1])) return true; return false; };
  const cqWords = q => q.split(/\s+/).map(w => w.replace(/[׳'"״.,]+$/g, "")).filter(w => w.length >= 2 || /\d/.test(w)).filter(w => !/^(l|ml|g|kg|cl|ל|מל|גר|ק"ג|יח)$/.test(w));
  const secsFor = q => { const ws = cqWords(q); if (!ws.length) return allSecs;
    return allSecs.map(x => Object.assign({}, x, { items: x.items.filter(p => { const tx = phNorm(`${String(p.name).replace(/\s*\[[^\]]*\]\s*$/, "")} ${p.description || ""}`); return ws.every(w => wordHit(tx, w)); }) })).filter(x => x.items.length); };
  let sections = cq ? secsFor(cq) : allSecs;
  // Recherche posée par une autre page (Hoppy, comparateur, recherche de l'accueil) qui ne trouve rien ici : on montre
  // tout le magasin plutôt qu'un écran vide, et on le dit
  // (magasin de chaîne : on garde la recherche, la liste « Dans tout le magasin » juste dessous trouve l'article)
  if (cq && state.cgQPre && isRlShop() && !state.cgQPreFilled) { state.cgQPreFilled = true; setTimeout(() => { rlAllFill(); cgElseFill(); }, 80); }
  if (cq && !sections.length && state.cgQPre && !isRlShop()) {
    const was = state.cgQ; state.cgQ = ""; state.cgQPre = false; cq = "";
    const qi = box.querySelector && box.querySelector("[data-cg-q]"); if (qi) qi.value = "";
    sections = allSecs;
    setTimeout(() => toastCart(t("cgPreNone", { q: String(was).slice(0, 40) }), 4500), 300);
  }
  const n = cartCount();
  // Façon appli de livraison : onglets collants, lignes d'articles avec grande image, panier flottant en bas
  // (Plus de rangée « Les incontournables » : elle répétait les premiers articles du menu, en doublon — demande du patron)
  const head = `${cats.length > 1 && !cq ? `<div class="cg-cats" role="tablist">${sections.filter(x => x.title).map(x =>
      `<button type="button" class="cg-tab" data-cg-cat="${UI.esc(x.id)}">${UI.esc(x.title)}</button>`).join("")}</div>` : ""}`;
  // Le champ de recherche est posé une seule fois par commerce (il garde le clavier et ce qui est tapé)
  if (box.dataset.shell !== state.shop.code + I18N.lang) {
    box.innerHTML = `<div class="cg-stores-w"></div><div class="cg-head"><div class="cg-srow"><button type="button" class="cg-shopsw hidden" data-cg-sw aria-expanded="false"></button><label class="cg-search"><span aria-hidden="true">🔍</span><input type="search" data-cg-q enterkeyhint="search" autocomplete="off" /><button type="button" class="cg-qmic" data-cg-mic aria-label="${UI.esc(t("cgVoice"))}">${HV_MIC}</button></label></div><div class="cg-swlist hidden"></div><button type="button" class="cg-voice" data-cg-mic><span class="cv-ic">${HV_MIC}</span><span class="cv-t"><b>${UI.esc(t("cgVoice"))}</b><small>${UI.esc(t("cgVoiceS"))}</small></span><i aria-hidden="true">›</i></button><div class="cg-head-tabs"></div></div><div class="cg-body"></div>`;
    box.dataset.shell = state.shop.code + I18N.lang; box.dataset.html = ""; box.dataset.head = "";
    state.cgQ = state.cgQNext || ""; state.cgQNext = ""; state.cgQPre = !!state.cgQ; state.cgQPreFilled = false;
    if (state.cgQ) box.querySelector("[data-cg-q]").value = state.cgQ;
  }
  const qIn = box.querySelector("[data-cg-q]");
  qIn.placeholder = t("cgSearch", { name: /^HOP/.test(state.shop.code || "") ? mgShort(state.shop.name) : UI.bi(state.shop.name) });
  if (box.dataset.head !== head) { box.querySelector(".cg-head-tabs").innerHTML = head; box.dataset.head = head; }
  // La règle dite clairement (patron, 09/11) : la commande est chez CE magasin ; un autre magasin s'y ajoute, avec sa livraison en plus
  let rule = "";
  if (proShopOn() && !state.shop.demo && catalogOn()) {
    let oth = [];
    try { oth = multiList(); } catch (e) { oth = []; }
    rule = `<div class="cg-rule cg-rule-1"><span>${escHop(t("cgRuleS", { fee: money(addonPrice()), km: addonKm() }))}</span>${oth.length ? `<span class="cg-rule-oth">${escHop(t("cgRuleOth", { list: oth.map(m => `${mgShort(m.name)} (${m.count})`).join(", ") }))}</span>` : ""}</div>`;
  }
  // Laline… (patron, 15/11) : la liste montre les meilleures ventes, mais on achète tout ce que le client veut dans la boutique
  const anyTip = (CONFIG.hopAnyItem || []).includes(String(state.shop.code || "").toUpperCase()) ? `<div class="cg-any">🛍️ ${escHop(t("cgAnyItem"))}</div>` : "";
  // Nos magasins (patron, 19/11 : « savoir que ces produits viennent de Victory, et qu'il y a plein d'autres boutiques ») :
  // en haut du catalogue d'une boutique HOP!, le magasin où l'on est (en bleu nuit) et les autres, à un toucher
  const stores = isHopShop(state.shop) && !cq ? (state.showcase || []).filter(x => isHopShop(x) && x.code !== "HOPLALINE") : [];
  const storeBar = stores.length > 1 ? `<div class="cg-stores"><small>${escHop(t("cgStores"))}</small><div class="cg-st-row">${[stores.find(x => x.code === state.shop.code) || state.shop].concat(stores.filter(x => x.code !== state.shop.code)).map(x => {
      const lg = UI.safeImg(x.logo);
      return `<button type="button" class="cg-st${x.code === state.shop.code ? " on" : ""}" data-cg-store="${UI.esc(x.code)}"><span class="cg-st-lg">${lg ? `<img src="${lg}" alt="" />` : `<b>${UI.esc(mgShort(x.name).slice(0, 1))}</b>`}</span><bdi>${UI.esc(mgShort(x.name))}</bdi></button>`; }).join("")}</div></div>` : "";
  // (patron, 21/11 : « si on ne remonte pas tout en haut, on ne voit pas qu'on est chez Rami Lévy ni les autres magasins ») :
  // le magasin est dans la barre qui reste en haut, collé à la recherche ; un toucher ouvre la liste de nos magasins
  const swB = box.querySelector("[data-cg-sw]"), swL = box.querySelector(".cg-swlist");
  if (swB && swL) {
    const others = (state.showcase || []).filter(x => !isHopShop(x) && !x.demo && x.code !== state.shop.code);
    const many = !state.shop.demo && (stores.length > 1 || (isHopShop(state.shop) && cq) || others.length > 0);
    swB.classList.toggle("hidden", !many);
    box.querySelector(".cg-head").classList.toggle("has-sw", many);
    if (many) {
      const all = (state.showcase || []).filter(x => isHopShop(x) && x.code !== "HOPLALINE");
      const lg0 = UI.safeImg(state.shop.logo);
      const bh = `<span class="cg-st-lg">${lg0 ? `<img src="${lg0}" alt="" />` : `<b>${UI.esc(mgShort(state.shop.name).slice(0, 1))}</b>`}</span><span class="cg-sw-t"><b><bdi>${UI.esc(mgShort(state.shop.name))}</bdi></b><small>${UI.esc(t("cgSwitch"))}</small></span><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
      if (swB.dataset.html !== bh) { swB.innerHTML = bh; swB.dataset.html = bh; }
      swB.classList.toggle("long", mgShort(state.shop.name).length > 11);
      const hopFirst = isHopShop(state.shop) ? [all.find(x => x.code === state.shop.code) || state.shop].concat(all.filter(x => x.code !== state.shop.code)) : all;
      const lh = `<small>${escHop(t("cgStores"))}</small>` + hopFirst.map(x => {
        const lg = UI.safeImg(x.logo);
        return `<button type="button" class="cg-swi${x.code === state.shop.code ? " on" : ""}" data-cg-store="${UI.esc(x.code)}"><span class="cg-st-lg">${lg ? `<img src="${lg}" alt="" />` : `<b>${UI.esc(mgShort(x.name).slice(0, 1))}</b>`}</span><bdi>${UI.esc(mgShort(x.name))}</bdi>${x.code === state.shop.code ? `<i aria-hidden="true">✓</i>` : ""}</button>`; }).join("")
        // Tous les autres commerces (patron, 21/11 : « dommage qu'on ne voie pas tous les magasins »)
        + (others.length ? `<small class="cg-sw-h2">${UI.esc(t("cgAllShops"))}</small>` + others.map(x => {
          const lg = UI.safeImg(x.logo);
          return `<button type="button" class="cg-swi" data-cg-store="${UI.esc(x.code)}"><span class="cg-st-lg">${lg ? `<img src="${lg}" alt="" loading="lazy" />` : `<b>${UI.esc(mgShort(UI.bi(x.name)).slice(0, 1))}</b>`}</span><bdi>${escHop(UI.bi(x.name))}</bdi></button>`; }).join("") : "");
      if (swL.dataset.html !== lh) { swL.innerHTML = lh; swL.dataset.html = lh; }
      qIn.placeholder = t("cgFind");
    } else swL.classList.add("hidden");
  }
  const sw = box.querySelector(".cg-stores-w"); if (sw && sw.dataset.html !== storeBar) { sw.innerHTML = storeBar; sw.dataset.html = storeBar; }
  const html = `${state.boss ? bossBar() : ""}${payTop()}${anyTip}${itemsTip()}${nearTip()}${shopNoPay() ? noPayMini() : ""}
    ${cq && !sections.length && !isRlShop() ? `<p class="cg-none">${UI.esc(t("cgNone", { q: state.cgQ.trim() }))}</p><div class="cg-else" id="cgElse" data-q="${UI.esc(state.cgQ.trim())}"></div>` : ""}
    ${sections.map(sec => `${sec.title ? `<h4 class="cg-sec" data-cg-sec="${UI.esc(sec.id)}">${UI.esc(sec.title)}</h4>` : ""}<div class="cg-grid${tileShop() ? " cg-tiles" : ""}${grocShop() ? " cg-pa" : ""}${tileShop() && sec.items.length === 1 ? " cg-one" : ""}">${sec.items.map(p => {
      // Taille ou boisson à choisir : le « + » ouvre la fiche de l'article
      const q = groupQty(p), multi = sizesOf(p).length > 1 || needsDrink(p), photo = UI.safeImg(p.photo);
      const bm = bossEditOn() && (state.bossMap || {})[p.id];
      return `<div class="cg-item${p.available ? "" : " off"}${q ? " in" : ""}${bm ? " boss-ch" : ""}${!photo ? " nopic" : ""}${!photo && svcIcon(p) ? " has-ic" : ""}" data-cg-open="${UI.esc(p.id)}">
        <div class="cg-info"><b>${q ? `<em class="cg-n"><bdi>${q}×</bdi></em> ` : ""}<bdi>${UI.esc(UI.bi(baseOf(p)))}</bdi></b>${p.description && !isMatTxt(p.description) && !(grocShop() && promoOf(p)) ? `<small>${UI.esc(UI.bi(p.description))}</small>` : ""}${grocShop() && !multi ? cgPaPrice(p) : `<span class="cg-price">${UI.esc(groupPrice(p))}</span>`}${multi ? `<span class="cg-sizes">${UI.esc(sizesOf(p).map(x => UI.bi(sizeOf(x))).join(" · "))}</span>` : ""}${tileShop() ? tileMeta(p, multi) : ""}</div>
        <div class="cg-pic">${photo ? `<img src="${photo}"${UI.imgCors(photo)} alt="" loading="lazy" />` : document.documentElement.classList.contains("d5") ? svcIcon(p) : shopArt(p)}
        ${p.available && promoOf(p) ? `<em class="cg-promo${promoOf(p).lot > 1 ? " lot" : ""}"><bdi>${UI.esc(grocShop() ? `−${promoOf(p).off} %` : promoTag(promoOf(p)))}</bdi></em>` : ""}
        ${bossEditOn() ? `<button type="button" class="cg-boss" data-boss-edit="${UI.esc(p.id)}" aria-label="Modifier">${PEN_IC}</button>` : ""}
        ${!p.available ? `<span class="cg-out">${bossEditOn() ? "🙈 Masqué" : UI.esc(t(UI.isService(state.shop) ? "cgOutSvc" : "cgOut"))}</span>`
          : multi ? `<button type="button" class="cg-plus" data-cg-pick="${UI.esc(p.id)}" aria-label="${UI.esc(t("cgAdd"))}">${q ? `<b>${q}</b>` : "+"}</button>`
          : q ? `<span class="cg-qty"><button type="button" data-cg-minus="${UI.esc(p.id)}" aria-label="−">−</button><b>${q}</b><button type="button" data-cg-plus="${UI.esc(p.id)}" aria-label="+">+</button></span>`
          : `<button type="button" class="cg-plus" data-cg-plus="${UI.esc(p.id)}" aria-label="${UI.esc(t("cgAdd"))}">+</button>`}</div>
      </div>`;
    }).join("")}</div>`).join("")}
    ${rule}
    ${(state.shop.pay_link || state.shop.pay_bit) && proShopOn() ? `<div class="pay2">
        <b>${UI.esc(t("pay2Title"))}</b>
        <p><i>1</i><span>${UI.esc(t("pay2Goods", { name: UI.bi(state.shop.name), amount: n ? money(cartTotal()) : "" }))}</span></p>
        <p><i>2</i><span>${UI.esc(t("pay2Ride"))}</span></p>
        <small>${UI.esc(t("pay2Note"))}</small></div>`
      : shopCashOnly() ? ""
      : shopCashOnly() ? `<div class="pay2 pay1"><b>${UI.esc(t("pay1Title"))}</b><p><i>💵</i><span>${UI.esc(t("pay1Body", { amount: n ? money(cartTotal()) : "" }))}</span></p></div>`
      : shopNoPay() ? `<p class="cg-pay">${UI.esc(t("nopayShort", { name: UI.bi(state.shop.name) }))}</p>`
      : `<p class="cg-pay">${UI.esc(t("cgPayShop", { name: UI.bi(state.shop.name) }))}</p>`}
    ${n && hopBuyOn() ? hopMeter(n) : ""}
    ${n ? `<button type="button" class="cg-cart" data-cg-go><span class="cg-cart-n">${n}</span><b>${UI.esc(t("cgSee"))}</b><span>${UI.esc(money(cartTotal()))}</span></button>`
      : ""}`;   // (patron 22/11) plus de « Touchez + pour ajouter un article » : on gagne de la place
  // Redessiné seulement si quelque chose a changé (un toucher n'est jamais perdu)
  if (box.dataset.html !== html) { box.querySelector(".cg-body").innerHTML = html; box.dataset.html = html; }
  if (isRlShop()) { const rl = box.querySelector(".cg-rl"); if (!rl || rl.dataset.q !== String(state.cgQ || "").trim()) { clearTimeout(rlAllT); rlAllT = setTimeout(rlAllFill, 200); } }
  else { const rl = box.querySelector(".cg-rl"); if (rl) rl.remove(); }
  if (state.findItem) {
    const id = state.findItem; state.findItem = null;
    // Produit touché dans la recherche de l'accueil : sa fiche s'ouvre tout de suite (photo, prix, Ajouter)
    if (state.findOpen) { state.findOpen = false; if (cgProducts().some(p => p.id === id)) setTimeout(() => { state.focusAfter = id; openItem(id); }, 250); }
    requestAnimationFrame(() => { const el = box.querySelector(`.cg-item[data-cg-open="${CSS.escape(id)}"]`) || box.querySelector(`[data-cg-open="${CSS.escape(id)}"]`); if (el) { el.classList.add("cg-found"); el.scrollIntoView({ block: "center", behavior: "smooth" }); setTimeout(() => el.classList.remove("cg-found"), 4000); } });
  }
  // Les onglets restent collés juste sous la barre du haut (« ‹ Accueil · Ma commande »)
  const bar = ["#viewBar", ".topbar"].map(q => document.querySelector(q)).find(el => el && el.offsetHeight);
  if (bar) box.style.setProperty("--cg-top", (parseFloat(getComputedStyle(bar).top) || 0) + bar.offsetHeight - 1 + "px");
  syncCgTabs();
}
// Boutique HOP! : le livreur fait les courses → 24 articles au plus et la place du top case (comme les rayons) ;
// un article de trop n'est pas ajouté, on le dit
const hopPlaces = () => cartLines().reduce((n, l) => n + l.qty * Store.hopPlace(l.p.name), 0) + 2 * hopExtraUnits();
function hopCartFix(id) {
  if (!hopBuyOn() || !state.cart[id]) return;
  let cut = false;
  while (state.cart[id] > 0 && (cartCount() > PI.max || hopPlaces() > PI.topcase)) { state.cart[id]--; cut = true; }
  if (!state.cart[id]) delete state.cart[id];
  if (cut) toastCart(t("phFull"));
}
// Jauge sous le panier : articles (6 compris, puis +2 ₪ l'article) et place prise dans le top case
function hopMeter(n) {
  n += hopExtraUnits();
  const place = Math.min(100, Math.round(hopPlaces() / PI.topcase * 100)), extra = Math.max(0, n - HOP_INC), each = PI.extraCourier + PI.extraHop;
  const lvl = place >= 100 || n >= PI.max ? "full" : place >= 75 || n > HOP_INC ? "warn" : "ok";
  return `<div class="ph-meter hop-meter ${lvl}"><div class="pm-row"><b>🛵 ${UI.esc(t("phTopcase", { p: place }))}</b><span>${UI.esc(t("phCount", { n, max: PI.max }))}</span></div>
    <div class="pm-bar"><i style="width:${place}%"></i></div>
    <small>${UI.esc(extra ? t("phExtra", { n: extra, each, inc: HOP_INC }) : t("phIncluded", { inc: HOP_INC, each, max: PI.max }))}</small></div>`;
}
// Onglet allumé = la rubrique en cours de lecture
const cgEdge = () => { const h = $("#catalogBox .cg-head"); return h ? (parseFloat(getComputedStyle(h).top) || 0) + h.offsetHeight + 12 : 0; };
function syncCgTabs() {
  // Le bloc recherche + rubriques se colle juste sous les barres du haut (leur vraie position à l'écran)
  const cb = $("#catalogBox");
  if (cb && cb.querySelector(".cg-head")) {
    const low = ["#viewBar", ".topbar"].map(q => document.querySelector(q)).filter(el => el && el.offsetHeight && /fixed|sticky/.test(getComputedStyle(el).position))
      .reduce((m, el) => Math.max(m, el.getBoundingClientRect().bottom), 0);
    if (low > 0) cb.style.setProperty("--cg-top", Math.round(low) - 1 + "px");
  }
  const tabs = $("#catalogBox .cg-cats");
  if (!tabs) return;
  const secs = [...$("#catalogBox").querySelectorAll("[data-cg-sec]")], edge = cgEdge();
  const cur = secs.filter(h => h.getBoundingClientRect().top <= edge + 40).pop() || secs[0];
  tabs.querySelectorAll(".cg-tab").forEach(b => {
    const on = !!cur && b.dataset.cgCat === cur.dataset.cgSec;
    if (on && !b.classList.contains("on")) {
      const r = b.getBoundingClientRect(), tr = tabs.getBoundingClientRect();
      if (r.left < tr.left) tabs.scrollLeft += r.left - tr.left - 12; else if (r.right > tr.right) tabs.scrollLeft += r.right - tr.right + 12;
    }
    b.classList.toggle("on", on);
  });
}
let cgTick = 0;
addEventListener("scroll", () => { if (!cgTick) cgTick = requestAnimationFrame(() => { cgTick = 0; syncCgTabs(); }); }, { passive: true });
$("#catalogBox").addEventListener("input", e => {
  if (!e.target.matches("[data-cg-q]")) return;
  e.stopPropagation();
  state.cgQ = e.target.value; state.cgQPre = false;
  renderCatalog();
  clearTimeout(cgElseT); cgElseT = setTimeout(cgElseFill, 350);
  clearTimeout(rlAllT); rlAllT = setTimeout(rlAllFill, 350);
});
// « Dans tout le magasin Rami Lévy » (patron, 10/11 : rien ne doit manquer) : sous les promos, tout le magasin (prix officiels),
// cherché côté serveur. « Ajouter » met la ligne dans la commande (le livreur l'achète au magasin, prix ≈ indiqué).
var RL_CODE = "HOPRAMILEVY", rlAllT = null, rlAllSeq = 0;
// Boutiques dont on a tout le magasin (prix officiels) : la recherche cherche aussi « dans tout le magasin »
const FULL_FIND = { HOPRAMILEVY: "rlFind", HOPLAHAV: "lahavFind", HOPVICTORY: "vicFind", HOPYOHANANOF: "yohananofFind", HOPOSHERAD: "osheradFind", HOPTIVTAAM: "tivtaamFind", HOPUNIVERSE: "universeFind", HOPSHUFERSAL: "shufersalFind" };
function isRlShop() { return !!(state.shop && FULL_FIND[state.shop.code]); }
const rlPh = c => `https://img.rami-levy.co.il/product/${encodeURIComponent(c)}/small.jpg`;
const rlRow = (x, attr) => `<div class="cg-else-row rl-row"><span class="cr-pic"><img src="${UI.esc(x.ph || rlPh(x.c))}" alt="" loading="lazy" onerror="this.replaceWith(document.createTextNode('🛒'))" /></span>
  <span class="cg-else-txt"><b><bdi dir="rtl">${UI.esc(x.n)}</bdi></b><small>${UI.esc(x.w ? t("rlKg") : t("rlUnit"))}</small></span>
  <em>${UI.esc(money(x.p))}</em><button type="button" class="btn btn-sm" ${attr}>${UI.esc(t("cgElseAdd"))}</button></div>`;
async function rlAllFill() {
  const box = $("#catalogBox");
  if (!box || !isRlShop()) return;
  let el = box.querySelector(".cg-rl");
  if (!el) { el = document.createElement("div"); el.className = "cg-rl"; const body = box.querySelector(".cg-body"); if (!body) return; body.after(el); }
  const q = String(state.cgQ || "").trim(), seq = ++rlAllSeq;
  if (phNorm(q).length < 2) { el.innerHTML = ""; el.dataset.q = ""; return; }
  if (el.dataset.q === q) return;
  el.innerHTML = `<p class="cg-else-wait">${UI.esc(t("cgElseWait"))}</p>`;
  const list = await Store[FULL_FIND[state.shop.code] || "rlFind"](q, 20);
  if (seq !== rlAllSeq || !isRlShop()) return;
  el.dataset.q = q; state.rlAll = list;
  el.innerHTML = list.length ? `<div class="cg-else"><b class="cg-else-t">🔎 ${UI.esc(t("rlAllT", { name: d4Nm(state.shop) }))}</b><small class="rl-sub">${UI.esc(t("rlAllS"))}</small>${list.map((x, i) => rlRow(x, `data-rl-add="${i}"`)).join("")}</div>`
    : `<p class="cg-else-wait">${UI.esc(t("rlAllNo", { q, name: d4Nm(state.shop) }))}</p>`;
}
function rlAddExtra(x, btn) {
  if (!x) return;
  state.extras = (state.extras || []).filter(Boolean).concat([{ n: x.n, q: 1, p: Number(x.p) || null, ph: x.ph || rlPh(x.c), e: "🛒" }]);
  extrasNote(); renderQuote(); saveDraft(); cartPersist(); renderCartIcon();
  if (btn) { btn.textContent = "✓"; btn.disabled = true; }
  toastCart(t("rlAdded", { item: x.n }));
}
// Depuis un autre magasin : la ligne part dans le panier Rami Lévy (gardé, comme « autre magasin »), elle revient en entrant chez Rami Lévy
function rlAddOther(x, btn) {
  if (!x) return;
  const sc = (state.showcase || []).find(s => s.code === RL_CODE) || null, nm = String(UI.bi((sc && sc.name) || "HOP! chez Rami Lévy"));
  const m = state.multi[RL_CODE] || { cart: {}, lines: [], count: 0, total: 0, mods: {}, note: "" };
  m.rlx = (m.rlx || []).concat([{ n: x.n, q: 1, p: Number(x.p) || null, ph: rlPh(x.c), e: "🛒" }]);
  m.lines = (m.lines || []).concat([{ n: x.n, q: 1, ph: rlPh(x.c) }]); m.count = (m.count || 0) + 1; m.total = (Number(m.total) || 0) + (Number(x.p) || 0);
  state.multi[RL_CODE] = Object.assign(m, { code: RL_CODE, name: nm, short: nm.split(" · ")[0], lat: sc && sc.lat, lon: sc && sc.lon, price: sc ? proPrice(sc) : null, at: Date.now() });
  multiSave(); renderMulti(); renderCartIcon();
  if (btn) { btn.textContent = "✓"; btn.disabled = true; }
  toastCart(t("cgElseAdded", { shop: nm.split(" · ")[0] }));
}
$("#catalogBox").addEventListener("click", e => {
  const b = e.target.closest("[data-rl-add]"), o = e.target.closest("[data-else-rl]");
  if (b) { e.preventDefault(); e.stopPropagation(); return rlAddExtra((state.rlAll || [])[Number(b.dataset.rlAdd)], b); }
  if (o) { e.preventDefault(); e.stopPropagation(); return rlAddOther(((state.cgElse || {}).rl || [])[Number(o.dataset.elseRl)], o); }
});
// Pas dans ce magasin : on cherche ailleurs sur HOP! (patron, 08/11), marqué « autre magasin » (+10 ₪), ou dans les
// courses HOP! (le livreur le prend au plus près). « Ajouter » le met dans le bon panier : rien n'est perdu.
let cgElseT = null, cgElseSeq = 0;
async function cgElseFill() {
  const el = $("#cgElse");
  if (!el || !state.shop) return;
  const q = el.dataset.q || "", code = state.shop.code, seq = ++cgElseSeq;
  if (phNorm(q).trim().length < 2) return;
  el.innerHTML = `<p class="cg-else-wait">${UI.esc(t("cgElseWait"))}</p>`;
  let prods = [];
  try { prods = (await Store.productsSearch(q)) || []; } catch (e) { prods = []; }
  if (seq !== cgElseSeq || !$("#cgElse") || !state.shop || state.shop.code !== code) return;
  // (ici on cherche large : le mot tapé au début d'un mot du nom suffit, « confiture » trouve « Confiture de fraises »)
  const sc = mgScorer(q), nq = phNorm(q).trim();
  const hit = p => { const a = phNorm(UI.bi(p.name)); for (let k = a.indexOf(nq); k >= 0; k = a.indexOf(nq, k + 1)) if (k === 0 || /[\s(/'·-]/.test(a[k - 1])) return true; return false; };
  const list = prods.filter(p => p.code && p.code !== code && !/restaurant|resto|cafe|traiteur/i.test(p.kind || "") && (sc(p) > 0 || hit(p))).sort((a, b) => sc(b) - sc(a)).slice(0, 4);
  const r = (rayonHits(q, 1)[0] || null);
  let rl = [];
  if (!r) { try { rl = (await Store.rlFind(q, 3)) || []; } catch (e) { rl = []; } }
  if (seq !== cgElseSeq || !$("#cgElse") || !state.shop || state.shop.code !== code) return;
  state.cgElse = { list, r, rl };
  if (!list.length && !r && !rl.length) { $("#cgElse").innerHTML = `<p class="cg-else-wait">${UI.esc(t(hopBuyOn() ? "cgElseHop" : "cgElseNo"))}</p>`; return; }
  const row = (ph, name, sub, price, attr) => `<div class="cg-else-row"><span class="cr-pic">${ph}</span><span class="cg-else-txt"><b><bdi>${UI.esc(name)}</bdi></b><small>${sub}</small></span>
    ${price ? `<em>${UI.esc(price)}</em>` : ""}<button type="button" class="btn btn-sm" ${attr}>${UI.esc(t("cgElseAdd"))}</button></div>`;
  $("#cgElse").innerHTML = `<b class="cg-else-t">${escHop(t("cgElseT", { name: shopShortName() }))}</b>`
    + list.map((c, i) => { const ph = UI.safeImg(c.photo), sh = String(UI.bi(c.shop || c.code)).split(" · ")[0], f = multiFee({ code: c.code });
      return row(ph ? `<img src="${UI.esc(ph)}" alt="" loading="lazy" />` : "🛍️", UI.bi(c.name), `${escHop(t("cgElseShop", { shop: sh }))} · <b>${UI.esc(t("cgElseFee", { fee: money(f.price) }))}</b>`, money(Number(c.price) || 0), `data-else-shop="${i}"`); }).join("")
    + (r ? row((UI.safeImg(r.i.photo) || r.i.img) ? `<img src="${UI.esc(UI.safeImg(r.i.photo) || `img/qc/${r.i.img}.webp`)}" alt="" loading="lazy" />` : UI.esc(r.i.e || "🛒"),
        phName(r.i), escHop(t("cgElseNear")), rayPrice(r.i) ? "≈ " + money(rayPrice(r.i)) : "", `data-else-near="1"`) : "")
    + rl.map((x, i) => rlRow(x, `data-else-rl="${i}"`).replace('<small>', `<small>${escHop(t("rlNear"))} · <b>${UI.esc(t("cgElseFee", { fee: money(multiFee({ code: RL_CODE }).price) }))}</b> · `)).join("");
}
// Article d'un autre magasin → le panier (gardé) de ce magasin, livré avec la commande
function multiAdd(c, qty) {
  const sc = (state.showcase || []).find(x => x.code === c.code) || null, nm = String(UI.bi(c.shop || (sc && sc.name) || c.code));
  const m = state.multi[c.code] || { cart: {}, lines: [], count: 0, total: 0, mods: {}, note: "" };
  m.cart[c.id] = Math.min(50, (m.cart[c.id] || 0) + qty); m.lines.push({ n: UI.bi(c.name), q: qty }); m.count += qty; m.total += (Number(c.price) || 0) * qty;
  state.multi[c.code] = Object.assign(m, { code: c.code, name: nm, short: nm.split(" · ")[0], lat: sc && sc.lat, lon: sc && sc.lon, price: sc ? proPrice(sc) : null, at: Date.now() });
  multiSave(); renderMulti(); renderCartIcon();
  return m.short;
}
// « Pris au plus près » : la ligne s'ajoute aux articles que le livreur prend sur son chemin (et à la précision)
function extrasNote() {
  const ex = (state.extras || []).filter(Boolean);
  const cur = form.shop_order.value.trim().split("\n").filter(x => x && !x.startsWith(t("mgAlso")) && !ex.some(y => x.startsWith(`${y.q > 1 ? y.q + " × " : ""}${y.n}`))).join("\n");
  const lines = ex.map(x => `${x.q > 1 ? x.q + " × " : ""}${x.n}${x.p ? ` (≈ ${money(x.p)})` : ""}`);
  form.shop_order.value = (cur ? cur + "\n" : "") + (lines.length ? t("mgAlso") + "\n" + lines.join("\n") : "");
  form.shop_order.dispatchEvent(new Event("input", { bubbles: true }));
}
$("#catalogBox").addEventListener("click", e => {
  const a = e.target.closest("[data-else-shop]"), b = e.target.closest("[data-else-near]");
  if ((!a && !b) || !state.cgElse) return;
  e.preventDefault(); e.stopPropagation();
  if (a) {
    const c = state.cgElse.list[Number(a.dataset.elseShop)];
    if (!c) return;
    const nm = multiAdd(c, 1);
    a.textContent = "✓"; a.disabled = true;
    toastCart(t("cgElseAdded", { shop: nm }));
  } else {
    const r = state.cgElse.r;
    if (!r) return;
    state.extras = (state.extras || []).concat([{ n: phName(r.i), q: 1, p: rayPrice(r.i), ph: UI.safeImg(r.i.photo) || (r.i.img ? `img/qc/${r.i.img}.webp` : ""), e: r.i.e || "" }]);
    extrasNote(); renderQuote(); saveDraft();
    b.textContent = "✓"; b.disabled = true;
    toastCart(t("cgElseNearAdded"));
  }
}, true);
$("#catalogBox").addEventListener("click", e => {
  const sb = e.target.closest("[data-cg-sw]");
  if (sb) { const l = $("#catalogBox .cg-swlist"); if (l) { const open = l.classList.toggle("hidden") === false; sb.setAttribute("aria-expanded", String(open)); } return; }
});
$("#catalogBox").addEventListener("click", e => {
  const st = e.target.closest("[data-cg-store]");
  if (!st || !state.shop || st.dataset.cgStore === state.shop.code) return;
  UI.track("store_switch", { shop_code: st.dataset.cgStore });
  state.shopDir = ""; loadShop(st.dataset.cgStore).then(() => { const cb = $("#catalogBox"); if (cb) window.scrollTo({ top: Math.max(0, cb.getBoundingClientRect().top + window.scrollY - 140) }); });
});
$("#catalogBox").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches("[data-cg-q]")) { e.preventDefault(); e.target.blur(); } });
$("#catalogBox").addEventListener("click", e => {
  const be = e.target.closest("[data-boss-edit]"), bt = e.target.closest("[data-boss-toggle]");
  if (be) { e.preventDefault(); e.stopPropagation(); return bossEdit(be.dataset.bossEdit); }
  if (bt) { e.preventDefault(); state.bossEdit = !bossEditOn(); return renderCatalog(); }
  const b = e.target.closest("button");
  if (!b) { const card = e.target.closest("[data-cg-open]"); if (card && !vtOpenFor(card.dataset.cgOpen)) openItem(card.dataset.cgOpen); return; }
  // « Voir la commande » : le panier s'ouvre (articles, quantités, total), puis « Continuer »
  if (b.dataset.cgGo != null) return openCart();
  if (b.dataset.cgCat != null) {
    const h = $("#catalogBox").querySelector(`[data-cg-sec="${CSS.escape(b.dataset.cgCat)}"]`);
    if (h) scrollTo({ top: scrollY + h.getBoundingClientRect().top - cgEdge() + 4, behavior: "smooth" });
    return;
  }
  if (b.dataset.cgPick) return openItem(b.dataset.cgPick);
  if (b.dataset.cgPlus) { const before = cartCount(); state.cart[b.dataset.cgPlus] = Math.min(50, (state.cart[b.dataset.cgPlus] || 0) + 1); hopCartFix(b.dataset.cgPlus);
    if (hopBuyOn() && before === HOP_INC && cartCount() > HOP_INC) { const PI = CONFIG.pricing.purchaseItems || {}; toastCart(t("itemsToast", { inc: HOP_INC, each: money((PI.extraCourier || 1) + (PI.extraHop || 1)) })); } }
  else if (b.dataset.cgMinus) state.cart[b.dataset.cgMinus] = Math.max(0, (state.cart[b.dataset.cgMinus] || 0) - 1);
  else return;
  renderCatalog();
  renderQuote();
  saveDraft();  cartPersist();
});

// Fiche article façon « compose ton plat » (patron, 09/11, comme la vidéo « Build your ceviche ») :
// un onglet par choix (taille, goût, boisson, accompagnement, en plus, personnaliser) avec son compteur,
// et des vignettes rondes (photo ou pastille, nom, prix, ✓). Les data-it-* restent ceux d'avant (mêmes clics).
const ITB_IMG = { fries: "img/mcd/frites.webp", potato: "img/mcd/potato.webp", cauli: "img/mcd/choufleur.webp", rings: "img/mcd/rondelles.webp", fuze: "img/mcd/the.webp", orange: "img/mcd/jusorange.webp" };
const ITB_DRINK = { coke: ["#E41E2B", "🥤"], zero: ["#262626", "🥤"], sprite: ["#1FA34A", "🥤"], fanta: ["#FF8A00", "🥤"], grape: ["#7B3FA0", "🍇"], soda: ["#4FA3D9", "🫧"], water: ["#2F7FD8", "💧"] };
const ITB_FLAVOR = { steak: "🌯", crispy: "🍗", hot: "🌶️" };
const ITB_MOD = { onion: "🧅", pickle: "🥒", ketchup: "🥫", mustard: "🟡", sauce: "🥣", lettuce: "🥬", tomato: "🍅", cheese: "🧀" };
const itbOpt = o => `<button type="button" class="itb-opt${o.on ? " on" : ""}${o.x ? " x" : ""}" ${o.role ? `role="radio" aria-checked="${!!o.on}"` : `aria-pressed="${!!o.on}"`} ${o.attr}>
  <span class="itb-pic"${o.bg ? ` style="background:${o.bg}"` : ""}>${o.img ? `<img src="${UI.esc(o.img)}"${UI.imgCors(o.img)} alt="" loading="lazy" />` : `<i>${o.emo || "🍽️"}</i>`}${o.on ? `<em>${o.x ? "✕" : "✓"}</em>` : ""}</span>
  <b><bdi>${UI.esc(o.name)}</bdi></b>${o.price ? `<small><bdi>${UI.esc(o.price)}</bdi></small>` : ""}</button>`;
function itGroups(p) {
  const g = [];
  if (sizesOf(p).length > 1) g.push({ k: "size", lbl: t("itbSize"), head: t("itSize"), one: true, n: 1, ok: true,
    opts: sizesOf(p).map(x => itbOpt({ attr: `data-it-size="${UI.esc(x.id)}"`, role: 1, on: x.id === p.id, img: UI.safeImg(x.photo), emo: "📏", name: UI.bi(sizeOf(x)), price: UI.money(x.price) + (state.cart[x.id] ? ` · ${state.cart[x.id]}×` : "") })) });
  if (!p.available) return g;
  const ch = choicesFor(p);
  if (ch) { const n = (item.ch || []).length;
    g.push({ k: "ch", lbl: t("chLbl"), head: t("chTitle", { n: ch.max }), req: true, n, ok: n > 0 || !!(item.note || "").trim(), need: t("chNeed"), note: true, notePh: t("chNotePh"),
      opts: ch.list.map(([k]) => itbOpt({ attr: `data-it-ch="${k}"`, on: (item.ch || []).includes(k), emo: ch.emo, name: choiceName(ch, k) })) }); }
  for (let i = 0; i < flavorCount(p); i++) {
    const v = (item.flavors || [])[i];
    g.push({ k: "fl" + i, lbl: t("flavorLbl") + (flavorCount(p) > 1 ? ` ${i + 1}` : ""), head: t("flavorTitle"), one: true, req: true, n: v ? 1 : 0, ok: !!v, need: t("flavorNeed"),
      opts: TORT_FLAVORS.map(([k]) => itbOpt({ attr: `data-it-flavor="${i}:${k}"`, role: 1, on: v === k, emo: ITB_FLAVOR[k], name: flavorName(k) })) });
  }
  if (needsDrink(p)) g.push({ k: "drink", lbl: t("drinkLbl"), head: t("drinkTitle"), one: true, req: true, n: item.drink ? 1 : 0, ok: !!item.drink, need: t("drinkNeed"),
    opts: menuDrinks().map(([k]) => { const a = drinkAddon(k), d = ITB_DRINK[k];
      return itbOpt({ attr: `data-it-drink="${k}"`, role: 1, on: item.drink === k, img: ITB_IMG[k], emo: d && d[1], bg: d && !ITB_IMG[k] ? `radial-gradient(circle at 35% 30%, ${d[0]}bb, ${d[0]})` : "", name: drinkName(k), price: a ? "+" + money(a.price) : t("itbIncl") }); }) });
  if (needsSide(p) && menuSides().length > 1) g.push({ k: "side", lbl: t("sideLbl"), head: t("sideTitle"), one: true, n: 1, ok: true,
    opts: menuSides().map(([k]) => { const a = addonOf(MENU_SIDES, k);
      return itbOpt({ attr: `data-it-side="${k}"`, role: 1, on: (item.side || "fries") === k, img: ITB_IMG[k], emo: "🍟", name: optName(MENU_SIDES, k), price: a ? "+" + money(a.price) : t("itbIncl") }); }) });
  if (needsSide(p) && menuExtras().length) g.push({ k: "extra", lbl: t("extraLbl"), head: t("extraTitle"), n: (item.extras || []).length, ok: true,
    opts: menuExtras().map(([k]) => { const a = addonOf(MENU_EXTRAS, k);
      return itbOpt({ attr: `data-it-extra="${k}"`, on: (item.extras || []).includes(k), img: ITB_IMG[k], emo: "➕", name: optName(MENU_EXTRAS, k), price: "+" + money(a.price) }); }) });
  if (modsFor(p)) g.push({ k: "mods", lbl: t("itbMods"), head: t("modTitle"), n: (item.off || []).length, ok: true, note: true,
    opts: shopMods(p).map(k => itbOpt({ attr: `data-it-mod="${k}"`, x: true, on: (item.off || []).includes(k), emo: ITB_MOD[k], name: `${t("modNo")} ${modLbl(k)}` })) });
  return g;
}
function itBuilder(p) {
  const g = itGroups(p);
  if (!g.length) return "";
  if (!g.some(x => x.k === item.tab)) item.tab = (g.find(x => x.req && !x.ok) || g[0]).k;
  const cur = g.find(x => x.k === item.tab);
  const tabs = g.length > 1 ? `<div class="itb-tabs" role="tablist">${g.map(x => `<button type="button" role="tab" aria-selected="${x.k === cur.k}" class="itb-tab${x.k === cur.k ? " on" : ""}${item.needDrink && x.req && !x.ok ? " miss" : ""}" data-it-tab="${x.k}">${UI.esc(x.lbl)}${x.n ? `<i>${x.one ? "✓" : x.n}</i>` : x.req ? `<i class="req">!</i>` : ""}</button>`).join("")}</div>`
    : `<p class="it-size-h">${UI.esc(cur.head)}</p>`;
  return `<div class="itb">${tabs}${cur.req && !cur.ok ? `<p class="${item.needDrink ? "it-need" : "itb-req"}">${UI.esc(item.needDrink ? cur.need : t("itbReq"))}</p>` : ""}
    ${cur.opts.length ? `<div class="itb-row" role="${cur.one ? "radiogroup" : "group"}">${cur.opts.join("")}</div>` : ""}
    ${cur.note ? `<input class="it-note" data-it-note maxlength="80" placeholder="${UI.esc(cur.notePh || t("modNotePh"))}" value="${UI.esc(item.note || "")}" />` : ""}</div>`;
}
// Fiche article : « Dans le même rayon » et « Souvent pris avec » (patron, 10/11 : faire acheter plus, comme les grandes applis).
// Même rayon = même catégorie ; souvent pris avec = paires simples (pâtes → sauce, café → lait…), sinon d'autres rayons.
// Boutiques promo (Rami Lévy, BOOOM) : les plus grosses réductions d'abord, avec le badge « −40 % ».
const RECO_PAIRS = [
  [/p[aâ]tes|spaghetti|pasta|nouilles|פסטה|ספגטי|אטריות/i, /sauce tomate|sauces tomate|tomates concass|tomates en morceaux|r[aâ]p[ée]e?|parmesan|רוטב עגבניות|מגורד|פרמזן/i],
  [/caf[ée]|capsules|קפה|קפסולות/i, /\blait\b|biscuit|petits-beurre|חלב|עוגיות|פתי בר/i],
  [/\bth[ée]\b|infusion|תה|חליטות/i, /biscuit|gaufrette|miel|עוגיות|וופל|דבש/i],
  [/c[ée]r[ée]ales|corn.?flakes|muesli|דגני|קורנפלקס|מיזלי/i, /\blait\b|boisson lact|yaourt|חלב|יוגורט/i],
  [/\bpain|baguette|pita|tortilla|לחם|חלה|פיתה|טורטיה/i, /beurre|fromage|labn[ée]|houmous|confiture|חמאה|גבינה|לאבנה|חומוס|ריבה/i],
  [/chips|bamba|bisli|doritos|bretzel|pop-corn|במבה|ביסלי|צ'יפס|דוריטוס|בייגלה/i, /coca|soda|schweppes|sprite|fanta|boisson|נורדיק|קולה|משקה/i],
  [/coca|soda|schweppes|sprite|fanta|קולה|ספרייט/i, /chips|bamba|bisli|doritos|bretzel|במבה|ביסלי|צ'יפס/i],
  [/schnitzel|nuggets|burger|hamburger|שניצל|המבורגר/i, /ketchup|pains? à hamburger|frites|קטשופ|לחמניות|צ'יפס/i],
  [/couches|pampers|huggies|חיתולים|פמפרס/i, /lingettes|talc|crème corps bébé|מגבונים|טלק/i],
  [/shampo|שמפו/i, /après-shampooing|masque|מרכך|מסכת/i],
  [/lessive|כביסה/i, /assouplissant|détachant|מרכך|מסיר כתמים/i],
  [/lave-vaisselle|מדיח/i, /lave-vaisselle|sel|rinçage|מדיח|הברקה/i],
  [/thon|טונה/i, /mayonnaise|maïs|מיונז|תירס/i],
  [/chocolat|kinder|bueno|maltesers|snickers|gaufrette|biscuit|oreo|milka|bonbons?|שוקולד|קינדר|וופל|עוגיות|סוכריות/i, /caf[ée]|\bth[ée]\b|boisson|coca|jus|קפה|תה|משקה|מיץ/i],
];
// Rayons « hors alimentaire » : on ne propose pas un spray ménager à côté d'un chocolat (et inversement)
const RECO_NONFOOD = /hygi[eè]ne|beaut[ée]|maison|m[ée]nage|b[ée]b[ée]|animaux|טיפוח|היגיינה|ניקיון|תינוק|חיות/i;
// Promo d'un produit, lue dans sa description : « 9 pour 30,00 ₪ au lieu de 44,10 ₪ » (lot) ou « 21,90 ₪ au lieu de 30 ₪ »
function promoOf(p) {
  const m = String((p && p.description) || "").match(/(?:^(\d+) pour )?(\d+(?:[.,]\d+)?) ₪ au lieu de (\d+(?:[.,]\d+)?) ₪/);
  if (!m) return null;
  const a = parseFloat(m[2].replace(",", ".")), b = parseFloat(m[3].replace(",", "."));
  return b > a && a > 0 ? { lot: m[1] ? Number(m[1]) : 1, price: a, old: b, off: Math.round((1 - a / b) * 100) } : null;
}
// « 9 pour 30 ₪ » en gros (patron, 15/11) ; sans lot : « −32 % »
const promoTag = pr => (pr.lot > 1 ? t("paLot", { n: pr.lot, price: money(pr.price) }) : `−${pr.off} %`);
const recoDisc = p => { const m = String((p && p.description) || "").match(/(\d+(?:[.,]\d+)?) ₪ au lieu de (\d+(?:[.,]\d+)?) ₪/);
  if (!m) return 0; const a = parseFloat(m[1].replace(",", ".")), b = parseFloat(m[2].replace(",", "."));
  return b > 0 && a < b ? Math.round((1 - a / b) * 100) : 0; };
// La « famille » d'un produit (patron, 10/11 : « les produits en rapport doivent être vraiment en rapport : toutes les gammes
// de lait et tout ce qui s'ensuit ») : lu sur le nom du produit lui-même, après la marque (« Tnuva · Lait 1 % » → lait ;
// « Elite · Chocolat au lait » → chocolat, pas lait). Une famille connue, sinon le premier mot (« Pâtes », « Eau », « Chips »…)
const RECO_FAM = [["coco", /^lait (de |\/ ?)?coco|^creme de coco/], ["bebe", /^lait (infantile|bebe|1er|2e)|^materna|^similac|^nutrilon/],
  ["corps", /^lait (corps|de toilette|hydratant|demaquillant)/], ["choco", /^oeufs? (surprise|en chocolat|de paques)/],
  ["lait", /^(lait|boisson lactee|shoko|cafe au lait|lben|leben)\b/],
  ["yaourt", /^(yaourt|yogourt|skyr|dessert|creme dessert|mousse|petit suisse)/], ["fromage", /^(fromage|cottage|labne|feta|mozzarella|emmental|gouda|parmesan|cheddar|brie|camembert|tzfatit|ricotta|mascarpone)/],
  ["beurre", /^(beurre|margarine)/], ["creme", /^creme (fraiche|liquide|a fouetter|aigre|epaisse|cuisine)/], ["oeufs", /^oeufs?\b/],
  ["cereales", /^(cereales|corn ?flakes|muesli|granola|flocons d'avoine)/], ["cafe", /^(cafe|capsules|nescafe|espresso)\b/], ["the", /^(the|infusion)\b/],
  ["cacao", /^(cacao|chocolat en poudre|poudre (de )?chocolat|nesquik)/], ["biscuitsec", /^(petit.?beurre|biscuits? secs?|biscottes?)/],
  ["soda", /^(coca|soda|boisson gazeuse|gazeuse|schweppes|sprite|fanta|pepsi|7 ?up|seven up|tempo|mirinda)/], ["eau", /^eau\b/], ["jus", /^(jus|nectar)\b/]];
// Marque et nom du produit, en minuscules sans accents (« Tnuva · Lait 1 % · תנובה… » → brand « tnuva », head « lait 1 % »)
function recoParts(p) {
  const parts = String((p && p.name) || "").split(/\s+·\s+/), latin = parts.filter(x => !/[֐-׿]/.test(x)), n = x => phNorm(String(x || "").replace(/œ/gi, "oe")).trim();
  return latin.length >= 2 ? { brand: n(latin[0]), head: n(latin[1]) } : { brand: "", head: n(latin[0] || parts[0]) };
}
function recoFam(p) {
  const { brand, head } = recoParts(p);
  const f = RECO_FAM.find(([, rx]) => rx.test(head)) || (brand && RECO_FAM.find(([, rx]) => rx.test(brand)));
  return f ? f[0] : ((head.match(/[\p{L}]{3,}/u) || [""])[0]);
}
// Le mot doit ouvrir le nom du produit ou la marque (« Beurre 82,5 % » oui ; « Snickers · Creamy beurre de cacahuète » non ;
// « Coca-Cola Zéro sans caféine » n'est pas du café)
const recoStarts = (rx, x) => { const { brand, head } = recoParts(x); return [head, brand].some(t => { const m = t && t.match(rx); return !!m && m.index === 0; }); };
// Ce qui va avec une famille (le lait → céréales, café, cacao, biscuits secs)
// (et pour le lait, « tout ce qui s'ensuit » : yaourts, fromages, beurre, crème, œufs)
const RECO_FAM_WITH = { lait: ["cereales", "cafe", "cacao", "biscuitsec", "yaourt", "fromage", "beurre", "creme", "oeufs"], cereales: ["lait", "yaourt"],
  cafe: ["lait", "biscuitsec"], cacao: ["lait"], the: ["biscuitsec"], oeufs: ["fromage", "beurre", "pain"], pain: ["beurre", "fromage", "oeufs"],
  yaourt: ["cereales", "lait"], beurre: ["pain", "fromage", "lait"], fromage: ["pain", "beurre", "lait"], creme: ["lait", "fromage", "beurre"] };
function itRecoLists(p) {
  const all = groupFirst(cgShown().filter(x => x.available !== false && x.id !== p.id && baseOf(x) !== baseOf(p)));
  const promo = all.some(x => recoDisc(x) > 0);
  const order = list => promo ? [...list].sort((a, b) => recoDisc(b) - recoDisc(a)) : list;
  // « Dans le même rayon » : d'abord toute la gamme du même produit (tous les laits, de tout le magasin), puis le reste du rayon
  const fam = recoFam(p), fams = new Map(all.map(x => [x.id, recoFam(x)])), famOf = x => fams.get(x.id) === fam;
  // (les plus proches d'abord : « Lait 1 % 1 L » → les autres laits 1 %, la même marque, avant le lait de chèvre)
  const { brand: pb, head: ph } = recoParts(p), pw = new Set(ph.split(/[\s,()]+/).filter(Boolean));
  const near = x => { const r = recoParts(x), w = r.head.split(/[\s,()]+/).filter(Boolean), same = w.filter(y => pw.has(y)).length;
    return same - (w.length - same) / 2 + (pb && r.brand === pb ? 1 : 0); };
  const sameFam = fam ? order(all.filter(famOf)).map((x, i) => [x, near(x), i]).sort((a, b) => b[1] - a[1] || a[2] - b[2]).map(z => z[0]) : [];
  const same = sameFam.slice(0, 20).concat(order(all.filter(x => x.category_id === p.category_id && !sameFam.includes(x)))).slice(0, 20);
  const used = new Set(same.map(x => x.id));
  const name = `${p.name || ""} ${p.description || ""}`;
  const cats = (state.catalog && state.catalog.categories) || [], nf = x => RECO_NONFOOD.test((cats.find(c => c.id === x.category_id) || {}).name || "");
  let withs = [];
  // « Souvent pris avec » : les familles qui vont avec, dans l'ordre (le lait : céréales, puis café, cacao…)
  // (à tour de rôle : 1 céréale, 1 yaourt, 1 fromage, 1 beurre… puis le 2e de chaque, pour voir de tout)
  const fw = (RECO_FAM_WITH[fam] || []).map(k => order(all.filter(x => !used.has(x.id) && fams.get(x.id) === k)));
  for (let i = 0; fw.some(l => l[i]); i++) fw.forEach(l => { if (l[i]) withs.push(l[i]); });
  RECO_PAIRS.forEach(([a, b]) => { if (a.test(name)) withs.push(...order(all.filter(x => !used.has(x.id) && !famOf(x) && nf(x) === nf(p) && recoStarts(b, x)))); });
  withs = [...new Map(withs.map(x => [x.id, x])).values()];
  // Rien qui va vraiment avec : au restaurant, quelques autres plats ; au magasin, rien (pas de Bounty à côté du lait)
  if (withs.length < 3 && !grocShop()) withs.push(...order(all.filter(x => !used.has(x.id) && x.category_id !== p.category_id && nf(x) === nf(p) && !withs.includes(x))).slice(0, 6 - withs.length));
  return { same, withs: withs.slice(0, 10) };
}
const itRecoTile = x => { const ph = UI.safeImg(x.photo), d = recoDisc(x), n = groupQty(x);
  return `<div class="itr-card"><button type="button" class="itr-open" data-it-open="${UI.esc(x.id)}"><span class="itr-pic">${ph ? `<img src="${ph}"${UI.imgCors(ph)} alt="" loading="lazy" />` : shopArt(x)}${d >= 5 ? `<em class="itr-off" dir="ltr">−${d} %</em>` : ""}</span>
    <b><bdi>${UI.esc(UI.bi(baseOf(x)))}</bdi></b><span class="itr-price">${sizesOf(x).length > 1 ? UI.esc(t("cgFrom", { price: money(Math.min(...sizesOf(x).map(y => Number(y.price)))) })) : UI.esc(money(x.price))}</span></button>
    <button type="button" class="itr-add${n ? " on" : ""}" data-it-quick="${UI.esc(x.id)}" aria-label="+">${n ? n : "+"}</button></div>`; };
function itRecos(p) {
  if (!p || bossEditOn()) return "";
  const { same, withs } = itRecoLists(p);
  const row = (title, list) => list.length ? `<section class="itr"><h4>${UI.esc(title)}</h4><div class="itr-row">${list.map(itRecoTile).join("")}</div></section>` : "";
  return row(t(grocShop() ? "itrSame" : "itrLike"), same) + row(t("itrWith"), withs);
}
// « + » d'une suggestion : ajouté tout de suite (1), ou la fiche s'ouvre s'il y a un choix à faire (taille, boisson, goût…)
function itQuickAdd(id) {
  const x = cgProducts().find(y => y.id === id);
  if (!x) return;
  if (sizesOf(x).length > 1 || needsDrink(x) || flavorCount(x) || needsSide(x)) return itOpen(id);
  state.cart[x.id] = Math.min(50, (state.cart[x.id] || 0) + 1);
  hopCartFix(x.id);
  renderCatalog(); renderQuote(); saveDraft(); cartPersist();
  renderItem();
}
function itOpen(id) {
  openItem(id);
  const box = $("#itemSheet .modal-box"); if (box) box.scrollTop = 0;
}
// Après un choix obligatoire : on passe tout seul au prochain choix obligatoire qui manque (goût 1 → goût 2 → boisson)
function itNext() {
  const p = cgProducts().find(x => x.id === item.id);
  const miss = p ? itGroups(p).find(x => x.req && !x.ok) : null;
  if (miss) item.tab = miss.k;
}
document.addEventListener("input", e => { if (e.target.matches && e.target.matches("[data-it-note]")) item.note = e.target.value; });
// Fiche d'un article : grande image, description, prix, quantité, « Ajouter · total »
const item = { id: null, qty: 1 };
function openItem(id) {
  let p = cgProducts().find(x => x.id === id);
  if (!p) return;
  if (sizesOf(p).length > 1 && !state.cart[p.id] && !(hv.sizeRef && hv.sizeRef[p.id])) p = sizeDefault(p);
  item.id = p.id; item.qty = Math.max(1, state.cart[p.id] || 1);
  const m0 = (state.cartMods || {})[p.id] || {};
  item.off = [...(m0.off || [])]; item.ch = [...((m0.ch && m0.ch.keys) || [])]; item.note = m0.note || ""; item.drink = m0.drink || ""; item.needDrink = false; item.flavors = [...(m0.flavors || [])]; item.side = m0.side || "fries"; item.extras = [...(m0.extras || [])]; item.tab = "";
  $("#itemSheet").classList.toggle("groc", tileShop());
  renderItem();
  $("#itemSheet").classList.remove("hidden");
}
function renderItem() {
  const p = cgProducts().find(x => x.id === item.id);
  if (!p) return;
  const inCart = state.cart[p.id] || 0, photo = UI.safeImg(p.photo);
  $("#itemBody").innerHTML = `<div class="it-pic">${photo ? `<img src="${photo}"${UI.imgCors(photo)} alt="" />` : shopArt(p)}<button type="button" class="it-fav${isFav(p.id) ? " on" : ""}" data-it-fav="${UI.esc(p.id)}" aria-label="${UI.esc(t("favAdd"))}" aria-pressed="${isFav(p.id)}">${HEART_IC}</button></div>
    <div class="it-txt"><h3><bdi>${UI.esc(UI.bi(baseOf(p)))}</bdi></h3>${grocShop() && packInfo(p) ? `<p class="it-pack"><bdi dir="ltr">${UI.esc(packInfo(p).label)}</bdi></p>` : ""}<div class="it-prow"><span class="cg-price">${UI.money(p.price)}</span>${grocShop() && unitPrice(p, true) ? `<span class="it-unit"><bdi dir="ltr">${UI.esc(unitPrice(p, true))}</bdi></span>` : ""}</div>
      ${promoOf(p) ? (pr => `<div class="it-promo"><b><bdi>🔥 ${UI.esc(pr.lot > 1 ? t("paLot", { n: pr.lot, price: money(pr.price) }) : money(pr.price))}</bdi></b><span><s>${UI.esc(money(pr.old))}</s><em dir="ltr">−${pr.off} %</em></span></div>`)(promoOf(p))
        : p.description && isMatTxt(p.description) ? `<div class="it-mat"><b>${UI.esc(t("itMat"))}</b><p>${UI.esc(UI.bi(p.description))}</p></div>`
        : p.description ? `<p>${UI.esc(UI.bi(p.description))}</p>` : ""}
      ${itBuilder(p)}
      ${p.available ? "" : `<p class="it-out">${UI.esc(t(UI.isService(state.shop) ? "cgOutSvc" : "cgOut"))}</p>`}</div>`;
  ($("#itemBody .it-txt") || $("#itemBody")).insertAdjacentHTML("beforeend", itRecos(p));
  $("#itemQty").textContent = item.qty;
  $("#itemAdd").disabled = !p.available;
  const extra = modAddons({ drink: needsDrink(p) ? item.drink : "", side: needsSide(p) ? item.side : "", extras: needsSide(p) ? item.extras : [] })
    .reduce((s, a) => s + Number(a.price || 0), 0);
  $("#itemAdd").innerHTML = `<span>${UI.esc(t(inCart ? "itUpdate" : "itAdd"))}</span><b>${UI.esc(money((Number(p.price) + extra) * item.qty))}</b>`;
  $("#itemDel").classList.toggle("hidden", !inCart);
}
// Le panier : modifier les quantités, voir le total, puis continuer vers l'adresse ou le récapitulatif
function openCart() {
  if (!cartCount()) return;
  renderCart();
  $("#cartSheet").classList.remove("hidden");
}
// (23/11) Poubelle dessinée (l'émoji était effacé par le design épuré : le bouton paraissait vide)
const TRASH_SVG = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/></svg>';
function renderCart() {
  const lines = cartLines();
  if (!lines.length) { $("#cartSheet").classList.add("hidden"); return; }
  // (patron 24/11 : « très moche ») « Ma commande » en gros, le nom du magasin dessous (plus de « · » coupé en début de ligne)
  { const tt = t("csTitle", { name: state.shop ? UI.bi(state.shop.name) : "" }), i = tt.indexOf(" · ");
    $("#cartTitle").innerHTML = i > 0 ? `${UI.esc(tt.slice(0, i))}<small class="ct-shop">${UI.esc(tt.slice(i + 3))}</small>` : UI.esc(tt); }
  $("#cartBody").innerHTML = lines.map(({ p, qty }) => {
    const photo = UI.safeImg(p.photo);
    const id = UI.esc(p.id);
    // Supplément de boisson : suit tout seul la quantité des menus, pas de boutons
    if (isAddon(p)) return `<div class="cs-row cs-addon"><span class="cs-txt"><b><bdi>${UI.esc(pName(p))}</bdi></b><small>${qty} × ${UI.esc(money(p.price))} = ${UI.esc(money(Number(p.price) * qty))}</small></span></div>`;
    // On glisse la ligne : Supprimer · + 1 · Modifier (les − / + restent là pour ceux qui ne glissent pas)
    return UI.swipeRow(`<div class="cs-row"><span class="cs-pic" data-cs-edit="${id}" role="button" aria-label="${UI.esc(pName(p))}">${photo ? `<img src="${photo}"${UI.imgCors(photo)} alt="" />` : shopArt(p)}</span>
      <span class="cs-txt" data-cs-edit="${id}"><b><bdi>${UI.esc(pName(p))}</bdi></b>${modText(p.id) ? `<em class="cs-mods">${UI.esc(modText(p.id))}</em>` : ""}<small>${UI.esc(money(Number(p.price) * qty))}</small></span>
      <span class="it-qty cs-qty"><button type="button" data-cs-minus="${id}" aria-label="${qty > 1 ? "−" : UI.esc(t("swDel"))}">${qty > 1 ? "−" : TRASH_SVG}</button><b>${qty}</b><button type="button" data-cs-plus="${id}" aria-label="+">+</button></span></div>`,
      [{ icon: "🗑", label: t("swDel"), attrs: `data-cs-del="${id}"`, cls: "sw-red" }, { icon: "＋", label: t("swDup"), attrs: `data-cs-plus="${id}"` },
        { icon: "✏️", label: t("swEdit"), attrs: `data-cs-edit="${id}"` }]);
  }).join("") + `<p class="sw-hint">${UI.esc(t("swHint"))}</p>`;
  renderCartNav();
  const rest = form.shop_order.value.trim(), ex = (state.extras || []).filter(Boolean);
  const exOn = ex.length && rest.includes(t("mgAlso"));
  // Total de TOUS les articles de la commande : ceux du magasin + ceux que le livreur prend au plus près (≈)
  const exSum = exOn ? ex.reduce((a, x) => a + (Number(x.p) || 0), 0) : 0;
  // … et ceux des autres magasins de la même commande (paniers gardés)
  let others = [];
  try { others = multiList().filter(m => Number(m.total) > 0); } catch (e) { others = []; }
  const othSum = others.reduce((a, m) => a + Number(m.total), 0), all = Math.round((cartTotal() + exSum + othSum) * 10) / 10;
  $("#cartSum").textContent = money(cartTotal());
  void all;
  // Plusieurs magasins ou des articles pris au plus près : le total unique remplace « Total des articles »
  const g = grandHtml(), tr = document.querySelector("#cartSheet .cs-total");
  let gb = $("#cartGrand");
  if (!gb) { gb = document.createElement("div"); gb.id = "cartGrand"; tr.after(gb); }
  gb.innerHTML = g; gb.classList.toggle("hidden", !g); tr.classList.toggle("hidden", !!g);
  // (patron, 24/11) la livraison se paie à part, au livreur : dit dans la note du panier (csNote / csNotePrepay)
  $("#cartRest").classList.toggle("hidden", !rest);
  // (boutique HOP! : le livreur les prend dans ce magasin ; restaurant, traiteur… : au plus près, sur le trajet)
  const restK = state.shop && isHopShop(state.shop) ? "" : "Near";
  $("#cartRest").innerHTML = exOn ? `<b class="cr-t">🛵 ${UI.esc(t("csRestT" + restK, { name: mgShort(state.shop ? state.shop.name : "") }))}</b>`
      + ex.map(x => `<div class="cr-row"><span class="cr-pic">${x.ph ? `<img src="${UI.esc(x.ph)}" alt="" loading="lazy" />` : UI.esc(x.e || "🛒")}</span><span class="cr-n">${x.q > 1 ? x.q + " × " : ""}${UI.esc(x.n)}</span><em>${x.p ? "≈ " + UI.esc(money(x.p)) : ""}</em></div>`).join("")
      + `<small>${UI.esc(t("csRestS" + restK, { name: mgShort(state.shop ? state.shop.name : "") }))}</small>`
    : rest ? `📝 ${UI.esc(rest)}` : "";
  renderMulti();
  cartExtras();
  const nm = state.shop ? shopShortName() : "";
  let keep = $("#cartKeep");
  if (!keep) { keep = document.createElement("div"); keep.id = "cartKeep"; $("#cartNote").after(keep); }
  keep.innerHTML = (supportWho() ? "" : `<button type="button" class="btn btn-ghost btn-block cs-keep" data-cart-keep>📲 ${UI.esc(t("cartKeepBtn"))}</button>`)
    + `<button type="button" class="cs-clear" data-cart-clear>🗑 ${UI.esc(t("cartClear"))}</button>`;
  if (state.shop && shopCashOnly()) $("#cartNote").textContent = t(linkOk() ? "gcCart" : "gcCartHop");
  else if (state.shop && !state.shop.pay_link && !state.shop.pay_bit) {
    // Pas de paiement en ligne chez ce commerce : on commande d'abord chez lui, puis HOP! va chercher la commande
    const tel = String(state.shop.phone || state.shop.whatsapp || "").split(/[;,]/)[0].replace(/[^\d+]/g, "");
    $("#cartNote").innerHTML = `<b class="cs-steps-t">${escHop(t("csNoPayT", { name: nm }))}</b>
      <ol class="cs-steps"><li><i>1</i><span>${UI.esc(t("csNoPay1", { name: nm }))}</span></li><li><i>2</i><span>${escHop(t("csNoPay2"))}</span></li></ol>
      ${tel ? `<a class="btn btn-ghost cs-call" href="tel:${UI.esc(tel)}">📞 ${UI.esc(t("csCall", { name: nm }))}</a>` : ""}`;
  } else $("#cartNote").textContent = t(shopPrepay() ? "csNotePrepay" : "csNote", { name: state.shop ? UI.bi(state.shop.name) : "" });
}
// Panier (08/11, demande du patron) : on n'est jamais coincé. Les rayons du magasin pour y retourner,
// un article de plus (trouvé dans ce magasin, sinon pris au plus près), un autre magasin (+10 ₪)
function renderCartNav() {
  let nav = $("#cartNav");
  if (!nav) { nav = document.createElement("div"); nav.id = "cartNav"; $("#cartBody").after(nav); }
  if (!state.shop || !catalogOn() || !state.catalog) { nav.innerHTML = ""; return; }
  const cats = (state.catalog.categories || []).filter(c => cgShown().some(p => p.category_id === c.id));
  nav.innerHTML = `<div class="cs-nav"><b class="cn-t">🛍️ ${escHop(t("csNavT", { name: mgShort(state.shop.name) }))}</b>
    ${cats.length > 1 ? `<div class="cn-cats">${cats.slice(0, 12).map(c => `<button type="button" class="cn-cat" data-cs-cat="${UI.esc(c.id)}">${UI.esc(UI.bi(c.name))}</button>`).join("")}</div>` : ""}
    <button type="button" class="btn btn-ghost btn-block cn-all" data-cs-cat="">🔎 ${escHop(t("csNavAll", { name: mgShort(state.shop.name) }))}</button>
    <div class="cn-add"><input type="text" data-cs-add maxlength="80" enterkeyhint="done" placeholder="${UI.esc(t("csAddPh"))}" /><button type="button" class="btn btn-sm" data-cs-addbtn>${UI.esc(t("mgAddBtn"))}</button></div>
    <button type="button" class="btn btn-ghost btn-block cn-shop" data-cs-shops>🏪 ${UI.esc(t("csNavShop"))}</button></div>`;
}
// Un article tapé dans le panier : d'abord dans ce magasin (le meilleur résultat), sinon pris au plus près par le livreur
async function cartAddTyped(q) {
  q = String(q || "").trim().replace(/\s+/g, " ");
  if (!q) return;
  const inp = $("#cartSheet [data-cs-add]");
  if (inp) { inp.value = ""; inp.disabled = true; }
  try {
    const it = parseList(q)[0] || { qty: 1, name: q };
    const score = mgScorer(it.name), best = cgProducts().filter(p => p.available !== false).map(p => [p, score(p)]).sort((a, b) => b[1] - a[1])[0];
    if (best && best[1] >= 14) {
      const p = best[0];
      state.cart[p.id] = Math.min(50, (state.cart[p.id] || 0) + it.qty);
      hopCartFix(p.id);
      toastCart(t("csAddedShop", { item: UI.bi(p.name) }));
      state.csFlash = p.id;
    } else {
      // Pas dans ce magasin : on regarde les autres magasins sur HOP! (le patron, 09/11), la livraison en plus est annoncée
      let f = null;
      try { f = await magicFind(it.name); } catch (e) { f = null; }
      const c = f && f.strong && state.shop && f.cands.find(x => x.code && x.code !== state.shop.code);
      if (c && !addonOn()) {
        const sc = (state.showcase || []).find(x => x.code === c.code) || null, nm = String(UI.bi(c.shop || (sc && sc.name) || c.code));
        const prev = state.multi[c.code] || { cart: {}, lines: [], count: 0, total: 0 };
        prev.cart[c.id] = Math.min(50, (prev.cart[c.id] || 0) + it.qty); prev.lines.push({ n: UI.bi(c.name), q: it.qty, ph: UI.safeImg(c.photo) || "" }); prev.count += it.qty; prev.total += (Number(c.price) || 0) * it.qty;
        state.multi[c.code] = Object.assign(prev, { code: c.code, name: nm, short: nm.split(" · ")[0], lat: sc && sc.lat, lon: sc && sc.lon, price: sc ? proPrice(sc) : null, mods: prev.mods || {}, note: prev.note || "", at: Date.now() });
        multiSave();
        toastCart(t("csAddedOther", { item: UI.bi(c.name), shop: mgShort(nm), fee: money(multiFee(state.multi[c.code]).price) }));
      } else {
        state.extras = (state.extras || []).filter(Boolean);
        const r = f && f.r ? f.r.i : null;
        state.extras.push({ n: r ? phName(r) : it.name, q: it.qty, p: r ? rayPrice(r) * it.qty : null, ph: r ? (UI.safeImg(r.photo) || (r.img ? `img/qc/${r.img}.webp` : "")) : "", e: r ? r.e || "🛒" : "🛒" });
        extrasNote();
        toastCart(t("csAddedNear", { item: it.name, name: mgShort(state.shop ? state.shop.name : "") }));
      }
    }
  } finally {
    const i2 = $("#cartSheet [data-cs-add]"); if (i2) i2.disabled = false;
  }
  renderCatalog(); renderQuote(); saveDraft(); renderCart(); renderMulti(); cartPersist(); renderCartIcon();
  const fl = state.csFlash && $("#cartBody").querySelector(`[data-cs-plus="${CSS.escape(state.csFlash)}"]`);
  state.csFlash = null;
  const row = fl && fl.closest(".cs-row");
  if (row) { row.classList.add("flash"); nativeScrollIntoView.call(row, { block: "center", behavior: "smooth" }); setTimeout(() => row.classList.remove("flash"), 2200); }
}
// Panier : le prix de la livraison dit tout de suite (et la 1re livraison à prix réduit), et si c'est fermé :
// l'heure d'ouverture, la commande déjà programmée, « 🔔 Prévenez-moi à l'ouverture »
// (1re livraison : seulement au prix normal de la ville, le seul qu'on sait calculer d'avance sans se tromper)
function firstDelivPrice(s) {
  const base = CONFIG.pricing.fixedFromHome[CONFIG.homeCity];
  if (!s || s.shop_pays || addonOn() || activeOrders().length || !welcomeOpen() || proPrice(s) !== base) return null;
  const w = welcomePrice();
  return w < base ? w : null;
}
function cartExtras() {
  const s = state.shop;
  let box = $("#cartInfo");
  if (!box) { box = document.createElement("div"); box.id = "cartInfo"; $("#cartNote").before(box); }
  if (!s) { box.innerHTML = ""; return; }
  const fp = firstDelivPrice(s);
  const why = isHopShop(s) && !addonOn() && buyInfo(currentQuote()) ? ` <button type="button" class="cs-why" data-buy-info>${UI.esc(t("csWhy", { fee: money(buyInfo(currentQuote()).buy.amount) }))} <i aria-hidden="true">ⓘ</i></button>` : "";
  // (23/11, patron : « pas de calcul pour le nombre de produits ? ») : le supplément par article (déjà compté au moment de payer)
  // est montré tout de suite dans le panier, avec le vrai total de la livraison
  let itemsX = 0, itemsN = 0;
  const PI = CONFIG.pricing.purchaseItems;
  if (isHopShop(s) && !addonOn() && PI) { itemsN = Math.max(0, Math.min(cartCount() + hopExtraUnits(), PI.max) - HOP_INC); itemsX = itemsN * (PI.extraCourier + PI.extraHop); }
  const base = addonOn() ? state.addon.price : proPrice(s);
  const deliv = s.shop_pays ? "" : `<p class="cs-deliv">${UI.esc(t("csDeliv", { price: money(base + itemsX) }))}${fp != null ? ` · <b>${UI.esc(t("csDelivFirst", { price: money(fp) }))}</b>` : ""}${why}</p>`
    + (itemsX ? `<p class="cs-items-x">${UI.esc(t("csItemsX", { base: money(base), n: itemsN, inc: HOP_INC, each: money(PI.extraCourier + PI.extraHop), x: money(itemsX) }))}</p>` : "");
  const st = shopState(s), shut = !!(st && st.open === false && !st.hop), closed = shut || !state.settings.accepting;
  let cl = "";
  if (closed) {
    const when = shut ? openLabel(st) : "";
    // HOP! fermé (pas le magasin) : le même message que partout (on commande maintenant, livré dès l'ouverture)
    if (!shut) cl = `<div class="cs-closed cs-open-later"><b>${UI.esc(t(dayTake() ? "dayTake" : "closedNow"))}</b></div>`;
    else cl = `<div class="cs-closed"><b>${escHop(t("ccClosed", { name: shopShortName() }))}</b>
      ${state.shopSched && val("urgency") === "programmee" ? `<small>${UI.esc(t("ccSched", { when: UI.fmtDateTime(state.shopSched) }))}</small>` : when ? `<small>${UI.esc(when)}</small>` : ""}
      ${state.openNotice ? `<span class="cs-notified">${UI.esc(t("ccNotified"))}</span>` : `<button type="button" class="btn btn-sm cs-notify" data-open-notice>${UI.esc(t("ccNotify"))}</button>`}</div>`;
  }
  box.innerHTML = cl + deliv;
}
// « Prévenez-moi à l'ouverture » : par notification si le client l'accepte, sinon son numéro (HOP! le prévient)
document.addEventListener("click", async e => {
  if (!e.target.closest("[data-open-notice]")) return;
  const done = () => {
    state.openNotice = true;
    const s = cartSnap();
    if (s.count) cartSync(s);
    if (!$("#cartSheet").classList.contains("hidden")) renderCart();
    toastCart(t("ccNotified"));
  };
  if (await UI.cartPushSubscribe(true) || supportWho()) return done();
  askWho(done, "cart");
});
// « Garder mon panier » (facultatif) : nom + téléphone, pour retrouver le panier et être rappelé
document.addEventListener("click", e => {
  if (!e.target.closest("[data-cart-keep]")) return;
  askWho(() => { cartSync(cartSnap()); if (!$("#cartSheet").classList.contains("hidden")) renderCart(); renderPharma(); }, "cart");
});
$("#cartSheet").addEventListener("click", e => {
  if (e.target.id === "cartSheet" || e.target.closest("#cartClose") || e.target.closest("#cartMore")) {
    $("#cartSheet").classList.add("hidden");
    if (e.target.closest("#cartMore")) state.fromPromos = null; else backToPromosIfFrom();
    return;
  }
  if (e.target.closest("[data-cs-cat], [data-cs-shops], #cartGo")) state.fromPromos = null;
  const del = e.target.closest("[data-cs-del]"), edit = e.target.closest("[data-cs-edit]");
  if (edit) { $("#cartSheet").classList.add("hidden"); state.itemFromCart = true; openItem(edit.dataset.csEdit); return; }
  // Retour dans le magasin : un rayon précis, ou tout le magasin
  const cat = e.target.closest("[data-cs-cat]");
  if (cat) {
    $("#cartSheet").classList.add("hidden");
    setView("order", true);
    if (state.cgQ) { state.cgQ = ""; const qi = $("#catalogBox [data-cg-q]"); if (qi) qi.value = ""; renderCatalog(); }
    const id = cat.dataset.csCat;
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const h = id ? $("#catalogBox").querySelector(`[data-cg-sec="${CSS.escape(id)}"]`) : $("#catalogBox");
      if (h) scrollTo({ top: Math.max(0, scrollY + h.getBoundingClientRect().top - (id ? cgEdge() : 70) + 4), behavior: "smooth" });
    }));
    return;
  }
  if (e.target.closest("[data-cs-addbtn]")) { const inp = $("#cartSheet [data-cs-add]"); cartAddTyped(inp && inp.value); return; }
  // Un autre magasin : l'accueil, à la liste des commerces (ce panier reste gardé, l'autre s'ajoute à la commande, +10 ₪)
  if (e.target.closest("[data-cs-shops]")) {
    $("#cartSheet").classList.add("hidden");
    setView("home", true);
    requestAnimationFrame(() => requestAnimationFrame(() => { const b = $("#homeProBox"); if (b) b.scrollIntoView({ block: "start", behavior: "smooth" }); }));
    toastCart(t("csNavShopToast"));
    return;
  }
  if (del) {
    delete state.cart[del.dataset.csDel];
    renderCatalog(); renderQuote(); saveDraft(); cartPersist();
    if (cartCount()) renderCart(); else $("#cartSheet").classList.add("hidden");
    return;
  }
  const plus = e.target.closest("[data-cs-plus]"), minus = e.target.closest("[data-cs-minus]");
  if (plus || minus) {
    const id = (plus || minus).dataset[plus ? "csPlus" : "csMinus"];
    state.cart[id] = Math.max(0, Math.min(50, (state.cart[id] || 0) + (plus ? 1 : -1)));
    if (plus) hopCartFix(id);
    renderCatalog(); renderQuote(); saveDraft(); renderCart(); cartPersist();
    return;
  }
  if (e.target.closest("#cartGo")) {
    $("#cartSheet").classList.add("hidden");
    // La suite : l'adresse de livraison, ou le récapitulatif si tout est rempli
    const next = stepStates().slice(1).find(([fs, ok]) => fs && !ok && fs !== $("#shopOrderBox") && fs.offsetParent);
    (next ? next[0] : $("#summary")).scrollIntoView({ behavior: "smooth", block: "start" });
  }
});
$("#cartSheet").addEventListener("keydown", e => { if (e.key === "Enter" && e.target.matches("[data-cs-add]")) { e.preventDefault(); cartAddTyped(e.target.value); } });
// Produit ouvert depuis une promo, un bandeau ou la recherche (patron, 12/11 : « quand on clique dessus et on ferme, on le perd ») :
// à la fermeture de sa fiche, on reste sur lui dans le catalogue, bien en vue et en surbrillance
new MutationObserver(() => {
  if (!$("#itemSheet").classList.contains("hidden") || !state.focusAfter) return;
  const id = state.focusAfter; state.focusAfter = null;
  const el = $("#catalogBox") && $("#catalogBox").querySelector(`.cg-item[data-cg-open="${CSS.escape(id)}"]`);
  if (!el) return;
  el.scrollIntoView({ block: "center", behavior: "smooth" });
  el.classList.remove("cg-found"); void el.offsetWidth; el.classList.add("cg-found");
  setTimeout(() => el.classList.remove("cg-found"), 4000);
}).observe($("#itemSheet"), { attributes: true, attributeFilter: ["class"] });
$("#itemSheet").addEventListener("click", e => {
  // (23/11, patron) Fiche ouverte depuis « Ma commande » : en la fermant, on revient à la commande (pas au magasin)
  if (e.target.id === "itemSheet" || e.target.closest("#itemClose")) { $("#itemSheet").classList.add("hidden"); if (state.itemFromCart) return backToCartIfFrom(); return backToPromosIfFrom(); }
  const qa = e.target.closest("[data-it-quick]");
  if (qa) return itQuickAdd(qa.dataset.itQuick);
  const io = e.target.closest("[data-it-open]");
  if (io) return itOpen(io.dataset.itOpen);
  const tb = e.target.closest("[data-it-tab]");
  if (tb) { item.tab = tb.dataset.itTab; renderItem(); const r = $("#itemBody .itb"); if (r) r.scrollIntoView({ behavior: "smooth", block: "nearest" }); return; }
  const md = e.target.closest("[data-it-mod]");
  if (md) { const k = md.dataset.itMod; item.off = (item.off || []).includes(k) ? item.off.filter(x => x !== k) : [...(item.off || []), k]; return renderItem(); }
  const dk = e.target.closest("[data-it-drink]");
  if (dk) { item.drink = dk.dataset.itDrink; itNext(); return renderItem(); }
  const fk = e.target.closest("[data-it-flavor]");
  if (fk) { const [i, k] = fk.dataset.itFlavor.split(":"); item.flavors = [...(item.flavors || [])]; item.flavors[+i] = k; itNext(); return renderItem(); }
  const sd = e.target.closest("[data-it-side]");
  if (sd) { item.side = sd.dataset.itSide; return renderItem(); }
  const fv = e.target.closest("[data-it-fav]");
  if (fv) { favToggle(fv.dataset.itFav); renderItem(); renderCatalog(); return; }
  const chb = e.target.closest("[data-it-ch]");
  if (chb) { const k = chb.dataset.itCh, c = choicesFor(cgProducts().find(x => x.id === item.id)), cur = item.ch || [];
    item.ch = cur.includes(k) ? cur.filter(x => x !== k) : cur.length < ((c && c.max) || 5) ? [...cur, k] : cur; return renderItem(); }
  const ex = e.target.closest("[data-it-extra]");
  if (ex) { const k = ex.dataset.itExtra; item.extras = (item.extras || []).includes(k) ? item.extras.filter(x => x !== k) : [...(item.extras || []), k]; return renderItem(); }
  const sz = e.target.closest("[data-it-size]");
  if (sz) { item.id = sz.dataset.itSize; item.qty = Math.max(1, state.cart[item.id] || item.qty || 1); return renderItem(); }
  if (e.target.closest("#itemMinus")) { item.qty = Math.max(1, item.qty - 1); return renderItem(); }
  if (e.target.closest("#itemPlus")) { item.qty = Math.min(50, item.qty + 1); return renderItem(); }
  const add = e.target.closest("#itemAdd"), del = e.target.closest("#itemDel");
  if (!add && !del) return;
  // Menu : la boisson est obligatoire avant d'ajouter
  const cur = cgProducts().find(x => x.id === item.id);
  const flavOk = !cur || Array.from({ length: flavorCount(cur) }, (_, i) => (item.flavors || [])[i]).every(Boolean);
  const chOk = !cur || !choicesFor(cur) || (item.ch || []).length > 0 || !!(item.note || "").trim();
  if (add && cur && ((needsDrink(cur) && !item.drink) || !flavOk || !chOk)) {
    item.needDrink = true; item.tab = ""; renderItem();
    const h = $("#itemBody .itb"); if (h) h.scrollIntoView({ behavior: "smooth", block: "center" });
    return;
  }
  state.cart[item.id] = add ? item.qty : 0;
  if (add) hopCartFix(item.id);
  state.cartMods = state.cartMods || {};
  const flavors = cur ? (item.flavors || []).slice(0, flavorCount(cur)) : [];
  const side = cur && needsSide(cur) && item.side !== "fries" ? item.side || "" : "", extras = cur && needsSide(cur) ? item.extras || [] : [];
  const chKeys = cur && choicesFor(cur) ? (item.ch || []) : [];
  if (add && ((item.off || []).length || (item.note || "").trim() || item.drink || flavors.length || side || extras.length || chKeys.length))
    state.cartMods[item.id] = Object.assign({ off: item.off || [], note: (item.note || "").trim().slice(0, 80), drink: item.drink || "", flavors, side, extras },
      chKeys.length ? { ch: { code: String(state.shop.code || "").toUpperCase(), keys: chKeys } } : {});
  else delete state.cartMods[item.id];
  $("#itemSheet").classList.add("hidden");
  renderCatalog(); renderQuote(); saveDraft(); cartPersist();
  if (state.itemFromCart) return backToCartIfFrom();
  backToPromosIfFrom();
});
function backToCartIfFrom() {
  if (!state.itemFromCart) return;
  state.itemFromCart = false;
  if (cartCount()) openCart();
}

// --- Commerce partenaire (lien index.html?c=CODE) : départ rempli depuis le commerce ----------
// HOP! Pro : le départ est un commerce abonné → le client écrit sa commande, le commerce la prépare
const shopPicked = () => !!(state.shop && state.pick.from && state.pick.from.shopId === state.shop.id);
const proShopOn = () => shopPicked() && !!state.shop.pro && val("payment_method") !== "carnet";
// Boutique HOP! (CONFIG.hopShops : HOP! chez Carrefour, HOP! chez BOOOM) : le livreur HOP! fait les courses = un achat
// (petit achat comme le supermarché, 6 articles compris puis +2 ₪ l'article, même maximum et même top case)
const isHopShop = s => !!(s && (CONFIG.hopShops || []).includes(String(s.code || "").toUpperCase()));
const hopBuyOn = () => proShopOn() && isHopShop(state.shop);
// Boutiques HOP! (Carrefour, BOOOM) : ouvertes quand le patron est en service (« accepting », règle du 04/11)
// ET dans les horaires qu'il leur a mis (s'il en a mis : 04/11 soir, BOOOM 9 h 30 – 19 h) ; « Fermé pour le moment » sinon
function shopState(s) {
  // (01/01) en journée on prend les commandes même sans livreur en ligne : l'état est celui du magasin
  // (avant, la liste marquait « Fermé » tous nos magasins alors que leur page disait « Ouvert »)
  if (isHopShop(s)) return state.settings.accepting || dayTake() ? UI.openState(s.hours) : { open: false, hop: true };
  return UI.openState(s.hours);
}
const HOP_INC = (CONFIG.pricing.purchaseItems || {}).hopIncluded || 6;
// Fiche du commerce : présentation, adresse, horaires (ouvert / fermé maintenant), WhatsApp pour le joindre
const DAYS = { fr: ["Dimanche", "Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi"], he: ["ראשון", "שני", "שלישי", "רביעי", "חמישי", "שישי", "שבת"] };
// « Ouvert · ferme à 19:00 » / « Fermé · ouvre demain à 08:30 » / « Fermé · ouvre lundi à 08:30 »
function openLabel(st) {
  if (!st) return "";
  if (st.hop) return t("shClosedNow");
  if (st.open) return t("stOpenUntil", { time: UI.hhmmOf(st.until) });
  if (st.inDays == null) return t("shClosed");
  const time = UI.hhmmOf(st.at);
  // (le jour en toutes lettres plutôt que « demain » : à 3 h du matin, « demain » ne veut plus rien dire)
  return st.inDays === 0 ? t("stOpensAt", { time })
    : t("stOpensDay", { day: (DAYS[I18N.lang] || DAYS.fr)[st.day].toLowerCase(), time });
}
function shopOpenNow(hours) {
  const now = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Jerusalem" }));
  const today = (hours || []).find(x => Number(x.d) === now.getDay());
  const m = now.getHours() * 60 + now.getMinutes(), mins = v => { const [h, mm] = v.split(":").map(Number); return h * 60 + (mm || 0); };
  return !!(today && today.h && String(today.h).split(",").some(r => { const [a, b] = r.split("-"); return a && b && m >= mins(a) && m < mins(b); }));
}
function shopInfo(s, noWa) {
  if (!s || !(s.whatsapp || s.phone || s.website || s.about || s.about_he || (s.hours && s.hours.length))) return "";
  const tel = telOf(shopNum(s)), url = webOf(s.website);
  const days = DAYS[I18N.lang] || DAYS.fr, today = new Date(new Date().toLocaleString("en-US", { timeZone: "Asia/Jerusalem" })).getDay();
  const fmt = h => (h ? String(h).split(",").map(r => r.replace("-", "–")).join(" · ") : t("shClosed"));
  const hours = (s.hours || []).slice().sort((a, b) => a.d - b.d);
  const open = hours.length && shopOpenNow(hours);
  const wa = noWa ? "" : shopWa(s);
  // Boutique HOP! (Carrefour, BOOOM, Panzer…) : c'est HOP! qu'on appelle pour commander, pas le magasin
  const own = isHopShop(s), hop = hopRun(s) || own, waText = encodeURIComponent(t(hop ? "shWaHelloHop" : "shWaHello", { name: UI.bi(s.name) }));
  return `<div class="sh-info">
    ${UI.shopText(s, "about") ? `<p class="sh-about">${UI.esc(UI.shopText(s, "about"))}</p>` : ""}
    <div class="sh-lines">
      ${s.address ? `<div class="sh-line"><span>📍</span><b><bdi>${UI.esc(s.address)}</bdi>${s.city ? ", " + UI.esc(cityLabel(cityIdOf(s.city, s) || s.city)) : ""}</b></div>` : ""}
      ${hours.length ? `<div class="sh-line"><span>🕘</span><b class="sh-open ${open ? "on" : "off"}">${UI.esc(openLabel(UI.openState(hours)) || t(open ? "shOpenNow" : "shClosedNow"))}</b>
        <small>${UI.esc(t("shToday"))} : ${UI.esc(fmt((hours.find(x => Number(x.d) === today) || {}).h))}</small></div>` : ""}
      ${tel ? `<a class="sh-line sh-link" href="${UI.esc(telHref(tel))}" data-shop-call><span>📞</span><b><bdi dir="ltr">${UI.esc(tel)}</bdi></b><small>${UI.esc(t(own ? "shCallHopShop" : hop ? "shCallHopSub" : "shCallSub"))}</small></a>` : ""}
      ${url ? `<a class="sh-line sh-link" href="${UI.esc(url)}" target="_blank" rel="noopener"><span>🌐</span><b><bdi dir="ltr">${UI.esc(siteLabel(url))}</bdi></b><small>${UI.esc(t("shSiteSub"))}</small></a>` : ""}
    </div>
    ${wa ? `<a class="sh-wa" href="https://wa.me/${UI.esc(wa)}?text=${waText}" target="_blank" rel="noopener">
        <svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3C8.8 3 3 8.7 3 15.8c0 2.5.7 4.9 2 7L3 29l6.4-2c2 1.1 4.3 1.7 6.6 1.7 7.2 0 13-5.7 13-12.8C29 8.7 23.2 3 16 3zm0 23.4c-2.1 0-4.1-.6-5.9-1.7l-.4-.3-3.8 1.2 1.2-3.7-.3-.4a10.4 10.4 0 0 1-1.7-5.7C5.1 10 10 5.2 16 5.2S26.9 10 26.9 15.8 22 26.4 16 26.4zm6-7.9c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7.1a9 9 0 0 1-2.6-1.6 9.8 9.8 0 0 1-1.8-2.2c-.2-.3 0-.5.1-.7l.5-.6.3-.5v-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4s-1.1 1.1-1.1 2.7 1.2 3.1 1.3 3.3 2.3 3.5 5.6 4.9c.8.3 1.4.5 1.9.7.8.2 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5s.3-1.4.2-1.5-.3-.2-.6-.3z"/></svg>
        <span><b>${UI.esc(t(hop ? "shWaHop" : "shWa"))}</b><small>${UI.esc(t(own ? "shWaHopShopSub" : hop ? "shWaHopSub" : "shWaSub", { name: UI.bi(s.name) }))}</small></span></a>` : ""}
    ${hours.length ? `<details class="sh-hours"><summary>${UI.esc(t("shAllHours"))}</summary><table>${hours.map(x =>
      `<tr class="${Number(x.d) === today ? "today" : ""}"><th>${UI.esc(days[x.d])}</th><td>${UI.esc(fmt(x.h))}</td></tr>`).join("")}</table></details>` : ""}
  </div>`;
}
// Photos de présentation de l'enseigne (8 au plus) : une rangée qui défile, en grand au toucher
const shopPhotos = s => (Array.isArray(s && s.gallery) ? s.gallery : []).map(UI.safeImg).filter(Boolean).slice(0, 8);
function shopGallery(s) {
  const g = shopPhotos(s);
  return g.length ? `<div class="sh-gallery" role="list">${g.map((src, i) => `<button type="button" role="listitem" data-sh-photo="${i}" aria-label="${UI.esc(t("shPhoto", { n: i + 1 }))}"><img src="${src}" alt="" loading="lazy" /></button>`).join("")}</div>` : "";
}
// Le commerce est-il dans la course (au départ ou à l'arrivée) ?
const shopSide = () => (shopPicked() ? "from" : state.shop && state.pick.to && state.pick.to.shopId === state.shop.id ? "to" : "");
// Toute enseigne choisie (HOP! Pro ou vitrine comme Bloovi) : son adresse est connue, pas de champs à remplir
const shopMode = () => (state.shop ? shopSide() : "");
// Note moyenne d'un commerce (vitrine) et ses derniers avis, chargés quand on ouvre le pli
const scOf = s => (state.showcase || []).find(x => x.code === s.code) || s;
function shopStars(s) {
  const x = scOf(s);
  return Number(x.ratings) > 0 ? `<small class="sh-stars">${UI.esc(t("shReviews", { avg: String(x.rating).replace(".", ","), n: x.ratings }))}</small>` : "";
}
function shopReviewsFold(s) {
  const x = scOf(s);
  if (!(Number(x.ratings) > 0)) return "";
  return `<details class="sh-reviews" data-reviews="${UI.esc(s.code)}"><summary>${UI.esc(t("shReviewsSee"))} · ${UI.esc(t("shReviews", { avg: String(x.rating).replace(".", ","), n: x.ratings }))}</summary><div class="sh-rev-list">…</div></details>`;
}
$("#shopHero").addEventListener("toggle", async e => {
  const d = e.target.closest("details[data-reviews]");
  if (!d || !d.open || d.dataset.loaded) return;
  d.dataset.loaded = "1";
  try {
    const r = await Store.shopReviews(d.dataset.reviews);
    const tg = r && r.tags ? Object.entries(r.tags).filter(([k]) => RS_TAGS[k]).slice(0, 5) : [];
    d.querySelector(".sh-rev-list").innerHTML = (tg.length ? `<div class="rs-sum">${tg.map(([k, n]) => `<span>${UI.esc(rsTag(k))} <i>${n}</i></span>`).join("")}</div>` : "") + ((r && r.list && r.list.length) ? r.list.map(v => `<div class="sh-rev"><b>${"★".repeat(v.stars)}<i>${"★".repeat(5 - v.stars)}</i></b>${(v.tags || []).filter(k => RS_TAGS[k]).length ? `<em class="rs-vt">${UI.esc(v.tags.filter(k => RS_TAGS[k]).map(rsTag).join(" · "))}</em>` : ""}<span>${v.note ? UI.esc(v.note) : ""}</span><small>${UI.esc(v.name || "")}${v.at ? " · " + UI.esc(UI.fmtDay(v.at)) : ""}</small></div>`).join("") : `<p class="muted small">${UI.esc(t("shReviewsNone"))}</p>`);
  } catch (err) { d.querySelector(".sh-rev-list").textContent = t("shReviewsNone"); }
}, true);
// Une seule ligne sous le nom : ouvert / fermé, prix de la livraison, et deux boutons (WhatsApp, Infos)
const WA_SVG = `<svg viewBox="0 0 32 32" aria-hidden="true"><path fill="currentColor" d="M16 3C8.8 3 3 8.7 3 15.8c0 2.5.7 4.9 2 7L3 29l6.4-2c2 1.1 4.3 1.7 6.6 1.7 7.2 0 13-5.7 13-12.8C29 8.7 23.2 3 16 3zm0 23.4c-2.1 0-4.1-.6-5.9-1.7l-.4-.3-3.8 1.2 1.2-3.7-.3-.4a10.4 10.4 0 0 1-1.7-5.7C5.1 10 10 5.2 16 5.2S26.9 10 26.9 15.8 22 26.4 16 26.4zm6-7.9c-.3-.2-1.9-.9-2.2-1s-.5-.2-.7.2-.8 1-1 1.2-.4.2-.7.1a9 9 0 0 1-2.6-1.6 9.8 9.8 0 0 1-1.8-2.2c-.2-.3 0-.5.1-.7l.5-.6.3-.5v-.5l-1-2.4c-.3-.6-.5-.5-.7-.5h-.6c-.2 0-.6.1-.9.4s-1.1 1.1-1.1 2.7 1.2 3.1 1.3 3.3 2.3 3.5 5.6 4.9c.8.3 1.4.5 1.9.7.8.2 1.5.2 2.1.1.6-.1 1.9-.8 2.2-1.5s.3-1.4.2-1.5-.3-.2-.6-.3z"/></svg>`;
// Commerce non partenaire géré par HOP! (le patron commande pour le client) : son WhatsApp et son téléphone sont ceux de HOP!
const hopRun = s => !!(s && s.cash_ok && !/^HOP/.test(s.code || ""));
function shopMeta(s) {
  const st = UI.openState(s.hours), wa = shopWa(s), hop = hopRun(s);
  const fp = firstDelivPrice(s);
  const price = s.shop_pays ? "🎁 " + t("scGift") : "🛵 " + t("proDelivery", { price: money(addonOn() ? state.addon.price : proPrice(s)) }) + (fp != null ? " · 🎁 " + t("delivFirst", { price: money(fp) }) : "");
  return `<div class="sh-meta">
      <div class="sh-meta-l">${st ? `<b class="sh-dot ${st.open ? "on" : "off"}"><i></i>${UI.esc(openLabel(st))}</b>` : ""}
        <small>${UI.esc(price)}${isHopShop(s) ? "" : ` · ${UI.esc(t("qZero"))} ${UI.esc(t("qService").toLowerCase())}`}</small></div>
      <div class="sh-meta-r">${wa ? `<a class="sh-ic sh-ic-wa" href="https://wa.me/${UI.esc(wa)}?text=${encodeURIComponent(t(hop ? "shWaHelloHop" : "shWaHello", { name: UI.bi(s.name) }))}" target="_blank" rel="noopener" aria-label="${UI.esc(t(hop ? "shWaHop" : "shWa"))}">${WA_SVG}</a>` : ""}
        <button type="button" class="sh-ic sh-ic-info" data-sh-info="1"><i>i</i><span>${UI.esc(t("shInfoBtn"))}</span></button></div>
    </div>${s.paused ? `<p class="sh-paused">⏸️ ${UI.esc(t("shPaused"))}</p>` : ""}${st && st.open ? `<p class="sh-last15">⏰ ${UI.esc(t("shLast15"))}</p>` : st && !s.paused ? `<p class="sh-closed-go">${UI.esc(t("shClosedGo"))}</p>` : ""}${hop && (wa || s.phone) ? `<p class="sh-hop-note">${UI.esc(t("shHopNote", { name: UI.bi(s.name) }))}</p>` : ""}`;
}
// Fiche « Infos » (s'ouvre par-dessus) : photos, présentation, adresse, horaires, WhatsApp, avis
function shopSheet(s) {
  return `<div class="sh-sheet${state.shInfo ? " open" : ""}" data-sh-sheet="1" aria-hidden="${state.shInfo ? "false" : "true"}">
      <div class="sh-sheet-box" role="dialog" aria-modal="true" aria-label="${UI.esc(UI.bi(s.name))}">
        <div class="sh-sheet-head"><b>${UI.esc(UI.bi(s.name))}</b><button type="button" class="sh-sheet-x" data-sh-close="1" aria-label="${UI.esc(t("close") || "×")}">✕</button></div>
        ${shopGallery(s)}${shopInfo(s)}${shopReviewsFold(s)}
      </div></div>`;
}
function renderShopBanner() {
  const side = shopSide(), on = !!side;
  $("#shopBanner").classList.toggle("hidden", !on);
  // Commerce HOP! Pro : sa vitrine en haut de la commande (photo, logo, accroche), comme dans les applis de livraison
  const s = state.shop, hero = $("#shopHero"), showHero = !!(on && s && (s.pro || s.logo || s.cover || s.promo || shopPhotos(s).length));
  hero.classList.toggle("hidden", !showHero);
  if (showHero) {
    const cover = UI.safeImg(s.cover) || UI.demoImg(s, "cover"), logo = UI.safeImg(s.logo) || UI.demoImg(s, "logo"), kinds = t("shKinds") || {};
    const initials = String(UI.bi(s.name) || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
    // Enseigne sans commande en ligne (vitrine) : sa présentation, puis comment commander chez elle par WhatsApp
    const vit = !s.pro && !s.demo && side === "from";
    // Commerce Pro : vitrine compacte (photo, logo, nom, une ligne d'infos) et les produits juste dessous
    const compact = !!s.pro;
    const html = `${s.demo ? `<p class="sh-demo">🎬 <span>${UI.esc(t("shDemo"))} <a href="commerce.html?demo=${UI.esc(String(s.code).split("-")[1].toLowerCase())}">${UI.esc(t("shDemoSpace"))}</a></span></p>` : ""}<div class="sh-cover pk-${UI.esc(s.kind || "autre")}${!cover && logo ? " auto" : ""}${!cover && !logo ? " empty" : ""}"${cover ? ` style="background-image:url(${cover})"` : !cover && logo ? ` style="--logo:url(${logo})"` : ""}>${cover || logo ? "" : `<i>${UI.KIND_ICON[s.kind] || "🏪"}</i>`}${s.demo ? "" : `<button type="button" class="sh-share" data-share-shop aria-label="${UI.esc(t("shareShop"))}">${SHARE_SVG}<span>${UI.esc(t("shareShop"))}</span></button>`}</div>
      <div class="sh-row"><span class="pc-logo sh-logo">${logo ? `<img src="${logo}" alt="" />` : UI.esc(initials)}</span>
        <div class="sh-txt"><b>${UI.esc(UI.bi(s.name))}</b>${isKosher(s) ? kosherTag("k-lg") : ""}<small>${UI.esc(UI.shopText(s, "tagline") || kinds[s.kind] || "")}</small>${shopStars(s)}</div></div>
      ${compact ? shopMeta(s) : `${shopReviewsFold(s)}
      ${UI.openState(s.hours) ? `<p class="sh-status ${UI.openState(s.hours).open ? "on" : "off"}"><i></i>${UI.esc(openLabel(UI.openState(s.hours)))}</p>` : ""}`}
      ${UI.shopText(s, "promo") ? `<p class="sh-promo"><i>📣</i><span>${UI.esc(UI.shopText(s, "promo"))}</span></p>` : ""}
      ${s.pro && !compact ? `<div class="pc-tags sh-tags"><em>${s.shop_pays ? "🎁 " + UI.esc(t("scGift")) : "🛵 " + UI.esc(t("proDelivery", { price: money(addonOn() ? state.addon.price : proPrice(s)) }))}</em>${isHopShop(s) ? "" : `<em>🧾 ${UI.esc(t("qZero"))} ${UI.esc(t("qService").toLowerCase())}</em>`}</div>` : ""}
      ${schedLine()}
      ${shopTwoWay() ? `<div class="sh-dir" role="group">
        <button type="button" class="${side === "to" ? "on" : ""}" data-shop-dir="to"><i>🧺</i><span><b>${UI.esc(t("shDirTo"))}</b><small>${UI.esc(t("shDirToSub", { name: UI.bi(s.name) }))}</small></span></button>
        <button type="button" class="${side === "from" ? "on" : ""}" data-shop-dir="from"><i>👔</i><span><b>${UI.esc(t("shDirFrom"))}</b><small>${UI.esc(t("shDirFromSub", { name: UI.bi(s.name) }))}</small></span></button>
      </div>` : ""}
      ${compact ? shopSheet(s) : `${shopGallery(s)}
      ${vit ? shopInfo(s, true) + noPayBox("vitTitle") : shopInfo(s)}`}`;
    const html2 = document.documentElement.classList.contains("d5") && compact ? d6HeroHtml(s, logo, cover) : html;
    if (hero.dataset.html !== html2) { hero.innerHTML = html2; hero.dataset.html = html2; }
  }
  d6ShopColor();
  const compactOn = !!(showHero && s.pro);
  if (compactOn) $("#shopBanner").classList.add("hidden");
  document.body.classList.toggle("shop-compact", compactOn);
  if (on) $("#shopBannerText").textContent = t(side === "to" ? "shBannerTo" : "shBanner", { name: UI.bi(state.shop.name) });
  const pro = proShopOn();
  // Commerce à l'arrivée (pressing : on lui apporte les vêtements) : le catalogue seul, sans commande à préparer
  $("#shopOrderBox").classList.toggle("hidden", !pro && !shopDropOn());
  form.shop_order.closest("label").classList.toggle("hidden", !pro);
  $("#shopOrderNote").classList.toggle("hidden", !pro);
  $("#shopRefBox").classList.toggle("hidden", !shopSelf());
  if (pro) {
    $("#shopOrderLabel").textContent = t("spOrderLabel", { name: UI.bi(state.shop.name) });
    $("#shopOrderNote").textContent = t(linkOk() ? "spOrderNoteLink" : hopBuyOn() ? "spOrderNoteHopBuy" : shopCashOnly() ? "spOrderNoteHop" : shopNoPay() ? "spOrderNoteDirect" : "spOrderNote", { name: UI.bi(state.shop.name) });
  }
  renderNoPayReady();
  renderCatalog();
}

const PRESSING_RX = /pressing|laverie|blanchisserie|teinturerie|dry ?clean|laundr|ניקוי יבש|מכבס/i;
const isPressing = p => !!p && (p.kind === "pressing" || PRESSING_RX.test(p.brand || ""));
// Dans quel sens ? Un restaurant est toujours au départ. Un pressing : on vient chercher les vêtements chez le client
// et on les y apporte (« to »), ou on les récupère au pressing et on les ramène (« from »). L'adresse du commerce
// reste toujours d'un côté ou de l'autre, jamais perdue.
const BOTH_WAYS = ["pressing"];
const shopTwoWay = () => !!(state.shop && BOTH_WAYS.includes(state.shop.kind));
function applyShop() {
  const s = state.shop;
  if (!s) return;
  const dir = shopTwoWay() && state.shopDir !== "from" ? "to" : "from", other = dir === "from" ? "to" : "from";
  const m = String(s.address || "").match(/^(.*?)\s+(\d+[a-zA-Zא-ת]?)$/);
  // Le commerce était de l'autre côté : on libère ce côté (pour l'adresse du client)
  if (state.pick[other] && state.pick[other].shopId === s.id) {
    state.pick[other] = null; state[other + "Point"] = null;
    if (ac[other]) ac[other].reset();
    if (home.ac && home.ac[other]) home.ac[other].reset();
    form.elements[prefixOf(other) + "_address"].value = "";
    form.elements[prefixOf(other) + "_number"].value = "";
    setBrandMode(other, false);
  }
  applySavedAddr(dir, { brand: s.name, street: m ? m[1] : s.address || "", number: m ? m[2] : "", cityId: CONFIG.cities.some(c => c.id === s.city) ? s.city : null,
    city: s.city, lat: s.lat, lon: s.lon, exact: s.lat != null });
  state.pick[dir].shopId = s.id;
  if (dir === "from" && !state.pick.to) { const d = defaultDropAddr(); if (d) applySavedAddr("to", d); }
  if (other === "from" && !state.pick.from) setTimeout(() => form.pickup_address.focus({ preventScroll: true }), 300);
  // Commerce fermé maintenant : la course est programmée d'office pour son ouverture (le client peut changer)
  const st = UI.openState(s.hours), at = UI.nextOpenDate(st);
  if (!at) state.shopSched = null;
  if (at && (val("urgency") === "asap" || state.shopSched)) {
    const d = new Date(at.getTime() + 15 * 60000);
    form.elements.urgency.value = "programmee";
    form.date.value = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    form.time.value = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    state.shopSched = d;
  }
  // Enseigne : le service va de soi (repas pour un restaurant, sinon une course simple)
  { form.elements.service.value = s.kind === "restaurant" ? "repas" : "colis"; state.svcChosen = true; }
  syncVisibility(); renderQuote();
  renderShopBanner();
  renderWhenHints();
}

// ===== Panier dans plusieurs magasins (patron, 08/11) ===========================================================
// Le client passe d'un magasin à l'autre : son panier n'est plus perdu, il est gardé (« garé »). Récapitulatif dans le
// panier et sur la commande : magasin 1 (livraison normale) + magasin 2 (+10 ₪ : une autre adresse à récupérer, même
// trajet, tout livré ensemble). On valide le 1er, puis chaque autre en un toucher : c'est l'« ajout à la commande »
// déjà vérifié par la base (orders_ab_addon : même client, même adresse, magasin à 2 km, 15 min, prix addon_price).
const LS_MULTI = "livraison.multi.v1";
state.multi = (() => { try { const m = JSON.parse(localStorage.getItem(LS_MULTI)) || {};
  Object.keys(m).forEach(k => { if (!m[k] || Date.now() - m[k].at > 7 * 86400000) delete m[k]; }); return m; } catch (e) { return {}; } })();
const multiSave = () => { try { localStorage.setItem(LS_MULTI, JSON.stringify(state.multi)); } catch (e) { /* ignore */ } };
const multiList = () => Object.values(state.multi).filter(m => m && (!state.shop || m.code !== state.shop.code));
const addonPrice = () => Number(state.settings.addon_price) || 10;
const addonKm = () => Number(state.settings.addon_km) || 2;
// Coordonnées d'un magasin : les siennes, sinon celles de la vitrine
const shopXY = x => { if (!x) return null; if (x.lat != null && x.lon != null) return x; const sc = (state.showcase || []).find(z => z.code === x.code); return sc && sc.lat != null ? sc : null; };
const kmBetween = (a, b) => { a = shopXY(a); b = shopXY(b); return a && b ? 111.32 * Math.hypot(a.lat - b.lat, (a.lon - b.lon) * Math.cos(a.lat * Math.PI / 180)) : null; };
// Prix de la livraison de ce magasin en plus : 10 ₪ s'il est à 2 km du magasin principal, sinon une course normale
function multiFee(m) {
  // (coordonnées du magasin garé : reprises de la vitrine si elles manquaient au moment de le garer)
  if (m.lat == null) { const sc = (state.showcase || []).find(x => x.code === m.code); if (sc) { m.lat = sc.lat; m.lon = sc.lon; if (m.price == null) m.price = proPrice(sc); } }
  const d = kmBetween(state.shop, m);
  return d != null && d <= addonKm() ? { price: addonPrice(), near: true } : { price: m.price || addonPrice(), near: false };
}
function multiPark() {
  if (!state.shop || !state.catalog || !cartCount() || addonOn() || state.shop.demo || document.documentElement.classList.contains("for-client")) return;
  const s = state.shop;
  state.multi[s.code] = { code: s.code, name: UI.bi(s.name), short: shopShortName(), lat: s.lat, lon: s.lon, price: proPrice(s),
    cart: Object.assign({}, state.cart), mods: Object.assign({}, state.cartMods || {}), note: form.shop_order.value || "",
    lines: cartLines().filter(l => !isAddon(l.p)).map(l => ({ n: pName(l.p), q: l.qty, ph: UI.safeImg(l.p.photo) || "" })), count: cartCount(), total: cartTotal(), at: Date.now() };
  // (panier unique, 14/11) : les articles « À prendre aussi » (rayons HOP!) restent avec leur magasin, jamais perdus
  const ex = (state.extras || []).filter(Boolean);
  if (ex.length) { const m = state.multi[s.code]; m.rlx = ex.map(x => Object.assign({}, x)); m.lines = m.lines.concat(ex.map(x => ({ n: x.n, q: x.q || 1, ph: x.ph || "" })));
    m.count += ex.reduce((a, x) => a + (Number(x.q) || 1), 0); m.total += ex.reduce((a, x) => a + (Number(x.p) || 0), 0); }
  multiSave();
  toastCart(t("multiParked", { name: shopShortName() }));
}
// Page rechargée ou lien d'un autre magasin : le panier gardé sur le téléphone (autre magasin) est garé aussi
function multiParkStored(code) {
  // (lu directement : au démarrage, ce code passe avant la partie « panier gardé » plus bas)
  let c = null;
  try { c = JSON.parse(localStorage.getItem("livraison.cart.v1")); if (c && Date.now() - c.at > 7 * 86400000) c = null; } catch (e) { c = null; }
  if (!c || !c.shop || !c.snap || c.shop.code === code || state.multi[c.shop.code] || !c.snap.count) return;
  const sc = (state.showcase || []).find(x => x.code === c.shop.code) || null, nm = String(c.snap.shop_name || c.shop.code);
  state.multi[c.shop.code] = { code: c.shop.code, name: nm, short: nm.split(" · ")[0], lat: sc && sc.lat, lon: sc && sc.lon, price: sc ? proPrice(sc) : null,
    cart: c.cart || {}, mods: c.mods || {}, note: "", lines: (c.snap.items || []).map(i => ({ n: i.n, q: i.q })), count: c.snap.count, total: Number(c.snap.total) || 0, at: Date.now() };
  const ex = (c.extras || []).filter(Boolean);
  if (ex.length) { const m = state.multi[c.shop.code]; m.rlx = ex; m.lines = m.lines.concat(ex.map(x => ({ n: x.n, q: x.q || 1, ph: x.ph || "" })));
    m.count += ex.reduce((a, x) => a + (Number(x.q) || 1), 0); m.total += ex.reduce((a, x) => a + (Number(x.p) || 0), 0); }
  multiSave();
  toastCart(t("multiParked", { name: nm.split(" · ")[0] }));
}
function multiRestore(code) {
  const m = state.multi[code];
  if (!m) return;
  const ids = cgProducts().filter(p => p.available).map(p => p.id);
  state.cart = Object.fromEntries(Object.entries(m.cart || {}).filter(([id, q]) => ids.includes(id) && q > 0));
  state.cartMods = Object.fromEntries(Object.entries(m.mods || {}).filter(([id]) => state.cart[id]));
  if (m.note && !form.shop_order.value.trim()) form.shop_order.value = m.note;
  // Produits « tout le magasin » choisis depuis un autre magasin : ils reviennent dans « À prendre aussi »
  if ((m.rlx || []).length) { state.extras = (state.extras || []).filter(Boolean).concat(m.rlx); extrasNote(); }
  delete state.multi[code]; multiSave();
}
// (23/11, patron : « en rentrant dans l'autre boutique, je ne retrouve plus tous mes produits ») : les articles gardés
// dans chaque autre magasin restent visibles dans le panier (photo, nom, quantité) ; « Entrer » pour les changer
function multiLinesHtml(m) {
  const by = new Map();
  (m.lines || []).forEach(l => { if (!l || !l.n) return; const k = String(UI.bi(l.n)); const x = by.get(k) || { n: k, q: 0, ph: l.ph || "" }; x.q += Number(l.q) || 1; if (!x.ph && l.ph) x.ph = l.ph; by.set(k, x); });
  const all = [...by.values()];
  if (!all.length) return "";
  const show = all.slice(0, 8), more = all.length - show.length;
  return `<ul class="mb-lines">${show.map(x => { const ph = UI.safeImg(x.ph);
    return `<li><span class="mb-lp">${ph ? `<img src="${ph}"${UI.imgCors(ph)} alt="" loading="lazy" />` : ""}</span><bdi>${UI.esc(x.n)}</bdi><b>× ${x.q}</b></li>`; }).join("")}
    ${more > 0 ? `<li class="mb-more"><button type="button" data-multi-go="${UI.esc(m.code)}">${UI.esc(t("multiMore", { n: more }))}</button></li>` : ""}</ul>`;
}
function multiHtml(withBtns) {
  const list = multiList();
  if (!list.length || !state.shop || !proShopOn()) return "";
  const q = currentQuote(), main = q && q.total != null ? money(q.total) : money(proPrice(state.shop));
  const rows = list.map((m, i) => { const f = multiFee(m);
    return `<div class="mb-row"><span><b>${i + 2}. ${UI.esc(m.short || m.name)}</b><small>${UI.esc(t("multiItems", { n: m.count, sum: money(Math.round(m.total * 10) / 10) }))}</small></span>
      <em>+${UI.esc(money(f.price))}</em>${withBtns ? `<span class="mb-btns"><button type="button" data-multi-go="${UI.esc(m.code)}">${UI.esc(t("multiSee"))}</button><button type="button" data-multi-del="${UI.esc(m.code)}" aria-label="✕">✕</button></span>` : ""}</div>${withBtns ? multiLinesHtml(m) : ""}`; }).join("");
  const near = list.every(m => multiFee(m).near);
  return `<b class="mb-t">🛍️ ${UI.esc(t("multiTitle", { n: list.length + 1 }))}</b>
    <div class="mb-row"><span><b>1. ${UI.esc(shopShortName())}</b><small>${UI.esc(t("multiItems", { n: cartCount(), sum: money(cartTotal()) }))}</small></span><em>${UI.esc(main)}</em></div>${rows}
    <small class="mb-why">${UI.esc(t(near ? "multiWhy" : "multiWhyFar", { price: money(addonPrice()), km: addonKm() }))}</small>
    ${withBtns ? "" : `<small class="mb-how">${UI.esc(t("multiHow", { name: shopShortName() }))}</small>`}`;
}
// UN seul total (patron, 08/11), le même dans le panier et sur la commande : chaque magasin, ce que le livreur prend au
// plus près, les livraisons (dont +10 ₪ par magasin en plus), le total ; puis « on paie le montant exact du ticket »
function grandHtml() {
  if (!state.shop || !proShopOn()) return "";
  let list = [];
  try { list = multiList(); } catch (e) { list = []; }
  const ex = (state.extras || []).filter(Boolean), exOn = ex.length && form.shop_order.value.includes(t("mgAlso"));
  const exSum = exOn ? ex.reduce((a, x) => a + (Number(x.p) || 0), 0) : 0;
  if (!list.length && !exSum) return "";
  const q = currentQuote(), mainDel = q && q.total != null ? Number(q.total) : proPrice(state.shop);
  const fees = list.map(m => multiFee(m).price), del = mainDel + fees.reduce((a, b) => a + b, 0);
  const r1 = x => Math.round(x * 10) / 10;
  const rows = [[shopShortName(), money(cartTotal())]]
    .concat(list.map(m => [m.short || m.name, "≈ " + money(r1(Number(m.total) || 0))]))
    .concat(exSum ? [[t("gtNear"), "≈ " + money(Math.round(exSum))]] : [])
    .concat([[fees.length ? t("gtDelivN", { list: [money(mainDel)].concat(fees.map(f => money(f))).join(" + ") }) : t("gtDeliv"), money(del)]]);
  const goods = cartTotal() + list.reduce((a, m) => a + (Number(m.total) || 0), 0) + exSum;
  return `<div class="gt">${rows.map(([a, b]) => `<div class="gt-row"><span>${escHop(a)}</span><b>${UI.esc(b)}</b></div>`).join("")}
    <div class="gt-tot"><span>${UI.esc(t("gtTotal"))}</span><b>≈ ${UI.esc(money(r1(goods + del)))}</b></div>
    <small>${UI.esc(t("gtTicket"))}</small></div>`;
}
function renderMulti() {
  const h1 = multiHtml(true), h2 = multiHtml(false);
  if ($("#multiCart")) { $("#multiCart").innerHTML = h1; $("#multiCart").classList.toggle("hidden", !h1); }
  const g = grandHtml();
  if ($("#multiSum")) { $("#multiSum").innerHTML = h2 + g; $("#multiSum").classList.toggle("hidden", !(h2 || g)); }
  // (un seul total à l'écran : la ligne « Total livraison » s'efface quand le total de toute la commande est là)
  const tl = $("#summary .total"); if (tl) tl.classList.toggle("hidden", !!g);
}
// Commande envoyée : chaque autre magasin garé se valide en un toucher (ajout à cette commande, adresse déjà remplie)
function renderMultiDone(saved) {
  // L'ajout se rattache toujours à la 1re commande (la base refuse un ajout d'un ajout)
  if (saved && !saved.addon_of) state.multiRoot = saved.token;
  const tok = saved && (saved.addon_of ? state.multiRoot : saved.token);
  if (saved) saved = Object.assign({}, saved, { token: tok });
  const box = $("#multiDone"), list = Object.values(state.multi).filter(m => m && (!saved || m.code !== saved.shop_code));
  box.classList.toggle("hidden", !list.length || !saved || !saved.token);
  if (!list.length || !saved || !saved.token) { box.innerHTML = ""; return; }
  box.innerHTML = `<b class="mb-t">🛍️ ${UI.esc(t("multiNextT"))}</b>` + list.map(m => `<button type="button" class="btn btn-primary btn-block mb-next" data-multi-next="${UI.esc(m.code)}" data-tok="${UI.esc(saved.token)}">
    ➕ ${UI.esc(t("multiNext", { name: m.short || m.name, price: money(multiFee(m).price) }))}</button>`).join("")
    + `<small class="mb-why">${UI.esc(t("multiNextS"))}</small>`;
}
document.addEventListener("click", async e => {
  const go = e.target.closest("[data-multi-go]"), del = e.target.closest("[data-multi-del]"), nx = e.target.closest("[data-multi-next]");
  if (!go && !del && !nx) return;
  e.preventDefault();
  if (del) { delete state.multi[del.dataset.multiDel]; multiSave(); renderMulti(); renderCartIcon(); return; }
  $("#cartSheet").classList.add("hidden");
  if (go) { await loadShop(go.dataset.multiGo); return; }
  // Magasin suivant : ajout à la commande qui vient de partir (même adresse, livraison 10 ₪)
  $("#doneModal").classList.add("hidden");
  setView("order", true);
  await loadShop(nx.dataset.multiNext, true);
  await initAddon(nx.dataset.tok);
  renderCatalog(); renderQuote();
  if (cartCount()) setTimeout(openCart, 300);
});

// Chaque ouverture de commerce a son numéro : une réponse en retard d'un commerce touché avant est ignorée
let shopSeq = 0;
// (patron 28/11 : « quand je clique sur Max Stock, je retourne à l'accueil ») Sur un réseau lent, la fiche du magasin met
// plusieurs secondes à arriver et rien ne bougeait : on montre tout de suite « Ouverture de Max Stock… » avec son logo.
function shopLoading(code, on) {
  let el = document.getElementById("shopLoad");
  if (!on) { if (el) el.remove(); return; }
  const sc = (state.showcase || []).find(x => x.code === code) || {};
  const nm = (D4_NAMES[code] || [])[I18N.lang === "he" ? 1 : 0] || (sc.name ? d3Name(UI.bi(sc.name)) : "");
  const lg = UI.safeImg(sc.logo);
  if (!el) { el = document.createElement("div"); el.id = "shopLoad"; el.className = "shop-load"; el.setAttribute("role", "status"); document.body.appendChild(el); }
  el.innerHTML = `<div class="sl-in">${lg ? `<img src="${UI.esc(lg)}" alt="" />` : `<img src="img/hoppy-vit.webp" alt="" />`}<b>${UI.esc(t("shopOpening", { name: nm || "HOP!" }))}</b><i class="sl-bar"><i></i></i></div>`;
}
async function loadShop(code, stay) {
  if (state.shop && state.shop.code !== code) multiPark();
  else if (!state.shop) multiParkStored(code);
  const seq = ++shopSeq;
  if (!stay) shopLoading(code, true);
  // On vide tout de suite le menu affiché : rien du commerce précédent ne doit rester pendant le chargement
  state.catalog = null; state.cart = {};
  renderCatalog();
  let shop = null;
  // réseau qui coupe : on réessaie deux fois avant d'abandonner
  for (let i = 0; i < 3 && !shop; i++) {
    if (i) await new Promise(r => setTimeout(r, 1200 * i));
    if (seq !== shopSeq) return;
    try { shop = await Store.shopByCode(code); } catch (e) { shop = null; }
  }
  if (seq !== shopSeq) return;
  state.shop = shop;
  if (!state.shop) { shopLoading(code, false); toastCart(t("shopOpenFail"), 5000); return; }
  UI.track("shop_view", { shop_code: state.shop.code });
  // Sur le téléphone du commerce : son carnet pro
  const token = Store.shopTokenFor(state.shop.code);
  if (token) {
    try {
      const d = await Store.shopDashboard(token);
      if (d && d.shop) state.pro = { token, credits: Number(d.shop.credits || 0) };
    } catch (e) { /* pas de carnet */ }
  }
  applyShop();
  setTimeout(() => shopLoading(code, false), stay ? 0 : 350);
  // Commerces à créneaux (patron, 15/11 : Roladin) : toujours programmé, le calendrier de la semaine (jour + heure) s'ouvre tout de suite
  if ((CONFIG.slotShops || []).includes(String(state.shop.code || "").toUpperCase())) {
    const pr = form.querySelector('input[name=urgency][value=programmee]');
    if (pr && !pr.checked) { pr.checked = true; pr.dispatchEvent(new Event("change", { bubbles: true })); }
    try { syncVisibility(); renderSlots(); renderQuote(); } catch (e) { /* ignore */ }
  }
  try { sessionStorage.setItem(SS_SHOP, JSON.stringify({ code: state.shop.code, dir: state.shopDir || "" })); } catch (e) { /* ignore */ }
  const cat = loadCatalogFor(state.shop);
  if (!stay) setTimeout(() => $("#commander").scrollIntoView({ behavior: "smooth" }), 300);
  return cat;
}
// Commerce ouvert dans cet onglet : un rechargement de la page le rouvre (pas une nouvelle ouverture de l'appli)
const SS_SHOP = "livraison.openShop.v1";
const forgetOpenShop = () => { try { sessionStorage.removeItem(SS_SHOP); } catch (e) { /* ignore */ } };

// --- Demande de devis (tournée quotidienne, carnet…) : pro ou particulier, dans l'application --
let reqKind = "pro";
function openRequest(topic) {
  const f = $("#reqForm");
  $("#reqCity").innerHTML = CONFIG.cities.map(c => `<option value="${c.id}">${UI.esc(c[I18N.lang])}</option>`).join("");
  $("#reqCity").value = CONFIG.homeCity;
  const p = Store.getProfile();
  if (!f.name.value && p.contact_name) f.name.value = p.contact_name;
  if (!f.phone.value && p.contact_phone) f.phone.value = p.contact_phone;
  if (!f.company.value && p.company) f.company.value = p.company;
  // Carnet mis de côté par le patron : plus proposé dans les demandes
  const carnetOpt = f.topic.querySelector('option[value="carnet"]');
  if (carnetOpt) { carnetOpt.hidden = carnetOpt.disabled = !CONFIG.partners.carnet.offered; }
  f.topic.value = topic === "carnet" && !CONFIG.partners.carnet.offered ? "tournee" : topic || "tournee";
  $("#reqError").classList.add("hidden");
  $("#reqDone").classList.add("hidden");
  $("#reqSend").classList.remove("hidden");
  $("#reqModal").classList.remove("hidden");
}
function setReqKind(k) {
  reqKind = k;
  document.querySelectorAll("#reqKind [data-kind]").forEach(b => b.classList.toggle("on", b.dataset.kind === k));
  $("#reqCompany").classList.toggle("hidden", k !== "pro");
}
async function sendRequest(e) {
  e.preventDefault();
  const f = e.target, v = k => f.elements[k].value.trim();
  const err = $("#reqError");
  if (!v("name") || !phoneOk(v("phone")) || (reqKind === "pro" && !v("company"))) {
    err.textContent = t("rqErr"); err.classList.remove("hidden"); return;
  }
  err.classList.add("hidden");
  const btn = $("#reqSend");
  btn.disabled = true;
  try {
    await Store.createRequest({ kind: reqKind, topic: v("topic"), name: v("name"), company: reqKind === "pro" ? v("company") : null,
      phone: formatPhone(v("phone")), city: v("city"), frequency: v("frequency") || null, message: v("message") || null, lang: I18N.lang });
    $("#reqDone").textContent = t("rqDone");
    $("#reqDone").classList.remove("hidden");
    btn.classList.add("hidden");
    f.frequency.value = f.message.value = "";
  } catch (ex) {
    err.textContent = t("errSend", { phone: CONFIG.phoneDisplay }); err.classList.remove("hidden");
  } finally { btn.disabled = false; }
}

// --- Accueil façon appli : carte, « Où on livre ? », livreurs autour, raccourcis ------------
const home = { map: null, pins: {}, line: null, scoots: [], ac: {}, pos: null, nearby: [], key: "", when: "now" };
// Ouvert : aux horaires, et à toute heure dès qu'un livreur libre est en ligne (le patron compris)
const courierFree = () => (home.nearby || []).some(c => c.free);
// (31/12, accord du patron) patron hors service en pleine journée : partout « On prend votre commande, on vous confirme l'heure »
// (avant, l'accueil le disait mais la commande disait encore « on vous livre dès l'ouverture »)
function dayTake() { return !state.settings.accepting && Pricing.isOpenNow(CONFIG); }
function openNow() { return !!state.settings.accepting && (Pricing.isOpenNow(CONFIG) || courierFree()); }
// « Dès que possible » / « Express » : une vraie estimation selon les livreurs libres près du départ
// (pas de « dans les 3 heures » pour un repas : soit un livreur arrive vite, soit on le dit)
function etaToPickup() {
  const free = (home.nearby || []).filter(c => c.free);
  if (!free.length) return null;
  const c0 = Pricing.cityById(CONFIG, cityOf("from")) || Pricing.cityById(CONFIG, CONFIG.homeCity);
  const target = state.fromPoint || home.pos || { lat: c0.lat, lon: c0.lon };
  return Math.max(3, Math.min(...free.map(c => Pricing.etaMinutes({ lat: Number(c.lat), lon: Number(c.lon) }, target))));
}
function renderWhenHints() {
  if (!$("#asapSmall")) return;
  const eta = etaToPickup(), online = (home.nearby || []).length, food = val("service") === "repas";
  // Dès que possible : proposée par vagues, et un livreur peut la prendre en finissant sa course → une fourchette.
  // Express : le livreur libre le plus proche, tout de suite, sans autre course → le temps le plus court.
  const asap = eta != null ? t(food ? "wEtaFoodRange" : "wEtaRange", { min: eta, max: eta + 10 })
    : online ? t("wBusy") : food || !Pricing.isOpenNow(CONFIG) ? t("wNone") : t("w_asap_d");
  $("#asapSmall").textContent = asap;
  const ex = $("#expressSmall"), exInput = form.querySelector('input[name=urgency][value=express]');
  const exOk = eta != null;
  ex.textContent = exOk ? `${t("wExpressEta", { min: eta })} · +${money(P.express)}` : t("wExpressNone");
  // Enseigne fermée maintenant : seulement « Programmer » (à son heure d'ouverture)
  const shut = !!(state.shop && shopSide() && !shopOpenAt(new Date())), asapInput = form.querySelector('input[name=urgency][value=asap]');
  if (shut) { const lb = t("shClosedShort", { name: shopShortName() }); $("#asapSmall").textContent = lb; ex.textContent = lb; }
  // (HOP! ne prend pas de course maintenant : pareil, on programme d'office au premier créneau)
  // (hors horaires sans livreur libre aussi : la pastille dit « on vous livre dès l'ouverture », la commande suit)
  const noNow = shut || !state.settings.accepting || !openNow();
  // Fermé : pas de choix à faire, le calendrier est là tout de suite (jour et heure déjà mis), on passe à la suite
  const was = form.classList.contains("no-now");
  form.classList.toggle("no-now", noNow);
  $("#whenClosed").textContent = noNow ? t(!shut && dayTake() ? "slNoNowDay" : "slNoNow") : "";
  if (was !== noNow) setTimeout(renderShopBanner, 0);
  exInput.disabled = !exOk || noNow;
  exInput.closest(".choice").classList.toggle("disabled", !exOk || noNow);
  asapInput.disabled = noNow;
  asapInput.closest(".choice").classList.toggle("disabled", noNow);
  if (noNow && !form.querySelector('input[name=urgency][value=programmee]').checked) {
    form.querySelector('input[name=urgency][value=programmee]').checked = true;
    if (!shut) state.autoSched = true;
    syncVisibility(); renderQuote();
  } else if (!noNow && state.autoSched && val("urgency") === "programmee") {
    // HOP! reprend les courses : l'heure mise d'office (pas choisie par le client) redevient « Dès que possible »
    state.autoSched = false; asapInput.checked = true;
    syncVisibility(); renderQuote();
  } else if (!exOk && exInput.checked) asapInput.checked = true;
}
document.addEventListener("click", e => {
  if (!e.target.closest("[data-ob-plan]")) return;
  const w = $("#homeWhen");
  if (!w) return;
  if (vitOn()) { $("#accueil").classList.add("when-open"); renderSlots(); }
  w.scrollIntoView({ behavior: "smooth", block: "center" });
  w.classList.remove("flash"); void w.offsetWidth; w.classList.add("flash");
});
function renderOpenBadge() {
  renderWhenHints();
  const open = openNow(), online = (home.nearby || []).length;
  // Fermé : on dit pourquoi (tous en course, ou personne de connecté) plutôt qu'un simple « Fermé »
  const key = dayTake() ? "dayTake" : !state.settings.accepting ? "closedNow"
    : open ? (courierFree() || !online ? "openNow" : "openBusy")
    : online ? "allBusy" : "allOff";
  const txt = t(key);
  if (D2 && !open) {
    // Nouveau design : une fine pastille sur une ligne (la carte reste dégagée) + « Programmer »
    const short = (t("k2Short") || {})[key] || txt.split(" · ")[0];
    // Fermé : « Commandez maintenant, on vous livre dès l'ouverture » (patron, 08/11) : la commande part programmée d'office
    $("#openBadge").innerHTML = `<span class="ob-txt">${UI.esc(short)}</span>${key === "allBusy" ? `<button type="button" class="ob-plan" data-ob-plan>${UI.esc(t("k2PlanShort"))} ›</button>` : ""}`;
    $("#openBadge").title = txt;
  } else $("#openBadge").textContent = txt;
  $("#openBadge").classList.toggle("closed", !open);
  vitRender();
  return open;
}
// Le commerce commande lui-même une course (son téléphone) : n° de commande à 3 chiffres pour le sac
const shopSelf = () => shopPicked() && !!state.pro && !proShopOn();
// (les rayons à cocher en premier — pharmacie, tabac & alcool, boulangerie, makolet : c'est nouveau, il faut les voir)
// La makolet en premier (patron, 15/11) : le carré des produits de tous les jours
const RAYON_KINDS = ["shop", "pharm", "tabac", "bakery", "baby", "pets", "home", "gift"];
// Ordre des petits carrés : la makolet et les rayons du quotidien, puis les mezouzot, puis le reste
const HOME_ORDER = ["shop", "pharm", "tabac", "bakery", "mezouza", "baby", "pets", "home", "gift"];
const HOME_KINDS = EXAMPLES.filter(e => !e.set.to_city).sort((a, b) => (HOME_ORDER.indexOf(a.id) + 1 || 99) - (HOME_ORDER.indexOf(b.id) + 1 || 99));
const homeInput = which => $(which === "from" ? "#homeFrom" : "#homeTo");
const homeNo = which => $(which === "from" ? "#homeFromNo" : "#homeToNo");
const isRtl = () => document.documentElement.dir === "rtl";
// ✕ : effacer l'adresse d'un geste (le texte, le numéro, le point sur la carte), et on peut retaper tout de suite
const syncHomeX = which => $(`[data-hclear="${which}"]`).classList.toggle("hidden", !homeInput(which).value);
function clearHomeAddr(which, quiet) {
  const input = homeInput(which), pre = prefixOf(which);
  if (which === "to" && !quiet) state.toCleared = true;
  input.value = "";
  input.dispatchEvent(new Event("input", { bubbles: true }));
  state.pick[which] = null; state[which + "Point"] = null;
  form.elements[pre + "_address"].value = ""; form.elements[pre + "_number"].value = ""; homeNo(which).value = "";
  if (home.ac[which]) home.ac[which].reset();
  if (ac[which]) ac[which].reset();
  setBrandMode(which, false);
  renderQuote(); renderShopBanner(); renderSaveBtns(); syncHome();
  if (!quiet) input.focus();
}
const addrReady = which => { const pre = prefixOf(which); const p = state.pick[which];
  return !!val(pre + "_address").trim() && (!!val(pre + "_number").trim() || !!(p && p.brand)); };

// --- Accueil vitrine ---------------------------------------------------------------------------------
// Bandeaux des commerces à la une : ceux que le patron met en avant (🔥) et les boutiques HOP! (6 au plus) ; photo, logo, accroche
function vitBanners() {
  try {
    const list = (state.showcase || []).filter(s => UI.safeImg(s.cover) && !s.paused && (s.featured || isHopShop(s)))
      // Dans l'ordre choisi par le patron (panneau patron → Commerces : ▲▼ ou « Position sur l'accueil »), puis les mis en avant
      .sort((a, b) => ((a.rank != null ? Number(a.rank) : 99) - (b.rank != null ? Number(b.rank) : 99)) || (!!b.featured - !!a.featured)).slice(0, 6);
    return list.map(s => {
      const st = shopState(s), shut = st && !st.open, logo = UI.safeImg(s.logo);
      const recent = s.created_at && Date.now() - new Date(s.created_at) < 30 * 86400000;
      const sub = isHopShop(s) ? t("vitBanHop") : firstPhrase(UI.shopText(s, "tagline")) || t("vitBanAny");
      return `<button type="button" class="k2-card vit-ban" data-pro="${UI.esc(s.code)}">
        <img class="vb-cover" src="${UI.safeImg(s.cover)}" alt="" loading="lazy" decoding="async" />
        <span class="k2-txt"><em>${UI.esc(t(recent ? "hpTag" : "vitBanTop"))}</em><b>${escHop(UI.bi(s.name))}</b><small>${UI.esc(sub)}</small>
          <span class="k2-go">${UI.esc(t(shut ? "k2Prog" : "k2Discover"))} <i aria-hidden="true">›</i></span></span>
        ${logo ? `<span class="vb-logo"><img src="${logo}" alt="" loading="lazy" /></span>` : ""}</button>`;
    });
  } catch (e) { return []; }
}
// Course libre (colis, documents, commerce hors appli) : la carte et les adresses s'ouvrent ; le retour revient à la vitrine
function enterCourse(focusWhich) {
  if (!VIT) return;
  const ch = $("#accueil");
  setView("home", false);
  if (!ch.classList.contains("course")) {
    ch.classList.add("course"); ch.classList.remove("when-open");
    state.vitY = window.scrollY;
    if (location.hash !== "#course") { history.pushState(null, "", location.pathname + location.search + "#course"); here = location.href; state.courseFromVit = true; }
    window.scrollTo(0, 0);
    requestAnimationFrame(() => { if (home.map) { home.map.invalidateSize(); renderHomeMap(true); } });
    UI.track("home_course");
  }
  if (focusWhich) setTimeout(() => { const i = homeInput(focusWhich); if (i) nativeFocus.call(i); }, 320);
}
function leaveCourse() {
  if (state.courseFromVit && location.hash === "#course") { state.courseFromVit = false; history.back(); return; }
  history.replaceState(null, "", location.pathname + location.search); here = location.href; routeHash();
}
// Haut de la vitrine : l'adresse de livraison, l'heure, et une fine pastille si on ne peut pas partir maintenant
function vitRender() {
  if (!VIT || !$("#vitAddr")) return;
  try { vitRenderNow(); } catch (e) { /* accueil pas encore prêt : redessiné au prochain passage */ }
}
function vitRenderNow() {
  const street = val("dropoff_address").split(",")[0].trim(), no = val("dropoff_number").trim();
  const txt = street ? (no && !new RegExp("\\b" + no + "\\b").test(street) ? `${street} ${no}` : street) : "";
  const saved = txt && Store.getAddresses().find(a => !a.brand && state.pick.to && a.lat != null && Math.abs(a.lat - state.pick.to.lat) < 1e-4 && Math.abs(a.lon - state.pick.to.lon) < 1e-4);
  const tag = saved && saved.tag ? (saved.tag === "home" ? "🏠" : saved.tag === "work" ? "💼" : "") : "";
  { const z = $("#vitAddr small"); if (z) z.textContent = t(txt ? "vitTo" : "vitZone"); }
  $("#vitAddrTxt").innerHTML = txt ? `<bdi>${UI.esc(txt)}</bdi>` : UI.esc(t("vitAddrPick"));
  $("#vitAddr > i").textContent = tag || "📍";
  const cur = currentWhen(), opt = whenOptions().find(o => o.id === cur);
  const at = val("urgency") === "programmee" && pickupDate();
  const pausedAuto = !state.settings.accepting && state.autoSched && val("urgency") === "programmee" && document.documentElement.classList.contains("d3");
  $("#vitWhenTxt").textContent = pausedAuto ? t(Pricing.isOpenNow(CONFIG) ? "d3WhenDay" : "d3WhenBack") : cur === "now" ? t("hmNow").replace(/^\P{L}+/u, "")
    : at ? vitWhenShort(at) : t({ in1h: "hmIn1h", tonight: "hmTonight", tomorrow: "hmTomorrow", opens: "hmOpens", other: "vitOther" }[cur] || "vitOther", { h: (opt && (opt.h || (opt.d ? hhmm(opt.d) : ""))) || "" });
  $("#vitWhen").classList.toggle("on", $("#accueil").classList.contains("when-open"));
  const open = openNow(), st = $("#vitStatus");
  if (!open && document.documentElement.classList.contains("d3")) {
    // Design clair (patron, 17/11) : un encart pâle bien lisible « Livraisons en pause », sans heure inventée quand le
    // patron s'est mis lui-même hors service (on ne sait pas quand il reprend) ; hors des horaires : l'heure de reprise
    const busy = !!$("#openBadge [data-ob-plan]"), paused = !state.settings.accepting;
    const when = !busy && !paused && val("urgency") === "programmee" && pickupDate();
    const at = when && (() => { const d = new Date(when), z = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime(), diff = Math.round((z(d) - z(new Date())) / 86400000);
      return diff === 0 ? t("d3AtToday", { h: hhmm(d) }) : diff === 1 ? t("d3AtTomorrow", { h: hhmm(d) }) : t("d3AtDay", { d: (DAYS[I18N.lang] || DAYS.fr)[d.getDay()].toLowerCase(), h: hhmm(d) }); })();
    const D4S = document.documentElement.classList.contains("d4");   // design tuiles : une ligne courte (patron 22/11)
    // Patron hors service mais en pleine journée (horaires d'ouverture) : on prend la commande et on confirme l'heure
    // (patron, 21/12 : « Livraisons en pause » toute la journée faisait fuir les clients)
    const day = !busy && paused && Pricing.isOpenNow(CONFIG);
    // (audit 30/12) la nuit, on dit à partir de quelle heure on confirme (les horaires réglés par le patron)
    const nx = paused && !busy && !day && nextOpenTxt();
    const title = busy ? t("d3OffBusy") : day ? t("d3DayT") : t("d3OffT"), sub = day ? t(D4S ? "d4DayS" : "d3DayS") : D4S ? (busy ? t("d4OffBusyS") : at ? t("d4OffAt", { h: at }) : nx ? t("d4OffNx", { h: nx }) : t("d4OffS")) : busy ? t("d3OffBusyS") : at ? t("d3OffAt", { h: at }) : t("d3OffS");
    const html = `<s class="d3-dot" aria-hidden="true"></s><span><b>${UI.esc(title)}</b><small>${UI.esc(sub)}</small></span>${busy ? `<button type="button" class="d3-off-plan" data-ob-plan>${UI.esc(t("k2PlanShort"))}</button>` : ""}`;
    if (st.dataset.html !== html) { st.innerHTML = html; st.dataset.html = html; }
    st.classList.toggle("busy", busy); st.classList.toggle("day", day);
    st.title = $("#openBadge").title || $("#openBadge").textContent.trim();
  } else if (!open) {
    const short = ($("#openBadge .ob-txt") || $("#openBadge")).textContent.trim();
    st.innerHTML = `<span>${UI.esc(short)}</span>${$("#openBadge [data-ob-plan]") ? `<button type="button" class="ob-plan" data-ob-plan>${UI.esc(t("k2PlanShort"))} ›</button>` : ""}`;
  }
  st.classList.toggle("hidden", open);
  vitMyShop();
  const base = money(Pricing.cityToCity(CONFIG, CONFIG.homeCity, CONFIG.homeCity)), city = I18N.cityName(CONFIG.homeCity);
  $("#vitCoursePrice").textContent = t("vitCoursePrice", { city, price: base });
  // Design clair (patron, 17/11 : « qu'ils voient qu'il y a 25 ₪ la course ») : icône scooter sur carré pastel,
  // une phrase courte, et le prix en gros à droite (« dès 25 ₪ en ville »)
  if (document.documentElement.classList.contains("d3")) {
    const vc = $("#vitCourse");
    if (!vc.querySelector(".vc-ic")) { const ic = document.createElement("s"); ic.className = "vc-ic"; ic.setAttribute("aria-hidden", "true"); vc.prepend(ic); }
    let tag = vc.querySelector(".vc-tag"); if (!tag) { tag = document.createElement("span"); tag.className = "vc-tag"; vc.appendChild(tag); }
    const th = `<small>${UI.esc(t("d3From"))}</small><b dir="ltr">${UI.esc(base)}</b><small>${UI.esc(t("d3InCity"))}</small>`;
    if (tag.dataset.html !== th) { tag.innerHTML = th; tag.dataset.html = th; }
    const sub = vc.querySelector(".vc-price"); if (sub.textContent !== t("d3CourseS")) sub.textContent = t("d3CourseS");
  }
  const zone = money(((CONFIG.pricing || {}).areas || {}).price || 30);
  const trust = [t("vitTrust1"), t("vitTrust2", { price: base, city, zone })].map(x => `<span>${UI.esc(x)}</span>`).join("");
  if ($("#vitTrust").dataset.html !== trust) { $("#vitTrust").innerHTML = trust; $("#vitTrust").dataset.html = trust; }
}
// Le téléphone d'un commerce (patron, 17/11 : Bluevie n'arrivait pas à son espace et refaisait une commande client avec
// deux adresses) : en haut de l'accueil, « Votre commerce » + « Envoyer une course à un client » ouvre son espace,
// formulaire ouvert (départ = sa boutique, déjà enregistrée ; il ne donne que l'adresse du client)
function vitMyShop() {
  const mine = (Store.myShops && Store.myShops()) || [], top = $("#vitTop");
  let card = $("#vitMyShop");
  if (!mine.length || !top) { if (card) card.remove(); return; }
  const m = mine[0], sc = (state.showcase || []).find(x => x.code === m.code);
  let saved = ""; try { saved = localStorage.getItem("hop.shopName." + m.code) || ""; } catch (e) { /* stockage bloqué */ }
  const raw = String(m.code || "").replace(/^HOP/, ""), name = sc ? UI.bi(sc.name) : saved ? UI.bi(saved) : raw.charAt(0) + raw.slice(1).toLowerCase();
  const html = `<span class="vms-t"><small>${UI.esc(t("vmsMine"))}</small><b>${UI.esc(t("vmsSend"))}</b><em>${UI.esc(name ? t("vmsSub", { name }) : t("vmsSub0"))}</em></span><span class="vms-go" aria-hidden="true"></span>`;
  if (!card) { card = document.createElement("a"); card.id = "vitMyShop"; card.className = "vit-myshop"; top.prepend(card); card.addEventListener("click", () => UI.track("myshop_send", { shop_code: m.code || "" })); }
  card.href = `commerce.html?k=${encodeURIComponent(m.token)}&send=1`;
  if (card.dataset.html !== html) { card.innerHTML = html; card.dataset.html = html; }
}
// « Qu'est-ce qu'on vous apporte ? » : ce que le client écrit devient sa commande (« J'achète pour vous » : le livreur
// va au magasin et l'achète), même dans un commerce qui n'est pas sur HOP!
function startFreeOrder(q) {
  q = String(q || "").trim();
  if (norm(q).length < 2) return;
  $("#homeFindList").classList.add("hidden");
  $("#homeFind").value = ""; $("#homeFind").blur();
  UI.track("home_any", { q: q.slice(0, 40) });
  goKind("shop");
  const cur = form.shopping_list.value.trim();
  form.shopping_list.value = cur && !cur.includes(q) ? cur + "\n" + q : cur || q;
  form.shopping_list.rows = Math.min(9, Math.max(3, form.shopping_list.value.split("\n").length + 1));
  form.shopping_list.dispatchEvent(new Event("input", { bubbles: true }));
  // On montre tout de suite la liste écrite (sinon on arrivait en haut du rayon, « 0 / 24 articles » : on croyait que
  // rien n'avait marché), avec un petit éclat
  setTimeout(() => {
    const box = form.shopping_list.closest("label") || form.shopping_list;
    box.scrollIntoView({ block: "center", behavior: "smooth" });
    box.classList.remove("list-flash"); void box.offsetWidth; box.classList.add("list-flash");
    toastCart(t("listReady"));
  }, 650);
}
// Exemples qui s'écrivent tout seuls dans la recherche (on comprend tout de suite qu'on peut tout demander)
function vitTypewriter() {
  const inp = $("#homeFind");
  if (!inp) return;
  let i = 0, n = 0, wait = 0;
  setInterval(() => {
    if (document.hidden || document.activeElement === inp || inp.value || !vitOn()) return;
    const list = t("vitAskEx");
    if (!Array.isArray(list) || !list.length) return;
    if (wait > 0) { wait--; return; }
    const ex = list[i % list.length];
    n++;
    inp.placeholder = "🔎 " + ex.slice(0, n);
    if (n >= ex.length) { n = 0; i++; wait = 22; }
  }, 70);
}
// « Quand » en court : 21:00 · Demain 09:00 · Ven. 09:00 (jamais coupé)
function vitWhenShort(at) {
  const d = new Date(at), h = hhmm(d), day = x => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
  const diff = Math.round((day(d) - day(new Date())) / 86400000);
  if (diff === 0) return t("vitToday", { h });
  if (diff === 1) return t("vitTomorrow", { h });
  const nm = (DAYS[I18N.lang] || DAYS.fr)[d.getDay()];
  return `${I18N.lang === "he" ? nm : nm.slice(0, 3) + "."} ${h}`;
}
let goField = () => {};
function initVitrine() {
  const h = $("#homeProBox .ch-h");
  if (h) { h.dataset.i18n = "vitShopsT"; h.textContent = t("vitShopsT"); }
  if (!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) vitTypewriter();
  const find = $("#homeProBox .sc-find");
  if (find) $("#vitHero").appendChild(find);
  const vp = document.querySelector(".vit-voice"); if (find && vp) find.after(vp); setTimeout(hvKeepBar, 0);
  const vi = document.querySelector(".vit-inst"); if (vp && vi) vp.after(vi);   // (« Installez HOP! sur votre iPhone » sous Hoppy)
  // « Commander à nouveau » tout en haut, juste sous la recherche (patron, 15/11 : le client fidèle retrouve sa commande
  // habituelle en un toucher, sans chercher) ; vide pour un nouveau client, donc invisible
  const rp = $("#homeRepeat"), vt = $("#vitTop"); if (rp && vt) vt.after(rp);
  // Idées en un geste : elles remplissent la recherche (la liste montre tout de suite la magie de Hoppy)
  const ideas = document.createElement("div");
  ideas.className = "vit-ideas"; ideas.id = "vitIdeas";
  $("#vitHero").appendChild(ideas);
  const drawIdeas = () => { const l = t("vitIdeas"); ideas.innerHTML = Array.isArray(l) ? l.map((x, i) => `<button type="button" data-idea="${i}">${UI.esc(x[0])}</button>`).join("") : ""; };
  drawIdeas(); window.addEventListener("hop:lang", drawIdeas);
  ideas.addEventListener("click", e => {
    const b = e.target.closest("[data-idea]"); if (!b) return;
    const x = (t("vitIdeas") || [])[Number(b.dataset.idea)];
    if (!x) return;
    if (!x[1]) return goField(addrReady("to") ? "from" : "to");
    const inp = $("#homeFind"); inp.value = x[1]; inp.focus(); homeFind(x[1]);
  });
  // (une seule page : l'adresse et la course libre se remplissent ici, sans changer d'écran)
  // (design épuré d3 : les champs d'adresse de la course libre ne s'ouvrent que quand on en a besoin)
  goField = which => { if (document.documentElement.classList.contains("d3")) $("#accueil").classList.add("d3c"); const i = homeInput(which); if (!i) return; nativeScrollIntoView.call(i.closest(".ch-line") || i, { block: "center", behavior: "smooth" }); setTimeout(() => nativeFocus.call(i, { preventScroll: true }), 380); };
  $("#vitAddr").addEventListener("click", () => goField("to"));
  $("#vitWhen").addEventListener("click", () => { $("#accueil").classList.toggle("when-open"); renderSlots(); vitRender(); });
  $("#homeWhen").addEventListener("click", e => { const w = e.target.closest("[data-when]"); if (w && w.dataset.when !== "other") setTimeout(() => { $("#accueil").classList.remove("when-open"); vitRender(); }, 0); });
  $("#vitCourse").addEventListener("click", () => goField(addrReady("to") ? "from" : "to"));
  if (CONFIG.taxiMoto && CONFIG.taxiMoto.ouvert && $("#vitTaxi")) {
    // Bien en vue : juste sous la recherche, avant les rubriques (les blocs de l'accueil arrivent un peu après)
    const vt = $("#vitTaxi"); vt.classList.remove("hidden");
    let tries = 0;
    const place = () => { const at = $("#d5Tick") || $("#d5Kinds"); if (at && at.parentNode) { at.parentNode.insertBefore(vt, at); vt.style.order = getComputedStyle(at).order; } else if (++tries < 20) setTimeout(place, 250); };
    place();
  }
  $("#homeBack").addEventListener("click", leaveCourse);
  // Bandeaux : ils défilent seuls (toutes les 5 s), s'arrêtent quand on les touche
  let touchAt = 0;
  document.addEventListener("pointerdown", e => { if (e.target.closest && e.target.closest("#homePharma")) touchAt = Date.now(); }, true);
  setInterval(() => {
    const row = $("#homePharma .k2-row");
    if (!row || document.hidden || !vitOn() || document.body.dataset.view !== "home" || Date.now() - touchAt < 9000) return;
    if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = row.getBoundingClientRect();
    if (r.bottom < 0 || r.top > innerHeight || !row.firstElementChild) return;
    const w = row.firstElementChild.offsetWidth + 12, n = row.children.length, i = Math.round(Math.abs(row.scrollLeft) / w), nx = (i + 1) % n;
    row.scrollTo({ left: (isRtl() ? -1 : 1) * nx * w, behavior: nx ? "smooth" : "auto" });
  }, 5000);
  vitRender();
}
function initHome() {
  ["from", "to"].forEach(which => {
    const input = homeInput(which), pre = prefixOf(which);
    home.ac[which] = Places.attach(input, {
      lang: () => I18N.lang,
      texts: () => ({ none: t("addrNone"), down: t("addrDown"), partner: t("ensPartner"), notOnMap: t("addrNotOnMap"), notOnMapSub: t("addrNotOnMapSub"), brandAddr: t("addrBrandAddr"), soon: t("addrSoon"), didYouMean: t("addrDidYou") }),
      onPick: p => {
        onPlacePicked(which, p, true);
        if (ac[which]) ac[which].setPicked(p.label);
        // Rue sans numéro : on le demande tout de suite, sur place
        if (!p.housenumber && !p.brand) setTimeout(() => homeNo(which).focus(), 60);
        else if (which === "from" && !state.pick.to) setTimeout(() => homeInput("to").focus(), 60);
      },
      quick: () => quickPlaces(which, true),
      suggest: which === "from" ? buySuggest : null,
      groceryOnly: which === "from" ? (q => val("service") === "achat" && rayonHits(q, 1).length > 0) : null,
      suggestLater: which === "from" ? buySuggestLater : null,
      streetsOnly: which === "to",
      onClear: () => {
        state.pick[which] = null;
        if (ac[which]) ac[which].reset();
        setBrandMode(which, false);
        renderQuote(); renderShopBanner(); renderSaveBtns();
      }
    });
    // Adresse tapée sans la choisir dans la liste : elle part telle quelle dans le formulaire
    input.addEventListener("input", () => { form.elements[pre + "_address"].value = input.value; syncHomeX(which); renderQuote(); });
    $(`[data-hclear="${which}"]`).addEventListener("click", () => clearHomeAddr(which));
    homeNo(which).addEventListener("input", e => { form.elements[pre + "_number"].value = e.target.value; $("#homeErr").classList.add("hidden"); renderQuote(); });
  });
  $("#homeSwap").addEventListener("click", swapRoute);
  $("#homeGo").addEventListener("click", homeGo);
  // ◎ : la carte se centre sur moi (point bleu), bien zoomée
  $("#homeLocate").addEventListener("click", async () => {
    const b = $("#homeLocate");
    if (b.classList.contains("busy")) return;
    b.classList.add("busy");
    try {
      const pos = await myPosition(3500);
      setHomePos(pos); renderHomeMap(false); renderLive();
      if (home.map) home.map.flyTo([pos.lat, pos.lon], Math.max(home.map.getZoom(), 17), { duration: 0.6 });
      showHomeErr("");
    } catch (e) { showHomeErr(t(inAppBrowser() ? "geoInApp" : "geoDenied")); showInAppBar(true); }
    finally { b.classList.remove("busy"); }
  });
  $("#homeSheet").addEventListener("click", async e => {
    const g = e.target.closest("[data-hgeo]");
    if (g) {
      g.disabled = true;
      g.classList.add("busy");
      try {
        // « 📍 Ma position » des raccourcis : le départ s'il est vide, sinon l'arrivée
        const which = g.dataset.hgeo === "auto" ? (!state.pick.from ? "from" : "to") : g.dataset.hgeo;
        const busy = toastCart(t("geoLocating"), 15000);
        const err = await Promise.race([locateInto(which), new Promise(r => setTimeout(() => r(inAppBrowser() ? "geoInApp" : "geoNone"), 16000))]);
        if (busy) busy.remove();
        if (err) { toastCart(t(err), 6000); showHomeErr(t(err)); }
        else {
          toastCart(t("geoOk"), 2500);
          renderLive();
          if (!val(prefixOf(which) + "_number").trim() && !(state.pick[which] && state.pick[which].gps)) { showHomeErr(t("hmNeedNo")); homeNo(which).focus(); }
        }
      } finally { g.disabled = false; g.classList.remove("busy"); }
      return;
    }
    const k = e.target.closest("[data-kind]");
    if (k) return goKind(k.dataset.kind);
    const w = e.target.closest("[data-when]");
    if (w) return applyWhen(w.dataset.when);
    const a = e.target.closest("[data-haddr]");
    if (a) {
      const addr = Store.getAddresses()[Number(a.dataset.haddr)];
      // (un commerce enregistré sert de départ, jamais d'adresse de livraison)
      // (accueil vitrine : une adresse perso est l'adresse de LIVRAISON ; un commerce enregistré reste le départ)
      if (addr) applySavedAddr(addr.brand || (!VIT && !state.pick.from) ? "from" : "to", addr);
      return;
    }
    const en = e.target.closest("[data-ens]");
    if (en) openEns(en.dataset.ens);
    const pr = e.target.closest("[data-pro]");
    if (pr && pr.dataset.pro) { state.shopDir = ""; loadShop(pr.dataset.pro); }
  });
  $("#ensCats").addEventListener("click", e => { const b = e.target.closest("[data-ens]"); if (b) openEns(b.dataset.ens); });
  $("#ensFilter").addEventListener("input", renderEnsList);
  $("#ensClose").addEventListener("click", () => $("#ensModal").classList.add("hidden"));
  $("#ensModal").addEventListener("click", e => {
    if (e.target.id === "ensModal") return $("#ensModal").classList.add("hidden");
    if (e.target.closest("[data-ens-retry]")) return openEns(ens.cat);
    const b = e.target.closest("[data-ens-pick]");
    if (b) return pickEnseigne(b.dataset.ensPick, ens.shown[Number(b.dataset.i)]);
    const fv = e.target.closest("[data-fav]");
    if (fv) { e.stopPropagation(); toggleFav(fv.dataset.fav); return renderEnsList(); }
    const sh = e.target.closest("[data-ens-shop], [data-pro]");
    if (sh) { $("#ensModal").classList.add("hidden"); state.shopDir = ""; loadShop(sh.dataset.ensShop || sh.dataset.pro); }
  });
  if (VIT) initVitrine();
  state.partnersReady = loadPartners();
  loadShowcase();
  initHomeMap();
  // (23/11) la bibliothèque de la carte arrive en arrière-plan : la carte se crée dès qu'elle est là
  window.hopMapReady = () => { if (home.map) return; initHomeMap(); if (home.map) { renderHomeMap(true); if (restos.layer) { restos.key = ""; drawRestos(); } } };
  // Position déjà autorisée : on centre la carte sur le client (sans rien lui demander)
  if (navigator.permissions && navigator.geolocation) {
    navigator.permissions.query({ name: "geolocation" }).then(r => {
      if (r.state === "granted") myPosition(3500).then(pos => { setHomePos(pos); renderHomeMap(true); renderLive(); }, () => {});
    }).catch(() => {});
  }
  loadNearby();
  // Livreurs en ligne : vérifié toutes les 5 s (un livreur qui se déconnecte disparaît tout de suite)
  setInterval(() => { if (!document.hidden) loadNearby(); }, 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) loadNearby(); });
  // Commerces toujours à jour, même dans une appli ouverte depuis des heures : ceux qui ouvrent ou ferment,
  // les nouveaux partenaires et leurs vitrines. Relus à chaque retour dans l'appli et toutes les 5 min ;
  // l'écran n'est redessiné que si quelque chose a changé (rien ne bouge sous le doigt du client).
  // « Ouvert / Fermé » suit l'heure : les vitrines sont recalculées chaque minute.
  let shopsAt = Date.now(), hiddenAt = 0;
  const refreshShops = async () => {
    shopsAt = Date.now();
    const [dir, sc] = await Promise.all([Store.shopsDirectory().catch(() => null), Store.shopsShowcase().catch(() => null)]);
    if (dir && JSON.stringify(dir.filter(x => x.lat != null)) !== JSON.stringify(state.partners)) state.partnersReady = loadPartners();
    if (sc && JSON.stringify(sc) !== JSON.stringify(state.showcase)) loadShowcase(); else renderShowcase();
  };
  setInterval(() => { if (!document.hidden) renderShowcase(); }, 60000);
  setInterval(() => { if (!document.hidden) refreshShops(); }, 5 * 60000);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) { hiddenAt = Date.now(); return; }
    if (Date.now() - shopsAt > 15000) refreshShops();
    if (hiddenAt && Date.now() - hiddenAt > 5 * 60000) checkNewVersion();
    // Retour dans l'appli après 30 min ou plus : la pub suivante, comme à l'ouverture
    if (hiddenAt && Date.now() - hiddenAt > 30 * 60000) setTimeout(showAppPromo, 900);
  });
  window.addEventListener("pageshow", e => { if (e.persisted) refreshShops(); });
  if (sharedText.trim() && UI.parsePostSms(sharedText).ok) setTimeout(() => {
    goKind("poste");
    setTimeout(() => { form.parcel_sms.value = sharedText; applyPostSms(sharedText, false); form.parcel_sms.scrollIntoView({ block: "center", behavior: "smooth" }); }, 500);
  }, 400);
  else if (sharedText.trim()) setTimeout(() => { form.shopping_list.value = ""; startFreeOrder(sharedText); }, 400);
  else if (listParam.trim()) setTimeout(() => {
    form.shopping_list.value = ""; startFreeOrder(listParam);
  }, 400);
  else if (kindParam && EXAMPLES.some(x => x.id === kindParam && !x.set.to_city)) setTimeout(() => goKind(kindParam), 400);
  else setTimeout(showAppPromo, 1500);
  // Sur téléphone, la bulle « Nous écrire » remonte au-dessus du bouton Commander
  if ("IntersectionObserver" in window) new IntersectionObserver(es => document.body.classList.toggle("in-home", es[0].isIntersecting)).observe($("#homeSheet"));
}

// Pub plein écran à l'ouverture de l'appli (celles que le patron a activées dans son panel) : une autre à chaque
// ouverture, à tour de rôle. Jamais par-dessus une commande en cours, une page de commerce ou une autre fenêtre.
const LS_PROMO = "livraison.promo.v1";
async function showAppPromo() {
  if (shopCode || kindParam || listParam || sharedText || document.body.dataset.view !== "home" || Object.keys(state.cart || {}).length
    || document.querySelector(".promo-modal") || !$("#noticeModal").classList.contains("hidden")) return;
  let list;
  try { list = ((await Store.appPromos()) || []).filter(p => p.image_fr); } catch (e) { return; }
  if (!list.length) return;
  let last = -1;
  try { last = (JSON.parse(localStorage.getItem(LS_PROMO)) || {}).i; } catch (e) { /* première fois */ }
  const i = (Number.isInteger(last) ? last + 1 : 0) % list.length, p = list[i];
  try { localStorage.setItem(LS_PROMO, JSON.stringify({ i, at: Date.now() })); } catch (e) { /* stockage plein */ }
  const src = (I18N.lang === "he" && p.image_he) || p.image_fr, kind = String(p.cta || "").split(":")[0];
  // L'image d'abord : la fenêtre ne s'ouvre que si elle est prête (rien de vide à l'écran)
  const ok = await new Promise(res => { const im = new Image(); im.onload = () => res(true); im.onerror = () => res(false); im.src = src; setTimeout(() => res(false), 5000); });
  if (!ok || document.body.dataset.view !== "home" || document.querySelector(".promo-modal")) return;
  const box = document.createElement("div");
  box.className = "promo-modal";
  box.setAttribute("role", "dialog");
  box.innerHTML = `<div class="pm-card">
      <button type="button" class="pm-close" data-pm-close aria-label="${UI.esc(t("promoClose"))}">✕</button>
      <img class="pm-img" src="${UI.esc(src)}" alt="${UI.esc(p.title || "")}" />
      ${kind ? `<button type="button" class="btn btn-primary pm-go" data-pm-go>${UI.esc((t("promoGo") || {})[kind] || "OK")}</button>` : ""}
      ${list.length > 1 ? `<div class="pm-dots">${list.map((x, j) => `<i class="${j === i ? "on" : ""}"></i>`).join("")}</div>` : ""}
    </div>`;
  const close = () => { box.classList.add("out"); setTimeout(() => box.remove(), 220); };
  box.addEventListener("click", e => {
    if (e.target === box || e.target.closest("[data-pm-close]")) return close();
    if (!e.target.closest("[data-pm-go]") && !e.target.closest(".pm-img")) return;
    close();
    if (kind === "order") setView("order", true);
    else if (kind === "pro") { const el = $("#homePro"); if (el) el.scrollIntoView({ behavior: "smooth", block: "start" }); }
    else if (kind === "shop") loadShop(p.cta.slice(5));
    else if (kind === "url") window.open(p.cta.slice(4), "_blank", "noopener");
  });
  document.body.appendChild(box);
}

// Nouvelle version de l'appli mise en ligne pendant que le téléphone la gardait en arrière-plan : au retour, on recharge
// si le client est sur l'accueil ou sur le 1er écran d'un commerce (son panier est gardé sur le téléphone et rouvert après).
// Avant, un panier en cours bloquait la mise à jour : le téléphone restait des jours sur l'ancienne version.
// En pleine commande (adresse, paiement…), on attend : rien n'est perdu.
const reloadSafe = () => document.body.dataset.view === "home"
  || (!!state.shop && !!cartStored() && Number(form.dataset.step || 1) <= 1);
async function checkNewVersion() {
  const mine = ((document.querySelector('script[src*="client.js"]') || {}).src || "").match(/[?&]v=(\d+)/);
  if (!mine || !reloadSafe()) return;
  try {
    const html = await (await fetch(`${location.pathname}?fresh=${Date.now()}`, { cache: "no-store" })).text();
    const live = html.match(/client\.js\?v=(\d+)/);
    if (!live || live[1] === mine[1] || !reloadSafe()) return;
    if (document.body.dataset.view !== "home") { try { sessionStorage.setItem("hop.reopenCart", "1"); } catch (e) { /* ignore */ } }
    location.reload();
  } catch (e) { /* hors ligne : on garde la version ouverte */ }
}

function showHomeErr(msg) { $("#homeErr").textContent = msg || ""; $("#homeErr").classList.toggle("hidden", !msg); }

// Types de course, raccourcis d'heure et adresses enregistrées (selon la langue)
// Illustrations en relief des types de course et des catégories d'enseignes (img/items)
const KIND_ART = { tabac: ["wine", 280], bakery: ["croissant", 38], pressing: ["basket", 35], poste: ["mailbox", 205], pharm: ["pill", 160], resto: ["burger", 25], docs: ["docs", 215],
  yad2: ["couch", 30], keys: ["key", 45], shop: ["cart", 140], gift: ["flowers", 330], ta: ["scooter", 15],
  baby: ["baby", 330], pets: ["dog", 30], home: ["plug", 210] };
function renderHomeStatic() {
  const homeCity = CONFIG.homeCity;
  $("#homeKinds").innerHTML = HOME_KINDS.map(ex => {
    const q = Pricing.computeQuote({ fromCity: homeCity, toCity: homeCity, service: ex.set.service, size: ex.set.size || "petit", roundTrip: ex.set.round_trip, purchaseKind: ex.id }, CONFIG);
    const art = KIND_ART[ex.id];
    return `<button type="button" class="ch-kind${state.homeKind === ex.id ? " on" : ""}" data-kind="${ex.id}">${!D2 && RAYON_KINDS.includes(ex.id) ? `<em class="kind-new">${UI.esc(t("hpNew"))}</em>` : ""}${D2 && K2_ICON[ex.id] ? k2Icon(ex.id, VIT && !!K2_FOND[ex.id]) : art ? UI.artImg(art[0], art[1]) : `<i>${ex.icon}</i>`}<b>${UI.esc(t("ex_" + ex.id + "_t"))}</b></button>`;
  }).join("");
  // Design épuré : « Ce qu'on livre » en grille (8 rubriques, puis « Voir les 15 rubriques »), icônes au trait
  if (document.documentElement.classList.contains("d3")) {
    const hk0 = $("#homeKinds");
    // Carré « Promos » en premier (patron, 17/11) : ouvre « HOP! à vos promos »
    if (window.Store && Store.promosAll) {
      const pr = document.createElement("button");
      pr.type = "button"; pr.className = "ch-kind d3-promo"; pr.dataset.d3promo = "1";
      pr.innerHTML = `<span class="k2-ic"></span><b>${UI.esc(t("d3Promos"))}</b>`;
      pr.addEventListener("click", e => { e.stopPropagation(); UI.track("promos_tile"); openPromosAll(""); });
      hk0.prepend(pr);
    }
    // Carré « Vaisselle au mikvé » (patron, 18/11) : juste après les promos, prix fixe, seulement l'adresse à donner
    const mkb = document.createElement("button");
    mkb.type = "button"; mkb.className = "ch-kind d3-mikve"; mkb.dataset.mikve = "1";
    mkb.innerHTML = `<span class="k2-ic"></span><b>${UI.esc(t("mkTile"))}</b>`;
    mkb.addEventListener("click", e => { e.stopPropagation(); mikveOpen(); });
    if (hk0.firstChild) hk0.firstChild.after(mkb); else hk0.prepend(mkb);
    const hk = hk0, n = hk.children.length;
    hk.dataset.title = t("d3Kinds");
    [...hk.children].forEach((e, i) => e.style.setProperty("--i", i < 8 ? i : i - 8));
    if (n > 8) {
      const all = document.createElement("button");
      all.type = "button"; all.className = "d3-kall";
      const lab = () => { all.textContent = hk.classList.contains("all") ? t("d3KindsLess") : t("d3KindsAll", { n }); };
      lab();
      all.addEventListener("click", e => { e.stopPropagation(); hk.classList.toggle("all"); lab(); });
      hk.appendChild(all);
    }
  }
  try { d4Tiles(); } catch (e) { /* nouveau design : l'ancien accueil reste */ }
  loadRayonsLive();
  renderHomePharma();
  const list = Store.getAddresses().slice(0, 5);
  $("#homeChips").innerHTML = `<button type="button" class="ch-chip" data-hgeo="auto">${UI.esc(t("myPosChip"))}</button>`
    + list.map((a, i) => `<button type="button" class="ch-chip" data-haddr="${i}">${addrChip(a)}</button>`).join("");
  renderWhen();
  $("#homeEns").innerHTML = Enseignes.CATS.filter(c => c.id !== "hop" || state.partners.length)
    .map(c => `<button type="button" class="ch-chip" data-ens="${c.id}">${UI.esc(t("ens_" + c.id))}</button>`).join("");
}

// (23/11, unslop validé par le patron : « la bulle cache un coin des cartes ») La bulle de discussion se range quand on
// fait défiler vers le bas, et revient dès qu'on remonte, qu'on s'arrête en haut ou en bas de la page
(() => {
  let lastY = scrollY, tk = 0;
  addEventListener("scroll", () => {
    if (tk) return;
    tk = requestAnimationFrame(() => {
      tk = 0;
      const f = $("#waFab"); if (!f) return;
      const y = scrollY, end = y + innerHeight >= document.documentElement.scrollHeight - 40;
      f.classList.toggle("fab-away", y > 120 && y > lastY + 2 && !end);
      if (y < lastY - 2 || end || y <= 120) f.classList.remove("fab-away");
      lastY = y;
    });
  }, { passive: true });
})();
// ===== Nouveau design « tuiles » (patron, 22/11 : « ok go ») : seulement avec ?design=4 pour l'instant =====
// En haut de l'accueil : la tuile promo orange avec Hoppy qui saute, « Refaire mes courses » (ou « Première commande ? »),
// une tuile par service (dessin plat, couleur douce), nos magasins ; plus bas la carte bleu ciel « On y va pour vous ».
// Icônes des tuiles : dessins plats en couleur (patron, 23/11 : « garde ceux en coloris et jolis, pas les blancs »)
const D4_IC = {
  mezouza: '<rect x="20" y="8" width="24" height="48" rx="8" fill="#43A05C"/><rect x="25" y="15" width="14" height="34" rx="4" fill="#EAF7EC"/><path d="M29 22h6M29 28h6M29 34h4" stroke="#43A05C" stroke-width="2.6" stroke-linecap="round"/>',
  mikve: '<path d="M10 28h44v8a15 15 0 0 1-15 15H25a15 15 0 0 1-15-15z" fill="#3B7BF0"/><rect x="6" y="24" width="52" height="7" rx="3.5" fill="#2A5FCC"/><path d="M25 19c0-4 3-6 7-6s7 2 7 6" fill="none" stroke="#2A5FCC" stroke-width="4" stroke-linecap="round"/><circle cx="24" cy="12" r="3" fill="#9DC0FF"/><circle cx="44" cy="9" r="2.2" fill="#9DC0FF"/>',
  pharm: '<rect x="11" y="15" width="42" height="38" rx="11" fill="#8B5CF6"/><rect x="23" y="9" width="18" height="8" rx="4" fill="#6D3FD8"/><rect x="28.5" y="22" width="7" height="24" rx="3" fill="#fff"/><rect x="20" y="30.5" width="24" height="7" rx="3" fill="#fff"/>',
  poste: '<path d="M8 22l24-11 24 11v24L32 57 8 46z" fill="#E09A4E"/><path d="M8 22l24 11 24-11M32 33v24" fill="none" stroke="#B0702C" stroke-width="2.8"/><path d="M20 16l24 11" stroke="#F6D9B0" stroke-width="5"/>',
  bakery: '<path d="M8 40c0-13 13-24 28-24s20 7 20 13-9 20-26 20c-13 0-22-2-22-9z" fill="#E5A04A"/><path d="M22 26l5 7M32 22l5 8M42 22l4 7" stroke="#B5701F" stroke-width="3.4" stroke-linecap="round"/>',
  store: '<path d="M10 26 14 12h36l4 14z" fill="#FF8A3D"/><path d="M10 26h44v4a6 6 0 0 1-11 3 6 6 0 0 1-10.5 0 6 6 0 0 1-10.5 0A6 6 0 0 1 10 30z" fill="#E8590C"/><rect x="14" y="33" width="36" height="21" rx="3" fill="#3B7BF0"/><rect x="27" y="40" width="10" height="14" rx="2" fill="#DCE8FF"/>',
};
const D4_SVC = [["mezouza", "#E3F3E6"], ["mikve", "#E3EDFF"], ["pharm", "#EEE7FF"], ["poste", "#FFEEDC"], ["bakery", "#FFF3D6"]];
function d4Tiles() {
  if (!document.documentElement.classList.contains("d4")) return;
  const sheet = $("#homeSheet"); if (!sheet) return;
  let box = $("#d4Tiles");
  if (!box) { box = document.createElement("div"); box.id = "d4Tiles"; box.className = "d4-tiles"; const vt = $("#vitTop"); if (vt) vt.after(box); else sheet.prepend(box); }
  const last = (state.reorder || [])[0];
  // « Refaire mes courses » : trois petites images des articles de la dernière commande (dessins plats par article)
  const lo = last && last.o, names = !lo ? [] : lo._ray ? lo._ray.picks.map(x => x.n) : String(lo.shop_order || "").split("\n").filter(l => l && !/^💬/.test(l)).map(l => l.replace(/^\d+\s*×\s*/, ""));
  const arts = [...new Set(names.map(qcKeyOf).filter(Boolean))].slice(0, 3);
  const again = last ? `<button type="button" class="d4t d4-again" data-d4="again"><small>${UI.esc(t("d4Again"))}</small><b>${UI.esc(t("d4AgainT"))}</b>${arts.length
      ? `<span class="d4-thumbs">${arts.map(k => `<i><img src="img/qc/${k}.webp" alt="" loading="lazy" /></i>`).join("")}</span>`
      : `<span class="d4-sub">${UI.esc(UI.bi((lo && lo.shop_name) || "") || t("reoGo"))}</span>`}</button>`
    : `<button type="button" class="d4t d4-again d4-first" data-d4="first"><small>${UI.esc(t("d4First"))}</small><b>${UI.esc(t("d4FirstT"))}</b><span class="d4-sub">${UI.esc(t("d4FirstS"))}</span></button>`;
  // Tuile promo (patron 22/11) : un « slide » par magasin qui défile tout seul (ordre D4_PROMO_ORDER), « −X % » qui clignote doucement
  const slides = d4PromoSlides();
  // (patron 22/11) après les promos, la tuile tourne aussi sur nos magasins
  const shopSl = (state.showcase || []).filter(x => (isHopShop(x) || /^HOP/.test(String(x.code || ""))) && !x.paused && UI.safeImg(x.cover) && !slides.some(y => y.code === x.code))
    .sort((a, b) => ((shopState(b) || { open: 1 }).open - (shopState(a) || { open: 1 }).open)).slice(0, 6);
  const slHtml = slides.length ? slides.map((x, i) => `<span class="d4-sl${i === 0 ? " on" : ""}" data-code="${UI.esc(x.code)}"><small>${UI.esc(t("d4PromoAt", { name: d4Nm({ code: x.code, name: paShopName(x.code) }) }))}</small><b>${UI.esc(t("d4UpA"))} <span class="d4-flash"><bdi dir="ltr">${UI.esc(I18N.lang === "he" ? `${x.max}%` : `−${x.max} %`)}</bdi></span>${t("d4UpB") ? " " + UI.esc(t("d4UpB")) : ""}</b></span>`).join("")
    : `<span class="d4-sl on" data-code=""><small>${UI.esc(t("d4Promo"))}</small><b>${UI.esc(t("d4PromoT"))}</b></span>`;
  const slHtml2 = slHtml + shopSl.map(x => `<span class="d4-sl" data-code="shop:${UI.esc(x.code)}"><small>${UI.esc(t("d4Shops"))}</small><b><bdi>${UI.esc(d4Nm(x))}</bdi></b><em class="d4-sl-s">${UI.esc(t("d4ShopGo"))}</em></span>`).join("");
  // Derrière Hoppy : deux vraies photos des plus belles promos du magasin affiché (patron 22/11 : « des beaux fonds de produits »)
  const bgHtml = (slides.length ? slides : [{ code: "" }]).map((x, i) => {
    const ph = pa.data ? paItems().filter(y => (!x.code || y.code === x.code) && y.ph && !y.b).sort((a, b) => (Number(b.f) || 0) - (Number(a.f) || 0)).slice(0, 2) : [];
    return `<span class="d4-bg${i === 0 ? " on" : ""}" aria-hidden="true">${ph.map(y => `<img src="${UI.esc(y.ph)}" alt="" loading="lazy" decoding="async"${UI.imgCors ? UI.imgCors(y.ph) : ""} onerror="this.remove()" />`).join("")}</span>`;
  }).join("") + shopSl.map(x => `<span class="d4-bg d4-bg-shop" aria-hidden="true"><img src="${UI.esc(UI.safeImg(x.cover))}" alt="" loading="lazy" onerror="this.remove()" /></span>`).join("");
  const nSl = Math.max(1, slides.length) + shopSl.length;
  const dots = nSl > 1 ? `<span class="d4-dots" aria-hidden="true">${Array.from({ length: nSl }, (x, i) => `<i${i === 0 ? ' class="on"' : ""}></i>`).join("")}</span>` : "";
  const svc = D4_SVC.map(([k, bg]) => `<button type="button" class="d4t d4-svc" data-d4="${k}" style="--bg:${bg}"><span class="d4-blob"><svg viewBox="0 0 64 64" aria-hidden="true">${D4_IC[k]}</svg></span><span><b>${UI.esc(t("d4S_" + k))}</b><small>${UI.esc(t("d4S_" + k + "S"))}</small></span></button>`).join("");
  // (23/11, accueil validé par le patron) Les promos en vrais produits : une carte pleine largeur avec 3 vraies photos,
  // le prix promo et l'ancien prix barré, du magasin en tête des promos (Hoppy est désormais dans la scène du haut)
  const pCode = (slides[0] && slides[0].code) || "HOPRAMILEVY";
  const pItems = pa.data ? paItems().filter(y => y.code === pCode && y.ph && y.o && y.o > y.p && !y.b).sort((a2, b2) => (Number(b2.f) || 0) - (Number(a2.f) || 0)).slice(0, 3) : [];
  const pSc = (state.showcase || []).find(x => x.code === pCode), pLogo = pSc && UI.safeImg(pSc.logo);
  // (patron 24/11 : « on n'a jamais eu ce Rami Lévy à la page d'accueil ») plus de carte promos d'un seul magasin sur l'accueil
  const promoCard = false && pItems.length === 3 ? `<div class="d4t d4-pc" data-d4="promo2" data-code="${UI.esc(pCode)}" role="button" tabindex="0">
      <span class="d4-pc-h">${pLogo ? `<img src="${UI.esc(pLogo)}" alt="" />` : ""}<span><small>${UI.esc(t("d4Promo"))}</small><b><bdi>${UI.esc(d4Nm({ code: pCode, name: paShopName(pCode) }))}</bdi></b></span><em>${UI.esc(t("d4See"))} ${I18N.lang === "he" ? "‹" : "›"}</em></span>
      <span class="d4-pc-l">${pItems.map(y => `<span class="d4-pc-i"><span class="d4-pc-ph"><img src="${UI.esc(y.ph)}" alt="" loading="lazy" decoding="async"${UI.imgCors ? UI.imgCors(y.ph) : ""} /></span><span class="d4-pc-n"><bdi>${UI.esc(UI.bi(y.name))}</bdi></span><span class="d4-pc-p"><b dir="ltr">${UI.esc(y.l > 1 ? t("paLot", { n: y.l, price: money(y.p) }) : money(y.p))}</b><s dir="ltr">${UI.esc(money(y.o))}</s></span></span>`).join("")}</span>
      ${pItems[0].e ? `<span class="d4-pc-f">${UI.esc(t("paUntil", { d: pItems[0].e }))}</span>` : ""}</div>` : "";
  const html = promoCard ? `${promoCard}${again}${svc}` : `<button type="button" class="d4t d4-promo" data-d4="promo"><span class="d4-bgs">${bgHtml}</span><span class="d4-sls">${slHtml2}</span>${dots}<span class="d4-btn">${UI.esc(t("d4See"))}</span><span class="d4-shadow" aria-hidden="true"></span><img src="img/hoppy-vit.webp" alt="" /></button>
    ${again}${svc}`;
  if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
  // (23/11, patron : « oui ») la carte des promos en vrais produits remplace l'ancienne rangée « Les promos du moment »
  document.body.classList.toggle("d4-pc-on", !!promoCard);
  // Tous les autres services sous les tuiles (patron 22/11 : « on ne voit pas tout le reste que je fais »)
  const hk = $("#homeKinds");
  if (hk && !$("#d4KindsH")) { const h = document.createElement("h3"); h.id = "d4KindsH"; h.className = "d4-h"; hk.before(h); }
  if ($("#d4KindsH")) $("#d4KindsH").textContent = t("d4AllSvc");
  // « Nos magasins » : toutes nos boutiques en cartes qui défilent, puis « n'importe quel commerce »
  let sh = $("#d4Shops");
  if (!sh && hk) { sh = document.createElement("section"); sh.id = "d4Shops"; sh.className = "d4-shops"; (hk.nextElementSibling || hk).after(sh); }
  if (sh) {
    const hop = (state.showcase || []).filter(x => isHopShop(x) || /^HOP/.test(String(x.code || "").toUpperCase())).map(x => ({ x, st: shopState(x) }))
      .sort((a, b) => (a.x.paused - b.x.paused) || ((b.st ? b.st.open : 1) - (a.st ? a.st.open : 1)) || (D4_PROMO_ORDER.indexOf(a.x.code) + 1 || 99) - (D4_PROMO_ORDER.indexOf(b.x.code) + 1 || 99));
    const card = ({ x, st }) => {
      const pic = UI.safeImg(x.cover), logo = UI.safeImg(x.logo), open = !x.paused && (!st || st.open);
      const lbl = x.paused ? t("d4ShPause") : open ? t("d4mOpen") : (st && !st.hop && st.inDays != null ? openLabel(st) : t("d4Closed"));
      return `<button type="button" class="d4-sh" data-d4-pro="${UI.esc(x.code)}"><span class="d4-sh-pic"${pic ? ` style="background-image:url('${pic}')"` : ""}>${isKosher(x) ? kosherTag("k-on-cover") : ""}${logo ? `<img src="${logo}" alt="" loading="lazy" />` : `<b>${UI.esc(d4Nm(x).slice(0, 1))}</b>`}</span>
        <b class="d4-sh-n"><bdi>${UI.esc(d4Nm(x))}</bdi>${d4Stars(x)}</b><small><i class="${open ? "op" : "cl"}"></i>${UI.esc(lbl)}</small></button>`;
    };
    const any = `<button type="button" class="d4-sh d4-sh-any" data-d4="anyshop"><span class="d4-sh-pic"><span class="d4-blob"><svg viewBox="0 0 64 64" aria-hidden="true">${D4_IC.store}</svg></span></span><b class="d4-sh-n">${UI.esc(t("d4AnyShopT"))}</b><small>${UI.esc(t("d4AnyShopS"))}</small></button>`;
    const shHtml = `<div class="d4-sh-head"><h3 class="d4-h">${UI.esc(t("d4Shops"))}</h3><button type="button" class="d4-sh-all" data-d4="shops">${UI.esc(t("d4SeeAll"))} ${I18N.lang === "he" ? "‹" : "›"}</button></div>
      <div class="d4-sh-row">${hop.map(card).join("")}${any}</div>`;
    if (sh.dataset.html !== shHtml) { sh.innerHTML = shHtml; sh.dataset.html = shHtml; }
  }
  // (la carte « Votre magasin n'est pas là ? On y va pour vous » est restylée en bleu ciel par le CSS)
}
// Ordre des magasins dans la tuile promo (le patron peut demander de le changer)
// Nom court d'un magasin HOP! dans les deux langues (« Rami Lévy », « רמי לוי »)
const D4_NAMES = { LAHAV: ["Mahsanei Lahav", "מחסני להב"], HOPLAHAV: ["Mahsanei Lahav", "מחסני להב"], HOPYOHANANOF: ["Yohananof", "יוחננוף"], HOPOSHERAD: ["Osher Ad", "אושר עד"], HOPTIVTAAM: ["Tiv Taam", "טיב טעם"], HOPUNIVERSE: ["Universe", "יוניברס"], HOPSHUFERSAL: ["Shufersal", "שופרסל"], HOPROLADIN: ["Roladin", "רולדין"], HOPRAMILEVY: ["Rami Lévy", "רמי לוי"], HOPCARREFOUR: ["Carrefour", "קרפור"], HOPBOOOM: ["BOOOM", "BOOOM"], HOPMAXSTOCK: ["Max Stock", "מקס סטוק"], HOPPANZER: ["Panzer", "פנצר"], HOPVICTORY: ["Victory", "ויקטורי"], HOPLALINE: ["Laline", "ללין"] };
const d4Nm = x => (D4_NAMES[x.code] || [])[I18N.lang === "he" ? 1 : 0] || mgShort(x.name).replace(/^הופ!\u200E?\s*ב-?/, "").replace(/^(HOP!|הופ!)\u200E?\s+/, "").trim();
const D4_PROMO_ORDER = ["HOPRAMILEVY", "HOPCARREFOUR", "HOPSHUFERSAL", "HOPYOHANANOF", "HOPOSHERAD", "HOPUNIVERSE", "HOPVICTORY", "HOPLAHAV", "HOPTIVTAAM", "HOPBOOOM", "HOPPANZER"];
function d4PromoSlides() {
  if (!pa.data) return [];
  const by = {};
  paItems().forEach(x => { const f = Number(x.f) || 0; if (f <= 0 || f > 80) return; const g = by[x.code] || (by[x.code] = { code: x.code, max: 0, n: 0 }); g.max = Math.max(g.max, f); g.n++; });
  const rank = c => { const i = D4_PROMO_ORDER.indexOf(c); return i < 0 ? 99 : i; };
  return Object.values(by).filter(g => g.n >= 3).sort((a, b) => rank(a.code) - rank(b.code) || b.max - a.max);
}
function d4Slide(dir) {
  const tile = $("#d4Tiles .d4-promo"); if (!tile) return;
  const sl = [...tile.querySelectorAll(".d4-sl")]; if (sl.length < 2) return;
  const i = sl.findIndex(x => x.classList.contains("on")), n = (i + (dir || 1) + sl.length) % sl.length;
  sl.forEach((x, k) => { x.classList.toggle("on", k === n); x.classList.toggle("out", k === i); });
  tile.querySelectorAll(".d4-bg").forEach((x, k) => x.classList.toggle("on", k === n));
  tile.querySelectorAll(".d4-dots i").forEach((x, k) => x.classList.toggle("on", k === n));
}
setInterval(() => {
  if (!document.documentElement.classList.contains("d4") || document.hidden || (document.body.dataset.view || "home") !== "home") return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || d4Swipe.t > Date.now() - 6000) return;
  d4Slide(1);
}, 3800);
const d4Swipe = { x: 0, t: 0, moved: false };
document.addEventListener("touchstart", e => { if (e.target.closest("#d4Tiles .d4-promo")) { d4Swipe.x = e.touches[0].clientX; d4Swipe.moved = false; } }, { passive: true });
document.addEventListener("touchend", e => {
  if (!e.target.closest("#d4Tiles .d4-promo")) return;
  const dx = e.changedTouches[0].clientX - d4Swipe.x;
  if (Math.abs(dx) > 40) { d4Swipe.moved = true; d4Swipe.t = Date.now(); d4Slide((dx < 0) === (I18N.lang !== "he") ? 1 : -1); }
}, { passive: true });
// ===== Écran « Magasins » (onglet du bas, design d4) : chercher un magasin, carte bleu ciel « On y va pour vous », la liste =====
const d4m = { q: "", f: "" };
// Note des clients : « ★ 4,8 (12) » ; « Recommandé » dès 4,5 sur 5 avec 5 avis ; « Les mieux notés » dès 4,5 avec 3 avis
const d4Top = x => Number(x.ratings) >= 3 && Number(x.rating) >= 4.5;
const d4Reco = x => Number(x.ratings) >= 5 && Number(x.rating) >= 4.5;
const d4Stars = x => Number(x.ratings) > 0 ? `<span class="d4-rt">★ ${UI.esc(String(x.rating).replace(".", ","))} <i>(${Number(x.ratings)})</i></span>` : "";
// Nos supermarchés (slide « On fait vos courses » et filtre « Supermarchés »), dans cet ordre ; Max Stock (ouvert le 26/11) en dernier
const D4_SUPER = ["HOPRAMILEVY", "HOPCARREFOUR", "HOPOSHERAD", "HOPSHUFERSAL", "HOPVICTORY", "HOPYOHANANOF", "HOPTIVTAAM", "HOPUNIVERSE", "HOPLAHAV", "HOPMAXSTOCK"];
function d4mPass(x, f) {
  if (!f) return true;
  if (f === "hop") return isHopShop(x) || /^HOP/.test(String(x.code || ""));
  if (f === "open") { const st = shopState(x); return !st || st.open; }
  if (f === "top") return d4Top(x);
  if (f === "super") return D4_SUPER.includes(String(x.code || "").toUpperCase());
  if (f === "kosher") return isKosher(x) && (x.kind === "restaurant" || x.kind === "traiteur");
  return x.kind === f.slice(2);
}
function d4MagIsOpen() { const b = $("#d4Mag"); return !!b && !b.classList.contains("hidden"); }
function d4MagRender() {
  const box = $("#d4Mag"); if (!box) return;
  const words = hvFold(d4m.q).split(/\s+/).filter(Boolean);
  const promoN = {}; if (pa.data) paItems().forEach(x => { promoN[x.code] = (promoN[x.code] || 0) + 1; });
  const list = (state.showcase || []).filter(x => !x.paused)
    .filter(x => d4mPass(x, d4m.f) && (!d4m.kosher || isKosher(x)))
    .filter(x => !words.length || (h => words.every(w => h.includes(w)))(hvFold(x.name + " " + (x.name_he || ""))))
    .map(x => ({ x, st: shopState(x) }))
    .sort((a, b) => (d4m.f === "top" ? 0 : shopRank(a.x) - shopRank(b.x)) || (d4m.f === "super" ? D4_SUPER.indexOf(String(a.x.code).toUpperCase()) - D4_SUPER.indexOf(String(b.x.code).toUpperCase()) : 0) || (d4m.f === "top" ? (Number(b.x.rating) - Number(a.x.rating)) || (Number(b.x.ratings) - Number(a.x.ratings)) : 0) || (isHopShop(b.x) - isHopShop(a.x)) || ((b.st ? b.st.open : 1) - (a.st ? a.st.open : 1)));
  // Filtres faits à partir des vrais commerces (patron 22/11 : jamais de filtre vide, aucun métier oublié)
  const pool = (state.showcase || []).filter(x => !x.paused);
  const kinds = [...new Set(pool.map(x => x.kind).filter(Boolean))].sort((a, b) => pool.filter(x => x.kind === b).length - pool.filter(x => x.kind === a).length);
  const fl = [["", t("d4mAll")], ["super", I18N.lang === "he" ? "סופרמרקטים" : "Supermarchés"], ["top", t("d4mTop")], ["hop", t("d4mHop")], ["open", t("d4mOpenF")]].concat(kinds.map(k => ["k:" + k, ((t("shKinds") || {})[k] || k).replace(/^\P{L}+/u, "")]))
    .filter(([k]) => !k || pool.some(x => d4mPass(x, k)));
  if (!fl.some(([k]) => k === d4m.f)) d4m.f = "";
  if (d4m.f !== "k:restaurant") d4m.kosher = false;
  const kSub = d4m.f === "k:restaurant" && pool.some(x => x.kind === "restaurant" && isKosher(x))
    ? `<button type="button" class="d4m-sub${d4m.kosher ? " on" : ""}" data-d4m-kosher aria-pressed="${!!d4m.kosher}">${KOSHER_STAR}${UI.esc(t("kosher"))}</button>` : "";
  box.querySelector(".d4m-chips").innerHTML = fl.map(([k, l]) => `<button type="button" class="${d4m.f === k ? "on" : ""}" data-d4m-f="${k}">${escHop(l)}</button>` + (k === "k:restaurant" ? kSub : "")).join("");
  // « Makolet du coin » : dans Épicerie (et Tous), on va dans n'importe quel makolet pour vous
  const mako = (d4m.f === "k:epicerie" || (!d4m.f && !words.length)) ? `<button type="button" class="d4m-card d4m-mako" data-d4m-mako><span class="d4m-ph"><img src="img/hoppy-vit.webp" alt="" loading="lazy" /></span><b class="d4m-nm">${UI.esc(t("d4Mako"))}</b><small>${UI.esc(t("d4MakoS"))}</small></button>` : "";
  // Pressing : après nos pressings, « Un autre pressing » (on va chercher et on rapporte, au pressing de votre choix)
  const press = d4m.f === "k:pressing" ? `<button type="button" class="d4m-card d4m-mako" data-d4m-press><span class="d4m-ph"><img src="img/hoppy-vit.webp" alt="" loading="lazy" /></span><b class="d4m-nm">${UI.esc(t("d4Press"))}</b><small>${UI.esc(t("d4PressS"))}</small></button>` : "";
  const free = d4m.f === "super" ? `<button type="button" class="d4m-card d4m-mako" data-d4m-free><span class="d4m-ph"><img src="img/hoppy-vit.webp" alt="" loading="lazy" /></span><b class="d4m-nm">${UI.esc(t("d3Course"))}</b><small>${UI.esc(t("d6FreeT"))}</small></button>` : "";
  box.querySelector(".d4m-list").innerHTML = mako + (list.length ? list.map(({ x, st }) => {
    // (patron 22/11) : grandes cartes photo, deux par ligne, logo sur la photo, statut court
    const cover = UI.safeImg(x.cover), logo = UI.safeImg(x.logo), open = !x.paused && (!st || st.open);
    const sub = promoN[x.code] ? t("d4mPromos", { n: promoN[x.code] }) : ((t("shKinds") || {})[x.kind] || "").replace(/^\P{L}+/u, "");
    const stx = x.paused ? t("d4ShPause") : open ? t("d4mOpen") : (st && !st.hop && st.inDays != null ? openLabel(st) : t("d4Closed"));
    const nm = isHopShop(x) || /^HOP/.test(String(x.code || "")) ? d4Nm(x) : d3Name(UI.bi(x.name));
    return `<button type="button" class="d4m-card" data-d4m-pro="${UI.esc(x.code)}"><span class="d4m-ph"${cover ? ` style="background-image:url('${cover}')"` : ""}>${isKosher(x) ? kosherTag("k-on-cover") : ""}${logo ? `<img src="${logo}" alt="" loading="lazy" onerror="this.remove()" />` : `<b>${UI.esc(nm.slice(0, 1))}</b>`}</span>
${d4Reco(x) ? `<em class="d4-reco">${UI.esc(t("d4Reco"))}</em>` : ""}
      <span class="d4m-fav${favs().includes(x.code) ? " on" : ""}" role="button" tabindex="0" data-d4m-fav="${UI.esc(x.code)}" aria-label="${UI.esc(t("a11yFav"))}" aria-pressed="${favs().includes(x.code)}">${HEART_IC}</span>
      <b class="d4m-nm"><bdi>${UI.esc(nm)}</bdi></b>${Number(x.ratings) > 0 ? d4Stars(x) : `<span class="d4-rt0"><b>★</b>${UI.esc(t("d4mNewRt"))}</span>`}<small><i class="${open ? "op" : "cl"}"></i>${UI.esc(stx)}</small>${sub ? `<small class="d4m-sub">${UI.esc(sub)}</small>` : ""}${d4mTop3(x.code)}</button>`;
  }).join("") : (mako || press) ? "" : `<p class="d4m-none">${UI.esc(t("d4mNone"))}</p>`) + press + free;
}
// (01/01, accord du patron) 3 vrais produits sous chaque magasin : on touche, le magasin s'ouvre sur ce produit
let d4mTop = null;
function d4mTop3(code) {
  const l = (d4mTop && d4mTop[code]) || [], ok = l.map(p => ({ p, ph: UI.safeImg(p.ph) })).filter(o => o.ph);
  if (ok.length < 3) return "";
  return `<span class="d4m-t3">${ok.slice(0, 3).map(({ p, ph }) => { const nm = UI.bi(p.name).replace(/\s*\[.*$/, "");
    return `<span class="d4m-t" role="button" tabindex="0" data-d4m-prod="${UI.esc(code)}|${UI.esc(p.id)}" aria-label="${UI.esc(nm)} ${UI.esc(money(p.price))}"><span class="d4m-tp"><img src="${UI.esc(ph)}" alt="" loading="lazy" decoding="async"${UI.imgCors(ph)} onerror="this.remove()" /></span><span class="d4m-tn"><bdi>${UI.esc(nm)}</bdi></span><b class="d4m-tc">${UI.esc(money(p.price))}</b></span>`; }).join("")}</span>`;
}
function d4MagOpen() {
  let box = $("#d4Mag");
  if (!box) {
    box = document.createElement("div"); box.id = "d4Mag"; box.className = "d4m hidden"; box.setAttribute("role", "dialog"); box.setAttribute("aria-label", t("d4NavShops"));
    document.body.appendChild(box);
    box.addEventListener("click", e => {
      const fv = e.target.closest("[data-d4m-fav]"); if (fv) { e.stopPropagation(); toggleFav(fv.dataset.d4mFav); d4MagRender(); return; }
      const f = e.target.closest("[data-d4m-f]"); if (f) { d4m.f = f.dataset.d4mF; d4MagRender(); return; }
      if (e.target.closest("[data-d4m-kosher]")) { d4m.kosher = !d4m.kosher; d4MagRender(); return; }
      const pd = e.target.closest("[data-d4m-prod]");
      if (pd) {
        const [code, id] = pd.dataset.d4mProd.split("|"); UI.track("d4m_prod", { shop_code: code });
        d4MagClose(true).then(async () => { state.shopDir = ""; await loadShop(code); if (state.shop && state.shop.code === code && cgProducts().some(y => y.id === id)) { state.focusAfter = id; openItem(id); } });
        return;
      }
      const r = e.target.closest("[data-d4m-pro]"); if (r) { const code = r.dataset.d4mPro; d4MagClose(true).then(() => { state.shopDir = ""; loadShop(code); }); return; }
      if (e.target.closest("[data-d4m-free]")) { d4MagClose(true).then(() => $("#vitCourse").click()); return; }
      if (e.target.closest("[data-d4m-press]")) { d4MagClose(true).then(() => { const kb = document.querySelector('#homeKinds [data-kind="pressing"]'); if (kb) kb.click(); }); return; }
      if (e.target.closest("[data-d4m-mako]")) { d4MagClose(true).then(() => { const kb = document.querySelector('#homeKinds [data-kind="shop"]'); if (kb) kb.click(); }); return; }
      if (e.target.closest("[data-d4m-any]")) { d4MagClose(true).then(() => $("#vitCourse").click()); }
    });
    box.addEventListener("input", e => { if (e.target.matches(".d4m-q")) { d4m.q = e.target.value; d4MagRender(); } });
  }
  const city = money(Pricing.cityToCity(CONFIG, CONFIG.homeCity, CONFIG.homeCity));
  box.innerHTML = `<div class="d4m-in"><h1 class="d4m-h">${UI.esc(t("d4NavShops"))}</h1>
    <label class="d4m-find"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg><input type="search" class="d4m-q" enterkeyhint="search" autocomplete="off" placeholder="${UI.esc(t("d4mFind"))}" aria-label="${UI.esc(t("d4mFind"))}" /></label>
    <div class="d4m-any"><small>${UI.esc(t("d4mAnyTag"))}</small><b>${UI.esc(t("d4mAnyT"))}</b><span>${UI.esc(t("d4mAnyS", { price: city }))}</span>
      <button type="button" class="d4m-go" data-d4m-any>${UI.esc(t("d4mAnyBtn"))}</button><img src="img/hoppy-vit.webp" alt="" /></div>
    <div class="d4m-chips"></div><div class="d4m-list"></div></div>`;
  box.querySelector(".d4m-q").value = d4m.q;
  d4MagRender();
  if (!d4mTop) Store.shopsTop3().then(r => { if (Object.keys(r).length) { d4mTop = r; if (d4MagIsOpen()) d4MagRender(); } });
  box.classList.remove("hidden"); box.scrollTop = 0; document.documentElement.classList.add("d4m-on");
  if (!(history.state && history.state.d4m)) history.pushState({ d4m: 1 }, "", location.href);
  UI.track("d4_shops_open");
  document.dispatchEvent(new Event("d4m"));
}
// (27/11) Le « retour » qui ferme la liste arrive parfois en retard sur un téléphone lent : il renvoyait à l'accueil
// APRÈS l'ouverture du magasin touché. On rend la main seulement quand ce retour est fini.
function d4MagClose(viaApp) {
  const box = $("#d4Mag"); if (!box || box.classList.contains("hidden")) return Promise.resolve();
  box.classList.add("hidden"); document.documentElement.classList.remove("d4m-on");
  let wait = Promise.resolve();
  if (viaApp && history.state && history.state.d4m) wait = new Promise(res => { const done = () => { window.removeEventListener("popstate", done); clearTimeout(tm); setTimeout(res, 0); }, tm = setTimeout(done, 1500); window.addEventListener("popstate", done); history.back(); });
  document.dispatchEvent(new Event("d4m"));
  return wait;
}
window.addEventListener("popstate", () => { if (d4MagIsOpen() && !(history.state && history.state.d4m)) d4MagClose(false); });
document.addEventListener("click", e => {
  if (e.target.closest("#d6SRow [data-d4m-free]")) { UI.track("d6_free"); const vc = $("#vitCourse"); if (vc) vc.click(); return; }
  const pr = e.target.closest("[data-d4-pro]");
  if (pr) { UI.track("d4_shop", { shop_code: pr.dataset.d4Pro }); state.shopDir = ""; loadShop(pr.dataset.d4Pro); return; }
  const b = e.target.closest("[data-d4]");
  if (!b) return;
  const k = b.dataset.d4;
  if (k === "promo" && d4Swipe.moved && Date.now() - d4Swipe.t < 600) return;
  UI.track("d4_tile", { page: k });
  if (k === "promo") { const on = b.querySelector(".d4-sl.on"), c = (on && on.dataset.code) || "";
    if (c.startsWith("shop:")) { state.shopDir = ""; return loadShop(c.slice(5)); }
    return openPromosAll(c); }
  if (k === "promo2") return openPromosAll(b.dataset.code || "");
  if (k === "again") return reorderGo(0);
  if (k === "first") return hvOpenTalk();   // « Tapez ou parlez » : le micro de Hoppy s'ouvre
  if (k === "mikve") return mikveOpen();
  if (k === "shops") { if (d4m.f === "super") d4m.f = ""; return d4MagOpen(); }
  if (k === "anyshop") { const vc = $("#vitCourse"); if (vc) vc.click(); return; }
  const kb = document.querySelector(`#homeKinds [data-kind="${k}"]`);
  if (kb) kb.click(); else if (k === "poste") { const vc = $("#vitCourse"); if (vc) vc.click(); }
});
// Raccourcis d'heure : maintenant, dans 1 h, ce soir, demain matin (seulement s'ils sont possibles)
function whenOptions() {
  const lead = CONFIG.minLeadMinutes * 60000;
  const ok = d => d - Date.now() >= lead && !Pricing.checkSchedule(d, CONFIG) && shopOpenAt(d);
  const out = [];
  if (openNow() && shopOpenAt(new Date())) out.push({ id: "now" });
  // Commerce fermé maintenant : « À l'ouverture » (15 min après), l'heure prise d'office en choisissant le commerce
  const shut = shopSide() && state.shop.hours ? UI.openState(state.shop.hours) : null, opens = shut && !shut.open && UI.nextOpenDate(shut);
  if (opens) {
    const d = new Date(opens.getTime() + 15 * 60000);
    if (ok(d)) out.push({ id: "opens", d, h: shut.inDays ? `${(DAYS[I18N.lang] || DAYS.fr)[shut.day].toLowerCase()} ${hhmm(d)}` : hhmm(d) });
  }
  const in1 = new Date(Date.now() + 3600000); in1.setSeconds(0, 0); in1.setMinutes(Math.ceil(in1.getMinutes() / 15) * 15);
  if (ok(in1)) out.push({ id: "in1h", d: in1 });
  const eve = new Date(); eve.setHours(19, 0, 0, 0);
  if (ok(eve) && eve - in1 > 1800000) out.push({ id: "tonight", d: eve });
  const tm = new Date(); tm.setDate(tm.getDate() + 1); tm.setHours(9, 0, 0, 0);
  for (let i = 0; i < 12 && !ok(tm); i++) tm.setMinutes(tm.getMinutes() + 30);
  if (ok(tm)) out.push({ id: "tomorrow", d: tm });
  out.push({ id: "other" });
  return out;
}
const hhmm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
function currentWhen() {
  if (val("urgency") !== "programmee") return "now";
  const opt = whenOptions().find(o => o.d && `${o.d.getFullYear()}-${pad(o.d.getMonth() + 1)}-${pad(o.d.getDate())}` === val("date") && hhmm(o.d) === val("time"));
  return opt ? opt.id : "other";
}
function renderWhen() {
  // Heure programmée déjà passée (brouillon de la veille), ou prise d'office pour un commerce qu'on a retiré : retour à « Maintenant »
  const at = val("urgency") === "programmee" && pickupDate();
  if (at && (at < Date.now() || (state.shopSched && !shopSide()))) {
    form.elements.urgency.value = "asap"; state.shopSched = null;
    syncVisibility();
  }
  const cur = currentWhen();
  $("#homeWhen").innerHTML = whenOptions().map(o => `<button type="button" class="ch-chip${cur === o.id ? " on" : ""}" data-when="${o.id}">${UI.esc(t({ now: "hmNow", in1h: "hmIn1h", tonight: "hmTonight", tomorrow: "hmTomorrow", opens: "hmOpens", other: "hmOther" }[o.id], { h: o.h || (o.d ? hhmm(o.d) : "") }))}</button>`).join("");
  const planned = val("urgency") === "programmee" && pickupDate();
  // Commerce fermé maintenant : on le dit clairement (et quand il ouvre), avant l'heure programmée
  const st = shopSide() && state.shop.hours ? UI.openState(state.shop.hours) : null;
  const closed = st && !st.open ? t("hmShopClosed", { name: shopShortName(), opens: openLabel(st) }) : "";
  const note = [closed, planned ? t("hmPlanned", { when: UI.fmtDateTime(planned) }) : ""].filter(Boolean).join(" ");
  $("#homeWhenNote").textContent = note;
  $("#homeWhenNote").classList.toggle("hidden", !note);
  $("#homeWhenNote").classList.toggle("ch-note-closed", !!closed);
}
function applyWhen(id) {
  const opt = whenOptions().find(o => o.id === id);
  if (!opt) return;
  state.autoSched = false;
  if (id === "now") form.elements.urgency.value = "asap";
  else {
    form.elements.urgency.value = "programmee";
    if (opt.d) { form.date.value = `${opt.d.getFullYear()}-${pad(opt.d.getMonth() + 1)}-${pad(opt.d.getDate())}`; form.time.value = hhmm(opt.d); }
  }
  syncVisibility();
  renderQuote();
  if (id === "other") fieldsetOf('legend[data-i18n="s4"]').scrollIntoView({ behavior: "smooth", block: "start" });
}
// « Programmer » : de vrais boutons, le jour puis l'heure, seulement les créneaux possibles (horaires de HOP!,
// délai minimum, commerce ouvert à ce moment-là) ; les champs date / heure restent derrière, cachés
const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
function slotDays() {
  const lead = CONFIG.minLeadMinutes * 60000, out = [];
  const ok = d => d - Date.now() >= lead && !Pricing.checkSchedule(d, CONFIG) && shopOpenAt(d);
  for (let i = 0; i < 9 && out.length < 7; i++) {
    const day = new Date(); day.setDate(day.getDate() + i); day.setHours(0, 0, 0, 0);
    const times = [];
    for (let m = 6 * 60; m <= 23 * 60 + 30; m += 30) { const d = new Date(day); d.setMinutes(m); if (ok(d)) times.push(d); }
    if (times.length) out.push({ i, day, times });
  }
  return out;
}
function slotsHtml(days, cur, tm) {
  if (!days.length) return `<p class="sl-none">${UI.esc(t("slNone"))}</p>`;
  const names = DAYS[I18N.lang] || DAYS.fr;
  const dayLbl = x => (x.i === 0 ? t("slToday") : `${names[x.day.getDay()]} ${x.day.getDate()}`);
  return `<b class="sl-h">${UI.esc(t("slDay"))}</b><div class="sl-row sl-days">${days.map(x => `<button type="button" class="sl-chip${x === cur ? " on" : ""}" data-sl-day="${dkey(x.day)}">${UI.esc(dayLbl(x))}</button>`).join("")}</div>
      <b class="sl-h">${UI.esc(t("slTime"))}</b><div class="sl-row sl-times">${cur.times.map(d => `<button type="button" class="sl-chip${tm && d.getTime() === tm.getTime() ? " on" : ""}" data-sl-time="${hhmm(d)}">${hhmm(d)}</button>`).join("")}</div>`;
}
function paintSlots(box, html) {
  if (box.dataset.html === html) return;
  box.innerHTML = html; box.dataset.html = html;
  // Le jour et l'heure choisis bien en vue dans leur rangée (sans faire bouger la page)
  requestAnimationFrame(() => box.querySelectorAll(".sl-row .on").forEach(on => {
    const r = on.parentNode, a = r.getBoundingClientRect(), b = on.getBoundingClientRect();
    if (a.width) r.scrollLeft += (b.left + b.width / 2) - (a.left + a.width / 2);
  }));
}
function renderSlots() {
  const box = $("#slotPick"), hb = VIT && $("#homeSlots"), prog = val("urgency") === "programmee";
  if (!prog && !hb) return;
  const days = slotDays();
  let cur = days.find(x => dkey(x.day) === val("date")), tm = prog && cur && cur.times.find(d => hhmm(d) === val("time"));
  if (prog && box) {
    $("#whenFields").classList.toggle("sl-on", !!days.length);
    // Heure vide, passée ou fermée : le premier créneau possible (le même jour quand on peut)
    if (days.length && !tm) { cur = cur || days[0]; tm = cur.times[0]; form.date.value = dkey(tm); form.time.value = hhmm(tm); }
    paintSlots(box, slotsHtml(days, cur, tm));
  }
  // Accueil vitrine, « Quand » ouvert : les mêmes boutons (le jour regardé reste affiché tant qu'on n'a pas choisi l'heure)
  if (hb) {
    const look = days.find(x => dkey(x.day) === state.slDay);
    paintSlots(hb, slotsHtml(days, look || (prog && cur) || days[0], tm));
  }
}
function onSlotClick(e) {
  const db = e.target.closest("[data-sl-day]"), tb = e.target.closest("[data-sl-time]"), home = e.currentTarget.id === "homeSlots";
  if (!db && !tb) return;
  const prog = val("urgency") === "programmee";
  if (db) {
    state.slDay = db.dataset.slDay;
    // (sur l'accueil, sans heure programmée : on regarde seulement les heures de ce jour-là)
    if (home && !prog) return renderSlots();
    const x = slotDays().find(y => dkey(y.day) === db.dataset.slDay);
    if (!x) return;
    const d = x.times.find(y => hhmm(y) === val("time")) || x.times[0];
    form.date.value = dkey(d); form.time.value = hhmm(d);
  } else {
    const on = e.currentTarget.querySelector(".sl-days .on");
    if (on) form.date.value = on.dataset.slDay;
    form.time.value = tb.dataset.slTime;
    if (!prog) { form.querySelector('input[name=urgency][value=programmee]').checked = true; state.slDay = null; }
    if (home) setTimeout(() => { $("#accueil").classList.remove("when-open"); vitRender(); }, 0);
  }
  if (state.shopSched) state.shopSched = pickupDate();
  state.autoSched = false;   // choisi par le client : on n'y touche plus
  form.time.dispatchEvent(new Event("change", { bubbles: true }));
  renderShopBanner();
}
$("#slotPick").addEventListener("click", onSlotClick);
// « Changer » sur la vitrine du commerce : on descend au calendrier
document.addEventListener("click", e => { if (e.target.closest("[data-sl-goto]")) { const f = $("#slotPick"); if (f) f.closest("fieldset").scrollIntoView({ behavior: "smooth", block: "center" }); } });
// Vitrine du commerce, course programmée (fermé maintenant, ou à l'ouverture) : le jour et l'heure en haut + « Changer »
function schedLine() {
  try {
    const at = val("urgency") === "programmee" && (state.shopSched || form.classList.contains("no-now")) && pickupDate();
    return at ? `<p class="sh-sched"><span>${UI.esc(t("slBanner"))} <b class="sl-when">${UI.esc(vitWhenLong(at))}</b></span><button type="button" class="sh-sched-go" data-sl-goto>${UI.esc(t("slChange"))} ›</button></p>` : "";
  } catch (e) { return ""; }
}
// « Dimanche 8 · 10:30 » / « Aujourd'hui · 10:30 » (le jour en toutes lettres, jamais « demain »)
function vitWhenLong(d) {
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const day = new Date(d); day.setHours(0, 0, 0, 0);
  const names = DAYS[I18N.lang] || DAYS.fr;
  return `${day.getTime() === today.getTime() ? t("slToday") : `${names[d.getDay()]} ${d.getDate()}`} · ${hhmm(d)}`;
}
$("#homeSlots").addEventListener("click", onSlotClick);

// Type de course choisi d'un geste (un 2e appui revient au colis simple), sans toucher aux adresses
function applyKind(id) {
  const ex = EXAMPLES.find(e => e.id === id);
  state.homeKind = state.homeKind === id ? null : id;
  form.elements.service.value = "colis";
  form.elements.size.value = "petit";
  form.round_trip.checked = false;
  if (state.homeKind) Object.entries(ex.set).forEach(([k, v]) => {
    if (k === "urgency") return;   // l'heure se choisit avec les raccourcis
    const el = form.elements[k];
    if (el && el.type === "checkbox") el.checked = v; else if (el) el.value = v;
  });
  // Mezouzot : le livreur sait tout de suite quoi faire (le client peut compléter : nombre, nom du sofer…)
  const msg = form.elements.what_item;
  if (msg) {
    const notes = ["fr", "he"].map(l => I18N.forLang(l, "mezNote"));
    if (state.homeKind === "mezouza" && !msg.value.trim()) msg.value = t("mezNote");
    else if (state.homeKind !== "mezouza" && notes.includes(msg.value.trim())) msg.value = "";
  }
  // (31/12) « Clés ou objet oublié », « Documents » : la case est déjà cochée (et décochée si on change d'avis)
  if (msg) {
    const kindWhat = { keys: "whatKeys", docs: "whatDocs" }, k = kindWhat[state.homeKind];
    const auto = Object.values(kindWhat).flatMap(w => ["fr", "he"].map(l => I18N.forLang(l, w)));
    if (!msg.value.trim() || auto.includes(msg.value.trim())) { msg.value = k ? t(k) : ""; }
  }
  syncVisibility();
  renderQuote();
  renderHomeStatic();
  // Poste, Super-Pharm, restaurant… sans départ choisi : on propose tout de suite les plus proches
  const cat = { poste: "post", pharm: "pharm", resto: "food", shop: "super", gift: "flower", bakery: "breakfast", pressing: "pressing", baby: "baby", pets: "pet", home: "home" }[id];
  // (nouveau design : plus de grande fenêtre par-dessus l'accueil ; les restaurants se choisissent sur la carte)
  if (!D2 && state.homeKind && cat && !state.pick.from && !RAYON_KINDS.includes(id)) openEns(cat);
}

// Inverser départ et arrivée
function swapRoute() {
  ["address", "number", "building", "floor", "apt", "code", "note"].forEach(k => {
    const a = form.elements["pickup_" + k], b = form.elements["dropoff_" + k];
    [a.value, b.value] = [b.value, a.value];
  });
  [form.from_city.value, form.to_city.value] = [form.to_city.value, form.from_city.value];
  [form.from_other.value, form.to_other.value] = [form.to_other.value, form.from_other.value];
  [state.pick.from, state.pick.to] = [state.pick.to, state.pick.from];
  [state.fromPoint, state.toPoint] = [state.toPoint, state.fromPoint];
  ["from", "to"].forEach(w => {
    const p = state.pick[w];
    if (p) { ac[w].setPicked(p.label); home.ac[w].setPicked(p.label); } else { ac[w].reset(); home.ac[w].reset(); }
    form.elements[prefixOf(w) + "_address"].closest(".fields").classList.toggle("brand-mode", w === "from" && !!(p && p.brand));
  });
  syncVisibility();
  renderQuote();
  renderShopBanner();
  renderSaveBtns();
}

// --- 🔁 « Commander à nouveau » : les commandes déjà passées, les plus fréquentes d'abord (puis la dernière) ---------
// Commande dans un commerce : un toucher ouvre le commerce avec les mêmes articles dans le panier et la même adresse ;
// course simple : mêmes adresses, même type de course.
const LS_REORDER = "livraison.reorder.v1";
const addrOfOrder = (o, pre) => {
  const lat = Number(o[pre + "_lat"]), lon = Number(o[pre + "_lon"]), txt = String(o[pre + "_address"] || "").trim();
  if (!txt || !isFinite(lat) || !isFinite(lon) || (!lat && !lon)) return null;
  const m = /^(.*?)[\s,]+(\d+[א-תa-zA-Z]?)$/.exec(txt), city = pre === "pickup" ? o.from_city : o.to_city;
  return { street: m ? m[1] : txt, number: m ? m[2] : "", cityId: city, city, lat, lon, exact: true, kind: o[pre + "_kind"] || null,
    building: o[pre + "_building"] || "", floor: o[pre + "_floor"] || "", apt: o[pre + "_apt"] || "", code: o[pre + "_code"] || "", note: o[pre + "_note"] || "" };
};
// Commande passée dans un rayon HOP! (cigarettes, courses, pharmacie…) : ses lignes retrouvées dans le rayon, pour la
// refaire en un toucher (patron, 15/11 : plus simple et plus rapide pour le client)
function rayOfOrder(o) {
  if (!o || o.service !== "achat" || !o.shopping_list || !window.Rayons) return null;
  const nz = x => String(x || "").trim().toLowerCase(), picks = [], rest = [];
  String(o.shopping_list).split("\n").map(l => l.trim()).filter(Boolean).forEach(l => {
    const m = /^(?:\S+\s+)?(.+?)(?:\s+\[Carrefour\])?(?:\s+\(≈[^)]*\))?\s+×(\d+)$/u.exec(l);
    let hit = null;
    if (m) for (const r of Rayons.ALL) { for (const it of Rayons.items(r)) {
      const names = [it.fr, it.he].filter(Boolean).map(nz), full = nz(m[1]);
      if (names.includes(full)) { hit = { r, k: `${r.id}:${it.id}|0`, id: it.id, o: 0 }; break; }
      const oi = (it.opt || []).findIndex(v => names.some(n => [v.fr, v.he, typeof v === "string" ? v : ""].filter(Boolean).some(vn => full === n + " · " + nz(vn))));
      if (oi >= 0) { hit = { r, k: `${r.id}:${it.id}|${oi}`, id: it.id, o: oi }; break; }
    } if (hit) break; }
    if (hit) picks.push(Object.assign(hit, { q: Math.min(20, Number(m[2]) || 1), n: m[1] })); else rest.push(l);
  });
  if (!picks.length) return null;
  const r = picks[0].r;
  return { r, picks: picks.filter(x => x.r === r), rest };
}
function reorderList() {
  const done = (state.mine || []).filter(o => !["annulee", "refusee"].includes(o.status) && !o.is_test);
  const groups = {};
  done.forEach(o => {
    const items = Array.isArray(o.items) ? o.items.filter(i => i && i.id) : [];
    const ray = !items.length ? rayOfOrder(o) : null;
    if (ray) o._ray = ray;
    const key = ray ? "r|" + ray.r.id + "|" + ray.picks.map(x => x.k + ":" + x.q).sort().join(",") : items.length && o.shop_name ? "s|" + o.shop_name + "|" + items.map(i => i.id + ":" + i.qty).sort().join(",")
      : "t|" + o.service + "|" + Number(o.pickup_lat).toFixed(4) + "," + Number(o.pickup_lon).toFixed(4) + "|" + Number(o.dropoff_lat).toFixed(4) + "," + Number(o.dropoff_lon).toFixed(4);
    const g = groups[key] = groups[key] || { key, n: 0, o, items, ids: [] };
    g.n++; g.ids.push(o.id);
    if (new Date(o.created_at || o.pickup_at) > new Date(g.o.created_at || g.o.pickup_at)) g.o = o;
  });
  const last = Object.values(groups).sort((a, b) => new Date(b.o.created_at || b.o.pickup_at) - new Date(a.o.created_at || a.o.pickup_at))[0];
  return Object.values(groups).filter(g => g.items.length || g.o._ray || (addrOfOrder(g.o, "pickup") && addrOfOrder(g.o, "dropoff")))
    .sort((a, b) => (b.n - a.n) || (new Date(b.o.created_at || b.o.pickup_at) - new Date(a.o.created_at || a.o.pickup_at)))
    .slice(0, 6).map(g => Object.assign(g, { last: g === last }));
}
const shopCodeOfOrder = o => {
  try { const m = JSON.parse(localStorage.getItem(LS_REORDER) || "{}"); if (m[o.ref]) return m[o.ref]; } catch (e) { /* ignore */ }
  const n = String(o.shop_name || "").trim().toLowerCase();
  const hit = (state.showcase || []).concat(state.partners || []).find(x => String(x.name || "").trim().toLowerCase() === n);
  return hit ? hit.code : null;
};
function renderReorder() {
  const box = $("#homeRepeat");
  if (!box) return;
  const list = reorderList();
  if (!list.length) { box.innerHTML = ""; return; }
  const short = a => a ? `${a.street} ${a.number}`.trim() : "";
  const sc = o => (state.showcase || []).find(x => String(x.name || "").trim().toLowerCase() === String(o.shop_name || "").trim().toLowerCase());
  const card = (g, i) => {
    const o = g.o, shop = g.items.length, logo = shop && sc(o) ? UI.safeImg(sc(o).logo) : null;
    const lines = shop ? String(o.shop_order || "").split("\n").filter(l => l && !/^💬/.test(l))
      .map(l => { const m = /^(\d+)\s*×\s*(.*)$/.exec(l); return m ? `${m[1]} × ${UI.bi(m[2])}` : UI.bi(l); }) : [];
    // (adresses isolées : deux adresses en hébreu ne se mélangent pas ; flèche dans le sens de la langue)
    const ray = !shop && o._ray;
    if (ray) {
      const tag = g.n > 1 && i === 0 ? `⭐ ${t("reoOften", { n: g.n })}` : g.last ? `🕘 ${t("reoLast")}` : g.n > 1 ? t("reoTimes", { n: g.n }) : "";
      const sub = ray.picks.slice(0, 2).map(x => `${x.q} × ${x.n}`).join(" · ") + (ray.picks.length > 2 ? ` +${ray.picks.length - 2}` : "");
      return `<button type="button" class="ro-card" data-reorder="${i}">
      <span class="ro-top"><i class="ro-ico">${UI.esc((ray.r.card && ray.r.card.e) || "🛒")}</i>${tag ? `<em class="ro-tag">${UI.esc(tag)}</em>` : ""}</span>
      <b class="ro-title">${UI.esc(phName(ray.r.card).replace(/^\P{L}+/u, ""))}</b><small class="ro-sub">${UI.esc(sub)}</small>
      <span class="ro-go">🔁 ${UI.esc(t("reoGo"))}</span></button>`;
    }
    const title = shop ? escHop(UI.bi(o.shop_name)) : `<bdi>${UI.esc(short(addrOfOrder(o, "pickup")))}</bdi> ${I18N.lang === "he" ? "←" : "→"} <bdi>${UI.esc(short(addrOfOrder(o, "dropoff")))}</bdi>`;
    const sub = shop ? lines.slice(0, 2).join(" · ") + (lines.length > 2 ? ` +${lines.length - 2}` : "") : (t("svc_" + o.service) || "");
    const tag = g.n > 1 && i === 0 ? `⭐ ${t("reoOften", { n: g.n })}` : g.last ? `🕘 ${t("reoLast")}` : g.n > 1 ? t("reoTimes", { n: g.n }) : "";
    return `<button type="button" class="ro-card" data-reorder="${i}">
      <span class="ro-top"><i class="ro-ico">${logo ? `<img src="${UI.esc(logo)}" alt="" />` : shop ? "🛍️" : "📦"}</i>${tag ? `<em class="ro-tag">${UI.esc(tag)}</em>` : ""}</span>
      <b class="ro-title">${title}</b><small class="ro-sub">${UI.esc(sub)}</small>
      <span class="ro-go">🔁 ${UI.esc(t("reoGo"))}</span></button>`;
  };
  state.reorder = list;
  try { d4Tiles(); } catch (e) { /* ignore */ }
  const html = `<h3 class="ch-h">${UI.esc(t("reoTitle"))}</h3><div class="ro-row">${list.map(card).join("")}</div>`;
  if (box.dataset.html !== html) { box.innerHTML = html; box.dataset.html = html; }
}
async function reorderGo(i) {
  const g = (state.reorder || [])[i];
  if (!g) return;
  const o = g.o, savedTo = Store.getAddresses().find(a => !a.brand && a.lat != null && Math.abs(a.lat - Number(o.dropoff_lat)) < 1e-4 && Math.abs(a.lon - Number(o.dropoff_lon)) < 1e-4);
  const to = savedTo || addrOfOrder(o, "dropoff");
  const code = g.items.length ? shopCodeOfOrder(o) : null;
  UI.track("reorder", { kind: code ? "shop" : "trip", n: g.n });
  if (code) {
    state.findItem = null; state.cgQNext = ""; state.shopDir = "";
    await loadShop(code);
    if (!state.shop) return showHomeErr(t("reoGone"));
    const have = new Map(cgProducts().filter(p => p.available).map(p => [p.id, p]));
    let missing = 0;
    state.cart = {};
    g.items.forEach(it => { if (have.has(it.id)) state.cart[it.id] = Math.min(50, Number(it.qty) || 1); else missing++; });
    if (to) applySavedAddr("to", to);
    renderCatalog(); renderQuote();
    if (cartCount()) { openCart(); if (missing) setTimeout(() => alert(t(missing > 1 ? "reoMissingN" : "reoMissing1", { n: missing })), 300); }
    else (await UI.alert(t("reoAllGone")));
    return;
  }
  // Rayon HOP! : le rayon s'ouvre, les mêmes articles déjà choisis, l'adresse déjà là → il ne reste qu'à commander
  if (o._ray) {
    const ry = o._ray;
    if (state.shop) leaveShop(true);
    goKind(ry.r.kind);
    setTimeout(() => {
      state.pharma = {}; state.pharmaOpt = state.pharmaOpt || {};
      ry.picks.forEach(x => { state.pharma[x.k] = x.q; state.pharmaOpt[`${ry.r.id}:${x.id}`] = x.o; });
      if (ry.rest.length && !form.shopping_list.value.trim()) form.shopping_list.value = ry.rest.join("\n");
      if (to) applySavedAddr("to", to);
      if (rayonUnits() > 0) form.fits_topcase.checked = true;
      rayonAdult(); renderPharma(); renderQuote(); saveDraft(); cartPersist();
      setTimeout(openRayCart, 250);
    }, 350);
    return;
  }
  const from = Store.getAddresses().find(a => a.lat != null && Math.abs(a.lat - Number(o.pickup_lat)) < 1e-4 && Math.abs(a.lon - Number(o.pickup_lon)) < 1e-4) || addrOfOrder(o, "pickup");
  if (from) applySavedAddr("from", from);
  if (to) applySavedAddr("to", to);
  if (o.service) form.elements.service.value = o.service;
  if (o.size && !(o.size === "gros" && P.carAvailable === false)) form.elements.size.value = o.size;
  syncVisibility(); renderQuote(); syncHome();
  homeGo();
}
document.addEventListener("click", e => { const b = e.target.closest("[data-reorder]"); if (b) { e.preventDefault(); reorderGo(Number(b.dataset.reorder)); } });

// Le formulaire et l'accueil restent synchronisés (adresses, numéro, heure, prix, carte)
function syncHome() {
  if (!home.ac.from) return;
  ["from", "to"].forEach(which => {
    const input = homeInput(which), p = state.pick[which], pre = prefixOf(which);
    if (document.activeElement !== input) {
      if (p) { if (home.ac[which].pickedLabel() !== p.label) home.ac[which].setPicked(p.label); }
      else { home.ac[which].reset(); input.value = val(pre + "_address"); }
    }
    syncHomeX(which);
    const no = homeNo(which);
    // Une rue (pas une enseigne) : la case N° est toujours là, pré-remplie si la carte connaît le numéro
    const street = !!p && !p.brand;
    no.classList.toggle("hidden", !street);
    if (document.activeElement !== no) no.value = val(pre + "_number");
    no.classList.toggle("need", street && !val(pre + "_number").trim());
  });
  const name = (Store.getProfile().contact_name || "").trim().split(" ")[0];
  $("#homeHello").textContent = name ? t("hmHello", { name }) : t("hmHelloNew");
  renderWhen();
  const ready = addrReady("from") && addrReady("to");
  const first = activeOrders().length === 0 && welcomeOpen();
  if (ready) {
    const q = currentQuote();
    $("#homeGoPrice").textContent = (q.known ? "" : t("from") + " ") + money(q.total);
    const wl = welcomeLine(q);
    $("#homeGoSub").textContent = wl ? t("hmGoFirstOff", { off: money(Math.abs(wl.amount)), before: money(Number(q.total) + Math.abs(wl.amount)), price: money(q.total) })
      : t("hmGoKm", { from: cityLabel(cityOf("from")), to: cityLabel(cityOf("to")) });
  } else {
    $("#homeGoPrice").textContent = money(Pricing.cityToCity(CONFIG, CONFIG.homeCity, CONFIG.homeCity));
    $("#homeGoSub").textContent = first ? t("hmGoFirst", { price: money(welcomePrice()) }) : t("hmGoKm", { from: I18N.cityName(CONFIG.homeCity), to: I18N.cityName(CONFIG.homeCity) });
  }
  if (D2) $("#homeGo").innerHTML = `${SCOOT_SVG}<span>${UI.esc(t(ready ? "hmGoNext" : "hmGo"))}</span>`;
  else $("#homeGo").textContent = t(ready ? "hmGoNext" : "hmGo");
  const base = money(Pricing.cityToCity(CONFIG, CONFIG.homeCity, CONFIG.homeCity));
  $("#homeFair").textContent = t("fairText", { price: ready && val("service") !== "achat" ? money(currentQuote().total) : base });
  $("#homeFairShop").textContent = t("fairShop", { price: ready && val("service") === "achat" ? money(currentQuote().total) : base });
  renderReorder();
  vitRender();
  const key = JSON.stringify([state.fromPoint, state.toPoint]);
  if (key !== home.key) { home.key = key; renderHomeMap(true); renderLive(); }
}

function homeGo() {
  // Liste de Hoppy (ou recherche) ouverte : « Commander » en bas fait comme « Commander cette liste » (jamais une
  // course vide qui oublie ce que le client vient d'écrire)
  const fl = $("#homeFindList"), go = fl && !fl.classList.contains("hidden") && fl.querySelector("[data-mg-go]");
  if (go) { go.click(); return; }
  const q = $("#homeFind") && $("#homeFind").value.trim();
  if (vitOn() && q && norm(q).length >= 2) { startFreeOrder(q); return; }
  showHomeErr("");
  for (const which of ["from", "to"]) {
    if (addrReady(which)) continue;
    const typed = !!val(prefixOf(which) + "_address").trim();
    if (typed && state.pick[which]) { showHomeErr(t("hmNeedNo")); homeNo(which).focus(); }
    else homeInput(which).focus();
    return;
  }
  // Tout est prêt pour les adresses : on continue là où il manque quelque chose
  if (wiz.on) { setView("order", true); wizGo(1, true); wizNext(); return; }
  const missing = stepStates().find(([fs, ok]) => fs && !ok);
  (missing ? missing[0] : $("#summary")).scrollIntoView({ behavior: "smooth", block: missing ? "start" : "center" });
}

// --- Carte de l'accueil -----------------------------------------------------------------
function initHomeMap() {
  if (home.map || !window.L) return;
  const c = Pricing.cityById(CONFIG, CONFIG.homeCity);
  // Carte vivante : on la déplace au doigt, on zoome à deux doigts ou avec + / − (pas avec la molette : la page défile)
  home.map = L.map("homeMap", { zoomControl: false, attributionControl: true, scrollWheelZoom: false, dragging: true, touchZoom: true, doubleClickZoom: true })
    .setView([c.lat, c.lon], 14);
  $("#homeZoomIn").addEventListener("click", () => home.map.zoomIn());
  $("#homeZoomOut").addEventListener("click", () => home.map.zoomOut());
  // Nouveau design : la carte suit le jour et la nuit (le filtre de nuit est dans styles.css), sinon le réglage du téléphone
  const dark = !D2 && matchMedia("(prefers-color-scheme: dark)").matches;
  UI.mapTiles(home.map, dark, true);
  addEventListener("resize", () => home.map.invalidateSize());
  initRestos();
  initHomeGrip();
}
// Volet de l'accueil (téléphone) : on le glisse vers le bas, ou on touche la poignée, pour voir toute la carte
// Bouton « Voir la carte » : une vraie petite carte au trésor (image, couleurs, il bouge un peu)
function renderMapBtn() {
  const b = $("#homeMapBtn");
  if (!b) return;
  const on = $("#accueil").classList.contains("map-open");
  let n = 0;
  try { n = restos.list.filter(e => !e.offMap).length; } catch (e) { /* carte pas encore prête */ }
  if (D2) {
    const route = $("#accueil .ch-route");
    if (route && route.nextElementSibling !== b && !on) route.after(b);
    b.innerHTML = on ? `<span class="mb-ico">⌃</span><b>${UI.esc(t("hmMapClose").replace(/^\S+\s/, ""))}</b>`
      : `<svg class="mb-map" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4 3.6 6.2a1 1 0 0 0-.6.9v12.4a.6.6 0 0 0 .8.6L9 18l6 2.2 5.4-2.2a1 1 0 0 0 .6-.9V4.7a.6.6 0 0 0-.8-.6L15 6.2 9 4zm0 0v14m6-11.8V20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg><b>${UI.esc(t("hmMapOpen").replace(/^\S+\s/, ""))}</b><span class="mb-go">›</span>`;
    return;
  }
  b.innerHTML = on ? `<span class="mb-ico">⌃</span><b>${UI.esc(t("hmMapClose").replace(/^\S+\s/, ""))}</b>`
    : `<img src="img/qc/worldmap.webp" alt="" /><span class="mb-txt"><b>${UI.esc(t("hmMapOpen").replace(/^\S+\s/, ""))}</b>${n ? `<small>${UI.esc(t("hmMapSub", { n }))}</small>` : ""}</span><span class="mb-go">›</span>`;
}
function setMapOpen(on) {
  const ch = $("#accueil");
  if (!ch || ch.classList.contains("map-open") === !!on) return;
  ch.classList.toggle("map-open", !!on);
  renderMapBtn();
  if (home.map && restos.layer) { restos.key = ""; drawRestos(); }   // grande carte : tout l'annuaire ; accueil : les partenaires
  if (on) scrollTo({ top: 0, behavior: "smooth" });
  // La carte change de taille pendant l'animation : on la recale à la fin
  setTimeout(() => { if (home.map) { home.map.invalidateSize(); drawRestos(); } }, 330);
}
function initHomeGrip() {
  const grip = $("#homeGrip"), sheet = $("#homeSheet");
  if (!grip || !sheet) return;
  let y0 = null, moved = false;
  const start = y => { y0 = y; moved = false; };
  const move = y => { if (y0 == null) return; const dy = y - y0; if (Math.abs(dy) > 30) { moved = true; setMapOpen(dy > 0); y0 = null; } };
  // On attrape le haut du volet (la poignée, ou le haut de la feuille quand la page est en haut)
  sheet.addEventListener("touchstart", e => { const r = sheet.getBoundingClientRect(); if (e.touches[0].clientY - r.top < 56 && scrollY < 8) start(e.touches[0].clientY); }, { passive: true });
  // Pendant le geste sur le volet, la page ne bouge pas (et le navigateur n'actualise pas la page en tirant vers le bas)
  sheet.addEventListener("touchmove", e => { if (y0 != null) { if (e.cancelable) e.preventDefault(); move(e.touches[0].clientY); } }, { passive: false });
  sheet.addEventListener("touchend", () => { y0 = null; });
  grip.addEventListener("pointerdown", e => start(e.clientY));
  addEventListener("pointermove", e => { if (e.pointerType === "mouse" && y0 != null) move(e.clientY); });
  addEventListener("pointerup", () => { y0 = null; });
  grip.addEventListener("click", () => { if (!moved) setMapOpen(!$("#accueil").classList.contains("map-open")); moved = false; });
  const btn = $("#homeMapBtn");
  if (btn) { renderMapBtn(); btn.addEventListener("click", () => setMapOpen(!$("#accueil").classList.contains("map-open"))); }
}
// Restaurants de l'annuaire sur la carte : un point de loin, un rond 🍴 de près, et leur nom en zoomant encore.
// On en touche un : « Récupérer ici » le met en départ.
const restos = { layer: null, list: [], key: "", filter: "", seen: new Set() };
// Chaque cuisine a sa couleur sur la carte (sushi rose, pizza rouge, burger jaune…)
const FOOD_COLOR = { "🍣": "#EC4899", "🍕": "#EF4444", "🍔": "#F59E0B", "🥗": "#22C55E", "🥡": "#F97316", "🥙": "#CA8A04", "🍦": "#A855F7",
  "🥐": "#D97706", "🍝": "#F43F5E", "🥩": "#B91C1C", "🍗": "#EA580C", "🐟": "#0EA5E9", "🥪": "#65A30D", "🍺": "#EAB308", "☕": "#92400E", "🍽️": "#FF6A13" };
const restoMatch = e => !restos.filter || (restos.filter === "👑" ? !!e.partner : Places.foodIcon(e.n, e.k) === restos.filter);
// Filtres en haut de la carte : « Tout », « 👑 HOP! », puis les cuisines les plus présentes (🍕 Pizza 23…)
function renderMapCats() {
  const box = $("#homeMapCats");
  if (!box) return;
  const count = {};
  restos.list.forEach(e => { if (e.offMap) return; const k = Places.foodIcon(e.n, e.k); if (k !== "🍽️") count[k] = (count[k] || 0) + 1; });
  const fk = t("fk") || {}, hop = restos.list.filter(e => e.partner).length;
  // Les envies du soir d'abord (pizza, sushi, burger…), le bar en dernier
  const ORDER = ["🍕", "🍣", "🍔", "🥙", "🥗", "🥡", "🍝", "☕", "🥐", "🍦", "🥩", "🍗", "🐟", "🥪", "🍺"];
  const cats = ORDER.filter(k => count[k] >= 2).map(k => [k, count[k]]);
  const chip = (k, label, n) => `<button type="button" class="mc-chip${restos.filter === k ? " on" : ""}" data-mapcat="${k}"${k && FOOD_COLOR[k] ? ` style="--pc:${FOOD_COLOR[k]}"` : ""}>${label}${n ? ` <small>${n}</small>` : ""}</button>`;
  box.innerHTML = chip("", "✨ " + t("mcAll"), 0) + (hop ? chip("👑", "👑 HOP!", hop) : "") + cats.map(([k, n]) => chip(k, `${k} ${UI.esc(fk[k] || "")}`, n)).join("");
}
async function initRestos() {
  restos.layer = L.layerGroup().addTo(home.map);
  // La carte : les restaurants seulement (pas les magasins ni les pharmacies de l'annuaire)
  try { restos.list = (await Places.directory()).filter(e => e.lat != null && e.lon != null && e.t !== "shop"); } catch (e) { restos.list = []; }
  // + les commerces partenaires et ceux ajoutés par le patron ou appris des clients (pas encore dans l'annuaire)
  try {
    await Promise.race([state.partnersReady, new Promise(r => setTimeout(r, 4000))]).catch(() => {});
    const nn = v => norm(v).replace(/[^a-z0-9\u0590-\u05ff]/g, "");
    const twin = x => restos.list.some(e => Math.abs(e.lat - x.lat) < 0.0015 && Math.abs(e.lon - x.lon) < 0.0015
      && [e.n, e.fr].concat(e.alt || []).some(k => nn(k) && (nn(k).includes(nn(x.n)) || nn(x.n).includes(nn(k)))));
    const extra = (state.partners || []).map(sh => ({ n: sh.name, s: sh.address || "", c: sh.city || "", lat: Number(sh.lat), lon: Number(sh.lon), partner: sh }))
      .concat(((await Store.placesMap().catch(() => [])) || []).map(x => ({ n: x.name, s: x.address || "", c: cityLabel(cityIdOf(x.city, x) || x.city), lat: Number(x.lat), lon: Number(x.lon), known: true })));
    // Un partenaire remplace sa fiche de l'annuaire (jamais son nom « hors catalogue ») ; un lieu appris ne fait pas doublon
    restos.list = restos.list.filter(e => !Places.partnerDup(e));
    extra.forEach(x => { if (x.n && isFinite(x.lat) && isFinite(x.lon) && (x.partner || !twin(x))) restos.list.push(x); });
  } catch (e) { /* la carte garde l'annuaire */ }
  // Position par défaut (beaucoup de restaurants de rues différentes sur le même point) : pas sur la carte, la recherche les trouve
  const streets = {};
  restos.list.forEach(e => { const k = e.lat.toFixed(4) + "," + e.lon.toFixed(4); (streets[k] = streets[k] || new Set()).add(String(e.s || "").split(" ")[0]); });
  restos.list = restos.list.map(e => (streets[e.lat.toFixed(4) + "," + e.lon.toFixed(4)].size >= 3 ? Object.assign({}, e, { offMap: true }) : e));
  home.map.on("zoomend moveend", drawRestos);
  renderMapCats();
  renderMapBtn();
  $("#homeMapCats").addEventListener("click", e => {
    const b = e.target.closest("[data-mapcat]");
    if (!b) return;
    restos.filter = restos.filter === b.dataset.mapcat ? "" : b.dataset.mapcat;
    renderMapCats();
    drawRestos();
    // Rien de ce type sur l'écran : on recule pour en montrer
    if (restos.filter && home.map.getZoom() > 13 && !restos.list.some(x => restoMatch(x) && !x.offMap && home.map.getBounds().contains([x.lat, x.lon]))) home.map.setZoom(13);
  });
  home.map.on("popupclose", () => { restos.open = false; drawRestos(); });
  // On fait glisser la carte ou on zoome : la bulle se ferme, et les commerces du nouvel endroit s'affichent
  home.map.on("dragstart zoomstart", () => { if (restos.open) home.map.closePopup(); });
  home.map.on("popupopen", e => {
    restos.open = true;
    const box = e.popup.getElement();
    if (box) box.querySelectorAll("[data-resto]").forEach(b => b.addEventListener("click", () => { pickResto(restos.list[Number(b.dataset.resto)]); home.map.closePopup(); }));
    // Bulle ouverte : les bandeaux du haut et les boutons de la carte s'effacent, et la carte glisse pour que la bulle
    // entière (et son bouton « Commander ») tienne dans la partie visible : ni sous le volet du bas, ni coupée sur un côté
    $("#accueil").classList.add("pop-open");
    if (box) requestAnimationFrame(() => {
      const r = box.getBoundingClientRect(), map = home.map.getContainer().getBoundingClientRect();
      const sheet = $("#homeSheet"), sheetTop = sheet && sheet.offsetParent ? sheet.getBoundingClientRect().top : map.bottom;
      const top = map.top + 10, bottom = Math.min(map.bottom, sheetTop) - 12, left = map.left + 8, right = map.right - 8;
      const dy = r.height > bottom - top || r.top < top ? r.top - top : r.bottom > bottom ? r.bottom - bottom : 0;
      const dx = r.left < left ? r.left - left : r.right > right ? r.right - right : 0;
      if (dx || dy) home.map.panBy([Math.round(dx), Math.round(dy)], { animate: true });
    });
  });
  home.map.on("popupclose", () => $("#accueil").classList.remove("pop-open"));
  drawRestos();
  if (Store.fixAddressBrands(freshBrand)) { renderHomeStatic(); syncHome(); }   // « Mes adresses » et « Refaire la dernière course » avec le bon nom
}
const restoName = e => UI.bi(I18N.lang === "fr" && e.fr ? e.fr : e.n);
function drawRestos() {
  if (restos.open) return;   // une bulle est ouverte : on ne redessine pas (elle se fermerait)
  const z = home.map.getZoom(), el = home.map.getContainer();
  // Les noms dès la vue de départ (sans chevauchement) ; de très loin, de simples points
  el.classList.toggle("rz-far", z < 13);
  el.classList.toggle("rz-names", z >= 13);
  if (z < 12) { restos.layer.clearLayers(); restos.key = ""; return; }
  const bounds = home.map.getBounds().pad(0.5), c = home.map.getCenter();   // un peu autour de l'écran : déjà là quand on se déplace
  // Plusieurs commerces au même endroit (centre commercial) : chacun son rond, écartés en cercle autour du point
  // (au-delà de 10, le dernier rond regroupe le reste : « nom +3 ») ; de loin, un seul rond « nom +2 »
  const groups = {};
  const compact = !$("#accueil").classList.contains("map-open");
  restos.list.forEach((e, i) => {
    if (e.offMap || !restoMatch(e) || !bounds.contains([e.lat, e.lon])) return;
    if (compact && !e.partner) return;   // accueil : seulement nos partenaires, lisibles ; tout l'annuaire sur la grande carte
    const k = e.lat.toFixed(4) + "," + e.lon.toFixed(4);
    (groups[k] = groups[k] || []).push(i);
  });
  const spread = [];
  Object.values(groups).forEach(ids => {
    const e0 = restos.list[ids[0]];
    if (ids.length === 1 || z < 14) { spread.push({ ids, e: e0, pos: [e0.lat, e0.lon] }); return; }
    const n = Math.min(ids.length, 10), r = 16 + 3 * n, p0 = home.map.project([e0.lat, e0.lon], z);
    for (let k = 0; k < n; k++) {
      const a = -Math.PI / 2 + 2 * Math.PI * k / n, ll = home.map.unproject(p0.add([r * Math.cos(a), r * Math.sin(a)]), z);
      spread.push({ ids: k === n - 1 ? ids.slice(k) : [ids[k]], e: restos.list[ids[k]], pos: [ll.lat, ll.lng] });
    }
  });
  const shown = spread.sort((a, b2) => c.distanceTo(a.pos) - c.distanceTo(b2.pos)).slice(0, z >= 15 ? 300 : 350);
  // Noms : seulement ceux qui ne se chevauchent pas (les plus proches du centre d'abord)
  const boxes = [], isHop = g => g.ids.some(i => restos.list[i].partner), hasLogo = g => !!UI.dirLogo(g.e);
  // Les partenaires HOP! d'abord (leur nom est toujours affiché), puis les commerces qui ont un logo
  shown.filter(isHop).concat(shown.filter(g => !isHop(g) && hasLogo(g)), shown.filter(g => !isHop(g) && !hasLogo(g))).forEach(g => {
    if (z < 13) return;
    const name = restoName(g.e), pt = home.map.latLngToContainerPoint(g.pos);
    const w = Math.min(22, name.length) * 6.6 + (g.ids.length > 1 ? 22 : 0) + 44, box = [pt.x - 14, pt.y - 13, pt.x + w, pt.y + 13];
    g.label = !boxes.some(o => box[0] < o[2] && box[2] > o[0] && box[1] < o[3] && box[3] > o[1]);
    if (g.label) boxes.push(box);
  });
  const key = I18N.lang + ":" + restos.filter + ":" + z + ":" + (compact ? "c" : "f") + ":" + (state.showcase || []).length + ":" + Math.floor(Date.now() / 300000) + ":" + shown.map(g => g.ids.join("+") + (g.label ? "L" : "")).join(",");
  if (key === restos.key) return;   // mêmes restaurants : rien à refaire (pas de clignotement)
  restos.key = key;
  restos.layer.clearLayers();
  // Les commerces qui arrivent à l'écran « sautent » en place (pas ceux qui y étaient déjà)
  const seen = new Set();
  let popN = 0;
  shown.forEach(g => {
    const id = g.ids.join("+"), pop = !restos.seen.has(id) && popN < 60;
    seen.add(id);
    if (pop) popN++;
    const name = restoName(g.e), more = g.ids.length - 1;
    const label = (g.ids.some(i => restos.list[i].partner) ? "👑 " : "") + (name.length > 22 ? name.slice(0, 21) + "…" : name) + (more ? ` +${more}` : "")
      + (g.ids.some(i => { const p = restos.list[i].partner, st = p && UI.openState(p.hours); return st && !st.open; }) ? ` · ${t("pinClosed")}` : "");
    // L'icône de sa cuisine (🍕 🍣 🍔…), un partenaire HOP! en orange ; les noms affichés passent devant
    // Partenaire HOP! : son logo (celui de sa vitrine), sinon l'icône de son métier
    const pe = g.ids.map(i => restos.list[i]).find(e => e.partner), hop = !!pe;
    // Partenaire fermé en ce moment : pastille grise et « fermé » à côté du nom (le vert = ouvert)
    const pst = hop ? UI.openState(pe.partner.hours) : null, shut = !!(pst && !pst.open);
    // Logo : celui de la vitrine d'un partenaire, sinon celui d'un commerce de l'annuaire (img/logos/…)
    const dirLogo = UI.dirLogo(g.e);   // le logo du commerce dont le nom est affiché (pas celui d'un voisin du groupe)
    const logo = hop ? UI.safeImg(((state.showcase || []).find(x => x.code === pe.partner.code) || {}).logo) || dirLogo : dirLogo;
    const ico = logo ? `<img src="${logo}" alt="" />` : hop ? (UI.KIND_ICON[pe.partner.kind] || "⭐") : Places.foodIcon(g.e.n, g.e.k);
    // Le logo d'un partenaire grossit à mesure qu'on zoome (34 px à la vue de départ, jusqu'à 84 px tout près)
    const lg = !logo ? 26 : hop ? ({ 13: 28, 14: 30, 15: 34, 16: 40, 17: 52, 18: 66 })[z] || (z > 18 ? 84 : 28)
      : ({ 13: 22, 14: 24, 15: 26, 16: 30, 17: 36, 18: 44 })[z] || (z > 18 ? 52 : 22);   // commerce de l'annuaire : plus petit qu'un partenaire
    L.marker(g.pos, { zIndexOffset: hop ? 400 : g.label ? -500 : -1000, keyboard: false, icon: L.divIcon({ className: "", iconSize: [lg, lg], iconAnchor: [lg / 2, lg / 2],
      html: `<div class="resto-pin${more ? " many" : ""}${hop ? " hop" : ""}${shut ? " shut" : ""}${logo ? " has-logo" : ""}${!g.label && !hop && z < 17 ? " small" : ""}${pop ? " pop" : ""}" style="--pc:${FOOD_COLOR[Places.foodIcon(g.e.n, g.e.k)] || "#FF6A13"};${pop ? `--pd:${(popN % 20) * 18}ms;` : ""}${logo ? `--lg:${lg}px` : ""}"><b>${ico}</b>${g.label ? `<span>${UI.esc(label)}</span>` : ""}</div>` }) })
      .bindPopup(`<div class="resto-pop">${g.ids.slice(0, 8).map(i => { const e = restos.list[i], name = UI.bi(Places.dirName(e, I18N.lang)), pl = rowLogo(e); return `<div class="rp-row">
          <div class="rp-head">${pl ? `<span class="rp-logo"><img src="${pl}" alt="" /></span>` : ""}<span><b>${UI.esc(name)}</b><em class="rp-kind">${UI.esc(restoKind(e))}</em>${e.partner ? `<i class="ac-partner">${UI.esc(t("ensPartner"))}</i>` : ""}${e.partner && e.partner.kosher ? kosherTag() : ""}${partnerState(e)}${e.s ? `<small>${UI.esc(e.s)}</small>` : ""}${e.partner ? "" : `<i class="ac-soon">${UI.esc(t("addrSoon"))}</i>`}</span></div>
          ${contactRow(e.partner ? shopNum(e.partner) : e.p, e.partner ? e.partner.website : e.w)}
          <button type="button" class="btn btn-primary btn-sm" data-resto="${i}">${UI.esc(e.partner ? t(partnerShut(e) ? "restoSchedule" : "restoOrder", { name: String(name).split(" · ")[0] }) : t("restoTake"))}</button></div>`; }).join("")}</div>`,
        { closeButton: false, offset: [0, -6], maxWidth: 260, maxHeight: 210, autoPanPaddingTopLeft: [12, 150], autoPanPaddingBottomRight: [76, 24] })
      .addTo(restos.layer);
  });
  restos.seen = seen;
}
// Logo d'un commerce dans la bulle : celui de sa vitrine (partenaire) ou de l'annuaire (img/logos/…)
function rowLogo(e) {
  if (e.partner) { const sc = (state.showcase || []).find(x => x.code === e.partner.code); if (sc && UI.safeImg(sc.logo)) return UI.safeImg(sc.logo); }
  return UI.dirLogo(e);
}
// Ce qu'est le commerce : « 👔 Pressing », « 🍕 Pizza »… (la cuisine se lit dans son nom ou sa fiche) ;
// un partenaire a en plus son badge vert « 👑 Partenaire HOP! »
function restoKind(e) {
  if (e.partner) return (t("shKinds") || {})[e.partner.kind] || "⭐";
  const ico = Places.foodIcon(e.n, e.k), fk = t("fk") || {};
  return `${ico} ${fk[ico] || fk["🍽️"] || ""}`;
}
// Un nom mal tapé resté dans « Mes adresses » (« Samaki » au lieu de « Simaki ») : on reprend le nom de l'annuaire
// du commerce au même endroit (même squelette de consonnes), et on le corrige une fois pour toutes
const consonants = s => String(s || "").toLowerCase().normalize("NFD").replace(/[^a-z\u05d0-\u05ea]/g, "").replace(/[aeiouy]/g, "");
function freshBrand(a) {
  if (!a || !a.brand || a.lat == null || !restos.list.length) return a && a.brand;
  const c = consonants(String(a.brand).split(" · ")[0]);
  if (!c) return a.brand;
  const hit = restos.list.find(e => !e.partner && Math.abs(e.lat - a.lat) < 0.0004 && Math.abs(e.lon - a.lon) < 0.0004
    && [e.n, e.fr].concat(e.alt || []).some(n => { const k = consonants(n); return k.length >= 3 && (k === c || k.startsWith(c) || c.startsWith(k)); }));
  return hit ? Places.dirName(hit, I18N.lang) : a.brand;
}
function pickResto(e) {
  if (!e) return;
  setMapOpen(false);   // le commerce choisi : le volet remonte pour finir la commande
  if (e.partner) { onPlacePicked("from", partnerPlace(e.partner)); return; }   // commerce partenaire : sa vitrine
  const p = Object.assign(Places.dirPlace(e, I18N.lang), e.known ? { known: true, food: Places.foodIcon(e.n) !== "🍽️" } : {});
  if (home.ac.from) home.ac.from.setPicked(p.label);
  onPlacePicked("from", p, true);
  renderHomeMap(true);
  if (!state.pick.to) setTimeout(() => homeInput("to").focus({ preventScroll: true }), 60);
}
// Ouvert / fermé d'un partenaire (bulle de la carte)
const partnerShut = e => { const st = e.partner && UI.openState(e.partner.hours); return !!(st && !st.open); };
function partnerState(e) {
  const st = e.partner && UI.openState(e.partner.hours);
  return st ? `<small class="rp-st ${st.open ? "on" : "off"}">${UI.esc((st.open ? "🟢 " : "🌙 ") + openLabel(st))}</small>` : "";
}
const divIcon = (html, size) => L.divIcon({ className: "", html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
function renderHomeMap(refit) {
  if (!home.map) return;
  const place = (key, pt, html, size, anchorBottom) => {
    if (!pt) { if (home.pins[key]) { home.map.removeLayer(home.pins[key]); delete home.pins[key]; } return; }
    const icon = anchorBottom ? L.divIcon({ className: "", html, iconSize: [size, size], iconAnchor: [size / 2, size] }) : divIcon(html, size);
    if (home.pins[key]) home.pins[key].setLatLng([pt.lat, pt.lon]);
    else home.pins[key] = L.marker([pt.lat, pt.lon], { icon, zIndexOffset: 500, interactive: false }).addTo(home.map);
  };
  place("me", home.pos, `<div class="ch-me"></div>`, 24);
  place("from", state.fromPoint, `<div class="ch-pin">📍</div>`, 32, true);
  place("to", state.toPoint, `<div class="ch-pin">🏁</div>`, 32, true);
  if (home.line) { home.map.removeLayer(home.line); home.line = null; }
  if (state.fromPoint && state.toPoint) {
    home.line = L.polyline([[state.fromPoint.lat, state.fromPoint.lon], [state.toPoint.lat, state.toPoint.lon]],
      { color: "#FF6A13", weight: 4, dashArray: "8 10", opacity: .9 }).addTo(home.map);
  }
  if (refit) homeFit();
}
function homeFit() {
  const pts = [state.fromPoint, state.toPoint].filter(Boolean);
  if (!pts.length && home.pos) pts.push(home.pos);
  if (!pts.length) return;
  const mobile = innerWidth <= 860;
  const side = mobile ? 0 : $("#homeSheet").offsetWidth + 40;
  const pad = isRtl() ? { paddingTopLeft: [50, 90], paddingBottomRight: [side + 50, 50] } : { paddingTopLeft: [side + 50, 90], paddingBottomRight: [50, 50] };
  if (pts.length > 1) home.map.fitBounds(L.latLngBounds(pts.map(p => [p.lat, p.lon])), Object.assign({ maxZoom: 16 }, pad));
  else {
    home.map.setView([pts[0].lat, pts[0].lon], 16, { animate: false });   // de près dès le départ : les noms des commerces autour
    if (side) home.map.panBy([isRtl() ? side / 2 : -side / 2, 0], { animate: false });
  }
}

// Livreurs en ligne autour : un scooter par livreur, à sa position (arrondie à ≈ 200 m).
// Il ne bouge que quand le livreur bouge vraiment : il glisse alors jusqu'à sa nouvelle place.
async function loadNearby() {
  const wasOpen = openNow();
  try { home.nearby = (await Store.couriersNearby()) || []; } catch (e) { return; }
  // Un livreur passe en ligne (ou hors ligne) en dehors des horaires : « Ouvert » et « Maintenant » suivent
  if (renderOpenBadge() !== wasOpen) { renderWhen(); renderQuote(); }
  else if (state.fromPoint && state.toPoint) renderQuote();   // un livreur arrive près d'une zone : le prix suit
  if (home.map) {
    // Deux livreurs dans le même carré : on les écarte un peu (≈ 30 m) pour voir les deux
    const seen = {};
    const pts = home.nearby.slice(0, 25).map(c => {
      const lat = Number(c.lat), lon = Number(c.lon), k = lat + "," + lon, n = seen[k] = (seen[k] || 0) + 1;
      const a = n * 2.4, r = n > 1 ? 0.0003 : 0;
      return { lat: lat + Math.sin(a) * r, lon: lon + Math.cos(a) * r * 1.2, free: !!c.free };
    });
    while (home.scoots.length > pts.length) home.map.removeLayer(home.scoots.pop().m);
    pts.forEach((p, i) => {
      // Rond blanc, « ! » orange de HOP! qui clignote (gris et fixe si le livreur est déjà en course)
      const icon = () => divIcon(`<div class="ch-scoot${p.free ? "" : " busy"}"><b>!</b></div>`, 30);
      const s = home.scoots[i];
      if (!s) {
        home.scoots.push({ m: L.marker([p.lat, p.lon], { icon: icon(), interactive: false }).addTo(home.map), cur: p, free: p.free });
        return;
      }
      if (s.free !== p.free) { s.m.setIcon(icon()); s.free = p.free; }
      glideScooter(s, p);
    });
  }
  renderLive();
}
function glideScooter(s, to) {
  const from = s.cur;
  s.cur = { lat: to.lat, lon: to.lon };
  if (from.lat === to.lat && from.lon === to.lon) return;
  if (document.hidden || matchMedia("(prefers-reduced-motion: reduce)").matches) { s.m.setLatLng([to.lat, to.lon]); return; }
  const t0 = performance.now();
  const step = now => {
    const k = Math.min(1, (now - t0) / 1500), e = k * (2 - k);
    s.m.setLatLng([from.lat + (to.lat - from.lat) * e, from.lon + (to.lon - from.lon) * e]);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function renderLive() {
  const el = $("#homeLive");
  if (!openNow()) { el.classList.add("hidden"); return; }
  const free = home.nearby.filter(c => c.free);
  const c0 = Pricing.cityById(CONFIG, CONFIG.homeCity);
  const target = state.fromPoint || home.pos || { lat: c0.lat, lon: c0.lon };
  if (free.length) {
    const min = Math.min(...free.map(c => Pricing.etaMinutes({ lat: Number(c.lat), lon: Number(c.lon) }, target)));
    el.textContent = t("hmLive", { n: home.nearby.length, min: Math.max(3, min) });
  } else el.textContent = t(home.nearby.length ? "hmLiveBusy" : "hmLiveNone", { n: home.nearby.length });
  el.classList.remove("hidden");
}

// --- Enseignes : commerces partenaires en tête, puis pharmacies, poste… les plus proches d'abord -----
const ens = { cat: null, items: [], shown: [], seq: 0 };
state.partners = [];
function setHomePos(pos) { home.pos = pos; Places.setNear(pos); }
const norm = v => String(v || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[\s'’"\-־.]/g, "");
const cityIdOf = (city, pt) => (CONFIG.cities.some(c => c.id === city) ? city : Places.matchCity(city))
  || (pt && pt.lat != null ? CONFIG.cities.slice().sort((a, b) => Places.km(a, pt) - Places.km(b, pt))[0].id : null);
// Un commerce choisi qui n'est pas encore dans la base HOP! (indiqué par le client, ou trouvé sur la carte) :
// il est enregistré avec la commande, puis retrouvé par les autres clients (recherche et carte)
const learnIt = p => !!(p && p.brand && (p.learned || (p.poi && !p.dir && !p.partner && !p.known && !p.nearest)));
function learnedPlace(x) {
  const cityId = cityIdOf(x.city, x);
  const m = String(x.address || "").match(/^(.*?)\s+(\d+[a-zA-Zא-ת]?)$/);
  return { lat: Number(x.lat), lon: Number(x.lon), brand: x.name, learned: true, known: true, streetName: m ? m[1] : x.address, housenumber: m ? m[2] : "",
    street: x.address, city: cityLabel(cityId || x.city), cityId, exact: true,
    label: [x.name, x.address, cityLabel(cityId || x.city)].filter(Boolean).join(", ") };
}
function partnerPlace(sh) {
  const cityId = cityIdOf(sh.city, sh);
  const m = String(sh.address || "").match(/^(.*?)\s+(\d+[a-zA-Zא-ת]?)$/);
  return { lat: Number(sh.lat), lon: Number(sh.lon), brand: sh.name, phone: shopNum(sh) || null, website: sh.website || null, partner: true, partnerCode: sh.code, kind: sh.kind || null,
    streetName: m ? m[1] : sh.address || "", housenumber: m ? m[2] : "", street: sh.address || "", city: cityLabel(cityId || sh.city), cityId, exact: true,
    label: [sh.name, sh.address, cityLabel(cityId || sh.city)].filter(Boolean).join(", ") };
}
// --- Vitrine : les commerces HOP! Pro abonnés, mis en avant sur l'accueil (logo, photo, accroche) -------
state.showcase = [];
// Grandes surfaces HOP! (Rami Lévy, Victory, BOOOM, Carrefour…) : on explique au client (patron, 10/11) que pour 1 ou 2 articles
// (un Mars, du lait) « Au plus près » est plus rapide et moins cher : le livreur passe à la supérette la plus proche. Ici : le prix
// de ce magasin (zone industrielle : prix de la zone), les articles compris, puis +2 ₪, et l'attente en caisse. Chiffres tirés des réglages.
function nearTip() {
  const s = state.shop;
  if (!s || !isHopShop(s) || s.demo || !catalogOn() || state.cgQ || !hopZone(s)) return "";
  const n = cartCount();
  if (n < 1 || n > 2) return "";
  const P = CONFIG.pricing, city = Number(P.fixedFromHome[CONFIG.homeCity] || 25), buy = Number(P.purchase || 0);
  return `<div class="cg-tip"><b>💡 ${escHop(t(n === 1 ? "tipNearT1" : "tipNearT2"))}</b>
    <span>${escHop(t("tipNearS2", { price: money(city + buy), here: money(proPrice(s)) }))}</span>
    <button type="button" class="btn btn-sm cg-tip-go" data-cg-near="1">${escHop(t("tipNearGo"))} ›</button></div>`;
}
// Articles compris (boutiques HOP!) : rien tant qu'on est loin ; à 1 article de la limite, on prévient ; au-delà, on dit combien
// et pourquoi (patron, 10/11 : « les frais clairs, seulement quand il y a besoin »). Le prix, lui, est déjà calculé tout seul.
function itemsTip() {
  if (!hopBuyOn() || state.shop.demo || !catalogOn()) return "";
  const PI = CONFIG.pricing.purchaseItems || {}, inc = HOP_INC, each = (PI.extraCourier || 1) + (PI.extraHop || 1), n = cartCount();
  if (n < inc - 1) return "";
  if (n < inc) return `<div class="cg-items"><b>🧺 ${escHop(t("itemsLeft", { n, inc }))}</b></div>`;
  if (n === inc) return `<div class="cg-items"><b>🧺 ${escHop(t("itemsFull", { inc }))}</b><span>${escHop(t("itemsNext", { next: inc + 1, each: money(each) }))}</span></div>`;
  const extra = Math.min(n, PI.max || 24) - inc;
  return `<div class="cg-items on"><b>🧺 ${escHop(t(extra === 1 ? "itemsExtra1" : "itemsExtra", { extra, amount: money(extra * each), each: money(each) }))}</b><span>${escHop(t("itemsWhy", { inc }))}</span></div>`;
}
$("#catalogBox").addEventListener("click", e => {
  if (!e.target.closest("[data-cg-near]")) return;
  e.preventDefault(); e.stopPropagation();
  UI.track("near_tip_go", { shop_code: state.shop && state.shop.code });
  leaveShop(true); goKind("shop");
}, true);
// Boutique HOP! dans une zone à part (zone industrielle…) : la course coûte le prix de la zone (comme le devis en bas)
function hopZone(s) {
  try { return !!(s && s.lat != null && Pricing.areaOf(CONFIG, CONFIG.homeCity, { lat: Number(s.lat), lon: Number(s.lon) })); } catch (e) { return false; }
}
function proPrice(s) {
  // Boutique HOP! : la course + le petit achat (25 + 5 = 30 ₪ en ville ; 30 + 5 = 35 ₪ depuis la zone industrielle), le même prix que le devis
  if (isMarket(s) && CONFIG.pricing.marketPrice) return CONFIG.pricing.marketPrice;   // supermarché : 35 ₪ (patron, 30/12)
  if (isHopShop(s)) return (hopZone(s) ? Number((CONFIG.pricing.areas || {}).price || CONFIG.pricing.fixedFromHome[CONFIG.homeCity]) : CONFIG.pricing.fixedFromHome[CONFIG.homeCity]) + Number(CONFIG.pricing.purchase || 0);
  if (s && (s.client_pays || s.pro === false)) return CONFIG.pricing.fixedFromHome[CONFIG.homeCity];
  const st = state.settings || {};
  const share = Number(st.pro_shop_share != null ? st.pro_shop_share : CONFIG.pro.shopShare) - Number(st.pro_hop_share != null ? st.pro_hop_share : CONFIG.pro.hopShare);
  return Math.max(0, CONFIG.pricing.fixedFromHome[CONFIG.homeCity] - share);
}
// Favoris (cœur) : gardés sur ce téléphone, affichés en premier
const LS_FAVS = "livraison.favs.v1";
const favs = () => { try { return JSON.parse(localStorage.getItem(LS_FAVS)) || []; } catch (e) { return []; } };
function toggleFav(code) {
  const f = favs(), i = f.indexOf(code);
  if (i >= 0) f.splice(i, 1); else f.unshift(code);
  try { localStorage.setItem(LS_FAVS, JSON.stringify(f.slice(0, 50))); } catch (e) { /* ignore */ }
  renderShowcase();
}
// Badge « Casher » des partenaires (case cochée par le patron) : vitrine, page du commerce, carte
function isKosher(s) { return !!(s && (s.kosher || (state.partners || []).some(p => p.code === s.code && p.kosher))); }
// Sceau : étoile de David blanche dans un rond bleu, puis « Casher / כשר »
const KOSHER_STAR = `<svg class="k-star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2l7.6 13.2H4.4zM12 20.8L4.4 7.6h15.2z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/></svg>`;
function kosherTag(cls) { return `<em class="k-badge${cls ? " " + cls : ""}">${KOSHER_STAR}${UI.esc(t("kosher"))}</em>`; }
// Accroche d'un commerce sur sa carte : la première phrase seulement (complète, jamais coupée au milieu)
const firstPhrase = v => String(v || "").split(/\s[·•|–-]\s|\.\s/)[0].replace(/\.$/, "").trim();
// Design épuré (d3) : le nom de l'enseigne seul, en gros (« Carrefour », pas « HOP! chez Carrefour »)
const D3 = document.documentElement.classList.contains("d3");
// Design épuré (d3) : les magasins apparaissent en montant légèrement quand ils arrivent à l'écran (jamais cachés si le téléphone ne sait pas faire)
if (D3 && "IntersectionObserver" in window && !(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches)) (() => {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("d3-in"); e.target.classList.remove("d3-wait"); io.unobserve(e.target); } }), { threshold: 0.12 });
  const watch = root => root.querySelectorAll("#homeProBox .sc-card:not(.d3-in):not(.d3-wait)").forEach(c => {
    if (c.getBoundingClientRect().top < innerHeight) { c.classList.add("d3-in"); return; }
    c.classList.add("d3-wait"); io.observe(c);
  });
  const box = $("#homeProBox");
  if (box) { new MutationObserver(() => watch(box)).observe(box, { childList: true, subtree: true }); watch(box); }
  // filet de sécurité : rien ne reste invisible
  setInterval(() => document.querySelectorAll("#homeProBox .sc-card.d3-wait").forEach(c => { const r = c.getBoundingClientRect(); if (r.top < innerHeight && r.bottom > 0) { c.classList.add("d3-in"); c.classList.remove("d3-wait"); } }), 1500);
})();
// Design épuré (d3) : barre du bas (Accueil, Course libre, Commandes, Compte), sur l'accueil et « Mes courses »
if (D3) (() => {
  const ic = {
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>',
    course: '<path d="M4 8l8-4 8 4v8l-8 4-8-4z"/><path d="M4 8l8 4 8-4M12 12v8"/>',
    orders: '<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 9h6M9 13h6M9 17h3"/>',
    me: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
    shops: '<path d="M4 9l1.6-5h12.8L20 9"/><path d="M5 9v11h14V9"/><path d="M4 9h16"/><path d="M10 20v-5h4v5"/>',
  };
  const D4N = document.documentElement.classList.contains("d4");
  const nav = document.createElement("nav");
  nav.id = "d3Nav"; nav.className = "d3-nav";
  nav.innerHTML = [["home", "d3Home"], D4N ? ["shops", "d4NavShops"] : ["course", "d3Course"], ["orders", "d3Orders"], ["me", "d3Me"]]
    .map(([k, l]) => `<button type="button" data-d3nav="${k}"><svg viewBox="0 0 24 24" aria-hidden="true">${ic[k]}</svg><span>${UI.esc(t(l))}</span></button>`).join("");
  // Au milieu : la commande vocale (Hoppy, l'assistant IA) — choix C du patron, 17/11 : rond blanc, point orange
  const mic = document.createElement("button");
  mic.type = "button"; mic.className = "d3-mic";
  const micLbl = () => { mic.innerHTML = `<i><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg></i><span>${UI.esc(t("d3Talk"))}</span>`; mic.setAttribute("aria-label", t("d3Talk")); };
  micLbl(); window.addEventListener("hop:lang", micLbl);
  // (23/11, patron : « j'ai pas l'hébreu dans la barre du bas ») : les 4 onglets changent aussi de langue
  const NAV_L = { home: "d3Home", shops: "d4NavShops", course: "d3Course", orders: "d3Orders", me: "d3Me" };
  window.addEventListener("hop:lang", () => nav.querySelectorAll("[data-d3nav]").forEach(b => { const s = b.querySelector("span"); if (s) s.textContent = t(NAV_L[b.dataset.d3nav]); }));
  mic.addEventListener("click", e => { e.stopPropagation(); UI.track("voice_nav"); hvOpenTalk(); });
  nav.children[1].after(mic);
  document.body.appendChild(nav);
  let mineTab = "orders";
  const paint = () => {
    const v = document.body.dataset.view || "home";
    const on = d4MagIsOpen() ? "shops" : v === "mine" ? mineTab : v === "home" ? ($("#accueil").classList.contains("d3c") ? "course" : "home") : "";
    nav.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.d3nav === on));
  };
  const home = () => { if ((document.body.dataset.view || "home") !== "home") { setView("home", true); } };
  nav.addEventListener("click", e => {
    const b = e.target.closest("[data-d3nav]"); if (!b) return;
    const k = b.dataset.d3nav;
    if (k !== "shops") d4MagClose(true);
    if (k === "shops") { home(); if (d4m.f === "super") d4m.f = ""; d4MagOpen(); }
    if (k === "home") { home(); $("#accueil").classList.remove("d3c"); window.scrollTo({ top: 0, behavior: "smooth" }); }
    if (k === "course") { home(); setTimeout(() => $("#vitCourse").click(), 60); }
    if (k === "orders" || k === "me") {
      mineTab = k; setView("mine", true);
      const card = k === "me" && ($("#accountCard:not(.hidden)") || $("#loginCard:not(.hidden)"));
      setTimeout(() => (card ? nativeScrollIntoView.call(card, { block: "start", behavior: "smooth" }) : window.scrollTo(0, 0)), 80);
    }
    setTimeout(paint, 90);
  });
  new MutationObserver(paint).observe(document.body, { attributes: true, attributeFilter: ["data-view"] });
  document.addEventListener("d4m", paint);
  new MutationObserver(paint).observe($("#accueil"), { attributes: true, attributeFilter: ["class"] });
  paint();
})();
const d3Name = n => (D3 ? String(n || "").replace(/^HOP!\s+(chez\s+|ב)?/, "").replace(/^./, c => c.toUpperCase()) : n);
// Carte d'un commerce, compacte : bannière, logo, catégorie, ouvert / fermé, livraison ; toute la carte s'ouvre au toucher
function shopCard(s) {
  const cover = UI.safeImg(s.cover), logo = UI.safeImg(s.logo), fav = favs().includes(s.code), st = shopState(s);
  const initials = String(UI.bi(s.name) || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
  return `<div class="sc-card pk-${UI.esc(s.kind || "autre")}" data-pro="${UI.esc(s.code)}" role="group" tabindex="0" aria-label="${UI.esc(d3Name(UI.bi(s.name)))}">
    <span class="sc-cover${!cover && logo ? " auto" : ""}"${cover ? ` style="background-image:url(${cover})"` : !cover && logo ? ` style="--logo:url(${logo})"` : ""}>${cover || logo ? "" : `<i>${UI.KIND_ICON[s.kind] || "🏪"}</i>`}
      ${st && !st.open ? `<em class="sc-closed"><span><b>🌙 ${UI.esc(t("scClosedShort"))}</b>${(lb => lb ? `<small>${UI.esc(lb)}</small>` : "")(openLabel(st).replace(/^[^·]*·\s*/, "").replace(/^(Fermé|סגור)$/, ""))}</span></em>` : ""}${isKosher(s) ? kosherTag("k-on-cover") : ""}${s.kind && s.kind !== "autre" && (t("shKinds") || {})[s.kind] ? `<em class="sc-kind">${UI.esc(t("shKinds")[s.kind])}</em>` : ""}</span>
    <button type="button" class="sc-fav${fav ? " on" : ""}" data-fav="${UI.esc(s.code)}" aria-label="${UI.esc(t("a11yFav"))}" aria-pressed="${fav}">${fav ? "♥" : "♡"}</button>
    <span class="sc-logo">${logo ? `<img src="${logo}" alt="" />` : UI.esc(initials)}</span>
    <span class="sc-body"><b>${UI.esc(d3Name(UI.bi(s.name)))}</b>
      ${s.paused ? `<small class="sc-meta sc-paused">⏸️ ${UI.esc(t("scPaused"))}</small>` : ""}
      ${st || Number(s.ratings) > 0 ? `<small class="sc-meta sc-st${st && st.open ? " d3-open" : ""}">${Number(s.ratings) > 0 ? `<b class="sc-star">${UI.esc(t("scRating", { avg: String(s.rating).replace(".", ","), n: s.ratings }))}</b>${st ? " · " : ""}` : ""}${st ? `<i class="sc-dot ${st.open ? "on" : "off"}"></i>${UI.esc(D2 && st.open ? openLabel(st).split(" · ")[0] : openLabel(st))}` : ""}</small>` : ""}
      <small class="sc-meta">${s.shop_pays ? `🎁 ${UI.esc(t("scGift"))}` : `🛵 ${UI.esc(money(proPrice(s)))}`}${s.products ? " · " + UI.esc(t("proMenu", { n: s.products })) : s.pro === false ? " · " + UI.esc(t("scWa")) : ""}</small>
      ${UI.shopText(s, "tagline") && !D2 ? `<small class="sc-tag">${UI.esc(firstPhrase(UI.shopText(s, "tagline")))}</small>` : ""}</span>
    ${st && !st.open ? `<span class="sc-prog-btn">${UI.calIcon()} ${UI.esc(t(D2 ? "k2Prog" : "scProgOrder"))}</span>` : `<span class="sc-go" aria-label="${UI.esc(t("proGo"))}">›</span>`}
  </div>`;
}
// Vitrine : les logos de tous les partenaires en haut, puis tous en grandes cartes photo (les ouverts d'abord) ;
// un fermé garde sa belle carte, avec « Fermé · ouvre à … » sur la photo et « Programmer une commande » en option
function shopLogo(s, cls) {
  const logo = UI.safeImg(s.logo), initials = String(UI.bi(s.name) || "?").trim().split(/\s+/).slice(0, 2).map(w => w[0]).join("").toUpperCase();
  return `<span class="${cls}">${logo ? `<img src="${logo}" alt="" />` : `<b>${UI.esc(initials)}</b>`}</span>`;
}
// Filtre de la vitrine (chips) : tous / ouverts / casher / un métier
const scFilter = { kind: "", open: false, kosher: false };
function renderShowcase() {
  const all = (state.showcase || []).slice(), f = favs();
  const isOpen = s => { const st = shopState(s); return !st || st.open; };
  // Favoris du client d'abord, puis les enseignes placées par HOP! (position 1 = en premier), puis les ouvertes
  const rk = s => (s.rank != null ? Number(s.rank) : Infinity);
  // (ouverts toujours devant les fermés : un commerce fermé le soir fait partir le client)
  all.sort((a, b) => (f.includes(b.code) - f.includes(a.code)) || (isOpen(b) - isOpen(a)) || (rk(a) - rk(b) || 0));
  // Ouvert jusqu'à quelle heure (sans horaires : toute la journée)
  const until = s => { const st = shopState(s); return !st ? 1440 : st.open ? st.until : -1; };
  $("#homeProBox").classList.toggle("hidden", !all.length);
  // Filtres : seulement les métiers présents
  const kinds = [...new Set(all.map(s => s.kind).filter(Boolean))];
  const chip = (k, on, label) => `<button type="button" class="ch-chip${on ? " on" : ""}" data-scf="${k}">${UI.esc(label)}</button>`;
  const none = !scFilter.kind && !scFilter.open && !scFilter.kosher;
  // (patron 22/11) : un seul filtre à la fois ; « Casher » = les restaurants casher, juste après « Restaurant »
  const kResto = s => s.kind === "restaurant" || s.kind === "traiteur";
  const kosherChip = all.some(s => isKosher(s) && kResto(s)) ? `<button type="button" class="ch-chip ch-sub${scFilter.kosher ? " on" : ""}" data-scf="kosher" aria-pressed="${scFilter.kosher}">${KOSHER_STAR}${UI.esc(t("kosher"))}</button>` : "";
  // (patron 22/11) : « Restaurant » seul dans la rangée ; une fois choisi, un petit « Casher » à côté pour ne garder que les casher
  $("#homeFilters").innerHTML = chip("all", none && !scFilter.kosher, t("scAll")) + chip("open", scFilter.open, t("scOpenF"))
    + kinds.map(k => chip("k:" + k, scFilter.kind === k, (t("shKinds") || {})[k] || k) + (k === "restaurant" && scFilter.kind === "restaurant" ? kosherChip : "")).join("");
  const list = all.filter(s => (!scFilter.kind || s.kind === scFilter.kind) && (!scFilter.open || isOpen(s)) && (!scFilter.kosher || isKosher(s)));
  const placed = list.filter(s => rk(s) < Infinity || f.includes(s.code)), rest = list.filter(s => !placed.includes(s));
  const open = placed.filter(isOpen).concat(rest.filter(isOpen)), closed = placed.filter(s => !isOpen(s)).concat(rest.filter(s => !isOpen(s)));
  const stories = `<div class="sc-stories">${all.map(s => `<button type="button" class="sc-story${isOpen(s) ? "" : " closed"}" data-pro="${UI.esc(s.code)}">
        ${shopLogo(s, "sc-ring")}${isKosher(s) ? `<i class="k-dot" title="${UI.esc(t("kosher"))}">${KOSHER_STAR}</i>` : ""}<i class="sc-sdot ${isOpen(s) ? "on" : "off"}"></i><b>${UI.esc(UI.bi(s.name))}</b></button>`).join("")}</div>`;
  // Façon appli de livraison, dès qu'il y a de quoi : rangées « Mes favoris », « Ouverts maintenant », « Populaires »
  // (commandes du mois), « Nouveautés » (arrivés depuis 30 jours), puis tous ; sinon une seule rangée
  const row = (title, items, sub) => (items.length ? `<h4 class="sc-row-h"><span>${UI.esc(title)}</span>${sub ? `<small>${UI.esc(sub)}</small>` : ""}</h4><div class="pro-row">${items.map(shopCard).join("")}</div>` : "");
  const recent = s => s.created_at && Date.now() - new Date(s.created_at) < 30 * 86400000;
  let body;
  // Design épuré : une seule liste, TOUS les commerces (patron, 17/11 : même fermés, avec « Ouvre à … ») ; les ouverts d'abord
  if (D3) body = list.length ? `<div class="pro-row">${open.concat(closed).map(shopCard).join("")}</div>` : `<p class="muted small sc-empty">${UI.esc(t("scNoneF"))}</p>`;
  else if (list.length >= 4 && none) {
    // « Ouverts maintenant » : ceux qui ferment le plus tard d'abord (le soir, on voit tout de suite qui livre encore)
    const favL = list.filter(s => f.includes(s.code)), openL = list.filter(isOpen).sort((a, b) => until(b) - until(a));
    // Mis en avant par le patron (🔥 dans son panel) d'abord, puis l'automatique : les commandes des 30 derniers jours
    const pop = list.filter(s => s.featured || Number(s.orders30) > 0).sort((a, b) => (!!b.featured - !!a.featured) || (Number(b.orders30) - Number(a.orders30))).slice(0, 8);
    const fresh = list.filter(recent).sort((a, b) => new Date(b.created_at) - new Date(a.created_at)).slice(0, 8);
    // « Populaires », « Nouveautés », « Nos commerces partenaires » : le patron les allume ou les éteint
    // (Espace patron → 🏪 Commerces → 🏠 Accueil des clients) ; config.js → homeRows n'est que la valeur de départ
    const HR = Object.assign({}, CONFIG.homeRows || {}, (state.settings && state.settings.home_rows) || {});
    // Commerces choisis par le patron pour une rangée, dans son ordre ; rien de choisi = l'automatique
    const pick = (k, auto) => { const l = Array.isArray(HR[k + "_list"]) ? HR[k + "_list"] : []; const m = l.map(c => list.find(s => s.code === c)).filter(Boolean); return m.length ? m : auto; };
    // « Ouverts maintenant » : les commerces choisis par le patron passent devant, dans son ordre (s'ils sont ouverts), puis les autres ouverts
    const openPick = (Array.isArray(HR.open_list) ? HR.open_list : []).map(c => openL.find(s => s.code === c)).filter(Boolean);
    const openRow = openPick.concat(openL.filter(s => !openPick.includes(s)));
    body = row(t("rowFavs"), favL) + (HR.open === false ? "" : row(t("rowOpen"), openRow)) + (HR.popular === false ? "" : row(t("rowPop"), pick("popular", pop))) + (HR.fresh === false ? "" : row(t("rowNew"), pick("fresh", fresh))) + (HR.all === false ? "" : row(t("rowAll"), pick("all", open.concat(closed))));
  } else body = list.length ? `<div class="pro-row">${open.concat(closed).map(shopCard).join("")}</div>` : `<p class="muted small sc-empty">${UI.esc(t("scNoneF"))}</p>`;
  const html = stories + body;
  if ($("#homePro").dataset.html !== html) { $("#homePro").innerHTML = html; $("#homePro").dataset.html = html; }
  if (VIT) { renderHomePharma(); $("#homeFilters").classList.toggle("hidden", all.length < 6); }
}
$("#homeFilters").addEventListener("click", e => {
  const b = e.target.closest("[data-scf]");
  if (!b) return;
  const k = b.dataset.scf;
  if (k === "all") Object.assign(scFilter, { kind: "", open: false, kosher: false });
  else if (k === "open") Object.assign(scFilter, { kind: "", open: !scFilter.open, kosher: false });
  else if (k === "kosher") scFilter.kosher = !scFilter.kosher;
  else Object.assign(scFilter, { kind: scFilter.kind === k.slice(2) ? "" : k.slice(2), open: false, kosher: false });
  UI.track("home_filter", { f: k });
  renderShowcase();
});
// Recherche d'un plat, d'un produit ou d'un commerce : les commerces de la vitrine tout de suite, les produits
// de tous les catalogues (base) ensuite ; un produit ouvre son commerce et se met en avant dans le menu
let findTimer = null, findSeq = 0;
// Un commerce par son nom, même mal écrit (patron, 24/11 : « Smatch It » ne sortait pas Smash It) : 0 = le texte y est tel quel,
// 1 = chaque mot tapé commence un mot du nom, 2+ = fautes de frappe (1 faute dès 4 lettres, 2 dès 6, nom collé compris) ; -1 = non
// Mots que les clients tapent pour un métier (patron 25/11 : « pressing », « nettoyage », « כביסה » doivent trouver Edmar)
const SHOP_KIND_WORDS = {
  pressing: "pressing nettoyage nettoyage à sec blanchisserie laverie teinturerie repassage linge lavage vêtements costume robe tapis couette couverture מכבסה כביסה ניקוי יבש גיהוץ בגדים שטיחים שמיכות",
  pharmacie: "pharmacie médicament médicaments ordonnance בית מרקחת תרופות",
};
function shopFindScore(s, q) {
  const n = norm(q), full = `${s.name} ${(t("shKinds") || {})[s.kind] || ""} ${s.tagline || ""} ${s.tagline_he || ""} ${SHOP_KIND_WORDS[s.kind] || ""}`;
  if (norm(full).includes(n)) return 0;
  const fold = v => String(v || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’'"\-־.]/g, "");
  const lim = w => (w.length >= 6 ? 2 : w.length >= 4 ? 1 : 0);
  const names = String(s.name || "").split(/[·|]/).map(fold).filter(Boolean);
  let best = -1;
  for (const nm of names) {
    const ws = nm.split(/\s+/).filter(Boolean), qs = fold(q).split(/\s+/).filter(w => w.length >= 2);
    if (!qs.length) continue;
    // le nom collé (« smatchit » ≈ « smashit »)
    const joined = ws.join(""), dj = editDist(n, joined, lim(n));
    if (dj <= lim(n)) best = best < 0 ? 2 + dj : Math.min(best, 2 + dj);
    // mot à mot : chaque mot tapé trouve son mot dans le nom
    let tot = 0, ok = true;
    for (const w of qs) {
      let d = 99;
      for (const x of ws) { if (x.startsWith(w)) { d = 0; break; } const e = editDist(w, x.slice(0, Math.max(w.length, x.length)), lim(w)); if (e <= lim(w)) d = Math.min(d, e); }
      if (d === 99) { ok = false; break; } tot += d;
    }
    if (ok) best = best < 0 ? 1 + tot : Math.min(best, 1 + tot);
  }
  return best;
}
async function homeFind(q) {
  const box = $("#homeFindList"), n = norm(q);
  if (n.length < 2) { box.classList.add("hidden"); box.innerHTML = ""; return; }
  const seq = ++findSeq;
  // Une liste (« 2 lait, du pain, 6 œufs ») : Hoppy la comprend et la range, avec les vrais produits
  if (VIT && parseList(q).length >= 2) return vitMagic(q, box, seq);
  const sc = code => (state.showcase || []).find(x => x.code === code) || {};
  const shops = (state.showcase || []).map(s => ({ s, d: shopFindScore(s, q) })).filter(x => x.d >= 0).sort((a, b) => a.d - b.d).map(x => x.s).slice(0, 5);
  const staple = rayonHits(q, 1).length > 0;
  const render = products => {
    if (seq !== findSeq) return;
    if (VIT) return vitFindRender(q, products, shops, staple, box);
    if (staple) products = products.filter(p => !/restaurant|resto|cafe/i.test(p.kind || ""));
    const prodHtml = products.slice(0, 8).map(p => `<button type="button" data-find-pro="${UI.esc(p.code)}" data-find-item="${UI.esc(p.id)}"><span class="fi-pic">${UI.safeImg(sc(p.code).logo) ? `<img src="${UI.safeImg(sc(p.code).logo)}" alt="" />` : (UI.KIND_ICON[p.kind] || "🍽️")}</span><span class="fi-txt"><b>${UI.esc(UI.bi(p.name))}</b><small>${UI.esc(t("findAt", { shop: UI.bi(p.shop) }))}${p.category ? " · " + UI.esc(UI.bi(p.category)) : ""}</small></span><span class="fi-price" dir="ltr">${money(p.price)}</span></button>`).join("");
    const shopHtml = shops.map(s => `<button type="button" data-find-pro="${UI.esc(s.code)}"><span class="fi-pic">${UI.safeImg(s.logo) ? `<img src="${UI.safeImg(s.logo)}" alt="" />` : (UI.KIND_ICON[s.kind] || "🏪")}</span><span class="fi-txt"><b>${UI.esc(UI.bi(s.name))}</b><small>${UI.esc((t("shKinds") || {})[s.kind] || "")}${UI.shopText(s, "tagline") ? " · " + UI.esc(UI.shopText(s, "tagline")) : ""}</small></span></button>`).join("");
    // Les rayons HOP! (eau, couches, Acamol…) : le livreur va au magasin le plus proche
    const rayHtml = rayonHits(q, 4).map(({ r, i }) => `<button type="button" data-find-ray="${UI.esc(r.id)}"><span class="fi-pic">${UI.esc(i.e || "🛒")}</span><span><b>${UI.esc(phName(i))}</b><small>${UI.esc(t("acRayon", { rayon: phName(r.title) }))}</small></span></button>`).join("");
    // Accueil vitrine : en premier, « On vous l'apporte » (n'importe quoi, de n'importe quel commerce : le livreur l'achète)
    const anyHtml = VIT ? `<button type="button" class="fi-any" data-find-any><span class="fi-pic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M8.5 17h7M14 6h3l1.5 8.5M4 13h6l2 4M10 13l1-4h3"/></svg></span><span class="fi-txt"><b>${UI.esc(t("vitAny", { q: q.trim().slice(0, 60) }))}</b><small>${UI.esc(t("vitAnySub"))}</small></span><span class="fi-go" aria-hidden="true">›</span></button>` : "";
    box.innerHTML = anyHtml + (rayHtml ? `<h5>${UI.esc(t("findRayons"))}</h5>${rayHtml}` : "") + (prodHtml ? `<h5>${UI.esc(t("findProducts"))}</h5>${prodHtml}` : "") + (shopHtml ? `<h5>${UI.esc(t("findShops"))}</h5>${shopHtml}` : "")
      || `<p class="fi-none">${UI.esc(t("findNone", { q }))}</p>`;
    box.classList.remove("hidden");
  };
  // Instantané (patron, 19/11 : « comme une vraie boutique, pas qu'on voie que ça cherche ») : la réponse déjà vue
  // s'affiche tout de suite ; sinon on garde les résultats d'avant filtrés avec ce qui est tapé (jamais d'écran vide)
  const hit = findCache.get(n);
  if (hit) render(hit);
  else {
    const prev = [...findCache.keys()].filter(k => n.startsWith(k)).sort((a, b) => b.length - a.length)[0];
    const words = n.split(/\s+/).filter(Boolean);
    render(prev ? findCache.get(prev).filter(p => (h => words.every(w => h.includes(w)))(norm(`${p.name} ${p.category || ""}`))) : findLast);
  }
  let got = null;
  try { const r = await Store.productsSearch(q); if (Array.isArray(r)) { findCache.set(n, r); if (findCache.size > 60) findCache.delete(findCache.keys().next().value); findLast = r; got = r; } render(r || []); } catch (e) { /* les commerces suffisent */ }
  // Le mot cherché, une fois que le client a fini de taper (patron, 02/12 : savoir ce que les clients cherchent).
  // « find_none » = rien trouvé (ni produit, ni commerce, ni rayon) → liste « recherches sans résultat » du panneau patron.
  clearTimeout(findTrackT);
  const hits = (got ? got.length : 0) + shops.length + rayonHits(q, 1).length;
  findTrackT = setTimeout(() => { if (seq !== findSeq) return; UI.track(hits || got === null ? "find" : "find_none", { q: q.trim().slice(0, 40) }); }, 1800);
}
let findTrackT = 0;
const findCache = new Map();
let findLast = [];
$("#homeFind").addEventListener("input", e => { clearTimeout(findTimer); findTimer = setTimeout(() => homeFind(e.target.value), 140); });
// --- 🎤 Commander à la voix (patron, 12/11) -------------------------------------------------------------------------
// « Je veux un Mars et un lait », « un riz tartare chez Nini Sushi, livré à la maison » : le téléphone écrit ce qui est dit,
// l'IA (Gemini, via la base) comprend le commerce, les articles et « maison / travail ». Sans commerce : la liste de Hoppy
// (les vrais produits, photo et prix) ; avec un commerce : on l'ouvre sur le plat. L'adresse : celle dite (Maison / Travail
// enregistrée), sinon Maison par défaut s'il n'y en a pas encore, sinon on lui demande. Si l'IA ne répond pas : la recherche normale.
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
let micRec = null, micSeq = 0;
function micOff() { const b = $("#homeMic"); if (b) b.classList.remove("on"); micRec = null; }
function micStart() {
  if (!SpeechRec) return;
  if (micRec) { try { micRec.stop(); } catch (e) { /* déjà arrêté */ } return; }
  const inp = $("#homeFind"), b = $("#homeMic");
  let r;
  try { r = new SpeechRec(); } catch (e) { return toastCart(t("micNo")); }
  r.lang = I18N.lang === "he" ? "he-IL" : "fr-FR";
  r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  let said = "";
  r.onresult = e => {
    said = Array.from(e.results).map(x => x[0].transcript).join(" ").trim();
    inp.value = said;
  };
  r.onerror = e => { micOff(); if (e.error === "not-allowed" || e.error === "service-not-allowed") toastCart(t("micDenied")); };
  r.onend = () => { micOff(); if (norm(said).length >= 2) voiceOrder(said); };
  micRec = r; b.classList.add("on");
  inp.value = ""; inp.placeholder = t("micListen");
  UI.track("voice_start", {});
  try { r.start(); } catch (e) { micOff(); }
}
function micBox(html) {
  const box = $("#homeFindList");
  box.innerHTML = `<div class="mic-wait">${html}</div>`; box.classList.remove("hidden");
}
// L'adresse de livraison d'après ce qui a été dit
function voiceAddr(to) {
  const list = (Store.getAddresses && Store.getAddresses()) || [];
  const tag = to === "travail" ? "work" : "home";
  const a = list.find(x => x.tag === tag);
  if (a && (to || !addrReady("to"))) { applySavedAddr("to", a); vitRender(); return t(tag === "work" ? "micAddrWork" : "micAddrHome"); }
  if (!addrReady("to")) {
    const v = $("#vitAddr");
    if (v) setTimeout(() => { v.classList.remove("pulse-once"); void v.offsetWidth; v.classList.add("pulse-once"); setTimeout(() => v.classList.remove("pulse-once"), 1600); }, 900);
    return t(to ? "micAddrNone" : "micAddrAsk");
  }
  return "";
}
async function voiceOrder(text) {
  const seq = ++micSeq, inp = $("#homeFind");
  inp.value = text; inp.placeholder = t("findPh");
  micBox(`<img src="img/hoppy-mini.webp" alt="" width="37" height="60" /><span><b>${UI.esc(t("micThink"))}</b><small>« ${UI.esc(text.slice(0, 120))} »</small></span>`);
  UI.track("voice_said", { q: text.slice(0, 60) });
  let out = null;
  try {
    const id = await Store.iaVoice(text, I18N.lang);
    out = id ? await Store.iaVoiceRun(id) : null;
    for (let i = 0; id && !out && i < 20 && seq === micSeq; i++) {
      await new Promise(ok => setTimeout(ok, i < 4 ? 700 : 1000));
      const r = await Store.iaVoiceResult(id).catch(() => null);
      if (r && r.status === "fait") { out = r.output; break; }
      if (!r || r.status === "erreur") break;
    }
  } catch (e) { /* hors ligne, trop de demandes : la recherche normale */ }
  if (seq !== micSeq) return;
  if (!out || !Array.isArray(out.items)) { homeFind(text); return; }
  const items = out.items.filter(x => x && x.name);
  const addr = voiceAddr(out.to);
  const msg = [out.reply, addr].filter(Boolean).join(" · ");
  UI.track("voice_ok", { shop: out.shop || "", n: items.length });
  if (out.shop && (state.showcase || []).some(x => x.code === out.shop)) {
    $("#homeFindList").classList.add("hidden");
    inp.value = ""; inp.blur();
    state.findItem = null; state.findOpen = false;
    state.cgQNext = items.length === 1 ? items[0].name : "";
    state.shopDir = ""; loadShop(out.shop);
    if (msg) setTimeout(() => toastCart(msg, 4500), 500);
    return;
  }
  if (!items.length) { $("#homeFindList").classList.add("hidden"); if (msg) toastCart(msg, 4500); return; }
  // La liste de Hoppy (2 articles ou plus) ou la recherche d'un article, avec les vrais produits
  const q = items.map(x => (x.qty > 1 ? x.qty + " " : "") + x.name).join(", ");
  inp.value = q;
  homeFind(q);
  if (msg) toastCart(msg, 4500);
}
// ===== 🎤 Hoppy, l'assistant qui parle (patron, 12/11) ================================================================
// « Le but, c'est de ne plus chercher et de ne plus rien faire dans l'application quand on passe par la voix. »
// Une conversation : Hoppy parle (voix du téléphone), écoute, pose les questions qu'il faut (quelle marque, quelle taille…),
// propose ce qui va avec (un Bounty avec un Mars), puis prépare tout et ouvre la commande, prête.
// L'adresse, l'étage, le code, le prénom et le téléphone : Hoppy les demande, mais c'est le téléphone qui les comprend et les
// garde (jamais envoyés à l'IA). Français et hébreu. Aussi par écrit (le champ en bas) : on peut lui écrire ses messages.
const hv = { hist: [], basket: [], busy: false, lang: "fr", local: null, seq: 0, rec: null, idx: "", said: "" };
const HV_MIC = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 1 0-7 0v6A3.5 3.5 0 0 0 12 15zm6.5-3.5a1 1 0 1 0-2 0 4.5 4.5 0 0 1-9 0 1 1 0 1 0-2 0 6.5 6.5 0 0 0 5.5 6.4V20H8.5a1 1 0 1 0 0 2h7a1 1 0 1 0 0-2H13v-2.1a6.5 6.5 0 0 0 5.5-6.4z"/></svg>`;
const hvT = (k, v) => I18N.forLang ? I18N.forLang(hv.lang, k, v) : t(k, v);
// iPhone : le clavier couvre le bas de l'écran ; Hoppy se cale sur la partie visible (au-dessus du clavier), la case
// où l'on écrit reste toujours en vue (patron, 14/11 : « il voit pas ce qu'il écrit »)
function hvFit() {
  const el = $("#hvSheet"), vv = window.visualViewport;
  if (!el || !vv || el.classList.contains("hidden")) return;
  const kb = window.innerHeight - vv.height > 120;
  el.classList.toggle("kb", kb);
  el.style.top = kb ? vv.offsetTop + "px" : ""; el.style.height = kb ? vv.height + "px" : ""; el.style.bottom = kb ? "auto" : "";
  if (kb) { const log = $("#hvLog"); if (log) log.scrollTop = log.scrollHeight; }
}
if (window.visualViewport) { visualViewport.addEventListener("resize", hvFit); visualViewport.addEventListener("scroll", hvFit); }
function hvDom() {
  let el = $("#hvSheet");
  if (el) return el;
  el = document.createElement("div");
  el.id = "hvSheet"; el.className = "hv hidden"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true");
  el.innerHTML = `<div class="hv-box"><div class="hv-top"><img src="img/hoppy-mini.webp" alt="" width="30" height="48" /><b>Hoppy</b>
      <button type="button" class="hv-lang" data-hv-lang></button><button type="button" class="hv-x" data-hv-close aria-label="✕">✕</button></div>
    <div class="hv-log" id="hvLog" aria-live="polite"></div><div class="hv-basket hidden" id="hvBasket"></div><div class="hv-choices" id="hvChoices"></div>
    <form class="hv-bar" id="hvForm"><button type="button" class="hv-cam" data-hv-cam aria-label="📷"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 8h3l1.6-2.4h6.8L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z"/><circle cx="12" cy="13.2" r="3.4" fill="none" stroke="currentColor" stroke-width="2"/></svg></button><input id="hvPhotoIn" type="file" accept="image/*" hidden /><input id="hvText" type="text" autocomplete="off" enterkeyhint="send" /><button type="submit" class="hv-send" aria-label="➤">➤</button>
      <button type="button" class="hv-mic" data-hv-mic>${HV_MIC}</button></form></div>`;
  document.body.appendChild(el);
  el.addEventListener("click", e => {
    if (e.target.closest("[data-hv-close]")) return hvClose();
    if (hv.mini && !e.target.closest("[data-hv-mic], [data-hv-cam], form")) { hvMini(false); return; }
    if (e.target === el) return hvClose();
    if (e.target.closest("[data-hv-cam]")) { hvStopListen(); if (hv.mini) hvMini(false); return $("#hvPhotoIn").click(); }
    if (e.target.closest("[data-hv-mic]")) return hv.rec ? hvStopListen() : (hv.recorder && hv.recorder.state === "recording") ? hvRecStop() : hvListen(true);
    if (e.target.closest("[data-hv-lang]")) { hv.lang = hv.lang === "he" ? "fr" : "he"; hvLabels(); return; }
    const aa = e.target.closest("[data-hv-all]");
    if (aa) return hvAll(aa.dataset.hvAll);
    // Le panier se modifie au doigt (patron, 14/11 : « comment il annule ou rajoute ? ») : − / + / Retirer / Tout annuler
    const bq = e.target.closest("[data-hv-q]"), br = e.target.closest("[data-hv-rm]");
    if (bq || br) {
      const [i, d] = bq ? bq.dataset.hvQ.split("|").map(Number) : [Number(br.dataset.hvRm), -999], b = hv.basket[i];
      if (!b) return;
      const q = Math.max(0, Math.min(20, (b.qty || 1) + d));
      if (q) b.qty = q; else hv.basket.splice(i, 1);
      hv.hist.push({ r: "c", t: (q ? hvT("hvBkSetAi", { n: q, name: b.name }) : hvT("hvBkRmAi", { name: b.name })).slice(0, 300) });
      hvKeepSave(); hvBasketDraw(); return;
    }
    if (e.target.closest("[data-hv-clear]")) {
      hv.basket = []; hv.lastOut = null; hv.local = null; hvKeepClear(); hvBasketDraw();
      hv.hist.push({ r: "c", t: hvT("hvBkClearAi") });
      return hvSay(hvT("hvBkCleared"), []);
    }
    const al = e.target.closest("[data-hv-alt]");
    if (al) { const [i, k] = al.dataset.hvAlt.split("|").map(Number); return hvAlt(i, k); }
    const c = e.target.closest("[data-hv-choice]");
    if (c) hvUser(c.dataset.hvChoice);
  });
  $("#hvForm").addEventListener("submit", e => { e.preventDefault(); const v = $("#hvText").value.trim(); if (v) { $("#hvText").value = ""; hvUser(v); } });
  $("#hvPhotoIn").addEventListener("change", e => { const f = e.target.files && e.target.files[0]; e.target.value = ""; if (f) hvPhoto(f); });
  return el;
}
function hvLabels() {
  const el = hvDom();
  el.querySelector("[data-hv-lang]").textContent = hv.lang === "he" ? "Français" : "עברית";
  el.querySelector(".hv-top b").textContent = hv.lang === "he" ? "הופי" : "Hoppy";
  el.setAttribute("dir", hv.lang === "he" ? "rtl" : "ltr");
  $("#hvText").placeholder = hvT("hvPh");
  el.querySelector("[data-hv-mic]").setAttribute("aria-label", hvT("micBtn"));
}
function hvOpen() {
  hvDom(); hv.lang = I18N.lang === "he" ? "he" : "fr"; hvLabels();
  // Adresse, nom et téléphone déjà connus (adresse enregistrée ou dernière commande) : Hoppy ne les redemande pas
  fillKnown();
  $("#hvSheet").classList.remove("hidden"); document.body.classList.add("hv-on");
  UI.track("voice_start", {}); hvStep("open:" + (hvUseRecorder() ? "rec" : SpeechRec ? "sr" : "none"));
  // Une commande gardée (Hoppy fermé avant la fin, page rechargée) : on la retrouve, « je l'envoie ou on recommence ? »
  // (nouvelle conversation : plus aucune question en cours — téléphone, adresse… — d'une conversation d'avant)
  if (!hv.hist.length) { hv.pickDone = false; hv.afterAddr = null; hv.toldMulti = false; hv.local = null; }
  // (un panier déjà là quand Hoppy recommence : on demande « je l'envoie ou on recommence ? », jamais un vieux panier sous « Bonjour »)
  const kept = !hv.hist.length ? (hv.basket.length ? { basket: hv.basket.slice(), hist: [], last: hv.lastOut } : hvKeepGet()) : null;
  if (kept) {
    $("#hvLog").innerHTML = ""; hv.hist = kept.hist || []; hv.basket = kept.basket; hv.lastOut = kept.last || null; hvBasketDraw();
    hv.short = { [hvT("hvKeepNew")]: () => { hv.hist = []; hv.basket = []; hv.lastOut = null; hvKeepClear(); hvBasketDraw(); hvOpen(); } };
    return hvSay(hvT("hvKeepSay", { list: hvKeepList(kept) }), [hvT("hvKeepOrder"), hvT("hvKeepNew")]);
  }
  const nxt = !kept && !hv.hist.length && !hv.basket.length ? hvNextGet() : null;
  if (nxt) {
    $("#hvLog").innerHTML = "";
    hv.short = { [hvT("hvYes")]: () => hvNextGo(), [hvT("hvNo")]: () => { hvNextSet(""); hvOpen(); } };
    return hvSay(hvT("hvNextAsk", { t: nxt.t }), [hvT("hvYes"), hvT("hvNo")]);
  }
  if (!hv.hist.length) { $("#hvLog").innerHTML = "";
    // Raccourcis de départ (patron, 12/11) : mes courses chez Carrefour / BOOOM, voir le catalogue (toutes les rubriques)
    const has = c => (state.showcase || []).some(x => x.code === c);
    hv.short = {};
    if (has("HOPCARREFOUR")) hv.short[hvT("hvShopAt", { name: "Carrefour" })] = () => hvOpenTarget({ type: "shop", code: "HOPCARREFOUR" });
    if (has("HOPBOOOM")) hv.short[hvT("hvShopAt", { name: "BOOOM" })] = () => hvOpenTarget({ type: "shop", code: "HOPBOOOM" });
    hv.short[hvT("hvCatalog")] = () => { hvClose(); if (location.hash && location.hash !== "#accueil") location.hash = "#accueil"; setTimeout(() => { const k = $("#homeKinds"), bar = document.querySelector(".topbar"); if (k) window.scrollTo({ top: Math.max(0, k.getBoundingClientRect().top + window.scrollY - ((bar && bar.offsetHeight) || 0) - 12), behavior: "smooth" }); }, 250); };
    const here = hvShopNow();
    if (here) { hv.short = {}; const n = cartCount(); hvSay(n ? hvT("hvHelloShopCart", { name: here.name, n }) : hvT("hvHelloShop", { name: here.name }), n ? [hvT("hvKeepOrder")] : []); }
    else hvSay(hvT("hvHello"), [...Object.keys(hv.short), hvT("hvEx1"), hvT("hvEx2"), hvT("hvEx3")]);
    const tip = document.createElement("div"); tip.className = "hv-tip"; tip.textContent = hvT("hvPhotoTip"); $("#hvLog").appendChild(tip); }
  else hvListen();
}
// « Toucher et parler » depuis l'accueil (patron, 14/11 : « plus simple pour les iPhone, sans chercher ni appuyer sur
// envoyer ») : un seul toucher ouvre Hoppy ET lance l'écoute tout de suite ; la phrase finie, c'est envoyé tout seul
function hvOpenTalk() {
  if (!Store.iaAssist) return micStart();
  if (!hvUseRecorder()) return hvOpen();   // (Android : Hoppy écoute déjà tout seul après « Bonjour »)
  hv.quiet = true;
  try { hvOpen(); } finally { hv.quiet = false; }
  hvRecord();   // (dans le même toucher : obligatoire sur iPhone pour allumer le micro)
}
// La commande préparée avec Hoppy est gardée sur le téléphone (24 h) tant qu'elle n'est pas partie dans le panier :
// fermer Hoppy ou recharger la page ne la perd plus (patron, 12/11). Une barre « Reprendre » la remet d'un geste.
const HV_KEEP = "livraison.hoppy.keep.v1", HV_NEXT = "livraison.hoppy.next.v1";
// La commande suivante annoncée par Hoppy (« le lait chez moi, les cigarettes chez ma mère ») : gardée 24 h, proposée
// dès que la première est partie (barre sur l'accueil, et question à la réouverture de Hoppy)
function hvNextGet() { try { const n = JSON.parse(localStorage.getItem(HV_NEXT) || "null"); return n && n.t && Date.now() - n.at < 864e5 ? n : null; } catch (e) { return null; } }
function hvNextSet(txt) { try { if (txt) localStorage.setItem(HV_NEXT, JSON.stringify({ at: Date.now(), t: String(txt).slice(0, 80) })); else localStorage.removeItem(HV_NEXT); } catch (e) { /* rien */ } hvKeepBar(); }
function hvNextGo() { const n = hvNextGet(); if (!n) return; hvNextSet(""); hv.hist = []; hv.basket = []; hv.lastOut = null; hvOpen(); setTimeout(() => hvUser(hvT("hvNextSay", { t: n.t })), 350); }
function hvNextBar() {
  let bar = $("#hvNext"); const n = hvKeepGet() ? null : hvNextGet(), pill = document.querySelector(".vit-voice");
  if (!n || !pill) { if (bar) bar.remove(); return; }
  if (!bar) { bar = document.createElement("div"); bar.id = "hvNext"; bar.className = "hv-keep"; pill.after(bar);
    bar.addEventListener("click", e => { if (e.target.closest("[data-keep-x]")) return hvNextSet(""); hv.lang = I18N.lang === "he" ? "he" : "fr"; hvNextGo(); }); }
  bar.innerHTML = `<span class="hk-t"><b>➡️ ${UI.esc(t("hvNextT"))}</b><small><bdi>${UI.esc(n.t)}</bdi></small></span><button type="button" class="hk-go">${UI.esc(t("hvNextGo"))}</button><button type="button" class="hk-x" data-keep-x aria-label="✕">✕</button>`;
}
function hvKeepGet() { try { const k = JSON.parse(localStorage.getItem(HV_KEEP) || "null"); return k && Array.isArray(k.basket) && k.basket.length && Date.now() - k.at < 864e5 ? k : null; } catch (e) { return null; } }
function hvKeepSave() {
  try { if (hv.basket.length) localStorage.setItem(HV_KEEP, JSON.stringify({ at: Date.now(), basket: hv.basket, hist: hv.hist.slice(-12), last: hv.lastOut || null })); else localStorage.removeItem(HV_KEEP); } catch (e) { /* stockage plein */ }
  hvKeepBar();
}
function hvKeepClear() { try { localStorage.removeItem(HV_KEEP); } catch (e) { /* rien */ } hvKeepBar(); }
const hvKeepList = k => k.basket.map(b => `${b.qty > 1 ? b.qty + " × " : ""}${b.name}`).join(", ");
function hvKeepBar() {
  let bar = $("#hvKeep"); const k = hvKeepGet(), pill = document.querySelector(".vit-voice");
  hvNextBar();
  if (!k || !pill) { if (bar) bar.remove(); return; }
  if (bar && bar.previousElementSibling !== pill) pill.after(bar);
  if (!bar) {
    bar = document.createElement("div"); bar.id = "hvKeep"; bar.className = "hv-keep"; pill.after(bar);
    bar.addEventListener("click", e => {
      if (e.target.closest("[data-keep-x]")) { hv.basket = []; hv.hist = []; return hvKeepClear(); }
      const kk = hvKeepGet(); if (!kk) return hvKeepClear();
      hv.lang = I18N.lang === "he" ? "he" : "fr"; hv.basket = kk.basket; hv.hist = kk.hist || []; hv.lastOut = kk.last || null;
      hvDom(); hvLabels(); hv.auto = 0; hvGo(Object.assign({ service: null, from: null }, kk.last || {}, { go: true }));
    });
  }
  bar.innerHTML = `<span class="hk-t"><b>🛒 ${UI.esc(t("hvKeepT"))}</b><small><bdi>${UI.esc(hvKeepList(k))}</bdi></small></span><button type="button" class="hk-go" data-keep-go>${UI.esc(t("hvKeepGo"))}</button><button type="button" class="hk-x" data-keep-x aria-label="✕">✕</button>`;
}
function hvClose() {
  hvStopListen(); hvRecRelease(); hv.seq++; hv.mini = false; hv.pending = null; $("#hvSheet").classList.remove("mini");
  try { speechSynthesis.cancel(); } catch (e) { /* pas de voix */ }
  $("#hvSheet").classList.add("hidden"); document.body.classList.remove("hv-on");
}
// 📷 La liste de courses en photo (écrite à la main, imprimée, ou un produit) : réduite sur le téléphone, lue par l'IA,
// puis traitée comme si le client l'avait dite. La photo n'est pas gardée (patron, 12/11 : « sans passer par WhatsApp »).
function hvShrink(file) {
  return new Promise((ok, ko) => {
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => { try { const k = Math.min(1, 1280 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k); c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url); ok(c.toDataURL("image/jpeg", 0.72)); } catch (e) { ko(e); } };
    img.onerror = () => { URL.revokeObjectURL(url); ko(new Error("image")); };
    img.src = url;
  });
}
async function hvPhoto(file) {
  if (hv.busy) return;
  hvChoices([]);
  let data = "";
  try { data = await hvShrink(file); } catch (e) { data = ""; }
  if (!data) return hvSay(hvT("hvPhotoNo"), []);
  const me = document.createElement("div"); me.className = "hv-msg me hv-pic"; me.innerHTML = `<img src="${data}" alt="" />`;
  $("#hvLog").appendChild(me);
  const seq = ++hv.seq, wait = hvBubble("w"); hv.busy = true;
  UI.track("voice_photo", {});
  let list = "";
  try { const id = await Store.iaPhoto(data.split(",")[1], hv.lang); const out = id ? await Store.iaVoiceRun(id) : null; list = String((out && out.text) || "").trim(); } catch (e) { list = ""; }
  wait.remove(); hv.busy = false;
  if (seq !== hv.seq) return;
  if (list.length < 2) return hvSay(hvT("hvPhotoNo"), []);
  const msg = hvT("hvPhotoList", { list });
  hvBubble("c", "📷 " + list);
  hv.local = null; hv.hist.push({ r: "c", t: msg.slice(0, 300) });
  hvAsk(msg);
}
// (28/11) Rien compris dans l'enregistrement : Hoppy le dit dans la conversation et ouvre tout de suite le clavier,
// le client écrit sa commande au lieu de rester sans réponse
function hvEmpty() {
  hvBubble("h", hvT("hvEmptyType"));
  const mic = document.querySelector(".hv-mic, [data-hv-mic]"); if (mic) mic.classList.add("invite");
  const tx = $("#hvText"); if (tx) { tx.placeholder = hvT("hvEmptyPh"); setTimeout(() => { try { tx.focus(); } catch (e) { /* ignore */ } }, 250); }
}
function hvBubble(who, text) {
  const d = document.createElement("div");
  d.className = "hv-msg " + (who === "c" ? "me" : who === "w" ? "wait" : "hop");
  d.innerHTML = who === "w" ? "<i></i><i></i><i></i>" : UI.esc(text);
  $("#hvLog").appendChild(d);
  $("#hvLog").scrollTop = $("#hvLog").scrollHeight;
  return d;
}
function hvChoices(list) {
  $("#hvChoices").innerHTML = (list || []).map(c => `<button type="button" data-hv-choice="${UI.esc(c)}">${UI.esc(c)}</button>`).join("");
}
// Le panier de Hoppy, lisible avant de valider (patron, 12/11 : « on doit voir les prix, le total, et si c'est moins cher
// ailleurs ») : chaque article avec son magasin et son prix, les mêmes produits dans les autres magasins (un toucher
// pour changer), le total des articles et le prix de la livraison.
const hvPx = {};
const hvTok = x => String(x || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").split(/[^a-z0-9֐-׿]+/).filter(w => w.length >= 3 && !/^\d/.test(w));
async function hvPrice(b) {
  const key = (b.ref || "") + "|" + b.name;
  if (hvPx[key]) return hvPx[key];
  const ref = String(b.ref || ""), own = ref.startsWith("p:") ? { code: ref.split(":")[1], id: ref.split(":").slice(2).join(":") } : null;
  const info = { price: null, lo: null, hi: null, shop: "", alts: [] };
  // (rayons : prix indicatif de l'option choisie ; tabac : prix approximatif, règle du patron du 05/11 « ≈ 40 ₪ le paquet »)
  if (ref.startsWith("r:")) { try { const [, rid, rest] = ref.split(":"), id = String(rest || "").split("|")[0], r = Rayons.byId(rid), it = r && Rayons.items(r).find(x => x.id === id);
    let e = null; try { e = r && r.items ? rayonEntry(r, ref.slice(2)) : null; } catch (e2) { e = null; }
    const pp = (e && (e.p || e.pb)) || (it && (it.p || it.pb));
    if (pp) { const a = Array.isArray(pp) ? pp : [pp, pp]; info.lo = Number(a[0]) || null; info.hi = Number(a[1] != null ? a[1] : a[0]) || null; } } catch (e) { /* pas de prix indicatif */ } }
  let list = [];
  try { list = (await Store.productsSearch(b.name)) || []; } catch (e) { list = []; }
  const me = own && list.find(x => x.id === own.id);
  if (me) { info.price = Number(me.price); info.shop = String(UI.bi(me.shop || "")).split(" · ")[0]; }
  else if (own) { const sc = (state.showcase || []).find(x => x.code === own.code); info.shop = sc ? String(UI.bi(sc.name)).split(" · ")[0] : ""; }
  // Le même produit ailleurs : assez de mots en commun, un seul par magasin (le moins cher), 3 magasins au plus
  const want = hvTok(b.name), resto = me && /restaurant|resto|cafe/i.test(me.kind || "");
  const by = {};
  list.forEach(x => { if (own && x.code === own.code) return; if (!resto && /restaurant|resto|cafe/i.test(x.kind || "")) return; if (!(Number(x.price) > 0)) return;
    const have = hvTok(UI.bi(x.name)).concat(hvTok(x.name)), hit = want.filter(w => have.some(h => h === w || h.startsWith(w) || w.startsWith(h))).length;
    if (!want.length || hit / want.length < 0.6) return;
    if (!by[x.code] || Number(x.price) < by[x.code].price) by[x.code] = { ref: `p:${x.code}:${x.id}`, name: String(UI.bi(x.name)).slice(0, 80), price: Number(x.price), shop: String(UI.bi(x.shop || x.code)).split(" · ")[0] }; });
  info.alts = Object.values(by).sort((a, c) => a.price - c.price).slice(0, 3);
  return (hvPx[key] = info);
}
function hvBasketDraw() {
  const box = $("#hvBasket");
  box.classList.toggle("hidden", !hv.basket.length);
  if (!hv.basket.length) { box.innerHTML = ""; return; }
  const seq = (hv.bkSeq = (hv.bkSeq || 0) + 1), items = hv.basket.slice();
  const paint = infos => {
    let sum = 0, unknown = 0;
    const rows = items.map((b, i) => { const f = infos[i] || {}, q = b.qty || 1;
      let price = "";
      if (f.price != null) { sum += f.price * q; price = money(f.price * q); }
      else if (f.lo != null) { sum += f.lo * q; unknown++; price = "≈ " + money(f.lo * q); }
      else { unknown++; price = hvT("hvBkStore"); }
      const alts = (f.alts || []).map((a, k) => { const d = f.price != null ? a.price - f.price : 0;
        return `<button type="button" data-hv-alt="${i}|${k}"><bdi>${UI.esc(a.shop)}</bdi> <b>${UI.esc(money(a.price))}</b>${d < -0.004 ? ` <em>${UI.esc(hvT("hvBkCheaper"))}</em>` : ""}</button>`; }).join("");
      return `<div class="hb-row"><span class="hb-n"><b><bdi>${UI.esc(b.name)}</bdi></b>${f.shop ? `<small><bdi>${UI.esc(f.shop)}</bdi></small>` : ""}</span><span class="hb-p">${UI.esc(price)}</span></div>
        <div class="hb-qty"><button type="button" data-hv-q="${i}|-1" aria-label="−">−</button><b>${q}</b><button type="button" data-hv-q="${i}|1" aria-label="+">+</button><button type="button" class="hb-rm" data-hv-rm="${i}">${UI.esc(hvT("hvBkRemove"))}</button></div>${alts ? `<div class="hb-alts"><i>${UI.esc(hvT("hvBkAlso"))}</i>${alts}</div>` : ""}`; }).join("");
    // Tout le panier dans un autre magasin (« finalement je veux tout chez Victory ») : son total, un toucher pour basculer
    const codeOf = r => (String(r || "").startsWith("p:") ? String(r).split(":")[1] : ""), per = {};
    let priced = 0, cur = 0, curOk = true;
    items.forEach((b, i) => { const f = infos[i] || {}, q = b.qty || 1, mine = codeOf(b.ref);
      if (f.price == null && !(f.alts || []).length) return;
      priced++;
      if (f.price != null) cur += f.price * q; else curOk = false;
      const seen = {};
      if (mine && f.price != null) seen[mine] = { p: f.price * q, shop: f.shop };
      (f.alts || []).forEach(a => { const c = codeOf(a.ref); if (c && !seen[c]) seen[c] = { p: a.price * q, shop: a.shop }; });
      Object.entries(seen).forEach(([c, v]) => { per[c] = per[c] || { n: 0, sum: 0, shop: v.shop, same: 0 }; per[c].n++; per[c].sum += v.p; if (c === mine) per[c].same++; }); });
    const all = Object.entries(per).filter(([, v]) => priced >= 1 && v.n === priced && v.same < priced).sort((a, c) => a[1].sum - c[1].sum).slice(0, 3)
      .map(([c, v]) => `<button type="button" data-hv-all="${UI.esc(c)}"><span>${UI.esc(hvT("hvBkAll", { shop: v.shop }))}</span><b>${UI.esc(money(v.sum))}</b>${curOk && v.sum < cur - 0.004 ? `<em>${UI.esc(hvT("hvBkCheaper"))}</em>` : ""}</button>`).join("");
    const base = Number(CONFIG.pricing.fixedFromHome[CONFIG.homeCity] || 25);
    box.innerHTML = `${rows}<div class="hb-total"><span>${UI.esc(hvT("hvBkTotal"))}${unknown ? ` <small>${UI.esc(hvT("hvBkMore"))}</small>` : ""}</span><b>${infos.length ? UI.esc(sum > 0 ? (unknown ? "≈ " : "") + money(sum) : hvT("hvBkStore")) : "…"}</b></div>${all ? `<div class="hb-all">${all}</div>` : ""}<div class="hb-del">🛵 ${UI.esc(hvT("hvBkDeliv", { p: money(base) }))}</div><button type="button" class="hb-clear" data-hv-clear>${UI.esc(hvT("hvBkClear"))}</button>`;
  };
  paint([]);
  Promise.all(items.map(b => hvPrice(b).catch(() => ({})))).then(infos => { if (seq === hv.bkSeq) { hv.bkInfos = infos; paint(infos); } });
}
// Tout le panier bascule dans un autre magasin : chaque article prend son équivalent là-bas
function hvAll(code) {
  const infos = hv.bkInfos || [];
  hv.basket = hv.basket.map((b, i) => { const a = ((infos[i] || {}).alts || []).find(x => String(x.ref).split(":")[1] === code); return a ? { ref: a.ref, name: a.name, qty: b.qty } : b; });
  hv.toldMulti = false; hvKeepSave(); hvBasketDraw();
  UI.track("voice_all", {});
}
// Un autre magasin choisi pour un article (moins cher, ou préféré) : la ligne change, le total se recalcule
function hvAlt(i, k) {
  const f = (hv.bkInfos || [])[i], a = f && f.alts && f.alts[k], b = hv.basket[i];
  if (!a || !b) return;
  hv.basket[i] = { ref: a.ref, name: a.name, qty: b.qty };
  hv.toldMulti = false; hvKeepSave(); hvBasketDraw();
  UI.track("voice_alt", {});
}
// Hoppy parle (voix du téléphone dans la bonne langue), puis écoute tout seul la réponse : on n'a rien à toucher
function hvSay(text, choices, after) {
  hvBubble("h", text); hvChoices(choices);
  // (ouvert par « toucher et parler » : le micro écoute déjà, Hoppy ne parle pas par-dessus)
  if (hv.quiet) return;
  const seq = hv.seq, next = () => { if (seq !== hv.seq || $("#hvSheet").classList.contains("hidden")) return; if (after) after(); else hvListen(); };
  let synth = null;
  try { synth = window.speechSynthesis; } catch (e) { synth = null; }
  if (!synth || !window.SpeechSynthesisUtterance) return next();
  try {
    synth.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/HOP!/g, "Hop").replace(/₪/g, hv.lang === "he" ? " שקלים" : " shekels"));
    const want = hv.lang === "he" ? /^(he|iw)/i : /^fr/i;
    const v = synth.getVoices().find(x => want.test(x.lang));
    u.lang = hv.lang === "he" ? "he-IL" : "fr-FR"; if (v) u.voice = v;
    u.rate = 1.08;
    let done = false; const fin = () => { if (!done) { done = true; next(); } };
    u.onend = fin; u.onerror = fin;
    setTimeout(fin, 1500 + text.length * 90);   // (certains téléphones n'envoient jamais la fin)
    synth.speak(u);
  } catch (e) { next(); }
}
// iPhone / iPad (patron, 14/11) : chaque écoute fait afficher « Accès au micro autorisé » par le téléphone. Hoppy n'y
// rallume donc plus le micro tout seul après chaque phrase : le bouton micro clignote, le client le touche pour parler.
const HV_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
// iPhone (et téléphone sans reconnaissance vocale) : l'appli enregistre la voix (micro ouvert une seule fois par
// session de Hoppy : la bannière « Accès au micro » n'apparaît qu'une fois), s'arrête toute seule quand on se tait,
// et l'IA écrit ce qui a été dit. Sur Android, la reconnaissance du téléphone reste (plus rapide).
const HV_REC_OK = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.MediaRecorder);
const hvUseRecorder = () => HV_REC_OK && (HV_IOS || !SpeechRec);
function hvRecStop() {
  if (hv.recorder && hv.recorder.state === "recording") {
    try { hv.recorder.requestData && hv.recorder.requestData(); } catch (e) { /* ignore */ }
    try { hv.recorder.stop(); } catch (e) { /* déjà arrêté */ }
    if (hv.recFinish) hv.recFinish();
  }
}
function hvRecRelease() {
  hvRecStop();
  if (hv.stream) { try { hv.stream.getTracks().forEach(t => t.stop()); } catch (e) { /* ignore */ } hv.stream = null; }
  if (hv.actx) { try { hv.actx.close(); } catch (e) { /* ignore */ } hv.actx = null; }
  if (hv.wctx) { try { hv.wctx.close(); } catch (e) { /* ignore */ } hv.wctx = null; }
}
// Chaque étape de la voix est signalée (sans aucun son ni donnée perso) : on voit où un téléphone bloque (patron, 14/11)
const hvStep = step => { try { UI.track("voice_mic", { page: String(step).slice(0, 40), shop_code: HV_IOS ? "IOS" : "" }); } catch (e) { /* ignore */ } };
// Micro encore utilisable ? Sur iPhone, la voix de Hoppy coupe le micro ouvert avant (piste « muette » ou terminée) :
// on en rouvre un neuf dans ce cas, sinon on garde le même (pas de nouvelle demande d'accès)
const hvStreamOk = () => { try { const tr = hv.stream && hv.stream.active && hv.stream.getAudioTracks()[0]; return !!(tr && tr.readyState === "live" && !tr.muted && tr.enabled); } catch (e) { return false; } };
async function hvRecord() {
  const mic = $("#hvSheet .hv-mic");
  if (hv.recorder && hv.recorder.state === "recording") return hvRecStop();
  if ($("#hvSheet").classList.contains("hidden")) return;
  if (hv.busy) { toastCart(hvT("hvWaitAi"), 2500); return; }
  try { speechSynthesis.cancel(); } catch (e) { /* pas de voix */ }
  hvStep("tap");
  // iPhone : l'enregistreur du téléphone (MediaRecorder) ne rend aucun son dans l'appli posée sur l'écran d'accueil
  // (vu le 14/11 : 0 octet à chaque essai) → on capte le son nous-mêmes et on fabrique un fichier WAV
  if (HV_IOS && (window.AudioContext || window.webkitAudioContext)) return hvRecordWav();
  if (!hvStreamOk()) {
    if (hv.stream) { try { hv.stream.getTracks().forEach(t => t.stop()); } catch (e) { /* ignore */ } hv.stream = null; }
    try { hv.stream = await navigator.mediaDevices.getUserMedia({ audio: HV_IOS ? true : { echoCancellation: true, noiseSuppression: true } }); }
    catch (e) { hv.stream = null; hvStep("err:gum:" + ((e && e.name) || "?")); toastCart(hvT(e && e.name === "NotAllowedError" ? "micDenied" : "micNo"), 5000); return; }
  }
  const type = ["audio/mp4", "audio/webm;codecs=opus", "audio/webm", "audio/ogg"].find(x => { try { return MediaRecorder.isTypeSupported(x); } catch (e) { return false; } }) || "";
  let rec;
  // (iPhone : aucun réglage de qualité, certains iPhone refusent alors d'enregistrer)
  try { rec = type && !HV_IOS ? new MediaRecorder(hv.stream, { mimeType: type, audioBitsPerSecond: 32000 }) : type ? new MediaRecorder(hv.stream, { mimeType: type }) : new MediaRecorder(hv.stream); }
  catch (e) { try { rec = new MediaRecorder(hv.stream); } catch (e2) { hvStep("err:new:" + ((e2 && e2.name) || "?")); toastCart(hvT("micNo"), 4000); return; } }
  const chunks = [], seq = hv.seq, t0 = Date.now();
  hv.recorder = rec; if (mic) { mic.classList.remove("invite"); mic.classList.add("on"); }
  $("#hvText").placeholder = hvT(HV_IOS ? "hvRecordingTap" : "hvRecording");
  // Fin toute seule : 1,4 s de silence après avoir parlé (12 s au plus). Sur iPhone, l'analyse du son gêne
  // l'enregistrement : on s'arrête au toucher du micro, ou au bout de 10 s.
  let raf = 0, spoke = false, quiet = 0;
  if (HV_IOS) setTimeout(() => { if (hv.recorder === rec) hvRecStop(); }, 10000);
  else try {
    hv.actx = hv.actx || new (window.AudioContext || window.webkitAudioContext)();
    if (hv.actx.state === "suspended") hv.actx.resume();
    const an = hv.actx.createAnalyser(); an.fftSize = 1024; hv.actx.createMediaStreamSource(hv.stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    const tick = () => {
      if (rec.state !== "recording") return;
      an.getByteTimeDomainData(buf);
      let peak = 0; for (let i = 0; i < buf.length; i++) peak = Math.max(peak, Math.abs(buf[i] - 128));
      const now = Date.now();
      if (peak > 14) { spoke = true; quiet = now; }
      if ((spoke && now - quiet > 1400) || now - t0 > 12000 || (!spoke && now - t0 > 7000)) return hvRecStop();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  } catch (e) { setTimeout(hvRecStop, 8000); }
  rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
  rec.onerror = e => { const n = String((e && e.error && e.error.name) || "rec"); hvStep("err:rec:" + n); toastCart(hvT("micErr", { e: n }), 5000); };
  let finished = false;
  const finish = async () => {
    if (finished) return; finished = true;
    cancelAnimationFrame(raf); hv.recorder = null; if (mic) mic.classList.remove("on"); $("#hvText").placeholder = hvT("hvPh");
    if (seq !== hv.seq) return;
    const size = chunks.reduce((a, c) => a + (c.size || 0), 0);
    if (!chunks.length || size < 700 || Date.now() - t0 < 600) { hvStep(`none:${chunks.length}:${size}:${Date.now() - t0}`); toastCart(hvT("hvRecNone"), 3500); if (mic) mic.classList.add("invite"); hvStreamDrop(); return; }
    const blob = new Blob(chunks, { type: rec.mimeType || type || "audio/mp4" });
    const b64 = await new Promise(ok => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1] || ""); r.onerror = () => ok(""); r.readAsDataURL(blob); });
    if (!b64) { hvStep("err:read"); toastCart(hvT("micErr", { e: "read" }), 5000); return; }
    hvStep(`send:${Math.round(size / 1024)}k:${String(blob.type).slice(0, 12)}`);
    const wait = hvBubble("w"); hv.busy = true;
    let text = "";
    try { const id = await Store.iaEcoute(b64, blob.type, hv.lang); const out = id ? await Store.iaVoiceRun(id) : null; text = String((out && out.text) || "").trim(); }
    catch (e) { text = ""; wait.remove(); hv.busy = false; const m = String((e && (e.message || e.status)) || "net").slice(0, 40); hvStep("err:net:" + m); toastCart(hvT("micErr", { e: m }), 6000); return; }
    wait.remove(); hv.busy = false;
    if (seq !== hv.seq) return;
    if (text.length < 2) { hvStep("empty"); hvEmpty(); hvStreamDrop(); return; }
    hvStep("ok");
    UI.track("voice_said", {});
    hvUser(text);
  };
  rec.onstop = () => setTimeout(finish, 120);   // (le dernier morceau du son arrive parfois juste après la fin)
  // Certains iPhone n'envoient jamais la fin : on s'en passe (en laissant au son le temps d'arriver)
  hv.recFinish = () => { const t1 = Date.now(); const w = () => (chunks.length || Date.now() - t1 > 6000 ? finish() : setTimeout(w, 300)); setTimeout(w, 2500); };
  try { HV_IOS ? rec.start() : rec.start(250); hvStep("rec:" + String(rec.mimeType || type || "?").slice(0, 16)); }
  catch (e) { hv.recorder = null; if (mic) mic.classList.remove("on"); hvStep("err:start:" + ((e && e.name) || "?")); toastCart(hvT("micErr", { e: "start" }), 5000); }
}
// --- Enregistrement « fait maison » (iPhone) : le son brut du micro, réduit à 16 kHz, mis dans un fichier WAV ---------------
async function hvRecordWav() {
  const mic = $("#hvSheet .hv-mic");
  // (le « moteur son » doit être allumé pendant le toucher, avant toute attente, sinon l'iPhone le laisse éteint)
  // Neuf à chaque toucher (vu le 14/11) : après la voix de Hoppy ou un passage hors de l'appli, l'iPhone coupe en silence
  // le moteur son et le micro d'avant (0 seconde captée) → on rallume tout à chaque fois
  hvWavReset();
  let ctx;
  try { ctx = hv.wctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { hvStep("err:ctx"); toastCart(hvT("micNo"), 4000); return; }
  const resumed = ctx.state !== "running" && ctx.resume ? ctx.resume().catch(() => {}) : null;
  {
    try { hv.stream = await navigator.mediaDevices.getUserMedia({ audio: true }); }
    catch (e) { hv.stream = null; hvStep("err:gum:" + ((e && e.name) || "?")); toastCart(hvT(e && e.name === "NotAllowedError" ? "micDenied" : "micNo"), 5000); return; }
  }
  if (resumed) await resumed;
  if (ctx.state !== "running") { try { await ctx.resume(); } catch (e) { /* ignore */ } }
  let src, proc;
  try { src = ctx.createMediaStreamSource(hv.stream); proc = ctx.createScriptProcessor(4096, 1, 1); }
  catch (e) { hvStep("err:wav:" + ((e && e.name) || "?")); toastCart(hvT("micNo"), 4000); return; }
  const bufs = [], seq = hv.seq, t0 = Date.now(), rate = ctx.sampleRate;
  let peak = 0, spoke = false, quiet = t0, stopped = false;
  const rec = { state: "recording", mimeType: "audio/wav", requestData() {}, stop() { if (!stopped) { stopped = true; rec.state = "inactive"; setTimeout(finish, 60); } } };
  proc.onaudioprocess = e => {
    if (stopped) return;
    const d = e.inputBuffer.getChannelData(0); bufs.push(new Float32Array(d));
    let m = 0; for (let i = 0; i < d.length; i += 4) { const v = Math.abs(d[i]); if (v > m) m = v; }
    if (m > peak) peak = m;
    const now = Date.now();
    if (m > 0.05) { spoke = true; quiet = now; }
    // fin toute seule : 1,4 s de silence après avoir parlé, 12 s au plus
    if ((spoke && now - quiet > 1400) || now - t0 > 12000) rec.stop();
  };
  src.connect(proc); proc.connect(ctx.destination);
  hv.recorder = rec; hv.recFinish = null;
  // (aucun son reçu au bout de 1,5 s : le téléphone a bloqué le micro → on arrête, le prochain toucher repart de zéro)
  setTimeout(() => { if (!stopped && !bufs.length) { hvStep("err:noframes:" + ctx.state); rec.stop(); } }, 1500);
  if (mic) { mic.classList.remove("invite"); mic.classList.add("on"); }
  $("#hvText").placeholder = hvT("hvRecording");
  hvStep("wav:" + rate);
  const finish = async () => {
    try { src.disconnect(); proc.disconnect(); } catch (e) { /* ignore */ }
    proc.onaudioprocess = null;
    hv.recorder = null; if (mic) mic.classList.remove("on"); $("#hvText").placeholder = hvT("hvPh");
    if (seq !== hv.seq) return;
    const n = bufs.reduce((a, b) => a + b.length, 0), secs = n / rate;
    hvStep(`wavend:${secs.toFixed(1)}s:${Math.round(peak * 100)}`);
    if (secs < 0.5 || peak < 0.01) { toastCart(hvT(bufs.length ? "hvRecNone" : "hvMicAgain"), 3500); if (mic) mic.classList.add("invite"); hvWavReset(); return; }
    hvWavReset();
    const b64 = hvWav(bufs, n, rate);
    hvStep(`send:${Math.round(b64.length * 0.75 / 1024)}k:audio/wav`);
    const wait = hvBubble("w"); hv.busy = true;
    let text = "";
    try { const id = await Store.iaEcoute(b64, "audio/wav", hv.lang); const out = id ? await Store.iaVoiceRun(id) : null; text = String((out && out.text) || "").trim(); }
    catch (e) { wait.remove(); hv.busy = false; const m = String((e && (e.message || e.status)) || "net").slice(0, 40); hvStep("err:net:" + m); toastCart(hvT("micErr", { e: m }), 6000); return; }
    wait.remove(); hv.busy = false;
    if (seq !== hv.seq) return;
    if (text.length < 2) { hvStep("empty"); hvEmpty(); return; }
    hvStep("ok");
    UI.track("voice_said", {});
    hvUser(text);
  };
}
// Micro et moteur son éteints (le micro de l'iPhone ne reste pas allumé entre deux phrases)
function hvWavReset() {
  hvStreamDrop();
  if (hv.wctx) { try { hv.wctx.close(); } catch (e) { /* ignore */ } hv.wctx = null; }
}
// L'appli passe en arrière-plan : on arrête l'écoute et on éteint tout (au retour, le prochain toucher rallume du neuf)
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState !== "hidden" || !HV_IOS) return;
  try { if (hv.recorder && hv.recorder.state === "recording") hvRecStop(); hvWavReset(); } catch (e) { /* ignore */ }
});
// Son brut → WAV 16 kHz mono 16 bits, en base64 (≈ 32 Ko par seconde)
function hvWav(bufs, n, rate) {
  const out = 16000, ratio = rate / out, len = Math.floor(n / ratio);
  const all = new Float32Array(n); let o = 0; bufs.forEach(b => { all.set(b, o); o += b.length; });
  const view = new DataView(new ArrayBuffer(44 + len * 2));
  const w = (p, str) => { for (let i = 0; i < str.length; i++) view.setUint8(p + i, str.charCodeAt(i)); };
  w(0, "RIFF"); view.setUint32(4, 36 + len * 2, true); w(8, "WAVE"); w(12, "fmt "); view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); view.setUint16(22, 1, true); view.setUint32(24, out, true); view.setUint32(28, out * 2, true);
  view.setUint16(32, 2, true); view.setUint16(34, 16, true); w(36, "data"); view.setUint32(40, len * 2, true);
  for (let i = 0; i < len; i++) {
    const a = Math.floor(i * ratio), b = Math.min(n, Math.floor((i + 1) * ratio));
    let sum = 0; for (let j = a; j < b; j++) sum += all[j];
    const v = Math.max(-1, Math.min(1, (sum / Math.max(1, b - a)) * 1.6));
    view.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7FFF, true);
  }
  const bytes = new Uint8Array(view.buffer); let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
// Rien d'enregistré : la prochaine fois, micro neuf (celui-ci a pu être coupé par le téléphone)
function hvStreamDrop() { if (hv.stream) { try { hv.stream.getTracks().forEach(t => t.stop()); } catch (e) { /* ignore */ } hv.stream = null; } }
function hvListen(manual) {
  const mic = $("#hvSheet .hv-mic");
  if (hvUseRecorder()) {
    if (manual === true) return hvRecord();
    if (mic && !hv.busy) mic.classList.add("invite");
    return;
  }
  if (!SpeechRec || hv.busy || hv.rec || $("#hvSheet").classList.contains("hidden")) return;
  if (HV_IOS && manual !== true) { if (mic) mic.classList.add("invite"); return; }
  if (mic) mic.classList.remove("invite");
  let r;
  try { r = new SpeechRec(); } catch (e) { return; }
  r.lang = hv.lang === "he" ? "he-IL" : "fr-FR"; r.interimResults = true; r.continuous = false;
  hv.said = "";
  r.onresult = e => { hv.said = Array.from(e.results).map(x => x[0].transcript).join(" ").trim(); $("#hvText").value = hv.said; };
  r.onerror = e => { if (e.error === "not-allowed" || e.error === "service-not-allowed") toastCart(hvT("micDenied"), 4000); };
  r.onend = () => { hv.rec = null; $("#hvSheet .hv-mic").classList.remove("on"); const v = hv.said; hv.said = "";
    if (norm(v).length >= 1) { $("#hvText").value = ""; hv.idle = 0; hvUser(v); }
    else if (hv.mini && (hv.idle = (hv.idle || 0) + 1) < 4) setTimeout(hvListen, 300); };
  hv.rec = r; $("#hvSheet .hv-mic").classList.add("on");
  try { r.start(); } catch (e) { hv.rec = null; $("#hvSheet .hv-mic").classList.remove("on"); }
}
function hvStopListen() { if (hv.rec) { try { hv.rec.stop(); } catch (e) { /* déjà arrêté */ } } }
// Ce que l'appli sait déjà (sans aucune donnée personnelle) et les rayons « Courses HOP! » (noms, prix indicatifs, options)
// Le magasin où le client se trouve (sa page est ouverte) : Hoppy y fait les courses avec lui (patron, 12/11)
const hvShopNow = () => { try { return state.shop && state.catalog && !state.shop.demo && $("#catalogBox") && $("#catalogBox").getClientRects().length ? { code: state.shop.code, name: String(UI.bi(state.shop.name)).slice(0, 40) } : null; } catch (e) { return null; } };
document.addEventListener("click", e => { const m = e.target.closest && e.target.closest("[data-cg-mic]"); if (m) { e.preventDefault(); e.stopPropagation(); if (Store.iaAssist) hvOpenTalk(); } }, true);
function hvCtx() {
  const list = (Store.getAddresses && Store.getAddresses()) || [];
  return { addr: { to: addrReady("to"), home: list.some(a => a.tag === "home"), work: list.some(a => a.tag === "work") },
    contact: { name: !!val("contact_name").trim(), phone: phoneOk(val("contact_phone")) },
    closed: (state.showcase || []).filter(x => { const st = shopState(x); return st && !st.open; }).map(x => x.code).slice(0, 60),
    // Commande en cours (« où est ma commande ? ») et dernière commande (« comme la dernière fois ») : état et articles
    // seulement, jamais d'adresse ni de nom
    orders: (Array.isArray(state.mine) ? state.mine : []).filter(o => ["nouvelle", "confirmee", "recuperee"].includes(o.status)).slice(0, 3)
      .map(o => ({ etat: I18N.forLang(hv.lang, "st_" + o.status), chez: o.shop_name ? String(UI.bi(o.shop_name)).slice(0, 40) : "" })),
    last: (() => { try { const g = reorderList().find(x => x.last) || reorderList()[0]; if (!g) return null;
      return { chez: g.o.shop_name ? String(UI.bi(g.o.shop_name)).slice(0, 40) : "", quoi: g.items.length ? String(g.o.shop_order || "").split("\n").filter(l => l && !/^💬/.test(l)).slice(0, 5).map(l => String(UI.bi(l)).slice(0, 50)) : [I18N.forLang(hv.lang, "svc_" + g.o.service) || ""] }; } catch (e) { return null; } })(),
    deja: (() => { try { const here = state.shop ? ` (${String(shopShortName()).slice(0, 24)})` : "";
      return cartLines().map(l => `${l.qty} × ${String(UI.bi(l.p.name)).slice(0, 40)}${here}`)
        .concat((state.extras || []).filter(Boolean).map(x => `${x.q || 1} × ${String(x.n).slice(0, 40)} (au plus près)`))
        .concat(rayLines().map(l => `${l.q} × ${String(phName(l.it)).slice(0, 40)} (Courses HOP!)`))
        .concat(multiList().flatMap(m => (m.lines || []).map(x => `${x.q} × ${String(x.n).slice(0, 40)} (${String(m.short || m.name).slice(0, 24)})`))).slice(0, 24); } catch (e) { return []; } })(),
    // (dans un magasin : Hoppy cherche d'abord chez lui)
    inShop: hvShopNow(),
    basket: hv.basket.map(b => `${b.qty} × ${b.name}${b.ref ? " (" + b.ref + ")" : ""}`) };
}
function hvIndex() {
  if (hv.idx || !window.Rayons) return hv.idx;
  let s = "";
  Rayons.ALL.forEach(r => { s += `## ${r.id} | rubriques : ${(r.cats || []).map(c => `${c.id}=${c.fr}`).join(", ")}\n`; Rayons.items(r).forEach(i => { const pr = i.p || i.pb;
    s += `r:${r.id}:${i.id} | ${i.fr}${i.he ? " / " + i.he : ""} | ${pr ? [].concat(pr).join("-") : ""}${i.opt ? " | " + i.opt.map((o, k) => `${k} ${o.fr || o}`).join(" / ") : ""}\n`; }); });
  return (hv.idx = s.slice(0, 26000));
}
// Bouton « Valider ma commande » du chat : Hoppy s'ouvre et reprend la demande du client, jusqu'à la vraie commande
window.HopVoice = text => {
  text = String(text || "").trim().slice(0, 400);
  if (!window.Store || !Store.iaAssist) return;
  hvOpen();
  if (text) setTimeout(() => hvUser(text), 700);
};
const HV_CLEAR = /^\s*(?:non[ ,]+)?(?:j['’ ]?\s*)?(?:efface[rz]?|vide[rz]?|annule[rz]?|supprime[rz]?|enl[eè]ve[rz]?|retire[rz]?)\s+(?:moi\s+)?(?:tout|le panier|mon panier|tout le panier|la commande|ma commande|toute la commande)\s*[.!]*\s*$|^\s*(?:efface|annule|j['’]annule|recommence|on recommence|laisse tomber)\s*[.!]*\s*$|^\s*(?:תמחק|מחק|תבטל|בטל|תרוקן|רוקן)\s+(?:הכול|הכל|את הסל|את ההזמנה)\s*[.!]*\s*$/i;
async function hvUser(text) {
  text = String(text || "").trim();
  if (!text || hv.busy) return;
  hvStopListen(); hvChoices([]);
  if (hv.short && hv.short[text]) { hvBubble("c", text); UI.track("voice_short", {}); return hv.short[text](); }
  // « Efface tout », « vide le panier », « j'annule » : fait tout de suite par l'appli, sans attendre l'IA (patron, 15/11)
  if (!hv.mini && hv.basket.length && HV_CLEAR.test(text)) {
    hvBubble("c", text);
    hv.basket = []; hv.lastOut = null; hv.local = null; hvKeepClear(); hvBasketDraw();
    hv.hist.push({ r: "c", t: hvT("hvBkClearAi") });
    UI.track("voice_clear", {});
    return hvSay(hvT("hvBkCleared"), []);
  }
  // Hoppy en petit, sur un vrai écran (fiche d'un plat, rayon, panier) : ce qui est dit touche le bon bouton
  if (hv.mini) {
    hv.auto = 0;
    if (hvVoiceClick(text)) { hvMiniLine("✓ " + text); return setTimeout(hvGuide, 900); }
    // Pas compris pendant les dernières étapes : Hoppy redit quoi dire (il ne lâche pas le client)
    const inCheckout = ["#checkModal", "#cartSheet"].some(q => $(q) && !$(q).classList.contains("hidden")) || (!$("#commander").classList.contains("hidden") && $("#wizTitle") && $("#wizTitle").getClientRects().length && !$("#pharmaBox .ph-list") );
    if (inCheckout && norm(text).split(" ").length <= 5) return hvGuide(hvT("hvNotGot"));
    hvMini(false);
  }
  // Dans un magasin, panier déjà rempli à la main : « commander », « c'est tout » → le panier s'ouvre, Hoppy guide la fin
  if (!hv.local && !hv.basket.length && hvShopNow() && cartCount() && /^(commander|commande|c'est tout|c'est bon|je commande|valider|להזמין|זה הכול|זה הכל|סיימתי)\b/i.test(text.trim())) {
    hvBubble("c", text); hvMini(true); hvMiniLine(hvT("hvMiniCart")); openCart(); hv.auto = 8; return setTimeout(hvGuide, 900);
  }
  hvBubble("c", text);
  if (hv.local && hv.local.kind === "signup") return hvSignup(text);
  // « Suivre ma course », « où est ma commande ? » : le suivi s'ouvre tout de suite quand une commande est en cours
  // « Fais voir ce qu'il y a chez Carrefour », « montre-moi les laits chez Carrefour », « תראה לי חלב ברמי לוי » : le catalogue
  // du magasin s'ouvre tout de suite, directement sur ces produits (patron, 17/11)
  const show = !hv.local && hvShowShop(text);
  if (show) { UI.track("voice_show_shop", { shop_code: show.code }); return hvSay(hvT(show.q ? "hvShowQ" : "hvShowShop", { name: show.name, q: show.q }), [], () => hvOpenTarget({ type: "shop", code: show.code, q: show.q })); }
  if (!hv.local && HV_TRACK.test(text) && ((state.mine || []).some(x => ["nouvelle", "confirmee", "recuperee"].includes(x.status)) || ($("#doneTrack") && $("#doneTrack").getClientRects().length))) {
    return hvSay(hvT("hvTrackGo"), [], () => hvTrack());
  }
  // « Je m'appelle Avraham Belaïch, j'habite au 13 rue Rémez, 3e étage, porte 33, code 1010-20 dièse » : tout est rempli
  // ici, sur le téléphone ; l'IA ne reçoit que le reste de la phrase (jamais le nom, l'adresse ni le téléphone)
  // (pendant qu'il donne l'adresse où RÉCUPÉRER un objet : ce n'est pas son adresse à lui, on ne l'enregistre pas comme telle)
  let relNote = "";
  if (!hv.local) {
    const rel = hvAddrFor(text);
    if (rel && rel.a) { applySavedAddr("to", rel.a); vitRender(); hv.addrJust = true; hv.addrFor = null; relNote = " " + hvT("hvAddrSavedAi"); }
    else if (rel && rel.name) hv.addrFor = rel.name;
  }
  const ex = hv.local && hv.local.kind === "pickup" ? { any: false } : relNote ? { any: false } : hvExtract(text);
  if (ex.any) {
    const note = await hvApplyExtract(ex);
    // (Hoppy demandait le prénom ou le téléphone et le client vient de le donner : on avance, jamais de silence)
    if (hv.local && hv.local.kind === "contact") {
      const nm = !!val("contact_name").trim(), ph = phoneOk(val("contact_phone"));
      if (nm && ph) { hv.local = null; return hvContactDone(); }
      hv.local.step = nm ? "phone" : "name";
      return hvSay(hvT(nm ? "hvAskPhone" : "hvAskName", { name: val("contact_name") }), []);
    }
    if (hv.local) return;   // il manque un détail de l'adresse : le téléphone le demande
    // (objet à récupérer : l'adresse de livraison vient d'être complétée, la commande s'ouvre sans repasser par l'IA)
    if (hv.afterAddr && addrReady("to")) { const o = hv.afterAddr; hv.afterAddr = null; hv.auto = 8; return hvGo(o); }
    const FILL = new Set("j'habite habite au à a le la les mon ma mes et mais c'est est téléphone telephone numéro portable bonjour salut alors voilà je suis אני גר גרה הטלפון טלפון שלי הוא היא זה ו שלום".split(" "));
    const rest = ex.rest.replace(/[\s,.;:!?-]+/g, " ").trim().split(" ").filter(w => !FILL.has(w.toLowerCase())).join(" ");
    const msg = (norm(rest).length >= 3 ? rest + " " : "") + note;
    hv.hist.push({ r: "c", t: msg.slice(0, 300) });
    return hvAsk(msg);
  }
  if (hv.local) return hvLocal(text);
  hv.hist.push({ r: "c", t: (text + relNote).slice(0, 300) });
  hvAsk(text + relNote);
}
// Ce que le client dit de lui (prénom, téléphone, adresse, étage, porte, code), en français ou en hébreu
function hvExtract(text) {
  let t = " " + String(text) + " ";
  const got = {};
  const take = (re, key, fn) => { const m = re.exec(t); if (!m) return; const v = fn ? fn(m) : m[1].trim(); if (v) { got[key] = v; t = t.replace(m[0], " "); } };
  const W = "A-Za-zÀ-ÿ\\u0590-\\u05FF'’\\-";
  take(new RegExp(`(?:je m'appelle|je m’appelle|mon nom (?:c'est|est)|moi c'est|קוראים לי|שמי|השם שלי(?: הוא)?)\\s+([${W}]+(?:\\s+[${W}]+)?)`, "i"), "name");
  take(/(?:\+?972[\s.-]?|0)(5\d(?:[\s.-]?\d){7})/, "phone", m => "0" + m[1].replace(/\D/g, ""));
  take(/(?:le\s+)?(?:code(?:\s+(?:d'entrée|en bas|de l'immeuble|de la porte|porte))?(?:\s+(?:c'est|est))?|קוד(?:\s+(?:כניסה|בכניסה|למטה))?(?:\s+(?:הוא|זה))?)\s*:?\s*((?:\d[\d\s.\-]*|[#*]\s*)+(?:\s*(?:dièse|diese|diez|étoile|סולמית|כוכבית))?)/i, "code",
    m => m[1].replace(/dièse|diese|diez|סולמית/gi, "#").replace(/étoile|כוכבית/gi, "*").replace(/[\s.\-]/g, ""));
  if (/pas de code|sans code|אין קוד|בלי קוד/i.test(t)) { got.code = t2nocode(); t = t.replace(/pas de code|sans code|אין קוד|בלי קוד/i, " "); }
  take(/(?:au\s+|à\s+l[ae]\s+)?(\d{1,2})\s*(?:e|è|ème|eme|er|ère|ere)?\s+étage|קומה\s*(\d{1,2})|rez[- ]de[- ]chaussée|קומת קרקע/i, "floor", m => m[1] || m[2] || "0");
  take(/(?:porte|appartement|appart|apt|דירה|דלת)\s*(?:n°|numéro|מספר)?\s*(\d{1,4})/i, "apt", m => m[1]);
  take(new RegExp(`(?:j'habite|j’habite|habite|je vis|livrez(?:-moi)?|livrer|adresse(?:\\s+c'est)?|גר(?:ה)?|כתובת(?:\\s+שלי)?)\\s*(?:au|à|a|ב)?\\s*(\\d{1,4}[א-תa-z]?)\\s*,?\\s*(?:rue|avenue|av\\.?|bd|boulevard|chemin|place|allée|impasse)?\\s*(?:de la |de l'|du |des |de )?([${W}]+(?:\\s+[${W}]+){0,2}?)(?=\\s*[,.]|\\s+(?:au|à|et|ו|קומה|דירה|porte|appartement|code|קוד|\\d)|\\s*$)`, "i"), "addr", m => ({ number: m[1], street: m[2].trim() }));
  if (!got.addr) take(new RegExp(`(?:rue|avenue|boulevard|bd|רחוב|ברחוב|רח')\\s+([${W}]+(?:\\s+[${W}]+){0,2}?)\\s+(\\d{1,4}[א-תa-z]?)\\b`, "i"), "addr", m => ({ street: m[1].trim(), number: m[2] }));
  if (!got.addr) take(new RegExp(`(?:au|à)\\s+(\\d{1,4})\\s*,?\\s*(?:rue|avenue|bd|boulevard|chemin|place|allée)\\s+(?:de la |du |des |de )?([${W}]+(?:\\s+[${W}]+){0,2}?)(?=\\s*[,.]|\\s+(?:au|à|et|\\d)|\\s*$)`, "i"), "addr", m => ({ number: m[1], street: m[2].trim() }));
  got.any = !!(got.name || got.phone || got.addr || ((got.floor || got.apt || got.code) && (hv.local || got.addr)));
  got.rest = t.replace(/\b(?:et|ו)\s*$/i, "").trim();
  return got;
}
function t2nocode() { return t("noCodeVal"); }
async function hvApplyExtract(ex) {
  const done = [];
  if (ex.name) { const nm = ex.name.replace(/\s+(?:et|j'habite)$/i, ""); form.contact_name.value = nm.split(/\s+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ").slice(0, 40); form.contact_name.dispatchEvent(new Event("input", { bubbles: true })); done.push("name"); }
  if (ex.phone && /^05\d{8}$/.test(ex.phone)) { form.contact_phone.value = ex.phone; form.contact_phone.dispatchEvent(new Event("input", { bubbles: true })); done.push("phone"); }
  if (done.length) { try { Store.saveProfile(Object.assign({}, Store.getProfile(), { contact_name: val("contact_name").trim(), contact_phone: val("contact_phone").trim() })); } catch (e) { /* gardé dans le formulaire */ } saveDraft(); }
  // L'adresse : la rue est cherchée sur la carte ; il manque l'étage, la porte ou le code → le téléphone les demande
  const L0 = hv.local && hv.local.kind === "address" ? hv.local : null;
  if (ex.addr || L0) {
    const L = L0 || { kind: "address", step: "street", a: {}, tries: 0 };
    if (ex.floor) { L.a.floor = ex.floor; L.a.kind = "appartement"; }
    if (ex.apt) { L.a.apt = ex.apt; L.a.kind = "appartement"; }
    if (ex.code) L.a.code = ex.code;
    if (ex.addr) {
      const hit = await hvFindStreet(ex.addr.street, ex.addr.number);
      if (!hit) { hv.local = Object.assign(L, { step: "street" }); hvSay(hvT("hvAddrAgain"), []); return ""; }
      Object.assign(L.a, hit);
    }
    if (L.a.street) {
      const miss = !L.a.number ? "number" : L.a.kind !== "maison" && L.a.floor == null ? "floor" : L.a.kind === "appartement" && !L.a.apt ? "apt" : L.a.code == null ? "code" : "";
      if (miss) { hv.local = Object.assign(L, { step: miss }); hvSay(miss === "floor" ? hvT("hvAskFloor", { street: `${L.a.street} ${L.a.number}` }) : hvT(miss === "number" ? "hvAskNumber" : miss === "apt" ? "hvAskApt" : "hvAskCode"), miss === "code" ? [hvT("hvNoCode")] : miss === "floor" ? [hvT("hvHouse"), "0", "1", "2", "3"] : []); return ""; }
      hvSaveAddr(L.a); hv.local = null; done.push("addr");
    }
  }
  return done.length ? hvT("hvSavedAi") : "";
}
async function hvFindStreet(street, num) {
  const city = cityLabel(form.to_city.value || CONFIG.homeCity);
  let list = [];
  try { list = await Places.search(`${street} ${num || ""} ${city}`.replace(/\s+/g, " ").trim(), hv.lang); } catch (e) { list = []; }
  const hit = list.find(x => x.streetName && !x.brand && x.lat != null);
  if (!hit) return null;
  const cityId = (hit.city && Places.matchCity(hit.city)) || form.to_city.value || CONFIG.homeCity;
  return { street: hit.streetName, number: num || hit.housenumber || "", lat: hit.lat, lon: hit.lon, cityId, city: cityId, exact: !!(num && hit.housenumber === num) };
}
// « Livre chez ma mère », « chez maman », « לאמא », « chez Sarah » : l'adresse enregistrée sous ce nom est choisie ici,
// sur le téléphone (l'IA ne reçoit ni le nom ni l'adresse). Inconnue : l'adresse demandée sera enregistrée sous ce nom.
const HV_REL = [
  ["maman", "mere", "mama", "ima", "אמא", "אימא", "אמי"], ["papa", "pere", "aba", "abba", "אבא"],
  ["mamie", "grand-mere", "grand mere", "savta", "סבתא"], ["papi", "papy", "grand-pere", "grand pere", "saba", "סבא"],
  ["soeur", "achot", "אחות", "אחותי"], ["frere", "אחי"], ["fils", "בני", "הבן שלי"], ["fille", "בתי", "הבת שלי"],
  ["belle-mere", "belle mere", "hamot", "חמות", "חמותי"], ["copine", "copain", "chéri", "cheri", "chérie"]];
const hvFold = x => String(x || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/œ/g, "oe").replace(/[’']/g, " ");
function hvAddrFor(text) {
  const tx = " " + hvFold(text).replace(/[.,!?;:«»"]/g, " ").replace(/\s+/g, " ") + " ";
  // (seulement quand c'est un lieu : « chez / à / pour / livré… ma mère », « לאמא », « אצל אמא »)
  const lead = "(?:chez|a|au|pour|livr\\w*|apport\\w*|amene\\w*|envoi\\w*|אצל|אל|ל)";
  const said = w => { const e = hvFold(w).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(?:^|\\s)${lead}\\s*(?:ma|mon|la|le|l |ta|sa)?\\s*${e}(?=\\s|$)|(?:^|\\s)ל${e}(?=\\s|$)`).test(tx); };
  const list = (Store.getAddresses && Store.getAddresses()) || [];
  for (const a of list.filter(x => x.tag === "other" && x.name)) {
    const nm = hvFold(a.name).replace(/^(chez|ma|mon|la|le)\s+/, "").trim();
    const grp = HV_REL.find(g => g.some(w => hvFold(w) === nm || nm.split(/\s+/).includes(hvFold(w))));
    if ((nm.length >= 3 && said(nm)) || (grp && grp.some(said))) return { a };
  }
  const grp = HV_REL.find(g => g.some(said));
  if (!grp) return null;
  const w = grp.find(said), he = /[\u0590-\u05ff]/.test(w);
  const FR = ["Maman", "Papa", "Mamie", "Papi", "Ma sœur", "Mon frère", "Mon fils", "Ma fille", "Belle-maman", "Chéri(e)"];
  return { name: he ? w : FR[HV_REL.indexOf(grp)] };
}
function hvDoorAsk(out) {
  if (!addrReady("to") || (state.pick.to && state.pick.to.brand)) return false;
  const list = Store.getAddresses() || [], idx = list.findIndex(a => isSavedPick(state.pick.to, a)), a = list[idx];
  const need = a ? doorNeed(a) : null;
  if (!need) return false;
  hv.afterAddr = out;
  hv.local = { kind: "address", step: need === "kind" ? "floor" : need, a: Object.assign({}, a, { idx }), tries: 0 };
  const where = `${a.street || ""} ${a.number || ""}`.trim();
  if (hv.local.step === "floor") hvSay(hvT("hvAskFloor", { street: where }), [hvT("hvHouse"), "0", "1", "2", "3"]);
  else hvSay(hvT(need === "apt" ? "hvAskApt" : "hvAskCode"), need === "code" ? [hvT("hvNoCode")] : []);
  return true;
}
function hvSaveAddr(a0) {
  // Adresse déjà enregistrée qu'on complète (étage, porte, code) : mise à jour, elle garde son nom (Maison…)
  if (a0.idx != null && a0.idx >= 0) {
    const patch = { kind: a0.kind || null, floor: a0.kind === "maison" ? null : a0.floor || null, apt: a0.kind === "maison" ? null : a0.apt || null, code: a0.code || "" };
    try { Store.updateAddress(a0.idx, patch); } catch (e) { /* ignore */ }
    const a = (Store.getAddresses() || [])[a0.idx];
    if (a) { applySavedAddr("to", a); vitRender(); }
    return;
  }
  const list = Store.getAddresses() || [];
  // (l'adresse d'un proche : enregistrée sous son nom, jamais comme « Maison »)
  const forName = hv.addrFor; hv.addrFor = null;
  const a = Object.assign({ kind: a0.apt || a0.floor ? "appartement" : "maison" }, a0, forName ? { tag: "other", name: forName } : { tag: list.some(x => x.tag === "home") ? null : "home" });
  if (a.code == null) a.code = "";
  Store.saveAddress(a); applySavedAddr("to", a); vitRender();
}
// L'enseigne demandée dans notre répertoire : seulement si son nom correspond vraiment (pas « une autre pizzeria » à la place)
const HV_GENERIC = /^(pizza|pizzas|pizzeria|restaurant|resto|cafe|bar|sushi|burger|burgers|boulangerie|patisserie|pharmacie|chez|the|les|des|du|de|la|le|rue|avenue|netanya|פיצה|פיצריה|מסעדה|סושי|בורגר|קפה|מאפייה|רחוב|נתניה)$/;
async function hvPlaceFind(name) {
  const nz = x => String(x || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9\u0590-\u05ff]+/g, " ").trim();
  const words = nz(String(name || "").split(/,|\brue\b|\bavenue\b|רחוב/i)[0]).split(" ").filter(w => w.length >= 3 && !HV_GENERIC.test(w));
  if (!words.length) return null;
  let list = [];
  try { list = await Places.search(name, hv.lang); } catch (e) { list = []; }
  return list.find(x => x.brand && x.lat != null && words.every(w => (" " + nz(x.brand) + " ").includes(" " + w))) || null;
}
// Le départ chez une enseigne : celle du répertoire est posée telle quelle ; inconnue, le champ « départ » attend sa rue
function hvApplyFrom(name, place) {
  if (place) return setTimeout(() => { applySavedAddr("from", { brand: place.brand || name, street: place.streetName || "", number: place.housenumber || "", lat: place.lat, lon: place.lon, cityId: (place.city && Places.matchCity(place.city)) || CONFIG.homeCity, city: place.city || "" }); renderQuote(); saveDraft(); }, 500);
  hv.noGuide = true;
  setTimeout(() => {
    const f = form.elements.pickup_address, wiz = f && f.getClientRects().length, a = wiz ? ac.from : (home.ac && home.ac.from) || ac.from;
    if (wiz) f.scrollIntoView({ block: "center", behavior: "smooth" }); else goField("from");
    setTimeout(() => { if (a && a.askBrand) a.askBrand(name); }, 450);
    const m = hvT("hvFromAsk", { name }); hvMiniLine(m); hvSayMini(m);
  }, 600);
}
async function hvPlaceCard(name) {
  const p = await hvPlaceFind(name);
  hv.place = p ? { name, p } : null;
  if (!p) { Store.placeSuggest(name); return; }
  let tel = null;
  try { tel = await Places.phoneOf(p); } catch (e) { tel = null; }
  const d = document.createElement("div");
  d.className = "hv-msg hop hv-place";
  const addr = [p.streetName && `${p.streetName} ${p.housenumber || ""}`.trim(), p.city].filter(Boolean).join(", ");
  d.innerHTML = `<b>📍 <bdi>${UI.esc(p.brand)}</bdi></b>${addr ? `<small><bdi>${UI.esc(addr)}</bdi></small>` : ""}${tel ? `<a class="hv-call" href="tel:${UI.esc(String(tel).replace(/[^\d+]/g, ""))}">📞 ${UI.esc(hvT("hvCall"))} · <bdi dir="ltr">${UI.esc(tel)}</bdi></a>` : ""}`;
  $("#hvLog").appendChild(d); $("#hvLog").scrollTop = $("#hvLog").scrollHeight;
}
// Ouvrir le suivi de la commande en cours : celle qu'on vient d'envoyer, sinon la dernière en cours (liste rechargée),
// sinon « Mes courses »
const HV_SHOW = /\b(montre|montrez|montre-moi|fais[- ]voir|faites[- ]voir|fais[- ]moi voir|affiche|ouvre|ouvrez|je veux voir|je voudrais voir|on peut voir|qu'est-ce qu'il y a|qu'est-ce que (?:tu as|vous avez)|quoi comme)\b|תראה|תראי|תראו|הראה|תפתח|פתח|מה יש/i;
const HV_SHOP_ALIAS = { HOPCARREFOUR: ["carrefour", "carfour", "קרפור", "קארפור"], HOPBOOOM: ["booom", "boom", "בום"], HOPMAXSTOCK: ["max stock", "maxstock", "מקס סטוק", "מקס"], HOPRAMILEVY: ["rami levy", "ramilevi", "רמי לוי"], HOPVICTORY: ["victory", "ויקטורי"] };
function hvShowShop(text) {
  if (!HV_SHOW.test(text)) return null;
  const n = norm(text), list = state.showcase || [];
  let hit = null, said = "";
  for (const x of list) {
    const core = String(x.name || "").replace(/^HOP!\s*(chez\s*)?/i, "").trim();
    const names = (HV_SHOP_ALIAS[x.code] || []).concat(core.length >= 4 ? [core] : []);
    const w = names.find(a => n.includes(norm(a)));
    if (w) { hit = x; said = w; break; }
  }
  if (!hit) return null;
  const esc = v => v.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  let q = " " + text.toLowerCase() + " ";
  q = q.replace(new RegExp(esc(said.toLowerCase()), "i"), " ").replace(HV_SHOW, " ")
    .replace(/\b(moi|nous|ce que|ce qu'|qu'il y a|il y a|tu as|vous avez|t'as|dans|les|le|la|l'|des|du|de|d'|un|une|chez|à|au|aux|en|rayon|rayons|magasin|catalogue|svp|stp|s'il te plaît|s'il vous plaît|hop!?|comme|quoi)\b/gi, " ")
    .replace(/(^|\s)(לי|לנו|את|מה|יש|ב|של|בבקשה)(?=\s|$)/g, " ").replace(/(^|\s)ב(?=[א-ת]{2})/g, " ")
    .replace(/[?!.,;:«»"\-–]/g, " ").replace(/\s+/g, " ").trim();
  q = q.split(" ").map(w => /^[a-zà-ÿ]{4,}[sx]$/i.test(w) ? w.slice(0, -1) : w).join(" ");
  if (q.length < 2) q = "";
  return { code: hit.code, name: UI.bi(hit.name || "").replace(/^HOP!\s*chez\s*/i, "").replace(/^HOP!\s*ב/, ""), q: q.slice(0, 40) };
}
const HV_TRACK = /(suivre|suivi|o[uù] (en )?est|elle est o[uù]|arrive quand).{0,25}(commande|course|livreur|livraison)|^(suivre|suivi)\b|איפה (ההזמנה|המשלוח|השליח)|מעקב/i;
async function hvTrack() {
  const act = () => (Array.isArray(state.mine) ? state.mine : []).filter(x => ["nouvelle", "confirmee", "recuperee"].includes(x.status) && x.token)
    .sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0))[0];
  const done = $("#doneTrack"), href = done && done.getClientRects().length ? done.getAttribute("href") : "";
  if (href && href !== "#") { location.href = href; return true; }
  let o = act();
  if (!o) { try { await loadMine(); } catch (e) { /* on essaie quand même */ } o = act(); }
  if (o) { location.href = UI.trackUrl(o); return true; }
  hvClose(); location.hash = "#mes-courses";
  return false;
}
async function hvAsk(text) {
  const seq = ++hv.seq, wait = hvBubble("w");
  hv.busy = true;
  let out = null;
  try {
    const id = await Store.iaAssist({ text, lang: hv.lang, history: hv.hist.slice(-14, -1), ctx: hvCtx(), rayons: hvIndex() });
    out = id ? await Store.iaVoiceRun(id) : null;
    for (let i = 0; id && !out && i < 20 && seq === hv.seq; i++) {
      await new Promise(ok => setTimeout(ok, 800));
      const r = await Store.iaVoiceResult(id).catch(() => null);
      if (r && r.status === "fait") out = r.output;
      else if (!r || r.status === "erreur") break;
    }
  } catch (e) { out = null; }
  wait.remove(); hv.busy = false;
  if (seq !== hv.seq) return;
  if (!out || !out.say) { hvSay(hvT("hvErr"), [], () => {}); return; }
  // (la commande suivante, annoncée par Hoppy dans un choix « ➡️ … » : on la garde, on ne l'affiche pas comme réponse)
  const nx = (out.choices || []).find(c => /^\s*➡/.test(c));
  if (nx) { out.choices = out.choices.filter(c => c !== nx); hvNextSet(nx.replace(/^\s*➡\uFE0F?\s*/, "").trim()); }
  // Deux magasins dans la même commande : l'appli annonce elle-même le supplément (une fois), au vrai prix du réglage
  if (Array.isArray(out.basket) && !hv.toldMulti && new Set(out.basket.map(b => String(b.ref || "")).filter(r => r.startsWith("p:")).map(r => r.split(":")[1])).size >= 2) {
    hv.toldMulti = true;
    if (!/10\s*₪|\b10 shekels/.test(out.say)) out.say = (hvT("hvMultiNote", { fee: money(addonPrice()) }) + " " + out.say).trim();
  }
  // --- Sécurités de l'appli (patron, 15/11 : « que le panier soit vraiment géré »), quoi que réponde l'IA ---
  if (Array.isArray(out.basket)) {
    // (le nom sans quantité : jamais « 3 × 3 × Marlboro »)
    out.basket = out.basket.filter(b => b && b.name).map(b => Object.assign({}, b, { name: String(b.name).replace(/^\s*\d+\s*[×x]\s*/i, "").trim(), qty: Math.max(1, Math.min(20, Number(b.qty) || 1)) }));
    // (un article ne disparaît du panier que si le client a demandé d'enlever, de remplacer ou d'effacer)
    const removal = /enl[eè]v|retir|supprim|efface|annul|vide[rz]?\b|sans\b|pas de\b|plus de\b|plut[oô]t|à la place|remplac|chang|non pas|oublie|laisse tomber|recommenc|rien\b|הסר|תוריד|להוריד|מחק|תמחק|בטל|תבטל|בלי|במקום|תחליף|לא רוצה|עזוב|ריק/i.test(text);
    if (hv.basket.length && !removal && !out.action && !out.open) {
      const key = b => String(b.ref || b.name).toLowerCase(), have = new Set(out.basket.map(key));
      const lost = hv.basket.filter(b => !have.has(key(b)));
      if (lost.length) { out.basket = lost.concat(out.basket).slice(0, 24); UI.track("voice_keep", {}); }
    }
  }
  // (« oui » : la commande se prépare, le client la valide à l'écran ; Hoppy ne dit jamais qu'elle est partie)
  if (/commande est en route|c'est command[ée]|commande (est )?(envoy|partie)|c'est parti|ההזמנה (בדרך|נשלחה|יצאה)/i.test(out.say)) out.say = hvT("hvAdultOk");
  hv.hist.push({ r: "h", t: out.say.slice(0, 300) });
  if (Array.isArray(out.basket)) { hv.basket = out.basket; hvBasketDraw(); }
  hv.lastOut = { service: out.service || null, from: out.from || null, shop: out.shop || null, colis: out.colis || null };
  hvKeepSave();
  if (out.saved) { const a = Store.getAddresses().find(x => x.tag === (out.saved === "travail" ? "work" : "home")); if (a) { applySavedAddr("to", a); vitRender(); } }
  UI.track("voice_turn", { n: hv.basket.length, go: out.go ? 1 : 0 });
  // Restaurant / magasin hors appli : on montre ce qu'on a dans le répertoire (adresse, téléphone à appeler) pour qu'il
  // confirme ; inconnu → noté pour l'ajouter à notre base (patron, 12/11)
  if (out.from && hv.fromShown !== out.from) { hv.fromShown = out.from; hvPlaceCard(out.from); }
  // Actions directes : suivre la commande en cours, refaire la dernière, choisir l'heure
  if (out.action === "suivi") return hvSay(out.say, [], () => hvTrack());
  if (out.action === "refaire") { const l = reorderList(), i = Math.max(0, l.findIndex(x => x.last)); if (l.length) return hvSay(out.say, [], () => { state.reorder = l; hvMini(true); hvMiniLine(hvT("hvMiniHint")); reorderGo(i); }); }
  if (out.action === "heure") return hvSay(out.say, [], () => { hvMini(true); hvMiniLine(hvT("hvWhenHint")); if (!$("#accueil").classList.contains("when-open")) $("#vitWhen").click(); window.scrollTo({ top: 0, behavior: "smooth" }); });
  // « Qu'est-ce que tu as à grignoter ? », « montre-moi les pizzas » : la bonne page s'ouvre, on choisit à la voix dessus
  if (out.open && out.open.type) return hvSay(out.say, [], () => hvOpenTarget(out.open));
  if (out.go) {
    // Un objet à aller chercher ou à envoyer (une mezouza, un collier, des clés…) : le téléphone demande tout de suite
    // l'adresse de récupération, puis celle de livraison (rien de tout ça ne part à l'IA)
    if (out.service === "colis" && !out.from && !hv.pickDone && !(hv.basket || []).some(b => b.ref)) {
      hv.local = { kind: "pickup", step: "street", a: {}, tries: 0, out };
      return hvSay(hvT("hvAskPickup"), Store.getAddresses().some(x => x.tag === "home") ? [hvT("hvAtHome")] : []);
    }
    const needAge = !hv.adultOk && (hv.basket || []).some(b => { const m = /^r:([^:]+):([^|]+)/.exec(String(b.ref || "")), r = m && window.Rayons && Rayons.byId(m[1]); return !!(r && (Rayons.items(r).find(i => i.id === m[2]) || {}).adult); });
    if (needAge) { hv.local = { kind: "adult", out }; return hvSay(hvT("hvAskAdult"), [hvT("hvYes"), hvT("hvNo")]); }
    // Adresse enregistrée connue mais sans étage / porte / code (patron, 14/11) : Hoppy les demande avant d'envoyer
    if (hvDoorAsk(out)) return;
    hv.auto = 8;
    return hvSay(out.say, [], () => hvGo(out));
  }
  // (aussi quand une adresse est déjà choisie : « cette fois pas à la maison, chez ma mère »)
  // (l'adresse enregistrée du proche vient d'être choisie : on ne la redemande pas)
  const justAddr = hv.addrJust; hv.addrJust = false;
  if (out.collect === "address" && !justAddr) return hvStartLocal("address");
  if (out.collect === "contact") return hvStartLocal("contact");
  hvSay(out.say, out.choices);
}
// --- Ce que le téléphone demande lui-même (rien ne part à l'IA) : adresse, étage, appartement, code, prénom, téléphone ---
const HV_NUM = { zero: 0, "zéro": 0, un: 1, une: 1, premier: 1, "première": 1, deux: 2, "deuxième": 2, trois: 3, "troisième": 3, quatre: 4, "quatrième": 4, cinq: 5, six: 6, sept: 7, huit: 8, neuf: 9, dix: 10,
  "אחת": 1, "אחד": 1, "ראשונה": 1, "שתיים": 2, "שניים": 2, "שנייה": 2, "שלוש": 3, "שלישית": 3, "ארבע": 4, "רביעית": 4, "חמש": 5, "שש": 6, "שבע": 7, "שמונה": 8, "תשע": 9, "עשר": 10, "קרקע": 0 };
function hvNum(text) {
  const m = String(text).match(/\d+/);
  if (m) return m[0];
  const w = norm(text).split(/\s+/).find(x => x in HV_NUM || norm(x) in HV_NUM);
  if (/rez|rdc|קרקע/i.test(text)) return "0";
  return w != null ? String(HV_NUM[w] != null ? HV_NUM[w] : HV_NUM[norm(w)]) : "";
}
const hvNo = text => /^(non|pas|aucun|rien|sans|no|לא|אין|בלי)\b/i.test(String(text).trim()) || /pas de code|sans code|אין קוד|בלי קוד/i.test(text);
// ===== Créer son compte à la voix (patron, 17/11) =====================================================================
// Nom, portable, rue et numéro, étage, appartement, code : tout se dit, d'un coup ou une chose après l'autre. Tout est
// compris ici, sur le téléphone (jamais envoyé à l'IA) ; la rue est cherchée sur la carte et doit exister, puis Hoppy
// montre l'adresse trouvée sur une petite carte et crée le compte.
function hvSignupStart() {
  hvDom(); hv.lang = I18N.lang === "he" ? "he" : "fr"; hvLabels();
  hv.mini = false; $("#hvSheet").classList.remove("mini");
  $("#hvSheet").classList.remove("hidden"); document.body.classList.add("hv-on");
  $("#hvLog").innerHTML = ""; hv.short = {};
  const p = Store.getProfile();
  hv.local = { kind: "signup", step: "name", a: { name: (p.contact_name || "").trim(), phone: phoneOk(p.contact_phone || "") ? phoneDigits(p.contact_phone) : "" }, tries: 0 };
  UI.track("signup_voice_start", {});
  hvSay(hvT("hvSuHello"), [], () => hvSignupNext());
}
const hvCap = x => String(x || "").trim().split(/\s+/).slice(0, 3).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(" ").slice(0, 40);
async function hvSignup(text) {
  const L = hv.local, a = L.a, s = L.step;
  // Carte de confirmation : « oui » crée le compte ; « l'adresse / le numéro » : on corrige ce morceau
  if (!s) {
    if (/adresse|rue|כתובת|רחוב/i.test(text)) return hvSuFix("addr");
    if (/num[ée]ro|t[ée]l[ée]phone|portable|טלפון|נייד/i.test(text)) return hvSuFix("phone");
    if (/\bnom\b|pr[ée]nom|שם/i.test(text)) return hvSuFix("name");
    if (/^(oui|ok|okay|vas[- ]y|d'accord|c'est bon|parfait|cr[ée]e|valide|go|כן|יאללה|בסדר|מעולה|תיצור|צור)/i.test(text.trim())) return hvSignupCreate();
    return hvSignupNext();
  }
  const ex = hvExtract(text);
  if (ex.name) a.name = hvCap(ex.name.replace(/\s+(?:et|j'habite)$/i, ""));
  if (ex.phone && /^05\d{8}$/.test(ex.phone)) a.phone = ex.phone;
  if (ex.floor != null) { a.floor = ex.floor; a.kind = "appartement"; }
  if (ex.apt) { a.apt = ex.apt; a.kind = "appartement"; }
  if (ex.code) a.code = ex.code;
  if (ex.addr) {
    const hit = await hvFindStreet(ex.addr.street, ex.addr.number);
    if (hit) Object.assign(a, hit); else if (s === "street" || !a.street) { L.tries++; return hvSay(hvT("hvAddrAgain"), []); }
  }
  // Rien de reconnu d'un coup : la réponse à la question posée
  if (s === "name" && !ex.name) {
    const nm = String(ex.rest || text).replace(/^(je m'appelle|mon nom est|moi c'est|c'est|קוראים לי|שמי|אני)\s+/i, "").replace(/[,.;:!?]/g, " ").replace(/\d+/g, " ").trim();
    if (nm.length >= 2) a.name = hvCap(nm);
  }
  if (s === "phone" && !ex.phone) {
    let d = text.replace(/\D/g, ""); if (d.startsWith("972")) d = "0" + d.slice(3);
    if (/^05\d{8}$/.test(d)) a.phone = d; else return hvSay(hvT("hvPhoneAgain"), []);
  }
  if (s === "street" && !ex.addr) {
    const num = (text.match(/\d+[א-תa-z]?/i) || [""])[0], street = text.replace(num, "").replace(/\b(j'habite|habite|au|à|rue|avenue|bd|boulevard|רחוב|רח'|גר|גרה|ב)\b\.?/gi, " ").replace(/[,،.]/g, " ").replace(/\s+/g, " ").trim();
    if (!street) return hvSay(hvT("hvSuAskStreet"), []);
    const hit = await hvFindStreet(street, num);
    if (!hit) { L.tries++; return hvSay(hvT(L.tries >= 3 ? "hvSuAddrHelp" : "hvAddrAgain"), []); }
    Object.assign(a, hit);
  }
  if (s === "number" && !a.number) { const n = hvNum(text); if (!n) return hvSay(hvT("hvAskNumber"), []); a.number = n; const hit = await hvFindStreet(a.street, n); if (hit) Object.assign(a, hit); }
  if (s === "floor" && a.floor == null && a.kind !== "maison") {
    if (/maison|villa|בית פרטי|^בית$/i.test(text) || norm(text) === norm(hvT("hvHouse"))) { a.kind = "maison"; a.floor = null; a.apt = null; }
    else { a.floor = hvNum(text) || "0"; a.kind = "appartement"; }
  }
  if (s === "apt" && !a.apt) a.apt = hvNum(text) || text.trim().slice(0, 6);
  if (s === "code" && a.code == null) a.code = hvNo(text) || norm(text) === norm(hvT("hvNoCode")) ? t("noCodeVal") : (text.replace(/dièse|diese|diez|סולמית/gi, "#").replace(/étoile|כוכבית/gi, "*").match(/[\d#*]+/g) || [text.trim().slice(0, 12)]).join("");
  return hvSignupNext();
}
function hvSuMiss(a) {
  return !a.name ? "name" : !/^05\d{8}$/.test(a.phone || "") ? "phone" : !a.street || a.lat == null ? "street" : !a.number ? "number"
    : a.kind !== "maison" && a.floor == null ? "floor" : a.kind === "appartement" && !a.apt ? "apt" : a.code == null ? "code" : "";
}
function hvSignupNext() {
  const L = hv.local; if (!L || L.kind !== "signup") return;
  const a = L.a, miss = hvSuMiss(a);
  L.step = miss;
  hv.short = {};
  if (miss === "name") return hvSay(hvT("hvSuAskName"), []);
  if (miss === "phone") return hvSay(hvT("hvSuAskPhone", { name: a.name.split(" ")[0] }), []);
  if (miss === "street") return hvSay(hvT("hvSuAskStreet"), []);
  if (miss === "number") return hvSay(hvT("hvAskNumberOf", { street: a.street }), []);
  if (miss === "floor") { hv.short[hvT("hvHouse")] = () => hvSignup(hvT("hvHouse")); return hvSay(hvT("hvAskFloor", { street: `${a.street} ${a.number}` }), [hvT("hvHouse"), "0", "1", "2", "3"]); }
  if (miss === "apt") return hvSay(hvT("hvAskApt"), []);
  if (miss === "code") { hv.short[hvT("hvNoCode")] = () => hvSignup(hvT("hvNoCode")); return hvSay(hvT("hvAskCode"), [hvT("hvNoCode")]); }
  // Tout y est : la carte avec l'adresse trouvée, et « je crée votre compte ? »
  hvSuCard(a);
  hv.short = { [hvT("hvSuYes")]: () => hvSignupCreate(), [hvT("hvSuFixAddr")]: () => hvSuFix("addr"), [hvT("hvSuFixPhone")]: () => hvSuFix("phone") };
  hvSay(hvT("hvSuConfirm"), [hvT("hvSuYes"), hvT("hvSuFixAddr"), hvT("hvSuFixPhone")]);
}
function hvSuFix(what) {
  const a = hv.local.a;
  if (what === "addr") ["street", "number", "lat", "lon", "floor", "apt", "code", "kind", "exact", "cityId", "city"].forEach(k => delete a[k]);
  if (what === "phone") a.phone = "";
  if (what === "name") a.name = "";
  hv.local.tries = 0;
  return hvSignupNext();
}
function hvSuLine(a) {
  return [`${a.street} ${a.number}`, cityLabel(a.cityId || a.city), a.kind === "maison" ? t("lgxHouse") : [a.floor != null ? `${t("floor")} ${a.floor}` : "", a.apt ? `${t("aptShort")} ${a.apt}` : ""].filter(Boolean).join(" · "),
    a.code && a.code !== t("noCodeVal") ? `${t("entryCode")} ${a.code}` : ""].filter(Boolean).join(" · ");
}
function hvSuCard(a) {
  const old = $("#hvLog .hv-su"); if (old) old.remove();
  const d = document.createElement("div"); d.className = "hv-su";
  d.innerHTML = `<div class="hv-su-map"></div><div class="hv-su-t"><b>${UI.esc(a.name)}</b><span dir="ltr">${UI.esc(a.phone)}</span>
    <span>${UI.esc(hvSuLine(a))}</span><small class="hv-su-ok">✓ ${UI.esc(t("lgxFound"))}</small></div>`;
  $("#hvLog").appendChild(d); $("#hvLog").scrollTop = $("#hvLog").scrollHeight;
  try {
    const m = L.map(d.querySelector(".hv-su-map"), { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false }).setView([a.lat, a.lon], 17);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19 }).addTo(m);
    L.marker([a.lat, a.lon], { icon: L.divIcon({ className: "hv-su-pin", html: "", iconSize: [26, 34], iconAnchor: [13, 34] }) }).addTo(m);
    [60, 250, 600].forEach(ms => setTimeout(() => { m.invalidateSize(); m.setView([a.lat, a.lon], 17, { animate: false }); }, ms));
  } catch (e) { console.warn("hv-su map", e); d.querySelector(".hv-su-map").remove(); }
}
async function hvSignupCreate() {
  const a = hv.local && hv.local.a; if (!a || hvSuMiss(a)) return hvSignupNext();
  hv.local = null; hv.short = {};
  try { Store.saveProfile(Object.assign({}, Store.getProfile(), { contact_name: a.name, contact_phone: a.phone })); } catch (e) { /* ignore */ }
  ["contact_name", "contact_phone"].forEach(k => { if (form[k] && !form[k].value) { form[k].value = k === "contact_name" ? a.name : a.phone; form[k].dispatchEvent(new Event("input", { bubbles: true })); } });
  const addr = { tag: "home", kind: a.kind || "appartement", street: a.street, number: a.number, cityId: a.cityId, city: a.city || a.cityId, lat: a.lat, lon: a.lon, exact: !!a.exact,
    floor: a.kind === "maison" ? null : a.floor, apt: a.kind === "maison" ? null : a.apt, code: a.code || "" };
  try { Store.saveAddress(addr); applySavedAddr("to", addr); vitRender(); } catch (e) { /* gardée dans la commande */ }
  UI.track("signup_voice_done", {});
  if (!Store.ONLINE) return hvSay(t("lgDemo"), []);
  const w = hvBubble("w");
  try { await Store.clientAuto(a.name, a.phone, ""); }
  catch (ex) { w.remove(); if (String(ex && ex.message).includes("phone_exists")) { loginUi.mode = "login"; renderLogin(); return hvSay(hvT("hvSuExists"), []); } return hvSay(hvT("hvErr"), []); }
  w.remove();
  try { renderSavedAddrs(); renderLogin(); loadMine(); } catch (e) { /* ignore */ }
  hv.short = { [hvT("hvSuOrder")]: () => { hvClose(); setView("home", true); window.scrollTo({ top: 0, behavior: "smooth" }); } };
  hvSay(hvT("hvSuDone", { name: a.name.split(" ")[0] }), [hvT("hvSuOrder")]);
}
function hvStartLocal(kind) {
  if (kind === "address") {
    // Rue déjà connue (adresse enregistrée sans numéro, ex. « Trumpeldor ») : on demande seulement le numéro
    const p = state.pick.to, st = val("dropoff_address").split(",")[0].trim();
    if (!hv.addrFor && st && p && p.lat != null && !val("dropoff_number").trim()) {
      hv.local = { kind, step: "number", a: { street: p.streetName || st, lat: p.lat, lon: p.lon, cityId: p.cityId || form.to_city.value || CONFIG.homeCity, city: p.cityId || form.to_city.value || CONFIG.homeCity }, tries: 0 };
      return hvSay(hvT("hvAskNumberOf", { street: p.streetName || st }), []);
    }
    hv.local = { kind, step: "street", a: {}, tries: 0 }; return hvSay(hvT("hvAskStreet"), []);
  }
  hv.local = { kind, step: val("contact_name").trim() ? "phone" : "name" };
  hvSay(hvT(hv.local.step === "name" ? "hvAskName" : "hvAskPhone"), []);
}
// Pendant que Hoppy demande l'adresse ou le téléphone, le client pose une question (« combien coûte le Coca ? »,
// « ajoute de l'eau ») : ce n'est pas une rue ! On la passe à Hoppy, qui répond puis redemande ce qui manque.
const HV_OFFTOPIC = /\?|\b(combien|prix|co[uû]te|cher|pourquoi|quand|c'est quoi|qu'est-ce|ajout|ajoute|enl[eè]ve|retire|aussi|plut[oô]t|annule|annuler|change|promo|livraison|payer|paye|commander|commande|valider|envoie|envoyer)\b|^\s*(oui|non|ok|d'accord|merci|vas-y)\s*[.!]*\s*$|כמה|מחיר|למה|מתי|תוסיף|תוריד|גם/i;
async function hvLocal(text) {
  const L = hv.local;
  if ((["address", "pickup", "contact"].includes(L.kind) && ["street", "name"].includes(L.step) && HV_OFFTOPIC.test(text) && !/\d/.test(text))
    || (L.kind === "contact" && L.step === "phone" && !/\d/.test(text))) {
    hv.local = null;
    hv.hist.push({ r: "c", t: text.slice(0, 300) });
    return hvAsk(text);
  }
  if (L.kind === "adult") {
    hv.local = null;
    if (/^(non|pas|לא)\b/i.test(text.trim())) return hvSay(hvT("hvAdultNo"), []);
    hv.adultOk = true; hv.auto = 8;
    return hvSay(hvT("hvAdultOk"), [], () => hvGo(L.out));
  }
  if (L.kind === "pickup") {
    const done = () => {
      hv.local = null; hv.pickDone = true;
      applySavedAddr("from", L.a); saveDraft();
      if (addrReady("to") && !L.home) { hv.auto = 8; return hvGo(L.out); }
      hv.afterAddr = L.out; return hvStartLocal("address");
    };
    const who = () => { L.step = "who"; return hvSay(hvT("hvAskWho"), [hvT("hvNothing")]); };
    if (L.step === "street") {
      const h = Store.getAddresses().find(x => x.tag === "home");
      if (h && (/chez moi|[aà] la maison|mon domicile|אצלי|בבית|מהבית/i.test(text) || norm(text) === norm(hvT("hvAtHome")))) { L.a = Object.assign({}, h); L.home = true; return done(); }
      const num = (text.match(/\d+[א-תa-z]?/i) || [""])[0], street = text.replace(num, "").replace(/\b(rue|avenue|bd|boulevard|רחוב|רח')\b\.?/gi, "").replace(/[,،.]/g, " ").replace(/\s+/g, " ").trim();
      if (!street) return hvSay(hvT("hvAskPickup"), []);
      const cid = form.from_city.value && form.from_city.value !== OTHER ? form.from_city.value : CONFIG.homeCity;
      let list = [];
      try { list = await Places.search(`${street} ${num} ${cityLabel(cid)}`.trim(), hv.lang); } catch (e) { list = []; }
      const hit = list.find(x => x.streetName && !x.brand && x.lat != null);
      // (rue introuvable deux fois : la page s'ouvre, il l'écrit dans « départ »)
      if (!hit) { L.tries++; if (L.tries >= 2) { hv.local = null; hv.pickDone = true; return hvGo(L.out); } return hvSay(hvT("hvAddrAgain"), []); }
      L.a = { street: hit.streetName, number: num || hit.housenumber || "", lat: hit.lat, lon: hit.lon, cityId: (hit.city && Places.matchCity(hit.city)) || cid, exact: !!(num && hit.housenumber === num) };
      L.a.city = L.a.cityId;
      if (!L.a.number) { L.step = "number"; return hvSay(hvT("hvAskNumber"), []); }
      return who();
    }
    if (L.step === "number") { const n = hvNum(text); if (!n) return hvSay(hvT("hvAskNumber"), []); L.a.number = n; return who(); }
    if (L.step === "who") { if (!hvNo(text) && norm(text) !== norm(hvT("hvNothing"))) L.a.note = text.trim().slice(0, 120); return done(); }
  }
  if (L.kind === "address") {
    if (L.step === "street") {
      const num = (text.match(/\d+[א-תa-z]?/i) || [""])[0], street = text.replace(num, "").replace(/\b(rue|avenue|bd|boulevard|רחוב|רח')\b\.?/gi, "").replace(/[,،.]/g, " ").replace(/\s+/g, " ").trim();
      if (!street) return hvSay(hvT("hvAskStreet"), []);
      const city = cityLabel(form.to_city.value || CONFIG.homeCity);
      let list = [];
      try { list = await Places.search(`${street} ${num} ${city}`.trim(), hv.lang); } catch (e) { list = []; }
      const hit = list.find(x => x.streetName && !x.brand && x.lat != null);
      if (!hit) { L.tries++; return L.tries >= 2 ? (hv.local = null, hvSay(hvT("hvAddrManual"), [], () => { hvClose(); goField("to"); })) : hvSay(hvT("hvAddrAgain"), []); }
      Object.assign(L.a, { street: hit.streetName, number: num || hit.housenumber || "", lat: hit.lat, lon: hit.lon,
        cityId: (hit.city && Places.matchCity(hit.city)) || form.to_city.value || CONFIG.homeCity, exact: !!(num && hit.housenumber === num) });
      L.a.city = L.a.cityId;
      if (!L.a.number) { L.step = "number"; return hvSay(hvT("hvAskNumber"), []); }
      L.step = "floor"; return hvSay(hvT("hvAskFloor", { street: `${L.a.street} ${L.a.number}` }), [hvT("hvHouse"), "0", "1", "2", "3"]);
    }
    if (L.step === "number") { const n = hvNum(text); if (!n) return hvSay(hvT("hvAskNumber"), []); L.a.number = n; L.step = "floor"; return hvSay(hvT("hvAskFloor", { street: `${L.a.street} ${L.a.number}` }), [hvT("hvHouse"), "0", "1", "2", "3"]); }
    if (L.step === "floor") {
      // « non, ce n'est pas ça » : on redemande la rue
      if (/^(non|pas ça|c'est pas|לא)\b/i.test(text.trim()) && !hvNum(text)) { L.step = "street"; L.a = {}; return hvSay(hvT("hvAskStreet"), []); }
      if (/maison|villa|בית פרטי|^בית$/i.test(text) || norm(text) === norm(hvT("hvHouse"))) { L.a.kind = "maison"; L.step = "code"; return hvSay(hvT("hvAskCode"), [hvT("hvNoCode")]); }
      L.a.floor = hvNum(text) || "0"; L.a.kind = "appartement"; L.step = "apt"; return hvSay(hvT("hvAskApt"), []);
    }
    if (L.step === "apt") { L.a.apt = hvNum(text); L.step = "code"; return hvSay(hvT("hvAskCode"), [hvT("hvNoCode")]); }
    if (L.step === "code") {
      L.a.code = hvNo(text) ? t("noCodeVal") : (text.replace(/dièse|diese|diez|סולמית/gi, "#").replace(/étoile|כוכבית/gi, "*").match(/[\d#*]+/g) || [text.trim().slice(0, 12)]).join("");
      hvSaveAddr(L.a);
      hv.local = null;
      // (un objet à récupérer : les deux adresses sont là, la commande s'ouvre sans repasser par l'IA)
      if (hv.afterAddr) { const o = hv.afterAddr; hv.afterAddr = null; hv.auto = 8; return hvGo(o); }
      hv.hist.push({ r: "c", t: hvT("hvAddrDoneAi") });
      return hvAsk(hvT("hvAddrDoneAi"));
    }
  }
  if (L.kind === "contact") {
    if (L.step === "name") {
      const nm = text.replace(/^(je m'appelle|mon nom est|moi c'est|c'est|קוראים לי|שמי|אני)\s+/i, "").trim().split(/\s+/).slice(0, 3).join(" ").slice(0, 40);
      form.contact_name.value = nm.charAt(0).toUpperCase() + nm.slice(1);
      form.contact_name.dispatchEvent(new Event("input", { bubbles: true }));
      if (phoneOk(val("contact_phone"))) { hv.local = null; return hvContactDone(); }
      L.step = "phone"; return hvSay(hvT("hvAskPhone", { name: val("contact_name") }), []);
    }
    if (L.step === "phone") {
      let d = text.replace(/\D/g, "");
      if (d.startsWith("972")) d = "0" + d.slice(3);
      if (!/^05\d{8}$/.test(d)) return hvSay(hvT("hvPhoneAgain"), []);
      form.contact_phone.value = d; form.contact_phone.dispatchEvent(new Event("input", { bubbles: true }));
      hv.local = null; return hvContactDone();
    }
  }
}
function hvContactDone() {
  try { Store.saveProfile(Object.assign({}, Store.getProfile(), { contact_name: val("contact_name").trim(), contact_phone: val("contact_phone").trim() })); } catch (e) { /* gardé dans le formulaire */ }
  saveDraft();
  hv.hist.push({ r: "c", t: hvT("hvContactDoneAi") });
  hvAsk(hvT("hvContactDoneAi"));
}
// --- Hoppy en petit sur les vrais écrans : on voit la fiche, le rayon, le panier, et on choisit à la voix ----------------
// (patron, 12/11 : « le micro reste ouvert pour pouvoir donner les choix et on avance comme ça »)
function hvMini(on) {
  hvDom();
  hv.mini = !!on;
  $("#hvSheet").classList.toggle("mini", hv.mini);
  document.body.classList.toggle("hv-on", !hv.mini && !$("#hvSheet").classList.contains("hidden"));
  if (on) { $("#hvSheet").classList.remove("hidden"); hv.idle = 0; }
}
function hvMiniLine(txt) { let l = $("#hvSheet .hv-mini-line"); if (!l) { l = document.createElement("div"); l.className = "hv-mini-line"; $("#hvSheet .hv-top").after(l); } l.textContent = txt; }
const HV_GO = /^(?:commander|je commande|valider|continuer|ajouter|ajoute|ajoute[sz]?[- ]le|c'est bon|c'est tout|ok|okay|oui|vas[- ]y|go|suivant|להזמין|המשך|הוסף|תוסיף|כן|יאללה|סיימתי|זהו)\b/i;
const HV_BACK = /^(?:fermer|ferme|retour|annuler|non merci|סגור|חזור|ביטול|לא תודה)\b/i;
const hvVis = el => !!(el && el.getClientRects().length && !el.closest("#hvSheet, .hidden"));
function hvLabel(el) { return norm((el.getAttribute("aria-label") || "") + " " + (el.innerText || el.textContent || "")).replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim(); }
function hvScore(said, label) {
  const ws = label.split(" ").filter(w => w.length >= 2 && !/^\d+$/.test(w));
  if (!ws.length) return 0;
  const hit = ws.filter(w => said.includes(w) || (w.length >= 4 && said.split(" ").some(x => x.length >= 4 && (x.startsWith(w.slice(0, 4)) || w.startsWith(x.slice(0, 4)))))).length;
  return hit / ws.length - (ws.length > 6 ? 0.2 : 0);
}
function hvVoiceClick(text) {
  const said = norm(text).replace(/[^\p{L}\p{N}\s]/gu, " ").replace(/\s+/g, " ").trim();
  if (!said) return false;
  const top = ["#itemSheet", "#cartSheet", "#checkModal", "#rayItem"].map(q => $(q)).find(el => el && !el.classList.contains("hidden")) || document;
  // « Oui, j'ai plus de 18 ans » : la case se coche, et on avance
  if (/\b18\b|dix[- ]huit|majeur|שמונה עשרה|בגיר/.test(said) && form.adult_ok && !/^(non|לא)\b/.test(said)) {
    hv.adultOk = true; hvAdultTick(); hv.auto = 8; return true;
  }
  if (HV_BACK.test(said)) { const x = top !== document && top.querySelector(".it-x, [id$=Close], .modal-x"); if (x) { x.click(); return true; } return false; }
  // Une ligne du rayon (« Marlboro Gold ») : la marque, puis la variante dans sa liste, puis « + »
  for (const row of [...top.querySelectorAll(".ph-line, .ph-item")].filter(hvVis)) {
    const nm = norm((row.querySelector(".pl-name, .ph-name, b") || {}).textContent || "").replace(/18\+/, "").trim();
    if (!nm || !said.includes(nm.split(" ")[0])) continue;
    const sel = row.querySelector("select[data-ph-opt]");
    if (sel) { const i = [...sel.options].findIndex(o => norm(o.textContent).split(/[\s()]+/).some(w => w.length >= 3 && said.includes(w))); if (i >= 0 && sel.selectedIndex !== i) { sel.selectedIndex = i; sel.dispatchEvent(new Event("change", { bubbles: true })); } }
    const key = sel ? `${sel.dataset.phOpt}|${sel.value}` : null;
    const plus = (key && $("#pharmaBox").querySelector(`[data-ph-plus="${CSS.escape(key)}"]`)) || row.querySelector("[data-ph-plus]");
    if (plus) { plus.click(); return true; }
  }
  // « Ajouter », « Continuer », « Commander » : le bouton principal de ce qui est ouvert
  if (HV_GO.test(said)) {
    const b = ["#itemAdd", "#cartGo", "#checkModal .btn-primary", "[data-cg-go]", "#mobileGo", "#submitBtn"].map(q => (top === document ? document : top).querySelector(q) || document.querySelector(q)).find(hvVis);
    // (« commander », « c'est bon », « oui » : on enchaîne jusqu'à l'envoi ; « continuer » : une étape)
    if (b) { hv.auto = /^(?:commander|je commande|valider|c'est bon|c'est tout|oui|ok|okay|vas[- ]y|go|להזמין|כן|יאללה|סיימתי|זהו)/i.test(said) ? 8 : 0; b.click(); return true; }
  }
  // Sinon : le bouton ou l'option dont le nom ressemble le plus à ce qui est dit (taille, boisson, supplément, sans oignon…)
  let best = null, bs = 0;
  [...top.querySelectorAll("button, [data-cg-open], label, [role=radio], [role=button], .ch-chip")].filter(hvVis).forEach(el => {
    if (el.matches("label") && !el.querySelector("input[type=checkbox], input[type=radio]")) return;
    const lab = hvLabel(el); if (!lab || lab.length > 90) return;
    // (« j'ai 18 ans » : le début du texte de la case suffit)
    const sc = said.length >= 6 && (lab.startsWith(said) || said.includes(lab)) ? 1 : hvScore(said, lab); if (sc > bs) { bs = sc; best = el; }
  });
  if (best && bs >= 0.6) { best.click(); return true; }
  return false;
}
// Guidage 100 % à la voix (patron, 12/11 : « qu'une personne âgée qui ne sait pas écrire puisse passer une commande ») :
// après chaque choix, Hoppy DIT où on en est (ce qui manque, le total, la dernière vérification, « c'est commandé ») et
// réécoute. On n'a rien à lire ni à toucher : « continuer », « c'est bon », « j'ai 18 ans », « commander ».
function hvAdultTick() {
  const c = form.adult_ok;
  if (c && hv.adultOk && !c.checked && (form.has_tobacco.checked || form.has_alcohol.checked)) { c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); }
}
function hvGuide(pre) {
  if (!hv.mini) return;
  hvAdultTick();
  pre = typeof pre === "string" ? pre + " " : "";
  const vis = q => { const el = $(q); return el && el.getClientRects().length && !el.closest(".hidden") ? el : null; };
  if (vis("#doneTrack")) { const say = hvT("hvDone"); hvMiniLine(say); hv.pending = null; hv.hist = []; hv.basket = []; hvKeepClear(); UI.track("voice_done", {});
    return hvSayMini(say, () => { const h = $("#doneTrack").getAttribute("href"); hvClose(); if (h && h !== "#") location.href = h; }); }
  const err = vis("#wizToast") || vis("#formError") || vis("#rulesErr");
  let say = "";
  if (err && err.textContent.trim()) { hv.auto = 0; say = err.textContent.trim().slice(0, 220); }
  // « Commander » dit une fois : Hoppy enchaîne les étapes, mais à un rythme qu'on peut suivre (patron, 12/11 : « ça va
  // beaucoup trop vite ») : il annonce chaque écran, laisse le temps de le regarder, puis avance. Le dernier écran
  // n'est JAMAIS validé tout seul : il attend « c'est bon » (ou un toucher) avant d'envoyer la commande.
  else if (hv.auto > 0 && !vis("#itemSheet") && !vis("#checkOk") && !(vis("#submitBtn") && !vis("#cartSheet")) && (vis("#cartGo") || vis("#mobileGo"))) {
    hv.auto--;
    const btn = vis("#cartGo") || vis("#mobileGo"), seq = hv.seq;
    const line = vis("#cartSheet") ? hvT("hvAutoCart", { total: ($("#cartSum") || {}).textContent || "" }) : vis("#wizTitle") ? `${$("#wizTitle").textContent.trim()}. ${hvT("hvAutoNext")}` : hvT("hvAutoNext");
    hvMiniLine(line);
    return hvSayMini(line, () => setTimeout(() => { if (seq !== hv.seq || !hv.mini) return; if (btn.getClientRects().length) btn.click(); setTimeout(hvGuide, 1100); }, 2200));
  }
  else if (hv.auto > 0 && !vis("#itemSheet") && (vis("#checkOk") || vis("#submitBtn"))) { hv.auto = 0; say = hvT("hvGuideCheck", { total: ($("#mobileTotal") || {}).textContent || "" }); }
  else if (vis("#checkModal")) say = hvT("hvGuideCheck", { total: ($("#mobileTotal") || {}).textContent || "" });
  else if (vis("#itemSheet")) return hvListen();
  else if (vis("#cartSheet")) say = hvT("hvGuideCart", { total: ($("#cartSum") || {}).textContent || "" });
  else if (vis("#wizTitle")) say = `${$("#wizTitle").textContent.trim()}. ${hvT("hvGuideNext")}`;
  else say = hvT("hvMiniPick");
  say = pre + say;
  hvMiniLine(say); hvSayMini(say);
}
// Ouvrir ce qu'il demande à voir : une rubrique d'un rayon, un commerce, les restaurants, les promos, une recherche
function hvOpenTarget(o) {
  hvStopListen(); hvMini(true); hvMiniLine(hvT("hvMiniPick"));
  UI.track("voice_open", { type: o.type || "" });
  const after = () => setTimeout(() => { if (hv.mini) hvSayMini(hvT("hvMiniPick")); }, 1200);
  const r = o.type === "rayon" && window.Rayons ? Rayons.byId(o.rayon) : null;
  if (r) { goKind(r.kind); setTimeout(() => { if (o.cat && (r.cats || []).some(c => c.id === o.cat)) { state.pharmaCat = o.cat; state.phQ = ""; renderPharma(); } const h = $("#pharmaBox .ph-cur") || $("#pharmaBox"); if (h) h.scrollIntoView({ block: "start", behavior: "smooth" }); }, 400); return after(); }
  if (o.type === "shop" && (state.showcase || []).some(x => x.code === o.code)) { state.shopDir = ""; state.findItem = null; state.cgQNext = String(o.q || ""); loadShop(o.code); return after(); }
  if (o.type === "restos") { goKind("resto"); return after(); }
  if (o.type === "promos") { openPromosAll(""); return after(); }
  const q = String(o.q || "").trim();
  if (q) { const inp = $("#homeFind"); inp.value = q; homeFind(q); vitFindTop(); return after(); }
  hvMini(false);
}
// Fiche d'un plat avec des choix (taille, boisson, supplément) : Hoppy dit les choix, le client répond, « ajouter »
function hvSheetChoices(id) {
  hvMini(true);
  openItem(id);
  setTimeout(() => {
    const p = cgProducts().find(x => x.id === id), opts = [...document.querySelectorAll("#itemBody .itb button, #itemBody [data-it-size], #itemBody [data-it-drink], #itemBody [data-it-side], #itemBody [data-it-extra]")].filter(hvVis);
    const names = [...new Set(opts.map(b => ((b.querySelector("b, .itb-n, span") || b).textContent || "").trim()).filter(x => x && x.length < 30))].slice(0, 6);
    const say = hvT("hvSheetSay", { name: p ? UI.bi(baseOf(p)) : "", list: names.join(", ") });
    hvMiniLine(say); hvSayMini(say);
  }, 450);
}
function hvSayMini(text, then) {
  const seq = hv.seq;
  let synth = null; try { synth = window.speechSynthesis; } catch (e) { synth = null; }
  const next = () => { if (seq !== hv.seq) return; if (then) return then(); if (hv.mini) hvListen(); };
  if (!synth || !window.SpeechSynthesisUtterance) return next();
  try { synth.cancel(); const u = new SpeechSynthesisUtterance(text.replace(/HOP!/g, "Hop").replace(/₪/g, hv.lang === "he" ? " שקלים" : " shekels").replace(/[›‹«»✅📍🗓️]/gu, " ")); u.lang = hv.lang === "he" ? "he-IL" : "fr-FR"; const v = synth.getVoices().find(x => (hv.lang === "he" ? /^(he|iw)/i : /^fr/i).test(x.lang)); if (v) u.voice = v; u.rate = 1.08;
    let done = false; const fin = () => { if (!done) { done = true; next(); } }; u.onend = fin; u.onerror = fin; setTimeout(fin, 1500 + text.length * 90); synth.speak(u); } catch (e) { next(); }
}
// Fiche fermée (ajouté) : le plat suivant qui a des choix s'ouvre, sinon le panier
new MutationObserver(() => {
  if (!$("#itemSheet") || !$("#itemSheet").classList.contains("hidden") || !hv.pending) return;
  const next = hv.pending.shift();
  if (next) return setTimeout(() => hvSheetChoices(next), 300);
  hv.pending = null;
  if (cartCount()) setTimeout(() => { openCart(); hvMiniLine(hvT("hvMiniCart")); hvSayMini(hvT("hvMiniCart")); }, 300);
}).observe($("#itemSheet"), { attributes: true, attributeFilter: ["class"] });
// --- C'est parti : tout est prêt dans l'appli, le client n'a plus qu'à vérifier et commander ------------------------------
async function hvGo(out) {
  const items = hv.basket, refs = items.map(b => String(b.ref || ""));
  hvStopListen();
  hvMini(true); hvMiniLine(hvT("hvMiniHint"));
  hv.noGuide = false; hvKeepClear();
  setTimeout(() => { if (hv.mini && !hv.pending && !hv.noGuide) hvGuide(); }, 1800);
  UI.track("voice_go", { n: items.length, service: out.service || "" });
  if (out.service === "poste") { goKind("poste"); setTimeout(() => toastCart(hvT("hvPoste"), 5000), 600); return; }
  // Restaurant ou magasin qui n'est pas sur HOP! : on va chercher la commande prête (ou on l'achète) à son adresse
  if (out.from && (out.service === "retrait" || out.service === "achat" || out.service === "restaurant")) {
    const what = items.map(b => `${b.qty > 1 ? b.qty + " × " : ""}${b.name}`).join(", ");
    let place = hv.place && hv.place.name === out.from ? hv.place.p : null;
    if (!place) place = await hvPlaceFind(out.from);
    if (!place) Store.placeSuggest(out.from);
    if (out.service === "achat") startFreeOrder(what || out.from);
    else { state.homeKind = null; applyKind("resto"); goPharma(); const n = form.elements.notes; if (n && what) { n.value = (n.value ? n.value + "\n" : "") + hvT("hvReadyAt", { what }); n.dispatchEvent(new Event("input", { bubbles: true })); } }
    hvApplyFrom(out.from, place);
    return;
  }
  // Un objet à aller chercher ou à envoyer : la commande « colis » s'ouvre, l'objet écrit, les adresses déjà là
  if (out.service === "colis" && !items.some(b => b.ref)) {
    state.homeKind = null; form.elements.service.value = "colis";
    const w = (out.colis && out.colis.what) || items.map(b => b.name).join(", ");
    if (form.what_item && w) { form.what_item.value = w.slice(0, 80); form.what_item.dispatchEvent(new Event("input", { bubbles: true })); }
    if (out.from) {
      let place = hv.place && hv.place.name === out.from ? hv.place.p : null;
      if (!place) place = await hvPlaceFind(out.from);
      if (!place) Store.placeSuggest(out.from);
      goPharma(); syncVisibility(); hvApplyFrom(out.from, place);
      return;
    }
    if (addrReady("from") && addrReady("to")) { goPharma(); syncVisibility(); renderQuote(); saveDraft(); }
    else { hv.noGuide = true; goPharma(); syncVisibility(); setTimeout(() => { const f = form.elements[addrReady("from") ? "dropoff_address" : "pickup_address"]; if (f && f.getClientRects().length) { f.scrollIntoView({ block: "center", behavior: "smooth" }); f.focus({ preventScroll: true }); } else goField(addrReady("from") ? "to" : "from"); }, 600); }
    return;
  }
  // Tout dans un même rayon « Courses HOP! » (ex. Marlboro Gold + briquet) : le rayon s'ouvre, les articles déjà cochés
  const ray = refs.every(r => r.startsWith("r:")) && new Set(refs.map(r => r.split(":")[1])).size === 1 ? Rayons.byId(refs[0].split(":")[1]) : null;
  if (ray && items.length) {
    // (panier unique : un magasin attend déjà dans le panier → ces articles rejoignent sa commande, un seul panier)
    if (shopCartWaiting()) {
      items.forEach(b => { const [, rid, rest] = b.ref.split(":"); const [id, o] = String(rest || "").split("|");
        state.pharma[`${rid}:${id}|${Number(o) || 0}`] = (state.pharma[`${rid}:${id}|${Number(o) || 0}`] || 0) + b.qty; (state.pharmaOpt = state.pharmaOpt || {})[`${rid}:${id}`] = Number(o) || 0; });
      return openOneCart();
    }
    goKind(ray.kind);
    setTimeout(() => {
      items.forEach(b => { const [, rid, rest] = b.ref.split(":"); const [id, o] = String(rest || "").split("|");
        state.pharma[`${rid}:${id}|${Number(o) || 0}`] = b.qty; (state.pharmaOpt = state.pharmaOpt || {})[`${rid}:${id}`] = Number(o) || 0; });
      if (rayonUnits() > 0) form.fits_topcase.checked = true;
      rayonAdult(); renderPharma(); renderQuote(); saveDraft(); cartPersist();
      toastCart(hvT("hvReady"), 4000);
    }, 350);
    return;
  }
  // Tout chez un même commerce (un restaurant, HOP! chez Carrefour…) : on y va, le panier est rempli
  const codes = new Set(refs.map(r => r.startsWith("p:") ? r.split(":")[1] : "?"));
  if (items.length && codes.size === 1 && !codes.has("?")) {
    const code = [...codes][0];
    state.shopDir = ""; state.findItem = null; await loadShop(code);
    if (state.shop && state.shop.code === code) {
      let first = null; const pend = [];
      items.forEach(b => { const id = b.ref.split(":").slice(2).join(":"), p = cgProducts().find(x => x.id === id); if (!p) return;
        // Ce que le client a précisé à Hoppy (« sans olives », « bien cuit », « + champignons ») suit le plat jusqu'au commerce
        const nm = /(?:^|\s)(sans |avec |bien cuit|peu cuit|pas de |pas trop |extra |suppl[ée]ment |בלי |עם |תוספת ).*$|\+\s*\S.*$/i.exec(String(b.name || ""));
        const note = nm ? nm[0].trim().replace(/^\+\s*/, "avec ").slice(0, 80) : "";
        if (note) (state.cartMods = state.cartMods || {})[id] = Object.assign({ off: [], drink: "", flavors: [], side: "", extras: [] }, state.cartMods[id] || {}, { note });
        // (un plat avec des choix à faire — boisson, goût, accompagnement : sa fiche s'ouvre, Hoppy les demande ;
        //  la taille déjà choisie avec Hoppy — « menu grand » — est gardée, on ne la redemande pas)
        const more = needsDrink(p) || flavorCount(p) || needsSide(p);
        if (more) { pend.push(id); if (sizesOf(p).length > 1) (hv.sizeRef = hv.sizeRef || {})[id] = true; }
        else state.cart[id] = b.qty;
        first = first || id; });
      // Le plat demandé bien en vue (mis en avant dans le menu), puis le panier ; commerce fermé : on le dit, la commande se programme
      state.findItem = first;
      renderCatalog(); renderQuote(); saveDraft(); cartPersist();
      const st = shopState(state.shop);
      toastCart(st && !st.open ? hvT("hvShopClosed", { when: openLabel(st) }) : hvT("hvInCart"), 6000);
      if (pend.length) { hv.pending = pend.slice(1); setTimeout(() => hvSheetChoices(pend[0]), 900); }
      else if (cartCount()) setTimeout(openCart, 900);
    }
    return;
  }
  // Plusieurs magasins dans une seule commande (un Big Mac + des Winston, une pizza + du lait) : la liste de Hoppy est
  // construite avec les vrais produits choisis ; le magasin principal reçoit son panier, le reste est pris sur le trajet
  if (items.length) {
    const q = items.map(b => `${b.qty > 1 ? b.qty + " " : ""}${b.name}`).join(", ");
    const lines = await Promise.all(items.map(async b => {
      const ref = String(b.ref || ""), l = { qty: b.qty, name: b.name, cands: [], r: null, strong: false, on: true, pick: "x" };
      if (ref.startsWith("r:")) {
        const [, rid, rest] = ref.split(":"), [id, o] = String(rest || "").split("|"), r = Rayons.byId(rid), i = r && Rayons.items(r).find(x => x.id === id), v = i && i.opt && i.opt[Number(o) || 0];
        if (i) { l.r = { r, i: v ? Object.assign({}, i, { fr: `${i.fr} ${v.fr || v}`, he: `${i.he || i.fr} ${v.he || v.fr || v}` }) : i }; l.pick = "r"; }
      } else if (ref.startsWith("p:")) {
        const code = ref.split(":")[1], id = ref.split(":").slice(2).join(":");
        let c = null;
        try { c = ((await Store.productsSearch(b.name)) || []).find(x => x.id === id) || null; } catch (e) { c = null; }
        const sc = (state.showcase || []).find(x => x.code === code);
        l.cands = [c || { id, code, name: b.name, price: 0, shop: sc ? sc.name : code, kind: sc ? sc.kind : "" }]; l.strong = true; l.pick = 0;
      } else { const f = await magicFind(b.name).catch(() => null); if (f) { l.cands = f.cands; l.r = f.r; l.strong = f.strong; } }
      return l;
    }));
    state.magic = { id: Date.now(), q, open: -1, main: mgMainOf(lines), lines };
    lines.forEach(l => { if (l.pick === "x" && (l.cands.length || l.r)) l.pick = mgPickFor(l, state.magic.main); });
    $("#homeFind").value = q;
    const m = state.magic, has = m.lines.some(l => typeof l.pick === "number");
    if (m.main && (has || mgSc(m.main))) await magicToCart(m.main, true); else startFreeOrder(mgText());
  }
}
if ($("#homeFind")) {
  const b = document.createElement("button");
  b.type = "button"; b.id = "homeMic"; b.className = "sc-mic";
  b.innerHTML = HV_MIC;
  const setLbl = () => { b.setAttribute("aria-label", t("micBtn")); b.title = t("micBtn"); };
  setLbl(); window.addEventListener("hop:lang", setLbl);
  $("#homeFind").after(b);
  $("#homeFind").closest(".sc-find").classList.add("has-mic");
  b.addEventListener("mousedown", e => e.preventDefault());
  // (un toucher = Hoppy ouvre la conversation et écoute ; sans iaAssist dans le Store : l'ancienne commande à la voix)
  b.addEventListener("click", e => { e.stopPropagation(); hvOpenTalk(); });
  // Mise en avant discrète (patron, 12/11) : une fine ligne sous la recherche, « Nouveau · Tout se commande à la voix »
  const pill = document.createElement("button");
  pill.type = "button"; pill.className = "vit-voice";
  // (12/11, patron : « plus fun, moderne, pas un cadre ») : Hoppy parle dans une bulle, les exemples défilent, les ondes bougent
  let vvI = 0;
  const vvEx = () => { const l = t("vitVoiceEx"); return Array.isArray(l) && l.length ? l : [t("vitVoice")]; };
  const drawPill = () => { pill.setAttribute("aria-label", t("vitVoice"));
    const tt = t("vitVoiceTitle"), T = Array.isArray(tt) ? tt : [t("vitVoice"), ""];
    pill.innerHTML = `<span class="vv-head"><em class="vv-badge"><i class="vv-dot"></i>${UI.esc(t("vitVoiceBadge"))}</em><b class="vv-title">${UI.esc(T[0])} <span>${UI.esc(T[1])}</span></b><small class="vv-sub">${UI.esc(t("vitVoiceSub"))}</small></span>
      <span class="vv-row"><img class="vv-hop" src="img/hoppy-mini.webp" alt="" width="34" height="55" /><span class="vv-bub"><em>${UI.esc(t("vitVoiceTag"))}</em><b class="vv-say">${UI.esc(vvEx()[vvI % vvEx().length])}</b></span><span class="vv-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></span></span>`; };
  drawPill(); window.addEventListener("hop:lang", () => { drawPill(); hvKeepBar(); });
  setInterval(() => { const b = pill.querySelector(".vv-say"); if (!b || document.hidden) return; vvI++; b.classList.add("out"); setTimeout(() => { b.textContent = vvEx()[vvI % vvEx().length]; b.classList.remove("out"); }, 260); }, 2800);
  $("#homeFind").closest(".sc-find").after(pill);
  pill.addEventListener("click", e => { e.stopPropagation(); hvOpenTalk(); });
  hvKeepBar();
  // « Installez HOP! sur votre iPhone » sur l'accueil (patron, 14/11) : Apple n'autorise pas l'installation directe,
  // le bandeau ouvre le guide en 3 gestes (flèche vers Partager) ; sur Android, l'installation se fait en un toucher
  const inst = document.createElement("div");
  inst.className = "vit-inst hidden";
  pill.after(inst);
  const IKEY = "livraison.instHide.v1";
  const drawInst = () => {
    let hid = 0; try { hid = Number(localStorage.getItem(IKEY)) || 0; } catch (e) { /* ignore */ }
    const show = UI.canInstall() && Date.now() - hid > 3 * 86400000;
    inst.classList.toggle("hidden", !show);
    if (!show) return;
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    inst.innerHTML = `<img src="icon-192.png" alt="" width="46" height="46" /><span><b>${hopLtr(t(ios ? "vitInstIos" : "vitInstAnd"))}</b><small>${hopLtr(t("vitInstS"))}</small></span>
      <button type="button" class="vi-go" data-vit-inst>${UI.esc(t("vitInstBtn"))}</button><button type="button" class="vi-x" data-vit-inst-x aria-label="✕">✕</button>`;
  };
  drawInst(); window.addEventListener("hop:lang", drawInst);
  inst.addEventListener("click", e => {
    e.stopPropagation();
    if (e.target.closest("[data-vit-inst-x]")) { try { localStorage.setItem(IKEY, String(Date.now())); } catch (ex) { /* ignore */ } return drawInst(); }
    UI.installApp("HOP!", "app/").then(ok => { if (ok) { inst.classList.add("hidden"); renderInstallClient(); } });
  });
}
// Résultats de la vitrine : « On vous l'apporte », puis les produits rangés PAR COMMERCE (logo, nom, « Tout voir »)
// en cartes avec photo et prix (un toucher ouvre la fiche du produit dans son commerce), les courses HOP! (rayons), les commerces
const rlHomeCache = new Map();
// Code-barres d'un produit, lu dans le lien de sa photo (Carrefour, Rami Lévy, Victory le mettent dedans)
const prodBarcode = u => { const m = /(?:\/|^)(\d{8,14})(?=[\/_.-])/.exec(String(u || "")); return m ? m[1].replace(/^0+/, "") : ""; };
// Nom d'un produit joliment : la marque en petit au-dessus (pour ne jamais confondre deux boissons), le produit en gras
function frName(name) {
  const full = String(UI.bi(name || "")), k = full.indexOf(" · ");
  if (k > 0 && k < 28) return `<small class="fr-brand">${UI.esc(full.slice(0, k))}</small><b class="fr-prod">${UI.esc(full.slice(k + 3))}</b>`;
  return `<b class="fr-prod">${UI.esc(full)}</b>`;
}
function vitFindRender(q, products, shops, staple, box) {
  if (staple) products = products.filter(p => !/restaurant|resto|cafe/i.test(p.kind || ""));
  // Rubrique tabac (« cigarettes ») : seulement les cigarettes (aucun commerce n'en vend : plus de gaufrettes « cigarettes »)
  const ch = rayonCatHit(q);
  if (ch && ch.r.kind === "tabac") products = [];
  const sc = code => (state.showcase || []).find(x => x.code === code) || {};
  const qa = UI.esc(q.trim());
  const any = `<button type="button" class="fi-any" data-find-any><span class="fi-pic"><svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="6" cy="17" r="2.5"/><circle cx="18" cy="17" r="2.5"/><path d="M8.5 17h7M14 6h3l1.5 8.5M4 13h6l2 4M10 13l1-4h3"/></svg></span><span class="fi-txt"><b>${UI.esc(t("vitAny", { q: q.trim().slice(0, 60) }))}</b><small>${UI.esc(t("vitAnySub"))}</small></span><span class="fi-go" aria-hidden="true">›</span></button>`;
  // (patron 22/11 : « les principaux ne ressortent pas en premier ») : le vrai produit d'abord (« Lait 3 % » avant « lait de coco »
  // ou « lait pour le corps ») ; pour Rami Lévy, tout le magasin (13 000 produits) et pas seulement ses promos
  // (les noms Rami Lévy sont en hébreu : on note aussi avec les synonymes, « lait » = « חלב »)
  const scorers = [...searchTerms(q)].filter(Boolean).slice(0, 6).map(mgScorer), rlKey = phNorm(q).trim();
  const scoreOf = p => Math.max(...scorers.map(f => f(p)));
  // Magasins complets (tout le magasin, pas seulement les promos) : Rami Lévy, Victory, et Mahsanei Lahav Netanya (sans boutique HOP!)
  const full = (src, code, shopName, photo) => (rlHomeCache.get(src + ":" + rlKey) || []).map(x => ({ id: src + ":" + x.n, _rl: true, _src: src, bc: String(x.c || ""),
    name: x.n, price: Number(x.p) || 0, photo: photo(x), code, shop: (sc(code).name) || shopName, kind: "epicerie" }));
  const rlList = full("rl", RL_CODE, "HOP! chez Rami Lévy", x => rlPh(x.c)).concat(full("vic", "HOPVICTORY", "HOP! chez Victory", x => x.ph || ""),
    full("lahav", "HOPLAHAV", "HOP! chez Mahsanei Lahav", x => x.ph || ""), full("yoh", "HOPYOHANANOF", "HOP! chez Yohananof", x => x.ph || ""),
    full("osher", "HOPOSHERAD", "HOP! chez Osher Ad", x => x.ph || ""), full("tt", "HOPTIVTAAM", "HOP! chez Tiv Taam", x => x.ph || ""),
    full("univ", "HOPUNIVERSE", "HOP! chez Universe", x => x.ph || ""), full("shuf", "HOPSHUFERSAL", "HOP! chez Shufersal", x => x.ph || ""));
  if (rlList.length) products = rlList.concat(products.filter(p => !rlList.some(r => r.code === p.code && phNorm(r.name) === phNorm(UI.bi(p.name)))));
  const groups = [];
  products.forEach(p => { let g = groups.find(x => x.code === p.code); if (!g) groups.push(g = { code: p.code, shop: p.shop, kind: p.kind, items: [] }); g.items.push(p); });
  const hopRank = c => { if (c === "LAHAV") return 60; const i = D4_PROMO_ORDER.indexOf(c); return i < 0 ? ((CONFIG.hopShops || []).includes(c) ? 50 : 99) : i; };
  groups.forEach(g => { g.items.forEach(p => { p._sc = scoreOf(p); }); g.items.sort((a, b) => b._sc - a._sc); g.best = g.items.length ? g.items[0]._sc : -99; });
  groups.sort((a, b) => ((b.best >= 25) - (a.best >= 25)) || (hopRank(a.code) - hopRank(b.code)) || (b.best - a.best));
  const cmpKey = "cmp:" + rlKey;
  if (rlKey.length >= 2 && !/restaurant|resto|cafe/i.test(q) && !rlHomeCache.has(cmpKey) && Store.priceCompare) {
    rlHomeCache.set(cmpKey, null);
    Store.priceCompare(q, 5).then(l => { rlHomeCache.set(cmpKey, Array.isArray(l) ? l : []);
      if (box.isConnected && !box.classList.contains("hidden")) vitFindRender(q, products.filter(p => !p._rl), shops, staple, box); }).catch(() => { rlHomeCache.delete(cmpKey); });
  }
  if (rlKey.length >= 2 && !/restaurant|resto|cafe/i.test(q)) [["rl", Store.rlFind], ["vic", Store.vicFind], ["lahav", Store.lahavFind], ["yoh", Store.yohananofFind], ["osher", Store.osheradFind], ["tt", Store.tivtaamFind], ["univ", Store.universeFind], ["shuf", Store.shufersalFind]].forEach(([src, fn]) => {
    const key = src + ":" + rlKey;
    if (rlHomeCache.has(key) || !fn) return;
    rlHomeCache.set(key, []);
    fn(q, 10).then(l => { if (!Array.isArray(l) || !l.length) return; rlHomeCache.set(key, l); if (rlHomeCache.size > 120) rlHomeCache.delete(rlHomeCache.keys().next().value);
      if (box.isConnected && !box.classList.contains("hidden")) vitFindRender(q, products.filter(p => !p._rl), shops, staple, box); }).catch(() => { rlHomeCache.delete(key); });
  });
  const card = (attrs, pic, white, price, name) => `<button type="button" class="fr-card" ${attrs}><span class="fr-pic${white ? " white" : ""}">${pic}</span>
    <span class="fr-price">${price}</span><span class="fr-nm">${name}</span></button>`;
  const prodHtml = groups.map(g => {
    const logo = UI.safeImg(sc(g.code).logo);
    return `<section class="fr-group"><div class="fr-head"><span class="fr-logo">${logo ? `<img src="${logo}" alt="" />` : UI.esc(UI.KIND_ICON[g.kind] || "🏪")}</span>
      <span class="fr-name"><b>${escHop(UI.bi(g.shop))}</b><small>${UI.esc(t(g.items.length === 1 ? "vitFindN1" : "vitFindN", { n: g.items.length }))}</small></span>
      ${g.code === "LAHAV" ? `<button type="button" class="fr-all" data-find-any>${UI.esc(t("vitFindAsk"))} ›</button>` : `<button type="button" class="fr-all" data-find-pro="${UI.esc(g.code)}" data-find-q="${qa}">${UI.esc(t("vitFindAll"))} ›</button>`}</div>
      <div class="fr-row">${g.items.slice(0, 12).map(p => { const ph = UI.safeImg(p.photo);
        return card(p._rl ? `data-find-pro="${UI.esc(p.code)}" data-find-q="${UI.esc(q.trim())}"` : `data-find-pro="${UI.esc(p.code)}" data-find-item="${UI.esc(p.id)}" data-find-open="1"`, ph ? `<img src="${ph}"${UI.imgCors(ph)} alt="" loading="lazy" />` : `<i>${UI.esc(UI.KIND_ICON[g.kind] || "🛍️")}</i>`,
          !!ph && UI.extPic(ph), `<bdi dir="ltr">${UI.esc(money(p.price))}</bdi>`, frName(p.name)); }).join("")}</div></section>`;
  }).join("");
  const rays = rayonHits(q, 8);
  const rayHtml = rays.length ? `<section class="fr-group"><div class="fr-head"><span class="fr-logo hop"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 4h2l2.4 10.2a1.5 1.5 0 0 0 1.5 1.1h8.2a1.5 1.5 0 0 0 1.4-1l2-6.3H6.2"/><circle cx="9.5" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/></svg></span><span class="fr-name"><b>${escHop(t("vitFindRay").replace(/^\P{L}+/u, ""))}</b><small>${UI.esc(t("vitFindRaySub"))}</small></span></div>
    <div class="fr-row">${rays.map(({ r, i }) => { const ph = UI.safeImg(i.photo) || (i.img ? `img/qc/${i.img}.webp` : ""), pr = i.p || (i.opt && i.opt[0] && (i.opt[0].p || i.opt[0].pb)) || i.pb;
      return card(`data-find-ray="${UI.esc(r.id)}"`, ph ? `<img src="${ph}" alt="" loading="lazy" />` : `<i>${UI.esc(i.e || "🛒")}</i>`, true, pr ? `≈ <bdi dir="ltr">${priceTxt(pr)}</bdi>` : "&nbsp;", UI.esc(phName(i))); }).join("")}</div></section>` : "";
  const shopHtml = shops.length ? `<h5>${UI.esc(t("vitFindShops"))}</h5>` + shops.map(s => `<button type="button" data-find-pro="${UI.esc(s.code)}"><span class="fi-pic">${UI.safeImg(s.logo) ? `<img src="${UI.safeImg(s.logo)}" alt="" />` : (UI.KIND_ICON[s.kind] || "🏪")}</span><span class="fi-txt"><b>${escHop(UI.bi(s.name))}</b><small>${UI.esc((t("shKinds") || {})[s.kind] || "")}</small></span></button>`).join("") : "";
  // (les rayons d'abord pour les courses du quotidien : lait, eau, couches…)
  // (même contenu : on ne redessine pas, les photos et le défilement restent en place)
  // Comparateur (patron 22/11 : « on est censé être un comparateur ») : le même produit (même code-barres) dans plusieurs
  // de nos magasins, les prix côte à côte, le moins cher en premier
  const cmp = {};
  products.forEach(p => { const b = p.bc || prodBarcode(p.photo); if (!b || !(Number(p.price) > 0)) return; const g = cmp[b] = cmp[b] || { b, items: [] };
    if (!g.items.some(x => x.code === p.code)) g.items.push(p); });
  const cmpList = Object.values(cmp).filter(g => g.items.length >= 2).map(g => { g.items.sort((a, b) => Number(a.price) - Number(b.price)); g.sc = Math.max(...g.items.map(x => x._sc != null ? x._sc : scoreOf(x))); g.ref = g.items.find(x => !x._rl) || g.items[0]; return g; })
    .filter(g => g.sc > 0).sort((a, b) => b.sc - a.sc).slice(0, 4);
  const cmpHtml = cmpList.length ? `<section class="fr-cmp"><div class="fr-cmp-h"><b>${UI.esc(t("cmpT"))}</b><small>${UI.esc(t("cmpS"))}</small></div>${cmpList.map(g => {
    const ph = UI.safeImg(g.ref.photo) || UI.safeImg(g.items.map(x => x.photo).find(Boolean)), lo = Number(g.items[0].price), hi = Number(g.items[g.items.length - 1].price);
    return `<div class="fr-cmp-row"><span class="fr-cmp-pic">${ph ? `<img src="${ph}"${UI.imgCors(ph)} alt="" loading="lazy" onerror="this.remove()" />` : ""}</span><span class="fr-cmp-main"><span class="fr-cmp-nm">${frName(g.ref.name)}</span>
      <span class="fr-cmp-pr">${g.items.map((x, i) => `<button type="button" class="${i === 0 ? "lo" : ""}" ${x._rl ? `data-find-pro="${UI.esc(x.code)}" data-find-q="${UI.esc(q.trim())}"` : `data-find-pro="${UI.esc(x.code)}" data-find-item="${UI.esc(x.id)}" data-find-open="1"`}><small>${UI.esc(d4Nm({ code: x.code, name: x.shop }))}</small><b><bdi dir="ltr">${UI.esc(money(x.price))}</bdi></b>${i === 0 && hi > lo ? `<em>${UI.esc(t("cmpLo"))}</em>` : ""}</button>`).join("")}</span></span></div>`; }).join("")}</section>` : "";
  // (23/11, patron : « beaucoup mieux fait, et trop lent ») : comparateur venu de la base en une fois, tous nos magasins
  // pour le même code-barres, rangés du moins cher au plus cher ; « Le moins cher » sur tous les ex aequo ; l'écart en clair
  const cmpData = rlHomeCache.get(cmpKey);
  const cmpBox = !Array.isArray(cmpData) ? (cmpData === null ? `<section class="fr-cmp fr-cmp2 wait"><div class="fr-cmp-h"><b>${UI.esc(t("cmpT"))}</b><small>${UI.esc(t("cmpWait"))}</small></div><i class="fr-cmp-sk"></i><i class="fr-cmp-sk"></i></section>` : cmpHtml)
    : !cmpData.length ? cmpHtml : `<section class="fr-cmp fr-cmp2"><div class="fr-cmp-h"><b>${UI.esc(t("cmpT"))}</b><small>${UI.esc(t("cmpS"))}</small></div>${cmpData.map(g => {
      const st = (g.st || []).filter(x => x && x.s && Number(x.p) > 0), lo = Math.min(...st.map(x => Number(x.p))), hi = Math.max(...st.map(x => Number(x.p)));
      const ph = UI.safeImg(g.ph), nm = I18N.lang === "he" && g.he ? frName(g.he) : g.fr ? frName(g.fr) : `<b class="fr-prod">${UI.esc(g.he || "")}</b>`, gap = Math.round((hi - lo) * 100) / 100;
      const nLo = st.filter(x => Number(x.p) === lo).length, shown = st.slice(0, Math.max(3, nLo)), more = st.length - shown.length;
      return `<div class="fr-cmp2-row"><div class="fr-cmp2-top"><span class="fr-cmp-pic">${ph ? `<img src="${ph}"${UI.imgCors(ph)} alt="" loading="lazy" onerror="this.remove()" />` : ""}</span>
        <span class="fr-cmp-nm">${nm}<small class="fr-cmp2-sum">${UI.esc(t(gap > 0 ? "cmpSum" : "cmpSame", { n: st.length, gap: money(gap) }))}</small></span></div>
        <div class="fr-cmp2-list">${shown.map(x => { const isLo = Number(x.p) === lo && gap > 0;
          return `<button type="button" class="${isLo ? "lo" : ""}" data-find-pro="${UI.esc(x.s)}" data-find-q="${UI.esc((g.he || q).trim())}"><span>${UI.esc(d4Nm({ code: x.s, name: x.s }))}</span>${isLo ? `<em>${UI.esc(t(nLo > 1 ? "cmpLoEq" : "cmpLo"))}</em>` : ""}<b><bdi dir="ltr">${UI.esc(money(Number(x.p)))}</bdi></b></button>`; }).join("")}
          ${more > 0 ? `<small class="fr-cmp2-more">${UI.esc(t("cmpMore", { n: more }))}</small>` : ""}</div></div>`; }).join("")}</section>`;
  // un commerce tapé par son nom (même mal écrit) passe en premier (patron, 24/11 : « Smatch It »)
  // un commerce qui correspond vraiment (nom ou métier : « pressing », « כביסה ») passe en tête, même si des produits répondent aussi
  const out = shops.length && (!staple || shopFindScore(shops[0], q) <= 1) ? shopHtml + any + cmpBox + prodHtml + rayHtml : any + cmpBox + (staple ? rayHtml + prodHtml : prodHtml + rayHtml) + shopHtml;
  if (box._findOut !== out || !box.firstChild || box._findFirst !== box.firstChild) { box.innerHTML = out; box._findOut = out; box._findFirst = box.firstChild; }
  box.classList.remove("hidden");
}
// --- ✨ « Dites-le à Hoppy » : une phrase → la liste rangée, avec le vrai produit, sa photo, son prix et le total ----------
const LIST_SPLIT = /\s*(?:,|،|;|\n|\+|\s(?:et|and|puis|avec)\s|\sוגם\s|\sו(?=[\u05d0-\u05ea]{2}))\s*/i;
function parseList(q) {
  return String(q || "").split(LIST_SPLIT).map(x => x.trim()).filter(x => norm(x).length >= 2).slice(0, 8).map(p => {
    let qty = 1, name = p, m = /^(\d{1,2})\s*(?:x|×|\*)?\s+(.+)$/i.exec(p) || /^(\d{1,2})(?:x|×)\s*(.+)$/i.exec(p);
    if (m) { qty = Number(m[1]); name = m[2]; } else if ((m = /^(.+?)\s*(?:x|×|\*)\s*(\d{1,2})$/i.exec(p))) { qty = Number(m[2]); name = m[1]; }
    // « 6 œufs », « 12 rouleaux » : le nombre fait partie du produit (une boîte), pas 6 boîtes
    if (qty > 5) { qty = 1; name = p; }
    name = name.replace(/^(?:(?:du|de la|des|un|une|le|la|les)\s+|(?:de l|l)['’]\s*)/i, "").trim() || p;
    return { qty: Math.max(1, Math.min(20, qty)), name, raw: p };
  });
}
const magicCache = new Map();
// Tous les produits trouvés pour un article (tous les magasins), le meilleur d'abord ; et le produit des courses HOP!
// Note d'un produit pour un mot cherché (« pain », « 6 œufs »…) : > 0 = c'est bien ce produit (même règle partout :
// liste de Hoppy, recherche dans le catalogue d'un magasin)
function mgScorer(q) {
    const nn = phNorm(q).trim(), wantDiet = /diet|zero|light|דיאט|זירו|לייט/i.test(q);
    const esc = nn.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Nom sans la marque (« Tnuva · Lait 1 % » → « lait 1 % », « Brossard - Pain d'épices » → « pain d'épices »)
    const clean = x => phNorm(UI.bi(x.name)).replace(/^[^·]*·\s*/, "").replace(/^[^-–]+\s[-–]\s+/, "");
    // « pain » = du pain, pas du « pain d'épices » ni du « pain au chocolat » : le mot cherché suivi de « d' / de / au… »
    // décrit un autre produit
    const other = new RegExp("^" + esc + "s?\\s+(d['’]|de\\s|du\\s|des\\s|au\\s|aux\\s|à\\s|a\\s|en\\s)");
    const score = x => { const a = phNorm(UI.bi(x.name)), b = clean(x); let sc = 0;
      const wd = new RegExp("^" + esc + "(s|x)?(\\s|$|[^a-z\u0590-\u05ff])");
      if (wd.test(b) || wd.test(a)) sc += 30; else if (b.startsWith(nn) || a.startsWith(nn)) sc += 15;
      else if (new RegExp("(^|[^a-z\u0590-\u05ff])" + esc).test(a)) sc += 5; else return -99;   // « œufs » n'est pas dans « bœuf »
      if (other.test(b)) sc -= 28;
      // « 6 œufs » = des œufs, pas des « œufs mayonnaise » : d'autres mots que le produit (hors taille, marque, %) = un autre produit
      const rest = b.replace(new RegExp("(^|\\s)" + esc + "\\S*"), " ").replace(/\[[^\]]*\]|\([^)]*\)/g, " ");
      if ((rest.match(/[a-z\u00e0-\u00ff\u0590-\u05ff]{3,}/g) || []).some(w => !/^(pack|lot|bio|frais|fraiche|frais|maxi|mini|grand|gros|petit|classique|nature|blanc|blancs|extra|tranche|tranches|bouteille|carton|boite|sachet|paquet)$/.test(w))) sc -= 12;
      // Plats tout prêts (traiteur, restaurant) : seulement si c'est exactement ce qui est écrit
      if (/traiteur|restaurant|resto|cafe/i.test(x.kind || "")) sc -= 10;
      if (!wantDiet && /diet|zero|light|דיאט|זירו|לייט/i.test(x.name)) sc -= 25;
      return sc - a.length / 40; };
  return score;
}
function magicFind(name) {
  const k = norm(name);
  if (!magicCache.has(k)) magicCache.set(k, (async () => {
    let prods = [];
    // « 6 œufs » : on cherche « œufs » (le nombre reste affiché sur la ligne)
    const q = String(name).replace(/^\d+\s*(x|×)?\s*/i, "").trim() || name;
    try { prods = (await Store.productsSearch(q)) || []; } catch (e) { /* les rayons suffisent */ }
    const score = mgScorer(q);
    const cands = prods.filter(x => !/restaurant|resto|cafe/i.test(x.kind || "") && score(x) > 0).sort((a, b) => score(b) - score(a)).slice(0, 12);
    // Un vrai produit d'un magasin seulement s'il correspond bien ; sinon les courses HOP! (pain, œufs…) passent devant
    return { cands, strong: !!cands.length && score(cands[0]) >= 25, r: rayonHits(q, 1)[0] || null };
  })());
  return magicCache.get(k);
}
const rayPrice = i => { const o = i.opt && i.opt[0], pr = i.p || (o && (o.p || o.pb)) || i.pb; return !pr ? 0 : Array.isArray(pr) ? priceMid(pr) : Number(pr) || 0; };
const mgShopName = code => { const x = (state.showcase || []).find(z => z.code === code); return x ? UI.bi(x.name) : ""; };
async function vitMagic(q, box, seq) {
  const items = parseList(q);
  const head = `<div class="mg-head"><b>${UI.esc(t("mgTitle"))}</b><small>${UI.esc(t("mgN", { n: items.length }))}</small></div>`;
  box.innerHTML = `<div class="mg">${head}${items.map(i => `<div class="mg-row wait"><span class="mg-pic"><i class="mg-spin"></i></span><span class="mg-txt"><b>${UI.esc(i.qty > 1 ? i.qty + " × " : "")}${UI.esc(i.name)}</b><small>${UI.esc(t("mgWait"))}</small></span></div>`).join("")}</div>`;
  box.classList.remove("hidden");
  const res = await Promise.all(items.map(i => magicFind(i.name)));
  if (seq !== findSeq) return;
  // Choix de départ (patron, 09/11) : tout chez le magasin principal (HOP! chez Carrefour) quand il l'a ; sinon le meilleur
  // produit d'un autre magasin (2ᵉ magasin, livraison en plus, annoncée) ; sinon les courses HOP! ; sinon « on le trouve »
  const lines = items.map((it, k) => ({ qty: it.qty, name: it.name, cands: res[k].cands, r: res[k].r, strong: res[k].strong, on: true }));
  state.magic = { id: Date.now(), q, open: -1, main: mgMainOf(lines), lines };
  lines.forEach(l => { l.pick = mgPickFor(l, state.magic.main); });
  renderMagic(true);
  UI.track("home_magic", { n: items.length });
  // (23/11, patron) Toute la liste dans tous nos magasins : le même article (code-barres) chez chacun, avec son vrai prix ;
  // ajouté aux choix de chaque ligne, le comparateur de la liste se remplit, « Tout ici » reprend la liste ailleurs en un toucher
  const mid = state.magic.id;
  if (Store.listCompare) Store.listCompare(items.map(i => i.name)).then(res => {
    const m = state.magic;
    if (!m || m.id !== mid || !Array.isArray(res)) return;
    res.forEach((g, k) => { const l = lines[k]; if (!g || !l || !Array.isArray(g.st)) return;
      g.st.forEach(x => { if (!x || !x.s || !(Number(x.p) > 0) || l.cands.some(c => c.code === x.s && c._full)) return;
        l.cands.push({ _full: true, bc: g.c, id: "full:" + x.s + ":" + g.c, code: x.s, name: g.fr || g.he, price: Number(x.p), photo: g.ph || "", shop: mgShopName(x.s) || d4Nm({ code: x.s, name: x.s }), kind: "epicerie" }); });
      if (!l.strong && !l.cands.some(c => !c._full) && l.pick !== "r") l.pick = mgPickFor(l, m.main);
    });
    if (box.isConnected && !box.classList.contains("hidden")) renderMagic(false);
  }).catch(() => {});
}
// Le magasin principal de la liste : le 1er magasin HOP! (Carrefour) qui a au moins un article, sinon celui qui en a le plus
function mgMainOf(lines) {
  const cnt = {};
  lines.forEach(l => [...new Set(l.cands.map(c => c.code))].forEach(c => { cnt[c] = (cnt[c] || 0) + 1; }));
  const hop = (CONFIG.hopShops || []).find(c => cnt[c]);
  return hop || Object.keys(cnt).sort((a, b) => cnt[b] - cnt[a])[0] || (CONFIG.hopShops || [])[0] || "";
}
function mgPickFor(l, main) {
  const i = main ? l.cands.findIndex(c => c.code === main) : -1;
  if (i >= 0) return i;
  return l.strong ? 0 : l.r ? "r" : l.cands.length ? 0 : "x";
}
// Le magasin d'une ligne : celui du produit choisi ; courses HOP! et « on le trouve » = le magasin principal
const mgCodeOf = (l, main) => (typeof l.pick === "number" ? l.cands[l.pick].code : main);
const mgShort = name => String(UI.bi(name || "")).split(" · ")[0].replace(/^HOP!\u200E?\s*(?:chez\s+|ב)/i, "").trim();
const mgSc = code => (state.showcase || []).find(z => z.code === code) || null;
// Livraison d'un 2ᵉ magasin : +10 ₪ s'il est à 2 km du magasin principal, sinon une course à part (son prix normal)
function mgFeeOf(code, main) {
  const a = mgSc(main), b = mgSc(code), d = a && b ? kmBetween(a, b) : null;
  return d != null && d <= addonKm() ? { price: addonPrice(), near: true } : { price: (b && proPrice(b)) || addonPrice(), near: d == null };
}
const mgLineCost = l => l.pick === "r" ? rayPrice(l.r.i) * l.qty : typeof l.pick === "number" ? Number(l.cands[l.pick].price) * l.qty : 0;
// Magasins qui ont TOUTE la liste : le total chez chacun (meilleur produit de ce magasin pour chaque article)
function mgShopsAll(lines) {
  const on = lines.filter(l => l.on);
  if (!on.length) return [];
  const codes = new Set(); on.forEach(l => l.cands.forEach(c => codes.add(c.code)));
  return [...codes].map(code => {
    let sum = 0;
    for (const l of on) { const i = typeof l.pick === "number" && l.cands[l.pick].code === code ? l.pick : l.cands.findIndex(c => c.code === code); if (i < 0) return null; sum += Number(l.cands[i].price) * l.qty; }
    return { code, sum, shop: (on.map(l => l.cands.find(c => c.code === code)).find(Boolean) || {}).shop || mgShopName(code) };
  }).filter(Boolean).sort((a, b) => a.sum - b.sum).slice(0, 3);
}
function renderMagic(anim) {
  const m = state.magic, box = $("#homeFindList");
  if (!m) return;
  const lines = m.lines, on = lines.filter(l => l.on), main = m.main;
  const sum = on.reduce((a, l) => a + mgLineCost(l), 0);
  const pic = (ph, white) => `<span class="mg-pic${white ? " white" : ""}">${ph}</span>`;
  const mainNm = mgShort(mgShopName(main) || (on.map(l => l.cands.find(c => c.code === main)).find(Boolean) || {}).shop) || t("mgRayShort");
  const row = (l, k) => {
    let picH, title, sub, price;
    if (typeof l.pick === "number") {
      const c = l.cands[l.pick], ph = UI.safeImg(c.photo);
      picH = pic(ph ? `<img src="${ph}"${UI.imgCors(ph)} alt="" loading="lazy" />` : "🛍️", ph && UI.extPic(ph));
      title = UI.esc(UI.bi(c.name)); sub = ""; price = `<bdi dir="ltr">${UI.esc(money(Number(c.price) * l.qty))}</bdi>`;
    } else if (l.pick === "r") {
      const ph = UI.safeImg(l.r.i.photo) || (l.r.i.img ? `img/qc/${l.r.i.img}.webp` : ""), v = rayPrice(l.r.i) * l.qty;
      picH = pic(ph ? `<img src="${ph}" alt="" loading="lazy" />` : UI.esc(l.r.i.e || "🛒"), true);
      title = UI.esc(phName(l.r.i)); sub = escHop(t("mgRayAt", { main: mainNm })); price = v ? `≈ <bdi dir="ltr">${UI.esc(money(v))}</bdi>` : "";
    } else { picH = pic("🛵"); title = UI.esc(l.name); sub = UI.esc(t("mgAnyAt", { main: mainNm })); price = ""; }
    const alts = l.cands.length + (l.r ? 1 : 0) > 1 || (l.cands.length && l.r);
    const open = m.open === k;
    const altRow = open ? `<div class="mg-alts">${l.cands.map((c, i) => { const ph = UI.safeImg(c.photo);
        return `<button type="button" class="mg-alt${l.pick === i ? " on" : ""}" data-mg-pick="${k}:${i}"><span class="fr-pic${ph && UI.extPic(ph) ? " white" : ""}">${ph ? `<img src="${ph}"${UI.imgCors(ph)} alt="" loading="lazy" />` : "🛍️"}</span><span class="fr-price"><bdi dir="ltr">${UI.esc(money(c.price))}</bdi></span><span class="fr-nm">${UI.esc(UI.bi(c.name))}</span><span class="mg-alt-shop">${escHop(UI.bi(c.shop))}</span></button>`; }).join("")}
        ${l.r ? `<button type="button" class="mg-alt${l.pick === "r" ? " on" : ""}" data-mg-pick="${k}:r"><span class="fr-pic white">${UI.safeImg(l.r.i.photo) || l.r.i.img ? `<img src="${UI.safeImg(l.r.i.photo) || `img/qc/${l.r.i.img}.webp`}" alt="" loading="lazy" />` : UI.esc(l.r.i.e || "🛒")}</span><span class="fr-price">${rayPrice(l.r.i) ? `≈ <bdi dir="ltr">${UI.esc(money(rayPrice(l.r.i)))}</bdi>` : "&nbsp;"}</span><span class="fr-nm">${UI.esc(phName(l.r.i))}</span><span class="mg-alt-shop">${escHop(mainNm)}</span></button>` : ""}
        <button type="button" class="mg-alt${l.pick === "x" ? " on" : ""}" data-mg-pick="${k}:x"><span class="fr-pic"><i>🛵</i></span><span class="fr-price">&nbsp;</span><span class="fr-nm">${UI.esc(t("mgLetHop"))}</span><span class="mg-alt-shop">${escHop(mainNm)}</span></button></div>` : "";
    return `<div class="mg-item${open ? " open" : ""}${m.flash === k ? " flash" : ""}" data-mg-k="${k}"><div class="mg-row${anim ? "" : " still"}" style="--d:${k * 90}ms">
      <button type="button" class="mg-main" data-mg-row="${k}">${picH}<span class="mg-txt"><b>${title}</b>${sub || alts ? `<small>${sub}${sub && alts ? " · " : ""}${alts ? `<u>${UI.esc(t(open ? "mgClose" : "mgChange"))}</u>` : ""}</small>` : ""}</span></button>
      <span class="mg-side"><span class="mg-price">${price}</span><span class="mg-qty"><button type="button" data-mg-qty="${k}:-1" aria-label="−">${l.qty > 1 ? "−" : "✕"}</button><b>${l.qty}</b><button type="button" data-mg-qty="${k}:1" aria-label="+">+</button></span></span>
    </div>${altRow}</div>`;
  };
  // Un bloc par magasin : le magasin principal d'abord (avec les courses HOP!), puis chaque autre magasin, sa livraison en plus dite
  const groups = [];
  lines.forEach((l, k) => { if (!l.on) return; const c = mgCodeOf(l, main) || ""; let g = groups.find(x => x.code === c); if (!g) groups.push(g = { code: c, ks: [] }); g.ks.push(k); });
  groups.sort((a, b) => (b.code === main) - (a.code === main));
  // (même prix que le panier : celui du magasin principal, achat compris pour les boutiques HOP!)
  const fee = (mgSc(main) && proPrice(mgSc(main))) || Pricing.cityToCity(CONFIG, CONFIG.homeCity, CONFIG.homeCity);
  let fees = 0;
  const blocks = groups.map(g => {
    const sc = mgSc(g.code), logo = sc && UI.safeImg(sc.logo), isMain = g.code === main || !g.code;
    const nm = isMain ? mainNm : mgShort(mgShopName(g.code) || (lines[g.ks[0]].cands[lines[g.ks[0]].pick] || {}).shop);
    const n = g.ks.reduce((a, k) => a + lines[k].qty, 0), f = isMain ? null : mgFeeOf(g.code, main);
    if (f) fees += f.price;
    const canMove = !isMain && g.ks.some(k => lines[k].r || lines[k].cands.some(c => c.code === main));
    return `<section class="mg-g${isMain ? " main" : " other"}"><div class="mg-gh"><span class="mg-gl">${logo ? `<img src="${logo}" alt="" />` : "🛒"}</span>
        <span class="mg-gn"><b>${escHop(nm)}</b><small>${UI.esc(t(n === 1 ? "mgN1" : "mgN", { n }))}${isMain ? ` · ${UI.esc(t("mgDelFrom", { fee: money(fee) }))}` : ""}</small></span>
        ${g.code ? `<button type="button" class="mg-enter" data-mg-enter="${UI.esc(g.code)}">${UI.esc(t("mgEnter"))}</button>` : ""}</div>
      ${isMain ? "" : `<p class="mg-why">➕ ${escHop(t(f.near ? "mgOtherNear" : "mgOtherFar", { main: mainNm, fee: money(f.price) }))}${canMove ? ` <button type="button" class="mg-move" data-mg-move="${UI.esc(g.code)}">${escHop(t("mgMoveMain", { main: mainNm }))}</button>` : ""}</p>`}
      ${g.ks.map(k => row(lines[k], k)).join("")}</section>`;
  }).join("");
  const n = on.reduce((a, l) => a + l.qty, 0), others = groups.filter(g => g.code && g.code !== main);
  const r1 = x => Math.round(x * 10) / 10;
  const sumH = on.length ? `<div class="mg-sum2">
      <div><span>${UI.esc(t("mgSumArt"))}</span><b>≈ <bdi dir="ltr">${UI.esc(money(r1(sum)))}</bdi></b></div>
      <div><span>${UI.esc(t("mgSumDel", { name: mainNm }))}</span><b>${UI.esc(t("mgFrom", { fee: money(fee) }))}</b></div>
      ${others.map(g => { const f = mgFeeOf(g.code, main); return `<div><span>${escHop(t("mgSumAdd", { name: mgShort(mgShopName(g.code) || (lines[g.ks[0]].cands[lines[g.ks[0]].pick] || {}).shop) }))}</span><b>+<bdi dir="ltr">${UI.esc(money(f.price))}</bdi></b></div>`; }).join("")}
      <div class="tot"><span>${UI.esc(t("gtTotal"))}</span><b>≈ <bdi dir="ltr">${UI.esc(money(r1(sum + fee + fees)))}</bdi></b></div>
      <small>${UI.esc(t("gtTicket"))}</small></div>` : "";
  // Comparateur de toute la liste (patron 22/11 : « toute la liste chez Rami Lévy, c'est moins cher ») : pour chaque magasin,
  // le bon produit de chaque ligne, le total, et « Tout chez … » en un toucher
  const cmpL = (() => {
    if (on.length < 2) return "";
    const codes = [...new Set(on.flatMap(l => l.cands.map(c => c.code)))].filter(c => c && c !== "LAHAV");
    // (le même article partout : le produit « code-barres » d'abord, sinon le produit de ce magasin)
    const rows = codes.map(code => { let tot = 0, got = 0;
      on.forEach(l => { const c = l.cands.find(x => x.code === code && x._full) || l.cands.find(x => x.code === code); if (c && Number(c.price) > 0) { tot += Number(c.price) * l.qty; got++; } });
      return { code, tot: Math.round(tot * 10) / 10, got }; })
      .filter(r => r.got >= Math.max(2, Math.ceil(on.length * 0.6))).sort((a, b) => (b.got - a.got) || (a.tot - b.tot)).slice(0, 5);
    if (rows.length < 2) return "";
    const best = rows.filter(r => r.got === rows[0].got).sort((a, b) => a.tot - b.tot)[0];
    const same = rows.filter(r => r.got === best.got), save = Math.round((Math.max(...same.map(r => r.tot)) - best.tot) * 10) / 10;
    return `<section class="mg-cmp"><div class="mg-cmp-h"><b>${UI.esc(t("mgCmpT"))}</b><small>${UI.esc(save > 0 ? t("mgCmpSave", { gap: money(save), name: d4Nm({ code: best.code, name: mgShopName(best.code) }) }) : t("mgCmpS"))}</small></div>${rows.map(r => {
      const sc = mgSc(r.code), logo = sc && UI.safeImg(sc.logo), cur = r.code === main;
      return `<div class="mg-cmp-r${r === best ? " best" : ""}${cur ? " cur" : ""}"><span class="mg-gl">${logo ? `<img src="${logo}" alt="" />` : "🛒"}</span>
        <span class="mg-cmp-t"><b>${UI.esc(d4Nm({ code: r.code, name: mgShopName(r.code) }))}</b><small>${UI.esc(t("mgCmpGot", { got: r.got, n: on.length }))}${r === best ? ` · <em>${UI.esc(t("cmpLo"))}</em>` : ""}</small></span>
        <span class="mg-cmp-p"><bdi dir="ltr">${UI.esc(money(r.tot))}</bdi></span>
        ${cur ? `<span class="mg-cmp-on">✓</span>` : `<button type="button" class="mg-cmp-go" data-mg-all="${UI.esc(r.code)}">${UI.esc(t("mgCmpGo"))}</button>`}</div>`; }).join("")}</section>`;
  })();
  box.innerHTML = `<div class="mg"><div class="mg-head"><b>${UI.esc(t("mgTitle"))}</b><small>${UI.esc(t("mgN", { n }))}</small></div>
    ${cmpL}
    <div class="mg-list">${blocks || `<p class="fi-none">${UI.esc(t("mgEmpty"))}</p>`}</div>
    <div class="mg-add" data-mg-add><input type="text" enterkeyhint="done" autocomplete="off" placeholder="${UI.esc(t("mgAddPh"))}" aria-label="${UI.esc(t("mgAddBtn"))}" /><button type="button" data-mg-add-go>${UI.esc(t("mgAddBtn"))}</button></div>
    <div class="mg-sugg hidden" data-mg-sugg></div>
    ${m.flash != null && lines[m.flash] ? (l => { const c = typeof l.pick === "number" ? l.cands[l.pick] : null, ph = c ? UI.safeImg(c.photo) : l.pick === "r" ? (UI.safeImg(l.r.i.photo) || (l.r.i.img ? `img/qc/${l.r.i.img}.webp` : "")) : "";
      const nm = c ? UI.bi(c.name) : l.pick === "r" ? phName(l.r.i) : l.name, at = mgShort(c ? c.shop : mgShopName(main)) || mainNm;
      return `<div class="mg-added" role="status"><span class="mg-pic white">${ph ? `<img src="${ph}"${UI.imgCors(ph)} alt="" />` : "🛍️"}</span><span><b>✓ ${UI.esc(t("mgAddedT"))}</b><small>${UI.esc(nm)} · ${escHop(t("mgAt", { shop: at }))}</small></span></div>`; })(lines[m.flash]) : ""}
    ${sumH}
    ${on.length ? `<div class="mg-acts"><button type="button" class="mg-go" data-mg-go>${escHop(t(others.length ? "mgGoMulti" : "mgGoAt", { name: mainNm, n: others.length + 1 }))}</button></div>
    <a class="mg-wa" data-wa-list data-wa-from="magic" href="#" target="_blank" rel="noopener">${UI.esc(t("mgWa"))}</a>` : ""}</div>`;
  box.classList.remove("hidden");
  if (m.flash != null) {
    const it = box.querySelector(`.mg-item[data-mg-k="${m.flash}"]`);
    if (it) requestAnimationFrame(() => nativeScrollIntoView.call(it, { block: "nearest", behavior: "smooth" }));
    m.flash = null;
  }
}
// « ➕ Ajouter un article » sous la liste : n'importe quel produit de n'importe quel magasin (ou des courses HOP!),
// cherché comme le reste ; les choix déjà faits (quantités, magasins) ne bougent pas
async function mgAdd(txt) {
  const m = state.magic, items = parseList(txt).length ? parseList(txt) : [{ qty: 1, name: txt }];
  if (!m || !items.length) return;
  const res = await Promise.all(items.map(i => magicFind(i.name)));
  if (state.magic !== m) return;
  items.forEach((it, k) => { const l = { qty: it.qty, name: it.name, cands: res[k].cands, r: res[k].r, strong: res[k].strong, on: true }; if (!m.main) m.main = mgMainOf([l]); l.pick = mgPickFor(l, m.main); m.lines.push(l); });
  m.flash = m.lines.length - 1;
  const inp = $("#homeFind"); inp.value = inp.value.trim().replace(/[,،;]\s*$/, "") + ", " + txt; m.q = inp.value;
  renderMagic(false);
  UI.track("home_magic_add", { n: items.length });
}
function mgAddGo(f) {
  const inp = f.querySelector("input"), v = inp.value.trim();
  if (norm(v).length < 2) return inp.focus();
  inp.value = ""; inp.disabled = true;
  mgAdd(v).finally(() => { const i2 = $("#homeFindList [data-mg-add] input"); if (i2) i2.disabled = false; });
}
// En tapant l'article : les produits des magasins qui l'ont (photo, magasin, prix), les courses HOP!, ou « Hoppy choisit »
// (patron, 09/11) ; un toucher l'ajoute à la liste avec ce magasin-là
let mgSugT = null, mgSug = null;
function mgSuggest(v) {
  const box = $("#homeFindList [data-mg-sugg]");
  if (!box) return;
  if (norm(v).length < 2) { mgSug = null; box.classList.add("hidden"); box.innerHTML = ""; return; }
  magicFind(v).then(res => {
    const inp = $("#homeFindList [data-mg-add] input");
    if (!inp || inp.value.trim() !== v || !box.isConnected) return;
    mgSug = { q: v, cands: res.cands, r: res.r };
    const row = (attr, ph, white, name, sub, price) => `<button type="button" class="mg-row still mg-sug" ${attr}><span class="mg-pic${white ? " white" : ""}">${ph}</span><span class="mg-txt"><b>${name}</b><small>${sub}</small></span><span class="mg-price">${price}</span></button>`;
    const html = res.cands.slice(0, 6).map((c, i) => { const ph = UI.safeImg(c.photo);
        return row(`data-mg-sug="${i}"`, ph ? `<img src="${ph}"${UI.imgCors(ph)} alt="" loading="lazy" />` : "🛍️", ph && UI.extPic(ph), UI.esc(UI.bi(c.name)), escHop(t("mgAt", { shop: UI.bi(c.shop) })), `<bdi dir="ltr">${UI.esc(money(c.price))}</bdi>`); }).join("")
      + (res.r ? (() => { const i = res.r.i, ph = UI.safeImg(i.photo) || (i.img ? `img/qc/${i.img}.webp` : ""), pr = rayPrice(i);
          return row(`data-mg-sug="r"`, ph ? `<img src="${ph}" alt="" loading="lazy" />` : UI.esc(i.e || "🛒"), true, UI.esc(phName(i)), escHop(t("mgRay")), pr ? `≈ <bdi dir="ltr">${UI.esc(money(pr))}</bdi>` : ""); })() : "")
      + row(`data-mg-sug="x"`, "🛵", false, UI.esc(v), UI.esc(t("mgAny")), "");
    box.innerHTML = html; box.classList.remove("hidden");
  });
}
$("#homeFindList").addEventListener("input", e => {
  const inp = e.target.closest("[data-mg-add] input");
  if (!inp) return;
  clearTimeout(mgSugT); mgSugT = setTimeout(() => mgSuggest(inp.value.trim()), 250);
});
$("#homeFindList").addEventListener("click", e => {
  const b = e.target.closest("[data-mg-sug]"), m = state.magic;
  if (!b || !m || !mgSug) return;
  e.preventDefault(); e.stopPropagation();
  const v = b.dataset.mgSug, s = mgSug, p = parseList(s.q)[0] || { qty: 1, name: s.q };
  m.lines.push({ qty: p.qty, name: p.name, cands: s.cands, r: s.r, pick: v === "r" || v === "x" ? v : Number(v), on: true });
  m.flash = m.lines.length - 1;
  const inp = $("#homeFind"); inp.value = inp.value.trim().replace(/[,،;]\s*$/, "") + ", " + s.q; m.q = inp.value;
  mgSug = null;
  renderMagic(false);
  UI.track("home_magic_add", { n: 1, pick: v });
}, true);
$("#homeFindList").addEventListener("keydown", e => { const f = e.key === "Enter" && e.target.closest("[data-mg-add]"); if (f) { e.preventDefault(); clearTimeout(mgSugT); mgSugT = null; mgSug = null; mgAddGo(f); } });
$("#homeFindList").addEventListener("click", e => { const b = e.target.closest("[data-mg-add-go]"); if (b) mgAddGo(b.closest("[data-mg-add]")); });
// La liste telle que le livreur la lira (produit, magasin, prix indicatif)
function mgText() {
  return state.magic.lines.filter(l => l.on).map(l => {
    const q = l.qty > 1 ? l.qty + " × " : "";
    if (typeof l.pick === "number") { const c = l.cands[l.pick]; return `${q}${UI.bi(c.name)} (${UI.bi(c.shop)}, ${money(Number(c.price) * l.qty)})`; }
    if (l.pick === "r") return `${q}${phName(l.r.i)}`;
    return `${q}${l.name}`;
  }).join("\n");
}
$("#homeFindList").addEventListener("click", e => {
  const m = state.magic;
  if (!m || !e.target.closest(".mg")) return;
  const row = e.target.closest("[data-mg-row]"), pk = e.target.closest("[data-mg-pick]"), qt = e.target.closest("[data-mg-qty]"), sh = e.target.closest("[data-mg-shop]");
  if (row) { const k = Number(row.dataset.mgRow), l = m.lines[k]; if (l.cands.length + (l.r ? 1 : 0) >= 1) { m.open = m.open === k ? -1 : k; renderMagic(false); } return; }
  if (pk) { const [k, v] = pk.dataset.mgPick.split(":"); m.lines[k].pick = v === "r" || v === "x" ? v : Number(v); m.open = -1; renderMagic(false); return; }
  if (qt) { const [k, d] = qt.dataset.mgQty.split(":").map(Number), l = m.lines[k]; l.qty += d; if (l.qty < 1) { l.on = false; l.qty = 1; } l.qty = Math.min(20, l.qty); renderMagic(false); return; }
  if (sh) return magicToCart(sh.dataset.mgShop);
  // « Tout prendre chez Carrefour à la place » : les articles de ce 2ᵉ magasin passent chez le magasin principal (son produit,
  // sinon les courses HOP! qu'il prend là-bas) : plus de livraison en plus
  const all = e.target.closest("[data-mg-all]");
  if (all) { m.main = all.dataset.mgAll; m.lines.forEach(l => { const i = l.cands.findIndex(c => c.code === m.main && c._full); l.pick = i >= 0 ? i : mgPickFor(l, m.main); }); UI.track("mg_all_at", { shop_code: m.main }); renderMagic(false); return magicToCart(m.main, true); }
  const mv = e.target.closest("[data-mg-move]");
  if (mv) { m.lines.forEach(l => { if (l.on && mgCodeOf(l, m.main) === mv.dataset.mgMove) { const i = l.cands.findIndex(c => c.code === m.main); l.pick = i >= 0 ? i : l.r ? "r" : "x"; } }); renderMagic(false); return; }
  // « Entrer » dans un magasin de la liste : toute la commande est préparée (rien ne se perd), on arrive dans ce magasin
  const en = e.target.closest("[data-mg-enter]");
  if (en) return magicEnter(en.dataset.mgEnter);
  if (e.target.closest("[data-mg-go]")) {
    // La commande part chez le magasin principal (ex. HOP! chez Carrefour) : ses articles dans son panier, les courses HOP!
    // dans la précision pour lui ; les autres magasins sont gardés et partent avec (livraison en plus annoncée)
    const has = m.lines.some(l => l.on && typeof l.pick === "number");
    if (m.main && (has || mgSc(m.main))) return magicToCart(m.main, true);
    return startFreeOrder(mgText());
  }
});
// Téléphone : toucher la liste ne ferme pas le clavier (sinon la page bouge sous le doigt et le toucher tombe à côté)
$("#homeFindList").addEventListener("mousedown", e => { if (e.target.closest("button")) e.preventDefault(); });
async function magicEnter(code) {
  const m = state.magic;
  if (!m) return;
  if (!m.main || code === m.main) return magicToCart(code, true);
  await magicToCart(m.main, true, true);
  $("#cartSheet").classList.add("hidden");
  state.shopDir = ""; await loadShop(code);
}
async function magicToCart(code, withRest, quiet) {
  const m = state.magic;
  if (!m || !code) return;
  const on = m.lines.filter(l => l.on);
  // La liste renvoyée une 2ᵉ fois (retour en arrière, puis « Commander ») : ce qu'elle avait mis la 1re fois est remplacé, pas ajouté
  if (m.sent) {
    (m.sent.ids || []).forEach(id => { delete state.cart[id]; });
    Object.entries(m.sent.multi || {}).forEach(([oc, ids]) => { const x = state.multi[oc]; if (!x) return; ids.forEach(id => { delete x.cart[id]; }); x.lines = []; x.count = Object.values(x.cart).reduce((a, q) => a + q, 0); if (!x.count) delete state.multi[oc]; });
  }
  m.sent = { ids: [], multi: {} };
  // Chaque article va là où on l'a trouvé (patron, 08/11) :
  //  1. produit de ce magasin → son panier ;
  //  2. produit d'un AUTRE magasin sur HOP! → le panier de cet autre magasin (gardé : commande en plusieurs magasins) ;
  //  3. sinon (courses HOP!, rien de précis) → d'abord le catalogue de ce magasin, puis « à prendre aussi » au plus
  //     près par le livreur, avec l'équivalent trouvé, sa photo et son prix indicatif (rien ne se perd).
  const mine = [], others = {}, left = [], fullMine = [];
  on.forEach(l => {
    const i = typeof l.pick === "number" && l.cands[l.pick].code === code ? l.pick : l.cands.findIndex(c => c.code === code);
    if (i >= 0 && l.cands[i]._full) { fullMine.push({ c: l.cands[i], qty: l.qty }); return; }
    if (i >= 0) { mine.push({ id: l.cands[i].id, qty: l.qty }); return; }
    const c = withRest && typeof l.pick === "number" ? l.cands[l.pick] : null;
    if (c && c.code && c.code !== code && !c._full) { (others[c.code] = others[c.code] || []).push({ c, qty: l.qty }); return; }
    if (withRest) left.push(l);
  });
  // (la liste et le texte restent : un retour en arrière vers l'accueil les remontre tels quels)
  $("#homeFindList").classList.add("hidden"); $("#homeFind").blur();
  state.findItem = null; state.cgQNext = ""; state.shopDir = "";
  UI.track("home_magic_cart", { shop_code: code, n: mine.length });
  await loadShop(code);
  if (!state.shop) return;
  const have = new Set(cgProducts().filter(p => p.available).map(p => p.id));
  mine.forEach(w => { if (have.has(w.id)) { state.cart[w.id] = Math.min(50, (state.cart[w.id] || 0) + w.qty); m.sent.ids.push(w.id); } });
  // Les autres magasins : leur panier est gardé, prêt à valider après (livraison +10 ₪ s'il est proche)
  Object.entries(others).forEach(([oc, list]) => {
    const sc = (state.showcase || []).find(x => x.code === oc) || null, nm = String(UI.bi(list[0].c.shop || (sc && sc.name) || oc));
    const prev = state.multi[oc] || { cart: {}, lines: [], count: 0, total: 0 };
    list.forEach(({ c, qty }) => { prev.cart[c.id] = Math.min(50, (prev.cart[c.id] || 0) + qty); prev.lines.push({ n: UI.bi(c.name), q: qty, ph: UI.safeImg(c.photo) || "" }); prev.count += qty; prev.total += (Number(c.price) || 0) * qty; (m.sent.multi[oc] = m.sent.multi[oc] || []).push(c.id); });
    state.multi[oc] = Object.assign(prev, { code: oc, name: nm, short: nm.split(" · ")[0], lat: sc && sc.lat, lon: sc && sc.lon, price: sc ? proPrice(sc) : null, mods: prev.mods || {}, note: prev.note || "", at: Date.now() });
  });
  if (Object.keys(others).length) multiSave();
  // Le reste : d'abord dans le catalogue de ce magasin, sinon « à prendre aussi » au plus près
  const avail = cgProducts().filter(p => p.available), extra = [];
  fullMine.forEach(({ c, qty }) => extra.push({ n: String(UI.bi(c.name)), q: qty, p: Number(c.price) * qty, ph: UI.safeImg(c.photo) || "", e: "🛒" }));
  left.forEach(l => {
    const q = String(l.name).replace(/^\d+\s*(x|×)?\s*/i, "").replace(/^(du|de la|de l'|des|un|une|le|la|les|d')\s*/i, "").trim() || l.name;
    const sc = mgScorer(q), best = avail.map(p => [p, sc(p)]).filter(x => x[1] > 0).sort((a, b) => b[1] - a[1])[0];
    if (best) { state.cart[best[0].id] = Math.min(50, (state.cart[best[0].id] || 0) + l.qty); return; }
    const r = l.pick === "r" && l.r ? l.r.i : (l.r && l.pick !== "x" ? l.r.i : null);
    extra.push({ n: r ? phName(r) : l.name, q: l.qty, p: r ? rayPrice(r) * l.qty : 0, ph: r ? (UI.safeImg(r.photo) || (r.img ? `img/qc/${r.img}.webp` : "")) : "", e: r ? r.e || "" : "" });
  });
  state.extras = extra;
  if (extra.length && form.shop_order) {
    const cur = form.shop_order.value.trim().split("\n").filter(x => x && !x.startsWith(t("mgAlso"))).join("\n");
    const lines = extra.map(x => `${x.q > 1 ? x.q + " × " : ""}${x.n}${x.p ? ` (≈ ${money(x.p)})` : ""}`);
    form.shop_order.value = (cur ? cur + "\n" : "") + t("mgAlso") + "\n" + lines.join("\n");
    form.shop_order.dispatchEvent(new Event("input", { bubbles: true }));
  }
  renderCatalog(); renderQuote(); saveDraft(); cartPersist();
  if (cartCount() && !quiet) setTimeout(openCart, 250);
}
// Retour en arrière vers l'accueil après « Commander cette liste » : la liste de Hoppy revient telle qu'on l'avait laissée
function magicBack() {
  const m = state.magic;
  if (!m || !m.sent || !VIT) return;
  const inp = $("#homeFind");
  if (!inp.value.trim()) inp.value = m.q;
  renderMagic(false);
}
// Vitrine : dès qu'on écrit, la recherche remonte en haut de l'écran (les résultats ont toute la place)
// Exemples à toucher sous la recherche (patron, 20/11 : 0 recherche en 24 h) : un toucher lance la recherche
(function () {
  if (!VIT) return;
  const find = $("#homeFind") && $("#homeFind").closest(".sc-find"); if (!find || document.getElementById("vitTry")) return;
  const d = document.createElement("div"); d.id = "vitTry"; d.className = "vit-try";
  const paint = () => { d.innerHTML = `<small>${UI.esc(t("vitTry"))}</small>` + (t("vitTryList") || []).map(x => `<button type="button" data-vit-try="${UI.esc(x)}">${UI.esc(x)}</button>`).join(""); };
  // (la recherche est déplacée dans le haut de la vitrine après le démarrage : les exemples la suivent)
  const place = () => { if (find.nextElementSibling !== d) find.after(d); };
  paint(); place(); [300, 1200, 3000].forEach(ms => setTimeout(place, ms));
  window.addEventListener("hop:lang", paint);
  d.addEventListener("click", e => { const b = e.target.closest("[data-vit-try]"); if (!b) return; const inp = $("#homeFind"); inp.value = b.dataset.vitTry; UI.track("home_try", { q: b.dataset.vitTry }); homeFind(inp.value); vitFindTop(); });
})();
function vitFindTop() {
  if (!VIT) return;
  const inp = $("#homeFind"), bar = document.querySelector(".topbar");
  const y = inp.getBoundingClientRect().top + window.scrollY - ((bar && bar.offsetHeight) || 0) - 12;
  if (Math.abs(window.scrollY - y) > 8) window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
}
$("#homeFind").addEventListener("focus", () => setTimeout(vitFindTop, 120));
$("#homeFind").addEventListener("input", vitFindTop);
$("#homeFind").addEventListener("keydown", e => {
  if (e.key !== "Enter" || !VIT) return;
  e.preventDefault();
  const q = e.target.value.trim();
  if (norm(q).length < 2) return;
  if (parseList(q).length >= 2 && state.magic) return startFreeOrder(mgText());
  // « cigarettes » + Entrée : le petit catalogue de cigarettes, pas la case « Autre chose ? »
  const ch = rayonCatHit(q);
  if (ch) { $("#homeFindList").classList.add("hidden"); e.target.blur(); return goRayonFind(ch.r, q); }
  // (patron 25/11) « pressing » + Entrée : un de nos commerces correspond (nom, métier, mots du métier) → on ouvre sa page, pas la course libre
  const hit = (state.showcase || []).map(s => ({ s, d: shopFindScore(s, q) })).filter(x => x.d >= 0 && x.d <= 1).sort((x, y) => x.d - y.d)[0];
  if (hit) { const btn = $("#homeFindList").querySelector(`button[data-find-pro="${CSS.escape(hit.s.code)}"]:not([data-find-q]):not([data-find-item])`);
    if (btn) { e.target.blur(); return btn.click(); } }
  startFreeOrder(q);
});
$("#homeFind").addEventListener("focus", e => { if (norm(e.target.value).length >= 2) homeFind(e.target.value); });
// (toucher une idée sous la recherche, « Ma liste de courses »… ouvre la liste : elle ne doit pas se refermer aussitôt)
document.addEventListener("click", e => { if (!(e.composedPath ? e.composedPath() : [e.target]).some(n => n.classList && (n.classList.contains("sc-find") || n.classList.contains("vit-ideas")))) $("#homeFindList").classList.add("hidden"); });
// Retoucher la recherche déjà remplie (même sans quitter le champ) : la liste revient
$("#homeFind").addEventListener("click", e => { if (norm(e.target.value).length >= 2 && $("#homeFindList").classList.contains("hidden")) homeFind(e.target.value); });
$("#homeFindList").addEventListener("click", e => {
  if (e.target.closest("[data-find-any]")) return startFreeOrder($("#homeFind").value.trim());
  if (e.target.closest(".mg")) return;
  const ry = e.target.closest("[data-find-ray]");
  if (ry) { const r = Rayons.byId(ry.dataset.findRay); $("#homeFindList").classList.add("hidden"); if (r) goRayonFind(r, $("#homeFind").value.trim()); return; }
  const b = e.target.closest("[data-find-pro]");
  if (!b) return;
  state.findItem = b.dataset.findItem || null;
  state.findOpen = !!b.dataset.findOpen;
  state.cgQNext = b.dataset.findQ || "";
  $("#homeFindList").classList.add("hidden");
  state.shopDir = ""; loadShop(b.dataset.findPro);
});
$("#homePro").addEventListener("click", e => {
  const f = e.target.closest("[data-fav]");
  if (f) { e.stopPropagation(); toggleFav(f.dataset.fav); }
}, true);
$("#homePro").addEventListener("keydown", e => { const c = e.target.closest("[data-pro]"); if (c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); c.click(); } });
async function loadShowcase() {
  // La dernière liste gardée sur le téléphone s'affiche tout de suite ; la base la remplace dès qu'elle répond
  if (!state.showcase.length) { try { const kept = JSON.parse(localStorage.getItem("livraison.showcase.v1") || "null"); if (Array.isArray(kept) && kept.length) { state.showcase = kept; renderShowcase(); } } catch (e) { /* ignore */ } }
  try { state.showcase = (await Store.shopsShowcase()) || []; } catch (e) { /* base lente : on garde ce qui est affiché */ }
  if (home.map && restos.layer) drawRestos();   // les logos des partenaires sur la carte
  renderShowcase();
  loadPromos();
}

// Bandeau « 🔥 Les promos du moment » (patron, 10/11) : les plus grosses promos de nos boutiques (Rami Lévy, BOOOM…),
// qui défilent toutes seules sous les grands bandeaux ; un toucher ouvre la boutique ET la fiche du produit.
// Intelligent : selon l'heure (matin : café, lait, pain… ; midi : pâtes, riz… ; soir : snacks, boissons…), sans ce qui
// est déjà au panier, et jamais trois fois de suite la même boutique. Il s'arrête quand on le touche ou qu'on ne le voit pas.
const promo = { list: [], timer: null, hold: 0, seen: false, shop: "", fixed: null, bad: new Set() };
const PROMO_TIME = [[6, 11, /caf[ée]|\blait\b|c[ée]r[ée]ales|muesli|\bpain|beurre|confiture|\bth[ée]\b|yaourt|קפה|חלב|דגני|לחם|חמאה|ריבה|תה|יוגורט/i],
  [11, 16, /p[aâ]tes|\briz\b|thon|sauce|schnitzel|houmous|salade|nouilles|פסטה|אורז|טונה|רוטב|שניצל|חומוס|סלט|אטריות/i],
  [16, 24, /chips|chocolat|bonbons?|glace|boisson|coca|soda|biscuit|gaufrette|maltesers|kinder|צ'יפס|שוקולד|סוכריות|גלידה|משקה|קולה|עוגיות|במבה|וופל/i],
  [0, 6, /chips|chocolat|glace|boisson|biscuit|צ'יפס|שוקולד|גלידה|משקה|עוגיות/i]];
function promoOrder(list) {
  const h = new Date().getHours(), rx = (PROMO_TIME.find(([a, b]) => h >= a && h < b) || [])[2];
  const cart = new Set(Object.keys(state.cart || {}).filter(k => state.cart[k] > 0));
  // Mis en avant par le patron (« pin ») : toujours en tête, photo de l'appli (img/…) acceptée
  const pins = (list || []).filter(x => x && x.pin && x.id && x.ph && !cart.has(x.id));
  const scored = (list || []).filter(x => x && !x.pin && x.id && x.ph && UI.extPic(x.ph) && !cart.has(x.id))
    .map(x => ({ x, s: Number(x.off || 0) + (rx && rx.test(`${x.name} ${x.cat || ""}`) ? 25 : 0) })).sort((a, b) => b.s - a.s).map(o => o.x);
  // Pas trois fois de suite la même boutique : on intercale
  const out = pins.slice(), rest = scored.slice();
  while (rest.length && out.length < 20) {
    const last2 = out.slice(-2).map(x => x.code);
    let k = rest.findIndex(x => !(last2.length === 2 && last2[0] === x.code && last2[1] === x.code));
    if (k < 0) k = 0;
    out.push(rest.splice(k, 1)[0]);
  }
  return out;
}
// ===== Nouveau concept (patron, 19/11 : « un truc de folie, comme une vraie boutique ») ==================================
// En haut de l'accueil : « Les promos du moment » avec le nombre de promos et de magasins, un filtre par magasin (logo),
// de grandes cartes (photo sur le fond pastel du magasin, remise, prix barré, logo du magasin) qui défilent toutes seules
// avec une barre de progression façon « stories », et un « + » qui ajoute tout de suite au panier de ce magasin.
const HP_TINT = { HOPRAMILEVY: "#FDEDEE", HOPVICTORY: "#E9F6EE", HOPCARREFOUR: "#EAF0FB", HOPBOOOM: "#FFF7D9", HOPMAXSTOCK: "#FDECEC", HOPPANZER: "#F6EEE8" };
const HP_MS = 3800;
const deEnt = s => String(s || "").replace(/&#x27;|&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, "&");
// Toutes les promos (la liste complète « Tout voir » si on l'a, sinon celles de l'accueil), le patron d'abord
function hpItems() {
  const cart = new Set(Object.keys(state.cart || {}).filter(k => state.cart[k] > 0));
  const pins = promo.list.filter(x => x.pin).map(x => ({ id: x.id, code: x.code, name: x.name, p: Number(x.price), o: x.old ? Number(x.old) : null, l: 1, ph: x.ph, pin: true, label: x.label, label_he: x.label_he }));
  let rest;
  if (pa.data) {
    const h = new Date().getHours(), rx = (PROMO_TIME.find(([a, b]) => h >= a && h < b) || [])[2];
    rest = paItems().filter(x => x.f && !cart.has(x.id) && !pins.some(y => y.id === x.id))
      .map(x => ({ x, s: Number(x.f) + (rx && rx.test(`${x.name} ${x.cat}`) ? 25 : 0) })).sort((a, b) => b.s - a.s).map(o => o.x);
  } else rest = promo.list.filter(x => !x.pin).map(x => ({ id: x.id, code: x.code, name: x.name, p: Number(x.price), o: x.old ? Number(x.old) : null, l: Number(x.lot) > 1 ? Number(x.lot) : 1, f: x.off, ph: x.ph }));
  return { pins, rest };
}
// (patron, 21/11 : « ça met beaucoup trop de temps avant d'arriver ») : les premières cartes ont une photo rapide (photos de
// l'appli ou de Carrefour, pas celles du site Rami Lévy, lentes), une photo qui ne charge pas retire sa carte, et l'ordre
// affiché ne change plus quand la liste complète arrive (avant : tout se remélangeait et les photos recommençaient à charger)
const pzSlow = x => /rami-levy\.co\.il/.test(x.ph || "");
function hpList() {
  const { pins, rest } = hpItems(), sel = promo.shop || "";
  const ok = x => x && !promo.bad.has(x.id);
  const r = rest.filter(x => ok(x) && (!sel || x.code === sel)), out = pins.filter(x => ok(x) && (!sel || x.code === sel));
  if (!sel && promo.fixed) {
    promo.fixed.forEach(id => { const k = r.findIndex(x => x.id === id); if (k >= 0 && !out.some(x => x.id === id)) out.push(r.splice(k, 1)[0]); });
  } else if (!sel) {
    // 3 premières cartes : photos rapides
    while (out.length < 3) { const k = r.findIndex(x => !pzSlow(x)); if (k < 0) break; out.push(r.splice(k, 1)[0]); }
  }
  // pas trois fois de suite le même magasin
  while (r.length && out.length < (sel ? 16 : 24)) {
    const l2 = out.slice(-2).map(x => x.code);
    let k = sel ? 0 : r.findIndex(x => !(l2.length === 2 && l2[0] === x.code && l2[1] === x.code));
    if (k < 0) k = 0;
    out.push(r.splice(k, 1)[0]);
  }
  if (!sel && !promo.fixed && out.length >= 6) promo.fixed = out.map(x => x.id);
  return out;
}
// Photo qui ne charge pas (le site du magasin n'a pas l'image) : la carte disparaît, plus de cadre vide
if ($("#homePromos")) $("#homePromos").addEventListener("error", e => {
  const im = e.target;
  if (!im || im.tagName !== "IMG" || !im.closest(".pz-pic")) return;
  const c = im.closest(".pz-card");
  if (!c) return;
  const id = String(c.dataset.promo || "").split("|")[1];
  if (id) promo.bad.add(id);
  c.remove();
}, true);
function hpShops() {
  const all = pa.data ? paItems().filter(x => x.f) : promo.list;
  const by = {};
  all.forEach(x => { by[x.code] = (by[x.code] || 0) + 1; });
  return { total: all.length, shops: Object.entries(by).sort((a, b) => b[1] - a[1]) };
}
// (patron 24/11 : « je veux plus de produits, ça fait vide ») la grande image des promos montre 4 vrais produits en promo
// (photo + prix), pris dans les promos de l'accueil ; sans promos chargées, la Bamba reste seule
function d6PromoFill() {
  const g = document.querySelector(".d6-slide.k-prod .d6-pg"); if (!g) return;
  let list = []; try { list = hpList().filter(x => x.ph && !pzSlow(x)).slice(0, 4); } catch (e) { list = []; }
  if (list.length < 3) { g.closest(".d6-slide").classList.remove("has-pg"); g.closest(".d6-slide").querySelectorAll(".d6-bub").forEach(b => b.classList.add("hidden")); return; }
  const html = list.map((x, k) => `<span class="d6-pi p${k}"><img src="${UI.esc(x.ph)}" alt="" loading="lazy" decoding="async" /><b dir="ltr">${UI.esc(money(x.p))}</b>${x.f ? `<em dir="ltr">−${Number(x.f)}%</em>` : ""}</span>`).join("");
  if (g.dataset.html !== html) { g.innerHTML = html; g.dataset.html = html; }
  // photo qui ne charge pas : sa carte disparaît (jamais de cadre vide)
  if (!g.dataset.err) { g.dataset.err = "1"; g.addEventListener("error", e => { const c = e.target.closest && e.target.closest(".d6-pi"); if (c) c.remove(); }, true); }
  g.closest(".d6-slide").classList.add("has-pg");
  // (patron 26/11 : « pourquoi y a Rami ? ») les bulles = les vrais magasins des produits montrés, pas des noms écrits d'avance
  const shops = []; list.forEach(x => { if (x.code && !shops.includes(x.code)) shops.push(x.code); });
  g.closest(".d6-slide").querySelectorAll(".d6-bub").forEach((b, k) => { const c = shops[k]; b.classList.toggle("hidden", !c); if (c) b.textContent = paShopName(c); });
}
function renderPromos() {
  try { d4Tiles(); } catch (e) { /* ignore */ }
  try { d6PromoFill(); } catch (e) { /* design 5 */ }
  const box = $("#homePromos");
  if (!box) return;
  const list = hpList();
  box.classList.toggle("hidden", !promo.list.length && !pa.data);
  if (!promo.list.length && !pa.data) { box.innerHTML = ""; box.dataset.html = ""; return; }
  const sc = code => (state.showcase || []).find(x => x.code === code) || {};
  const logo = code => { const l = UI.safeImg(sc(code).logo); return l ? `<img src="${l}" alt="" />` : `<b>${UI.esc(paShopName(code).slice(0, 1))}</b>`; };
  const { total, shops } = hpShops(), sel = promo.shop || "";
  const he = I18N.lang === "he";
  const card = (x, i) => {
    const badge = x.pin ? `<em class="pz-off pz-pin">${UI.esc(he ? x.label_he || x.label || "" : x.label || "")}</em>` : x.f ? `<em class="pz-off" dir="ltr">−${Number(x.f)}%</em>` : "";
    const price = x.l > 1 ? t("paLot", { n: x.l, price: money(x.p) }) : money(x.p);
    return `<div class="pz-card" data-promo="${UI.esc(x.code)}|${UI.esc(x.id)}" data-i="${i}" style="--t:${HP_TINT[x.code] || "#F2F3F5"}">
      <span class="pz-pic"><img src="${UI.esc(x.ph)}" alt="" loading="${i < 3 ? "eager" : "lazy"}"${i === 0 ? ' fetchpriority="high"' : ""} decoding="async" />${badge}<span class="pz-shop">${logo(x.code)}<bdi>${UI.esc(paShopName(x.code))}</bdi></span></span>
      <span class="pz-info"><b class="pz-name"><bdi>${UI.esc(deEnt(UI.bi(x.name)))}</bdi></b>
        <span class="pz-pr"><strong><bdi dir="ltr">${UI.esc(price)}</bdi></strong>${x.o && x.o > x.p ? `<s dir="ltr">${UI.esc(money(x.o))}</s>` : ""}</span></span>
      <button type="button" class="pz-add" data-pz-add="${UI.esc(x.code)}|${UI.esc(x.id)}" aria-label="${UI.esc(t("paAdd"))}">+</button></div>`;
  };
  const pills = [`<button type="button" class="pz-chip${sel ? "" : " on"}" data-pz-shop="">${UI.esc(t("paAll"))}</button>`]
    .concat(shops.map(([c, n]) => `<button type="button" class="pz-chip${sel === c ? " on" : ""}" data-pz-shop="${UI.esc(c)}"><span class="pz-lg">${logo(c)}</span><bdi>${UI.esc(paShopName(c))}</bdi>${pa.data ? `<i>${n}</i>` : ""}</button>`)).join("");
  const dots = Math.min(list.length, 8);
  const html = `<div class="pz-h"><div class="pz-t"><h3 class="ch-h">${UI.esc(t("pmTitle"))}</h3><small>${UI.esc(pa.data ? t("hpSub", { n: total, k: shops.length }) : t("hpSub0", { k: shops.length }))}</small></div>
      <button type="button" class="pz-all" data-pm-all>${UI.esc(t("paSee"))} ›</button></div>
    <div class="pz-chips">${pills}</div>
    <div class="pz-row">${list.map(card).join("")}<button type="button" class="pz-card pz-end" data-pm-all><span class="pz-end-in"><b>${UI.esc(sel ? t("pzEndShop", { name: paShopName(sel), n: shops.find(([c]) => c === sel) ? shops.find(([c]) => c === sel)[1] : "" }) : t("pzEndAll", { n: total || "" }))}</b><small>${UI.esc(t("pzEndS"))}</small><i aria-hidden="true">›</i></span></button></div>
    <div class="pz-dots" aria-hidden="true">${Array.from({ length: dots }, (_, k) => `<span data-d="${k}"></span>`).join("")}</div>`;
  if (box.dataset.html === html) return;
  // Mêmes cartes qu'à l'écran (la liste complète vient d'arriver) : on change seulement le titre et les filtres,
  // les photos déjà affichées restent (rien ne clignote, rien ne recharge)
  const ids = list.map(x => x.id).join(",");
  if (box.dataset.ids === ids && box.dataset.shop === sel && box.querySelector(".pz-row")) {
    const tmp = document.createElement("div"); tmp.innerHTML = html;
    box.querySelector(".pz-h").replaceWith(tmp.querySelector(".pz-h"));
    box.querySelector(".pz-chips").replaceWith(tmp.querySelector(".pz-chips"));
    box.dataset.html = html;
    return;
  }
  box.dataset.ids = ids;
  const keep = box.dataset.shop === sel ? (box.querySelector(".pz-row") || {}).scrollLeft || 0 : 0;
  box.innerHTML = html; box.dataset.html = html; box.dataset.shop = sel; box.className = "pm pz";
  const row = box.querySelector(".pz-row");
  if (keep) row.scrollLeft = keep;
  ["pointerdown", "touchstart", "wheel"].forEach(ev => row.addEventListener(ev, () => { promo.hold = Date.now() + 7000; }, { passive: true }));
  row.addEventListener("scroll", () => { clearTimeout(promo.st); promo.st = setTimeout(hpDots, 80); }, { passive: true });
  if (window.IntersectionObserver) { if (promo.io) promo.io.disconnect(); promo.io = new IntersectionObserver(es => { promo.seen = es.some(e => e.isIntersecting); }, { threshold: 0.5 }); promo.io.observe(row); }
  else promo.seen = true;
  hpDots();
  if (!promo.timer) promo.timer = setInterval(promoTick, HP_MS);
}
// La carte en cours (la plus près du bord de départ, droite à gauche aussi) et la barre de progression
function promoIndex(row) {
  const r = row.getBoundingClientRect(), cards = [...row.children];
  let best = 0, d = Infinity;
  cards.forEach((c, i) => { const b = c.getBoundingClientRect(), x = I18N.lang === "he" ? Math.abs(r.right - b.right) : Math.abs(b.left - r.left); if (x < d) { d = x; best = i; } });
  return best;
}
const hpAtEnd = row => Math.abs(row.scrollLeft) + row.clientWidth >= row.scrollWidth - 6;
function hpDots() {
  const box = $("#homePromos"), row = box && box.querySelector(".pz-row"); if (!row) return;
  const n = row.children.length, ds = [...box.querySelectorAll(".pz-dots span")]; if (!ds.length) return;
  const i = hpAtEnd(row) ? n - 1 : promoIndex(row), on = Math.min(ds.length - 1, Math.floor(i * ds.length / n));
  ds.forEach((d, k) => { d.classList.toggle("done", k < on); if (k === on && !d.classList.contains("on")) { d.classList.remove("on"); void d.offsetWidth; } d.classList.toggle("on", k === on); });
  box.classList.toggle("pz-hold", Date.now() < promo.hold);
}
// Défilement tout seul ; arrivé au bout, on repart au début (avant, il restait bloqué sur les dernières cartes)
function promoTick() {
  const box = $("#homePromos"), row = box && box.querySelector(".pz-row");
  if (!row || !promo.seen || document.hidden || Date.now() < promo.hold || box.offsetParent === null) { if (box) box.classList.toggle("pz-hold", Date.now() < promo.hold); return; }
  if (hpAtEnd(row)) { row.scrollTo({ left: 0, behavior: "smooth" }); return; }
  const cards = row.children, cur = promoIndex(row), i = cur + 1, c = cards[i];
  if (!c) { row.scrollTo({ left: 0, behavior: "smooth" }); return; }
  // (23/11, patron : « ça tourne pas seul ») : sur Android, le calage des cartes annulait le petit défilement ;
  // on vise la carte suivante elle-même, et si au tour d'avant rien n'a bougé, on y va sans animation
  const stuck = promo.lastI === cur && promo.lastAt && Date.now() - promo.lastAt < HP_MS * 2.5;
  promo.lastI = cur; promo.lastAt = Date.now();
  const r = row.getBoundingClientRect(), b = c.getBoundingClientRect();
  const target = row.scrollLeft + (I18N.lang === "he" ? b.right - r.right + 16 : b.left - r.left - 16);
  if (stuck) { row.style.scrollSnapType = "none"; row.scrollLeft = target; requestAnimationFrame(() => { row.style.scrollSnapType = ""; }); return; }
  row.scrollTo({ left: target, behavior: "smooth" });
}
async function loadPromos() {
  if (!pa.data) { const c = Store.promosAllCached && Store.promosAllCached(); if (c && Array.isArray(c.items)) pa.data = c; }
  if (!promo.list.length) { promo.list = promoOrder(Store.homePromosCached()); renderPromos(); }
  try { const l = await Store.homePromos(); if (Array.isArray(l)) { promo.list = promoOrder(l); renderPromos(); } } catch (e) { /* on garde */ }
  // Toutes les promos (pour le filtre par magasin et les compteurs), sans gêner l'affichage de l'accueil
  setTimeout(async () => { try { const d = await Store.promosAll(); if (d && Array.isArray(d.items)) { pa.data = d; renderPromos(); } } catch (e) { /* on garde */ } }, 1500);
}
$("#homePromos") && $("#homePromos").addEventListener("click", async e => {
  if (e.target.closest("[data-pm-all]")) return openPromosAll(promo.shop || "");
  const hs = e.target.closest("[data-pz-shop]");
  if (hs) { promo.shop = hs.dataset.pzShop; promo.hold = Date.now() + 5000; renderPromos(); const r = $("#homePromos .pz-row"); if (r) r.scrollTo({ left: 0 }); UI.track("promo_shop", { shop_code: promo.shop || "all" }); return; }
  const ad = e.target.closest("[data-pz-add]");
  if (ad) { e.stopPropagation(); const [code, id] = ad.dataset.pzAdd.split("|"); promo.hold = Date.now() + 6000; if (paAddItem(code, id, hpItems())) { ad.textContent = "✓"; ad.classList.add("ok"); } else { state.shopDir = ""; await loadShop(code); if (state.shop && state.shop.code === code && cgProducts().some(x => x.id === id)) { state.focusAfter = id; openItem(id); } } return; }
  const c = e.target.closest("[data-promo]");
  if (!c) return;
  const [code, id] = c.dataset.promo.split("|");
  UI.track("promo_click", { shop_code: code });
  state.shopDir = "";
  await loadShop(code);
  if (state.shop && state.shop.code === code && cgProducts().some(x => x.id === id)) { state.focusAfter = id; openItem(id); }
});

// ===== « 🔥 HOP! à vos promos » (patron, 10/11) : toutes les promos de nos magasins réunies (Rami Lévy, Carrefour, BOOOM…),
// pour ne plus en rater aucune. Une page plein écran : un onglet par magasin (avec le nombre de promos), les rubriques,
// 2 cartes par ligne (vraie photo, −xx %, « 3 pour 9 ₪ », jusqu'au…), « + » ajoute au panier de ce magasin (gardé),
// un toucher sur la carte ouvre le magasin et la fiche du produit. Données : Store.promosAll() (promos_all, léger).
const PA_PH = { r: "https://img.rami-levy.co.il/product/", c: "https://d226b0iufwcjmj.cloudfront.net/gs1-products/1540/medium/", b: "https://booomisrael.co.il/uploads/", v: "https://dlv1nnscfbvda.cloudfront.net/" };
const PA_COLOR = { HOPUNIVERSE: "#E30613", HOPSHUFERSAL: "#E2001A", HOPTIVTAAM: "#6D2077", HOPYOHANANOF: "#C8102E", HOPOSHERAD: "#F2A900", HOPLAHAV: "#0B6E4F", HOPRAMILEVY: "#E30613", HOPCARREFOUR: "#1F4FA3", HOPBOOOM: "#FFD200", HOPMAXSTOCK: "#E30613", HOPPANZER: "#7A2E1C", HOPVICTORY: "#1F9D55" };
const pa = { data: null, shop: "", cat: -1, q: "" };
const paPh = v => { const m = /^([rcbv]):(.*)$/.exec(v || ""); const u = m ? PA_PH[m[1]] + m[2] : v; return UI.extPic(u) ? u : ""; };
const PA_NAMES = { HOPUNIVERSE: ["Universe", "יוניברס"], HOPSHUFERSAL: ["Shufersal", "שופרסל"], HOPTIVTAAM: ["Tiv Taam", "טיב טעם"], HOPYOHANANOF: ["Yohananof", "יוחננוף"], HOPOSHERAD: ["Osher Ad", "אושר עד"], HOPLAHAV: ["Mahsanei Lahav", "מחסני להב"], HOPRAMILEVY: ["Rami Lévy", "רמי לוי"], HOPCARREFOUR: ["Carrefour", "קרפור"], HOPBOOOM: ["BOOOM", "BOOOM"], HOPMAXSTOCK: ["Max Stock", "מקס סטוק"], HOPPANZER: ["Panzer", "פנצר"], HOPVICTORY: ["Victory", "ויקטורי"] };
const paShopName = code => { const sc = (state.showcase || []).find(x => x.code === code); return sc ? mgShort(sc.name) : (PA_NAMES[code] || [code.replace(/^HOP/, "")])[I18N.lang === "he" ? 1 : 0] || code; };
function paItems() {
  const d = pa.data; if (!d) return [];
  return d.items.map(a => ({ id: a[0], code: d.shops[a[1]], name: a[2], p: Number(a[3]), o: a[4] != null ? Number(a[4]) : null, f: a[5], l: a[6] || 1, cat: d.cats[a[7]] || "", ph: paPh(a[8]), e: a[9], b: a[10] === 1 }))
    .filter(x => x.ph);
}
function paRender() {
  const box = $("#paPage"); if (!box) return;
  const all = paItems(), shops = [...new Set(all.map(x => x.code))];
  const inShop = all.filter(x => !pa.shop || x.code === pa.shop);
  const cats = Object.entries(inShop.reduce((m, x) => { if (x.cat) m[x.cat] = (m[x.cat] || 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]).slice(0, 10).map(c => c[0]);
  // Recherche (patron, 17/11) : chaque mot dit ou tapé doit se trouver dans le nom (français ou hébreu) ou la rubrique
  const words = paWords(pa.q);
  const list = inShop.filter(x => (pa.cat < 0 || x.cat === cats[pa.cat]) && (!words.length || (h => words.every(w => h.includes(w)))(hvFold(x.name + " " + x.cat))));
  const card = x => {
    const badge = x.b ? `<em class="pa-off pa-small">${UI.esc(t("paSmall"))}</em>` : x.f ? `<em class="pa-off" dir="ltr">−${Number(x.f)} %</em>` : "";
    const price = x.l > 1 ? t("paLot", { n: x.l, price: money(x.p) }) : money(x.p);
    return `<div class="pa-card" data-pa-open="${UI.esc(x.code)}|${UI.esc(x.id)}">
      <span class="pa-pic"><img src="${UI.esc(x.ph)}" alt="" loading="lazy" decoding="async" />${badge}</span>
      <span class="pa-shop" style="--c:${PA_COLOR[x.code] || "#FF6A13"}">${UI.esc(paShopName(x.code))}</span>
      <b class="pa-name"><bdi>${UI.esc(UI.bi(x.name))}</bdi></b>
      <span class="pa-pr${x.l > 1 ? " lot" : ""}"><strong><bdi>${UI.esc(price)}</bdi></strong>${x.o && x.o > x.p ? `<s>${UI.esc(money(x.o))}</s>` : ""}</span>
      ${x.e ? `<small class="pa-end">${UI.esc(t("paUntil", { d: x.e }))}</small>` : ""}
      ${paBtn(x.code, x.id)}</div>`;
  };
  box.querySelector(".pa-tabs").innerHTML = [["", t("paAll"), all.length], ...shops.map(c => [c, paShopName(c), all.filter(x => x.code === c).length])]
    .map(([c, n, k]) => `<button type="button" class="pa-tab${pa.shop === c ? " on" : ""}" data-pa-shop="${UI.esc(c)}" style="--c:${PA_COLOR[c] || "#FF6A13"}"><bdi>${UI.esc(n)}</bdi> <i>${k}</i></button>`).join("");
  box.querySelector(".pa-cats").innerHTML = [`<button type="button" class="pa-cat${pa.cat < 0 ? " on" : ""}" data-pa-cat="-1">${UI.esc(t("paBest"))}</button>`,
    ...cats.map((c, i) => `<button type="button" class="pa-cat${pa.cat === i ? " on" : ""}" data-pa-cat="${i}"><bdi>${UI.esc(UI.bi(c))}</bdi></button>`)].join("");
  box.querySelector(".pa-grid").innerHTML = list.length ? list.map(card).join("") : `<p class="pa-none">${UI.esc(t(pa.data ? "paNone" : "cgElseWait"))}</p>`;
  box.querySelector(".pa-count").textContent = t("paCount", { n: list.length });
  paBar();
}
// (23/11, patron : « quand je retourne sur la liste, il n'enregistre pas que je l'ai déjà sélectionné ») : la carte montre
// ce qui est déjà dans le panier de ce magasin (− 2 +), pour tout le monde et à chaque retour sur la page
function paQty(code, id) {
  if (state.shop && state.shop.code === code && state.catalog) return Number(state.cart[id]) || 0;
  const m = (state.multi || {})[code]; return m && m.cart ? Number(m.cart[id]) || 0 : 0;
}
function paBtn(code, id) {
  const k = `${UI.esc(code)}|${UI.esc(id)}`, q = paQty(code, id);
  if (!q) return `<button type="button" class="pa-add" data-pa-add="${k}" aria-label="${UI.esc(t("paAdd"))}">+</button>`;
  return `<span class="pa-step"><button type="button" data-pa-dec="${k}" aria-label="−">−</button><b>${q}</b><button type="button" data-pa-add="${k}" aria-label="${UI.esc(t("paAdd"))}">+</button></span>`;
}
// Un de moins (dans le magasin ouvert, ou dans le panier gardé d'un autre magasin)
function paDecItem(code, id) {
  if (state.shop && state.shop.code === code && state.catalog) {
    const q = (Number(state.cart[id]) || 0) - 1; if (q > 0) state.cart[id] = q; else delete state.cart[id];
    renderCatalog(); renderQuote(); saveDraft(); cartPersist(); renderCartIcon(); return;
  }
  const m = (state.multi || {})[code]; if (!m || !m.cart || !m.cart[id]) return;
  const x = paItems().find(y => y.id === id && y.code === code), nm = x ? String(UI.bi(x.name)) : "";
  const unit = x ? (x.code === "HOPCARREFOUR" && x.o ? x.o / x.l : x.p) : 0;
  m.cart[id] -= 1; if (m.cart[id] <= 0) delete m.cart[id];
  m.count = Math.max(0, (m.count || 0) - 1); m.total = Math.max(0, (Number(m.total) || 0) - unit);
  const li = (m.lines || []).findIndex(l => l.n === nm);
  if (li >= 0) { m.lines[li].q -= 1; if (m.lines[li].q <= 0) m.lines.splice(li, 1); }
  if (!m.count && !Object.keys(m.cart).length && !(m.rlx || []).length) delete state.multi[code];
  multiSave(); renderMulti(); renderCartIcon();
}
// (23/11, patron : « je perds cette liste et je retourne dans la boutique au lieu d'être sur les promos ») : le panier
// ou la fiche d'un produit ouverts depuis la page des promos ramènent, à leur fermeture, sur la page des promos telle
// qu'on l'avait laissée (même magasin, même rubrique, même recherche, même endroit)
function paRemember() { const b = $("#paPage"); state.fromPromos = { shop: pa.shop, cat: pa.cat, q: pa.q, top: b ? b.scrollTop : 0 }; }
function backToPromosIfFrom() {
  const f = state.fromPromos; if (!f) return false;
  state.fromPromos = null;
  openPromosAll(f.shop, f);
  return true;
}
// (23/11, patron : « je veux voir au fur et à mesure où j'en suis ») : en bas de la page des promos, le total de ce
// qu'on a déjà pris, magasin par magasin, et « Voir mon panier »
function paBar() {
  const bar = $("#paPage [data-pa-bar]"); if (!bar) return;
  const rows = [];
  try { multiList().forEach(m => { if (Number(m.count) > 0) rows.push({ nm: paShopName(m.code) || m.short || m.name, n: Number(m.count), tot: Number(m.total) || 0 }); }); } catch (e) { /* pas prêt */ }
  try { if (state.shop && state.catalog && cartCount()) rows.unshift({ nm: paShopName(state.shop.code) || shopShortName(), n: cartCount(), tot: cartTotal() }); } catch (e) { /* pas prêt */ }
  const n = rows.reduce((a, r) => a + r.n, 0), tot = Math.round(rows.reduce((a, r) => a + r.tot, 0) * 10) / 10;
  bar.classList.toggle("hidden", !n);
  if (!n) { bar.innerHTML = ""; return; }
  bar.innerHTML = `<div class="pa-bar-t"><b>${UI.esc(t(n === 1 ? "paBar1" : "paBarN", { n }))} · <bdi dir="ltr">${UI.esc(money(tot))}</bdi></b>
    <small>${rows.map(r => `<bdi>${UI.esc(String(UI.bi(r.nm)))}</bdi> ${r.n}`).join(" · ")} · ${UI.esc(t("paBarDel"))}</small></div>
    <button type="button" class="pa-bar-go" data-pa-cart>${UI.esc(t("paBarGo"))}</button>`;
}
async function openPromosAll(code, keep) {
  UI.track("promos_all_open", { shop_code: code || "" });
  const wasOpen = paIsOpen();
  let box = $("#paPage");
  if (!box) {
    box = document.createElement("div"); box.id = "paPage"; box.className = "pa"; box.setAttribute("role", "dialog");
    box.innerHTML = `<div class="pa-top"><button type="button" class="pa-x" data-pa-close aria-label="✕">‹</button>
      <div class="pa-h"><b>🔥 ${escHop(t("paTitle"))}</b><small>${UI.esc(t("paSub"))}</small></div></div>
      <div class="pa-find"><input type="search" class="pa-q" enterkeyhint="search" autocomplete="off" placeholder="${UI.esc(t("paFindPh"))}" aria-label="${UI.esc(t("paFindPh"))}" />
        <button type="button" class="pa-mic" data-pa-mic aria-label="${UI.esc(t("d3Talk"))}"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg></button></div>
      <div class="pa-tabs"></div><div class="pa-cats"></div><small class="pa-count"></small><div class="pa-grid"><p class="pa-none">${UI.esc(t("cgElseWait"))}</p></div>
      <p class="pa-foot">${UI.esc(t("paFoot"))}</p>
      <div class="pa-bar hidden" data-pa-bar></div>`;
    document.body.appendChild(box);
    box.addEventListener("click", paClick);
    box.querySelector(".pa-q").addEventListener("input", e => { pa.q = e.target.value; paRender(); });
    box.querySelector(".pa-q").addEventListener("keydown", e => { if (e.key === "Enter") e.target.blur(); });
  }
  state.fromPromos = null;
  pa.shop = code || ""; pa.cat = keep ? keep.cat : -1; pa.q = keep ? keep.q || "" : ""; box.querySelector(".pa-q").value = pa.q;
  // Retour du téléphone (flèche ou glissé) : il ferme la page des promos et on retrouve l'écran d'avant
  if (!wasOpen && !(history.state && history.state.pa)) { history.pushState({ pa: 1 }, "", location.href); here = location.href; }
  box.classList.remove("hidden"); document.documentElement.classList.add("pa-on");
  // Tout de suite ce que le téléphone a gardé, puis la liste à jour (nouveaux magasins, nouvelles promos)
  if (!pa.data) pa.data = (Store.promosAllCached && Store.promosAllCached()) || null;
  paRender();
  if (keep && keep.top) box.scrollTo({ top: keep.top });
  try { const d = await Store.promosAll(true); if (d && Array.isArray(d.items)) { const top = box.scrollTop; pa.data = d; paRender(); box.scrollTo({ top }); } } catch (e) { /* on garde */ }
}
// (fermée par sa flèche : on retire aussi sa marque dans l'historique, pour que le retour suivant ne « saute » pas un écran)
function closePromosAll(fromBack) {
  const b = $("#paPage"); if (!b || b.classList.contains("hidden")) return Promise.resolve();
  b.classList.add("hidden"); document.documentElement.classList.remove("pa-on");
  if (fromBack || !(history.state && history.state.pa)) return Promise.resolve();
  return new Promise(res => { const done = () => { window.removeEventListener("popstate", done); clearTimeout(tm); res(); }, tm = setTimeout(done, 600); window.addEventListener("popstate", done); history.back(); });
}
function paIsOpen() { const b = $("#paPage"); return !!b && !b.classList.contains("hidden"); }
// Les mots de la recherche, sans les petits mots ni le nom du magasin (déjà choisi en onglet), pluriels ramenés au singulier
const PA_STOP = new Set("je veux voudrais montre moi montrez fais voir les le la l des du de d un une promo promos en chez a au aux sur pour et ou il y qu est ce que quoi tu as vous avez הראה תראה תראי לי את של מבצע מבצעים יש מה ב על עם בבקשה רוצה אני".split(" "));
const PA_SHOPW = new Set(["carrefour", "carfour", "booom", "boom", "rami", "levy", "victory", "panzer", "קרפור", "בום", "רמי", "לוי", "ויקטורי", "פנצר"]);
function paWords(q) {
  return hvFold(q).replace(/[^a-z0-9\u0590-\u05ff%]+/g, " ").split(" ")
    .filter(w => w.length >= 2 && !PA_STOP.has(w) && !PA_SHOPW.has(w))
    .map(w => /^[a-z]{4,}[sx]$/.test(w) ? w.slice(0, -1) : w).slice(0, 5);
}
// « Les promos Carrefour sur le lait » : le magasin dit devient l'onglet, le reste la recherche
function paTake(text) {
  let q = String(text || "");
  const n = norm(q), shops = [...new Set(paItems().map(x => x.code))];
  for (const c of shops) {
    const names = (HV_SHOP_ALIAS[c] || []).concat(PA_NAMES[c] || [], [paShopName(c)]);
    const w = names.find(a => a && norm(a).length >= 3 && n.includes(norm(a)));
    if (w) { pa.shop = c; pa.cat = -1; q = q.replace(new RegExp(w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i"), " "); break; }
  }
  q = q.replace(/\s+/g, " ").trim();
  pa.q = paWords(q).join(" ");
  const inp = $("#paPage .pa-q"); if (inp) inp.value = pa.q;
  paRender(); $("#paPage").scrollTo({ top: 0 });
}
let paRec = null;
function paMic() {
  const b = $("#paPage .pa-mic"), inp = $("#paPage .pa-q");
  // Sans reconnaissance vocale dans le navigateur (iPhone) : le clavier s'ouvre, avec son micro de dictée
  if (!SpeechRec) { inp.focus(); return; }
  if (paRec) { try { paRec.stop(); } catch (e) { /* déjà arrêté */ } return; }
  let r; try { r = new SpeechRec(); } catch (e) { inp.focus(); return; }
  r.lang = I18N.lang === "he" ? "he-IL" : "fr-FR"; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  let said = "";
  r.onresult = e => { said = Array.from(e.results).map(x => x[0].transcript).join(" ").trim(); inp.value = said; };
  const off = () => { paRec = null; b.classList.remove("on"); inp.placeholder = t("paFindPh"); };
  r.onerror = e => { off(); if (e.error === "not-allowed" || e.error === "service-not-allowed") toastCart(t("micDenied")); };
  r.onend = () => { off(); if (norm(said).length >= 2) { UI.track("promos_voice", {}); paTake(said); } };
  paRec = r; b.classList.add("on"); inp.value = ""; inp.placeholder = t("micListen");
  try { r.start(); } catch (e) { off(); }
}
// « + » d'une promo (page « Tout voir » ou accueil) : dans le panier de ce magasin, même si on n'y est pas
function paAddItem(code, id, hp) {
  const x = (pa.data ? paItems() : []).find(y => y.id === id && y.code === code)
    || (hp ? hp.pins.concat(hp.rest).find(y => y.id === id && y.code === code) : null);
  if (!x) return false;
  const qty = x.code === "HOPCARREFOUR" ? x.l : 1;
  if (state.shop && state.shop.code === code && cgProducts().some(p => p.id === id)) {
    state.cart[id] = Math.min(50, (state.cart[id] || 0) + qty); renderCatalog(); renderQuote(); saveDraft(); cartPersist(); renderCartIcon();
  } else {
    const unit = x.code === "HOPCARREFOUR" && x.o ? x.o / x.l : x.p;
    multiAdd({ code, id, name: x.name, price: unit, shop: ((state.showcase || []).find(s => s.code === code) || {}).name || code }, qty);
  }
  toastCart(t("paAdded", { shop: paShopName(code) }));
  UI.track("promos_all_add", { shop_code: code });
  return true;
}
async function paClick(e) {
  const b = e.target;
  if (b.closest("[data-pa-mic]")) return paMic();
  if (b.closest("[data-pa-close]")) return closePromosAll();
  if (b.closest("[data-pa-cart]")) { paRemember(); await closePromosAll(); return openOneCart(); }
  const dec = b.closest("[data-pa-dec]");
  if (dec) { e.stopPropagation(); const [code, id] = dec.dataset.paDec.split("|"); paDecItem(code, id); paRender(); return; }
  const sh = b.closest("[data-pa-shop]"); if (sh) { pa.shop = sh.dataset.paShop; pa.cat = -1; paRender(); $("#paPage").scrollTo({ top: 0 }); return; }
  const ct = b.closest("[data-pa-cat]"); if (ct) { pa.cat = Number(ct.dataset.paCat); paRender(); return; }
  const add = b.closest("[data-pa-add]");
  if (add) {
    e.stopPropagation();
    const [code, id] = add.dataset.paAdd.split("|");
    if (paAddItem(code, id)) paRender();
    return;
  }
  const op = b.closest("[data-pa-open]");
  if (op) {
    const [code, id] = op.dataset.paOpen.split("|");
    paRemember(); const keep = state.fromPromos;
    await closePromosAll(); state.shopDir = ""; state.fromPromos = keep;
    await loadShop(code);
    if (state.shop && state.shop.code === code && cgProducts().some(x => x.id === id)) { state.focusAfter = id; openItem(id); }
  }
}
document.addEventListener("keydown", e => { if (e.key === "Escape" && $("#paPage") && !$("#paPage").classList.contains("hidden")) closePromosAll(); });
// Lien direct (pubs, réseaux) : index.html?promos=1 ouvre « HOP! à vos promos » (?promos=HOPCARREFOUR : un magasin)
// « Parler à Hoppy » : raccourci de l'icône de l'appli (appui long), lien de pub ou QR → ?hoppy=1 ouvre la conversation
(() => { if (new URLSearchParams(location.search).get("hoppy") != null && window.Store && Store.iaAssist) setTimeout(() => { try { hvOpen(); } catch (e) { /* accueil normal */ } }, 1200); })();
(() => { const q = new URLSearchParams(location.search).get("promos"); if (q != null) setTimeout(() => openPromosAll(/^HOP[A-Z]+$/.test(q) ? q : ""), 900); })();

async function loadPartners() {
  try { state.partners = ((await Store.shopsDirectory()) || []).filter(x => x.lat != null); } catch (e) { state.partners = []; }
  Places.setPartners(state.partners);
  // En tapant « Fal… », le commerce partenaire Falafel Haim sort en premier
  // … puis les enseignes que HOP! a apprises (absentes de la carte, indiquées par des clients)
  Places.setLocal(async q => {
    const n = norm(q);
    if (n.length < 2) return [];
    // Nom du partenaire, ou son type (« salade », « pizza »…) d'après son métier, son accroche et ses plats phares
    const krx = Places.kindRx(q), sc = code => (state.showcase || []).find(x => x.code === code) || {};
    const kindText = x => `${x.name} ${(t("shKinds") || {})[x.kind] || ""} ${sc(x.code).tagline || ""} ${sc(x.code).tagline_he || ""} ${(sc(x.code).top || []).map(p => p.name).join(" ")}`.toLowerCase();
    const mine = state.partners.filter(x => norm(x.name).includes(n) || (krx && krx.test(kindText(x)))).slice(0, 5).map(partnerPlace);
    const learned = ((await Store.placesSearch(q).catch(() => [])) || [])
      .filter(x => !mine.some(m => norm(m.brand) === norm(x.name)) && x.lat != null).map(learnedPlace);
    return mine.concat(learned);
  });
  renderHomeStatic();
  setTimeout(() => {
    const c0 = Pricing.cityById(CONFIG, CONFIG.homeCity);
    if (window.Enseignes) Enseignes.warm(home.pos || { lat: c0.lat, lon: c0.lon }, I18N.lang);
  }, 5000);
}
async function openEns(catId) {
  ens.cat = catId;
  const mine = ++ens.seq;
  const c0 = Pricing.cityById(CONFIG, CONFIG.homeCity);
  const at = home.pos || { lat: c0.lat, lon: c0.lon };
  $("#ensModal").dir = document.documentElement.dir;
  $("#ensModal").classList.remove("hidden");
  $("#ensSub").textContent = home.pos ? t("ensNearYou") : t("ensNearCity", { city: I18N.cityName(CONFIG.homeCity) });
  $("#ensCats").innerHTML = Enseignes.CATS.filter(c => c.id !== "hop" || state.partners.length)
    .map(c => `<button type="button" class="ch-chip${c.id === catId ? " on" : ""}" data-ens="${c.id}">${UI.esc(t("ens_" + c.id))}</button>`).join("");
  $("#ensFilter").value = "";
  $("#ensList").innerHTML = `<p class="ens-empty">⏳ ${UI.esc(t("ensLoading"))}</p>`;
  try {
    ens.items = await Enseignes.list(catId, at, I18N.lang, more => {
      if (mine === ens.seq) { ens.items = more; renderEnsList(); }
    });
  }
  catch (e) {
    if (mine === ens.seq) $("#ensList").innerHTML = `<p class="ens-empty">⚠️ ${UI.esc(t("ensDown"))}<br><button type="button" class="btn btn-sm" data-ens-retry style="margin-top:10px">${UI.esc(t("ensRetry"))}</button></p>`;
    return;
  }
  if (mine === ens.seq) renderEnsList();
}
// Le vrai logo d'un partenaire HOP! (celui de sa boutique), jamais un simple dessin
const partnerLogo = x => (x && x.partner && x.code ? UI.safeImg(((state.showcase || []).find(s => s.code === x.code) || {}).logo) : "") || "";
function renderEnsList() {
  const n = norm($("#ensFilter").value);
  ens.shown = ens.items.filter(x => !n || norm(x.name + " " + x.street).includes(n));
  const dist = x => (x.km < 1 ? `${Math.max(50, Math.round(x.km * 20) * 50)} m` : `${x.km.toFixed(1).replace(".", ",")} km`);
  // Nouveau design : nos partenaires de la rubrique en belles cartes (photo, logo, ouvert / fermé, Programmer),
  // puis les autres commerces du quartier en liste simple
  const cards = D2 ? ens.shown.map(x => x.partner && x.code && (state.showcase || []).find(s => s.code === x.code)).filter(Boolean)
    .filter((s, i, a) => a.findIndex(z => z.code === s.code) === i) : [];
  const shownCodes = new Set(cards.map(s => s.code));
  const top = cards.length ? `<h4 class="ens-h">${UI.esc(t("ensOurs"))}</h4><div class="pro-row ens-pro">${cards.map(shopCard).join("")}</div>` : "";
  const rest = ens.shown.map((x, i) => [x, i]).filter(([x]) => !(x.code && shownCodes.has(x.code)));
  $("#ensList").innerHTML = top + (cards.length && rest.length ? `<h4 class="ens-h">${UI.esc(t("ensOthers"))}</h4>` : "") + (!ens.shown.length ? "" : rest.map(([x, i]) => {
    const addr = [`${x.street} ${x.number}`.trim(), x.city ? cityLabel(cityIdOf(x.city) || x.city) : ""].filter(Boolean).join(", ");
    // Enseigne inscrite sur HOP! : on entre dans sa boutique (catalogue), en touchant la ligne ou le bouton
    return `<div class="ens-item${x.partner && x.code ? " ens-partner" : ""}"${x.partner && x.code ? ` data-ens-shop="${UI.esc(x.code)}"` : ""}>
      <span class="ens-ico">${(lg => lg ? `<img src="${UI.esc(lg)}" alt="" loading="lazy" />` : x.icon)(partnerLogo(x) || UI.dirLogo(x))}</span>
      <div class="ens-main"><b>${UI.esc(UI.bi(x.name))}${x.partner ? ` <i class="ac-partner">${UI.esc(t("ensPartner"))}</i>` : ""}</b>${x.partner ? "" : `<i class="ac-soon">${UI.esc(t("addrSoon"))}</i>`}
        <small>${UI.esc(addr || t("ensAddrLater"))} · ${dist(x)}</small></div>
      <div class="ens-act">${x.partner && x.code ? `<button type="button" class="btn btn-sm btn-primary" data-ens-shop="${UI.esc(x.code)}">${UI.esc(t("ensShop"))}</button>`
        : `<button type="button" class="btn btn-sm btn-primary" data-ens-pick="from" data-i="${i}">${UI.esc(t("ensFrom"))}</button>
        <button type="button" class="btn btn-sm" data-ens-pick="to" data-i="${i}">${UI.esc(t("ensTo"))}</button>`}</div>
    </div>`;
  }).join("")) + (ens.shown.length ? "" : `<p class="ens-empty">${UI.esc(t("ensNone"))}</p>`);
}
// Enseigne choisie : adresse complétée par la carte si OpenStreetMap ne la connaît pas
async function pickEnseigne(which, x) {
  if (!x) return;
  $("#ensModal").classList.add("hidden");
  // Pressing partenaire : « Livrer ici » = on vient chercher vos vêtements pour le commerce
  if (x.partner && (which === "from" || ens.cat === "pressing")) { state.shopDir = which; loadShop(x.code, true); return; }
  let { street, number, city } = x;
  if (!street) {
    try { const r = (await Places.reverse(x.lat, x.lon, I18N.lang))[0]; if (r) { street = r.streetName; number = number || r.housenumber; city = city || r.city; } }
    catch (e) { /* on garde le nom et le point exact */ }
  }
  const cityId = cityIdOf(city, x);
  const p = { lat: x.lat, lon: x.lon, brand: x.name, phone: x.phone || null, streetName: street || "", housenumber: number || "", city: city || cityLabel(cityId),
    cityId, street: [street, number].filter(Boolean).join(" "), exact: true,
    label: [x.name, [street, number].filter(Boolean).join(" "), cityLabel(cityId || city)].filter(Boolean).join(", ") };
  onPlacePicked(which, p, true);
  if (ac[which]) ac[which].setPicked(p.label);
  // Venu de « La pharmacie livrée » : la pharmacie choisie, on passe tout de suite aux produits
  if (state.pharmaGo) { state.pharmaGo = false; goPharma(); return; }
  if (which === "from" && !state.pick.to) setTimeout(() => homeInput("to").focus(), 80);
}

// « HOP! » en grand quand la commande part
function hopBurst(text) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const el = document.createElement("div");
  el.className = "hop-burst";
  el.innerHTML = `<b>HOP!</b><span>${UI.esc(text || "")}</span>`;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 1500);
}

// --- Démarrage ---------------------------------------------------------------------
// Lien d'un commerce partenaire (lu avant de nettoyer l'adresse)
const shopCode = new URLSearchParams(location.search).get("c");
// Lien « Ce qu'on livre » (on-livre.html) : ?k=pharm ouvre directement cette catégorie
const kindParam = new URLSearchParams(location.search).get("k");
// Lien « Ajouter un autre commerce » du suivi : la commande à laquelle on ajoute (livraison à 10 ₪)
const addonToken = new URLSearchParams(location.search).get("addon");
// Lien « commande prête » envoyé par le patron sur WhatsApp (?liste=…) : « J'achète pour vous » avec la liste déjà écrite,
// le client met son adresse et valide (la commande passe par l'appli : suivi, livreurs, paiement comme d'habitude)
const listParam = (new URLSearchParams(location.search).get("liste") || "").slice(0, 1500);
// Texte partagé vers HOP! (Android : appui long sur le SMS de la poste ou un message WhatsApp → Partager → HOP!) :
// un SMS de colis ouvre « Récupérer un colis » déjà rempli ; une liste de courses ouvre « On fait vos courses »
const sharedText = (() => { const q = new URLSearchParams(location.search); return [q.get("title"), q.get("text"), q.get("url")].filter(Boolean).join("\n").slice(0, 1500); })();
// Commande saisie par le patron pour un client WhatsApp (?pour=1, panneau → ✅ Réponses WhatsApp) : adresse, nom et
// téléphone du client (rien de l'appareil du patron : ni ses adresses, ni son nom), puis « Envoyer le suivi au client »
const forClient = (() => { let on = new URLSearchParams(location.search).get("pour") === "1";
  try { if (on) sessionStorage.setItem("hop.forClient", "1"); else on = sessionStorage.getItem("hop.forClient") === "1"; } catch (e) { /* ignore */ }
  return on; })();
if (forClient) {
  Object.assign(Store, { getAddresses: () => [], saveAddress: () => {}, getProfile: () => ({}), saveProfile: () => {} });
  document.documentElement.classList.add("for-client");
  form.insertAdjacentHTML("afterbegin", `<p class="for-client-note" data-i18n="forClientNote"></p>`);
}
// Adresse nettoyée (paramètres laissés par une ancienne version ou un rechargement forcé)
if (location.search) history.replaceState(null, "", location.pathname + location.hash);
I18N.apply();
fillCitySelects();
fillDefaults();
attachPlaces();
initHome();
renderAll();
// Rechargement sur la page d'un commerce : on le rouvre, avec le panier et ce qui était rempli
let reopenShop = null;
if (!shopCode && location.hash === "#commander") { try { reopenShop = JSON.parse(sessionStorage.getItem(SS_SHOP)); } catch (e) { /* ignore */ } }
if (!reopenShop || !reopenShop.code) reopenShop = null;
if (shopCode) loadShop(shopCode).then(() => { if (addonToken) initAddon(addonToken); });
else if (reopenShop) {
  state.shopDir = reopenShop.dir || "";
  loadShop(reopenShop.code, true).then(() => {
    let d = null;
    try { d = JSON.parse(localStorage.getItem(LS_DRAFT)); } catch (e) { /* ignore */ }
    const ids = cgProducts().map(p => p.id);
    if (d && d.cart && ids.length) { state.cart = Object.fromEntries(Object.entries(d.cart).filter(([id, q]) => ids.includes(id) && q > 0)); renderCatalog(); renderQuote(); }
  });
} else forgetOpenShop();
// Connecté : profil à jour (nom, adresses) depuis le compte, puis ses courses de tous ses téléphones
Store.clientRefresh().catch(() => null).finally(loadMine);
loadSettings();

form.addEventListener("input", e => {
  if (/_other$/.test(e.target.name)) scheduleOtherGeocode();
  if (e.target.name === "promo") { state.promo = null; $("#promoMsg").textContent = ""; }
  if (e.target.name === "promo" && e.target.value.trim()) $("#promoFold").open = true;
  if (e.target.name === "budget") form.budget.dataset.manual = val("budget") ? "1" : "";
  if (e.target.name === "notes" || e.target.name === "urgency") renderNoteTime();
  syncVisibility();
  renderQuote();
});
// Choix d'un service ou d'un moment (hors « programmer ») : on passe à l'étape suivante
form.addEventListener("change", e => {
  if (e.target.name === "service" && e.isTrusted) state.svcChosen = true;   // choisi à la main : on n'y touche plus
  if (e.target.name === "urgency" && e.isTrusted) state.autoSched = false;
  // « Où acheter ? » : la maison ou le travail n'est jamais le magasin ; la liste des magasins suit la commande
  if (e.target.name === "service" || e.target.name === "shopping_list" || e.target.name === "notes") {
    const p = state.pick.from;
    if (val("service") === "achat" && p && !p.brand && !p.nearest && Store.getAddresses().some(a => !a.brand && isSavedPick(p, a))) clearHomeAddr("from", true);
    renderSavedAddrs();
  }
  if (e.target.name === "service" || (e.target.name === "urgency" && e.target.value !== "programmee")) goNext(e.target.closest("fieldset"));
});
form.addEventListener("change", e => {
  if (/_city$/.test(e.target.name)) scheduleOtherGeocode();
  syncVisibility();
  renderQuote();
});
form.addEventListener("submit", submit);
// Photo d'un document : réduite sur le téléphone puis gardée jusqu'à l'envoi de la commande
$("#docsBox").addEventListener("change", async e => {
  const inp = e.target.closest("[data-doc]");
  if (!inp || !inp.files[0]) return;
  e.stopPropagation();
  try { docs[inp.dataset.doc] = await UI.docPhoto(inp.files[0]); } catch (ex) { return showError(t("errDocPhoto")); }
  renderDocs();
});
form.addEventListener("input", e => { if (PROFILE_FIELDS.includes(e.target.name)) rememberProfile(); });
["input", "change"].forEach(ev => form.addEventListener(ev, e => { if (["drop_me", "contact_name", "contact_phone"].includes(e.target.name)) syncDropMe(); if (e.target.name === "contact_phone") shopPhoneCheck(); }));
setTimeout(shopPhoneCheck, 800);
// Mise en forme du numéro quand on quitte le champ (052-123-4567)
form.addEventListener("focusout", e => {
  if (!/_phone$/.test(e.target.name || "") || !e.target.value.trim()) return;
  e.target.value = formatPhone(e.target.value);
  e.target.classList.toggle("field-bad", !phoneOk(e.target.value));
  if (e.target.name === "contact_phone") rememberProfile();
});
form.promo.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); applyPromo(); } });
$("#promoBtn").addEventListener("click", applyPromo);
$("#examples").addEventListener("click", e => { const b = e.target.closest("[data-ex]"); if (b) applyExample(b.dataset.ex); });
$("#quickFrom").addEventListener("change", renderQuick);
$("#quickTo").addEventListener("change", renderQuick);
$("#quickSwap").addEventListener("click", () => {
  const a = $("#quickFrom").value;
  $("#quickFrom").value = $("#quickTo").value;
  $("#quickTo").value = a;
  renderQuick();
});
$("#quickGo").addEventListener("click", () => {
  form.from_city.value = $("#quickFrom").value;
  form.to_city.value = $("#quickTo").value;
  // Première commande : le code de bienvenue est déjà appliqué
  if (activeOrders().length === 0 && welcomeOpen() && !state.promo) { form.promo.value = welcomeCode(); applyPromo(); }
  if (quickWhen === "later") {
    form.elements.urgency.value = "programmee";
    form.date.value = $("#quickDate").value;
    form.time.value = $("#quickTime").value;
  }
  syncVisibility();
  renderQuote();
  $("#commander").scrollIntoView({ behavior: "smooth" });
  setTimeout(() => form.pickup_address.focus({ preventScroll: true }), 600);
});
document.querySelectorAll(".saved-addrs").forEach(box => box.addEventListener("click", e => {
  const b = e.target.closest("[data-addr]");
  if (!b) return;
  const a = Store.getAddresses()[Number(b.dataset.addr)];
  if (a) applySavedAddr(box.dataset.for, a);
}));
document.addEventListener("click", e => { const b = e.target.closest("[data-devis]"); if (b) openRequest(b.dataset.devis); });
$("#reqKind").addEventListener("click", e => { const b = e.target.closest("[data-kind]"); if (b) setReqKind(b.dataset.kind); });
$("#reqForm").addEventListener("submit", sendRequest);
$("#reqClose").addEventListener("click", () => $("#reqModal").classList.add("hidden"));
// Lien direct vers la demande de devis (ex. depuis l'espace pro : index.html#devis)
if (location.hash === "#devis") setTimeout(() => openRequest("tournee"), 300);
// On quitte le commerce choisi (« Ne plus commander chez… », ou une autre tuile de l'accueil)
function leaveShop(quiet) {
  multiPark();
  state.extras = [];
  const side = shopSide() || "from";
  forgetOpenShop();
  state.shop = null;
  state.cart = {};
  state.pick[side] = null; state[side + "Point"] = null;
  if (ac[side]) ac[side].reset();
  if (home.ac && home.ac[side]) home.ac[side].reset();
  form.elements[prefixOf(side) + "_address"].value = "";
  form.elements[prefixOf(side) + "_number"].value = "";
  setBrandMode(side, false);
  renderShopBanner();
  renderCatalog();
  renderQuote();
  renderWhenHints();
  if (!quiet) form.elements[prefixOf(side) + "_address"].focus();
}
$("#shopBannerOff").addEventListener("click", () => leaveShop());
// Pressing : on vient chercher les vêtements chez le client (→ pressing) ou on les ramène (pressing →)
// Une photo en grand (‹ › pour passer à la suivante, toucher le fond pour fermer)
function openShopPhoto(i) {
  const g = shopPhotos(state.shop);
  if (!g.length) return;
  let k = (Number(i) + g.length) % g.length;
  const d = document.createElement("div");
  d.className = "sh-viewer";
  const draw = () => {
    d.innerHTML = `<img src="${g[k]}" alt="" /><button type="button" class="shv-x" data-shv="x" aria-label="✕">✕</button>
      ${g.length > 1 ? `<button type="button" class="shv-prev" data-shv="-1" aria-label="‹">‹</button><button type="button" class="shv-next" data-shv="1" aria-label="›">›</button><small>${k + 1} / ${g.length}</small>` : ""}`;
  };
  draw();
  d.addEventListener("click", e => {
    const c = e.target.closest("[data-shv]");
    if (c && c.dataset.shv !== "x") { k = (k + Number(c.dataset.shv) + g.length) % g.length; return draw(); }
    if (c || e.target === d) d.remove();
  });
  document.body.appendChild(d);
}
$("#shopHero").addEventListener("click", e => {
  if (e.target.closest("[data-go-list]")) return listGo();
  if (e.target.closest("[data-sh-info]")) { state.shInfo = true; return renderShopBanner(); }
  if (e.target.closest("[data-sh-close]") || e.target.matches("[data-sh-sheet]")) { state.shInfo = false; return renderShopBanner(); }
  const ph = e.target.closest("[data-sh-photo]");
  if (ph) return openShopPhoto(ph.dataset.shPhoto);
  const b = e.target.closest("[data-shop-dir]");
  if (!b || b.dataset.shopDir === shopSide()) return;
  state.shopDir = b.dataset.shopDir;
  applyShop();
  renderQuote();
  saveDraft();
});
$("#coordsEdit").addEventListener("click", () => { $("#coordsBox").dataset.editing = "1"; renderAccount(); form.contact_name.focus(); });
$("#accountCard").addEventListener("click", e => {
  const ed = e.target.closest("[data-edit-addr]");
  if (ed) { const i = Number(ed.dataset.editAddr), a = Store.getAddresses()[i]; if (a) openAddrSheet(a.tag || "other", null, i); return; }
  const tg = e.target.closest("[data-edit-tag]");
  if (tg) {
    // Toucher le nom déjà choisi l'enlève ; « Autre nom » ouvre le champ du nom
    const li = tg.closest(".addr-edit"), on = !tg.classList.contains("btn-primary");
    li.querySelectorAll("[data-edit-tag]").forEach(x => x.classList.toggle("btn-primary", on && x === tg));
    li.querySelector(".ae-name").classList.toggle("hidden", !(on && tg.dataset.editTag === "other"));
    if (on && tg.dataset.editTag === "other") li.querySelector('[data-ae="name"]').focus();
    return;
  }
  if (e.target.closest("[data-ae-cancel]")) { state.editAddr = null; renderAccount(); return; }
  const sv = e.target.closest("[data-ae-save]");
  if (sv) {
    const li = sv.closest(".addr-edit"), v = f => li.querySelector(`[data-ae="${f}"]`).value.trim() || null;
    const sel = li.querySelector("[data-edit-tag].btn-primary"), tag = sel ? sel.dataset.editTag : null;
    const name = tag === "other" ? (v("name") || "").slice(0, 30) : null;
    if (tag === "other" && !name) { li.querySelector('[data-ae="name"]').focus(); return; }
    Store.updateAddress(Number(sv.dataset.aeSave), { tag, name, floor: v("floor"), apt: v("apt"), code: v("code"), note: v("note") });
    state.editAddr = null;
    renderSavedAddrs();
    renderAccount();
    return;
  }
  const b = e.target.closest("[data-del-addr]");
  if (!b) return;
  state.editAddr = null;
  Store.deleteAddress(Number(b.dataset.delAddr));
  renderSavedAddrs();
  renderAccount();
});
let quickWhen = "now";
document.querySelector(".seg").addEventListener("click", e => {
  const b = e.target.closest("[data-when]");
  if (!b) return;
  quickWhen = b.dataset.when;
  b.parentNode.querySelectorAll(".seg-btn").forEach(x => x.classList.toggle("on", x === b));
  $("#quickWhen").classList.toggle("hidden", quickWhen !== "later");
  $("#quickGo").textContent = t(quickWhen === "later" ? "quickCtaLater" : "quickCta");
});
$("#langBtn").addEventListener("click", () => {
  I18N.setLang(I18N.other());
  renderAll();
  try { window.dispatchEvent(new Event("hop:lang")); } catch (e) { /* vieux navigateur */ }
  // La carte de l'accueil et son bouton changent de langue aussi (noms des commerces en hébreu / en français)
  renderMapBtn();
  if (home.map && restos.layer) { restos.key = ""; if (restos.open) home.map.closePopup(); drawRestos(); }
  $("#quickGo").textContent = t(quickWhen === "later" ? "quickCtaLater" : "quickCta");
});
$("#doneClose").addEventListener("click", () => { $("#doneModal").classList.add("hidden"); location.hash = "mes-courses"; });
// Le suivi s'ouvre tout seul après la commande (8 s), sauf si le client touche l'écran (il veut lire, activer
// les alertes, créer son compte…) ou s'il a un paiement à faire d'abord
let doneTimer = null;
function doneAuto(saved) {
  clearInterval(doneTimer);
  const el = $("#doneAuto");
  // (pas de départ automatique vers le suivi quand il reste un autre panier à valider)
  if (!el || !$("#donePrepay").classList.contains("hidden") || !$("#doneWa").classList.contains("hidden") || !$("#multiDone").classList.contains("hidden")) { if (el) el.classList.add("hidden"); return; }
  let n = 8;
  const tick = () => { el.textContent = t("doneAuto", { n }); el.classList.remove("hidden"); if (n-- <= 0) { clearInterval(doneTimer); location.href = UI.trackUrl(saved); } };
  tick(); doneTimer = setInterval(tick, 1000);
}
["click", "input", "touchstart"].forEach(ev => $("#doneModal").addEventListener(ev, () => { if (doneTimer) { clearInterval(doneTimer); doneTimer = null; $("#doneAuto").classList.add("hidden"); } }, { passive: true }));
$("#refreshMine").addEventListener("click", loadMine);
$("#myOrders").addEventListener("click", onListClick);
$("#waFab").addEventListener("click", openChatMenu);
form.addEventListener("change", e => {
  const m = /^(pickup|dropoff)_kind$/.exec(e.target.name || "");
  if (!m) return;
  setKind(m[1], e.target.value);
  // Adresse enregistrée : le type de lieu choisi y est gardé (on ne le redemande plus)
  const w = m[1] === "pickup" ? "from" : "to", list = Store.getAddresses(), i = list.findIndex(a => isSavedPick(state.pick[w], a));
  if (i >= 0 && !list[i].brand && list[i].kind !== e.target.value) { try { Store.updateAddress(i, { kind: e.target.value }); renderToSum(); } catch (ex) { /* ignore */ } }
});
form.addEventListener("change", e => {
  if (e.target.name === "nearest_store" || e.target.name === "service") applyNearest();
  if (["has_tobacco", "has_alcohol", "service", "urgency", "date", "time"].includes(e.target.name)) syncAdult();
  if (e.target.name === "service") renderWhenHints();
});
form.shopping_list.addEventListener("input", () => {
  const v = form.shopping_list.value;
  if (TOBACCO_RE.test(v)) form.has_tobacco.checked = true;
  if (ALCOHOL_RE.test(v)) form.has_alcohol.checked = true;
  syncAdult();
  renderQuote();
});
$("#addStop").addEventListener("click", () => { if (state.stops.length < STOP.maxStops) { state.stops.push({ todo: "deposer" }); renderStops(); renderQuote(); $(`#stopsList [data-stop-addr="${state.stops.length - 1}"]`).focus(); } });
$("#stopsList").addEventListener("click", e => {
  const del = e.target.closest("[data-stop-del]");
  if (del) { state.stops.splice(Number(del.dataset.stopDel), 1); renderStops(); return renderQuote(); }
  const d = e.target.closest("[data-stop-do]");
  if (d) { state.stops[Number(d.dataset.stopDo)].todo = d.dataset.v; d.parentNode.querySelectorAll(".ch-chip").forEach(c => c.classList.toggle("on", c === d)); }
});
$("#stopsList").addEventListener("input", e => {
  const n = e.target.dataset.stopNo, note = e.target.dataset.stopNote;
  if (n != null) state.stops[Number(n)].number = e.target.value;
  if (note != null) state.stops[Number(note)].note = e.target.value;
});
document.addEventListener("click", e => { if (e.target.closest("[data-rules]")) { e.preventDefault(); openRules(); } });
$("#rulesClose").addEventListener("click", () => $("#rulesModal").classList.add("hidden"));
$("#rulesModal").addEventListener("click", e => { if (e.target.id === "rulesModal") $("#rulesModal").classList.add("hidden"); });
form.addEventListener("click", e => {
  const rd = e.target.closest("[data-ready]");
  if (rd) { state.phoneReady = Number(rd.dataset.ready); renderNoPayReady(); renderPhone(); return renderQuote(); }
  const g = e.target.closest("[data-geo]");
  if (g) return useMyPosition(g.dataset.geo, g);
  const s = e.target.closest("[data-save-addr]");
  if (s) return askSaveTag(s.dataset.saveAddr, s);
  const tg = e.target.closest("[data-save-tag]");
  if (tg) saveCurrentAddress(tg.dataset.for, tg, tg.dataset.saveTag);
});
document.addEventListener("click", e => { if (e.target.closest("[data-support]")) { e.preventDefault(); openSupport(); } });
setTimeout(checkChats, 1500);
setInterval(checkChats, 20000);
$("#mobileGo").addEventListener("click", async e => {
  e.preventDefault();
  if (cgNeedPick()) { if (UI.track) UI.track("order_block", { page: "e1:cartEmpty" }); return cgShowPick(); }
  if (wiz.on && wiz.step < wiz.n) { await autoPickAll(); return wizNext(); }
  $("#summary").scrollIntoView({ behavior: "smooth", block: "center" });
});

// Barre du bas : visible dans le formulaire, cachée quand le récapitulatif est à l'écran
if ("IntersectionObserver" in window) {
  const bar = $("#mobileBar");
  let inForm = false, summaryVisible = false;
  // (23/11, capture du patron : deux barres orange l'une sur l'autre) : quand la barre du bas est là, la barre
  // « Voir la commande » se retire ; toucher le total de la barre du bas ouvre la commande
  const update = () => { const on = inForm && !summaryVisible; bar.classList.toggle("show", on); document.body.classList.toggle("mbar-on", on); };
  const sum = bar.querySelector(".mb-sum");
  if (sum) { sum.setAttribute("role", "button"); sum.addEventListener("click", () => { try { if (state.shop && cartCount()) openCart(); } catch (e) { /* pas de panier */ } }); }
  new IntersectionObserver(es => { inForm = es[0].isIntersecting; update(); }).observe(form);
  new IntersectionObserver(es => { summaryVisible = es[0].isIntersecting; update(); }).observe($("#summary"));
}
if (Store.ONLINE) setInterval(() => { loadMine(); loadSettings(); }, 60000);

// Commande en cours gardée sur le téléphone (2 h) : si le client appelle le commerce et que le téléphone
// ferme HOP! pendant l'appel, il retrouve tout en revenant
const LS_DRAFT = "livraison.draft.v1";
let draftTimer = null;
function saveDraft(now) {
  clearTimeout(draftTimer);
  const write = () => {
    const values = {};
    [...form.elements].forEach(el => {
      if (!el.name || el.type === "file" || el.type === "password") return;
      if (el.type === "radio") { if (el.checked) values[el.name] = el.value; }
      else if (el.type === "checkbox") values[el.name] = el.checked;
      else values[el.name] = el.value;
    });
    try { localStorage.setItem(LS_DRAFT, JSON.stringify({ at: Date.now(), values, pick: state.pick, phoneReady: state.phoneReady, cart: state.cart, pharma: state.pharma, pharmaCat: state.pharmaCat, pharmaOpt: state.pharmaOpt, homeKind: state.homeKind })); } catch (e) { /* plein */ }
  };
  if (now === true) write(); else draftTimer = setTimeout(write, 300);
}
function clearDraft() { clearTimeout(draftTimer); forgetOpenShop(); try { localStorage.removeItem(LS_DRAFT); } catch (e) { /* ignore */ } }
function restoreDraft() {
  let d = null;
  try { d = JSON.parse(localStorage.getItem(LS_DRAFT)); } catch (e) { /* ignore */ }
  if (!d || Date.now() - d.at > 2 * 3600000 || new URLSearchParams(location.search).get("c")) return;
  // Une commande commencée chez un commerce (fiche, catalogue) ne revient pas toute seule à l'ouverture de l'appli
  if (!reopenShop && d.pick && ["from", "to"].some(w => d.pick[w] && (d.pick[w].shopId || d.pick[w].partnerCode))) { clearDraft(); return; }
  ["from", "to"].forEach(w => { if (d.pick && d.pick[w] && !d.pick[w].partnerCode && !d.pick[w].shopId) onPlacePicked(w, d.pick[w], true); });
  Object.entries(d.values || {}).forEach(([k, v]) => {
    const el = form.elements[k];
    if (!el) return;
    if (el instanceof RadioNodeList || (el.length && el[0] && el[0].type === "radio")) {
      const r = form.querySelector(`input[name="${k}"][value="${CSS.escape(String(v))}"]`);
      if (r) r.checked = true;
    } else if (el.type === "checkbox") el.checked = !!v;
    else if (el.type !== "radio") el.value = v;
  });
  if (d.phoneReady != null) state.phoneReady = d.phoneReady;
  if (d.pharma) state.pharma = d.pharma;
  if (d.pharmaOpt) state.pharmaOpt = d.pharmaOpt;
  // Le rayon et sa catégorie reviennent tels quels après un rafraîchissement
  if (d.homeKind && !state.homeKind && EXAMPLES.some(e => e.id === d.homeKind)) applyKind(d.homeKind);
  if (d.pharmaCat) state.pharmaCat = d.pharmaCat;
  syncNoCode();
  syncVisibility();
  renderQuote();
}
form.addEventListener("input", saveDraft);
form.addEventListener("change", saveDraft);
document.addEventListener("click", e => { if (e.target.closest("[data-shop-call], [data-ready]")) saveDraft(true); });
document.addEventListener("visibilitychange", () => { if (document.hidden) saveDraft(true); });
try { restoreDraft(); } catch (e) { /* brouillon illisible : on repart de zéro */ }
// Accueil : l'adresse du client (dernière livrée, sinon Maison) est déjà dans « Livrer à » ; il choisit ensuite quoi / où récupérer
try { ensureDefaultTo(); } catch (e) { /* ignore */ }
// Fenêtre de l'appli client : l'espace livreur ouvert d'ici proposera d'installer sa propre appli
UI.markClientApp();

// Ouvert depuis Facebook / Instagram : bandeau « ouvrez HOP! dans votre navigateur » (position et adresses enregistrées).
// (patron, 02/12) Le seul essai de « Ma position » de la veille venait de là : bouton qui ouvre vraiment Chrome (Android)
// ou Safari (iPhone), « Copier le lien » pour tous ; et le bandeau revient (même fermé) quand la position y est refusée.
function showInAppBar(force) {
  if (!inAppBrowser()) return;
  try { if (!force && sessionStorage.getItem("hop.inAppOff")) return; } catch (e) { /* ignore */ }
  const old = document.querySelector(".inapp-bar");
  if (old) { old.classList.remove("ia-flash"); void old.offsetWidth; old.classList.add("ia-flash"); return; }
  const android = /Android/i.test(navigator.userAgent), bar = document.createElement("div");
  bar.className = "inapp-bar";
  const here = `${location.host}${location.pathname}${location.search}`;
  const open = android ? `intent://${here}#Intent;scheme=https;package=com.android.chrome;end` : `x-safari-https://${here}`;
  bar.innerHTML = `<span>${UI.esc(t("inAppMsg")).replace("HOP!", '<bdi dir="ltr">HOP!</bdi>')}</span><div class="ia-acts"><a class="btn btn-sm btn-primary" href="${UI.esc(open)}">${UI.esc(t(android ? "inAppBtn" : "inAppSafari"))}</a><button type="button" class="btn btn-sm btn-ghost ia-copy">${UI.esc(t("inAppCopy"))}</button></div>${android ? "" : `<small>${UI.esc(t("inAppIos"))}</small>`}<button type="button" class="ia-x" aria-label="✕">✕</button>`;
  bar.addEventListener("click", e => {
    if (e.target.closest(".ia-x")) { bar.remove(); try { sessionStorage.setItem("hop.inAppOff", "1"); } catch (x) { /* ignore */ } return; }
    if (e.target.closest(".ia-copy")) {
      const url = location.href;
      const ok = () => toastCart(t("inAppCopied"), 4000);
      (navigator.clipboard && navigator.clipboard.writeText ? navigator.clipboard.writeText(url) : Promise.reject()).then(ok).catch(() => {
        try { const ta = document.createElement("textarea"); ta.value = url; document.body.appendChild(ta); ta.select(); document.execCommand("copy"); ta.remove(); ok(); } catch (x) { /* ignore */ }
      });
    }
  });
  document.body.appendChild(bar);
}
showInAppBar();
// Téléphone du patron : mode patron sur la page client (crayon ✏️ sur chaque produit)
Store.amBoss().then(b => { if (!b) return; state.boss = true; if (state.shop) { renderCatalog(); bossMapLoad(state.shop.code); } if (rayonOn()) renderPharma(); }).catch(() => {});
// Accessibilité (22/11) : noms lus par les lecteurs d'écran (bouton « Nous écrire », champs de recherche)
function a11yNames() {
  const fab = $("#waFab"); if (fab) fab.setAttribute("aria-label", t("chatFab"));
  const hf = $("#homeFind"); if (hf && !hf.getAttribute("aria-label")) hf.setAttribute("aria-label", t("a11ySearch"));
  document.querySelectorAll("[data-cg-q]").forEach(i => i.setAttribute("aria-label", t("a11ySearch")));
}
a11yNames();
window.addEventListener("hop:lang", a11yNames);
new MutationObserver(() => { const q = document.querySelector("[data-cg-q]:not([aria-label])"); if (q) q.setAttribute("aria-label", t("a11ySearch")); })
  .observe(document.getElementById("catalogBox") || document.body, { childList: true, subtree: true });
// L'application a démarré : plus de bandeau « recharger » pour les erreurs suivantes
window.hopReady = true;

// ===== Panier : gardé 7 jours sur le téléphone, enregistré pour le patron (paniers abandonnés, relances) =====
// Un seul panier à la fois : les produits d'un commerce (catalogue) ou les articles d'un rayon (pharmacie, makolet…).
// Il se met à jour seulement quand le client ajoute ou enlève un article : quitter la page ne le vide pas.
const LS_CART = "livraison.cart.v1", CART_DAYS = 7;
function cartSnap() {
  if (state.shop && cartLines().length) {
    const lines = cartLines();
    return { kind: "shop", shop_code: state.shop.code, shop_name: UI.bi(state.shop.name),
      items: lines.map(l => ({ n: UI.bi(l.p.name), q: l.qty, p: Number(l.p.price) || null })), count: cartCount(), total: cartTotal() };
  }
  const r = rayonOn();
  const picked = r ? rayonPicked(r) : [];
  if (picked.length) {
    // Prix indicatif seulement quand il est affiché au client (jamais pour le tabac)
    const items = picked.map(([k, q]) => { const e = rayonEntry(r, k); return e ? { n: phName(e.x) + (e.v ? " · " + phName(e.v) : ""), e: e.x.e, q, p: e.p ? priceMid(e.p) : null } : null; }).filter(Boolean);
    return { kind: "rayon:" + r.id, shop_name: phName(r.card).replace(/^\P{L}+/u, ""), items, count: items.reduce((a, i) => a + i.q, 0),
      total: items.reduce((a, i) => a + (i.p || 0) * i.q, 0) || null };
  }
  return { kind: null, items: [], count: 0, total: null };
}
const cartStored = () => { try { const c = JSON.parse(localStorage.getItem(LS_CART)); return c && Date.now() - c.at < CART_DAYS * 86400000 ? c : null; } catch (e) { return null; } };
cartAtStart = cartStored();
// (panier unique) Les articles des rayons gardés sur le téléphone sont repris tout de suite (pas seulement au toucher du panier)
if (cartAtStart && !cartAtStart.shop && cartAtStart.pharma && !Object.keys(state.pharma || {}).length) {
  state.pharma = Object.assign({}, cartAtStart.pharma); state.pharmaOpt = Object.assign({}, cartAtStart.pharmaOpt || {});
}
let cartSyncT = null, cartSent = "";
// L'étape où en est le client (panier, écrans de la commande, envoi) : le patron voit où il s'arrête
let cartStep = "panier";
function cartStepSet(s) {
  if (s === cartStep) return;
  cartStep = s;
  const snap = cartSnap();
  if (snap.count) cartSync(snap);
}
// Le téléphone du patron : ses paniers d'essai sont mis à part dans l'onglet Paniers
let bossDev = false;
try { bossDev = !!localStorage.getItem("livraison.session.admin.v1") || localStorage.getItem("livraison.demoBoss") === "1"; } catch (e) { /* ignore */ }
if (!bossDev) Store.amBoss().then(v => { if (v) bossDev = true; }).catch(() => {});
function cartSync(snap) {
  clearTimeout(cartSyncT);
  cartSyncT = setTimeout(() => {
    const prof = Store.getProfile() || {};
    const body = Object.assign({}, snap, { lang: I18N.lang, name: prof.contact_name || "", phone: prof.contact_phone || "",
      step: cartStep, boss: bossDev, open_notice: !!state.openNotice });
    const key = JSON.stringify(body);
    if (key === cartSent) return;
    cartSent = key;
    Store.cartSave(body).catch(() => { cartSent = ""; });
  }, 2000);
}
// Panier : dès le premier article, le nom et le téléphone (pour garder le panier et pouvoir rappeler le client).
// Redemandés à chaque nouvel article tant qu'ils manquent ; la commande les exige de toute façon.
var cartLastCount = ((cartStored() || {}).snap || {}).count || 0;   // panier retrouvé au lancement : on ne redemande pas tout de suite
// (Avant : une fenêtre « nom + téléphone » s'ouvrait dès le 1er article : la plupart des clients partaient là.
// Maintenant on ne coupe plus le client : il garde son panier s'il le veut, depuis le panier lui-même.)
function cartWho(snap) {
  const grew = snap.count > cartLastCount;
  cartLastCount = snap.count;
  let once = false; try { once = !!sessionStorage.getItem("hop.cartAdd"); if (grew) sessionStorage.setItem("hop.cartAdd", "1"); } catch (e) { /* ignore */ }
  if (grew && !once) UI.track("cart_add", { shop_code: state.shop ? state.shop.code : null, page: String(snap.kind || "").slice(0, 40) });
  if (grew && snap.count === 1) setTimeout(cartNotifAsk, 1500);
}
// 1er article : « On vous prévient ? » (une fine barre, une fois tous les 3 jours au plus). Accepté : ce téléphone recevra
// « 🛒 Votre panier vous attend » 30 min après, même sans nom ni numéro (et ses notifications de commande ensuite)
const LS_CN = "livraison.cartNotifAsked.v1";
function cartNotifAsk(force) {
  if (!window.Notification || !(CONFIG.push && CONFIG.push.publicKey)) return;
  if (Notification.permission === "granted") { UI.cartPushSubscribe(false); return; }
  if (Notification.permission !== "default" || !(force || cartSnap().count)) return;
  let last = 0;
  try { last = Number(localStorage.getItem(LS_CN)) || 0; } catch (e) { /* ignore */ }
  if (Date.now() - last < 3 * 86400000) return;
  try { localStorage.setItem(LS_CN, String(Date.now())); } catch (e) { /* ignore */ }
  let bar = $("#cartNotif");
  if (!bar) { bar = document.createElement("div"); bar.id = "cartNotif"; bar.className = "cart-notif"; document.body.appendChild(bar); }
  bar.innerHTML = `<span>${UI.esc(t("cnAsk"))}</span><button type="button" class="btn btn-sm btn-primary" data-cn-yes>${UI.esc(t("cnYes"))}</button><button type="button" class="cn-x" data-cn-no aria-label="✕">✕</button>`;
  bar.classList.remove("hidden");
}
document.addEventListener("click", async e => {
  const yes = e.target.closest("[data-cn-yes]"), no = e.target.closest("[data-cn-no]");
  if (!yes && !no) return;
  const bar = $("#cartNotif");
  if (bar) bar.classList.add("hidden");
  if (yes && await UI.cartPushSubscribe(true)) toastCart(t("cnOk"));
});
// ===== Panier unique (patron, 14/11 : « il nous faut un seul panier ») ==========================================
// Un magasin a des articles : c'est la commande principale. Les produits des rayons HOP! (tabac, courses, pharmacie…)
// la rejoignent tout seuls dans « À prendre aussi » (le livreur les prend au plus près), avec un seul total.
function rayFold() {
  if (!state.shop || !state.catalog || !cartLines().length || state.shop.demo) return false;
  const lines = rayLines();
  if (!lines.length) return false;
  state.extras = (state.extras || []).filter(Boolean);
  const names = [];
  lines.forEach(l => {
    const e = rayonEntry(l.r, l.k), nm = e ? phName(e.x) + (e.v ? " · " + phName(e.v) : "") : phName(l.it);
    const unit = e && e.p ? priceMid(e.p) : l.unit, ph = UI.safeImg(l.it.photo) || (l.it.img ? `img/qc/${l.it.img}.webp` : "");
    const old = state.extras.find(x => x.rk === l.k);
    if (old) { old.q = (Number(old.q) || 1) + l.q; old.p = unit ? unit * old.q : old.p; }
    else state.extras.push({ n: nm, q: l.q, p: unit ? unit * l.q : null, ph, e: l.it.e || "🛒", rk: l.k, adult: l.it.adult || null });
    if (l.it.adult === "tabac") form.has_tobacco.checked = true;
    if (l.it.adult === "alcool") form.has_alcohol.checked = true;
    names.push(nm);
  });
  state.pharma = {};
  extrasNote(); syncAdult();
  toastCart(t("ufFolded", { items: names.slice(0, 3).join(", "), name: shopShortName() }), 4500);
  return true;
}
// Un magasin attend dans le panier (celui ouvert, celui gardé sur le téléphone, ou un autre magasin gardé)
const shopCartWaiting = () => !!((state.shop && cartLines().length) || (cartStored() && cartStored().shop) || multiList().length);
// Le bouton panier, de partout : la commande principale (le magasin) s'ouvre avec TOUT dedans (ses articles, les rayons,
// les autres magasins) ; sans magasin : le panier des rayons ; seulement une commande préparée avec Hoppy : Hoppy
async function openOneCart() {
  if (state.shop && cartLines().length) { rayFold(); renderQuote(); saveDraft(); cartPersist(); return openCart(); }
  if (state.shop && proShopOn() && val("shop_order").trim()) return listGo();
  const c = cartStored(), keepRay = Object.assign({}, state.pharma || {}, c && !c.shop ? c.pharma || {} : {}), keepOpt = Object.assign({}, state.pharmaOpt || {}, c && !c.shop ? c.pharmaOpt || {} : {});
  if ((c && c.shop) || multiList().length) {
    if (c && c.shop) return openStoredCart();
    const m = multiList()[0];
    await loadShop(m.code, true);
    // (le menu arrive : les articles des rayons rejoignent la commande, puis le panier s'ouvre)
    const t0 = Date.now();
    await new Promise(ok => { const w = () => (state.catalog || Date.now() - t0 > 6000 ? ok() : setTimeout(w, 150)); w(); });
    state.pharma = Object.assign({}, keepRay); state.pharmaOpt = keepOpt;
    rayFold(); renderCatalog(); renderQuote(); saveDraft(); cartPersist();
    if (cartCount()) openCart();
    return;
  }
  if (c) return openStoredCart();
  if (hvKeepGet && hvKeepGet() && Store.iaAssist) return hvOpen();
  return openStoredCart();
}
function cartPersist() {
  rayFold();
  // (un panier de magasin gardé sur le téléphone n'est jamais écrasé par des articles de rayon : il est mis de côté, gardé)
  if (!state.shop) { const c0 = cartStored(), s0 = cartSnap(); if (c0 && c0.shop && s0.count && s0.kind !== "shop") multiParkStored(""); }
  const snap = cartSnap();
  cartWho(snap);
  try {
    if (snap.count) localStorage.setItem(LS_CART, JSON.stringify({ at: Date.now(), snap, cart: state.cart, mods: state.cartMods || {}, pharma: state.pharma, pharmaOpt: state.pharmaOpt,
      extras: snap.kind === "shop" ? (state.extras || []).filter(Boolean) : [],
      homeKind: state.homeKind, shop: snap.kind === "shop" ? { code: state.shop.code, dir: state.shopDir || "" } : null }));
    else localStorage.removeItem(LS_CART);
  } catch (e) { /* stockage plein */ }
  renderCartIcon();
  cartSync(snap);
}
// « Vider le panier » (panier d'un commerce, rayon, ou panier gardé 7 jours) : tout repart à zéro, le patron le voit « vide »
function cartClearAll() {
  state.cart = {}; state.cartMods = {}; state.pharma = {}; state.pharmaMsg = "";
  // (panier unique : les articles « à prendre aussi » et la commande gardée de Hoppy partent aussi)
  if ((state.extras || []).length) { state.extras = []; try { extrasNote(); } catch (e) { /* ignore */ } }
  try { hv.basket = []; hv.lastOut = null; hvKeepClear(); hvKeepBar(); } catch (e) { /* Hoppy pas encore prêt */ }
  try { form.has_tobacco.checked = form.has_alcohol.checked = form.adult_ok.checked = false; syncAdult(); } catch (e) { /* ignore */ }
  // (aussi les paniers gardés dans les autres magasins : sinon la pastille « Reprendre mon panier » et le chiffre restaient)
  state.multi = {}; multiSave();
  try { renderMulti(); } catch (e) { /* ignore */ }
  const sh = $("#cartSheet"); if (sh) sh.classList.add("hidden");
  try { renderCatalog(); } catch (e) { /* pas de commerce ouvert */ }
  try { renderPharma(); } catch (e) { /* ignore */ }
  renderQuote(); saveDraft(); cartPersist(); cartDone();
  toastCart(t("cartCleared"));
}
document.addEventListener("click", async e => {
  if (!e.target.closest("[data-cart-clear]")) return;
  e.preventDefault(); e.stopPropagation();
  if ((await UI.confirm(t("cartClearQ")))) cartClearAll();
}, true);
function cartDone() {
  try { localStorage.removeItem(LS_CART); } catch (e) { /* ignore */ }
  renderCartIcon();
}
function renderCartIcon() {
  const b = $("#tbCart");
  if (!b) return;
  let parked = 0;
  try { parked = multiList().reduce((a, m) => a + (Number(m.count) || 0), 0); } catch (e) { /* pas encore prêt */ }
  const c = cartStored();
  let ray = 0, hop = 0;
  try { ray = rayLines().reduce((a, l) => a + l.q, 0); } catch (e) { ray = 0; }
  if (!ray && c && !c.shop) ray = c.snap.count;
  try { const k = !hv.hist.length && hvKeepGet(); hop = k && k.basket ? k.basket.reduce((a, b) => a + (Number(b.qty) || 1), 0) : 0; } catch (e) { hop = 0; }
  const shopN = state.shop && state.catalog ? cartCount() : c && c.shop ? c.snap.count : 0;
  const n = shopN + parked + ray + hop + (state.shop ? Math.max(hopBuyOn() ? hopExtraUnits() : 0, (state.extras || []).filter(Boolean).length) : 0);
  // Accueil : une fine pastille pour reprendre le panier gardé sur ce téléphone
  let pill = $("#homeCartPill");
  if (!pill && $("#homeNotices")) { pill = document.createElement("button"); pill.type = "button"; pill.id = "homeCartPill"; pill.className = "cart-resume hidden"; $("#homeNotices").before(pill); }
  if (pill) {
    pill.classList.toggle("hidden", !n);
    const gift = n && cartGiftDue(true);
    if (n) pill.innerHTML = `🛒 <b>${UI.esc(t("cartResume", { n }))}</b>${gift ? ` <em class="cr-gift"><bdi dir="ltr">🎁 −${UI.esc(money(CART_GIFT.off))}</bdi></em>` : c && c.snap && c.snap.shop_name ? ` <small>${UI.esc(c.snap.shop_name)}</small>` : ""} <i>›</i><span class="cr-x" role="button" tabindex="0" data-cart-clear aria-label="${UI.esc(t("cartClear"))}">✕</span>`;
  }
  // Petit saut de la pastille quand un article arrive dans le panier
  const nb = $("#tbCartN"), was = Number(nb.dataset.n || 0);
  nb.textContent = n > 99 ? "99+" : String(n); nb.dataset.n = n;
  if (n > was) { nb.classList.remove("pop"); void nb.offsetWidth; nb.classList.add("pop"); }
  $("#tbCartN").classList.toggle("hidden", !n);
  b.setAttribute("aria-label", n ? t("cartIconN", { n }) : t("cartIcon"));
}
// Toucher le panier : on retrouve ses articles là où il les avait mis
async function openStoredCart() {
  // (audit 30/12) seulement une liste écrite, sans article touché : on la montre, jamais « Votre panier est vide »
  if (state.shop && proShopOn() && !cartCount() && val("shop_order").trim()) return listGo();
  const c = cartStored();
  // Seulement un panier gardé dans un autre magasin : on y retourne, avec ses articles
  if (!c) { const m = multiList()[0]; if (m) { await loadShop(m.code, true); setTimeout(() => { if (cartCount()) openCart(); }, 400); return; }
    // (23/11, patron : « vide ? » alors que la pastille dit 1) des articles des rayons choisis sur ce téléphone mais pas
    // encore gardés : on ouvre leur panier au lieu de dire « vide »
    let rl = 0; try { rl = rayLines().length; } catch (e) { rl = 0; }
    if (rl) { if (state.shop) leaveShop(true); goPharma(); setTimeout(openRayCart, 350); return; }
    let hk = null; try { hk = hvKeepGet && hvKeepGet(); } catch (e) { hk = null; }
    if (hk && hk.basket && hk.basket.length) return hvOpen();
    emptyCartSheet(); renderCartIcon(); return; }
  if (c.shop) {
    if (!state.shop || state.shop.code !== c.shop.code) { state.shopDir = c.shop.dir || ""; await loadShop(c.shop.code, true); }
    const ids = cgProducts().map(p => p.id);
    state.cart = Object.fromEntries(Object.entries(c.cart || {}).filter(([id, q]) => ids.includes(id) && q > 0));
    state.cartMods = Object.fromEntries(Object.entries(c.mods || {}).filter(([id]) => state.cart[id]));
    if ((c.extras || []).length && !(state.extras || []).filter(Boolean).length) { state.extras = c.extras.filter(Boolean); extrasNote(); }
    rayFold(); renderCatalog(); renderQuote(); saveDraft(); cartPersist();
    if (cartCount()) openCart(); else { cartDone(); toastCart(t("cartGone")); }
    return;
  }
  if (state.shop) leaveShop(true);
  state.pharma = Object.assign({}, c.pharma || {}); state.pharmaOpt = Object.assign({}, c.pharmaOpt || {});
  if (c.homeKind) { state.homeKind = null; applyKind(c.homeKind); }
  goPharma();
  // Le bouton panier ouvre un vrai panier : la liste des produits choisis (− / +, total), puis « Continuer »
  setTimeout(openRayCart, 350);
}
// --- Panier des rayons HOP! (pharmacie, courses, bébé…) : comme le panier d'un magasin -------------------------
function rayLines() {
  const out = [];
  for (const r of (window.Rayons ? Rayons.ALL : [])) for (const [k, q] of rayonPicked(r)) {
    const [rid, rest] = [r.id, k.slice(r.id.length + 1)], [iid, oi] = rest.split("|");
    const it = r.items.find(i => i.id === iid);
    if (!it) continue;
    const o = it.opt && it.opt[Number(oi) || 0], pr = (o && o.p) || it.p || (o && o.pb) || it.pb;
    const unit = !pr ? 0 : Array.isArray(pr) ? priceMid(pr) : Number(pr) || 0;
    out.push({ k, q, r, it, o, unit, rid });
  }
  return out;
}
function openRayCart() {
  if (!rayLines().length) return;
  renderRayCart();
  $("#rayCart").classList.remove("hidden");
}
function renderRayCart() {
  let m = $("#rayCart");
  if (!m) {
    m = document.createElement("div"); m.id = "rayCart"; m.className = "modal hidden item-sheet cart-sheet"; m.setAttribute("role", "dialog"); m.setAttribute("aria-modal", "true");
    m.innerHTML = `<div class="modal-box"><button type="button" class="it-x" data-ry-close aria-label="✕">✕</button><h3 class="cs-title" id="rayCartTitle"></h3>
      <div class="cs-list" id="rayCartBody"></div><div class="cs-total"><span id="rayCartTot"></span><b id="rayCartSum"></b></div><p class="cs-note" id="rayCartNote"></p>
      <div class="cs-btns"><button type="button" class="btn btn-primary btn-lg" data-ry-go></button><button type="button" class="btn btn-ghost btn-block" data-ry-more></button>
      <button type="button" class="cs-clear" data-cart-clear>🗑 <span></span></button></div></div>`;
    document.body.appendChild(m);
    m.addEventListener("click", e => {
      if (e.target === m || e.target.closest("[data-ry-close]")) return m.classList.add("hidden");
      const b = e.target.closest("[data-ry-plus], [data-ry-minus]");
      if (b) {
        const k = b.dataset.ryPlus || b.dataset.ryMinus, plus = !!b.dataset.ryPlus;
        state.pharma[k] = Math.max(0, (state.pharma[k] || 0) + (plus ? 1 : -1));
        if (!state.pharma[k]) delete state.pharma[k];
        try { renderPharma(); } catch (er) { /* ignore */ }
        renderQuote(); saveDraft(); cartPersist();
        if (!rayLines().length) { m.classList.add("hidden"); return; }
        return renderRayCart();
      }
      if (e.target.closest("[data-ry-more]")) { m.classList.add("hidden"); return goPharma(); }
      // (un magasin attend aussi dans le panier : une seule commande, le magasin d'abord avec ces articles dedans)
      if (e.target.closest("[data-ry-go]")) { m.classList.add("hidden"); if (multiList().length) return openOneCart(); const g = $("#mobileGo"); if (g) g.click(); }
    });
  }
  const lines = rayLines(), sum = lines.reduce((a, l) => a + l.unit * l.q, 0), n = lines.reduce((a, l) => a + l.q, 0);
  const pic = it => { const ph = UI.safeImg(it.photo) || (it.img ? `img/qc/${it.img}.webp` : ""); return ph ? `<img src="${ph}" alt="" />` : `<i>${UI.esc(it.e || "🛒")}</i>`; };
  $("#rayCartTitle").textContent = t("ryCartTitle", { n });
  $("#rayCartBody").innerHTML = lines.map(l => `<div class="cs-row"><span class="cs-pic white">${pic(l.it)}</span>
    <span class="cs-txt"><b><bdi>${UI.esc(phName(l.it))}</bdi></b>${l.o ? `<em class="cs-mods">${UI.esc(phName(l.o))}</em>` : ""}<small>${l.unit ? `≈ ${UI.esc(money(l.unit * l.q))}` : UI.esc(t("ryNoPrice"))}</small></span>
    <span class="it-qty cs-qty"><button type="button" data-ry-minus="${UI.esc(l.k)}" aria-label="−">${l.q > 1 ? "−" : "🗑"}</button><b>${l.q}</b><button type="button" data-ry-plus="${UI.esc(l.k)}" aria-label="+">+</button></span></div>`).join("");
  $("#rayCartTot").textContent = t("ryCartTot");
  $("#rayCartSum").textContent = sum ? "≈ " + money(Math.round(sum)) : "";
  const par = multiList();
  $("#rayCartNote").innerHTML = par.length ? `<span class="ry-also">🛍️ ${UI.esc(t("ufAlso", { list: par.map(x => `${x.short || x.name} (${x.count})`).join(", ") }))}</span>` : UI.esc(t("ryCartNote"));
  m.querySelector("[data-ry-go]").textContent = par.length ? t("ufAllGo") : t("ryCartGo");
  m.querySelector("[data-ry-more]").textContent = "+ " + t("ryCartMore");
  m.querySelector("[data-cart-clear] span").textContent = t("cartClear");
}
// Panier vide : la marche à suivre quand le commerce n'est pas encore sur HOP! (commander chez lui, puis la livraison ici)
// « HOP! » toujours lisible dans une phrase en hébreu
// « Ma commande est déjà prête » : on passe en simple retrait au commerce (prix de la livraison seule)
document.addEventListener("click", e => {
  const b = e.target.closest("[data-direct-ready]");
  if (!b) return;
  e.preventDefault();
  form.elements.service.value = "colis";
  syncVisibility();
  renderQuote();
  const f = form.pickup_address;
  if (f) { f.scrollIntoView({ behavior: "smooth", block: "center" }); setTimeout(() => f.focus(), 350); }
  const n = form.notes;
  if (n && !n.value.trim()) n.value = t("qDirectReadyNote");
});
const escHop = v => UI.esc(v).replace(/HOP!\u200E?/g, '<bdi dir="ltr">HOP!</bdi>').replace(/\u2066([^\u2069]*)\u2069/g, '<bdi dir="ltr">$1</bdi>');
function emptyCartSheet() {
  const old = $("#emptyCart"); if (old) old.remove();
  const box = document.createElement("div");
  box.className = "modal item-sheet cart-sheet"; box.id = "emptyCart"; box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true");
  box.innerHTML = `<div class="modal-box">
      <button type="button" class="it-x" data-ec-close aria-label="✕">✕</button>
      ${document.documentElement.classList.contains("d3") ? `<div class="ec-head"><div class="ec-hop"><img src="img/hoppy-vit.webp" alt="" width="58" height="94" decoding="async" /></div>
        <div><h3 class="cs-title">${UI.esc(t("csEmptyT"))}</h3><p>${escHop(t("csEmptyS"))}</p></div></div>`
      : `<img class="hoppy-pop" src="img/hoppy-mini.webp" alt="" width="74" height="120" decoding="async" />
      <h3 class="cs-title">${UI.esc(t("csEmptyT"))}</h3>`}
      <div class="cs-smart"><b class="cs-steps-t">${escHop(t("csSmartT"))}</b>
        <ol class="cs-steps"><li><i>1</i><span>${escHop(t("csStep1"))}</span></li><li><i>2</i><span>${escHop(t("csStep2"))}</span></li></ol></div>
      <div class="cs-btns"><button type="button" class="btn btn-primary btn-lg" data-ec-start>${D2 ? SCOOT_SVG : "🛵"} <span>${UI.esc(t("csStart"))}</span></button>
        <button type="button" class="btn btn-link" data-ec-shops>${UI.esc(t("csShops"))} ›</button></div></div>`;
  box.addEventListener("click", e => {
    if (e.target === box || e.target.closest("[data-ec-close]")) return box.remove();
    if (e.target.closest("[data-ec-start]")) { box.remove(); if (document.body.dataset.view !== "home") location.hash = "#accueil"; setTimeout(() => { const i = $("#homeTo"); if (i) { i.scrollIntoView({ block: "center", behavior: "smooth" }); i.focus({ preventScroll: true }); } }, 250); }
    if (e.target.closest("[data-ec-shops]")) { box.remove(); if (document.body.dataset.view !== "home") location.hash = "#accueil"; setTimeout(() => { const b = $("#homeProBox"); if (b) b.scrollIntoView({ block: "start", behavior: "smooth" }); }, 250); }
  });
  document.body.appendChild(box);
}
// --- Partager : l'appli, un commerce, un rayon (le lien s'ouvre directement au bon endroit) -------------
// Téléphone : la feuille de partage du téléphone (WhatsApp, Instagram, SMS…) ; ordinateur : lien copié + WhatsApp.
// ?src=partage : les visites venues d'un partage ont leur ligne dans 📊 Visites (onglet Compta du panel).
// La bulle « 💬 Nous écrire » se cache tant que la liste de recherche / de Hoppy est ouverte (elle recouvrait
// « Commander cette liste » : on touchait la bulle au lieu du bouton)
new MutationObserver(() => $("#waFab").classList.toggle("fab-off", !$("#homeFindList").classList.contains("hidden")))
  .observe($("#homeFindList"), { attributes: true, attributeFilter: ["class"] });
// Le message WhatsApp avec ce que le client a déjà choisi : liste de Hoppy, panier d'un magasin, liste « J'achète pour vous »
function waListMsg(from) {
  let list = "";
  try {
    if (from === "magic" && state.magic) list = mgText();
    else if (state.shop && proShopOn() && cartCount()) list = t("waListAt", { name: UI.bi(state.shop.name) }) + "\n" + cgProducts().filter(p => state.cart[p.id]).map(p => `${state.cart[p.id]} × ${UI.bi(p.name)}`).join("\n") + (form.shop_order.value.trim() ? "\n" + form.shop_order.value.trim() : "");
    else if (form.shopping_list.value.trim()) list = form.shopping_list.value.trim();
  } catch (e) { list = ""; }
  return list ? t("waListText").replace(/\n\n\n/, "\n" + list + "\n\n") : t("waListText");
}
// « Envoyez votre liste sur WhatsApp » (patron, 08/11) : photo, vocal ou texte, au WhatsApp de HOP!, qui crée la commande
document.addEventListener("click", e => {
  const a = e.target.closest("[data-wa-list]");
  if (!a) return;
  a.href = UI.waLink(CONFIG.whatsapp, waListMsg(a.dataset.waFrom));
  if (UI.track) UI.track("wa_list", { page: a.dataset.waFrom || (a.classList.contains("vit-wa") ? "accueil" : "commande") });
}, true);
const SHARE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const shareBase = () => UI.appUrl("");
async function shareLink(url, text) {
  if (navigator.share) {
    try { await navigator.share({ title: "HOP!", text, url }); return; } catch (e) { if (e && e.name === "AbortError") return; }
  }
  try { await navigator.clipboard.writeText(text + " " + url); toastCart(t("shareCopied")); } catch (e) { /* ignore */ }
  window.open(UI.waShare(text + " " + url), "_blank", "noopener");
}
document.addEventListener("click", e => {
  const a = e.target.closest("[data-share-app], [data-share-shop], [data-share-ray]");
  if (!a) return;
  e.preventDefault(); e.stopPropagation();
  if (a.hasAttribute("data-share-app")) return shareLink(shareBase() + "?src=partage", t("shareAppText"));
  if (a.hasAttribute("data-share-shop") && state.shop) {
    const s = state.shop;
    return shareLink(shareBase() + "?c=" + encodeURIComponent(s.code) + "&src=partage", (/HOP!/.test(UI.bi(s.name)) ? t("shareShopText2", { name: UI.bi(s.name) }) : t("shareShopText", { name: UI.bi(s.name) })));
  }
  const r = a.dataset.shareRay && Rayons.byId(a.dataset.shareRay);
  if (r) shareLink(shareBase() + "?k=" + encodeURIComponent(r.kind) + "&src=partage", t("shareRayText", { name: phName(r.title) }));
}, true);
function toastCart(msg, ms) {
  const d = document.createElement("div"), keep = ms || 2200;
  d.className = "cart-toast"; d.setAttribute("role", "status"); d.textContent = msg;
  document.body.appendChild(d);
  setTimeout(() => d.classList.add("out"), keep); setTimeout(() => d.remove(), keep + 400);
  return d;
}
if ($("#tbCart")) {
  $("#tbCart").addEventListener("click", openOneCart);
  document.addEventListener("click", e => { if (e.target.closest("#homeCartPill") && !e.target.closest("[data-cart-clear]")) openStoredCart(); });
  // « On livre quand même » : n'importe quel commerce → la case « On récupère où ? » de l'accueil
  document.addEventListener("click", e => {
    if (!e.target.closest("[data-any-shop]")) return;
    const i = $("#homeFrom");
    if (!i) return;
    i.scrollIntoView({ block: "center", behavior: "smooth" });
    setTimeout(() => i.focus({ preventScroll: true }), 400);
  });
  renderCartIcon();
  // Un panier gardé d'une autre visite : le patron le voit aussi (avec le nom et le n° si le client est connu)
  const c0 = cartStored();
  if (c0) cartSync(c0.snap);
  if (c0 && window.Notification && Notification.permission === "granted") UI.cartPushSubscribe(false);
  // Rechargé pour une nouvelle version pendant que le client remplissait son panier : on le lui rouvre
  let reopen = false;
  try { reopen = sessionStorage.getItem("hop.reopenCart") === "1"; sessionStorage.removeItem("hop.reopenCart"); } catch (e) { /* ignore */ }
  // (la notification « 🛒 Votre panier vous attend » ouvre l'appli avec ?cart=1 : le panier s'ouvre tout de suite)
  if ((reopen || BOOT_Q.has("cart")) && c0) setTimeout(() => openStoredCart().catch(() => {}), 600);
  // (la notification « Votre commande vous attend » d'une liste écrite : on rouvre le commerce avec la liste déjà remplie)
  if (!c0 && BOOT_Q.has("cart")) {
    let l = null; try { l = JSON.parse(localStorage.getItem("livraison.list.v1")); } catch (e) { l = null; }
    if (l && l.code && l.text && Date.now() - l.at < 3 * 86400000) location.replace("index.html?c=" + encodeURIComponent(l.code) + "&list=1");
  }
  if (BOOT_Q.has("list")) {
    let l = null; try { l = JSON.parse(localStorage.getItem("livraison.list.v1")); } catch (e) { l = null; }
    let n = 0;
    const fill = () => {
      if (!l || !l.text) return;
      if (state.shop && state.shop.code === l.code) { if (!val("shop_order").trim()) { form.shop_order.value = l.text; form.shop_order.dispatchEvent(new Event("input", { bubbles: true })); } return; }
      if (++n < 20) setTimeout(fill, 500);
    };
    setTimeout(fill, 800);
  }
}


// Liste écrite à la main chez un commerce, sans panier (patron, 21/11 : « des commandes commencées, jamais envoyées ») :
// gardée comme un panier (onglet 🛒 Paniers du patron) et relancée par notification « Votre commande vous attend »
const LS_LIST = "livraison.list.v1";
function listSnap() {
  const tx = val("shop_order").trim();
  if (!state.shop || tx.length < 3 || cartLines().length) return null;
  return { kind: "liste", shop_code: state.shop.code, shop_name: UI.bi(state.shop.name), items: [{ n: tx.slice(0, 300), q: 1, p: null }], count: 1, total: null };
}
form.shop_order.addEventListener("input", () => {
  const s = listSnap();
  if (!s) return;
  cartSync(s);
  try { localStorage.setItem(LS_LIST, JSON.stringify({ code: state.shop.code, text: s.items[0].n, at: Date.now() })); } catch (x) { /* ignore */ }
  clearTimeout(form.shop_order._ln);
  form.shop_order._ln = setTimeout(() => { try { cartNotifAsk(true); } catch (x) { /* ignore */ } }, 5000);
});
// Boutique HOP! : les articles écrits à la main comptent tout de suite dans la jauge (articles et top case)
form.shop_order.addEventListener("input", () => { try { goLabel(); } catch (x) { /* ignore */ } if (!hopBuyOn()) return; clearTimeout(form.shop_order._t); form.shop_order._t = setTimeout(() => { try { renderCartIcon(); renderCatalog(); } catch (e) { /* ignore */ } }, 400); });

// ===== Vaisselle au mikvé (patron, 18/11) =====================================================================
// « On emmène votre vaisselle au mikvé » : prix fixe (aller-retour 35 ₪ + service 50 ₪), tout est déjà défini ;
// HOP! va au mikvé de kelim le plus proche : le client donne seulement son adresse (et son nom, son téléphone).
// La course : départ = chez le client (on prend la vaisselle), arrivée = chez le client (on la ramène), aller-retour.
const MK = () => Object.assign({ trip: 35, service: 50 }, CONFIG.pricing.mikve || {});
const mkTotal = () => MK().trip + MK().service;
const mk = { when: "now", pay: "cash", busy: false };
function mikveOpen() {
  UI.track("mikve_open");
  let box = $("#mikveSheet");
  if (!box) { box = document.createElement("div"); box.id = "mikveSheet"; box.className = "modal mk-modal hidden"; document.body.appendChild(box); }
  const prof = Store.getProfile() || {}, list = Store.getAddresses().filter(a => !a.brand);
  const d = defaultDropAddr() || list[0] || null, e = UI.esc;
  const addrTxt = a => [a.street, a.number].filter(Boolean).join(" ");
  box.innerHTML = `<div class="mk-card" role="dialog" aria-modal="true">
    <button type="button" class="mk-x" data-mk-close aria-label="${e(t("mkClose"))}">✕</button>
    <div class="mk-hero"><span class="mk-ic"></span><div><h2>${e(t("mkTitle"))}</h2><p>${e(t("mkSub"))}</p></div></div>
    <ol class="mk-steps"><li>${e(t("mkStep1"))}</li><li>${e(t("mkStep2"))}</li><li>${e(t("mkStep3"))}</li></ol>
    <div class="mk-price"><div><span>${e(t("mkTrip"))}</span><b>${e(UI.money(MK().trip))}</b></div><div><span>${e(t("mkService"))}</span><b>${e(UI.money(MK().service))}</b></div>
      <div class="mk-tot"><span>${e(t("mkTotal"))}</span><b>${e(UI.money(mkTotal()))}</b></div></div>
    <form class="mk-form" novalidate>
      <h3>${e(t("mkWhere"))}</h3>
      ${list.length ? `<div class="mk-chips">${list.slice(0, 4).map((a, i) => `<button type="button" class="ch-chip" data-mk-addr="${i}">${e(a.tag === "home" ? t("tagHome") : a.tag === "work" ? t("tagWork") : addrTxt(a))}</button>`).join("")}</div>` : ""}
      <label class="mk-f mk-wide"><span>${e(t("mkStreet"))}</span><input name="street" autocomplete="street-address" value="${e(d ? addrTxt(d) : "")}" placeholder="${e(t("mkStreetPh"))}" /></label>
      <label class="mk-f"><span>${e(t("mkFloor"))}</span><input name="floor" inputmode="numeric" value="${e(d && d.floor || "")}" /></label>
      <label class="mk-f"><span>${e(t("mkApt"))}</span><input name="apt" value="${e(d && d.apt || "")}" /></label>
      <label class="mk-f"><span>${e(t("mkCode"))}</span><input name="code" value="${e(d && d.code || "")}" /></label>
      <label class="mk-f"><span>${e(t("mkCity"))}</span><select name="city">${CONFIG.cities.filter(c => UI.cityActive(c.id)).map(c => `<option value="${c.id}"${(d && (d.cityId || d.city) || CONFIG.homeCity) === c.id ? " selected" : ""}>${e(c[I18N.lang] || c.fr)}</option>`).join("")}</select></label>
      <h3>${e(t("mkWho"))}</h3>
      <label class="mk-f"><span>${e(t("mkName"))}</span><input name="name" autocomplete="name" value="${e(prof.contact_name || "")}" /></label>
      <label class="mk-f"><span>${e(t("mkPhone"))}</span><input name="phone" type="tel" inputmode="tel" autocomplete="tel" value="${e(prof.contact_phone || "")}" /></label>
      <label class="mk-f mk-wide"><span>${e(t("mkNote"))}</span><input name="note" placeholder="${e(t("mkNotePh"))}" /></label>
      <h3>${e(t("mkWhen"))}</h3>
      <div class="mk-seg" data-mk-seg="when"><button type="button" data-v="now" class="on">${e(t("mkNow"))}</button><button type="button" data-v="at">${e(t("mkLater"))}</button></div>
      <label class="mk-f mk-wide mk-at hidden"><span>${e(t("mkAt"))}</span><input name="at" type="datetime-local" /></label>
      <h3>${e(t("mkPay"))}</h3>
      <div class="mk-seg" data-mk-seg="pay"><button type="button" data-v="cash" class="on">${e(t("mkCash"))}</button><button type="button" data-v="bit">Bit</button></div>
      <p class="mk-err hidden"></p>
      <button type="submit" class="btn btn-primary btn-block mk-go">${e(t("mkGo", { price: UI.money(mkTotal()) }))}</button>
    </form></div>`;
  Object.assign(mk, { when: "now", pay: "cash", busy: false, list });
  const f = box.querySelector("form"), at = f.elements.at;
  const pad = n => String(n).padStart(2, "0"), loc = x => `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
  at.min = loc(new Date(Date.now() + 30 * 60000)); at.value = loc(new Date(Date.now() + 2 * 3600000));
  box.classList.remove("hidden");
  document.body.classList.add("modal-open");
  history.pushState({ mk: 1 }, "", location.href); here = location.href;
}
function mikveClose() { const b = $("#mikveSheet"); if (b) b.classList.add("hidden"); document.body.classList.remove("modal-open"); }
document.addEventListener("click", e => {
  const box = e.target.closest && e.target.closest("#mikveSheet");
  if (!box) return;
  if (e.target === box || e.target.closest("[data-mk-close]")) { mikveClose(); return; }
  const seg = e.target.closest("[data-mk-seg] button");
  if (seg) {
    const w = seg.parentElement.dataset.mkSeg;
    seg.parentElement.querySelectorAll("button").forEach(b => b.classList.toggle("on", b === seg));
    mk[w] = seg.dataset.v;
    if (w === "when") box.querySelector(".mk-at").classList.toggle("hidden", mk.when !== "at");
    return;
  }
  const ch = e.target.closest("[data-mk-addr]");
  if (ch) {
    const a = mk.list[Number(ch.dataset.mkAddr)], f = box.querySelector("form");
    if (!a) return;
    f.elements.street.value = [a.street, a.number].filter(Boolean).join(" ");
    f.elements.floor.value = a.floor || ""; f.elements.apt.value = a.apt || ""; f.elements.code.value = a.code || "";
    if (a.cityId || a.city) f.elements.city.value = a.cityId || a.city;
    mk.pickAddr = a;
    box.querySelectorAll("[data-mk-addr]").forEach(b => b.classList.toggle("on", b === ch));
  }
});
document.addEventListener("submit", async e => {
  const f = e.target.closest && e.target.closest("#mikveSheet form");
  if (!f) return;
  e.preventDefault();
  if (mk.busy) return;
  const v = n => String(f.elements[n].value || "").trim(), err = f.querySelector(".mk-err");
  const bad = msg => { err.textContent = msg; err.classList.remove("hidden"); };
  const need = ["street", "floor", "apt", "name", "phone"].filter(n => !v(n));
  f.querySelectorAll(".bad").forEach(x => x.classList.remove("bad"));
  need.forEach(n => f.elements[n].classList.add("bad"));
  if (need.length) { f.elements[need[0]].focus(); return bad(t("mkErrMissing")); }
  const tel = String(v("phone")).replace(/\D/g, "").replace(/^972/, "0");
  if (!/^05\d{8}$|^0[2-9]\d{7}$/.test(tel)) { f.elements.phone.classList.add("bad"); return bad(t("mkErrPhone")); }
  let when = new Date();
  if (mk.when === "at") { when = new Date(v("at")); if (isNaN(when) || when < Date.now() + 20 * 60000) { f.elements.at.classList.add("bad"); return bad(t("mkErrAt")); } }
  err.classList.add("hidden");
  mk.busy = true;
  const btn = f.querySelector(".mk-go"); btn.disabled = true; btn.textContent = t("mkSending");
  try {
    const city = v("city") || CONFIG.homeCity, cityObj = Pricing.cityById(CONFIG, city);
    const a = mk.pickAddr && [mk.pickAddr.street, mk.pickAddr.number].filter(Boolean).join(" ") === v("street") ? mk.pickAddr : null;
    let pt = a && a.lat != null ? { lat: a.lat, lon: a.lon, exact: !!a.exact } : null;
    if (!pt) { const g = await Pricing.geocode(`${v("street")}, ${cityObj ? cityObj.fr : ""}`, CONFIG.countryCode, 3000).catch(() => null); if (g) pt = { lat: g.lat, lon: g.lon, exact: false }; }
    const note = [t("mkCourierNote"), v("note") ? "📦 " + v("note") : ""].filter(Boolean).join("\n");
    const saved = await Store.createOrder({
      service: "colis", size: "moyen", lang: I18N.lang, urgency: mk.when === "at" ? "programmee" : "asap", round_trip: true,
      from_city: city, to_city: city, pickup_at: when.toISOString(),
      pickup_address: v("street"), pickup_lat: pt ? pt.lat : null, pickup_lon: pt ? pt.lon : null, pickup_exact: !!(pt && pt.exact),
      pickup_floor: v("floor"), pickup_apt: v("apt"), pickup_code: v("code") || null, pickup_contact: v("name"), pickup_phone: tel,
      dropoff_address: v("street"), dropoff_lat: pt ? pt.lat : null, dropoff_lon: pt ? pt.lon : null, dropoff_exact: !!(pt && pt.exact),
      dropoff_floor: v("floor"), dropoff_apt: v("apt"), dropoff_code: v("code") || null, dropoff_contact: v("name"), dropoff_phone: tel,
      contact_name: v("name"), contact_phone: tel, payment_method: mk.pay, payer: "moi",
      price: mkTotal(), discount: 0, distance_km: 0, notes: note
    });
    Store.saveProfile(Object.assign({}, Store.getProfile(), { contact_name: v("name"), contact_phone: tel }));
    UI.track("mikve_order");
    // Compte client créé tout seul, comme pour les autres commandes (patron, 19/11 : « ils doivent faire leur compte »)
    if (Store.ONLINE && !Store.clientAccount() && !document.documentElement.classList.contains("for-client"))
      await Promise.race([Store.clientAuto(v("name"), tel, "").catch(() => null), new Promise(r => setTimeout(r, 4000))]);
    location.href = UI.trackUrl(saved);
  } catch (ex) {
    mk.busy = false; btn.disabled = false; btn.textContent = t("mkGo", { price: UI.money(mkTotal()) });
    bad(t("mkErrSend", { phone: CONFIG.phoneDisplay }));
  }
});

})();

// (patron 25/11 : « j'ai encore l'ancienne version ») appli restée ouverte : quand elle revient à l'écran, on regarde si une nouvelle
// version est en ligne (numéro ?v= de client.js dans index.html) et on recharge (le panier est gardé) ; jamais pendant la saisie
(() => {
  const mine = (document.querySelector('script[src*="client.js?v="]') || {}).src, cur = mine && (mine.match(/v=(\d+)/) || [])[1];
  if (!cur) return;
  let last = 0;
  const check = () => {
    if (document.hidden || Date.now() - last < 120000) return; last = Date.now();
    fetch("index.html", { cache: "no-store" }).then(r => r.text()).then(h => {
      const v = (h.match(/client\.js\?v=(\d+)/) || [])[1];
      const typing = document.activeElement && /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName);
      if (v && v !== cur && !typing && !document.querySelector(".modal:not(.hidden), dialog[open]")) location.reload();
    }).catch(() => {});
  };
  document.addEventListener("visibilitychange", check);
  setInterval(check, 10 * 60000);
})();
