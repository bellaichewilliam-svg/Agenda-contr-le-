// ============================================================================
// Stockage des commandes, des livreurs et des réglages.
// - Mode démo (Supabase non configuré) : localStorage de l'appareil.
// - Mode en ligne : base Supabase (API REST + Auth), partagée par tous.
// ============================================================================

(function () {
"use strict";

const LS = {
  orders: "livraison.orders.v1",
  tokens: "livraison.myTokens.v1",
  profile: "livraison.profile.v1",
  client: "livraison.client.v1",
  couriers: "livraison.couriers.v1",
  settings: "livraison.settings.v1",
  pendingCourier: "livraison.pendingCourier.v1",
  addresses: "livraison.addresses.v1",
  device: "livraison.device.v1",
  shops: "livraison.shops.v1",
  shopTokens: "livraison.shopTokens.v1",
  shopCodes: "livraison.shopCodes.v1",
  messages: "livraison.messages.v1",
  replies: "livraison.replies.v1",
  requests: "livraison.requests.v1",
  declines: "livraison.declines.v1",
  sales: "livraison.carnetSales.v1",
  planSales: "livraison.planSales.v1",
  chat: "livraison.chat.v1",
  catalog: "livraison.catalog.v1",
  docs: "livraison.docs.v1",
  penalties: "livraison.penalties.v1",
  topups: "livraison.topups.v1"
};
// Une session par espace (patron / livreur) pour pouvoir utiliser les deux
let sessionKey = "livraison.session.admin.v1";

const sb = CONFIG.supabase || {};
// Espace commerce de démonstration (commerce.html?demo=resto|boulangerie|boutique) : tout reste sur ce téléphone,
// dans des clés à part, rien n'est envoyé à la vraie base
const SANDBOX = /commerce/.test(location.pathname) && /(^|[?&])demo=(resto|boulangerie|boutique)(&|$)/.test(location.search);
if (SANDBOX) Object.keys(LS).forEach(k => { LS[k] = "sandbox." + LS[k]; });
const ONLINE = !!(sb.url && sb.anonKey) && !SANDBOX;
const DEMO_ADMIN_ID = "admin-demo";

const STATUSES = {
  nouvelle:  { label: "Nouvelle",      icon: "🆕" },
  confirmee: { label: "Acceptée",      icon: "✅" },
  recuperee: { label: "En route",      icon: "🛵" },
  livree:    { label: "Livrée",        icon: "📦" },
  refusee:   { label: "Refusée",       icon: "🚫" },
  annulee:   { label: "Annulée",       icon: "✖️" }
};
// Position du livreur montrée au client seulement pendant ces statuts
const LIVE = ["confirmee", "recuperee"];

function readJSON(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; }
  catch (e) { return fallback; }
}
function writeJSON(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* stockage indisponible */ }
}
function removeKey(key) { try { localStorage.removeItem(key); } catch (e) { /* ignore */ } }

function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  return "10000000-1000-4000-8000-100000000000".replace(/[018]/g, c =>
    (c ^ crypto.getRandomValues(new Uint8Array(1))[0] & 15 >> c / 4).toString(16));
}

function newRef() {
  const d = new Date();
  const ymd = String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0");
  return "C" + ymd + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
}

// --- Supabase REST ------------------------------------------------------------
async function rest(path, { method = "GET", body, token, prefer, timeout } = {}) {
  const headers = {
    apikey: sb.anonKey,
    Authorization: "Bearer " + (token || sb.anonKey),
    "Content-Type": "application/json"
  };
  if (prefer) headers.Prefer = prefer;
  const res = await fetch(sb.url.replace(/\/$/, "") + path, {
    method, headers, body: body ? JSON.stringify(body) : undefined,
    signal: timeout && window.AbortSignal && AbortSignal.timeout ? AbortSignal.timeout(timeout) : undefined
  });
  // Une page web à la place de la réponse de la base : une connexion filtrée (internet « casher », Wi-Fi d'hôtel…)
  // a bloqué l'envoi (vu le 15/11 : un client au Beit Habad). On le signale pour essayer le 2e chemin.
  const html = t => /^\s*</.test(t || "");
  if (!res.ok) {
    const t = await res.text();
    const err = new Error(html(t) ? "blocked_html" : (t || res.statusText));
    err.status = res.status;
    if (html(t)) err.html = true;
    throw err;
  }
  const text = await res.text();
  if (html(text)) { const err = new Error("blocked_html"); err.html = true; throw err; }
  return text ? JSON.parse(text) : null;
}

function session() { return readJSON(sessionKey, null); }

// Renouvellement du jeton : UN SEUL à la fois (patron, 19/11 : le panneau ne chargeait plus). Avant, plusieurs
// demandes (et plusieurs onglets : panneau + appli livreur) renouvelaient en même temps avec le même jeton ; la base
// y voit une fraude (« refresh_token_already_used »), coupe la connexion, et l'appli réessayait sans fin.
let refreshing = null;
async function refreshSession(failedToken) {
  if (refreshing) return refreshing;
  const run = async () => {
    const s = session();
    if (!s || !s.refresh_token) { const e = new Error("Session expirée"); e.status = 401; e.expired = true; throw e; }
    // Un autre onglet vient de le renouveler : on prend le nouveau, sans rien redemander
    if (failedToken && s.access_token !== failedToken) return;
    try {
      const data = await rest("/auth/v1/token?grant_type=refresh_token", { method: "POST", body: { refresh_token: s.refresh_token }, timeout: 12000 });
      // Page restée figée pendant l'attente : une autre a déjà renouvelé, on n'écrase pas sa connexion
      const cur = session();
      if (!cur || cur.refresh_token !== s.refresh_token) return;
      writeJSON(sessionKey, Object.assign({}, s, { access_token: data.access_token, refresh_token: data.refresh_token }));
    } catch (e) {
      const now = session();
      if (now && now.access_token !== s.access_token) return;   // renouvelé ailleurs pendant ce temps
      if (e.status === 400 || e.status === 401 || e.status === 403) sessionDead();
      throw e;
    }
  };
  refreshing = (navigator.locks && navigator.locks.request ? oneAtATime(run) : run())
    .finally(() => { refreshing = null; });
  return refreshing;
}
// Chacun son tour, mais jamais plus de 4 s d'attente (patron, 27/12 : « La connexion est lente… » sans fin) : une autre page HOP!
// mise en veille par le téléphone au milieu de son renouvellement gardait son tour pour toujours. On prend alors sa place.
function oneAtATime(run) {
  const name = "hop-auth-refresh", ctl = new AbortController();
  let mine = null;
  const go = () => { clearTimeout(timer); return (mine = run()); };
  const timer = setTimeout(() => ctl.abort(), 4000);
  return navigator.locks.request(name, { signal: ctl.signal }, go).catch(e => {
    clearTimeout(timer);
    if (mine) return mine;                       // notre tour a été repris par une autre page : on garde notre résultat
    if (!ctl.signal.aborted) throw e;
    return navigator.locks.request(name, { steal: true }, go).catch(e2 => { if (mine) return mine; throw e2; });
  });
}
// Connexion vraiment perdue : on l'oublie et on recharge une fois (l'écran de connexion s'affiche), au lieu de boucler
function sessionDead() {
  removeKey(sessionKey);
  try {
    if (sessionStorage.getItem("hop.authReload")) return;
    sessionStorage.setItem("hop.authReload", "1");
    setTimeout(() => location.reload(), 300);
  } catch (e) { /* ignore */ }
}

// Requête authentifiée, avec un nouvel essai après renouvellement du jeton
async function authRest(path, opts = {}) {
  const s0 = session();
  if (!s0) { const e = new Error("Session expirée"); e.status = 401; e.expired = true; throw e; }
  try {
    return await rest(path, Object.assign({}, opts, { token: s0.access_token }));
  } catch (e) {
    if (e.status !== 401) throw e;
    await refreshSession(s0.access_token);
    const s1 = session();
    if (!s1) throw e;
    return rest(path, Object.assign({}, opts, { token: s1.access_token }));
  }
}

// --- Démo : tables locales ------------------------------------------------------
function newCode(len, taken) {
  let c;
  do { c = Array.from(crypto.getRandomValues(new Uint8Array(len)), b => "ABCDEFGHJKMNPQRSTUVWXYZ23456789"[b % 31]).join(""); }
  while (taken.includes(c));
  return c;
}
function localCouriers() {
  const list = readJSON(LS.couriers, []);
  let changed = false;
  if (!list.some(c => c.id === DEMO_ADMIN_ID)) {
    list.push({ id: DEMO_ADMIN_ID, role: "admin", status: "actif", name: CONFIG.businessName,
      phone: CONFIG.phoneDisplay, bit_phone: CONFIG.bitPhone, accepted_terms_at: new Date().toISOString() });
    changed = true;
  }
  list.forEach(c => { if (!c.ref_code) { c.ref_code = newCode(5, list.map(x => x.ref_code)); changed = true; } });
  if (changed) writeJSON(LS.couriers, list);
  return list;
}
function localShops() { return readJSON(LS.shops, []); }
function localOrders() { return readJSON(LS.orders, []); }
function saveLocalOrders(list) { writeJSON(LS.orders, list); }
function myId() { const s = session(); return s && s.user_id; }

// --- Réglages (disponibilité, commission) -----------------------------------------
const DEFAULT_SETTINGS = {
  accepting: true, message: "", commission: CONFIG.platform.commissionPerCourse,
  referral_bonus: CONFIG.partners.bonusPerDelivery, priority_minutes: CONFIG.partners.priorityMinutes,
  wave_seconds: CONFIG.platform.waveSeconds, max_debt: CONFIG.platform.maxDebt, boss_first_seconds: 60, boss_takes: true, boss_only: false, zones_open: ["sharon"], addon_price: 10, addon_min: 15, addon_km: 2,
  carnet_unit: CONFIG.partners.carnet.price / CONFIG.partners.carnet.courses,
  referral_active_days: CONFIG.partners.activeDays,
  deliver_radius: CONFIG.platform.deliverRadius,
  pro_monthly: CONFIG.pro.monthly, pro_shop_share: CONFIG.pro.shopShare, pro_lead_min: CONFIG.pro.leadMinutes,
  pro_hop_share: CONFIG.pro.hopShare, pro_hop_share_client: CONFIG.pro.hopShareClient != null ? CONFIG.pro.hopShareClient : 1, pro_referrer_pct: CONFIG.pro.referrerPercent, pro_referrer_months: CONFIG.pro.referrerMonths,
  network_pct: CONFIG.platform.networkPercent, network_min: CONFIG.platform.networkMin,
  decline_streak_max: CONFIG.platform.declineStreakMax || 3,
  idle_warn_min: 170, idle_off_min: 180, duty_grace_min: 180, miss_streak_max: 2, miss_seconds: 45, decline_hold_min: 5,
  wait_free_min: CONFIG.pricing.waiting.freeMinutes, wait_step_min: CONFIG.pricing.waiting.stepMinutes,
  wait_step_price: CONFIG.pricing.waiting.stepPrice, wait_max: CONFIG.pricing.waiting.max,
  commission_pct: CONFIG.platform.commissionPercent, commission_min: CONFIG.platform.commissionPerCourse
};

// Commission d'une course : pourcentage du prix, au moins le minimum, arrondie au demi-shekel.
// Course du réseau du livreur (commerce qu'il a amené) : taux réseau, plus bas.
function commissionFor(price, st, network) {
  st = Object.assign({}, DEFAULT_SETTINGS, st || {});
  const pct = Number(network ? st.network_pct : st.commission_pct), min = Number(network ? st.network_min : st.commission_min);
  return Math.max(min, Math.round(Number(price || 0) * pct / 100 * 2) / 2);
}
// Valeur de la course pour le livreur : prix payé + réduction (payée par HOP) + part du commerce − part de HOP
const courseValue = o => Number(o.price || 0) + Number(o.discount || 0) + Number(o.shop_share || 0) - Number(o.hop_share || 0);
// Ce que le livreur gagne sur une course (avant pourboire)
const courierGain = o => courseValue(o) - Number(o.commission || 0);

async function getSettings() {
  if (ONLINE) {
    const rows = await rest("/rest/v1/settings?id=eq.1&select=*");
    return Object.assign({}, DEFAULT_SETTINGS, rows && rows[0]);
  }
  return Object.assign({}, DEFAULT_SETTINGS, readJSON(LS.settings, {}));
}

async function saveSettings(changes) {
  if (ONLINE) return authRest("/rest/v1/settings?id=eq.1", { method: "PATCH", body: changes, prefer: "return=minimal" });
  writeJSON(LS.settings, Object.assign(readJSON(LS.settings, {}), changes));
}

// --- Offre de bienvenue : une seule fois par numéro / téléphone / IP ------------------
// Identifiant de cet appareil (gardé aussi en cookie, plus difficile à effacer par erreur)
function deviceId() {
  let id = readJSON(LS.device, null);
  const m = document.cookie.match(/(?:^|; )hop_did=([^;]+)/);
  if (!id && m) id = m[1];
  if (!id) id = uuid();
  writeJSON(LS.device, id);
  document.cookie = `hop_did=${id}; max-age=${60 * 60 * 24 * 730}; path=/; SameSite=Lax`;
  return id;
}
const phoneKey = p => { let d = String(p || "").replace(/\D/g, ""); if (d.startsWith("972")) d = "0" + d.slice(3); return d; };
const isWelcome = code => !!(code && (CONFIG.promos.codes[code] || {}).welcome);

// true si l'offre a déjà servi pour ce numéro ou cet appareil
async function welcomeUsed(phone) {
  const key = phoneKey(phone);
  if (ONLINE) {
    return !!(await rest("/rest/v1/rpc/welcome_used", { method: "POST", body: { p_phone: key, p_device: deviceId() } }));
  }
  const dev = deviceId();
  return localOrders().some(o => isWelcome(o.promo_code) && !["annulee", "refusee"].includes(o.status)
    && (phoneKey(o.contact_phone) === key || o.device_id === dev));
}

// Le numéro est-il celui d'un commerce inscrit ? (un commerce qui commande ne reçoit pas : c'est son client)
async function phoneIsShop(phone) {
  if (!ONLINE || phoneKey(phone).length < 9) return false;
  try { return !!(await rest("/rest/v1/rpc/phone_is_shop", { method: "POST", body: { p_phone: phoneKey(phone) } })); } catch (e) { return false; }
}

// Nos propres adresses (rues et numéros d'OpenStreetMap, dans notre base) : aucune dépendance à un service extérieur
async function addrSearch(q, lat, lon) { return ONLINE ? (await rest("/rest/v1/rpc/adresse_cherche", { method: "POST", body: { p_q: q, p_lat: lat, p_lon: lon } })) || [] : []; }
async function addrNear(lat, lon) { return ONLINE ? await rest("/rest/v1/rpc/adresse_proche", { method: "POST", body: { p_lat: lat, p_lon: lon } }) : null; }

// --- Côté client -----------------------------------------------------------------
async function createOrder(order) {
  order = Object.assign({ token: uuid(), ref: newRef(), status: "nouvelle", payment_status: "en_attente", device_id: deviceId() }, order);
  const acct = clientAccount();
  if (ONLINE && acct) order.client_key = acct.key;
  if (!ONLINE && isWelcome(order.promo_code) && await welcomeUsed(order.contact_phone)) throw new Error("welcome_used");
  if (ONLINE) {
    // Coupure réseau (« Failed to fetch ») : un 2e essai 1,5 s plus tard ; si le 1er était en fait arrivé, le même jeton
    // revient en doublon (409) : la commande est bien enregistrée
    // Connexion filtrée (la réponse est une page web) : 2e chemin tout de suite, la commande encodée par un appel de
    // fonction neutre (mêmes contrôles dans la base) — patron, 15/11 : un client bloqué alors que tout le reste marchait
    const dup = e => e.status === 409 || /duplicate key/.test(e.message);
    const viaFn = () => rest("/rest/v1/rpc/hop_send", { method: "POST", body: { p: btoa(unescape(encodeURIComponent(JSON.stringify(order)))) } });
    try { await rest("/rest/v1/orders", { method: "POST", body: order, prefer: "return=minimal" }); }
    catch (e) {
      if (e.status && !e.html) throw e;
      if (!e.html) await new Promise(r => setTimeout(r, 1500));
      try { await (e.html ? viaFn() : rest("/rest/v1/orders", { method: "POST", body: order, prefer: "return=minimal" })); }
      catch (e2) {
        if (dup(e2)) { /* le 1er envoi était bien arrivé */ }
        else if (e2.status && !e2.html) throw e2;
        else if (e.html) throw e2;
        else { try { await viaFn(); } catch (e3) { if (!dup(e3)) throw e3; } }
      }
    }
    delete order.client_key;
    delete order.send_key;
    // Même règle que la base : payée directement au livreur (sauf carnet)
    order.direct_pay = order.payment_method !== "carnet";
    if (order.direct_pay) Object.assign(order, { paid_to: "livreur", prepaid_required: false });
  } else {
    // Même règle que la base en ligne : commerce et parrain retrouvés ici, jamais fournis par le client
    const settings = await getSettings();
    const shops = localShops();
    const digits = p => String(p || "").replace(/\D/g, "").slice(-9);
    order.first_order = !!digits(order.contact_phone) && !localOrders().some(x => digits(x.contact_phone) === digits(order.contact_phone) && !["annulee", "refusee"].includes(x.status));
    const firmKey = x => String(x.company || "").trim().toLowerCase();
    order.first_shop = !!(order.shop_id || firmKey(order)) && !localOrders().some(x => ((order.shop_id && x.shop_id === order.shop_id) || (firmKey(order) && firmKey(x) === firmKey(order))) && !["annulee", "refusee"].includes(x.status));
    const shop = order.shop_id && shops.find(x => x.id === order.shop_id && x.status !== "suspendu");
    const referrer = shop && localCouriers().find(c => c.id === shop.referrer_id);
    Object.assign(order, {
      shop_id: shop ? shop.id : null, shop_name: shop ? shop.name : null, referrer_id: referrer ? referrer.id : null,
      referral_bonus: referrer && referrer.role === "coursier" && referrer.network_perks ? Number(settings.referral_bonus) : 0, referral_status: "du",
      // Paiement direct : le client paie le livreur (Bit ou PayBox) ; seul le carnet est payé d'avance à HOP
      direct_pay: order.payment_method !== "carnet", prepaid_required: false,
      paid_to: order.payment_method === "carnet" ? "hop" : "livreur"
    });
    // Carnet pro : seulement le commerce lui-même (sa clé), dans Netanya, s'il lui reste des courses
    if (order.payment_method === "carnet") {
      if (!shop || shop.token !== order.shop_token || order.from_city !== "netanya" || order.to_city !== "netanya") throw new Error("carnet_invalid");
      if (!(shop.credits > 0)) throw new Error("carnet_empty");
      shop.credits--;
      writeJSON(LS.shops, shops);
      Object.assign(order, { price: Number(settings.carnet_unit), payment_status: "paye", paid_to: "hop", promo_code: null, discount: 0 });
    }
    delete order.shop_token;
    // HOP! Pro : commande d'un client chez un commerce abonné → le commerce la confirme et la prépare
    Object.assign(order, { shop_status: null, prep_minutes: null, ready_at: null, shop_share: 0, arrived_at: null, wait_fee: 0 });
    if (shop && planActive(shop) && String(order.shop_order || "").trim() && order.payment_method !== "carnet") {
      // « Le client paie » : pas de part du commerce, HOP prend sa part sur le prix payé par le client
      Object.assign(order, { shop_status: "attente", shop_share: shop.client_pays ? 0 : Number(settings.pro_shop_share), shop_order: String(order.shop_order).trim().slice(0, 1000) });
    } else order.shop_order = null;
    // Livraison offerte par le commerce : il paie toute la course au livreur, par Bit
    order.shop_pays = !!(order.shop_status && shop && shop.shop_pays);
    if (order.shop_pays) Object.assign(order, { payment_method: "bit", cash_note: null });
    // Course envoyée par le commerce (sa clé) : départ = le commerce, infos du client obligatoires, heure « prête »
    if (order.shop_sent) {
      const s = shops.find(x => x.token === order.send_key && x.status !== "suspendu");
      if (!s || s.id !== order.shop_id) throw new Error("shop_invalid");
      if (order.service !== "colis" || !["bit", "cash"].includes(order.payment_method) || !["moi", "destinataire"].includes(order.payer)) throw new Error("send_pay");
      if (!["dropoff_contact", "dropoff_phone", "dropoff_address", "dropoff_floor", "dropoff_apt"].every(k => String(order[k] || "").trim())) throw new Error("send_fields");
      const ready = new Date(Math.min(Math.max(new Date(order.pickup_at || Date.now()).getTime(), Date.now()), Date.now() + 3 * 3600000)).toISOString();
      Object.assign(order, { ready_at: ready, pickup_at: ready, from_city: s.city, pickup_address: s.address, pickup_lat: s.lat, pickup_lon: s.lon,
        pickup_contact: s.name, pickup_phone: s.phone, contact_name: s.name, contact_phone: s.phone });
    } else order.shop_sent = false;
    delete order.send_key;
    // Articles du catalogue : noms et prix repris du catalogue, produits disponibles seulement
    order.items_total = null;
    if (order.shop_order && Array.isArray(order.items) && order.items.length) {
      const products = localCatalog(shop.id).cat.products;
      const list = order.items.slice(0, 40).map(i => {
        const p = products.find(x => x.id === i.id && x.available);
        return p ? { id: p.id, name: p.name, price: Number(p.price), qty: Math.min(50, Math.max(1, parseInt(i.qty, 10) || 1)) } : null;
      }).filter(Boolean);
      if (list.length) {
        const note = String(order.items_note || "").trim().slice(0, 300);
        Object.assign(order, { items: list, items_total: list.reduce((s, i) => s + i.price * i.qty, 0), items_note: note || null,
          shop_order: (list.map(i => `${i.qty} × ${i.name}`).join("\n") + (note ? "\n💬 " + note : "")).slice(0, 1000) });
      } else order.items = null;
    } else order.items = null;
    if (shop && shop.paused && String(order.shop_order || "").trim()) throw new Error("shop_paused");
    // Commerce non partenaire (HOP! commande pour le client) : articles par lien du commerce, Bit à HOP! ou espèces
    order.goods_link = null;
    const hasGoods = Number(order.items_total) > 0 || !!String(order.shop_order || "").trim();
    if (!(shop && shop.cash_ok && hasGoods) || !["lien", "bit", "especes"].includes(order.goods_choice)) order.goods_choice = null;
    if (order.goods_choice === "especes" && order.payment_method !== "cash") throw new Error("goods_cash");
    if (order.goods_choice === "bit" && order.payment_method !== "bit") throw new Error("goods_bit");
    order.goods_pay = shop && hasGoods && (order.goods_choice === "lien" || (!order.goods_choice && (shop.pay_link || shop.pay_bit))) ? "a_payer" : null;
    // Réduction seulement avec un code (au plus 30 ₪, payée par HOP), part HOP du Pro, pas de pourboire
    Object.assign(order, {
      discount: order.promo_code ? Math.min(30, Math.max(0, Number(order.discount) || 0)) : 0,
      hop_share: order.shop_pays ? 0 : order.shop_share > 0 ? Math.min(order.shop_share, Number(settings.pro_hop_share))
        : order.shop_status ? Math.min(Math.max(0, Number(order.price) || 0), Number(settings.pro_hop_share_client)) : 0,
      network: false, tip: 0, tip_status: null,
      shop_ref: shop && /^[0-9]{3}$/.test(String(order.shop_ref || "")) ? order.shop_ref : null
    });
    // « J'achète pour vous » : le client règle le magasin lui-même, le livreur n'avance jamais d'argent
    // ou le livreur avance les articles (au plus 200 ₪, 100 ₪ avant 3 courses livrées) : par Bit, la course d'avance et
    // le ticket exact après la photo (goods_after) ; en espèces, la course + le ticket à la livraison
    const achat = order.service === "achat" && !order.shop_status;
    if (achat && order.goods_prepay) {
      if (!["bit", "cash"].includes(order.payment_method)) throw new Error("goods_prepay_bit");
      const done = localOrders().filter(x => x.status === "livree" && (String(x.contact_phone || "").replace(/\D/g, "") === String(order.contact_phone || "").replace(/\D/g, ""))).length;
      const cap = done >= 3 ? 200 : 100;
      if (!(Number(order.goods_budget) > 0)) throw new Error("goods_budget_required");
      if (Number(order.goods_budget) > cap) throw new Error("goods_cap_" + cap);
      order.goods_self_pay = false;
      order.goods_after = !!order.goods_after && order.payment_method === "bit";
    } else {
      if (achat && !order.goods_self_pay) throw new Error("goods_pay_required");
      order.goods_self_pay = order.service === "achat";
      Object.assign(order, { goods_prepay: false, goods_budget: 0, goods_after: false });
    }
    Object.assign(order, { goods_spent: null, goods_refund: null, goods_refund_status: null, goods_ticket_at: null });
    if (order.service === "achat" && !order.fits_topcase) throw new Error("topcase_required");
    order.fits_topcase = order.service === "achat";
    // Sans contact : type de lieu, code d'entrée (sauf maison) et n° d'appartement
    if (order.leave_at_door) {
      if (!order.dropoff_kind) throw new Error("door_kind");
      if ((order.dropoff_kind !== "maison" && !String(order.dropoff_code || "").trim()) || (order.dropoff_kind === "appartement" && !String(order.dropoff_apt || "").trim())) throw new Error("door_code");
    }
    // Colis à récupérer : même contrôle que la base (n°, nom ou code, rendez-vous à la poste), documents à vérifier
    if (order.service === "retrait") {
      if (!["poste", "superpharm", "relais", "locker", "autre"].includes(order.place_kind)) throw new Error("retrait_place");
      if (!String(order.tracking_number || "").trim()) throw new Error("retrait_tracking");
      if (order.place_kind === "locker") { if (!String(order.retrait_code || "").trim()) throw new Error("retrait_code"); }
      else { order.retrait_code = null; if (!String(order.parcel_name || "").trim()) throw new Error("retrait_name"); }
      if (order.place_kind === "poste") {
        const a = new Date(order.appt_at).getTime();
        if (!(a >= Date.now() - 15 * 60000 && a <= Date.now() + 30 * 86400000)) throw new Error("retrait_appt");
        order.pickup_at = new Date(a).toISOString();
      } else order.appt_at = null;
      Object.assign(order, { docs_status: "a_verifier", docs_note: null });
    } else Object.assign(order, { docs_status: null, docs_note: null, retrait_code: null });
    // Cas particuliers (même contrôle que la base) : ordonnance, dépôt à la poste, vente entre particuliers, code de remise
    if (order.service !== "achat") order.rx = false;
    if (order.service !== "colis") Object.assign(order, { post_send: false, p2p_sale: false });
    if (!order.p2p_sale) order.sale_paid = false; else if (!order.sale_paid) throw new Error("sale_unpaid");
    if (order.post_send) {
      const a = new Date(order.appt_at).getTime();
      if (!(a >= Date.now() - 15 * 60000 && a <= Date.now() + 30 * 86400000)) throw new Error("post_appt");
      order.pickup_at = new Date(Math.max(Date.now(), a - 30 * 60000)).toISOString();
    } else if (order.service !== "retrait") order.appt_at = null;
    if (order.service !== "retrait") order.docs_status = order.rx || order.post_send ? "a_verifier" : null;
    order.handoff_ok_at = null;
    order.handoff_code = order.handoff ? String(Math.floor(Math.random() * 10000)).padStart(4, "0") : null;
    // Commande passée par téléphone (commerce pas sur HOP!) : nom, déjà payée, heure « prête » (au plus 3 h)
    // (aussi chez un commerce HOP! sans paiement en ligne : le client commande et paie chez lui, puis dit quand c'est prêt)
    const directShop = order.shop_id && localShops().some(x => x.id === order.shop_id && !x.pay_link && !x.pay_bit && !x.cash_ok);
    if (order.phone_order && (!order.shop_id || directShop) && order.service !== "achat") {
      if (!String(order.pickup_name || "").trim()) throw new Error("phone_name_required");
      const ready = new Date(Math.min(Math.max(new Date(order.phone_ready_at || Date.now()).getTime(), Date.now()), Date.now() + 3 * 3600000));
      Object.assign(order, { pickup_name: String(order.pickup_name).trim().slice(0, 60), phone_ref: String(order.phone_ref || "").trim().slice(0, 20) || null,
        phone_ready_at: ready.toISOString(), ready_at: ready.toISOString(),
        pickup_at: new Date(Math.max(new Date(order.pickup_at).getTime(), ready.getTime())).toISOString() });
    } else Object.assign(order, { phone_order: false, pickup_name: null, phone_ref: null, phone_ready_at: null, phone_paid: false });
    hopBuyOrder(order, shop, settings);
    order.id = uuid();
    order.created_at = new Date().toISOString();
    order.commission = 0;
    order.commission_status = "du";
    const all = localOrders();
    all.push(order);
    saveLocalOrders(all);
  }
  const tokens = readJSON(LS.tokens, []);
  tokens.push(order.token);
  writeJSON(LS.tokens, tokens);
  return order;
}

