-- 31/12 (accord du patron) : une commande sans réponse ne se tait plus quand on balaie la notification.
-- 30/12 : les 3 téléphones l'avaient vue en 20 min, puis plus rien ; réponse au client 4 h 37 après.
-- « 🔴 Un client attend depuis 10 min » (le titre change : le téléphone resonne) : toutes les 5 min pendant 1 h,
-- puis tous les quarts d'heure jusqu'à 4 h, de 8 h à 23 h 30. S'arrête dès que la course est prise, donnée ou refusée.
create or replace function public.boss_unanswered()
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare o record; n int := 0; m int; h time := (now() at time zone 'Asia/Jerusalem')::time; en_ligne int; cfg push_config;
begin
  if h < time '08:00' or h > time '23:30' then return 0; end if;
  select * into cfg from push_config where id = 1;
  if cfg.function_url is null or cfg.hook_key is null or cfg.function_url !~ 'hop-push/?$' then return 0; end if;
  select count(*) into en_ligne from couriers where online and status = 'actif' and role <> 'admin' and position_at > now() - interval '3 hours';
  for o in select id, depuis from (
              select id, now() - greatest(public.offer_base(orders), coalesce(released_at, '-infinity')) as depuis
                from orders
               where status = 'nouvelle' and courier_id is null and not is_test
                 and (shop_status is null or shop_status in ('acceptee', 'prete'))
                 and created_at > now() - interval '3 days') x
            where depuis >= interval '4 minutes' and depuis < interval '4 hours'
              and (depuis < interval '1 hour' or extract(minute from now())::int % 15 < 5)
  loop
    m := floor(extract(epoch from o.depuis) / 60);
    perform net.http_post(url := regexp_replace(cfg.function_url, 'hop-push/?$', 'hop-attente'),
      body := jsonb_build_object('order_id', o.id, 'en_ligne', en_ligne,
        'depuis', case when m < 60 then m || ' min' else (m / 60) || ' h ' || lpad((m % 60)::text, 2, '0') end),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-hop-key', cfg.hook_key));
    n := n + 1;
  end loop;
  return n;
end;
$function$;
revoke all on function public.boss_unanswered() from public, anon, authenticated;
-- Même passage que les retards (toutes les 5 min)
create or replace function public.cron_every_5min()
 returns void language plpgsql security definer set search_path to 'public'
as $function$
begin
  begin perform public.late_orders_alert(); exception when others then raise warning 'late_orders_alert: %', sqlerrm; end;
  begin perform public.boss_unanswered(); exception when others then raise warning 'boss_unanswered: %', sqlerrm; end;
  begin perform public.carts_push_check(); exception when others then raise warning 'carts_push_check: %', sqlerrm; end;
end $function$;
