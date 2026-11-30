-- (patron, 30/11 : « ça n'a pas demandé le ticket », course C261130-9WJF livrée par le patron lui-même)
-- Avant : le patron pouvait toujours clore une course d'achat sans ticket (pour clore à la main celle d'un livreur).
-- Maintenant : quand le patron livre lui-même, le ticket du magasin (photo + montant) est obligatoire comme pour tout livreur ;
-- il peut toujours clore à la main la course d'un AUTRE livreur.
create or replace function public.orders_goods_livree() returns trigger
language plpgsql security definer set search_path to 'public' as $function$
begin
  if new.status = 'livree' and old.status is distinct from 'livree' and new.goods_prepay
     and (not public.is_admin() or coalesce(auth.uid() = new.courier_id, false)) then
    if new.goods_spent is null then raise exception 'ticket_required'; end if;
    if new.goods_refund_status in ('a_rendre', 'a_completer') then raise exception 'goods_refund_pending'; end if;
  end if;
  return new;
end;
$function$;