// --- Boutiques HOP! (CONFIG.hopShops) : c'est le livreur HOP! qui fait les courses -------------------------
// Même règle que la base (orders_zzz_hop_buy) : la commande devient un achat (service « achat », pas de commerce à
// confirmer), 6 articles compris puis +1 ₪ pour HOP! par article en plus (24 au plus), place prise dans le top case.
const isHopShop = s => !!(s && (CONFIG.hopShops || []).includes(String(s.code || "").toUpperCase()));
// Place d'un article dans le top case, d'après sa taille écrite dans le nom (« 6 × 1,5 L » → 8, « 500 g » → 1) : 1 à 8
function hopPlace(name) {
  const m = String(name || "").match(/(?:(\d+)\s*[×x]\s*)?(\d+(?:[.,]\d+)?)\s*(kg|ml|l|g)(?![a-zà-ÿ])/i);
  let q = 0.3;
  if (m) { const v = parseFloat(m[2].replace(",", ".")), u = m[3].toLowerCase(); q = (u === "ml" || u === "g" ? v / 1000 : v) * (parseInt(m[1], 10) || 1); }
  return Math.min(8, Math.max(1, Math.ceil(q * 0.9)));
}
const itemsPlaces = items => (Array.isArray(items) ? items : []).reduce((n, i) => n + (Number(i.qty) || 1) * hopPlace(i.name), 0);
function hopBuyOrder(order, shop, settings) {
  order.hop_buy = !!(shop && isHopShop(shop) && Array.isArray(order.items) && order.items.length);
  order.buy_check = null; order.taken_at = null;
  if (!order.hop_buy) { order.buy_places = null; return; }
  const PI = CONFIG.pricing.purchaseItems || {}, units = order.items.reduce((n, i) => n + (Number(i.qty) || 1), 0);
  const ph = (localCatalog(shop.id).cat.products || []);
  order.items = order.items.map(i => { const p = ph.find(x => x.id === i.id); return Object.assign({}, i, { photo: p && p.photo ? p.photo : null }); });
  Object.assign(order, {
    service: "achat", shop_status: null, prep_minutes: null, ready_at: null, shop_share: 0, fits_topcase: true,
    // Livraison par Bit d'avance ; articles à la fin, au ticket de caisse (flux « ticket après » des achats)
    purchase_min: CONFIG.pricing.purchaseMinutes || 5, goods_prepay: true, goods_budget: Number(order.items_total || 0),
    goods_after: order.payment_method === "bit", goods_self_pay: false, goods_choice: null, goods_pay: null, buy_places: itemsPlaces(order.items),
    hop_share: Number(order.hop_share || 0) + Math.max(0, Math.min(units, PI.max || 24) - (PI.hopIncluded || 6)) * (PI.extraHop || 1)
  });
  if (order.payment_method === "cash") {
    const goods = Number(order.items_total || 0), note = [20, 50, 100, 200, 500].includes(Number(order.cash_note)) ? Number(order.cash_note) : 0;
    if (note && note < Number(order.price) + goods) throw new Error("cash_note_small");
    Object.assign(order, { cash_goods: goods, cash_note: note, cash_change: note ? note - Number(order.price) - goods : 0, cash_shop_after: false });
    order.cash_need = order.cash_change;
  } else Object.assign(order, { cash_goods: 0, cash_change: 0, cash_need: 0, cash_shop_after: false });
}
// La liste à cocher du livreur : { items: { <article>: "ok" | "manque" }, done } ; un article manquant est retiré
// (prix des articles recalculé, le client est prévenu)
const buyState = o => (o && o.buy_check && o.buy_check.items) || {};
const buyDone = o => !!(o && o.buy_check && o.buy_check.done);
function buyTotals(o) {
  const st = buyState(o), items = Array.isArray(o.items) ? o.items : [];
  const left = items.filter(i => st[i.id] !== "manque");
  return { n: items.length, ok: items.filter(i => st[i.id] === "ok").length, miss: items.filter(i => st[i.id] === "manque"),
    total: left.reduce((s, i) => s + Number(i.price) * (Number(i.qty) || 1), 0), left };
}
async function courierBuyCheck(id, item, state) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_buy_check", { method: "POST", body: { p_id: id, p_item: item, p_state: state } });
  const all = localOrders(), o = all.find(x => x.id === id && x.courier_id === myId() && x.status === "confirmee" && x.hop_buy);
  if (!o) return false;
  // Bit : la livraison est payée d'avance, avant de commencer les courses ; plus rien à cocher après le ticket
  if (o.payment_method !== "cash" && o.payment_status !== "paye") return { ok: false, error: "not_paid" };
  if (o.goods_spent != null) return { ok: false, error: "ticket_done" };
  const bc = Object.assign({ items: {}, done: false }, o.buy_check || {});
  bc.items = Object.assign({}, bc.items);
  const units = items => items.reduce((n, i) => n + (Number(i.qty) || 1), 0), u0 = units(buyTotals(o).left);
  const wasMiss = bc.items[item] === "manque";
  if (state === "done") {
    const t = buyTotals(Object.assign({}, o, { buy_check: bc }));
    if (t.ok + t.miss.length < t.n || !t.left.length) return false;
    bc.done = true;
  } else {
    if (!o.items.some(i => i.id === item)) return false;
    if (state === "ok" || state === "manque") bc.items[item] = state; else delete bc.items[item];
    bc.done = false;
  }
  o.buy_check = bc;
  const t = buyTotals(o);
  o.items_total = t.total; o.goods_budget = t.total;
  // Article manquant : son supplément « +2 ₪ au-delà de 6 » part aussi (1 ₪ HOP!, 1 ₪ livreur), commission recalculée
  // (décision du patron, même règle que la base : courier_buy_check)
  const PI = CONFIG.pricing.purchaseItems || {}, inc = PI.hopIncluded || 6, max = PI.max || 24;
  const xtra = u => Math.max(0, Math.min(u, max) - inc), d = xtra(units(t.left)) - xtra(u0);
  if (d) {
    o.price = Math.max(0, Number(o.price) + d * ((PI.extraCourier || 1) + (PI.extraHop || 1)));
    o.hop_share = Math.max(0, Number(o.hop_share || 0) + d * (PI.extraHop || 1));
    o.commission = commissionFor(courseValue(o), await getSettings(), !!o.network);
  }
  o.shop_order = t.left.map(i => `${i.qty} × ${i.name}`).join("\n");
  if (o.payment_method === "cash") {
    o.cash_goods = t.total;
    o.cash_change = Number(o.cash_note) > 0 ? Number(o.cash_note) - Number(o.price) - t.total : 0;
    o.cash_need = o.cash_change;
  }
  // Le client est prévenu dans sa langue (mêmes messages que la base)
  const he = o.lang === "he", it0 = o.items.find(i => i.id === item);
  const it = it0 && Object.assign({}, it0, { name: window.UI ? UI.bi(it0.name, he ? "he" : "fr") : it0.name }), say = body => chatLocalAdd({ thread: "o:" + o.id, author: "admin", author_name: "HOP!", image: null, body });
  if (it && state === "manque" && !wasMiss) say(he ? `❌ ${it.name}: חסר בחנות, הוסר מההזמנה. לא תשלמו עליו${d < 0 ? (o.payment_method !== "cash" ? `, וגם לא על התוספת שלו (${-2 * d} ₪, יורדים מהקבלה).` : `, וגם לא על התוספת שלו (${-2 * d} ₪). משלוח: ${o.price} ₪.`) : "."}`
    : `❌ ${it.name} : manquant au magasin, retiré de votre commande. Vous ne le payez pas${d < 0 ? (o.payment_method !== "cash" ? `, ni son supplément (${-2 * d} ₪, déduits du ticket).` : `, ni son supplément (${-2 * d} ₪). Livraison : ${o.price} ₪.`) : "."}`);
  else if (it && wasMiss && state !== "manque") say(he ? `✅ ${it.name}: נמצא בסוף, חזר להזמנה.` : `✅ ${it.name} : finalement trouvé, remis dans votre commande.`);
  if (state === "done") say(he ? "✅ הקניות בעגלה: השליח עובר בקופה ושולח לכם צילום של הקבלה."
    : "✅ Vos courses sont dans le panier : votre livreur passe en caisse et vous envoie la photo du ticket.");
  saveLocalOrders(all);
  return true;
}

// Bit : suppléments (2 ₪ l'article au-delà de 6) des articles manquants, déjà payés d'avance avec la livraison → déduits du ticket
function hopCredit(o) {
  if (!o || !o.hop_buy || o.payment_method === "cash" || !Array.isArray(o.items)) return 0;
  const PI = CONFIG.pricing.purchaseItems || {}, inc = PI.hopIncluded || 6, max = PI.max || 24;
  const xtra = u => Math.max(0, Math.min(u, max) - inc), units = l => l.reduce((n, i) => n + (Number(i.qty) || 1), 0);
  return (xtra(units(o.items)) - xtra(units(buyTotals(o).left))) * ((PI.extraCourier || 1) + (PI.extraHop || 1));
}
// Boutique HOP! : le ticket de caisse (photo + montant exact), même règle que la base (courier_hop_ticket)
function hopTicketLocal(all, o, a, photo) {
  if (!buyDone(o)) throw new Error("buy_check");
  if (o.goods_spent != null) throw new Error("ticket_done");
  const cash = o.payment_method === "cash";
  if (!cash && o.payment_status !== "paye") throw new Error("not_paid");
  const credit = hopCredit(o), due = Math.round((a - credit) * 100) / 100, he = o.lang === "he", ph = o.courier_bit || o.courier_phone || "";
  const body = cash ? (he ? `🧾 קבלה מהחנות: ${num2(a)} ₪. במסירה, במזומן: ${num2(Number(o.price) + a)} ₪ (משלוח ${num2(Number(o.price))} ₪ + קבלה).`
      : `🧾 Ticket du magasin : ${num2(a)} ₪. À la livraison, en espèces : ${num2(Number(o.price) + a)} ₪ (livraison ${num2(Number(o.price))} ₪ + ticket).`)
    : due <= 0 ? (he ? `🧾 קבלה מהחנות: ${num2(a)} ₪ − ${credit} ₪ (מוצר חסר): אין מה לשלם. HOP! מחזירה לכם ${num2(-due)} ₪.`
      : `🧾 Ticket du magasin : ${num2(a)} ₪ − ${credit} ₪ (article manquant) : rien à payer. HOP! vous rembourse ${num2(-due)} ₪.`)
    : he ? `🧾 קבלה מהחנות: ${num2(a)} ₪${credit ? ` − ${credit} ₪ (מוצר חסר) = ${num2(due)} ₪` : ""}. שלחו לי ${num2(due)} ₪ בביט${ph ? " למספר " + ph : ""}, ואני מביא לכם.`
    : `🧾 Ticket du magasin : ${num2(a)} ₪${credit ? ` − ${credit} ₪ (article manquant) = ${num2(due)} ₪` : ""} à payer. Envoyez-moi ${num2(due)} ₪ par Bit${ph ? " au " + ph : ""}, et je vous livre.`;
  chatLocalAdd({ thread: "o:" + o.id, author: "courier", author_name: o.courier_name, image: photo, body });
  const now = new Date().toISOString();
  if (cash) {
    Object.assign(o, { goods_spent: a, goods_ticket_at: now, goods_refund: 0, goods_refund_status: "ok", cash_goods: a,
      cash_change: Number(o.cash_note) > 0 ? Math.max(0, Number(o.cash_note) - Number(o.price) - a) : 0,
      cash_shop_at: now, cash_shop_amount: a, cash_courier_mode: "avance", cash_courier_at: now,
      buy_check: Object.assign({}, o.buy_check, { ticket: a, credit: 0, due: Number(o.price) + a }) });
    saveLocalOrders(all);
    return { ok: true, refund: 0, cash: Number(o.price) + a };
  }
  Object.assign(o, { goods_spent: a, goods_ticket_at: now, goods_refund: Math.abs(due), goods_refund_status: due > 0 ? "a_completer" : "ok",
    buy_check: Object.assign({}, o.buy_check, { ticket: a, credit, due }) });
  saveLocalOrders(all);
  return { ok: true, after: true, due, credit, refund: -due };
}

async function myOrders() {
  const tokens = readJSON(LS.tokens, []);
  const acct = clientAccount();
  if (ONLINE && acct) {
    // Connecté : ses courses sur tous ses téléphones, plus celles de ce téléphone pas encore rattachées
    const [mine, here] = await Promise.all([rest("/rest/v1/rpc/client_orders", { method: "POST", body: { p_key: acct.key } }),
      tokens.length ? rest("/rest/v1/rpc/orders_by_tokens", { method: "POST", body: { tokens } }) : []]);
    const seen = new Set((mine || []).map(o => o.id));
    return (mine || []).concat((here || []).filter(o => !seen.has(o.id)));
  }
  if (!tokens.length) return [];
  if (ONLINE) return rest("/rest/v1/rpc/orders_by_tokens", { method: "POST", body: { tokens } });
  return localOrders().filter(o => tokens.includes(o.token));
}

// --- Compte client : téléphone + mot de passe (clé de session gardée sur ce téléphone) ---------
function clientAccount() { return readJSON(LS.client, null); }
async function clientAfterLogin(r) {
  if (!r || !r.key) return null;
  writeJSON(LS.client, { key: r.key, client: r.client });
  // Ses courses passées depuis ce téléphone rejoignent son compte ; nom, téléphone et adresses partout
  const tokens = readJSON(LS.tokens, []);
  if (tokens.length) await rest("/rest/v1/rpc/client_claim", { method: "POST", body: { p_key: r.key, p_tokens: tokens } }).catch(() => 0);
  const c = r.client || {};
  const local = getAddresses(), keyOf = a => [a.street, a.number, a.city, a.apt].join("|").toLowerCase();
  const merged = (Array.isArray(c.addresses) ? c.addresses : []).concat(local.filter(a => !(c.addresses || []).some(b => keyOf(b) === keyOf(a)))).slice(0, 20);
  writeJSON(LS.addresses, merged);
  saveProfile(Object.assign({}, getProfile(), { contact_name: c.name || getProfile().contact_name, contact_phone: c.phone || getProfile().contact_phone, contact_email: c.email || getProfile().contact_email }));
  if (merged.length !== (c.addresses || []).length) pushAddresses();
  return c;
}
async function clientRegister(name, phone, email, password) {
  if (!ONLINE) throw new Error("demo");
  return clientAfterLogin(await rest("/rest/v1/rpc/client_register", { method: "POST", body: { p_name: name, p_phone: phone, p_email: email || null, p_password: password } }));
}
async function clientLogin(phone, password) {
  if (!ONLINE) throw new Error("demo");
  const r = await rest("/rest/v1/rpc/client_login", { method: "POST", body: { p_phone: phone, p_password: password } });
  if (r && r.error) throw new Error(r.error);
  return clientAfterLogin(r);
}
async function clientRefresh() {
  const acct = clientAccount();
  if (!ONLINE || !acct) return null;
  const c = await rest("/rest/v1/rpc/client_me", { method: "POST", body: { p_key: acct.key } }).catch(() => undefined);
  if (c === null) { removeKey(LS.client); return null; }   // session plus valable (mot de passe réinitialisé)
  if (c) writeJSON(LS.client, { key: acct.key, client: c });
  return c || acct.client;
}
async function clientSave(fields) {
  const acct = clientAccount();
  if (!ONLINE || !acct) return null;
  const c = await rest("/rest/v1/rpc/client_save", { method: "POST", body: Object.assign({ p_key: acct.key, p_name: null, p_phone: null, p_email: null, p_addresses: null }, fields) });
  if (c) writeJSON(LS.client, { key: acct.key, client: c });
  return c;
}
let pushTimer = null;
function pushAddresses() {
  if (!clientAccount()) return;
  clearTimeout(pushTimer);
  pushTimer = setTimeout(() => clientSave({ p_addresses: getAddresses() }).catch(() => {}), 800);
}
// Compte créé tout seul à la 1re commande (09/11) : mot de passe au hasard, le client en choisit un s'il veut
async function clientAuto(name, phone, email) {
  if (!ONLINE || clientAccount()) return null;
  const a = new Uint8Array(18); crypto.getRandomValues(a);
  const pw = Array.from(a, b => b.toString(36).padStart(2, "0")).join("");
  return clientRegister(String(name || "").trim() || String(phone || "").trim(), phone, email, pw);
}
async function clientSetPassword(pw) {
  const acct = clientAccount();
  if (!ONLINE || !acct) throw new Error("demo");
  return rest("/rest/v1/rpc/client_set_password", { method: "POST", body: { p_key: acct.key, p_password: pw } });
}
async function clientLogout() {
  const acct = clientAccount();
  if (ONLINE && acct) await rest("/rest/v1/rpc/client_logout", { method: "POST", body: { p_key: acct.key } }).catch(() => {});
  removeKey(LS.client);
}

async function cancelMyOrder(token) {
  if (ONLINE) return rest("/rest/v1/rpc/cancel_order", { method: "POST", body: { p_token: token } });
  const all = localOrders();
  const o = all.find(x => x.token === token && x.status === "nouvelle");
  if (o) { o.status = "annulee"; refundCarnet(o); chatStatus(o, "nouvelle"); saveLocalOrders(all); }
  return !!o;
}

// Suivi d'une course : commande + position de son livreur
async function trackOrder(token) {
  if (ONLINE) return rest("/rest/v1/rpc/track_order", { method: "POST", body: { p_token: token } });
  const order = localOrders().find(o => o.token === token);
  if (!order) return null;
  const c = localCouriers().find(x => x.id === order.courier_id);
  return Object.assign({}, order, LIVE.includes(order.status) && c && c.lat != null
    ? { courier_lat: c.lat, courier_lon: c.lon, courier_at: c.position_at } : {});
}

function getProfile() { return readJSON(LS.profile, {}); }

// Carnet d'adresses du client (sur son téléphone), les plus utilisées en premier
function getAddresses() { return readJSON(LS.addresses, []); }
// tag : "home" (Maison), "work" (Travail) ou "other" (avec un nom) ; une seule Maison et un seul Travail.
// Une adresse nommée garde son nom quand elle resservira dans une commande.
const TAG_RANK = { home: 0, work: 1, other: 2 };
function saveAddress(a) {
  const key = [a.street, a.number, a.city, a.apt].join("|").toLowerCase();
  let list = getAddresses().filter(x => [x.street, x.number, x.city, x.apt].join("|").toLowerCase() !== key);
  const old = getAddresses().find(x => [x.street, x.number, x.city, x.apt].join("|").toLowerCase() === key);
  const tag = a.tag || (old && old.tag) || null;
  const name = a.tag ? a.name || null : (old && old.name) || null;
  if (tag === "home" || tag === "work") list = list.map(x => (x.tag === tag ? Object.assign({}, x, { tag: null, name: null }) : x));
  list.unshift(Object.assign({}, a, { tag, name, uses: ((old && old.uses) || 0) + 1, at: Date.now() }));
  const rank = x => (x.tag in TAG_RANK ? TAG_RANK[x.tag] : 9);
  list.sort((x, y) => (rank(x) - rank(y)) || (y.uses - x.uses) || (y.at - x.at));
  writeJSON(LS.addresses, list.slice(0, 10));
  pushAddresses();
}
function deleteAddress(i) { const list = getAddresses(); list.splice(i, 1); writeJSON(LS.addresses, list); pushAddresses(); }
// Modifier une adresse enregistrée : Maison / Travail / autre nom, étage, appartement, code, note
function updateAddress(i, patch) {
  let list = getAddresses();
  if (!list[i]) return;
  // Seul le code (ou la note…) change : l'adresse garde son étiquette Maison / Travail et son nom
  if (!("tag" in patch)) patch = Object.assign({}, patch, { tag: list[i].tag || null, name: list[i].name || null });
  const tag = patch.tag === "other" && !patch.name ? null : patch.tag || null;
  if (tag === "home" || tag === "work") list = list.map((x, j) => (j !== i && x.tag === tag ? Object.assign({}, x, { tag: null, name: null }) : x));
  list[i] = Object.assign({}, list[i], patch, { tag, name: tag === "other" ? patch.name : null });
  const rank = x => (x.tag in TAG_RANK ? TAG_RANK[x.tag] : 9);
  list.sort((x, y) => (rank(x) - rank(y)) || (y.uses - x.uses) || (y.at - x.at));
  writeJSON(LS.addresses, list);
  pushAddresses();
}
// Le nom d'un commerce corrigé dans l'annuaire (« Samaki » → « Simaki ») : on corrige aussi les adresses enregistrées,
// sans changer leur ordre ni leurs étiquettes (Maison, Travail…)
function fixAddressBrands(fix) {
  let changed = false;
  const list = getAddresses().map(a => { const b = fix(a); if (b && b !== a.brand) { changed = true; return Object.assign({}, a, { brand: b }); } return a; });
  if (changed) { writeJSON(LS.addresses, list); pushAddresses(); }
  return changed;
}
function saveProfile(p) { writeJSON(LS.profile, p); }

// --- Connexion (patron et livreurs) ---------------------------------------------
// space : "admin" (espace patron) ou "coursier" (espace livreur)
function useSpace(space) { sessionKey = `livraison.session.${space}.v1`; }

async function login(email, password) {
  if (!ONLINE) {
    if (sessionKey.includes(".admin.")) {
      if (password !== CONFIG.demoAdminPin) throw new Error("Code incorrect.");
      localCouriers();
      writeJSON(sessionKey, { demo: true, user_id: DEMO_ADMIN_ID });
      return;
    }
    const c = localCouriers().find(x => x.email === email.toLowerCase() && x.password === password);
    if (!c) throw new Error("Email ou mot de passe incorrect.");
    writeJSON(sessionKey, { demo: true, user_id: c.id });
    return;
  }
  const data = await rest("/auth/v1/token?grant_type=password", { method: "POST", body: { email, password } })
    .catch(() => { throw new Error("Email ou mot de passe incorrect (ou email pas encore confirmé)."); });
  writeJSON(sessionKey, { access_token: data.access_token, refresh_token: data.refresh_token, user_id: data.user.id }); try { sessionStorage.removeItem("hop.authReload"); } catch (e) { /* ignore */ }
  // Inscription faite avant confirmation de l'email : on crée la fiche maintenant
  const pending = readJSON(LS.pendingCourier, null);
  if (pending && pending.email === email.toLowerCase()) {
    await saveFiche(pending.profile, data.user.id);
    if (pending.topcase) await sendTopcase(pending.topcase).catch(() => {});
    await sendDocs(pending.docs);
    removeKey(LS.pendingCourier);
  }
}

function logout() { removeKey(sessionKey); }

// Mot de passe oublié : Supabase envoie un lien ; en revenant, la page demande le nouveau mot de passe
async function resetPassword(email) {
  if (!ONLINE) throw new Error("Indisponible en mode démo.");
  const back = location.origin + location.pathname + "?reset=1";
  await rest("/auth/v1/recover?redirect_to=" + encodeURIComponent(back), { method: "POST", body: { email: email.toLowerCase() } });
}
async function setPassword(password) {
  if (!ONLINE) throw new Error("Indisponible en mode démo.");
  await authRest("/auth/v1/user", { method: "PUT", body: { password } });
}

