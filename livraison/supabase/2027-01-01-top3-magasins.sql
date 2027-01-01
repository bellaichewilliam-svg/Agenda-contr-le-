-- 01/01/2027 (accord du patron) : 3 produits avec photo et prix sous chaque magasin de la liste « Magasins ».
-- Lecture seule ; photos par lien (jamais p.photo) ; ni lot, ni tabac, ni alcool.
create or replace function public.shops_top3()
 returns json language sql stable security definer set search_path to 'public'
as $function$
  with kw(o, re) as (values (1, 'coca|sprite|fanta|schweppes'), (2, 'nutella|kinder|oreo|milka|lindor'), (3, 'barilla|spaghetti'),
                            (4, '(^|· )(pains?|pita|halla)( |$)'), (5, 'pampers|huggies|papier toilette'), (6, 'bamba|pringles|doritos|chips'),
                            (7, 'colgate|sano|ariel|fairy'), (8, 'nescaf|jacobs|wissotzky')),
  kr(o, re) as (values (1, '^croissant'), (2, 'sandwich|quiche'), (3, '(^|· )(gâteau|tarte)')),
  p as (
    select s.code, p.id, p.name, p.price, p.category_id, c.position cp, p.position pp, p.created_at,
           case when ext_photo_ok(p.photo_url) then p.photo_url
                else coalesce((select f.path from shop_photo_files f where f.h = p.photo_h), 'ph:' || p.id || ':' || left(p.photo_h, 12)) end ph,
           case when s.code = 'HOPROLADIN' then (select min(o) from kr where lower(p.name) ~ kr.re)
                when s.code ~ '^HOP' and s.code not in ('HOPLALINE', 'HOPPANZER', 'HOPJUS', 'HOPMAXSTOCK') then (select min(o) from kw where lower(p.name) ~ kw.re) end k
      from shops s join shop_products p on p.shop_id = s.id left join shop_categories c on c.id = p.category_id
     where s.status = 'actif' and not s.demo and (s.plan_until >= current_date or s.showcase) and not coalesce(s.paused, false)
       and p.available and p.price > 0 and (ext_photo_ok(p.photo_url) or p.photo_h is not null)
       and p.name ~ '[a-zA-Z]{3}' and p.name ~ '[א-ת]'
       -- pas de lot (le prix serait celui du lot), ni tabac, ni alcool, ni article de fête passée
       and coalesce(p.description, '') !~ '^\d+ pour ' and p.name !~ '\d+ ?ב-? ?\d+' and p.name !~* '(^|· )lot '
       and (p.name || coalesce(c.name, '')) !~* 'cigar|tabac|סיגר|טבק|vodka|whisk|arak|bi[èe]re|בירה|bacardi|breezer|vin |wine|alcool|hanou|חנוכה|coffret'
  ), g as (select *, row_number() over (partition by code, coalesce('k' || k, 'c' || coalesce(category_id::text, '')) order by pp, created_at) rc from p),
  r as (select *, row_number() over (partition by code order by rc, k nulls last, cp nulls last, pp) n from g)
  select coalesce(json_object_agg(code, l), '{}'::json) from (
    select code, json_agg(json_build_object('id', id, 'name', name, 'price', price, 'ph', ph) order by n) l from r where n <= 3 group by code having count(*) = 3) x;
$function$;
grant execute on function public.shops_top3() to anon, authenticated;
