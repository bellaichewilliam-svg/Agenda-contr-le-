// HOP! : service worker minimal, sans cache (le site se met à jour normalement).
// Il sert uniquement aux notifications : « En service » qui reste affichée, et alertes de course.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));

// Notifications déjà vues (touchées ou balayées) : gardées en mémoire (Cache Storage, survit à l'arrêt du worker)
// pour que les renvois suivants de la même alerte ne resonnent plus et ne ressurgissent plus en haut de l'écran
const SEEN = "hop-seen-v1";
// (clé = l'alerte + son titre : « Course annulée » ou « HOP! vous a donné une course » restent de vraies nouvelles alertes)
const seenKey = (tag, title) => new Request(self.registration.scope + "__seen/" + encodeURIComponent(tag + "|" + (title || "")));
const markSeen = (tag, title) => tag && tag !== "hop-duty" ? caches.open(SEEN).then(c => c.put(seenKey(tag, title), new Response(String(Date.now())))).catch(() => {}) : Promise.resolve();
const isSeen = (tag, title) => !tag ? Promise.resolve(false) : caches.open(SEEN).then(c => c.match(seenKey(tag, title))).then(r => !!r).catch(() => false);
// Nettoyage : on oublie les alertes vues depuis plus de 2 jours
const purgeSeen = () => caches.open(SEEN).then(c => c.keys().then(ks => Promise.all(ks.map(k => c.match(k).then(r => r && r.text()).then(v => { if (Date.now() - Number(v || 0) > 2 * 86400000) return c.delete(k); })))) ).catch(() => {});
// …et on le dit au serveur (adresse fournie dans la notification) : il arrête de renvoyer cette sonnerie à ce téléphone
const ackSeen = n => {
  const a = n.data && n.data.ack, tag = n.tag || "";
  if (!a || !a.u || !a.k || !/^o-/.test(tag)) return Promise.resolve();
  return self.registration.pushManager.getSubscription().then(sub => sub && fetch(a.u, { method: "POST", keepalive: true,
    headers: { "Content-Type": "application/json", apikey: a.k, Authorization: "Bearer " + a.k },
    body: JSON.stringify({ p_endpoint: sub.endpoint, p_tag: tag }) })).catch(() => {});
};
self.addEventListener("notificationclose", e => { e.waitUntil(Promise.all([markSeen(e.notification.tag || "", e.notification.title), ackSeen(e.notification)])); });

// Quelle appli HOP! : patron, livreur, commerce ou client (d'après l'adresse de la page)
const appOf = u => { const p = String(u || "").split("?")[0].split("#")[0];
  return /\/patron\/|\/admin\.html$/.test(p) ? "patron" : /\/livreur\/|\/coursier\.html$/.test(p) ? "livreur" : /\/commerce/.test(p) ? "commerce" : "client"; };