// Retour du lien de confirmation du mail : Supabase met la session dans l'adresse (#access_token=…).
// On la garde, on crée la fiche préparée à l'inscription (même téléphone), puis on nettoie l'adresse.
async function adoptLinkSession() {
  if (!ONLINE || !/access_token=/.test(location.hash)) return false;
  const h = new URLSearchParams(location.hash.slice(1));
  const recovery = h.get("type") === "recovery";
  history.replaceState(null, "", location.pathname);
  let claims = {};
  try { claims = JSON.parse(atob(h.get("access_token").split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch (e) { return false; }
  if (!claims.sub) return false;
  writeJSON(sessionKey, { access_token: h.get("access_token"), refresh_token: h.get("refresh_token"), user_id: claims.sub }); try { sessionStorage.removeItem("hop.authReload"); } catch (e) { /* ignore */ }
  const pending = readJSON(LS.pendingCourier, null);
  if (pending && pending.email === String(claims.email || "").toLowerCase()) {
    await saveFiche(pending.profile, claims.sub);
    if (pending.topcase) await sendTopcase(pending.topcase).catch(() => {});
    await sendDocs(pending.docs);
    removeKey(LS.pendingCourier);
  }
  return recovery ? "recovery" : true;
}

// Compte connecté sans fiche (inscription commencée sur un autre téléphone) : on complète la fiche
// Fiche du livreur : créée si elle n'existe pas, sinon complétée (fiche ouverte par HOP avec son nom et son téléphone)
async function saveFiche(profile, id) {
  const p = Object.assign({ accepted_terms_at: new Date().toISOString() }, profile);
  if (await me()) return authRest("/rest/v1/rpc/courier_complete_profile", { method: "POST", body: { p } });
  return authRest("/rest/v1/couriers", { method: "POST", body: Object.assign({}, p, { id }), prefer: "return=minimal" });
}
async function completeCourier(profile, topcase, docs) {
  if (!ONLINE) throw new Error("Indisponible en mode démo.");
  await saveFiche(profile, myId());
  if (topcase) await sendTopcase(topcase);
  await sendDocs(docs);
  removeKey(LS.pendingCourier);
}
function sessionEmail() {
  const s = session();
  try { return JSON.parse(atob(s.access_token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).email || ""; } catch (e) { return ""; }
}

// Fiche du compte connecté (null si pas encore inscrit)
async function me() {
  const id = myId();
  if (!id) return null;
  if (!ONLINE) return localCouriers().find(c => c.id === id) || null;
  const rows = await authRest("/rest/v1/couriers?select=*&id=eq." + encodeURIComponent(id));
  return rows && rows[0] || null;
}

// Inscription d'un livreur (en attente de validation)
async function signupCourier(email, password, profile, topcase, docs) {
  email = email.toLowerCase();
  profile = Object.assign({}, profile, { accepted_terms_at: new Date().toISOString() });
  if (!ONLINE) {
    const list = localCouriers();
    if (list.some(c => c.email === email)) throw new Error("Un compte existe déjà avec cet email.");
    const c = Object.assign({ id: uuid(), email, password, role: "coursier", status: "en_attente", created_at: new Date().toISOString() }, profile,
      topcase ? { topcase, topcase_at: new Date().toISOString() } : {},
      docs && docs.length ? { docs: docs.map(d => Object.assign({ id: uuid(), created_at: new Date().toISOString() }, d)), docs_n: docs.length } : {});
    list.push(c);
    writeJSON(LS.couriers, list);
    writeJSON(sessionKey, { demo: true, user_id: c.id });
    return { needsConfirmation: false };
  }
  // Le lien du mail de confirmation ramène sur cette page (et non sur l'adresse par défaut du projet)
  const back = location.origin + location.pathname + "?confirme=1";
  // Nom et téléphone gardés avec le compte : le patron peut rappeler le livreur même s'il ne finit pas son inscription
  const meta = { name: profile.name || "", phone: profile.phone || "", city: profile.city || "", vehicle: profile.vehicle || "" };
  const data = await rest("/auth/v1/signup?redirect_to=" + encodeURIComponent(back), { method: "POST", body: { email, password, data: meta } })
    .catch(e => { throw new Error(/registered|exists/i.test(e.message) ? "Un compte existe déjà avec cet email." : "Inscription impossible : " + e.message); });
  // Email déjà inscrit : Supabase répond « OK » sans rien envoyer (compte sans identité) ; on le dit
  const u = data.user || data;
  if (!data.access_token && Array.isArray(u.identities) && !u.identities.length) {
    throw new Error("Un compte existe déjà avec cet email : touchez « J'ai déjà un compte » (ou « Mot de passe oublié ? »).");
  }
  if (!data.access_token) {
    // Supabase demande de confirmer l'email : la fiche sera créée à la 1re connexion
    writeJSON(LS.pendingCourier, { email, profile, topcase, docs: docs || [] });
    // Les comptes sont confirmés tout de suite côté base (hop_autoconfirm) : on se connecte et la fiche part maintenant
    try { await login(email, password); return { needsConfirmation: false }; }
    catch (e) { return { needsConfirmation: true }; }
  }
  writeJSON(sessionKey, { access_token: data.access_token, refresh_token: data.refresh_token, user_id: data.user.id }); try { sessionStorage.removeItem("hop.authReload"); } catch (e) { /* ignore */ }
  await authRest("/rest/v1/couriers", { method: "POST", body: Object.assign({}, profile, { id: data.user.id }), prefer: "return=minimal" });
  if (topcase) await sendTopcase(topcase);
  await sendDocs(docs);
  return { needsConfirmation: false };
}

// --- Courses (patron : toutes ; livreur : libres + les siennes) --------------------
async function listOrders() {
  if (ONLINE) return authRest("/rest/v1/orders?select=*&order=pickup_at.asc");
  const all = localOrders();
  const c = localCouriers().find(x => x.id === myId());
  if (!c) return [];
  if (c.role === "admin") return all;
  if (c.status !== "actif") return [];
  const st = await getSettings();
  return all.filter(o => o.courier_id === c.id || canSeeNew(o, c.id, st));
}

// Course libre visible (même règle que la base en ligne) : tout de suite pour le parrain du
// commerce ; sinon par vagues, le livreur en service le plus proche du départ d'abord.
// En ligne : bouton « en ligne » et position de moins de duty_grace_min minutes (Waze en avant-plan, GPS en pause)
const onlineNow = c => !!(c && c.online && c.position_at && Date.now() - new Date(c.position_at) < (CONFIG.platform.dutyGraceMinutes || 60) * 60000);
const declined = (orderId, courierId) => readJSON(LS.declines, []).some(d => d.order_id === orderId && d.courier_id === courierId);
// Quand la course devient visible : commande Pro ou par téléphone → pro_lead_min min avant l'heure « prête »
function offerFrom(o, st) {
  const created = new Date(o.created_at).getTime();
  // Le patron d'abord : les livreurs la reçoivent boss_first_seconds après (comme offer_from en ligne)
  // « Jamais : je les distribue moi-même » : aucune course libre pour les livreurs
  if (st.boss_only === true) return Infinity;
  const boss = st.boss_takes === false ? 0 : Number(st.boss_first_seconds || 0) * 1000;
  if (o.appt_at) return Math.max(created, new Date(o.appt_at) - 40 * 60000) + boss;
  return ((o.shop_status || o.phone_order) && o.ready_at ? Math.max(created, new Date(o.ready_at) - Number(st.pro_lead_min) * 60000) : created) + boss;
}
function canSeeNew(o, id, st) {
  if (o.status !== "nouvelle" || o.courier_id) return false;
  // Hors ligne, ou course déjà refusée : on ne la voit plus
  if (!onlineNow(localCouriers().find(c => c.id === id)) || declined(o.id, id)) return false;
  // HOP! Pro : proposée quand le commerce a accepté, pour arriver au moment où c'est prêt
  if (o.shop_status && !["acceptee", "prete"].includes(o.shop_status)) return false;
  // Colis à récupérer : seulement quand le patron a vérifié les documents
  if (o.docs_status && o.docs_status !== "ok") return false;
  if (Date.now() < offerFrom(o, st)) return false;
  if (o.referrer_id && o.referrer_id === id) return true;
  const ranked = o.pickup_lat == null ? [] : localCouriers()
    .filter(c => c.status === "actif" && c.role === "coursier" && c.lat != null && onlineNow(c) && !declined(o.id, c.id))
    .map(c => ({ id: c.id, d: (c.lat - o.pickup_lat) ** 2 + ((c.lon - o.pickup_lon) * Math.cos(o.pickup_lat * Math.PI / 180)) ** 2 }))
    .sort((a, b) => a.d - b.d);
  const rank = ranked.findIndex(x => x.id === id);
  // Hors service : après les livreurs en service (tout de suite s'il n'y en a aucun)
  const wait = (o.referrer_id ? Number(st.priority_minutes) * 60000 : 0) + Number(st.wave_seconds) * 1000 * Math.min(rank < 0 ? ranked.length : rank, 2);
  return Date.now() - offerFrom(o, st) >= wait;
}

// Ce que le livreur doit à HOP (positif) ou HOP lui doit (négatif), même calcul que la base :
// courses pas réglées (commission − part du commerce pour lui − réduction payée par HOP − course payée à HOP)
// − pourboires reçus par HOP − bonus réseau − part des abonnements Pro
const add = (list, f) => list.reduce((s, o) => s + f(o), 0);
// Ce que le livreur doit à HOP pour une course (même règle que course_due en ligne)
function courseDue(o) {
  const share = Number(o.shop_share || 0), hop = Number(o.hop_share || 0);
  return Number(o.commission || 0) - Number(o.discount || 0)
    + (o.direct_pay ? (share > 0 ? 0 : hop) : hop - share)
    - (o.paid_to === "hop" && o.payment_status === "paye" ? Number(o.price) : 0);
}
function balanceOf(id, all, plans) {
  return add(all.filter(o => o.courier_id === id && o.status === "livree" && o.commission_status !== "regle"),
      courseDue)
    - add(all.filter(o => o.courier_id === id && o.tip_status === "recu" && !o.direct_pay), o => Number(o.tip || 0))
    - add(all.filter(o => o.referrer_id === id && o.courier_id !== id && o.status === "livree" && o.referral_status !== "regle"), o => Number(o.referral_bonus || 0))
    - add((plans || (ONLINE ? [] : readJSON(LS.planSales, []))).filter(p => p.referrer_id === id && p.referrer_status !== "regle"), p => Number(p.referrer_share || 0));
}

// Crédit HOP prépayé du livreur : recharges validées − ce qu'il doit − retenues ; réservé = courses en cours
function creditOf(id) {
  const all = localOrders();
  const tops = add(readJSON(LS.topups, []).filter(x => x.courier_id === id && x.status === "ok"), x => Number(x.amount));
  const pen = add(readJSON(LS.penalties, []).filter(p => p.courier_id === id && p.status === "du"), p => Number(p.amount));
  return { credit: tops - balanceOf(id, all) - pen,
    reserved: add(all.filter(o => o.courier_id === id && ["confirmee", "recuperee"].includes(o.status)), o => Math.max(0, courseDue(o))) };
}
async function myCredit() {
  if (ONLINE) return authRest("/rest/v1/rpc/my_credit", { method: "POST", body: {} });
  const id = myId();
  return Object.assign(creditOf(id), { topups: readJSON(LS.topups, []).filter(x => x.courier_id === id) });
}
async function declareTopup(amount) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_topup_declare", { method: "POST", body: { p_amount: amount } });
  const a = Number(amount);
  if (!(a >= 5 && a <= 2000)) throw new Error("bad_amount");
  const list = readJSON(LS.topups, []);
  if (list.filter(x => x.courier_id === myId() && x.status === "attente").length >= 3) throw new Error("too_many");
  const t = { id: uuid(), courier_id: myId(), amount: a, status: "attente", note: null, created_at: new Date().toISOString(), decided_at: null };
  writeJSON(LS.topups, [t, ...list]);
  return t.id;
}
async function adminCredits() {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_credits", { method: "POST", body: {} });
  const couriers = localCouriers();
  return { credits: couriers.filter(c => c.role === "coursier").map(c => Object.assign({ courier_id: c.id }, creditOf(c.id))),
    topups: readJSON(LS.topups, []).map(x => Object.assign({ courier_name: (couriers.find(c => c.id === x.courier_id) || {}).name || "" }, x)) };
}
// Comptes (patron) : inscription finie ou pas, email confirmé, dernière connexion, notifications activées
// Visites du site (analytique) : seulement le patron, sur p_days jours (1 = aujourd'hui)
// Rayons à cocher : ce que le patron a changé (produits / catégories ajoutés, modifiés, masqués) — public ;
// gardé en cache local pour que la liste soit juste dès l'ouverture
const RAYONS_KEY = "livraison.rayons.v1";
async function rayonsLive() {
  if (!ONLINE) return readJSON(RAYONS_KEY, { cats: [], items: [] });
  const live = await rest("/rest/v1/rpc/rayons_live", { method: "POST", body: {} });
  if (live) writeJSON(RAYONS_KEY, live);
  return live;
}
const rayonsCached = () => readJSON(RAYONS_KEY, null);
// Patron : enregistrer un produit (kind = "item") ou une catégorie (kind = "cat") d'un rayon
async function adminRayonSave(kind, p) {
  if (ONLINE) return authRest(kind === "cat" ? "/rest/v1/rpc/admin_rayon_cat_save" : "/rest/v1/rpc/admin_rayon_item_save", { method: "POST", body: { p } });
  const live = readJSON(RAYONS_KEY, { cats: [], items: [] }), list = kind === "cat" ? live.cats : live.items, key = kind === "cat" ? "cat_id" : "item_id";
  let x = list.find(r => r.rayon === p.rayon && r[key] === p[key]);
  if (!x) { x = { rayon: p.rayon, [key]: p[key], hidden: false, position: 0 }; list.push(x); }
  Object.assign(x, p, { updated_at: new Date().toISOString() });
  writeJSON(RAYONS_KEY, live);
  return null;
}
async function adminAnalytics(days) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_analytics", { method: "POST", body: { p_days: days } });
  return null;
}
// Ce téléphone est celui du patron ou d'un livreur : ses visites (passées et futures) de l'appli client sont retirées des chiffres
async function staffVisitorMark() {
  if (!ONLINE) return;
  let v = null;
  try { v = localStorage.getItem("hop.visitor"); if (!v || localStorage.getItem("hop.staffMarked") === v) return; } catch (e) { return; }
  try { await authRest("/rest/v1/rpc/staff_visitor_mark", { method: "POST", body: { p_visitor: v } }); localStorage.setItem("hop.staffMarked", v); } catch (e) { /* plus tard */ }
}
// Entonnoir de commande (où les clients s'arrêtent) : null si la base n'est pas encore à jour
async function adminFunnel(days) {
  if (!ONLINE) return null;
  return authRest("/rest/v1/rpc/admin_funnel", { method: "POST", body: { p_days: days } }).catch(() => null);
}
// Ce que les clients cherchent (02/12) : mots les plus tapés, et ceux qui n'ont rien donné
async function adminSearches(days) {
  if (!ONLINE) return null;
  return authRest("/rest/v1/rpc/admin_searches", { method: "POST", body: { p_days: days } }).catch(() => null);
}
async function adminAccounts() {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_signups", { method: "POST", body: {} });
  return localCouriers().map(c => ({ id: c.id, email: c.email, created_at: c.created_at, confirmed: true, last_sign_in_at: null, has_fiche: true, push_n: 0 }));
}
// Patron : confirmer l'email d'un livreur dont le mail de confirmation n'arrive pas (inscription pas terminée)
// Fiche automatique d'un commerce (horaires, photo, menu, repris de sa page publique) : le commerce avec sa clé,
// juste après l'inscription ; le patron pour n'importe quel commerce
async function shopEnrich(token) {
  if (!ONLINE) return null;
  return rest("/functions/v1/shop-enrich", { method: "POST", body: { token } });
}
async function adminShopEnrich(id) {
  if (!ONLINE) return null;
  return authRest("/functions/v1/shop-enrich", { method: "POST", body: { shop_id: id } });
}
async function adminConfirmEmail(id) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_confirm_email", { method: "POST", body: { p_user: id } });
  return true;
}
async function decideTopup(id, ok) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_topup_decide", { method: "POST", body: { p_id: id, p_ok: !!ok } });
  const list = readJSON(LS.topups, []), t = list.find(x => x.id === id && x.status === "attente");
  if (!t) return false;
  Object.assign(t, { status: ok ? "ok" : "refuse", decided_at: new Date().toISOString() });
  writeJSON(LS.topups, list);
  return true;
}
async function addTopup(courierId, amount, note, paid) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_topup_add", { method: "POST", body: { p_courier: courierId, p_amount: amount, p_note: note || null, p_paid: paid !== false } });
  const a = Number(amount);
  if (!(a >= 5 && a <= 2000)) throw new Error("bad_amount");
  const t = { id: uuid(), courier_id: courierId, amount: a, status: "ok", note: note || null, created_at: new Date().toISOString(), decided_at: new Date().toISOString() };
  writeJSON(LS.topups, [t, ...readJSON(LS.topups, [])]);
  return t.id;
}
async function myBalance() {
  if (ONLINE) return Number(await authRest("/rest/v1/rpc/my_balance", { method: "POST", body: {} })) || 0;
  return balanceOf(myId(), localOrders());
}

// Démo : numéro suivant, commun aux reçus des courses et des carnets (comme receipt_seq en ligne)
function nextLocalReceipt() {
  return [...localOrders(), ...readJSON(LS.sales, [])].reduce((m, x) => Math.max(m, x.receipt_number || 0), 0) + 1;
}

// Démo : même règle que la base en ligne pour numéroter les reçus
function localReceipt(o) {
  const c = localCouriers().find(x => x.id === o.courier_id);
  if (o.status === "livree" && o.payment_status === "paye" && !o.receipt_number && o.payment_method !== "carnet" && c && c.role === "admin") {
    o.receipt_number = nextLocalReceipt();
    o.receipt_at = new Date().toISOString();
  }
}

// Modification libre (patron)
async function updateOrder(id, changes) {
  if (ONLINE) {
    return authRest("/rest/v1/orders?id=eq." + encodeURIComponent(id), { method: "PATCH", body: changes, prefer: "return=minimal" });
  }
  const all = localOrders();
  const o = all.find(x => x.id === id);
  if (o) {
    const was = o.status;
    Object.assign(o, changes);
    referralCheck(o, was, all, await getSettings());
    localReceipt(o);
    if (!["annulee", "refusee"].includes(was)) refundCarnet(o);
    chatStatus(o, was);
  }
  saveLocalOrders(all);
}

// Démo : chaque étape de la course s'affiche dans sa conversation (comme en ligne)
function chatStatus(o, was) {
  if (o.status !== was && ["confirmee", "recuperee", "livree", "refusee", "annulee"].includes(o.status)) {
    chatLocalAdd({ thread: "o:" + o.id, author: "system", body: "status:" + o.status });
  }
}

// Bonus de parrainage seulement si le parrain livre encore avec nous (même règle qu'en ligne)
function referralCheck(o, was, all, st) {
  if (o.status !== "livree" || was === "livree" || !(Number(o.referral_bonus) > 0) || o.courier_id === o.referrer_id) return;
  const since = Date.now() - Number(st.referral_active_days) * 86400000;
  const c = localCouriers().find(x => x.id === o.referrer_id);
  const active = c && (new Date(c.created_at || 0) > since
    || all.some(x => x.courier_id === c.id && x.status === "livree" && new Date(x.pickup_at) > since));
  if (!active) o.referral_bonus = 0;
}

// Course de carnet annulée ou refusée : la course est rendue au commerce
function refundCarnet(o) {
  if (o.payment_method !== "carnet" || !["annulee", "refusee"].includes(o.status)) return;
  const shops = localShops();
  const s = shops.find(x => x.id === o.shop_id);
  if (s) { s.credits = (s.credits || 0) + 1; writeJSON(LS.shops, shops); }
}

// Champs à copier sur la course quand un livreur la prend (commission réseau si le commerce est à lui)
async function courierFields(c, o) {
  const settings = await getSettings();
  // Taux réseau seulement si le patron a accordé les avantages réseau à ce livreur
  const network = !!o.referrer_id && o.referrer_id === c.id && !!c.network_perks;
  return {
    status: "confirmee", courier_id: c.id, courier_name: c.name, courier_phone: c.phone, network, taken_at: new Date().toISOString(),
    courier_bit: c.bit_phone || c.phone, commission: commissionFor(courseValue(o), settings, network)   // patron compris : ses courses paient la commission comme un livreur
  };
}

// Le patron attribue une course à un livreur (ou à lui-même)
async function assignOrder(o, courier) {
  const f = await courierFields(courier, o);
  // Démo : comme en ligne (la base le fait seule), le livreur doit confirmer « Je la ferai »
  if (!ONLINE) Object.assign(f, courier.role !== "admin" && courier.id !== myId()
    ? { assign_status: "attente", assigned_at: new Date().toISOString(), assign_answered_at: null }
    : { assign_status: null, assigned_at: null, assign_answered_at: null });
  return updateOrder(o.id, f);
}
// Le livreur répond à une course que le patron lui a donnée : « Je la ferai » (ok) ou « Je ne peux pas »
async function assignAnswer(id, ok) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_assign_answer", { method: "POST", body: { p_id: id, p_ok: !!ok } });
  const all = localOrders();
  const o = all.find(x => x.id === id && x.courier_id === myId() && x.status === "confirmee");
  if (!o) return { ok: false, why: "gone" };
  if (o.assign_status !== "attente") return { ok: true, already: o.assign_status };
  const cr = localCouriers().find(x => x.id === myId()) || {};
  if (ok) Object.assign(o, { assign_status: "ok", assign_answered_at: new Date().toISOString() });
  else {
    if (o.arrived_at || o.goods_spent != null) return { ok: false, why: "started" };
    Object.assign(o, { status: "nouvelle", courier_id: null, courier_name: null, courier_phone: null, courier_bit: null, commission: 0,
      assign_status: "refus", assign_answered_at: new Date().toISOString(), assign_refused_name: cr.name || "" });
  }
  saveLocalOrders(all);
  chatLocalAdd({ thread: "c:" + myId(), author: "courier", body: (ok ? "✅ Course n° " : "❌ Course n° ") + o.ref + (ok ? " : je la ferai." : " : je ne peux pas la faire.") });
  return { ok: true };
}

