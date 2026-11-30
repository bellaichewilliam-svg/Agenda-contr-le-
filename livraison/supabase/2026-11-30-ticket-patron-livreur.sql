-- (patron, 30/11 : « je n'avais même pas l'option pour faire la photo et l'envoyer au client »)
-- 1. Le patron peut toujours clore une course d'achat sans ticket (orders_goods_livree inchangée : « not public.is_admin() »).
-- 2. Ticket du magasin AVANT le paiement Bit quand le livreur avance les articles (goods_after), et pour le patron :
--    dans public.courier_goods_ticket, la ligne
--      if not cash and o.payment_status <> 'paye' then raise exception 'not_paid'; end if;
--    devient
--      if not cash and o.payment_status <> 'paye' and not coalesce(o.goods_after, false) and not public.is_admin() then raise exception 'not_paid'; end if;
--    (appliqué par remplacement de cette seule ligne dans la fonction en place, le reste est identique)
do $$
declare d text := pg_get_functiondef('public.courier_goods_ticket(uuid,numeric,text)'::regprocedure);
  old text := 'if not cash and o.payment_status <> ''paye'' then raise exception ''not_paid''; end if;';
  new text := 'if not cash and o.payment_status <> ''paye'' and not coalesce(o.goods_after, false) and not public.is_admin() then raise exception ''not_paid''; end if;';
begin
  if position(old in d) > 0 then execute replace(d, old, new); end if;
end $$;
