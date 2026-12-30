-- (patron, 30/12) Boutiques HOP! : une commande faite seulement d'une liste écrite est aussi « le livreur fait les courses ».
-- Une ligne écrite = 1 article (« 6 œufs » = 1), à cocher par le livreur ; prix 0 = « prix au ticket ».
create or replace function public.orders_zzz_hop_buy() returns trigger language plpgsql security definer set search_path to 'public' as $function$
declare units int; places int; list jsonb; ex int; ecrite boolean := false;
begin
  new.buy_check := null; new.taken_at := null;
  if new.shop_id is not null and public.hop_shop(new.shop_id) and coalesce(trim(new.shop_order), '') <> ''
     and (new.items is null or jsonb_typeof(new.items) <> 'array' or jsonb_array_length(new.items) = 0) then
    select jsonb_agg(jsonb_build_object('id', 'l' || n, 'qty', 1, 'name', left(l, 120), 'price', 0) order by n) into list
      from (select row_number() over (order by ord) n, l from (
              select ord, btrim(regexp_replace(x, '^\s*(💬|[-•*])\s*', '')) l from regexp_split_to_table(new.shop_order, E'\n+') with ordinality as t(x, ord)) a
             where l <> '' and l !~ '(prendre aussi|לקנות גם)' and l !~ ':\s*$') b
     where n <= 24;
    if list is not null then new.items := list; new.items_total := 0; new.extra_units := null; ecrite := true; end if;
    list := null;
  end if;
  if new.shop_id is null or not public.hop_shop(new.shop_id) or new.items is null or jsonb_typeof(new.items) <> 'array'
     or jsonb_array_length(new.items) = 0 then
    new.hop_buy := false; new.buy_places := null;
    return new;
  end if;
  select jsonb_agg(x || jsonb_build_object('photo', case when p.photo is null then null
                   else coalesce((select f.path from shop_photo_files f where f.h = md5(p.photo)), 'ph:' || p.id || ':' || left(md5(p.photo), 12)) end)
                   order by t.ord),
         sum(coalesce((x->>'qty')::int, 1)), sum(coalesce((x->>'qty')::int, 1) * case when ecrite then 2 else public.hop_place(x->>'name') end)
    into list, units, places
    from jsonb_array_elements(new.items) with ordinality as t(x, ord)
    left join shop_products p on p.id::text = x->>'id';
  -- Articles hors catalogue écrits par le client : comptés dans les articles et la place (2 places chacun)
  ex := greatest(0, least(coalesce(new.extra_units, 0), 24));
  new.extra_units := nullif(ex, 0);
  units := coalesce(units, 0) + ex;
  places := coalesce(places, 0) + 2 * ex;
  new.items := coalesce(list, new.items);
  new.hop_buy := true;
  new.service := 'achat';
  new.shop_status := null; new.prep_minutes := null; new.ready_at := null; new.shop_share := 0;
  new.fits_topcase := true;
  new.purchase_min := (select nullif(purchase_min, 0) from settings where id = 1);
  new.goods_prepay := true; new.goods_after := new.payment_method = 'bit'; new.goods_self_pay := false;
  new.goods_budget := coalesce(new.items_total, 0);
  new.goods_choice := null; new.goods_pay := null;
  new.buy_places := least(greatest(coalesce(places, 1), 1), 200);
  new.hop_share := coalesce(new.hop_share, 0) + greatest(0, least(coalesce(units, 0), 24) - 6);
  if new.payment_method = 'cash' then
    new.cash_shop_after := false;
    new.cash_need := coalesce(new.cash_change, 0);
  end if;
  return new;
end;
$function$;