// Un livreur accepte une course libre (le premier qui accepte la prend)
// eta : dans combien de minutes le livreur est au départ (le client peut refuser si c'est trop long)
const etaChoice = o => ["asap", "express"].includes(o.urgency) && !o.shop_status && !o.phone_order && !o.appt_at;
// Patron : tous les clients (avec ou sans compte), réinitialiser un mot de passe
async function adminClients() {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_clients", { method: "POST", body: {} });
  const by = {};
  localOrders().forEach(o => { const k = phoneKey(o.contact_phone); if (!k) return; const x = by[k] || (by[k] = { key: k, name: o.contact_name, phone: o.contact_phone, orders: 0, delivered: 0, spent: 0, first_at: o.created_at, last_at: o.created_at, city: o.to_city });
    x.orders++; if (o.status === "livree") { x.delivered++; x.spent += Number(o.price || 0); } if (o.created_at > x.last_at) { x.last_at = o.created_at; x.name = o.contact_name; } });
  return Object.values(by);
}
async function adminClientReset(id, password) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_client_reset", { method: "POST", body: { p_client: id, p_password: password } });
  return false;
}
// Patron : débloquer un client (espèces impayées)
async function adminUnblock(phone) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_unblock_phone", { method: "POST", body: { p_phone: phone } });
  return true;
}
// Commerce non partenaire : le patron colle le lien de paiement du commerce (envoyé au client), puis confirme le paiement
async function adminGoodsLink(id, link) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_goods_link", { method: "POST", body: { p_id: id, p_link: link } });
  const all = localOrders(), o = all.find(x => x.id === id);
  if (!o || o.goods_choice !== "lien" || !/^https:\/\/\S{4,600}$/.test(link)) return false;
  o.goods_link = link; saveLocalOrders(all); return true;
}
// Le patron change le paiement des articles (le lien ne marche pas…) : lien, Bit au livreur ou espèces au livreur
async function adminGoodsChoice(id, choice) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_goods_choice", { method: "POST", body: { p_id: id, p_choice: choice } });
  const all = localOrders(), o = all.find(x => x.id === id);
  if (!o || !o.goods_choice || !["nouvelle", "confirmee"].includes(o.status)) return false;
  if (choice === "lien") Object.assign(o, { goods_choice: "lien", goods_pay: o.goods_pay === "recu" ? "recu" : "a_payer", cash_goods: 0, cash_shop_after: false });
  else if (choice === "bit") Object.assign(o, { goods_choice: "bit", goods_pay: null, goods_link: null, payment_method: "bit", cash_note: null, cash_goods: 0, cash_shop_after: false });
  else Object.assign(o, { goods_choice: "especes", goods_pay: null, goods_link: null, payment_method: "cash", cash_goods: Number(o.items_total || 0), cash_shop_after: Number(o.items_total || 0) > 0 });
  saveLocalOrders(all); return true;
}
async function adminGoodsPay(id, ok) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_goods_pay", { method: "POST", body: { p_id: id, p_ok: !!ok } });
  const all = localOrders(), o = all.find(x => x.id === id);
  if (!o || !["lien", "bit"].includes(o.goods_choice) || !o.goods_pay) return false;
  o.goods_pay = ok ? "recu" : "pas_recu"; o.goods_pay_at = new Date().toISOString(); saveLocalOrders(all); return true;
}
// Tabac / alcool : « j'ai vérifié la pièce d'identité » avant de livrer (gardé sur la course)
async function courierIdChecked(id) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_id_checked", { method: "POST", body: { p_id: id } });
  const all = localOrders(), o = all.find(x => x.id === id);
  if (o && !o.id_checked_at) { o.id_checked_at = new Date().toISOString(); saveLocalOrders(all); }
  return true;
}
// Espèces : « J'ai les espèces sur moi » avant d'accepter
async function courierCashOk(id) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_cash_ok", { method: "POST", body: { p_id: id } });
  return true;
}
// --- Regroupement : deux courses d'un coup (mêmes règles que la base : groupable, pair_ok) -------------
function kmBetween(a1, o1, a2, o2) {
  const dLat = a2 - a1, dLon = (o2 - o1) * Math.cos((a1 + a2) / 2 * Math.PI / 180);
  return 111.32 * Math.sqrt(dLat * dLat + dLon * dLon);
}
function groupable(o) {
  return o.urgency !== "express" && !(Number(o.cash_need) > 0) && !o.round_trip && !o.appt_at && o.service !== "achat"
    && o.size !== "gros" && !Number(o.extra_stops) && !(Array.isArray(o.stops) && o.stops.length)
    && o.pickup_lat != null && o.dropoff_lat != null;
}
// Place dans le top case : les sacs annoncés par le commerce (1 sans précision), 4 au plus en tout
const bagsOf = o => Math.max(1, Number(o.bags_count) || 1);
// Deux courses d'un coup : départs au même endroit ou chez deux commerces voisins (shopsKm), arrivées proches
function pairOk(a, b) {
  const G = CONFIG.grouping || { dropKm: 1.2, pickupKm: 0.6, shopsKm: 1.5, minutes: 15, maxBags: 4 };
  if (a && b && a.hop_buy && b.hop_buy) return hopPair(a, b);
  return !!a && !!b && a.id !== b.id && groupable(a) && groupable(b) && !(a.size === "moyen" && b.size === "moyen")
    && bagsOf(a) + bagsOf(b) <= (G.maxBags || 4)
    && kmBetween(+a.pickup_lat, +a.pickup_lon, +b.pickup_lat, +b.pickup_lon) <= (G.shopsKm || G.pickupKm)
    && kmBetween(+a.dropoff_lat, +a.dropoff_lon, +b.dropoff_lat, +b.dropoff_lon) <= G.dropKm
    && Math.abs(new Date(a.pickup_at) - new Date(b.pickup_at)) <= G.minutes * 60000;
}
// Course en plus « vraiment sur le chemin » d'un livreur qui a déjà 1 ou 2 courses (3 au plus en tout, 4 sacs) :
// arrivée à 1,2 km max d'une de ses arrivées, et départ au même endroit ou chez un commerce voisin (1,5 km, 15 min d'écart) si la course
// n'est pas encore récupérée, ou à 1 km de détour max sur la route vers son arrivée si elle l'est (prête dans 10 min).
// Renvoie la course de référence (pour l'expliquer au livreur), ou null.
function onWay(pos, mineList, o) {
  if (o && o.hop_buy) return hopJoin(mineList, o);
  const G = CONFIG.grouping || { dropKm: 1.2, pickupKm: 0.6, minutes: 15 };
  const act = (mineList || []).filter(x => ["confirmee", "recuperee"].includes(x.status) && x.id !== o.id);
  if (!act.length || act.length >= 3 || !groupable(o) || act.some(x => !groupable(x))) return null;
  if ((o.size === "moyen" ? 1 : 0) + act.filter(x => x.size === "moyen").length > 1) return null;
  if (bagsOf(o) + act.reduce((n, x) => n + bagsOf(x), 0) > (G.maxBags || 4)) return null;
  const km = (a, b, c, d) => kmBetween(+a, +b, +c, +d);
  return act.find(x => km(x.dropoff_lat, x.dropoff_lon, o.dropoff_lat, o.dropoff_lon) <= G.dropKm && (x.status === "confirmee"
    ? km(x.pickup_lat, x.pickup_lon, o.pickup_lat, o.pickup_lon) <= (G.shopsKm || G.pickupKm) && Math.abs(new Date(x.pickup_at) - new Date(o.pickup_at)) <= G.minutes * 60000
    : !!pos && readySoon(o)
      && km(pos.lat, pos.lon, o.pickup_lat, o.pickup_lon) + km(o.pickup_lat, o.pickup_lon, x.dropoff_lat, x.dropoff_lon)
         <= km(pos.lat, pos.lon, x.dropoff_lat, x.dropoff_lon) + (G.detourKm || 1))) || null;
}
// Boutique HOP! : deux commandes du même magasin d'un coup (place dans le top case, 15 min d'écart au plus)
const PLACES = () => (CONFIG.pricing.purchaseItems || {}).topcase || 30;
const placesOf = o => Number(o.buy_places) || itemsPlaces(o.items) || 1;
function hopPair(a, b) {
  const G = CONFIG.grouping || {};
  return !!a && !!b && a.id !== b.id && a.hop_buy && b.hop_buy && a.shop_id === b.shop_id
    && placesOf(a) + placesOf(b) <= PLACES() && bagsOf(a) + bagsOf(b) <= (G.maxBags || 4)
    && Math.abs(new Date(a.pickup_at) - new Date(b.pickup_at)) <= (G.minutes || 15) * 60000;
}
// Le livreur fait déjà les courses dans cette boutique HOP! : une commande du même magasin en plus, 3 au plus en tout,
// s'il reste de la place dans le top case et si sa plus ancienne course en cours a été acceptée il y a moins de 15 min.
// Renvoie sa course dans ce magasin (la référence), ou null ; hopJoinWhy dit pourquoi pas (« full », « late », « max »).
const takenAt = x => new Date(x.taken_at || x.eta_at || x.assigned_at || x.created_at).getTime();
function hopJoinWhy(mineList, o) {
  if (!o || !o.hop_buy) return "none";
  const G = CONFIG.grouping || {};
  const act = (mineList || []).filter(x => ["confirmee", "recuperee"].includes(x.status) && x.id !== o.id);
  const ref = act.find(x => x.hop_buy && x.shop_id === o.shop_id && x.status === "confirmee");
  if (!ref) return "none";
  if (act.length + 1 > (G.maxOrders || 3)) return "max";
  const places = placesOf(o) + act.filter(x => x.hop_buy).reduce((n, x) => n + placesOf(x), 0);
  if (places > PLACES() || bagsOf(o) + act.reduce((n, x) => n + bagsOf(x), 0) > (G.maxBags || 4)) return "full";
  if (Date.now() - Math.min(...act.map(takenAt)) > (CONFIG.hopJoinMinutes || 15) * 60000) return "late";
  return null;
}
function hopJoin(mineList, o) {
  if (hopJoinWhy(mineList, o)) return null;
  return (mineList || []).find(x => x.hop_buy && x.shop_id === o.shop_id && x.status === "confirmee" && x.id !== o.id) || null;
}
// Sacs des courses HOP! d'un livreur dans un même magasin : « Sac 1, Sac 2, Sac 3 » (ordre d'acceptation)
function hopBags(mineList, o) {
  const same = (mineList || []).filter(x => x.hop_buy && x.shop_id === o.shop_id && ["confirmee", "recuperee"].includes(x.status))
    .sort((a, b) => takenAt(a) - takenAt(b) || String(a.ref).localeCompare(String(b.ref)));
  return { n: same.findIndex(x => x.id === o.id) + 1, of: same.length };
}
// À prendre en route seulement si elle est prête (ou le sera dans 10 min) : départ dans 10 min au plus (règle de la base),
// et pour une commande de commerce, marquée « prête » ou prête dans 10 min (pas d'attente au comptoir)
function readySoon(o) {
  const soon = d => !!d && new Date(d) <= Date.now() + 10 * 60000;
  if (!soon(o.pickup_at)) return false;
  return !(o.shop_status || o.phone_order) || o.shop_status === "prete" || soon(o.ready_at);
}
// Accepter deux courses groupées : les deux ou aucune
async function acceptBundle(ids, eta) {
  if (ONLINE) return authRest("/rest/v1/rpc/accept_bundle", { method: "POST", body: { p_ids: ids, p_eta: eta } });
  const all = localOrders(), [a, b] = ids.map(id => all.find(x => x.id === id));
  if (!pairOk(a, b) || a.status !== "nouvelle" || b.status !== "nouvelle") throw new Error("bundle_invalid");
  if (!(await acceptOrder(ids[0], eta))) throw new Error("bundle_taken");
  if (!(await acceptOrder(ids[1], eta))) throw new Error("bundle_taken");
  return 2;
}
async function acceptOrder(id, eta) {
  if (ONLINE) return authRest("/rest/v1/rpc/accept_order", { method: "POST", body: eta != null ? { p_id: id, p_eta: eta } : { p_id: id } });
  const all = localOrders();
  const c = localCouriers().find(x => x.id === myId() && x.status === "actif");
  const st = await getSettings();
  const o = c && all.find(x => x.id === id && (c.role === "admin" || canSeeNew(x, c.id, st)));
  if (!o || !c) return false;
  if (c.role === "coursier" && !(c.unlocked_until && new Date(c.unlocked_until) > new Date())) {
    if (balanceOf(c.id, all) > Number(st.max_debt)) throw new Error("debt");
    const act = all.filter(x => x.courier_id === c.id && ["confirmee", "recuperee"].includes(x.status));
    if (act.length >= ((CONFIG.grouping || {}).maxOrders || 3)) throw new Error("max3");
    if (act.some(x => x.status === "recuperee") && !onWay(c.lat != null ? { lat: c.lat, lon: c.lon } : null, act, o)) throw new Error("busy");
    // Boutique HOP! : rejoindre ses courses en cours dans le même magasin, seulement si ça tient (place, 15 min)
    const why = hopJoinWhy(act, o);
    if (why && why !== "none") throw new Error("hop_join_" + why);
  }
  if (c.role === "coursier" && !onlineNow(c)) throw new Error("offline");
  const was = o.status;
  Object.assign(o, await courierFields(c, o));
  if (eta != null) {
    const m = Math.min(180, Math.max(1, Math.round(Number(eta) || 15)));
    Object.assign(o, { eta_min: m, eta_at: new Date(Date.now() + m * 60000).toISOString(),
      eta_status: etaChoice(o) ? "attente" : "ok", eta_until: etaChoice(o) ? new Date(Date.now() + 180000).toISOString() : null });
  }
  chatStatus(o, was);
  saveLocalOrders(all);
  return true;
}
// Le client : « D'accord » ou « Trop long : un autre livreur » (3 minutes pour répondre)
// Le livreur annonce son départ sur une course déjà acceptée : « Je pars dans 0 / 10 / 15 / 20 / 30 min » (+ trajet jusqu'au départ)
async function courierEtaSet(id, depart, travel) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_eta_set", { method: "POST", body: { p_id: id, p_depart: depart, p_travel: travel } });
  const all = localOrders(), o = all.find(x => x.id === id);
  if (!o || o.status !== "confirmee" || o.arrived_at) return { ok: false };
  const tot = Math.max(1, depart + travel);
  Object.assign(o, { eta_min: tot, eta_at: new Date(Date.now() + tot * 60000).toISOString(), eta_status: "ok", eta_until: new Date(Date.now() + depart * 60000).toISOString() });
  saveLocalOrders(all);
  return { ok: true };
}
async function answerEta(token, ok) {
  if (ONLINE) return rest("/rest/v1/rpc/order_eta_answer", { method: "POST", body: { p_token: token, p_ok: ok } });
  const all = localOrders(), o = all.find(x => x.token === token);
  if (!o || o.status !== "confirmee" || o.eta_status !== "attente") return false;
  if (ok) { o.eta_status = "ok"; saveLocalOrders(all); return true; }
  if (Date.now() > new Date(o.eta_until)) return false;
  const declines = readJSON(LS.declines, []);
  declines.push({ order_id: o.id, courier_id: o.courier_id, created_at: new Date().toISOString() });
  writeJSON(LS.declines, declines);
  chatLocalAdd({ thread: "c:" + o.courier_id, author: "admin", author_name: "HOP!", image: null,
    body: `↩️ Course n° ${o.ref} : le client a préféré un autre livreur (${o.eta_min} min, trop long pour lui). Elle n'est plus à vous, pas de souci.` });
  Object.assign(o, { status: "nouvelle", courier_id: null, courier_name: null, courier_phone: null, courier_bit: null, commission: 0, network: false,
    eta_min: null, eta_at: null, eta_status: null, eta_until: null, eta_refusals: (o.eta_refusals || 0) + 1 });
  saveLocalOrders(all);
  return true;
}

// Livreur : "recuperee", "livree", "paye" ou "liberer" (rendre la course)
// --- Course pas reçue / pas faite : signalement du client, retenue au livreur (déduite de son versement) ----
async function claimOrder(token, note) {
  if (ONLINE) return rest("/rest/v1/rpc/order_claim", { method: "POST", body: { p_token: token, p_note: note || null } });
  const all = localOrders(), o = all.find(x => x.token === token);
  if (!o || o.status !== "livree" || o.claim_status || Date.now() - new Date(o.delivered_at || o.pickup_at) > 48 * 3600000) return false;
  Object.assign(o, { claim_status: "ouverte", claim_note: String(note || "").trim().slice(0, 300) || null, claim_at: new Date().toISOString() });
  saveLocalOrders(all);
  chatLocalAdd({ thread: "o:" + o.id, author: "client", author_name: o.contact_name, image: null,
    body: "⚠️ Commande pas reçue · ההזמנה לא הגיעה" + (o.claim_note ? " : " + o.claim_note : "") });
  return true;
}
async function penaltyAdd(courierId, orderId, amount, reason) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_penalty_add", { method: "POST", body: { p_courier: courierId, p_order: orderId || null, p_amount: amount, p_reason: reason } });
  const all = localOrders(), o = orderId && all.find(x => x.id === orderId);
  const p = { id: uuid(), courier_id: courierId, order_id: orderId || null, order_ref: o ? o.ref : null, amount: Math.round(Number(amount) * 100) / 100,
    reason: String(reason).trim().slice(0, 300), status: "du", created_at: new Date().toISOString(), settled_at: null };
  writeJSON(LS.penalties, [p, ...readJSON(LS.penalties, [])]);
  if (o && o.claim_status === "ouverte") { o.claim_status = "retenue"; saveLocalOrders(all); }
  chatLocalAdd({ thread: "c:" + courierId, author: "admin", author_name: "HOP!", image: null,
    body: `💸 Retenue de ${p.amount} ₪${p.order_ref ? " · course n° " + p.order_ref : ""} : ${p.reason}. Elle est déduite de votre prochain versement. Vous pouvez répondre ici avec vos preuves (photo, position).` });
  return p.id;
}
// Le patron retire du crédit à un livreur (correction) : enregistré comme une retenue, message clair au livreur
async function creditRemove(courierId, amount, reason) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_credit_remove", { method: "POST", body: { p_courier: courierId, p_amount: amount, p_reason: reason || null } });
  const why = String(reason || "").trim().slice(0, 300) || "Crédit ajusté par HOP";
  const p = { id: uuid(), courier_id: courierId, order_id: null, order_ref: null, amount: Math.round(Number(amount) * 100) / 100,
    reason: why, status: "du", created_at: new Date().toISOString(), settled_at: null };
  writeJSON(LS.penalties, [p, ...readJSON(LS.penalties, [])]);
  chatLocalAdd({ thread: "c:" + courierId, author: "admin", author_name: "HOP!", image: null, body: `➖ ${p.amount} ₪ retirés de votre crédit HOP : ${why}.` });
  return p.id;
}
async function penaltyCancel(id) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_penalty_cancel", { method: "POST", body: { p_id: id } });
  const list = readJSON(LS.penalties, []), p = list.find(x => x.id === id && x.status === "du");
  if (!p) return false;
  p.status = "annulee";
  writeJSON(LS.penalties, list);
  chatLocalAdd({ thread: "c:" + p.courier_id, author: "admin", author_name: "HOP!", image: null, body: `✅ Retenue de ${p.amount} ₪ annulée${p.order_ref ? " (course n° " + p.order_ref + ")" : ""}.` });
  return true;
}
async function claimClose(orderId) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_claim_close", { method: "POST", body: { p_order: orderId } });
  const all = localOrders(), o = all.find(x => x.id === orderId && x.claim_status === "ouverte");
  if (!o) return false;
  o.claim_status = "classee";
  saveLocalOrders(all);
  return true;
}
async function listPenalties() {
  if (ONLINE) return (await authRest("/rest/v1/rpc/admin_penalties", { method: "POST", body: {} })) || [];
  return readJSON(LS.penalties, []);
}
async function myPenalties() {
  if (ONLINE) return (await authRest("/rest/v1/rpc/my_penalties", { method: "POST", body: {} })) || [];
  return readJSON(LS.penalties, []).filter(p => p.courier_id === myId() && p.status !== "annulee");
}
async function settlePenalties(courierId) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_penalties_settle", { method: "POST", body: { p_courier: courierId } });
  const list = readJSON(LS.penalties, []);
  list.forEach(p => { if (p.courier_id === courierId && p.status === "du") Object.assign(p, { status: "regle", settled_at: new Date().toISOString() }); });
  writeJSON(LS.penalties, list);
  return true;
}

// Code de remise (clés, objet de valeur) : le livreur tape le code donné par le destinataire
async function courierHandoff(id, code) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_handoff", { method: "POST", body: { p_id: id, p_code: code } });
  const all = localOrders(), o = all.find(x => x.id === id && x.courier_id === myId() && x.status === "recuperee" && x.handoff);
  if (!o) return false;
  o.handoff_tries = (o.handoff_tries || 0) + 1;
  if (o.handoff_tries > 5) { saveLocalOrders(all); throw new Error("too_many_tries"); }
  const ok = String(code || "").trim() === o.handoff_code;
  if (ok) o.handoff_ok_at = new Date().toISOString();
  saveLocalOrders(all);
  return ok;
}

// « Valider quand même » : le GPS dit « trop loin » mais le livreur est sur place ; noté sur la course (gps_forced)
async function courierActionForce(id, action) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_update_force", { method: "POST", body: { p_id: id, p_action: action } });
  const all = localOrders(), o = all.find(x => x.id === id && x.courier_id === myId());
  if (!o) return false;
  const was = !!o.unlocked;
  o.gps_forced = (o.gps_forced || []).concat([{ step: action, at: new Date().toISOString(), m: null }]);
  o.unlocked = true; saveLocalOrders(all);
  try { return await courierAction(id, action); }
  finally { const a2 = localOrders(), x = a2.find(y => y.id === id); if (x) { x.unlocked = was; saveLocalOrders(a2); } }
}
async function courierAction(id, action) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_update", { method: "POST", body: { p_id: id, p_action: action } });
  const all = localOrders();
  const o = all.find(x => x.id === id && x.courier_id === myId());
  if (!o) return false;
  const was = o.status;
  const st = await getSettings();
  const cr = localCouriers().find(x => x.id === myId());
  const freeOf = () => o.unlocked || (cr && cr.unlocked_until && new Date(cr.unlocked_until) > new Date());
  if (action === "arrivee" && o.status === "confirmee" && !o.arrived_at) {
    // Même règle qu'en ligne : au départ seulement (le compteur d'attente démarre)
    if (!freeOf() && o.pickup_lat != null && !o.pickup_near && (!cr || cr.lat == null || Date.now() - new Date(cr.position_at) > 180000
      || Pricing.haversineKm({ lat: cr.lat, lon: cr.lon }, { lat: o.pickup_lat, lon: o.pickup_lon }) * 1000 > Number(st.deliver_radius) * 1.5)) {
      throw new Error("too_far_pickup");
    }
    o.arrived_at = new Date().toISOString();
    chatLocalAdd({ thread: "o:" + o.id, author: "system", body: "status:arrivee" });
  } else if (action === "recuperee" && o.status === "confirmee") {
    // Boutique HOP! : chaque article coché ou « manquant », puis « Tout est dans le panier », avant de partir
    if (o.hop_buy && !buyDone(o) && !(cr && cr.role === "admin")) throw new Error("buy_check");
    if (o.hop_buy && o.goods_spent == null && !(cr && cr.role === "admin")) throw new Error("ticket_required");
    // Même règle qu'en ligne : en paiement direct, payé avant de récupérer la commande
    if (!freeOf() && o.direct_pay && o.paid_to === "livreur" && o.payment_status !== "paye" && cr && cr.role !== "admin") throw new Error("payment_required_pickup");
    // HOP! Pro : c'est le commerce qui paie l'attente (sa part de la livraison augmente)
    const w = waitFee(o, st);
    Object.assign(o, { status: "recuperee", wait_minutes: w.mins, wait_fee: w.fee });
    if (o.shop_status) o.shop_share = Number(o.shop_share || 0) + w.fee;
    else {
      o.price = Number(o.price) + w.fee;
      // Déjà payée : le client paie seulement le supplément au livreur
      if (w.fee > 0 && o.payment_status === "paye") Object.assign(o, { wait_due: w.fee, wait_status: "a_payer" });
    }
    if (w.fee > 0) o.commission = Number(o.commission || 0) + Math.round(w.fee * Number(st.commission_pct || 15) / 100 * 2) / 2;
  } else if (action === "attente_recue" && o.wait_status === "a_payer") o.wait_status = "recu";
  else if (action === "attente_refusee" && o.wait_status === "a_payer") {
    o.wait_status = "refuse";
    o.commission = Math.max(0, Number(o.commission || 0) - Math.round(Number(o.wait_due) * Number(st.commission_pct || 15) / 100 * 2) / 2);
    chatLocalAdd({ thread: "c:" + myId(), author: "courier", body: `⚠️ Le client ne paie pas le supplément d'attente : ${String(o.wait_due).replace(".", ",")} ₪ (course ${o.ref})` });
  }
  else if (action === "livree" && o.status === "recuperee") {
    if (o.wait_status === "a_payer") throw new Error("wait_unpaid");
    // Même règle qu'en ligne : sur place seulement (position de moins de 3 min, dans le rayon)
    const c = localCouriers().find(x => x.id === myId());
    const st = await getSettings();
    const free = o.unlocked || (c && c.unlocked_until && new Date(c.unlocked_until) > new Date());
    if (!free && o.dropoff_lat != null && (!c || c.lat == null || Date.now() - new Date(c.position_at) > 180000
      || Pricing.haversineKm({ lat: c.lat, lon: c.lon }, { lat: o.dropoff_lat, lon: o.dropoff_lon }) * 1000 > Number(st.deliver_radius))) {
      throw new Error("too_far");
    }
    // « Déposer devant la porte » : photo du colis obligatoire dans la conversation
    if (o.leave_at_door && !chatLocal().some(m => m.thread === "o:" + o.id && ["courier", "admin"].includes(m.author) && m.image)) throw new Error("photo_required");
    // Clés ou objet de valeur : le destinataire a donné le bon code de remise
    if (!free && o.handoff && !o.handoff_ok_at) throw new Error("handoff_required");
    // Paiement direct : « 💳 Paiement reçu » avant « Livré »
    if (!free && o.direct_pay && o.paid_to === "livreur" && o.payment_status !== "paye" && c && c.role !== "admin") throw new Error("payment_required");
    // Articles payés d'avance : le ticket en photo, puis la différence rendue (ou le complément reçu)
    if (o.goods_prepay && !(c && c.role === "admin")) {
      if (o.goods_spent == null) throw new Error("ticket_required");
      if (["a_rendre", "a_completer"].includes(o.goods_refund_status)) throw new Error("goods_refund_pending");
    }
    o.status = "livree"; o.delivered_at = new Date().toISOString(); referralCheck(o, "recuperee", all, await getSettings()); }
  else if (action === "paye" && o.paid_to !== "hop") o.payment_status = "paye";
  else if (action === "liberer" && o.status === "confirmee") {
    // Même règle qu'en ligne : déjà payé (ou « j'ai payé ») → ce livreur rembourse le client ; tout repart à zéro
    if (o.goods_prepay && o.goods_spent != null) throw new Error("goods_bought");
    const paid = o.direct_pay && o.paid_to === "livreur" && (o.payment_status === "paye" || o.client_paid_at);
    if (paid) Object.assign(o, { refund_amount: Number(o.price) + (o.goods_prepay && !o.goods_after ? Number(o.goods_budget || 0) : 0), refund_courier_id: o.courier_id, refund_courier_name: o.courier_name,
      refund_courier_phone: o.courier_bit || o.courier_phone, refund_received: o.payment_status === "paye", refund_status: "a_faire", refund_at: new Date().toISOString() });
    if (o.paid_to === "livreur") o.payment_status = "en_attente";
    Object.assign(o, { status: "nouvelle", courier_id: null, courier_name: null, courier_phone: null, courier_bit: null, commission: 0,
      client_paid_at: null, pay_missing_at: null, arrived_at: null, eta_min: null, eta_at: null, eta_status: null, eta_until: null, released_at: new Date().toISOString() });
    chatLocalAdd({ thread: "o:" + o.id, author: "system", body: paid ? "status:refund_due" : "status:released" });
    const dl = readJSON(LS.declines, []);
    if (!dl.some(d => d.order_id === o.id && d.courier_id === myId())) { dl.push({ order_id: o.id, courier_id: myId(), reason: "autre", created_at: new Date().toISOString() }); writeJSON(LS.declines, dl.slice(-500)); }
  } else return false;
  chatStatus(o, was);
  saveLocalOrders(all);
  return true;
}

// Achat payé d'avance : à la caisse, le livreur photographie le ticket et dit son montant (même règle qu'en ligne)
const num2 = n => String(Math.round(n * 100) / 100).replace(".", ",");
async function courierGoodsTicket(id, amount, photo, hop) {
  if (ONLINE) return authRest("/rest/v1/rpc/" + (hop ? "courier_hop_ticket" : "courier_goods_ticket"), { method: "POST", body: { p_id: id, p_amount: amount, p_photo: photo } });
  const all = localOrders();
  const h = all.find(x => x.id === id && x.courier_id === myId() && x.hop_buy && ["confirmee", "recuperee"].includes(x.status));
  if (h) {
    const a = Number(amount);
    if (!(a > 0 && a <= 1000)) throw new Error("bad_amount");
    if (!/^data:image\/(jpeg|png|webp);base64,/.test(String(photo || "")) || String(photo).length > 400000) throw new Error("bad_photo");
    return hopTicketLocal(all, h, a, photo);
  }
  const o = all.find(x => x.id === id && x.courier_id === myId() && x.goods_prepay && ["confirmee", "recuperee"].includes(x.status));
  if (!o) throw new Error("not_found");
  if (o.payment_status !== "paye") throw new Error("not_paid");
  const a = Number(amount);
  if (!(a > 0 && a <= 1000)) throw new Error("bad_amount");
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(String(photo || "")) || String(photo).length > 400000) throw new Error("bad_photo");
  if (o.goods_after) {
    // Ticket après : le client envoie tout le montant du ticket avant la livraison
    chatLocalAdd({ thread: "o:" + o.id, author: "courier", author_name: o.courier_name, image: photo,
      body: `🧾 Ticket du magasin : ${num2(a)} ₪. Envoyez-moi ce montant exact par Bit, et je vous livre.` });
    Object.assign(o, { goods_spent: a, goods_ticket_at: new Date().toISOString(), goods_refund: a, goods_refund_status: "a_completer" });
    saveLocalOrders(all);
    return { ok: true, refund: -a, after: true };
  }
  const diff = Math.round((Number(o.goods_budget) - a) * 100) / 100;
  chatLocalAdd({ thread: "o:" + o.id, author: "courier", author_name: o.courier_name, image: photo,
    body: `🧾 Ticket du magasin : ${num2(a)} ₪ (payé d'avance : ${num2(Number(o.goods_budget))} ₪) — ` + (diff > 0 ? `je vous rends ${num2(diff)} ₪` : diff < 0 ? `il manque ${num2(-diff)} ₪ à envoyer avant que je paie` : "compte juste") });
  Object.assign(o, { goods_spent: a, goods_ticket_at: new Date().toISOString(), goods_refund: Math.abs(diff),
    goods_refund_status: diff > 0 ? "a_rendre" : diff < 0 ? "a_completer" : "ok" });
  saveLocalOrders(all);
  return { ok: true, refund: diff };
}
// « Rendu » : la différence rendue au client par Bit ; « Complément reçu » : le client a envoyé ce qui manquait
async function courierGoodsRefund(id, action) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_goods_refund", { method: "POST", body: { p_id: id, p_action: action } });
  const all = localOrders();
  const o = all.find(x => x.id === id && x.courier_id === myId() && x.goods_refund_status === (action === "rendu" ? "a_rendre" : "a_completer"));
  if (!o || !["rendu", "complement"].includes(action)) return false;
  o.goods_refund_status = action === "rendu" ? "rendu" : "ok";
  chatLocalAdd({ thread: "o:" + o.id, author: "courier", author_name: o.courier_name, image: null,
    body: action === "rendu" ? `💸 Je vous ai rendu ${num2(Number(o.goods_refund))} ₪ par Bit`
      : o.goods_after ? `✅ Ticket de ${num2(Number(o.goods_refund))} ₪ bien reçu, j'arrive !` : `✅ Complément de ${num2(Number(o.goods_refund))} ₪ bien reçu` });
  saveLocalOrders(all);
  return true;
}

