// Back-office du patron (carte fidélité, 29/11/2026) : tous les commerçants, leur formule et leurs options, leur statut,
// leurs paiements (Bit, PayBox, virement…) et la facture en un clic. Accès : admin.html?a=<clé> (clé dans le coffre Vault).
(() => {
const C = window.FCFG, root = document.getElementById("app");
const PLANS = { trial: ["Essai (1er mois offert)", 0], essentiel: ["Essentiel", 79], pro: ["Pro", 129], agenda: ["Agenda", 149], multi: ["Plusieurs boutiques", 199] };
const OPTS = { agenda: ["Agenda (en option)", 20], assistant: ["Assistant WhatsApp", 99] };   // assistant 99 ₪ / mois validé par le patron (29/11)
const STATUS = { trial: ["Essai", "var(--p-yellow)"], active: ["Actif", "var(--p-green)"], late: ["En retard", "var(--p-pink)"], stopped: ["Arrêté", "var(--soft)"] };
const METHODS = { bit: "Bit", paybox: "PayBox", virement: "Virement", especes: "Espèces", carte: "Carte", autre: "Autre" };
const VAT = 0;   // le patron est עוסק פטור (29/11) : pas de TVA, le prix affiché est le prix payé
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const today = () => new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
const addMonth = d => { const t = new Date(d + "T12:00:00Z"); t.setUTCMonth(t.getUTCMonth() + 1); return t.toISOString().slice(0, 10); };
const fmt = d => d ? new Date(d.length > 10 ? d : d + "T12:00:00Z").toLocaleDateString("fr-FR") : "—";
const money = n => (Math.round(n * 100) / 100).toLocaleString("fr-FR", { minimumFractionDigits: 0, maximumFractionDigits: 2 }) + " ₪";
const monthly = s => (PLANS[s.plan] ? PLANS[s.plan][1] : 0) + Object.keys(OPTS).filter(k => s.plan_options && s.plan_options[k] && !(k === "agenda" && ["agenda", "multi"].includes(s.plan))).reduce((a, k) => a + OPTS[k][1], 0);
async function rpc(fn, body) {
  const r = await fetch(C.sb + "/rest/v1/rpc/" + fn, { method: "POST", headers: { apikey: C.key, Authorization: "Bearer " + C.key, "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const t = await r.text(); if (!r.ok) { let m = t; try { m = JSON.parse(t).message || t; } catch (e) { /* brut */ } throw new Error(m); } return t ? JSON.parse(t) : null;
}
let key = new URLSearchParams(location.search).get("a"); try { if (key) localStorage.setItem("fc.admin", key); else key = localStorage.getItem("fc.admin"); } catch (e) { /* bloqué */ }
if (key) history.replaceState(null, "", "admin.html");
const S = { list: null, filter: "all", q: "", open: null };

function login(msg) {
  root.innerHTML = `<div class="top"><span class="brandmini"><i><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i><span>Back-office</span></span></div>
    <form class="box" id="login" style="max-width:420px;margin:60px auto"><div class="h2">Accès patron</div><p class="muted small">Collez votre clé d'accès (elle reste sur cet appareil).</p>
    <input class="in" name="k" type="password" autocomplete="off"><div class="err ${msg ? "" : "hidden"}">${esc(msg || "")}</div><button class="btn orange big" style="margin-top:12px">Entrer</button></form>`;
}
async function load() {
  try { S.list = await rpc("fid_admin_list", { p_key: key }); draw(); }
  catch (e) { try { localStorage.removeItem("fc.admin"); } catch (x) { /* bloqué */ } key = null; login(/forbidden/.test(e.message) ? "Clé incorrecte." : "Erreur de connexion."); }
}
function rowHtml(s) {
  const st = STATUS[s.billing_status] || STATUS.trial, open = S.open === s.id, m = monthly(s);
  const late = s.billing_status === "active" && s.paid_until && s.paid_until < today();
  return `<div class="box" style="padding:0;overflow:hidden">
    <button class="lrow" style="border:0;border-radius:0" data-open="${s.id}">
      <span class="lic" style="background:${esc(s.color)};color:#fff;font-weight:800">${esc((s.name || "?").charAt(0))}</span>
      <span class="grow"><b>${esc(s.name)}${s.demo ? ' <span class="muted small">(exemple)</span>' : ""}</b>
        <small>${esc(PLANS[s.plan] ? PLANS[s.plan][0] : s.plan)}${Object.keys(s.plan_options || {}).filter(k => s.plan_options[k]).map(k => " + " + (OPTS[k] ? OPTS[k][0] : k)).join("")} · ${m ? money(m) + " / mois" : "gratuit"} · ${s.cards} client(s)</small></span>
      <span style="font-size:12px;font-weight:700;padding:3px 10px;border-radius:999px;background:${late ? "var(--p-pink)" : st[1]};white-space:nowrap">${late ? "À relancer" : st[0]}</span></button>
    ${open ? detailHtml(s) : ""}</div>`;
}
function detailHtml(s) {
  const pr = monthly(s), sel = (name, obj, v) => `<select class="in" data-f="${name}">${Object.entries(obj).map(([k, x]) => `<option value="${k}"${k === v ? " selected" : ""}>${esc(Array.isArray(x) ? x[0] : x)}</option>`).join("")}</select>`;
  return `<div style="padding:4px 18px 18px;border-top:1px solid var(--line)">
    <div class="stats" style="margin:14px 0"><div class="stat"><b>${s.cards}</b><small>clients (${s.wallet} Wallet)</small></div><div class="stat"><b>${s.stamps_30}</b><small>tampons / 30 j</small></div>
      <div class="stat"><b>${s.bookings_30}</b><small>réservations / 30 j</small></div></div>
    <p class="small muted" style="margin:0 0 10px">Créé le ${fmt(s.created_at)} · tél. ${esc(s.owner_phone || "—")} · dernière activité ${fmt(s.last_activity)} ·
      <a href="pro.html?k=${esc(s.token)}" target="_blank" rel="noopener">ouvrir son espace</a> · <a href="carte.html?s=${esc(s.code)}" target="_blank" rel="noopener">sa page client</a></p>
    <form data-shop="${s.id}" class="adm">
      <div class="g2"><label class="f"><span>Formule</span>${sel("plan", PLANS, s.plan)}</label><label class="f"><span>Statut</span>${sel("billing_status", Object.fromEntries(Object.entries(STATUS).map(([k, v]) => [k, v[0]])), s.billing_status)}</label></div>
      <label class="f"><span>Options</span>${Object.entries(OPTS).map(([k, [n, p]]) => `<label class="row" style="gap:8px;margin:6px 0"><input type="checkbox" data-opt="${k}"${s.plan_options && s.plan_options[k] ? " checked" : ""} style="width:20px;height:20px;accent-color:#0F1F3D">${esc(n)} <span class="muted small">+${p} ₪ / mois</span></label>`).join("")}</label>
      <div class="g2"><label class="f"><span>Essai jusqu'au</span><input class="in" type="date" data-f="trial_until" value="${esc(s.trial_until || "")}"></label><label class="f"><span>Payé jusqu'au</span><input class="in" type="date" data-f="paid_until" value="${esc(s.paid_until || "")}"></label></div>
      <div class="g2"><label class="f"><span>Nom pour la facture</span><input class="in" data-f="billing_name" value="${esc(s.billing_name || s.name)}"></label><label class="f"><span>N° ע.מ / ח.פ</span><input class="in" data-f="billing_taxid" value="${esc(s.billing_taxid || "")}" dir="ltr"></label></div>
      <label class="f"><span>E-mail (envoi des factures)</span><input class="in" type="email" data-f="billing_email" value="${esc(s.billing_email || "")}" dir="ltr"></label>
      <label class="f"><span>Note</span><textarea class="in" data-f="admin_note" rows="2">${esc(s.admin_note || "")}</textarea></label>
      <div class="row" style="gap:10px;flex-wrap:wrap"><button class="btn orange" type="submit">Enregistrer</button><span class="muted small">Total : <b>${money(pr)}</b> / mois (עוסק פטור, sans TVA)</span></div>
    </form>
    <div class="h2" style="margin-top:22px">Paiements</div>
    <form data-pay="${s.id}" class="row" style="flex-wrap:wrap;gap:8px;margin:8px 0 14px">
      <input class="in" name="amount" type="number" step="0.01" value="${(pr * (1 + VAT)).toFixed(2)}" style="width:120px" title="Montant payé"><select class="in" name="method" style="width:130px">${Object.entries(METHODS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
      <input class="in" name="period_from" type="date" value="${esc(s.paid_until && s.paid_until > today() ? s.paid_until : today())}" style="width:160px"><input class="in" name="period_to" type="date" value="${esc(addMonth(s.paid_until && s.paid_until > today() ? s.paid_until : today()))}" style="width:160px">
      <button class="btn dark" type="submit">+ Enregistrer un paiement</button></form>
    ${(s.payments || []).length ? s.payments.map(p => `<div class="mem"><div class="grow"><b>${money(+p.amount)}</b> · ${esc(METHODS[p.method] || p.method)} <small>le ${fmt(p.paid_at)} · ${esc(PLANS[p.plan] ? PLANS[p.plan][0] : (p.plan || ""))} · du ${fmt(p.period_from)} au ${fmt(p.period_to)}</small></div>
      ${p.invoice_status === "sent" ? `<span class="muted small">Facture ${esc(p.invoice_number || "")}${p.invoice_url ? ` · <a href="${esc(p.invoice_url)}" target="_blank" rel="noopener">voir</a>` : ""}</span>`
        : `<button class="btn sm" data-inv="${p.id}" data-shop="${s.id}">Facture</button>`}</div>`).join("") : `<p class="muted small">Aucun paiement enregistré.</p>`}
  </div>`;
}
function draw() {
  const L = S.list || [], real = L.filter(s => !s.demo), q = S.q.toLowerCase();
  const mrr = real.filter(s => s.billing_status === "active").reduce((a, s) => a + monthly(s), 0);
  const cnt = k => real.filter(s => s.billing_status === k).length;
  const toChase = real.filter(s => s.billing_status === "late" || (s.billing_status === "active" && s.paid_until && s.paid_until < today()) || (s.billing_status === "trial" && s.trial_until < today()));
  const shown = L.filter(s => (S.filter === "all" || (S.filter === "chase" ? toChase.includes(s) : s.billing_status === S.filter)) && (!q || (s.name + " " + (s.owner_phone || "") + " " + s.code).toLowerCase().includes(q)));
  root.innerHTML = `<div class="top dark"><span class="brandmini"><i><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#0F1F3D" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></i><span>Back-office · Carte fidélité</span></span><button class="chip" data-logout>Se déconnecter</button></div>
    <div class="stats" style="grid-template-columns:repeat(4,1fr);margin:18px 0"><div class="stat"><b>${money(mrr)}</b><small>par mois (actifs)</small></div><div class="stat"><b>${cnt("active")}</b><small>actifs</small></div>
      <div class="stat"><b>${cnt("trial")}</b><small>en essai</small></div><div class="stat" style="background:var(--p-pink)"><b>${toChase.length}</b><small>à relancer</small></div></div>
    <div class="row" style="gap:10px;flex-wrap:wrap"><input class="in grow" id="q" placeholder="Chercher un commerce, un téléphone…" value="${esc(S.q)}" style="min-width:200px">
      <div class="chips" style="margin:0">${[["all", "Tous"], ["chase", "À relancer"], ["trial", "Essai"], ["active", "Actifs"], ["late", "En retard"], ["stopped", "Arrêtés"]].map(([k, n]) => `<button data-filter="${k}" style="${S.filter === k ? "background:#0F1F3D;color:#fff;border-color:#0F1F3D" : ""}">${n}</button>`).join("")}</div></div>
    <div style="margin-top:14px">${shown.map(rowHtml).join("") || `<p class="muted">Aucun commerce.</p>`}</div>`;
}
function invoiceText(s, p) {
  // עוסק פטור : on émet une קבלה (reçu), sans TVA
  return [`קבלה / Reçu — ${s.billing_name || s.name}${s.billing_taxid ? " (" + s.billing_taxid + ")" : ""}`, `Carte de fidélité Wallet — formule ${PLANS[p.plan] ? PLANS[p.plan][0] : p.plan || ""}`,
    `Période : du ${fmt(p.period_from)} au ${fmt(p.period_to)}`, `Montant : ${money(+p.amount)} · עוסק פטור, sans TVA (פטור ממע״מ)`,
    `Payé le ${fmt(p.paid_at)} par ${METHODS[p.method] || p.method}`].join("\n");
}
root.addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  if (b.dataset.logout != null) { try { localStorage.removeItem("fc.admin"); } catch (x) { /* bloqué */ } location.href = "admin.html"; return; }
  if (b.dataset.filter) { S.filter = b.dataset.filter; return draw(); }
  if (b.dataset.open) { S.open = S.open === b.dataset.open ? null : b.dataset.open; return draw(); }
  if (b.dataset.inv) {
    const s = S.list.find(x => x.id === b.dataset.shop), p = s.payments.find(x => x.id === b.dataset.inv), txt = invoiceText(s, p);
    try { await navigator.clipboard.writeText(txt); } catch (x) { /* rien */ }
    const num = prompt("Infos de facture copiées.\n\n" + txt + "\n\nAprès l'avoir émise dans votre logiciel de facturation, tapez son numéro pour la marquer comme envoyée :", "");
    if (num) { await rpc("fid_admin_invoice_mark", { p_key: key, p_payment: p.id, p_status: "sent", p_number: num, p_url: null }); load(); }
  }
});
root.addEventListener("input", e => { if (e.target.id === "q") { S.q = e.target.value; const pos = e.target.selectionStart; draw(); const q = document.getElementById("q"); q.focus(); q.setSelectionRange(pos, pos); } });
root.addEventListener("submit", async e => {
  e.preventDefault(); const f = e.target;
  if (f.id === "login") { key = f.k.value.trim(); try { localStorage.setItem("fc.admin", key); } catch (x) { /* bloqué */ } return load(); }
  if (f.dataset.shop) {
    const p = { plan_options: {} }; f.querySelectorAll("[data-f]").forEach(el => { p[el.dataset.f] = el.value; }); f.querySelectorAll("[data-opt]").forEach(el => { p.plan_options[el.dataset.opt] = el.checked; });
    await rpc("fid_admin_set", { p_key: key, p_shop: f.dataset.shop, p }); return load();
  }
  if (f.dataset.pay) {
    const s = S.list.find(x => x.id === f.dataset.pay);
    await rpc("fid_admin_payment", { p_key: key, p_shop: s.id, p: { amount: f.amount.value, method: f.method.value, plan: s.plan, period_from: f.period_from.value, period_to: f.period_to.value } }); return load();
  }
});
const st = document.createElement("style"); st.textContent = ".g2{display:grid;grid-template-columns:1fr 1fr;gap:0 12px}@media(max-width:520px){.g2{grid-template-columns:1fr}.stats{grid-template-columns:repeat(2,1fr)!important}}"; document.head.appendChild(st);
if (key) load(); else login();
})();
