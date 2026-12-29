-- 29/12 (accord du patron) : une commande que personne n'a prise continue de sonner chez le patron. Avant : 2 min de sonnerie
-- puis plus rien (27/12 : prise 57 min après). Maintenant : aussi 25 s toutes les 5 min pendant 1 heure.
create or replace function public.ring_boss_orders()
 returns integer language plpgsql security definer set search_path to 'public'
as $function$
declare o record; n int := 0;
begin
  for o in select id from (
              select id, boss_ring_at, now() - greatest(public.offer_base(orders), coalesce(released_at, '-infinity')) as depuis
                from orders
               where status = 'nouvelle' and courier_id is null
                 and (shop_status is null or shop_status in ('acceptee', 'prete'))
                 and now() >= public.offer_base(orders)) x
            where (depuis < interval '2 minutes'
                   or (depuis < interval '1 hour' and mod(extract(epoch from depuis)::int, 300) < 25))
              and (boss_ring_at is null or boss_ring_at < now() - interval '4 seconds')
  loop
    update orders set boss_ring_at = now() where id = o.id;
    perform public.push_call(jsonb_build_object('order_id', o.id, 'event', 'boss_ring'));
    n := n + 1;
  end loop;
  return n;
end;
$function$;