// Notification « push » envoyée par HOP! (nouvelle commande, message) : affichée même appli fermée
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { body: e.data ? e.data.text() : "" }; }
  // Nouvelle course (« o-… ») : elle reste affichée, vibre longtemps et resonne à chaque renvoi (toutes les 5 s)
  const course = /^o-/.test(d.tag || "");
  // Passé hors ligne par HOP! (appli en veille) : la notification « 🟢 En service » n'a plus lieu d'être
  const off = /^⏸️/.test(d.title || "") ? self.registration.getNotifications({ tag: "hop-duty" }).then(l => l.forEach(n => n.close())).catch(() => {}) : null;
  // L'appli ouverte (même en arrière-plan) se met à jour tout de suite : paiement, annulation, nouvelle course…
  self.clients.matchAll({ type: "window", includeUncontrolled: true })
    .then(list => list.forEach(c => c.postMessage({ hop: "refresh", tag: d.tag || "" }))).catch(() => {});
  // Déjà vue (touchée / balayée) ou appli ouverte à l'écran (elle sonne elle-même) : plus de renvoi qui ressurgit.
  // Seulement le panneau patron ou l'appli livreur de CE téléphone (celle qui a reçu la notification) : le 15/11, le patron
  // passait une commande sur la page client, la notification de la course est restée muette et rien n'a sonné.
  const mine = appOf(self.registration.scope), rootScope = new URL(self.registration.scope).pathname === "/";
  const visible = self.clients.matchAll({ type: "window", includeUncontrolled: true })
    .then(list => list.some(c => c.visibilityState === "visible" && c.focused !== false
      && /^(patron|livreur)$/.test(appOf(c.url)) && (rootScope || appOf(c.url) === mine))).catch(() => false);
  // Accusé de réception au serveur (15/11) : on sait que la notification est bien arrivée sur ce téléphone
  const got = d.ack && d.ack.u && d.ack.k ? self.registration.pushManager.getSubscription().then(sub => sub && fetch(String(d.ack.u).replace(/push_seen_mark$/, "push_got_mark"), {
    method: "POST", keepalive: true, headers: { "Content-Type": "application/json", apikey: d.ack.k, Authorization: "Bearer " + d.ack.k },
    body: JSON.stringify({ p_endpoint: sub.endpoint, p_tag: d.tag || "" }) })).catch(() => {}) : null;
  e.waitUntil(Promise.all([off, isSeen(d.tag || "", d.title || "HOP!"), visible, purgeSeen(), got]).then(([, seen, vis]) => {
    if (vis && d.tag && /^(o|boss|ring)-/.test(d.tag)) return self.registration.getNotifications({ tag: d.tag }).then(l => { if (l.length) return; return show(true); });
    return show(seen);
  }));
  function show(quiet) {
    return self.registration.showNotification(d.title || "HOP!", {
      body: d.body || "", tag: d.tag || undefined, image: d.image || undefined, renotify: !!d.tag && !quiet, icon: "icon-192.png", badge: "badge-96.png",
      requireInteraction: course && !quiet, silent: !!quiet, actions: Array.isArray(d.actions) ? d.actions.slice(0, 2) : [],
      vibrate: quiet ? [] : course ? [900, 300, 900, 300, 900, 300, 900] : [250, 120, 250], data: { url: d.url || self.registration.scope, ack: d.ack || null }
    });
  }
});

// Toucher une notification : revenir sur la page HOP! déjà ouverte (Waze reste en arrière-plan)
self.addEventListener("notificationclick", e => {
  let url = (e.notification.data && e.notification.data.url) || self.registration.scope;
  // La page ouvre directement ce dont parle la notification (« m-… » : la conversation, « o-… » / « pay-… » : la course)
  const tag = e.notification.tag || "";
  if (/^(m|o|pay|refund|late)-/.test(tag) && !/[?&]tag=/.test(url)) url += (url.includes("?") ? "&" : "?") + "tag=" + encodeURIComponent(tag);
  // Bouton de la notification du patron (« Je la prends », « Donner à un livreur ») : la page ouvre la course
  if (e.action) url += (url.includes("?") ? "&" : "?") + "do=" + encodeURIComponent(e.action);
  if (e.notification.tag !== "hop-duty") { e.notification.close(); e.waitUntil(Promise.all([markSeen(tag, e.notification.title), ackSeen(e.notification)])); }
  // Ouvrir la BONNE appli (04/12, le patron arrivait sur l'accueil client ou sur rien) :
  // - on cherche une fenêtre de la même appli (patron, livreur, commerce, client), même si elle est ouverte en « admin.html » ;
  // - jamais « la première fenêtre HOP! venue » ;
  // - panneau patron : la page est rechargée sur la course / la conversation (sûr d'arriver au bon endroit) ;
  // - sinon (ou si ça échoue) : nouvelle fenêtre sur l'adresse exacte.
  const abs = new URL(url, self.registration.scope).href, want = appOf(abs);
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    const same = list.filter(c => appOf(c.url) === want);
    const open = same.find(c => c.visibilityState === "visible") || same[0];
    if (!open) return self.clients.openWindow(abs);
    const mineCtl = open.url.startsWith(self.registration.scope);
    const viaMsg = () => { open.postMessage({ hop: "open", url: abs }); return open.focus(); };
    if (want === "patron" && mineCtl && open.navigate)
      return open.focus().catch(() => {}).then(() => open.navigate(abs)).then(c => c || viaMsg()).catch(() => viaMsg().catch(() => self.clients.openWindow(abs)));
    return viaMsg().catch(() => self.clients.openWindow(abs));
  }));
});
