// HOP! : « 🔴 Un client attend depuis 10 min » chez le patron, tant qu'une commande n'a pas de réponse.
// Appelée par la base (public.boss_unanswered, toutes les 5 min) avec la même clé x-hop-key que hop-push.
// Le titre change à chaque envoi : le téléphone resonne même si l'alerte d'avant a été balayée (voir sw.js, isSeen).
import webpush from "npm:web-push@3.6.7";
import { createClient } from "npm:@supabase/supabase-js@2.45.4";

const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const ACK = { u: Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/push_seen_mark", k: Deno.env.get("SUPABASE_ANON_KEY") || "" };

Deno.serve(async req => {
  const { data: cfg } = await db.from("push_config").select("*").eq("id", 1).single();
  if (!cfg || !cfg.hook_key || req.headers.get("x-hop-key") !== cfg.hook_key) return new Response("forbidden", { status: 403 });
  webpush.setVapidDetails(cfg.vapid_subject || "https://hop-livraison.vercel.app", cfg.vapid_public, cfg.vapid_private);
  const site = String(cfg.site_url || "https://hop-livraison.vercel.app/").replace(/\/?$/, "/");
  const ev = await req.json().catch(() => ({}));
  const { data: o } = await db.from("orders").select("id, ref, status, courier_id, price, pickup_address, dropoff_address").eq("id", ev.order_id).single();
  if (!o || o.status !== "nouvelle" || o.courier_id) return new Response(JSON.stringify({ sent: 0 }));
  const { data: boss } = await db.from("couriers").select("id").eq("role", "admin");
  const { data: subs } = await db.from("push_subs").select("endpoint, p256dh, auth").in("courier_id", (boss || []).map(c => c.id));
  const note = JSON.stringify({
    title: `🔴 Un client attend depuis ${ev.depuis}`,
    body: `${ev.en_ligne ? "" : "Aucun livreur en ligne\n"}${o.ref} · ${String(o.price).replace(".", ",")} ₪\n${o.pickup_address} → ${o.dropoff_address}\nTouchez pour la prendre, la donner ou répondre au client`,
    url: `${site}patron/?o=${o.id}`, tag: "o-" + o.id, ack: ACK,
    actions: [{ action: "take", title: "✅ Je la prends" }, { action: "give", title: "🛵 Donner à un livreur" }]
  });
  let sent = 0;
  await Promise.all((subs || []).map(async s => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, note, { TTL: 600, urgency: "high" });
      sent++;
    } catch (e) {
      const code = (e as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) await db.from("push_subs").delete().eq("endpoint", s.endpoint);
    }
  }));
  return new Response(JSON.stringify({ sent }), { headers: { "Content-Type": "application/json" } });
});
