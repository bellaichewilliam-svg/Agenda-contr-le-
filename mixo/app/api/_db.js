// Mixo : petite base des utilisateurs (Supabase). Le serveur seul écrit et lit,
// grâce à un mot de passe serveur (MIXO_DB_SECRET) vérifié par la base elle-même.
const URL_ = () => process.env.MIXO_SUPABASE_URL || '';
const KEY = () => process.env.MIXO_SUPABASE_ANON || '';
const DBSECRET = () => process.env.MIXO_DB_SECRET || '';
const ready = () => !!(URL_() && KEY() && DBSECRET());
async function rpc(fn, args) {
  const r = await fetch(URL_() + '/rest/v1/rpc/' + fn, {
    method: 'POST',
    headers: { apikey: KEY(), Authorization: 'Bearer ' + KEY(), 'Content-Type': 'application/json' },
    body: JSON.stringify(Object.assign({ p_secret: DBSECRET() }, args))
  });
  if (!r.ok) throw new Error('db ' + r.status + ' ' + (await r.text()).slice(0, 200));
  const t = await r.text(); return t ? JSON.parse(t) : null;
}
module.exports = { ready, rpc };