// Supplément d'attente / d'achats (même calcul qu'en ligne)
// Supplément pour un nombre de minutes sur place : minutes offertes, puis le prix par minute, avec un maximum
// Achats : les 10 min d'achats déjà payées remplacent les minutes offertes (l'attente payée commence après)
// Annonce tardive : les minutes passées sur place avant la 1re annonce ne sont pas payées (wait_free_upto, posé par la base)
const freeMinOf = (o, st) => Math.max(Number(st.wait_free_min), Number((o && o.purchase_min) || 0), Number((o && !o.shop_status && o.wait_free_upto) || 0));
function waitFeeFor(m, st, o) {
  return Math.min(Number(st.wait_max), Math.ceil(Math.max(0, Number(m || 0) - freeMinOf(o, st)) / Number(st.wait_step_min)) * Number(st.wait_step_price));
}
// Annonce acceptée : « oui » du client, ou 3 min sans réponse (même règle que la base : wait_ann_accepted)
const WAIT_ANSWER_MS = 180000;
const waitAccepted = o => o.wait_ann_status === "ok" || (o.wait_ann_status === "attente" && Date.now() - new Date(o.wait_ann_at) >= WAIT_ANSWER_MS);
const waitPending = o => o.wait_ann_status === "attente" && Date.now() - new Date(o.wait_ann_at) < WAIT_ANSWER_MS;
// Supplément final, même calcul que la base (wait_fee_final) : le livreur ne choisit jamais un prix
function waitFee(o, st) {
  const from = o.arrived_at ? Math.max(new Date(o.arrived_at), o.ready_at ? new Date(o.ready_at) : 0) : 0;
  const mins = from ? Math.max(0, Math.floor((Date.now() - from) / 60000)) : 0;
  // Commande d'un commerce HOP! Pro : l'attente compte à partir de l'heure annoncée par le commerce (il la paie)
  if (o.shop_status) return { mins, fee: o.arrived_at ? waitFeeFor(mins, st, o) : 0 };
  if (o.wait_ann_status === "refus") return { mins, fee: 0 };
  const ok = waitAccepted(o);
  // Montant fixé par le patron, accepté par le client
  if (o.wait_fix != null && ok) return { mins, fee: Math.min(Number(st.wait_max), Math.max(0, Number(o.wait_fix))), fixed: true };
  if (!o.arrived_at) return { mins, fee: 0 };
  // Annonce encore sans réponse : seulement ce que le client a déjà accepté avant
  const cap = ok && o.wait_fix == null ? o.wait_ann_cap : o.wait_ok_cap;
  if (cap == null) return { mins, fee: 0, unannounced: o.wait_ann_cap == null, pending: waitPending(o) };
  return { mins, fee: waitFeeFor(Math.min(mins, Number(cap)), st, o), pending: waitPending(o) };
}
// Aperçu pour le livreur : ce que rapporterait une annonce de m minutes maintenant (calcul de la base, jamais choisi par lui)
function waitAnnPreview(o, st, m) {
  const since = o.arrived_at ? Math.max(0, Math.floor((Date.now() - new Date(o.arrived_at)) / 60000)) : 0;
  const first = o.wait_ann_cap == null;
  const cap = first ? since + m : Number(o.wait_ann_cap) + m;
  return waitFeeFor(cap, st, first && !o.shop_status ? Object.assign({}, o, { wait_free_upto: since }) : o);
}
// Patron : fixer le supplément d'attente d'une course (le client doit l'accepter) ; null = revenir au compteur
async function adminWaitFix(id, fee) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_wait_fix", { method: "POST", body: { p_id: id, p_fee: fee } });
  const all = localOrders(), o = all.find(x => x.id === id && x.status === "confirmee" && !x.shop_status);
  if (!o) return { ok: false };
  if (fee == null) o.wait_fix = null;
  else Object.assign(o, { wait_ok_cap: o.wait_fix == null && waitAccepted(o) ? o.wait_ann_cap : o.wait_ok_cap, wait_fix: Math.min(60, Math.max(0, Math.round(fee * 2) / 2)),
    wait_ann_min: o.wait_ann_min || 0, wait_ann_last: 0, wait_ann_at: new Date().toISOString(), wait_ann_status: "attente" });
  saveLocalOrders(all);
  return { ok: true };
}
// Attente annoncée : le livreur la dit au client, qui accepte ou laisse tomber (moitié de la course)
async function courierWaitAnnounce(id, min) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_wait_announce", { method: "POST", body: { p_id: id, p_min: min } });
  // Démo : mêmes règles que la base (photo prise juste avant, minutes seulement)
  const all = localOrders(), o = all.find(x => x.id === id && x.courier_id === myId() && x.status === "confirmee" && x.arrived_at);
  if (!o || o.wait_ann_status === "refus") return { ok: false };
  if (o.wait_fix != null) return { ok: false, why: "fixed" };
  const after = Math.max(Date.now() - 300000, new Date(o.wait_ann_at || o.arrived_at).getTime());
  if (!chatLocal().some(m => m.thread === "o:" + id && m.author === "courier" && m.image && new Date(m.created_at).getTime() >= after)) return { ok: false, why: "photo" };
  const m = Math.min(60, Math.max(1, Number(min) || 0)), since = Math.floor((Date.now() - new Date(o.arrived_at)) / 60000);
  Object.assign(o, { wait_ok_cap: waitAccepted(o) ? o.wait_ann_cap : o.wait_ok_cap, wait_ann_min: (o.wait_ann_min || 0) + m,
    wait_ann_cap: o.wait_ann_cap == null ? since + m : Number(o.wait_ann_cap) + m, wait_ann_last: m,
    wait_free_upto: o.wait_free_upto == null ? since : o.wait_free_upto, wait_ann_at: new Date().toISOString(), wait_ann_status: o.shop_status ? "info" : "attente" });
  saveLocalOrders(all);
  chatLocalAdd({ thread: "o:" + id, author: "system", body: "status:wait_ann" });
  return { ok: true, min: o.wait_ann_min, cap: o.wait_ann_cap };
}
async function clientWaitAnswer(token, ok) {
  if (ONLINE) return rest("/rest/v1/rpc/client_wait_answer", { method: "POST", body: { p_token: token, p_ok: !!ok } });
  const all = localOrders(), o = all.find(x => x.token === token);
  if (!o || o.status !== "confirmee" || !waitPending(o)) return { ok: false, error: "too_late" };
  if (ok) Object.assign(o, { wait_ann_status: "ok", wait_ok_cap: o.wait_fix == null ? o.wait_ann_cap : o.wait_ok_cap });
  else { const half = Math.round(Number(o.price)) / 2; Object.assign(o, { status: "annulee", wait_ann_status: "refus", drop_fee: half, wait_due: half, wait_status: "a_payer" }); }
  saveLocalOrders(all);
  chatLocalAdd({ thread: "o:" + o.id, author: "system", body: ok ? "status:wait_ok" : "status:wait_drop" });
  return { ok: true };
}

// Livreur : en ligne / hors ligne
async function setOnline(on) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_set_online", { method: "POST", body: { p_on: !!on } });
  const list = localCouriers();
  const c = list.find(x => x.id === myId());
  if (c) { if (on && !c.online) c.decline_streak = 0; c.online = !!on; }
  writeJSON(LS.couriers, list);
}
// Livreur : refuser une course, avec la raison (elle passe tout de suite au livreur suivant).
// Trop de refus d'affilée (settings.decline_streak_max) : il passe hors ligne → { offline: true }
const DECLINE_REASONS = ["loin", "prix", "taille", "occupe", "fin", "autre", "sans_reponse"];
async function declineOrder(id, reason) {
  const r = DECLINE_REASONS.includes(reason) ? reason : "autre";
  if (ONLINE) return authRest("/rest/v1/rpc/decline_offer", { method: "POST", body: { p_id: id, p_reason: r } });
  const list = readJSON(LS.declines, []);
  if (list.some(d => d.order_id === id && d.courier_id === myId())) return { ok: true, offline: false };
  list.push({ order_id: id, courier_id: myId(), reason: r, created_at: new Date().toISOString() });
  writeJSON(LS.declines, list.slice(-500));
  const st = await getSettings(), max = Number(st.decline_streak_max || 3);
  const all = localCouriers(), c = all.find(x => x.id === myId());
  if (!c || c.role === "admin") return { ok: true, offline: false };
  c.decline_streak = Number(c.decline_streak || 0) + 1;
  let offline = false;
  if (c.decline_streak >= max) {
    Object.assign(c, { online: false, decline_streak: 0, auto_offline_at: new Date().toISOString() });
    chatLocalAdd({ thread: "c:" + c.id, author: "system", body: "status:autooff" });
    offline = true;
  }
  writeJSON(LS.couriers, all);
  return { ok: true, offline, streak: offline ? max : c.decline_streak, max };
}
// Patron : les refus des 30 derniers jours (raisons), pour voir qui refuse trop et pourquoi
async function listDeclines() {
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  if (ONLINE) return authRest("/rest/v1/order_declines?select=*&created_at=gte." + encodeURIComponent(since) + "&order=created_at.desc&limit=2000");
  return readJSON(LS.declines, []).filter(d => d.created_at >= since);
}
// Livreur : taux d'acceptation (30 jours) et prévisions de demande par heure
async function myAcceptance() {
  if (ONLINE) return authRest("/rest/v1/rpc/my_acceptance", { method: "POST", body: {} });
  const since = Date.now() - 30 * 86400000;
  return { accepted: localOrders().filter(o => o.courier_id === myId() && new Date(o.created_at) > since).length,
    declined: readJSON(LS.declines, []).filter(d => d.courier_id === myId() && new Date(d.created_at) > since).length };
}
async function demandForecast() {
  if (ONLINE) return authRest("/rest/v1/rpc/demand_forecast", { method: "POST", body: {} });
  const dow = new Date().getDay(), since = Date.now() - 28 * 86400000;
  const h = Array(24).fill(0);
  localOrders().filter(o => new Date(o.created_at) > since && new Date(o.created_at).getDay() === dow && !["annulee", "refusee"].includes(o.status))
    .forEach(o => { h[new Date(o.created_at).getHours()] += 0.25; });
  return h;
}

// Livreurs : commandes de chaque heure d'aujourd'hui (les vraies, pour la courbe « Aujourd'hui »)
async function todayHours() {
  if (ONLINE) return authRest("/rest/v1/rpc/today_hours", { method: "POST", body: {} });
  const h = Array(24).fill(0), d0 = new Date(); d0.setHours(0, 0, 0, 0);
  localOrders().filter(o => new Date(o.created_at) >= d0 && !["annulee", "refusee"].includes(o.status))
    .forEach(o => { h[new Date(o.created_at).getHours()] += 1; });
  return h;
}
// Livreurs : demande en direct (courses en attente, commandes de la dernière heure, livreurs en service)
async function zoneDemand() {
  if (ONLINE) return authRest("/rest/v1/rpc/zone_demand", { method: "POST", body: {} });
  const all = localOrders(), hour = Date.now() - 3600000, ten = Date.now() - 600000;
  return {
    waiting: all.filter(o => o.status === "nouvelle" && !o.courier_id).length,
    last_hour: all.filter(o => new Date(o.created_at) > hour && !["annulee", "refusee"].includes(o.status)).length,
    on_duty: localCouriers().filter(c => c.status === "actif" && onlineNow(c)).length
  };
}

// Clients : les livreurs en ligne autour (position arrondie à ≈ 500 m, sans nom)
const RATING_TAGS = { fast: "Rapide", nice: "Sympa", care: "Soigneux", found: "Bien trouvé", late: "En retard", damaged: "Colis abîmé", rude: "Pas aimable", lost: "Colis perdu" };
async function couriersNearby() {
  if (ONLINE) return rest("/rest/v1/rpc/couriers_nearby", { method: "POST", body: {} });
  const busy = new Set(localOrders().filter(o => ["confirmee", "recuperee"].includes(o.status)).map(o => o.courier_id));
  return localCouriers().filter(c => c.status === "actif" && c.lat != null && onlineNow(c))
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map(c => ({ lat: Math.round(c.lat * 500) / 500, lon: Math.round(c.lon * 500) / 500, free: !busy.has(c.id) }));
}

// Clients : l'annuaire des commerces partenaires vérifiés (sans téléphone ni clé)
// Enseignes apprises (absentes de la carte, indiquées par des clients) : par nom
// Clients : les enseignes de l'annuaire du patron et celles apprises, pour la carte (toutes, avec leur position)
async function placesMap() {
  if (ONLINE) return rest("/rest/v1/rpc/places_map", { method: "POST", body: {} });
  return readJSON("livraison.knownPlaces.v1", []).filter(x => x.lat != null);
}
async function placesSearch(q) {
  if (ONLINE) return rest("/rest/v1/rpc/places_search", { method: "POST", body: { p_q: q } });
  const n = String(q || "").trim().toLowerCase();
  return n.length < 2 ? [] : readJSON("livraison.knownPlaces.v1", []).filter(x => x.name.toLowerCase().includes(n)).slice(0, 5);
}
// Articles payés d'avance au commerce : le client dit avoir payé, le commerce confirme ; le commerce règle ses moyens de paiement
async function clientGoodsPaid(token) {
  if (ONLINE) return rest("/rest/v1/rpc/client_goods_paid", { method: "POST", body: { p_token: token } });
  const all = localOrders(), o = all.find(x => x.token === token && ["a_payer", "pas_recu"].includes(x.goods_pay));
  if (!o) return false;
  Object.assign(o, { goods_pay: "declare", goods_pay_at: new Date().toISOString() });
  writeJSON(LS.orders, all);
  return true;
}
// Commerce partenaire : « Espèces reçues » pour les articles, à tout moment (en prenant la commande ou après la livraison)
// Espèces des articles : le commerce note le montant reçu (par défaut celui des articles) ; un écart prévient HOP!
// Le commerce note le montant des articles que le livreur encaisse chez le client (puis lui rend)
async function shopCollectSet(token, id, amount) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_collect_set", { method: "POST", body: { p_token: token, p_id: id, p_amount: Number(amount) } });
  const all = localOrders(), o = all.find(x => x.id === id);
  if (!o || !o.shop_sent || o.cash_shop_at) return false;
  o.cash_goods = Math.round(Number(amount) * 100) / 100; o.cash_shop_after = o.cash_goods > 0;
  writeJSON(LS.orders, all);
  return true;
}
async function shopCashReceived(token, id, amount) {
  const body = { p_token: token, p_id: id };
  if (amount != null) body.p_amount = Number(amount);
  if (ONLINE) {
    // Base pas encore à jour (fonction sans montant) : on note quand même « reçues », au montant des articles
    try { return await rest("/rest/v1/rpc/shop_cash_received", { method: "POST", body }); }
    catch (e) { if (amount != null && /404|PGRST202|Could not find/i.test(String(e && e.message))) return rest("/rest/v1/rpc/shop_cash_received", { method: "POST", body: { p_token: token, p_id: id } }); throw e; }
  }
  const shop = localShops().find(x => x.token === token), all = localOrders(), o = shop && all.find(x => x.id === id && x.shop_id === shop.id);
  if (!o || o.cash_shop_at) return false;
  o.cash_shop_at = new Date().toISOString();
  o.cash_shop_amount = amount != null ? Number(amount) : Number(o.cash_goods || 0);
  writeJSON(LS.orders, all);
  return true;
}
// Lien « Vous avez été livré avec HOP! » envoyé au nouveau client (WhatsApp) : noté pour ne pas l'envoyer deux fois
async function orderWelcomeSent(id) {
  if (ONLINE) return authRest("/rest/v1/rpc/order_welcome_sent", { method: "POST", body: { p_id: id } });
  const all = localOrders(), o = all.find(x => x.id === id);
  if (!o || o.welcome_sent_at) return false;
  o.welcome_sent_at = new Date().toISOString(); writeJSON(LS.orders, all); return true;
}
// Le livreur note : « avancé » (payé au commerce en prenant la commande) ou « rendu » (rapporté après la livraison)
// Infos gardées sur un client (code d'entrée, étage, appartement, remarque) : par téléphone + adresse, pour les livreurs
const ciKey = o => String(o.dropoff_phone || o.contact_phone || "").replace(/\D/g, "").slice(-9) + "|" + String(o.dropoff_address || "").trim().toLowerCase().replace(/\s+/g, " ");
async function clientInfo(o) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_client_info", { method: "POST", body: { p_order: o.id } });
  return readJSON("livraison.clientInfos.v1", {})[ciKey(o)] || {};
}
async function clientInfoSet(o, v) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_client_info_set", { method: "POST", body: { p_order: o.id, p_code: v.code || "", p_floor: v.floor || "", p_apt: v.apt || "", p_note: v.note || "" } });
  const all = readJSON("livraison.clientInfos.v1", {});
  all[ciKey(o)] = Object.assign({}, v, { at: new Date().toISOString() });
  writeJSON("livraison.clientInfos.v1", all);
  return true;
}
async function courierCashMark(id, mode) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_cash_mark", { method: "POST", body: { p_id: id, p_mode: mode } });
  const all = localOrders(), o = all.find(x => x.id === id);
  if (!o || o.payment_method !== "cash") return false;
  o.cash_courier_mode = mode; o.cash_courier_at = new Date().toISOString();
  writeJSON(LS.orders, all);
  return true;
}
async function shopGoodsPay(token, id, ok) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_goods_pay", { method: "POST", body: { p_token: token, p_id: id, p_ok: !!ok } });
  const shop = localShops().find(x => x.token === token), all = localOrders(), o = shop && all.find(x => x.id === id && x.shop_id === shop.id && x.goods_pay);
  if (!o) return false;
  Object.assign(o, { goods_pay: ok ? "recu" : "pas_recu", goods_pay_at: new Date().toISOString() });
  writeJSON(LS.orders, all);
  return true;
}
async function shopPaySave(token, link, bit) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_pay_save", { method: "POST", body: { p_token: token, p_link: link || null, p_bit: bit || null } });
  const shops = localShops(), s = shops.find(x => x.token === token);
  if (!s) return false;
  let b = String(bit || "").replace(/\D/g, ""); if (b.startsWith("972")) b = "0" + b.slice(3);
  if (link && !/^https:\/\/\S{4,250}$/.test(link)) throw new Error("bad_link");
  if (b && !/^0\d{8,9}$/.test(b)) throw new Error("bad_bit");
  Object.assign(s, { pay_link: link || null, pay_bit: b || null });
  writeJSON(LS.shops, shops);
  return true;
}
// Fiche du commerce remplie par lui-même : WhatsApp, présentation, horaires
async function shopFicheSave(token, f) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_fiche_save", { method: "POST", body: { p_token: token, p_whatsapp: f.whatsapp || null, p_about: f.about || null, p_hours: f.hours || null } });
  const shops = localShops(), s = shops.find(x => x.token === token);
  if (!s) return false;
  let wa = String(f.whatsapp || "").replace(/\D/g, "");
  if (wa.startsWith("0")) wa = "972" + wa.slice(1);
  Object.assign(s, { whatsapp: wa || null, about: String(f.about || "").trim().slice(0, 600) || null, hours: f.hours && f.hours.some(h => h.h) ? f.hours : null });
  writeJSON(LS.shops, shops);
  return true;
}
// Accroche et présentation en hébreu, affichées quand l'appli du client est en hébreu
async function shopTextsHeSave(token, f) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_texts_he_save", { method: "POST", body: { p_token: token, p_tagline_he: f.tagline_he || null, p_about_he: f.about_he || null } });
  const shops = localShops(), s = shops.find(x => x.token === token);
  if (!s) return false;
  s.tagline_he = String(f.tagline_he || "").trim().slice(0, 90) || null;
  s.about_he = String(f.about_he || "").trim().slice(0, 600) || null;
  writeJSON(LS.shops, shops);
  return true;
}
// « C'est prêt » : le commerce prévient son client par HOP ; le client le lit avec les liens de ses courses
async function shopNoticeSend(token, orderId, readyFrom, message) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_notice_send", { method: "POST", body: { p_token: token, p_order: orderId, p_ready_from: readyFrom || null, p_message: message || null } });
  const shop = localShops().find(x => x.token === token), o = shop && localOrders().find(x => x.id === orderId && (x.drop_shop_id === shop.id || x.shop_id === shop.id));
  if (!o) return false;
  const list = readJSON("livraison.notices.v1", []);
  if (list.filter(n => n.order_id === orderId).length >= 3) throw new Error("notice_max");
  list.push({ id: uuid(), order_id: orderId, shop_id: shop.id, message: String(message || "").trim().slice(0, 300) || null, ready_from: readyFrom || null, created_at: new Date().toISOString(), seen_at: null });
  writeJSON("livraison.notices.v1", list);
  return true;
}
async function clientNotices(tokens) {
  if (!tokens || !tokens.length) return [];
  if (ONLINE) return rest("/rest/v1/rpc/client_notices", { method: "POST", body: { p_tokens: tokens } });
  const orders = localOrders(), shops = localShops();
  return readJSON("livraison.notices.v1", []).map(n => {
    const o = orders.find(x => x.id === n.order_id && tokens.includes(x.token)), s = shops.find(x => x.id === n.shop_id);
    if (!o || !s) return null;
    const drop = o.drop_shop_id === s.id;
    return Object.assign({}, n, { token: o.token, ref: o.ref, shop_code: s.code, shop_name: s.name, shop_kind: s.kind,
      addr: drop ? o.pickup_address : o.dropoff_address, city: drop ? o.from_city : o.to_city, lat: drop ? o.pickup_lat : o.dropoff_lat, lon: drop ? o.pickup_lon : o.dropoff_lon });
  }).filter(Boolean).reverse();
}
async function clientNoticeSeen(token, id) {
  if (ONLINE) return rest("/rest/v1/rpc/client_notice_seen", { method: "POST", body: { p_token: token, p_id: id } });
  const list = readJSON("livraison.notices.v1", []), n = list.find(x => x.id === id);
  if (n && !n.seen_at) { n.seen_at = new Date().toISOString(); writeJSON("livraison.notices.v1", list); }
  return true;
}
// Patron : enseigne apprise vérifiée (montrée aux autres clients), avec son nom corrigé au besoin
async function verifyKnownPlace(id, name) {
  const body = name ? { verified: true, name } : { verified: true };
  if (ONLINE) return authRest("/rest/v1/known_places?id=eq." + encodeURIComponent(id), { method: "PATCH", body, prefer: "return=minimal" });
  const list = readJSON("livraison.knownPlaces.v1", []), x = list.find(v => v.id === id);
  if (x) Object.assign(x, body);
  writeJSON("livraison.knownPlaces.v1", list);
  return true;
}
// Patron : la catégorie d'une enseigne de l'annuaire (celle des rubriques « Enseignes près de vous »)
async function knownPlaceKind(id, kind) {
  const body = { kind: kind || null };
  if (ONLINE) return authRest("/rest/v1/known_places?id=eq." + encodeURIComponent(id), { method: "PATCH", body, prefer: "return=minimal" });
  const list = readJSON("livraison.knownPlaces.v1", []), x = list.find(v => v.id === id);
  if (x) Object.assign(x, body);
  writeJSON("livraison.knownPlaces.v1", list);
  return true;
}
// Patron : l'annuaire des enseignes ajoutées à la main ou apprises (absentes de la carte)
async function knownPlaces() {
  if (ONLINE) return authRest("/rest/v1/known_places?select=*&order=last_at.desc&limit=300");
  return readJSON("livraison.knownPlaces.v1", []);
}
async function knownPlaceAdd(p) {
  // Ajouté par le patron : vérifié, montré tout de suite aux clients
  const row = { name: String(p.name).trim().slice(0, 120), address: String(p.address).trim().slice(0, 160), city: p.city || null, lat: p.lat, lon: p.lon, kind: p.kind || null, verified: true };
  if (ONLINE) return authRest("/rest/v1/known_places", { method: "POST", body: row, prefer: "return=minimal" });
  const list = readJSON("livraison.knownPlaces.v1", []);
  list.unshift(Object.assign({ id: uuid(), uses: 1, created_at: new Date().toISOString(), last_at: new Date().toISOString() }, row));
  writeJSON("livraison.knownPlaces.v1", list);
}
async function knownPlaceDelete(id) {
  if (ONLINE) return authRest("/rest/v1/known_places?id=eq." + encodeURIComponent(id), { method: "DELETE", prefer: "return=minimal" });
  writeJSON("livraison.knownPlaces.v1", readJSON("livraison.knownPlaces.v1", []).filter(x => x.id !== id));
}
async function shopsDirectory() {
  if (ONLINE) return rest("/rest/v1/rpc/shops_directory", { method: "POST", body: {} });
  return localShops().filter(x => x.status === "actif")
    .map(x => ({ code: x.code, name: x.name, kind: x.kind, city: x.city, address: x.address, lat: x.lat, lon: x.lon, pro: planActive(x), hours: x.hours || null, kosher: !!x.kosher,
      whatsapp: x.whatsapp || null, phone: x.phone || null, website: x.website || null }));
}

