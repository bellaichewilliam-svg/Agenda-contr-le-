// fid-cal : agenda de la carte fidélité <-> Google Agenda (sans connexion OAuth).
//   GET  /fid-cal/feed/<cal_token>.ics    -> les réservations faites sur la carte (le commerçant s'y abonne dans Google Agenda)
//   POST {action:"sync", token:<jeton pro>} -> relit l'agenda Google de CE commerçant (adresse secrète iCal) -> heures occupées
//   POST {action:"syncall"} + en-tête x-fid-cron -> relit tous les agendas (tâche toutes les 15 min)
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.4";
const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-fid-cron", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...CORS, "Content-Type": "application/json" } });

// heure locale d'un fuseau -> instant UTC
function zoned(y: number, mo: number, d: number, h: number, mi: number, s: number, tz: string) {
  const guess = Date.UTC(y, mo - 1, d, h, mi, s);
  const f = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" });
  const p = Object.fromEntries(f.formatToParts(new Date(guess)).map(x => [x.type, x.value]));
  const asTz = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return new Date(guess - (asTz - guess));
}
function parseDT(prop: string, val: string): { t: Date; allDay: boolean } | null {
  const tz = (/TZID=([^;:]+)/.exec(prop) || [])[1] || "Asia/Jerusalem";
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(val.trim());
  if (!m) return null;
  const [y, mo, d] = [+m[1], +m[2], +m[3]];
  if (!m[4]) return { t: zoned(y, mo, d, 0, 0, 0, tz), allDay: true };
  if (m[7]) return { t: new Date(Date.UTC(y, mo - 1, d, +m[4], +m[5], +m[6])), allDay: false };
  return { t: zoned(y, mo, d, +m[4], +m[5], +m[6], tz), allDay: false };
}
const DAYS = ["SU", "MO", "TU", "WE", "TH", "FR", "SA"];
function parseIcs(text: string, from: Date, to: Date) {
  const lines = text.replace(/\r\n[ \t]/g, "").replace(/\n[ \t]/g, "").split(/\r?\n/);
  const out: { start: string; end: string; uid: string; title: string }[] = [];
  let ev: Record<string, { p: string; v: string }[]> | null = null;
  for (const ln of lines) {
    if (ln === "BEGIN:VEVENT") { ev = {}; continue; }
    if (ln === "END:VEVENT" && ev) {
      const g = (k: string) => (ev![k] || [])[0];
      const st = g("DTSTART"), en = g("DTEND");
      const status = (g("STATUS") || { v: "" }).v, transp = (g("TRANSP") || { v: "" }).v;
      if (st && status !== "CANCELLED" && transp !== "TRANSPARENT") {
        const a = parseDT(st.p, st.v), b = en ? parseDT(en.p, en.v) : null;
        if (a) {
          const dur = (b ? b.t.getTime() : a.t.getTime() + (a.allDay ? 864e5 : 36e5)) - a.t.getTime();
          const ex = new Set((ev["EXDATE"] || []).flatMap(x => x.v.split(",").map(v => { const r = parseDT(x.p, v); return r ? r.t.getTime() : 0; })));
          const uid = (g("UID") || { v: "" }).v, title = (g("SUMMARY") || { v: "" }).v;
          const push = (t: number) => { if (!ex.has(t) && t + dur > from.getTime() && t < to.getTime()) out.push({ start: new Date(t).toISOString(), end: new Date(t + dur).toISOString(), uid, title }); };
          const rr = g("RRULE");
          if (!rr) push(a.t.getTime());
          else {   // répétitions simples : DAILY / WEEKLY (+BYDAY) / MONTHLY, INTERVAL, COUNT, UNTIL
            const R = Object.fromEntries(rr.v.split(";").map(x => x.split("=")));
            const freq = R.FREQ, iv = +(R.INTERVAL || 1), count = R.COUNT ? +R.COUNT : 1e9, until = R.UNTIL ? (parseDT("", R.UNTIL) || { t: to }).t.getTime() : Infinity;
            const byday = R.BYDAY ? R.BYDAY.split(",").map((d: string) => DAYS.indexOf(d.slice(-2))) : null;
            let n = 0;
            for (let k = 0; k < 2000 && n < count; k++) {
              const base = new Date(a.t.getTime());
              if (freq === "DAILY") base.setUTCDate(base.getUTCDate() + k * iv);
              else if (freq === "WEEKLY") base.setUTCDate(base.getUTCDate() + k * 7 * iv);
              else if (freq === "MONTHLY") base.setUTCMonth(base.getUTCMonth() + k * iv);
              else break;
              if (base.getTime() > Math.min(until, to.getTime())) break;
              const cands = freq === "WEEKLY" && byday ? byday.map((d: number) => { const c = new Date(base); c.setUTCDate(c.getUTCDate() + ((d - base.getUTCDay() + 7) % 7)); return c; }) : [base];
              for (const c of cands) { if (c.getTime() < a.t.getTime() || c.getTime() > until || n >= count) continue; n++; push(c.getTime()); }
            }
          }
        }
      }
      ev = null; continue;
    }
    if (!ev) continue;
    const i = ln.indexOf(":"); if (i < 0) continue;
    const head = ln.slice(0, i), name = head.split(";")[0], v = ln.slice(i + 1);
    (ev[name] = ev[name] || []).push({ p: head, v: v.replace(/\\,/g, ",").replace(/\\n/g, " ") });
  }
  return out.slice(0, 3000);
}
async function syncShop(id: string, ics: string) {
  const r = await fetch(ics, { headers: { "User-Agent": "carte-fidelite-calendar" } });
  if (!r.ok) throw new Error("ics_" + r.status);
  const from = new Date(Date.now() - 864e5), to = new Date(Date.now() + 120 * 864e5);
  const evs = parseIcs(await r.text(), from, to);
  const { data, error } = await db.rpc("fid_cal_store", { p_shop: id, p_events: evs });
  if (error) throw new Error(error.message);
  return data;
}
const esc = (s: string) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\n/g, "\\n");
const icsDate = (d: string) => new Date(d).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  const url = new URL(req.url), path = url.pathname.replace(/^.*\/fid-cal\/?/, "").split("/").filter(Boolean);
  try {
    if (req.method === "GET" && path[0] === "feed" && path[1]) {
      const tok = path[1].replace(/\.ics$/, "");
      if (!/^[0-9a-f-]{36}$/i.test(tok)) return new Response("not found", { status: 404 });
      const { data } = await db.rpc("fid_cal_feed", { p_cal: tok });
      if (!data) return new Response("not found", { status: 404 });
      const now = icsDate(new Date().toISOString());
      const body = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Carte fidelite//Agenda//FR", "CALSCALE:GREGORIAN", "METHOD:PUBLISH", "X-WR-CALNAME:" + esc(data.name + " · réservations"), "X-WR-TIMEZONE:Asia/Jerusalem",
        ...(data.events || []).flatMap((e: any) => ["BEGIN:VEVENT", "UID:" + e.id + "@carte-fidelite", "DTSTAMP:" + now, "DTSTART:" + icsDate(e.start), "DTEND:" + icsDate(e.end),
          "SUMMARY:" + esc((e.kind === "table" ? "Table · " + e.party + " pers. · " : (e.service ? e.service + " · " : "")) + (e.name || "") + (e.staff ? " (" + e.staff + ")" : "")),
          "DESCRIPTION:" + esc([e.phone ? "Tél. " + e.phone : "", e.note || ""].filter(Boolean).join(" — ")), "END:VEVENT"]), "END:VCALENDAR"].join("\r\n");
      return new Response(body, { headers: { ...CORS, "Content-Type": "text/calendar; charset=utf-8", "Cache-Control": "no-cache" } });
    }
    const b = await req.json().catch(() => ({}));
    if (b.action === "sync") {
      if (!/^[0-9a-f-]{36}$/i.test(b.token || "")) return json({ error: "bad_request" }, 400);
      const { data: g } = await db.rpc("fid_pro_gcal", { p_token: b.token });
      if (!g || !g.ics) return json({ error: "no_calendar" }, 400);
      const { data: s } = await db.from("fid_shops").select("id").eq("token", b.token).single();
      return json({ events: await syncShop(s!.id, g.ics) });
    }
    if (b.action === "syncall") {
      const { data: key } = await db.rpc("fid_vault", { p_name: "fid_cron_key" });
      if (!key || req.headers.get("x-fid-cron") !== key) return json({ error: "forbidden" }, 403);
      const { data: shops } = await db.rpc("fid_cal_shops");
      const res: Record<string, unknown> = {};
      for (const s of shops || []) { try { res[s.id] = await syncShop(s.id, s.ics); } catch (e) { res[s.id] = String((e as Error).message); } }
      return json(res);
    }
    return json({ error: "unknown_action" }, 400);
  } catch (e) { return json({ error: "server_error", detail: String((e as Error).message).slice(0, 200) }, 500); }
});
