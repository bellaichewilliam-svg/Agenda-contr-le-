-- Recherches des clients (patron, 02/12) : le mot cherché est gardé (kind find = trouvé, find_none = rien trouvé),
-- sans e-mail ni numéro (4 chiffres ou plus → #). Le patron voit la liste dans 📊 Visites.
create or replace function public.site_track(p jsonb)
 returns void language plpgsql security definer set search_path to 'public'
as $function$
declare s text := left(coalesce(p->>'session', ''), 40); k text := p->>'kind'; det text;
begin
  if length(s) < 8 or length(coalesce(p->>'visitor', '')) < 8 or k is null or k !~ '^[a-z][a-z0-9_]{1,29}$' then return; end if;
  if (select count(*) from site_all where session = s and created_at > now() - interval '1 hour') >= 200 then return; end if;
  if k in ('view', 'order_start', 'order_sent', 'shop_view') then
    insert into site_events (visitor, session, kind, page, source, medium, campaign, first_source, ref_host, device, lang, app, shop_code, order_ref, amount)
    values (left(p->>'visitor', 40), s, k, left(p->>'page', 40), left(lower(p->>'source'), 60), left(lower(p->>'medium'), 40), left(p->>'campaign', 60),
            left(lower(p->>'first_source'), 60), left(lower(p->>'ref_host'), 80), left(p->>'device', 12), left(p->>'lang', 4),
            coalesce((p->>'app')::boolean, false), left(upper(p->>'shop_code'), 30), left(p->>'order_ref', 30),
            case when (p->>'amount') ~ '^[0-9]+(\.[0-9]+)?$' then least((p->>'amount')::numeric, 100000) end);
  else
    det := coalesce(nullif(p->>'q', ''), nullif(p->>'f', ''), nullif(p->>'n', ''), nullif(p->>'stars', ''), nullif(p->>'kind2', ''));
    det := btrim(regexp_replace(regexp_replace(coalesce(det, ''), '\S+@\S+', '', 'g'), '\d{4,}', '#', 'g'));
    insert into site_steps (visitor, session, kind, page, source, medium, campaign, first_source, ref_host, device, lang, app, shop_code, order_ref, amount)
    values (left(p->>'visitor', 40), s, k,
            left(case when k in ('find', 'find_none') then lower(det) else coalesce(nullif(p->>'page', ''), nullif(det, '')) end, 40),
            left(lower(p->>'source'), 60), left(lower(p->>'medium'), 40), left(p->>'campaign', 60),
            left(lower(p->>'first_source'), 60), left(lower(p->>'ref_host'), 80), left(p->>'device', 12), left(p->>'lang', 4),
            coalesce((p->>'app')::boolean, false), left(upper(coalesce(p->>'shop_code', p->>'code')), 30), null, null);
  end if;
end;
$function$;

-- Panneau patron : les mots les plus cherchés, et ceux qui n'ont rien donné
create or replace function public.admin_searches(p_days int default 7)
 returns jsonb language plpgsql security definer set search_path to 'public'
as $function$
declare since timestamptz;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  since := now() - make_interval(days => least(greatest(coalesce(p_days, 7), 1), 90));
  return jsonb_build_object(
    'top', coalesce((select jsonb_agg(x order by x.n desc, x.q) from (
      select page q, count(*) n, count(distinct session) sessions, bool_and(kind = 'find_none') none
      from site_steps where kind in ('find', 'find_none') and created_at >= since and coalesce(page, '') <> ''
      group by page order by count(*) desc, page limit 30) x), '[]'::jsonb),
    'none', coalesce((select jsonb_agg(x order by x.n desc, x.q) from (
      select page q, count(*) n, max(created_at) last_at
      from site_steps where kind = 'find_none' and created_at >= since and coalesce(page, '') <> ''
      group by page order by count(*) desc, page limit 30) x), '[]'::jsonb),
    'total', (select count(*) from site_steps where kind in ('find', 'find_none') and created_at >= since));
end;
$function$;
revoke all on function public.admin_searches(int) from public, anon;
grant execute on function public.admin_searches(int) to authenticated;