// Vitrine HOP! Pro : les commerces abonnés pour l'accueil, et le logo / la couverture / l'accroche du commerce
// Accueil : un plat / produit dans tous les catalogues des commerces de la vitrine (sans photo : trop lourd)
async function productsSearch(q) {
  if (String(q || "").trim().length < 2) return [];
  if (ONLINE) {
    // v3 : recherche intelligente (synonymes FR / HE, pluriels, fautes de frappe) ; v2 puis l'ancienne si la base n'est pas à jour
    const r3 = await rest("/rest/v1/rpc/products_search_v3", { method: "POST", body: { p_q: q } }).catch(() => null);
    if (Array.isArray(r3)) return r3;
    const r = await rest("/rest/v1/rpc/products_search_v2", { method: "POST", body: { p_q: q } }).catch(() => null);
    if (Array.isArray(r)) return r;
    return (await rest("/rest/v1/rpc/products_search", { method: "POST", body: { p_q: q } })) || [];
  }
  const n = String(q).trim().toLowerCase(), cat = readJSON(LS.catalog, {});
  return localShops().filter(x => x.status === "actif" && (planActive(x) || x.showcase)).flatMap(x => ((cat[x.id] || {}).products || [])
    .filter(pr => pr.available && (String(pr.name).toLowerCase().includes(n) || String(pr.description || "").toLowerCase().includes(n)))
    .map(pr => ({ id: pr.id, name: pr.name, price: pr.price, has_photo: !!pr.photo, photo: typeof pr.photo === "string" && pr.photo.length < 600 ? pr.photo : null, code: x.code, shop: x.name, kind: x.kind, category: null }))).slice(0, 24);
}
// 🎤 Commande à la voix (patron, 12/11) : la phrase dite part à l'IA (Gemini, via la base), qui renvoie le commerce,
// les articles et « maison / travail ». Jamais d'adresse ni de nom envoyés. Hors ligne : rien (la recherche normale prend le relais).
async function iaVoice(text, lang) {
  if (!ONLINE) return null;
  return rest("/rest/v1/rpc/ia_voice", { method: "POST", body: { p_text: String(text || "").slice(0, 300), p_lang: lang === "he" ? "he" : "fr", p_device: deviceId() } });
}
// 🎤 Hoppy, l'assistant qui parle : un tour de conversation (sans adresse, nom ni téléphone : l'appli les garde)
async function iaAssist(input) {
  if (!ONLINE) return null;
  return rest("/rest/v1/rpc/ia_assist", { method: "POST", body: { p_input: input, p_device: deviceId() } });
}
// Restaurant / magasin demandé à Hoppy qui n'est pas dans notre répertoire : noté pour l'ajouter (nom et rue seulement)
async function placeSuggest(name) {
  if (!ONLINE || !name) return null;
  return rest("/rest/v1/rpc/place_suggest", { method: "POST", body: { p_name: String(name).slice(0, 120), p_device: deviceId() } }).catch(() => null);
}
// 📷 Photo de la liste de courses : Hoppy la lit (la photo n'est pas gardée ; seuls les articles reviennent)
async function iaPhoto(image, lang) {
  if (!ONLINE || !image) return null;
  return rest("/rest/v1/rpc/ia_photo", { method: "POST", body: { p_image: image, p_lang: lang === "he" ? "he" : "fr", p_device: deviceId() } });
}
// Patron : les restaurants / magasins demandés à Hoppy qui ne sont pas encore dans l'annuaire, et « c'est traité »
async function adminPlacesAsked() {
  if (!ONLINE) return [];
  return (await authRest("/rest/v1/rpc/admin_places_asked", { method: "POST", body: {} })) || [];
}
async function adminPlaceAskedDone(id) {
  if (!ONLINE) return true;
  return authRest("/rest/v1/rpc/admin_place_asked_done", { method: "POST", body: { p_id: id } });
}
// L'appli lance elle-même l'IA sur sa demande (plus rapide que d'attendre la base) ; si la base l'a déjà prise, on lit le résultat
// 🎤 Voix enregistrée (iPhone) : écrite par l'IA, l'enregistrement n'est pas gardé
async function iaEcoute(audio, mime, lang) {
  if (!ONLINE || !audio) return null;
  return rest("/rest/v1/rpc/ia_ecoute", { method: "POST", body: { p_audio: audio, p_mime: mime || "audio/mp4", p_lang: lang === "he" ? "he" : "fr", p_device: deviceId() } });
}
async function iaVoiceRun(id) {
  if (!ONLINE || !id) return null;
  const r = await rest("/functions/v1/hop-ia", { method: "POST", body: { id } }).catch(() => null);
  return r && r.ok ? r.output : null;
}
async function iaVoiceResult(id) {
  if (!ONLINE || !id) return null;
  return rest("/rest/v1/rpc/ia_voice_result", { method: "POST", body: { p_id: id } });
}
// Synonymes de la recherche (pain = לחם = lehem…) : ceux de la base (le patron peut en ajouter), gardés sur le téléphone
// Vitrine « menu éclaté » d'un restaurant (shop_vitrine) ; gardée sur le téléphone pour s'afficher tout de suite la fois suivante
async function shopVitrine(code) {
  const KEY = "livraison.vitrine." + String(code || "").toUpperCase();
  if (ONLINE) {
    const r = await rest("/rest/v1/rpc/shop_vitrine", { method: "POST", body: { p_code: code } }).catch(() => undefined);
    if (r !== undefined) { if (r) writeJSON(KEY, r); else localStorage.removeItem(KEY); return r || null; }
  }
  return readJSON(KEY, null);
}
async function searchSynonyms() {
  const KEY = "livraison.syn.v1";
  if (ONLINE) {
    const r = await rest("/rest/v1/rpc/search_synonyms_all", { method: "POST", body: {} }).catch(() => null);
    if (Array.isArray(r) && r.length) { writeJSON(KEY, r); return r; }
  }
  return readJSON(KEY, null);
}
// Recherche d'un produit depuis l'accueil : un résultat par commerce (nombre d'articles, prix le plus bas, exemples)
async function productsSearchShops(q) {
  if (String(q || "").trim().length < 2) return [];
  if (ONLINE) {
    const r = await rest("/rest/v1/rpc/products_search_shops", { method: "POST", body: { p_q: q } }).catch(() => null);
    if (Array.isArray(r)) return r;
    // (base pas encore à jour : l'ancienne recherche, regroupée ici par commerce)
  }
  const by = {};
  ((await productsSearch(q)) || []).forEach(p => { const x = by[p.code] = by[p.code] || { code: p.code, shop: p.shop, kind: p.kind, n: 0, min: p.price, sample: [] };
    x.n++; x.min = Math.min(Number(x.min), Number(p.price)); if (x.sample.length < 3) x.sample.push(p.name); });
  return Object.values(by).sort((a, b) => b.n - a.n);
}
// Boutiques de l'accueil : 3 essais (la base peut être lente un instant au réveil), puis la dernière liste
// gardée sur le téléphone : l'accueil ne reste jamais vide
const SHOWCASE_KEY = "livraison.showcase.v1";
// Bandeau « 🔥 Les promos du moment » de l'accueil : les plus grosses promos des boutiques HOP! (photos par lien)
const PROMOS_KEY = "livraison.promosHome.v1";
async function homePromos() {
  if (!ONLINE) return readJSON(PROMOS_KEY, []);
  try {
    const r = await rest("/rest/v1/rpc/promos_home", { method: "POST", body: { p_limit: 40 } });
    if (Array.isArray(r)) { try { writeJSON(PROMOS_KEY, r); } catch (e) { /* plein */ } return r; }
  } catch (e) { /* hors ligne : la dernière liste */ }
  return readJSON(PROMOS_KEY, []);
}
const homePromosCached = () => readJSON(PROMOS_KEY, []);
// « HOP! à vos promos » : toutes les promos de toutes nos boutiques (léger : tableaux, liens de photos raccourcis), gardées 10 min
// (la page relit toujours la liste à l'ouverture : la mémoire sert seulement à l'afficher tout de suite)
const PROMOS_ALL_KEY = "livraison.promosAll.v2";
const promosAllCached = () => { const c = readJSON(PROMOS_ALL_KEY, null); return c && c.d; };
async function promosAll(force) {
  const c = readJSON(PROMOS_ALL_KEY, null);
  if (!ONLINE) return c && c.d;
  if (!force && c && c.d && Date.now() - c.t < 600000) return c.d;
  try {
    const r = await rest("/rest/v1/rpc/promos_all", { method: "POST", body: {} });
    if (r && Array.isArray(r.items)) { try { writeJSON(PROMOS_ALL_KEY, { t: Date.now(), d: r }); } catch (e) { /* plein */ } return r; }
  } catch (e) { /* hors ligne : la dernière liste */ }
  return c && c.d;
}
// Tout le magasin Rami Lévy (13 748 produits, prix officiels) : cherché côté serveur, jamais chargé en entier
// (22/11) Tout le magasin Victory et Mahsanei Lahav Netanya (prix officiels), même format que rlFind
async function fullFind(fn, q, limit) {
  if (!ONLINE || String(q || "").trim().length < 2) return [];
  try { const r = await rest("/rest/v1/rpc/" + fn, { method: "POST", body: { p_q: q, p_limit: limit || 12 } }); return Array.isArray(r) ? r : []; }
  catch (e) { return []; }
}
const vicFind = (q, limit) => fullFind("vic_find", q, limit);
const lahavFind = (q, limit) => fullFind("lahav_find", q, limit);
// (23/11) Enseignes ajoutées par la méthode générique (chain_find) : Yohananof, Osher Ad…
async function chainFind(chain, q, limit) {
  if (!ONLINE || String(q || "").trim().length < 2) return [];
  try { const r = await rest("/rest/v1/rpc/chain_find", { method: "POST", body: { p_chain: chain, p_q: q, p_limit: limit || 12 } }); return Array.isArray(r) ? r : []; }
  catch (e) { return []; }
}
const yohananofFind = (q, limit) => chainFind("yohananof", q, limit);
const osheradFind = (q, limit) => chainFind("osherad", q, limit);
const tivtaamFind = (q, limit) => chainFind("tivtaam", q, limit);
const universeFind = (q, limit) => chainFind("universe", q, limit);
const shufersalFind = (q, limit) => chainFind("shufersal", q, limit);
// (23/11) Comparateur : une seule demande, le même code-barres dans tous nos magasins
async function priceCompare(q, n) {
  if (!ONLINE || String(q || "").trim().length < 2) return [];
  try { const r = await rest("/rest/v1/rpc/price_compare", { method: "POST", body: { p_q: q, p_n: n || 5 } }); return Array.isArray(r) ? r : []; }
  catch (e) { return []; }
}
// (23/11) Liste de courses : pour chaque article, le même produit (code-barres) et son prix dans tous nos magasins
async function listCompare(items) {
  const l = (items || []).map(x => String(x || "").trim()).filter(x => x.length >= 2).slice(0, 25);
  if (!ONLINE || !l.length) return [];
  try { const r = await rest("/rest/v1/rpc/list_compare", { method: "POST", body: { p_items: l } }); return Array.isArray(r) ? r : []; }
  catch (e) { return []; }
}
async function rlFind(q, limit) {
  if (!ONLINE || String(q || "").trim().length < 2) return [];
  try { const r = await rest("/rest/v1/rpc/rl_find", { method: "POST", body: { p_q: q, p_limit: limit || 12 } }); return Array.isArray(r) ? r : []; }
  catch (e) { return []; }
}
// 3 produits par magasin (photo par lien, prix) pour la liste « Magasins » ; rien si la base est lente
async function shopsTop3() {
  if (!ONLINE) return {};
  try { const r = await rest("/rest/v1/rpc/shops_top3", { method: "POST", body: {} }); return r && typeof r === "object" && !Array.isArray(r) ? r : {}; }
  catch (e) { return {}; }
}
async function shopsShowcase() {
  if (ONLINE) {
    for (let i = 0; i < 3; i++) {
      try {
        const r = await rest("/rest/v1/rpc/shops_showcase", { method: "POST", body: {} });
        if (Array.isArray(r) && r.length) { try { writeJSON(SHOWCASE_KEY, r); } catch (e) { /* plein */ } return r; }
        if (Array.isArray(r)) return r;
      } catch (e) { if (i < 2) await new Promise(res => setTimeout(res, 800 * (i + 1))); }
    }
    const kept = readJSON(SHOWCASE_KEY, null);
    if (Array.isArray(kept) && kept.length) return kept;
    throw new Error("showcase_unavailable");
  }
  const cat = readJSON(LS.catalog, {});
  return localShops().filter(x => x.status === "actif" && (planActive(x) || x.showcase))
    .map(x => ({ code: x.code, name: x.name, kind: x.kind, city: x.city, lat: x.lat == null ? null : Number(x.lat), lon: x.lon == null ? null : Number(x.lon), kosher: !!x.kosher, logo: x.logo || null, cover: x.cover || null, tagline: x.tagline || null, tagline_he: x.tagline_he || null,
      pro: planActive(x), shop_pays: !!x.shop_pays, promo: x.promo || null, promo_he: x.promo_he || null, rank: x.rank == null ? null : Number(x.rank),
      created_at: x.created_at || null, orders30: localOrders().filter(o => o.shop_id === x.id && ["confirmee", "recuperee", "livree"].includes(o.status) && Date.now() - new Date(o.created_at) < 30 * 86400000).length,
      client_pays: !!x.client_pays, hours: x.hours || null, products: ((cat[x.id] || {}).products || []).filter(p => p.available).length,
      top: ((cat[x.id] || {}).products || []).filter(p => p.available).slice(0, 6).map(p => ({ name: p.name, price: p.price })) }))
    .sort((a, b) => ((a.rank == null ? 1e9 : a.rank) - (b.rank == null ? 1e9 : b.rank)) || (!!b.cover - !!a.cover) || (!!b.logo - !!a.logo) || a.name.localeCompare(b.name));
}
// Page vitrine : photos de présentation (8 au plus) et message / promo aux clients (FR, HE)
async function shopPageSave(token, p) {
  const gallery = (p.gallery || []).slice(0, 8);
  if (ONLINE) return rest("/rest/v1/rpc/shop_page_save", { method: "POST", body: { p_token: token, p_gallery: gallery, p_promo: p.promo || null, p_promo_he: p.promo_he || null } });
  const shops = localShops(), s = shops.find(x => x.token === token);
  if (!s) return false;
  s.gallery = gallery;
  s.promo = String(p.promo || "").trim().slice(0, 300) || null;
  s.promo_he = String(p.promo_he || "").trim().slice(0, 300) || null;
  writeJSON(LS.shops, shops);
  return true;
}
// Qui paie la livraison : share (le commerce paie sa part, 12 ₪), client (le client paie tout), shop (le commerce paie tout au livreur)
async function setShopPayMode(token, mode) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_set_pay_mode", { method: "POST", body: { p_token: token, p_mode: mode } });
  const shops = localShops(), s = shops.find(x => x.token === token);
  if (!s) return false;
  Object.assign(s, { client_pays: mode !== "share", shop_pays: mode === "shop", pay_ask: mode === "ask" });
  writeJSON(LS.shops, shops);
  return true;
}
// Au choix à chaque commande : le commerce choisit en acceptant (client | share | shop)
async function shopOrderPay(token, id, mode) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_order_pay", { method: "POST", body: { p_token: token, p_id: id, p_mode: mode } });
  const all = localOrders(), o = all.find(x => x.id === id), st = Object.assign({}, DEFAULT_SETTINGS, readJSON(LS.settings, {}));
  if (!o || o.shop_status !== "attente") return false;
  if (mode === "share") Object.assign(o, { shop_share: Number(st.pro_shop_share), hop_share: Number(st.pro_hop_share), price: Math.max(0, Number(o.price) - (Number(st.pro_shop_share) - Number(st.pro_hop_share))) });
  if (mode === "shop") Object.assign(o, { shop_pays: true, hop_share: 0, shop_share: 0 });
  writeJSON(LS.orders, all);
  return true;
}
// Tableau de bord ventes du commerce
async function shopStats(token) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_stats", { method: "POST", body: { p_token: token } });
  const shop = localShops().find(x => x.token === token);
  const list = shop ? localOrders().filter(o => o.shop_id === shop.id && !["annulee", "refusee"].includes(o.status)) : [];
  const within = days => list.filter(o => Date.now() - new Date(o.created_at) < days * 86400000);
  const agg = l => ({ n: l.length, amount: l.reduce((a, o) => a + Number(o.items_total || 0), 0) });
  const top = {};
  within(30).forEach(o => (o.items || []).forEach(i => { const k = top[i.name] || (top[i.name] = { name: i.name, qty: 0, amount: 0 }); k.qty += Number(i.qty || 1); k.amount += Number(i.qty || 1) * Number(i.price || 0); }));
  const hours = {}; within(30).forEach(o => { const h = new Date(o.created_at).getHours(); hours[h] = (hours[h] || 0) + 1; });
  return { today: agg(list.filter(o => new Date(o.created_at).toDateString() === new Date().toDateString())), week: agg(within(7)), month: agg(within(30)),
    basket: (l => (l.length ? Math.round(l.reduce((a, o) => a + Number(o.items_total), 0) / l.length) : null))(within(30).filter(o => o.items_total != null)),
    top: Object.values(top).sort((a, b) => b.qty - a.qty).slice(0, 5), hours: Object.entries(hours).map(([h, n]) => ({ h: Number(h), n })), days: [], clients90: 0, repeat90: 0 };
}
// Les clients du commerce (prénom, commandes, dernière commande) et un message à tous (une fois par jour)
async function shopClients(token) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_clients", { method: "POST", body: { p_token: token } });
  const shop = localShops().find(x => x.token === token);
  if (!shop) return { count: 0, list: [] };
  const by = {};
  localOrders().filter(o => (o.shop_id === shop.id || o.drop_shop_id === shop.id) && !["annulee", "refusee"].includes(o.status) && !o.shop_sent).forEach(o => {
    const k = String(o.contact_phone || "").replace(/\D/g, "").slice(-9);
    if (k.length < 9) return;
    const c = by[k] || (by[k] = { name: String(o.contact_name || "").split(" ")[0], last_at: o.created_at, orders: 0 });
    c.orders++; if (o.created_at > c.last_at) c.last_at = o.created_at;
  });
  const list = Object.values(by).sort((a, b) => String(b.last_at).localeCompare(String(a.last_at)));
  return { count: list.length, list, broadcast_at: shop.broadcast_at || null };
}
async function shopBroadcast(token, message) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_broadcast", { method: "POST", body: { p_token: token, p_message: message } });
  const shops = localShops(), s = shops.find(x => x.token === token);
  if (!s) return 0;
  if (s.broadcast_at && Date.now() - new Date(s.broadcast_at) < 20 * 3600000) throw new Error("broadcast_wait");
  s.broadcast_at = new Date().toISOString(); writeJSON(LS.shops, shops);
  return (await shopClients(token)).count;
}
// Qui paie la livraison : true = le client paie tout, false = le commerce paie sa part (12 ₪)
async function setShopClientPays(token, on) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_set_client_pays", { method: "POST", body: { p_token: token, p_on: !!on } });
  const shops = localShops(), s = shops.find(x => x.token === token);
  if (!s) return false;
  s.client_pays = !!on;
  writeJSON(LS.shops, shops);
  return true;
}
// logo / cover : null = garder, "" = enlever
async function saveShopBrand(token, b) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_brand_save", { method: "POST", body: { p_token: token, p_logo: b.logo == null ? null : b.logo, p_cover: b.cover == null ? null : b.cover, p_tagline: b.tagline || null } });
  const shops = localShops(), s = shops.find(x => x.token === token);
  if (!s) return false;
  if (b.logo != null) s.logo = b.logo || null;
  if (b.cover != null) s.cover = b.cover || null;
  s.tagline = String(b.tagline || "").trim().slice(0, 90) || null;
  writeJSON(LS.shops, shops);
  return true;
}

// HOP! Pro : le commerce accepte une commande avec un temps de préparation, la marque prête, ou la refuse
async function shopOrderAction(token, id, action, minutes, reason, ref, bags) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_order_action", { method: "POST", body: { p_token: token, p_id: id, p_action: action, p_minutes: minutes || null, p_reason: reason || null, p_ref: ref || null, p_bags: bags || null } });
  const shop = localShops().find(x => x.token === token);
  const all = localOrders();
  const o = shop && all.find(x => x.id === id && x.shop_id === shop.id);
  if (!o) return false;
  const was = o.status;
  if (action === "accepter" && o.shop_status === "attente" && o.status === "nouvelle") {
    if (!/^[0-9]{3}$/.test(String(ref || "").trim())) throw new Error("shop_ref_required");
    const m = Math.min(90, Math.max(5, Number(minutes) || 15));
    Object.assign(o, { shop_status: "acceptee", shop_ref: String(ref).trim(), prep_minutes: m, ready_at: new Date(Date.now() + m * 60000).toISOString() });
    chatLocalAdd({ thread: "o:" + o.id, author: "system", body: "status:shop_ok" });
  } else if (action === "prete" && o.shop_status === "acceptee") {
    Object.assign(o, { shop_status: "prete", ready_at: new Date(Math.min(Date.now(), new Date(o.ready_at))).toISOString() });
    if (Number(bags) >= 1 && Number(bags) <= 20) o.bags_count = Number(bags);
    chatLocalAdd({ thread: "o:" + o.id, author: "system", body: "status:prete" });
  } else if (action === "refuser" && o.shop_status === "attente" && o.status === "nouvelle") {
    Object.assign(o, { shop_status: "refusee", status: "refusee", admin_note: String(reason || "").trim().slice(0, 300) || null });
    chatStatus(o, was);
  } else return false;
  saveLocalOrders(all);
  return true;
}

// Client : ajouter des articles du même commerce à sa commande (15 min, tant qu'elle n'est pas prête)
async function orderAddable(token) {
  if (ONLINE) return rest("/rest/v1/rpc/order_addable", { method: "POST", body: { p_token: token } });
  return null;   // mode démo : pas d'ajout
}
// Ajouter un autre commerce à sa commande (10 ₪ de livraison) : encore possible ? jusqu'à quand, depuis où
async function orderAddonInfo(token) {
  if (ONLINE) return rest("/rest/v1/rpc/order_addon_info", { method: "POST", body: { p_token: token } });
  const o = localOrders().find(x => x.token === token), st = await getSettings();
  if (!o) return { ok: false };
  const until = new Date(new Date(o.created_at).getTime() + Number(st.addon_min || 15) * 60000).toISOString();
  return { ok: ["nouvelle", "confirmee"].includes(o.status) && !o.addon_of && Date.now() < new Date(until), id: o.id, ref: o.ref, shop_id: o.shop_id,
    until, price: Number(st.addon_price || 10), km: Number(st.addon_km || 2), lat: o.pickup_lat != null ? o.pickup_lat : o.dropoff_lat, lon: o.pickup_lat != null ? o.pickup_lon : o.dropoff_lon };
}
async function orderAddItems(token, items, topcase) {
  if (ONLINE) return rest("/rest/v1/rpc/order_add_items", { method: "POST", body: { p_token: token, p_items: items, p_topcase: !!topcase } });
  return { ok: false, error: "demo" };
}

// Client : noter sa livraison (une fois, dans les 7 jours) ; une note basse arrive chez le patron
// Avis sur le commerce (à part de la note du livreur) et avis publics d'un commerce
async function rateShop(token, stars, note) {
  if (ONLINE) return rest("/rest/v1/rpc/rate_shop", { method: "POST", body: { p_token: token, p_stars: stars, p_note: note || null } });
  const all = localOrders(), o = all.find(x => x.token === token);
  if (!o || o.status !== "livree" || !o.shop_id || o.shop_rating != null) return false;
  Object.assign(o, { shop_rating: stars, shop_note: (note || "").trim().slice(0, 300) || null, shop_rated_at: new Date().toISOString() });
  saveLocalOrders(all);
  return true;
}
// (22/11) avis avec points forts (« Très bon », « Arrivé chaud »…) ; sans la nouvelle fonction : l'ancienne note simple
async function rateShopTags(token, stars, tags, note) {
  if (ONLINE) {
    try { return await rest("/rest/v1/rpc/rate_shop_tags", { method: "POST", body: { p_token: token, p_stars: stars, p_tags: tags || [], p_note: note || null } }); }
    catch (e) { return rateShop(token, stars, note); }
  }
  const ok = await rateShop(token, stars, note);
  if (ok) { const all = localOrders(), o = all.find(x => x.token === token); if (o) { o.shop_tags = tags || []; saveLocalOrders(all); } }
  return ok;
}
async function shopReviews(code) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_reviews", { method: "POST", body: { p_code: code } });
  const shop = localShops().find(x => x.code === code), list = shop ? localOrders().filter(o => o.shop_id === shop.id && o.shop_rating != null) : [];
  const avg = list.length ? Math.round(list.reduce((a, o) => a + o.shop_rating, 0) / list.length * 10) / 10 : null;
  return { avg, count: list.length, list: list.sort((a, b) => new Date(b.shop_rated_at) - new Date(a.shop_rated_at)).slice(0, 10).map(o => ({ stars: o.shop_rating, note: o.shop_note, name: String(o.contact_name || "").split(" ")[0], at: o.shop_rated_at })) };
}
async function rateOrder(token, stars, tags, note) {
  if (ONLINE) return rest("/rest/v1/rpc/rate_order", { method: "POST", body: { p_token: token, p_stars: stars, p_tags: tags || [], p_note: note || null } });
  const all = localOrders();
  const o = all.find(x => x.token === token && x.status === "livree" && x.rating == null && Date.now() - new Date(x.pickup_at) < 7 * 86400000);
  if (!o || !(stars >= 1 && stars <= 5)) return false;
  const ok = (tags || []).filter(x => RATING_TAGS[x]);
  Object.assign(o, { rating: stars, rating_tags: ok, rating_note: String(note || "").trim().slice(0, 300) || null, rated_at: new Date().toISOString() });
  saveLocalOrders(all);
  if (stars <= 3 || o.rating_note) {
    chatLocalAdd({ thread: "o:" + o.id, author: "client", author_name: o.contact_name,
      body: "⭐".repeat(stars) + ` ${stars}/5` + (ok.length ? " · " + ok.map(x => RATING_TAGS[x]).join(", ") : "") + (o.rating_note ? "\n" + o.rating_note : "") });
  }
  return true;
}

// Pourboire du client après la livraison (une fois, dans les 7 jours) : 100 % pour le livreur,
// payé à HOP par Bit puis reversé au livreur quand HOP l'a reçu
async function tipOrder(token, amount) {
  if (ONLINE) return rest("/rest/v1/rpc/tip_order", { method: "POST", body: { p_token: token, p_amount: amount } });
  const n = Math.round(Number(amount));
  if (!(n >= 1 && n <= 100)) return false;
  const all = localOrders();
  const o = all.find(x => x.token === token && x.status === "livree" && x.courier_id && !x.tip_status && Date.now() - new Date(x.pickup_at) < 7 * 86400000);
  if (!o) return false;
  Object.assign(o, { tip: n, tip_status: "promis" });
  saveLocalOrders(all);
  chatLocalAdd({ thread: "o:" + o.id, author: "system", body: "status:tip" });
  return true;
}

// Notifications push : le téléphone connecté (patron ou livreur) s'abonne
async function pushSubscribe(endpoint, p256dh, auth, app) {
  if (!ONLINE || !session()) return false;
  const body = { p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth };
  try { return await authRest("/rest/v1/rpc/push_subscribe_app", { method: "POST", body: Object.assign({ p_app: app || "client" }, body) }); }
  catch (e) { return authRest("/rest/v1/rpc/push_subscribe", { method: "POST", body }); }
}

// Le client s'abonne aux notifications de sa course (et des suivantes, par son numéro)
async function clientPushSubscribe(token, endpoint, p256dh, auth) {
  if (!ONLINE) return false;
  return rest("/rest/v1/rpc/client_push_subscribe", { method: "POST", body: { p_token: token, p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth } });
}
// Panier sans commande (client sans nom ni numéro) : ce téléphone recevra « votre panier vous attend » / « c'est ouvert »
async function cartPushSubscribe(endpoint, p256dh, auth, lang) {
  if (!ONLINE) return true;
  return rest("/rest/v1/rpc/cart_push_subscribe", { method: "POST", body: { p_device: deviceId(), p_endpoint: endpoint, p_p256dh: p256dh, p_auth: auth, p_lang: lang || null } });
}
// Le client demande une photo du colis à la livraison (obligatoire ensuite pour « Livré »)
async function clientPhotoWanted(token, on) {
  if (ONLINE) return rest("/rest/v1/rpc/client_photo_wanted", { method: "POST", body: { p_token: token, p_on: on !== false } });
  const all = localOrders(), o = all.find(x => x.token === token);
  if (!o || !["nouvelle", "confirmee", "recuperee"].includes(o.status)) return false;
  o.photo_wanted = on !== false;
  writeJSON(LS.orders, all);
  return true;
}
// Le livreur dit comment il a été payé : espèces ou Bit
async function courierPaidHow(id, how) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_paid_how", { method: "POST", body: { p_id: id, p_how: how } });
  const all = localOrders(), o = all.find(x => x.id === id && x.payment_status !== "paye");
  if (!o) return false;
  Object.assign(o, { payment_method: how, payment_status: "paye", direct_pay: true, paid_to: "livreur" });
  saveLocalOrders(all);
  return true;
}

