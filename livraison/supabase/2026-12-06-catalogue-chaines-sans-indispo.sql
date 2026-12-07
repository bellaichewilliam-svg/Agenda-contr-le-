-- 06/12 : Universe n'affichait que 34 promos (Shufersal : 0). Le catalogue envoyait aussi les ~600 articles
-- indisponibles (promos finies) : il frôlait 140 Ko, et l'import du soir cachait alors des promos valides
-- pour rester sous la limite. Pour les magasins tenus par le robot (promos de chaîne), on n'envoie plus
-- que les articles disponibles.
create or replace function public.shop_catalog(p_code text)
 returns json language sql stable security definer set search_path to 'public'
as $function$
  select jsonb_build_object(
    'categories', coalesce((select jsonb_agg(jsonb_build_object('id', case when h.hop then left(c.id::text, 8) else c.id::text end, 'name', c.name) order by c.position, c.created_at)
                              from shop_categories c where c.shop_id = s.id), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(jsonb_strip_nulls(jsonb_build_object('id', p.id,
                              'category_id', case when h.hop then left(p.category_id::text, 8) else p.category_id::text end, 'name', p.name,
                              'description', p.description, 'price', p.price,
                              'photo', case when ext_photo_ok(p.photo_url)
                                              then regexp_replace(p.photo_url, '^https://d226b0iufwcjmj\.cloudfront\.net/gs1-products/1540/medium/', '@')
                                            when p.photo_h is null then null
                                            else coalesce((select f.path from shop_photo_files f where f.h = p.photo_h),
                                                          'ph:' || p.id || ':' || left(p.photo_h, 12)) end,
                              'available', p.available))
                              order by p.position, p.created_at)
                            from shop_products p where p.shop_id = s.id and (p.available or not h.chain)), '[]'::jsonb))::json
    from shops s
    cross join lateral (select s.code in ('HOPCARREFOUR', 'HOPBOOOM', 'HOPPANZER', 'HOPVICTORY', 'HOPMAXSTOCK') as hop,
                               s.code in ('HOPUNIVERSE', 'HOPSHUFERSAL', 'HOPYOHANANOF', 'HOPTIVTAAM', 'HOPOSHERAD') as chain) h
   where s.code = upper(trim(p_code)) and s.status in ('actif', 'en_attente') and s.plan_until >= current_date;
$function$;