// Le client a payé par Bit (il le déclare) : le patron vérifie son Bit
// Livreur : « ❌ Pas reçu » (le client dit avoir payé, mais rien n'est arrivé : il doit vérifier)
async function payMissing(id) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_pay_missing", { method: "POST", body: { p_id: id } });
  const all = localOrders(), o = all.find(x => x.id === id && x.courier_id === myId() && x.payment_status !== "paye");
  if (!o) return false;
  Object.assign(o, { client_paid_at: null, pay_missing_at: new Date().toISOString() });
  saveLocalOrders(all);
  chatLocalAdd({ thread: "o:" + o.id, author: "system", body: "status:pay_missing" });
  return true;
}
// Livreur : remboursements à faire (course rendue après paiement), puis « J'ai remboursé » / « Je n'avais rien reçu »
async function myRefunds() {
  if (ONLINE) return authRest("/rest/v1/rpc/my_refunds", { method: "POST", body: {} });
  return localOrders().filter(o => o.refund_courier_id === myId() && ["a_faire", "litige"].includes(o.refund_status))
    .map(o => ({ id: o.id, ref: o.ref, amount: o.refund_amount, received: o.refund_received, status: o.refund_status, at: o.refund_at, name: o.contact_name, phone: o.contact_phone }));
}
async function refundDone(id, done) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_refund_done", { method: "POST", body: { p_id: id, p_done: !!done } });
  const all = localOrders(), o = all.find(x => x.id === id && x.refund_courier_id === myId());
  if (!o) return false;
  o.refund_status = done ? "fait" : "rien_recu";
  saveLocalOrders(all);
  chatLocalAdd({ thread: "o:" + o.id, author: "system", body: done ? "status:refund_done" : "status:refund_none" });
  return true;
}
// Client : « ✅ J'ai été remboursé » ou « ❌ Pas remboursé » (le patron est prévenu)
async function refundAnswer(token, ok) {
  if (ONLINE) return rest("/rest/v1/rpc/client_refund_answer", { method: "POST", body: { p_token: token, p_ok: !!ok } });
  const all = localOrders(), o = all.find(x => x.token === token && ["a_faire", "fait", "rien_recu"].includes(x.refund_status));
  if (!o) return false;
  o.refund_status = ok ? "recu" : "litige";
  saveLocalOrders(all);
  chatLocalAdd({ thread: "o:" + o.id, author: "system", body: ok ? "status:refund_ok" : "status:refund_missing" });
  return true;
}
async function clientPaid(token) {
  if (ONLINE) return rest("/rest/v1/rpc/order_client_paid", { method: "POST", body: { p_token: token } });
  const all = localOrders();
  const o = all.find(x => x.token === token && x.payment_method === "bit" && x.payment_status === "en_attente" && !x.client_paid_at && !["annulee", "refusee"].includes(x.status));
  if (!o) return false;
  o.client_paid_at = new Date().toISOString();
  saveLocalOrders(all);
  chatLocalAdd({ thread: "o:" + o.id, author: "system", body: "status:client_paid" });
  return true;
}

// Le client change son moyen de paiement (espèces ↔ Bit) tant que rien n'est payé
async function setPayment(token, method) {
  if (ONLINE) return rest("/rest/v1/rpc/order_set_payment", { method: "POST", body: { p_token: token, p_method: method } });
  const all = localOrders();
  const o = all.find(x => x.token === token && ["cash", "bit"].includes(x.payment_method) && x.payment_method !== method
    && x.payment_status === "en_attente" && ["nouvelle", "confirmee", "recuperee"].includes(x.status) && !(method === "cash" && x.prepaid_required));
  if (!o) return false;
  Object.assign(o, { payment_method: method, paid_to: method === "bit" && !o.direct_pay ? "hop" : "livreur", client_paid_at: null });
  saveLocalOrders(all);
  chatLocalAdd({ thread: "o:" + o.id, author: "system", body: "status:pay_" + method });
  return true;
}

// HOP! Pro : le patron prolonge d'un mois (payé ou offert) ; payé → 20 % pour le livreur qui a amené le commerce
async function planExtend(shopId, paid) {
  if (ONLINE) return authRest("/rest/v1/rpc/shop_plan_extend", { method: "POST", body: { p_shop: shopId, p_paid: !!paid } });
  const st = await getSettings();
  const shops = localShops(), s = shops.find(x => x.id === shopId);
  if (!s) throw new Error("not_found");
  const today = new Date().toISOString().slice(0, 10);
  const base = new Date((planActive(s) ? s.plan_until : today) + "T12:00:00");
  base.setMonth(base.getMonth() + 1);
  s.plan_until = base.toISOString().slice(0, 10);
  writeJSON(LS.shops, shops);
  let share = 0;
  if (paid) {
    const sales = readJSON(LS.planSales, []);
    const first = sales.filter(x => x.shop_id === shopId).map(x => x.created_at).sort()[0];
    const ref = localCouriers().find(c => c.id === s.referrer_id && c.role === "coursier" && c.network_perks);
    const limit = new Date(); limit.setMonth(limit.getMonth() - Number(st.pro_referrer_months));
    if (ref && (!first || new Date(first) > limit)) share = Math.round(Number(st.pro_monthly) * Number(st.pro_referrer_pct)) / 100;
    sales.push({ id: uuid(), created_at: new Date().toISOString(), shop_id: shopId, months: 1, amount: Number(st.pro_monthly),
      referrer_id: share ? ref.id : null, referrer_share: share, referrer_status: "du" });
    writeJSON(LS.planSales, sales);
  }
  return { plan_until: s.plan_until, referrer_share: share };
}
async function listPlanSales() {
  if (ONLINE) return authRest("/rest/v1/plan_sales?select=*&order=created_at.desc");
  return readJSON(LS.planSales, []);
}
// Livreur : sa part des abonnements Pro des commerces qu'il a amenés
async function myPlanShares() {
  if (ONLINE) return authRest("/rest/v1/rpc/my_plan_shares", { method: "POST", body: {} });
  const shops = localShops();
  return readJSON(LS.planSales, []).filter(p => p.referrer_id === myId() && p.referrer_share > 0)
    .map(p => ({ created_at: p.created_at, shop: (shops.find(x => x.id === p.shop_id) || {}).name, share: p.referrer_share, status: p.referrer_status }));
}
// Patron : pourboires reversés et parts d'abonnement payées au livreur
async function settleTips(ids) {
  if (!ids.length) return;
  if (ONLINE) return authRest("/rest/v1/orders?id=in.(" + ids.map(encodeURIComponent).join(",") + ")",
    { method: "PATCH", body: { tip_status: "verse" }, prefer: "return=minimal" });
  const all = localOrders();
  all.forEach(o => { if (ids.includes(o.id)) o.tip_status = "verse"; });
  saveLocalOrders(all);
}
async function settlePlanShares(ids) {
  if (!ids.length) return;
  if (ONLINE) return authRest("/rest/v1/plan_sales?id=in.(" + ids.map(encodeURIComponent).join(",") + ")",
    { method: "PATCH", body: { referrer_status: "regle" }, prefer: "return=minimal" });
  const sales = readJSON(LS.planSales, []);
  sales.forEach(p => { if (ids.includes(p.id)) p.referrer_status = "regle"; });
  writeJSON(LS.planSales, sales);
}

// Livreur : signaler un souci sur sa course (écrit aussi dans la conversation de la course)
async function courierIssue(id, reason) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_issue", { method: "POST", body: { p_id: id, p_reason: reason } });
  const all = localOrders();
  const o = all.find(x => x.id === id && x.courier_id === myId() && ["confirmee", "recuperee"].includes(x.status));
  const c = localCouriers().find(x => x.id === myId());
  if (!o || !reason) return false;
  Object.assign(o, { issue: String(reason).slice(0, 300), issue_at: new Date().toISOString() });
  saveLocalOrders(all);
  chatLocalAdd({ thread: "o:" + id, author: "courier", author_name: c && c.name, body: "⚠️ " + o.issue });
  return true;
}

// Position GPS du compte connecté (patron ou livreur en service)
async function ping(lat, lon) {
  if (ONLINE) return authRest("/rest/v1/rpc/courier_ping", { method: "POST", body: { p_lat: lat, p_lon: lon } });
  const list = localCouriers();
  const c = list.find(x => x.id === myId());
  if (c) Object.assign(c, { lat, lon, position_at: new Date().toISOString() });
  writeJSON(LS.couriers, list);
}

// --- Gestion des livreurs (patron) ------------------------------------------------
async function listCouriers() {
  if (ONLINE) return authRest("/rest/v1/couriers?select=*&order=created_at.desc");
  return localCouriers().map(c => { const x = Object.assign({}, c); delete x.password; delete x.topcase; delete x.docs; return x; });
}

// Photo du top case : le livreur l'envoie (ou la remplace), le patron l'ouvre à la demande
async function sendTopcase(dataUrl) {
  if (ONLINE) return authRest("/rest/v1/courier_photos", { method: "POST", body: { courier_id: myId(), topcase: dataUrl }, prefer: "resolution=merge-duplicates,return=minimal" });
  const list = localCouriers();
  const c = list.find(x => x.id === myId());
  if (c) Object.assign(c, { topcase: dataUrl, topcase_at: new Date().toISOString() });
  writeJSON(LS.couriers, list);
}
// Documents du livreur (permis, carte grise, carte d'identité, עוסק…) : envoyés par lui, ouverts par le patron.
// Une photo qu'il envoie au patron en message y est aussi copiée (par la base) ; rien n'est jamais effacé.
async function sendCourierDoc(kind, dataUrl) {
  if (ONLINE) return authRest("/rest/v1/courier_docs", { method: "POST", body: { courier_id: myId(), kind, image: dataUrl }, prefer: "return=minimal" });
  const list = localCouriers(), c = list.find(x => x.id === myId());
  if (c) { c.docs = (c.docs || []).concat([{ id: uuid(), kind, image: dataUrl, created_at: new Date().toISOString() }]); c.docs_n = c.docs.length; }
  writeJSON(LS.couriers, list);
}
async function sendDocs(docs) {
  for (const d of docs || []) { if (d && d.image) await sendCourierDoc(d.kind || "autre", d.image).catch(() => {}); }
}
async function courierDocs(id) {
  if (ONLINE) return (await authRest(`/rest/v1/courier_docs?courier_id=eq.${encodeURIComponent(id)}&select=id,kind,created_at,image&order=created_at`)) || [];
  const c = localCouriers().find(x => x.id === id);
  return c ? c.docs || [] : [];
}
async function courierTopcase(id) {
  if (ONLINE) { const r = await authRest(`/rest/v1/courier_photos?courier_id=eq.${encodeURIComponent(id)}&select=topcase,created_at`); return r && r[0] ? r[0].topcase : null; }
  const c = localCouriers().find(x => x.id === id);
  return c ? c.topcase || null : null;
}

async function updateCourier(id, changes) {
  if (ONLINE) return authRest("/rest/v1/couriers?id=eq." + encodeURIComponent(id), { method: "PATCH", body: changes, prefer: "return=minimal" });
  const list = localCouriers();
  const c = list.find(x => x.id === id);
  if (c) Object.assign(c, changes);
  writeJSON(LS.couriers, list);
}

// Marque la commission de plusieurs courses comme réglée (paiement hebdomadaire)
async function settleOrders(ids) {
  if (!ids.length) return;
  if (ONLINE) {
    return authRest("/rest/v1/orders?id=in.(" + ids.map(encodeURIComponent).join(",") + ")",
      { method: "PATCH", body: { commission_status: "regle" }, prefer: "return=minimal" });
  }
  const all = localOrders();
  all.forEach(o => { if (ids.includes(o.id)) o.commission_status = "regle"; });
  saveLocalOrders(all);
}

// --- Paiement hebdomadaire des bonus de parrainage (patron) ------------------------------
async function settleReferrals(ids) {
  if (!ids.length) return;
  if (ONLINE) {
    return authRest("/rest/v1/orders?id=in.(" + ids.map(encodeURIComponent).join(",") + ")",
      { method: "PATCH", body: { referral_status: "regle" }, prefer: "return=minimal" });
  }
  const all = localOrders();
  all.forEach(o => { if (ids.includes(o.id)) o.referral_status = "regle"; });
  saveLocalOrders(all);
}

// --- Commerces partenaires ---------------------------------------------------------------
// Inscription d'un commerce (sans compte) : renvoie { code, token } et garde le lien secret sur l'appareil
async function shopSignup(data) {
  let r;
  if (ONLINE) r = await rest("/rest/v1/rpc/shop_signup", { method: "POST", body: { p: data } });
  else {
    const list = localShops();
    const same = x => phoneKey(x.phone) === phoneKey(data.phone)
      || (String(x.name).trim().toLowerCase() === String(data.name).trim().toLowerCase() && (x.city || "") === (data.city || ""));
    if (list.some(same)) throw new Error("shop_exists");
    let ref = localCouriers().find(c => c.ref_code && c.ref_code === String(data.ref_code || "").trim().toUpperCase() && c.status === "actif");
    // Partenariat seulement dans la ville du livreur
    let otherCity = null;
    if (ref && ref.city && (data.city || "") !== ref.city) { otherCity = ref.city; ref = null; }
    const shop = {
      id: uuid(), created_at: new Date().toISOString(), code: newCode(6, list.map(x => x.code)), token: uuid(), status: "en_attente",
      name: data.name, kind: data.kind, city: data.city, address: data.address, lat: data.lat, lon: data.lon,
      contact_name: data.contact_name, phone: data.phone, email: data.email, lang: data.lang, referrer_id: ref ? ref.id : null, credits: 0,
      client_pays: !!data.client_pays
    };
    list.push(shop);
    writeJSON(LS.shops, list);
    r = { code: shop.code, token: shop.token, referred: !!ref, ref_other_city: otherCity };
  }
  rememberShopToken(r.token, r.code);
  return r;
}

function myShopTokens() { return readJSON(LS.shopTokens, []); }
// Clé secrète gardée sur l'appareil du commerce (pour son espace et son carnet)
function rememberShopToken(token, code) {
  const tokens = myShopTokens().filter(x => x !== token);
  tokens.unshift(token);
  writeJSON(LS.shopTokens, tokens);
  if (code) writeJSON(LS.shopCodes, Object.assign(readJSON(LS.shopCodes, {}), { [code]: token }));
}
function shopTokenFor(code) { return readJSON(LS.shopCodes, {})[String(code || "").toUpperCase()] || null; }
// « Ce n'est pas mon commerce » : cet appareil oublie la clé (le commerce, lui, n'est pas touché)
function forgetShopToken(token) {
  writeJSON(LS.shopTokens, myShopTokens().filter(x => x !== token));
  const codes = readJSON(LS.shopCodes, {});
  Object.keys(codes).forEach(c => { if (codes[c] === token) delete codes[c]; });
  writeJSON(LS.shopCodes, codes);
}
// Commerces dont la clé est gardée sur cet appareil : [{ code, token }]
function myShops() {
  const codes = readJSON(LS.shopCodes, {}), byToken = {};
  Object.keys(codes).forEach(c => { byToken[codes[c]] = c; });
  return myShopTokens().map(token => ({ token, code: byToken[token] || "" }));
}

// Abonnement HOP! Pro en cours (jusqu'au plan_until inclus)
const planActive = s => !!(s && s.plan_until && s.plan_until >= new Date().toISOString().slice(0, 10));
const publicShop = s => s && s.status !== "suspendu"
  ? { id: s.id, code: s.code, name: s.name, kind: s.kind, city: s.city, address: s.address, lat: s.lat, lon: s.lon, status: s.status,
      pro: planActive(s), logo: s.logo || null, cover: s.cover || null, tagline: s.tagline || null, tagline_he: s.tagline_he || null, about_he: s.about_he || null, client_pays: !!s.client_pays,
      hours: s.hours || null, about: s.about || null, whatsapp: s.whatsapp || null, phone: s.phone || null, website: s.website || null, pay_link: s.pay_link || null, pay_bit: s.pay_bit || null, demo: !!s.demo, shop_pays: !!s.shop_pays, pay_ask: !!s.pay_ask, cash_ok: !!s.cash_ok, paused: !!s.paused,
      gallery: s.gallery || [], promo: s.promo || null, promo_he: s.promo_he || null,
      shop_share: s.client_pays ? 0 : DEFAULT_SETTINGS.pro_shop_share - DEFAULT_SETTINGS.pro_hop_share } : null;

async function shopByCode(code) {
  if (!code) return null;
  if (ONLINE) return rest("/rest/v1/rpc/shop_public", { method: "POST", body: { p_code: code } });
  return publicShop(localShops().find(x => x.code === String(code).toUpperCase()));
}

// Espace du commerce : sa fiche et ses courses
async function shopDashboard(token) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_dashboard", { method: "POST", body: { p_token: token } });
  const shop = localShops().find(x => x.token === token);
  if (!shop) return { shop: null, orders: [] };
  const x = Object.assign({}, shop); delete x.referrer_id; delete x.admin_note;
  return {
    shop: x,
    orders: localOrders().filter(o => o.shop_id === shop.id).sort((a, b) => new Date(b.pickup_at) - new Date(a.pickup_at)),
    sales: readJSON(LS.sales, []).filter(v => v.shop_id === shop.id).reverse(),
    drops: localOrders().filter(o => o.drop_shop_id === shop.id && !["annulee", "refusee"].includes(o.status)).reverse().map(o => {
      const ns = readJSON("livraison.notices.v1", []).filter(n => n.order_id === o.id);
      return { id: o.id, ref: o.ref, status: o.status, created_at: o.created_at, pickup_at: o.pickup_at, from_city: o.from_city, notes: o.notes,
        first_name: String(o.contact_name || "").split(" ")[0], notices: ns.length, notice_at: ns.length ? ns[ns.length - 1].created_at : null };
    })
  };
}

// --- Catalogue HOP! Pro : catégories et produits du commerce ------------------------------
// Démo : { [shopId]: { categories: [...], products: [...] } } sur ce téléphone
function localCatalog(shopId) {
  const all = readJSON(LS.catalog, {});
  return { all, cat: all[shopId] || (all[shopId] = { categories: [], products: [] }) };
}
const shopOfToken = token => localShops().find(x => x.token === token) || null;
// Catalogue public d'un commerce Pro actif (pour ses clients)
// Catalogue allégé (règle du patron : < 150 Ko) : liens des photos Carrefour raccourcis (« @… ») et champs vides
// omis par la base ; le téléphone remet tout comme avant
const CF_PIC = "https://d226b0iufwcjmj.cloudfront.net/gs1-products/1540/medium/";
function unpackCatalog(c) {
  if (c && Array.isArray(c.products)) c.products.forEach(p => {
    if (typeof p.photo === "string" && p.photo[0] === "@") p.photo = CF_PIC + p.photo.slice(1);
    if (p.photo === undefined) p.photo = null;
    if (p.description === undefined) p.description = null;
    if (p.category_id === undefined) p.category_id = null;
    if (p.available === undefined) p.available = true;
  });
  return c;
}
async function shopCatalog(code) {
  if (ONLINE) return unpackCatalog(await rest("/rest/v1/rpc/shop_catalog", { method: "POST", body: { p_code: code } }));
  const s = localShops().find(x => x.code === String(code || "").toUpperCase());
  if (!s || s.status !== "actif" || !planActive(s)) return null;
  return localCatalog(s.id).cat;
}
// Mode patron sur la page client : changer un produit (nom, prix, visible), ou revenir à ce que dit le magasin (boutiques HOP!)
async function adminShopProductSet(id, ch) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_shop_product_set", { method: "POST", body: { p_id: id, p_name: ch.name == null ? null : ch.name,
    p_price: ch.price == null ? null : Number(ch.price), p_available: ch.available == null ? null : !!ch.available, p_reset: !!ch.reset } });
  const all = readJSON(LS.catalog, {});
  const cat = Object.values(all).find(c => (c.products || []).some(x => x.id === id));
  const x = cat && cat.products.find(y => y.id === id);
  if (!x) throw new Error("not_found");
  if (ch.reset) { if (x._src) Object.assign(x, x._src); delete x._src; x._boss = false; }
  else {
    x._src = x._src || { name: x.name, price: x.price, available: x.available };
    if (ch.name != null && String(ch.name).trim()) x.name = String(ch.name).trim().slice(0, 80);
    if (ch.price != null) x.price = Math.round(Number(ch.price) * 100) / 100;
    if (ch.available != null) x.available = !!ch.available;
    x._boss = true;
  }
  writeJSON(LS.catalog, all);
  return { id: x.id, name: x.name, price: x.price, available: x.available, boss: !!x._boss, src_price: x._src ? x._src.price : null };
}
async function adminShopBoss(code) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_shop_boss", { method: "POST", body: { p_code: code } });
  const out = {};
  Object.values(readJSON(LS.catalog, {})).forEach(c => (c.products || []).forEach(x => { if (x._boss) out[x.id] = { src_price: x._src && x._src.price, src_name: x._src && x._src.name }; }));
  return out;
}
// Le téléphone est celui du patron (mode patron sur la page client). Démo : livraison.demoBoss = 1
async function amBoss() {
  if (!ONLINE) { try { return localStorage.getItem("livraison.demoBoss") === "1"; } catch (e) { return false; } }
  if (!session()) return false;
  try { const m = await me(); return !!(m && m.role === "admin"); } catch (e) { return false; }
}
// Le catalogue complet, pour le commerce lui-même
async function shopCatalogMine(token) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_catalog_mine", { method: "POST", body: { p_token: token } });
  const s = shopOfToken(token);
  return s ? localCatalog(s.id).cat : null;
}
async function saveCategory(token, id, name, position) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_category_save", { method: "POST", body: { p_token: token, p_id: id || null, p_name: name, p_position: position == null ? null : position } });
  const s = shopOfToken(token);
  if (!s) throw new Error("forbidden");
  const { all, cat } = localCatalog(s.id);
  let c = id && cat.categories.find(x => x.id === id);
  if (!c) { c = { id: uuid(), position: position || 0 }; cat.categories.push(c); }
  c.name = String(name).trim().slice(0, 40);
  if (position != null) c.position = position;
  cat.categories.sort((a, b) => a.position - b.position);
  writeJSON(LS.catalog, all);
  return c.id;
}
async function deleteCategory(token, id) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_category_delete", { method: "POST", body: { p_token: token, p_id: id } });
  const s = shopOfToken(token);
  if (!s) return false;
  const { all, cat } = localCatalog(s.id);
  cat.categories = cat.categories.filter(x => x.id !== id);
  cat.products.forEach(p => { if (p.category_id === id) p.category_id = null; });
  writeJSON(LS.catalog, all);
  return true;
}
// p : { id, category_id, name, description, price, photo (null = garder, "" = enlever), available, position }
async function saveProduct(token, p) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_product_save", { method: "POST", body: { p_token: token, p_id: p.id || null, p_category: p.category_id || null,
    p_name: p.name, p_description: p.description || null, p_price: Number(p.price), p_photo: p.photo === undefined ? null : p.photo,
    p_available: p.available == null ? true : !!p.available, p_position: p.position == null ? null : p.position } });
  const s = shopOfToken(token);
  if (!s) throw new Error("forbidden");
  const { all, cat } = localCatalog(s.id);
  let x = p.id && cat.products.find(y => y.id === p.id);
  if (!x) { x = { id: uuid(), position: p.position || 0, available: true, photo: null }; cat.products.push(x); }
  Object.assign(x, { category_id: cat.categories.some(c => c.id === p.category_id) ? p.category_id : null,
    name: String(p.name).trim().slice(0, 80), description: String(p.description || "").trim().slice(0, 300) || null,
    price: Math.round(Number(p.price) * 100) / 100 });
  if (p.photo !== undefined && p.photo !== null) x.photo = p.photo || null;
  if (p.available != null) x.available = !!p.available;
  if (p.position != null) x.position = p.position;
  writeJSON(LS.catalog, all);
  return x.id;
}
async function setProductAvailable(token, id, available) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_product_available", { method: "POST", body: { p_token: token, p_id: id, p_available: !!available } });
  const s = shopOfToken(token);
  if (!s) return false;
  const { all, cat } = localCatalog(s.id);
  const x = cat.products.find(y => y.id === id);
  if (!x) return false;
  x.available = !!available;
  writeJSON(LS.catalog, all);
  return true;
}
// Ordre des articles : tous les id du catalogue, dans le nouvel ordre (position = rang)
async function orderProducts(token, ids) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_products_order", { method: "POST", body: { p_token: token, p_ids: ids } });
  const s = shopOfToken(token);
  if (!s) return false;
  const { all, cat } = localCatalog(s.id);
  ids.forEach((id, i) => { const x = cat.products.find(y => y.id === id); if (x) x.position = i + 1; });
  cat.products.sort((a, b) => a.position - b.position);
  writeJSON(LS.catalog, all);
  return true;
}
async function deleteProduct(token, id) {
  if (ONLINE) return rest("/rest/v1/rpc/shop_product_delete", { method: "POST", body: { p_token: token, p_id: id } });
  const s = shopOfToken(token);
  if (!s) return false;
  const { all, cat } = localCatalog(s.id);
  cat.products = cat.products.filter(y => y.id !== id);
  writeJSON(LS.catalog, all);
  return true;
}

// Patron : carnet payé → reçu numéroté + courses ajoutées au commerce. Renvoie { token, receipt_number }
async function sellCarnet(shopId, method) {
  const C = CONFIG.partners.carnet;
  if (ONLINE) return authRest("/rest/v1/rpc/sell_carnet", { method: "POST", body: { p_shop: shopId, p_courses: C.courses, p_amount: C.price, p_method: method } });
  const sale = { id: uuid(), token: uuid(), shop_id: shopId, courses: C.courses, amount: C.price, payment_method: method === "cash" ? "cash" : "bit",
    receipt_number: nextLocalReceipt(), receipt_at: new Date().toISOString(), created_at: new Date().toISOString() };
  const sales = readJSON(LS.sales, []);
  sales.push(sale);
  writeJSON(LS.sales, sales);
  const shops = localShops();
  const s = shops.find(x => x.id === shopId);
  if (s) { s.credits = (s.credits || 0) + C.courses; writeJSON(LS.shops, shops); }
  return { token: sale.token, receipt_number: sale.receipt_number };
}

// Reçu d'un carnet (lien secret)
// Reçu d'une course : émis par HOP (ses propres courses) ou par le livreur (paiement direct)
async function orderReceipt(token) {
  if (ONLINE) return rest("/rest/v1/rpc/order_receipt", { method: "POST", body: { p_token: token } });
  const o = localOrders().find(x => x.token === token);
  return o ? Object.assign({ issuer: "hop" }, o) : null;
}
// Reçu de HOP pour une recharge de crédit d'un livreur
async function topupReceipt(token) {
  if (ONLINE) return rest("/rest/v1/rpc/topup_receipt", { method: "POST", body: { p_token: token } });
  return null;
}
// Relevé du mois du livreur (AAAA-MM) : courses, commission déduite, recharges, retenues
async function myStatement(month) {
  if (ONLINE) return authRest("/rest/v1/rpc/my_statement", { method: "POST", body: { p_month: month } });
  const id = myId(), c = localCouriers().find(x => x.id === id), inM = d => String(d || "").slice(0, 7) === month;
  return { month, courier: c ? { name: c.name, phone: c.phone, business_number: c.business_number } : {},
    orders: localOrders().filter(o => o.courier_id === id && o.status === "livree" && inM(o.delivered_at || o.pickup_at))
      .map(o => Object.assign({ delivered: o.delivered_at || o.pickup_at, due: courseDue(o) }, o)),
    topups: readJSON(LS.topups, []).filter(x => x.courier_id === id && x.status === "ok" && inM(x.decided_at || x.created_at)),
    penalties: readJSON(LS.penalties, []).filter(p => p.courier_id === id && p.status === "du" && inM(p.created_at)),
    credit: creditOf(id).credit };
}
async function carnetReceipt(token) {
  if (ONLINE) return rest("/rest/v1/rpc/carnet_receipt", { method: "POST", body: { p_token: token } });
  const v = readJSON(LS.sales, []).find(x => x.token === token);
  const s = v && localShops().find(x => x.id === v.shop_id);
  return v ? Object.assign({}, v, { shop_name: s && s.name, contact_name: s && s.contact_name, phone: s && s.phone }) : null;
}

// Patron : ventes de carnets (reçus)
async function listCarnetSales() {
  if (ONLINE) return authRest("/rest/v1/carnet_sales?select=*&order=receipt_at.desc&limit=500");
  return readJSON(LS.sales, []).slice().reverse();
}

// Patron : tous les commerces
async function listShops() {
  if (ONLINE) return authRest("/rest/v1/shops?select=*&order=created_at.desc");
  return localShops().slice().reverse();
}
// Pubs plein écran de l'appli client (choisies par le patron) : les actives pour l'appli, toutes pour le panel
const DEMO_PROMOS = [
  { id: "p1", title: "Nouveaux partenaires", image_fr: "kit/visuels/nouveaux-story-fr.png", image_he: "kit/visuels/nouveaux-story-he.png", cta: "pro", active: true, position: 1 },
  { id: "p2", title: "Première course dans Netanya à 15 ₪", image_fr: "kit/visuels/client-story-fr.png", image_he: "kit/visuels/client-story-he.png", cta: "order", active: true, position: 2 }
];
const localPromos = () => readJSON("livraison.promos.v1", DEMO_PROMOS);
// Paniers : le téléphone enregistre le sien (une ligne par téléphone) ; le patron voit les paniers laissés et relance
async function cartSave(body) {
  if (ONLINE) return rest("/rest/v1/rpc/cart_save", { method: "POST", body: { p_device: deviceId(), p: body } });
  const all = readJSON("livraison.carts.v1", {});
  const prev = all[deviceId()] || {};
  all[deviceId()] = Object.assign({ device: deviceId(), created_at: new Date().toISOString(), remind_count: 0 }, prev,
    { lang: body.lang, client_name: body.name || prev.client_name || null, client_phone: body.phone || prev.client_phone || null, kind: body.kind, shop_code: body.shop_code || null,
      shop_name: body.shop_name || null, items: body.items, count: body.count, total: body.total, status: body.count ? (prev.status === "relance" ? "relance" : "actif") : "vide", updated_at: new Date().toISOString(),
      step: body.step || prev.step || "panier", boss: !!(prev.boss || body.boss), open_notice: !!(prev.open_notice || body.open_notice) });
  writeJSON("livraison.carts.v1", all);
}
// API HOP! (restaurants) : clés par commerce, créées et coupées par le patron
async function adminApiOrders() { if (!ONLINE) return []; return authRest("/rest/v1/rpc/admin_api_orders", { method: "POST", body: {} }); }
async function adminApiKeys() { if (!ONLINE) return []; return authRest("/rest/v1/rpc/admin_api_keys", { method: "POST", body: {} }); }
async function adminApiKeyCreate(shopId, label, webhook) { return authRest("/rest/v1/rpc/admin_api_key_create", { method: "POST", body: { p_shop: shopId, p_label: label || null, p_webhook: webhook || null } }); }
async function adminApiKeyUpdate(id, active, webhook) { return authRest("/rest/v1/rpc/admin_api_key_update", { method: "POST", body: { p_id: id, p_active: active, p_webhook: webhook == null ? null : webhook } }); }
async function adminCarts() {
  if (ONLINE) return (await authRest("/rest/v1/carts?select=*&status=neq.vide&order=updated_at.desc&limit=300")) || [];
  return Object.values(readJSON("livraison.carts.v1", {})).filter(c => c.status !== "vide").sort((a, b) => String(b.updated_at).localeCompare(a.updated_at));
}
// 🎤 Dialogue Hoppy d'une course (patron) : ce que le client a dit à Hoppy avant de commander
async function adminIaDialog(orderId) {
  if (!ONLINE) return [];
  return (await authRest("/rest/v1/rpc/admin_ia_dialog", { method: "POST", body: { p_order: orderId } })) || [];
}
async function cartMark(device, changes) {
  if (ONLINE) return authRest("/rest/v1/carts?device=eq." + encodeURIComponent(device), { method: "PATCH", body: changes, prefer: "return=minimal" });
  const all = readJSON("livraison.carts.v1", {});
  if (all[device]) Object.assign(all[device], changes);
  writeJSON("livraison.carts.v1", all);
}
async function appPromos() {
  if (ONLINE) return (await rest("/rest/v1/rpc/app_promos_live", { method: "POST", body: {} })) || [];
  return localPromos().filter(p => p.active).sort((a, b) => a.position - b.position);
}
async function adminPromos() {
  if (ONLINE) return (await authRest("/rest/v1/app_promos?select=*&order=position.asc,created_at.asc")) || [];
  return localPromos().sort((a, b) => a.position - b.position);
}
async function promoSave(p) {
  const row = { title: p.title, image_fr: p.image_fr, image_he: p.image_he || null, cta: p.cta || null, active: !!p.active, position: Number(p.position) || 0 };
  if (ONLINE) return p.id ? authRest("/rest/v1/app_promos?id=eq." + encodeURIComponent(p.id), { method: "PATCH", body: row, prefer: "return=minimal" })
    : authRest("/rest/v1/app_promos", { method: "POST", body: row, prefer: "return=minimal" });
  const list = localPromos(), x = p.id && list.find(y => y.id === p.id);
  if (x) Object.assign(x, row); else list.push(Object.assign({ id: "p" + Date.now() }, row));
  writeJSON("livraison.promos.v1", list);
}
async function promoDelete(id) {
  if (ONLINE) return authRest("/rest/v1/app_promos?id=eq." + encodeURIComponent(id), { method: "DELETE", prefer: "return=minimal" });
  writeJSON("livraison.promos.v1", localPromos().filter(p => p.id !== id));
}

async function updateShop(id, changes) {
  if (ONLINE) return authRest("/rest/v1/shops?id=eq." + encodeURIComponent(id), { method: "PATCH", body: changes, prefer: "return=minimal" });
  const list = localShops();
  const s = list.find(x => x.id === id);
  if (s) Object.assign(s, changes);
  writeJSON(LS.shops, list);
}

// Livreur : ses commerces, les courses qui lui rapportent un bonus, le classement du mois
async function myReferrals() {
  if (ONLINE) {
    const [shops, orders, board] = await Promise.all([
      authRest("/rest/v1/rpc/my_shops", { method: "POST", body: {} }),
      authRest("/rest/v1/rpc/my_referral_orders", { method: "POST", body: {} }),
      authRest("/rest/v1/rpc/referral_leaderboard", { method: "POST", body: {} })
    ]);
    const plans = await myPlanShares().catch(() => []);
    return { shops: shops || [], orders: orders || [], board: board || [], plans: plans || [] };
  }
  const id = myId();
  const month = new Date().toISOString().slice(0, 7);
  const shops = localShops();
  const orders = localOrders();
  const board = localCouriers().filter(c => c.role === "coursier" && c.status === "actif").map(c => ({
    name: String(c.name || "").split(" ")[0], me: c.id === id,
    shops: shops.filter(s => s.referrer_id === c.id && s.status !== "suspendu").length,
    deliveries: orders.filter(o => o.referrer_id === c.id && o.status === "livree" && String(o.pickup_at).slice(0, 7) === month).length
  })).filter(x => x.shops > 0 || x.me).sort((a, b) => (b.shops - a.shops) || (b.deliveries - a.deliveries)).slice(0, 10);
  return {
    shops: shops.filter(s => s.referrer_id === id).reverse().map(s => ({ id: s.id, code: s.code, name: s.name, kind: s.kind, city: s.city, status: s.status, created_at: s.created_at })),
    orders: orders.filter(o => o.referrer_id === id).map(o => ({ id: o.id, shop_id: o.shop_id, pickup_at: o.pickup_at, status: o.status, referral_bonus: o.referral_bonus, referral_status: o.referral_status, mine: o.courier_id === id })),
    board, plans: await myPlanShares()
  };
}

// --- Demandes de devis (tournée quotidienne, carnet…) --------------------------------------
async function createRequest(r) {
  r = Object.assign({ status: "nouvelle", device_id: deviceId() }, r);
  if (ONLINE) return rest("/rest/v1/requests", { method: "POST", body: r, prefer: "return=minimal" });
  const list = readJSON(LS.requests, []);
  list.push(Object.assign({ id: uuid(), created_at: new Date().toISOString() }, r));
  writeJSON(LS.requests, list);
}
async function listRequests() {
  if (ONLINE) return authRest("/rest/v1/requests?select=*&order=created_at.desc&limit=200");
  return readJSON(LS.requests, []).slice().reverse();
}
async function updateRequest(id, changes) {
  if (ONLINE) return authRest("/rest/v1/requests?id=eq." + encodeURIComponent(id), { method: "PATCH", body: changes, prefer: "return=minimal" });
  const list = readJSON(LS.requests, []);
  const r = list.find(x => x.id === id);
  if (r) Object.assign(r, changes);
  writeJSON(LS.requests, list);
}

// --- Messagerie dans l'application ----------------------------------------------------------
// Fils : "o:<course>" (client + livreur + patron), "u:<appareil>" (service client),
//        "c:<livreur>" (livreur ↔ patron), "s:<commerce>" (commerce ↔ patron)
const chatLocal = () => readJSON(LS.chat, []);
function chatLocalAdd(m) {
  const list = chatLocal();
  list.push(Object.assign({ id: uuid(), created_at: new Date().toISOString() }, m));
  // Démo : on garde les 400 derniers messages (photos comprises) pour ne pas remplir le téléphone
  writeJSON(LS.chat, list.slice(-400));
  return true;
}
const byDate = list => list.slice().sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
const clean = s => (s && String(s).trim()) || null;

// Client : conversation de sa course (jeton secret)
async function chatOrder(token) {
  if (ONLINE) return rest("/rest/v1/rpc/chat_order", { method: "POST", body: { p_token: token } });
  const o = localOrders().find(x => x.token === token);
  return o ? byDate(chatLocal().filter(m => m.thread === "o:" + o.id)) : [];
}
// La réponse de Hoppy (service client) : l'appli la lance tout de suite elle-même, sans attendre l'appel de la base
async function chatAiNow(key) {
  try { const id = await rest("/rest/v1/rpc/chat_ai_job", { method: "POST", body: { p_key: key } }); if (id) await rest("/functions/v1/hop-ia", { method: "POST", body: { id } }).catch(() => null); }
  catch (e) { /* la base l'appelle de toute façon */ }
}
async function chatOrderSend(token, body, image) {
  if (ONLINE) { const r = await rest("/rest/v1/rpc/chat_order_send", { method: "POST", body: { p_token: token, p_body: body || null, p_image: image || null } }); chatAiNow(token); return r; }
  const o = localOrders().find(x => x.token === token);
  return !!o && chatLocalAdd({ thread: "o:" + o.id, author: "client", author_name: o.contact_name, body: clean(body), image: image || null });
}
// Client : service client (identifiant de cet appareil)
async function chatSupport() {
  if (ONLINE) return rest("/rest/v1/rpc/chat_support", { method: "POST", body: { p_device: deviceId() } });
  return byDate(chatLocal().filter(m => m.thread === "u:" + deviceId()));
}
async function chatSupportSend(name, body, image) {
  if (ONLINE) { const r = await rest("/rest/v1/rpc/chat_support_send", { method: "POST", body: { p_device: deviceId(), p_name: name || null, p_body: body || null, p_image: image || null } }); chatAiNow(deviceId()); return r; }
  return chatLocalAdd({ thread: "u:" + deviceId(), author: "client", author_name: clean(name), body: clean(body), image: image || null });
}
// Commerce : sa conversation avec le patron (clé secrète)
async function chatShop(token) {
  if (ONLINE) return rest("/rest/v1/rpc/chat_shop", { method: "POST", body: { p_token: token } });
  const s = localShops().find(x => x.token === token);
  return s ? byDate(chatLocal().filter(m => m.thread === "s:" + s.id)) : [];
}
async function chatShopSend(token, body, image) {
  if (ONLINE) return rest("/rest/v1/rpc/chat_shop_send", { method: "POST", body: { p_token: token, p_body: body || null, p_image: image || null } });
  const s = localShops().find(x => x.token === token);
  return !!s && chatLocalAdd({ thread: "s:" + s.id, author: "shop", author_name: s.name, body: clean(body), image: image || null });
}
// Patron et livreurs (connectés) : lire un fil, écrire, et la liste des derniers messages
async function chatThread(thread) {
  if (ONLINE) return authRest("/rest/v1/chat_messages?select=*&order=created_at.asc&limit=300&thread=eq." + encodeURIComponent(thread));
  return byDate(chatLocal().filter(m => m.thread === thread));
}
// Message du patron à tous les clients des p_days derniers jours (conversation « service client »)
async function broadcastClients(body, days) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_broadcast_clients", { method: "POST", body: { p_body: body, p_days: days } });
  const since = Date.now() - days * 86400000;
  const devices = [...new Set(localOrders().filter(o => o.device_id && new Date(o.created_at) > since).map(o => o.device_id))];
  devices.forEach(d => chatLocalAdd({ thread: "u:" + d, author: "admin", author_name: "HOP!", body: clean(body) }));
  return devices.length;
}
// --- Colis à récupérer : documents du client (avis/SMS, carte d'identité, procuration, rendez-vous) ----------
function docsNeeded(place) { return place === "poste" ? ["avis", "identite", "procuration", "rdv"] : place === "locker" ? ["avis"] : place === "autre" ? [] : ["avis", "identite"]; }
// Les documents d'une course (même règle que la base : order_docs_needed)
function docsFor(o) {
  return o.service === "retrait" ? docsNeeded(o.place_kind) : o.service === "achat" && o.rx ? ["identite", "ordonnance"]
    : o.service === "colis" && o.post_send ? ["rdv", "etiquette"] : [];
}
async function addOrderDoc(token, kind, photo) {
  if (ONLINE) return rest("/rest/v1/rpc/order_doc_add", { method: "POST", body: { p_token: token, p_kind: kind, p_photo: photo } });
  const all = localOrders(), o = all.find(x => x.token === token);
  if (!o || !o.docs_status || o.status !== "nouvelle" || o.docs_status === "ok" || !docsFor(o).includes(kind)) return false;
  const docs = readJSON(LS.docs, {});
  (docs[o.id] = docs[o.id] || []).push({ kind, photo, created_at: new Date().toISOString() });
  writeJSON(LS.docs, docs);
  if (o.docs_status === "refuse") {
    o.docs_status = "a_verifier";
    saveLocalOrders(all);
    chatLocalAdd({ thread: "o:" + o.id, author: "client", author_name: o.contact_name, body: "📄 Document ajouté · מסמך נוסף", image: null });
  }
  return true;
}
async function orderDocsSent(token) {
  if (ONLINE) return (await rest("/rest/v1/rpc/order_docs_sent", { method: "POST", body: { p_token: token } })) || [];
  const o = localOrders().find(x => x.token === token);
  return o ? [...new Set((readJSON(LS.docs, {})[o.id] || []).map(d => d.kind))] : [];
}
// Les photos : le patron, et le livreur de la course (vérifié par la base en ligne)
async function orderDocs(orderId) {
  if (ONLINE) return (await authRest("/rest/v1/rpc/order_docs", { method: "POST", body: { p_order: orderId } })) || [];
  return readJSON(LS.docs, {})[orderId] || [];
}
async function docsVerdict(orderId, ok, note) {
  if (ONLINE) return authRest("/rest/v1/rpc/admin_docs_verdict", { method: "POST", body: { p_order: orderId, p_ok: ok, p_note: note || null } });
  const all = localOrders(), o = all.find(x => x.id === orderId && x.docs_status && x.status === "nouvelle");
  if (!o) return false;
  Object.assign(o, { docs_status: ok ? "ok" : "refuse", docs_note: ok ? null : String(note || "").trim().slice(0, 300) || null });
  saveLocalOrders(all);
  chatLocalAdd({ thread: "o:" + o.id, author: "admin", author_name: "HOP!", image: null, body: ok
    ? "✅ Documents vérifiés : nous envoyons un livreur. · המסמכים אושרו: אנחנו שולחים שליח."
    : `📄 Il manque : ${o.docs_note || "…"} — ajoutez-le depuis le suivi de votre course. · חסר מסמך: הוסיפו אותו מדף המעקב.` });
  return true;
}

async function chatSend(thread, author, authorName, body, image) {
  const m = { thread, author, author_name: authorName || null, body: clean(body), image: image || null };
  if (ONLINE) return authRest("/rest/v1/chat_messages", { method: "POST", body: m, prefer: "return=minimal" });
  return chatLocalAdd(m);
}
// Derniers messages visibles (sans les photos, plus léger) : boîte de réception, badges
async function chatRecent() {
  const since = new Date(Date.now() - 30 * 86400000).toISOString();
  if (ONLINE) return authRest("/rest/v1/chat_messages?select=id,created_at,thread,author,author_name,body,ai&order=created_at.desc&limit=1000&created_at=gte." + encodeURIComponent(since));
  const id = myId();
  const me = localCouriers().find(c => c.id === id);
  const mine = me && me.role !== "admin" ? new Set(["c:" + id, ...localOrders().filter(o => o.courier_id === id).map(o => "o:" + o.id)]) : null;
  return chatLocal().filter(m => m.created_at >= since && (!mine || mine.has(m.thread)))
    .map(m => Object.assign({}, m, { image: undefined, has_image: !!m.image })).reverse();
}

// --- Messages du patron aux livreurs ------------------------------------------------------
async function sendMessage(body, kind, toCourier) {
  const m = { body, kind: kind || "info", to_courier: toCourier || null };
  if (ONLINE) return authRest("/rest/v1/messages", { method: "POST", body: m, prefer: "return=minimal" });
  const list = readJSON(LS.messages, []);
  list.push(Object.assign({ id: uuid(), created_at: new Date().toISOString() }, m));
  writeJSON(LS.messages, list.slice(-100));
}

// Messages des dernières 48 h (patron : tous ; livreur : ceux pour lui ou pour tous)
async function listMessages() {
  const since = new Date(Date.now() - 48 * 3600000).toISOString();
  if (ONLINE) {
    const [messages, replies] = await Promise.all([
      authRest("/rest/v1/messages?select=*&order=created_at.desc&created_at=gte." + encodeURIComponent(since)),
      authRest("/rest/v1/message_replies?select=*&created_at=gte." + encodeURIComponent(since))
    ]);
    return { messages: messages || [], replies: replies || [] };
  }
  const id = myId();
  const admin = id === DEMO_ADMIN_ID;
  const messages = readJSON(LS.messages, []).filter(m => m.created_at >= since && (admin || !m.to_courier || m.to_courier === id)).reverse();
  const replies = readJSON(LS.replies, []).filter(r => admin || r.courier_id === id);
  return { messages, replies };
}

async function replyMessage(messageId, answer) {
  if (ONLINE) {
    return authRest("/rest/v1/message_replies?on_conflict=message_id,courier_id", { method: "POST",
      body: { message_id: messageId, courier_id: myId(), answer }, prefer: "resolution=merge-duplicates,return=minimal" });
  }
  const list = readJSON(LS.replies, []).filter(r => !(r.message_id === messageId && r.courier_id === myId()));
  list.push({ message_id: messageId, courier_id: myId(), answer, created_at: new Date().toISOString() });
  writeJSON(LS.replies, list);
}

// Démo de l'espace commerce : le commerce, son catalogue et quelques commandes d'exemple (une nouvelle, une en préparation)
async function sandboxSeed(kind, reset) {
  if (!SANDBOX) return null;
  const token = "demo-" + kind;
  if (!reset && localShops().some(x => x.token === token)) return token;
  const data = (await fetch("demo-shops.json?v=2").then(r => r.json()))[kind];
  const now = Date.now(), iso = ms => new Date(now + ms).toISOString();
  const shop = Object.assign({ id: uuid(), token, status: "actif", city: "netanya", address: "כיכר העצמאות", lat: 32.329, lon: 34.8565,
    phone: CONFIG.bitPhone, lang: "fr", plan_until: "2099-12-31", demo: true, client_pays: true, logo: null, cover: null, created_at: iso(-30 * 86400000) }, data.shop);
  writeJSON(LS.shops, localShops().filter(x => x.token !== token).concat([shop]));
  const all = readJSON(LS.catalog, {});
  all[shop.id] = { categories: data.categories, products: data.products };
  writeJSON(LS.catalog, all);
  const p = data.products, line = (x, qty) => ({ id: x.id, name: x.name, price: x.price, qty });
  const order = (ref, mins, extra, items) => Object.assign({ id: uuid(), ref, token: uuid(), shop_id: shop.id, shop_name: shop.name, shop_order: null, service: "repas",
    created_at: iso(-mins * 60000), pickup_at: iso(-mins * 60000 + 900000), urgency: "asap", price: 25, payment_status: "a_payer", payment_method: "bit",
    from_city: "netanya", to_city: "netanya", pickup_address: shop.address, dropoff_address: "הרצל 12", contact_name: "David Levi", dropoff_contact: "David Levi",
    items, items_total: items.reduce((s, i) => s + i.price * i.qty, 0), shop_share: 0, direct_pay: true, paid_to: "livreur" }, extra);
  saveLocalOrders(localOrders().filter(o => o.shop_id !== shop.id && !String(o.ref).startsWith("D-")).concat([
    order("D-1042", 2, { status: "nouvelle", shop_status: "attente" }, [line(p[0], 2), line(p[3], 1)]),
    order("D-1041", 9, { status: "confirmee", shop_status: "acceptee", shop_ref: "427", prep_minutes: 15, ready_at: iso(6 * 60000), courier_name: "Yossi Cohen" }, [line(p[1], 1), line(p[6], 2)]),
    order("D-1040", 95, { status: "livree", shop_status: "prete", shop_ref: "426", courier_name: "Avi Mizrahi" }, [line(p[2], 1)])
  ]));
  return token;
}
function sandboxReset() { Object.keys(localStorage).filter(k => k.startsWith("sandbox.")).forEach(k => localStorage.removeItem(k)); }

window.Store = {
  sandbox: SANDBOX, sandboxSeed, sandboxReset,
  ONLINE, STATUSES, LIVE, LS,
  getSettings, saveSettings, adminShopProductSet, adminShopBoss, amBoss,
  welcomeUsed, phoneIsShop, addrSearch, addrNear, deviceId,
  adminGoodsLink, adminGoodsPay, adminGoodsChoice,
  createOrder, myOrders, isHopShop, hopPlace, itemsPlaces, hopCredit, hopJoin, hopJoinWhy, hopBags, buyState, buyDone, buyTotals, courierBuyCheck, cancelMyOrder, trackOrder, orderAddable, orderAddItems, orderAddonInfo, courierWaitAnnounce, clientWaitAnswer, waitFeeFor, freeMinOf, waitAnnPreview, waitAccepted, waitPending, adminWaitFix, courierCashOk, adminUnblock, clientAccount, clientRegister, clientAuto, clientSetPassword, clientLogin, clientRefresh, clientSave, clientLogout, adminClients, adminClientReset, getProfile, saveProfile, getAddresses, saveAddress, deleteAddress, updateAddress, fixAddressBrands,
  useSpace, session, login, logout, resetPassword, setPassword, me, signupCourier, adoptLinkSession, completeCourier, sessionEmail,
  listOrders, updateOrder, assignOrder, assignAnswer, acceptOrder, acceptBundle, pairOk, onWay, kmBetween, answerEta, courierEtaSet, etaChoice, courierAction, courierGoodsTicket, courierGoodsRefund, courierIssue, zoneDemand, ping,
  setOnline, declineOrder, listDeclines, myAcceptance, demandForecast, commissionFor,
  todayHours, placesSearch, placesMap, knownPlaces, knownPlaceAdd, knownPlaceKind, knownPlaceDelete, couriersNearby, rateOrder, rateShop, rateShopTags, shopReviews, tipOrder, setPayment, clientPaid, payMissing, myRefunds, refundDone, refundAnswer, pushSubscribe, clientPushSubscribe, cartPushSubscribe, clientPhotoWanted, courierPaidHow, planExtend, listPlanSales, myPlanShares, settleTips, settlePlanShares,
  appPromos, adminPromos, adminApiKeys, adminApiOrders, adminApiKeyCreate, adminApiKeyUpdate, promoSave, promoDelete, cartSave, adminCarts, adminIaDialog, cartMark,
  balanceOf, courseValue, courierGain, shopsDirectory, sendTopcase, courierTopcase, sendCourierDoc, courierDocs, waitFee, shopOrderAction, planActive,
  listCouriers, updateCourier, settleOrders, settleReferrals,
  shopsTop3, myBalance, myCredit, declareTopup, courierIdChecked, adminCredits, adminAccounts, adminAnalytics, adminFunnel, adminSearches, staffVisitorMark, rayonsLive, rayonsCached, adminRayonSave, adminConfirmEmail, shopEnrich, adminShopEnrich, decideTopup, addTopup, courseDue, orderReceipt, topupReceipt, myStatement, shopSignup, shopByCode, shopsShowcase, homePromos, homePromosCached, promosAll, promosAllCached, rlFind, priceCompare, listCompare, vicFind, lahavFind, chainFind, yohananofFind, osheradFind, tivtaamFind, universeFind, shufersalFind, productsSearch, productsSearchShops, iaVoice, iaAssist, iaPhoto, iaEcoute, placeSuggest, adminPlacesAsked, adminPlaceAskedDone, iaVoiceRun, iaVoiceResult, searchSynonyms, shopVitrine, saveShopBrand, shopPageSave, setShopPayMode, shopOrderPay, shopClients, shopStats, shopBroadcast, shopFicheSave, shopTextsHeSave, clientGoodsPaid, shopGoodsPay, shopCashReceived, shopCollectSet, courierCashMark, clientInfo, clientInfoSet, orderWelcomeSent, shopPaySave, shopNoticeSend, clientNotices, clientNoticeSeen, verifyKnownPlace, setShopClientPays, shopDashboard, shopCatalog, shopCatalogMine, saveCategory, deleteCategory, saveProduct, setProductAvailable, deleteProduct, orderProducts, myShopTokens, rememberShopToken, forgetShopToken, myShops, shopTokenFor, listShops, updateShop, myReferrals,
  sellCarnet, carnetReceipt, listCarnetSales,
  docsNeeded, docsFor, addOrderDoc, courierHandoff,
  claimOrder, penaltyAdd, creditRemove, courierActionForce, penaltyCancel, claimClose, listPenalties, myPenalties, settlePenalties, orderDocsSent, orderDocs, docsVerdict,
  chatOrder, chatOrderSend, chatSupport, chatSupportSend, chatShop, chatShopSend, chatThread, chatSend, broadcastClients, chatRecent,
  sendMessage, listMessages, replyMessage, createRequest, listRequests, updateRequest
};

})();
