-- 24/12 : Mahsanei Lahav et Panzer se sont retrouvées vides. (appliqué en ligne le 24/12)
--  · Lahav : le contrôle des photos du robot du matin (scripts/ramilevy_promos.py) prenait un site qui freine pour « photo absente »,
--    et l'import masque tout article sans photo. La base garde maintenant la liste des photos déjà vérifiées (photos_connues).
--  · Panzer : le site a renvoyé 0 article ; l'import masquait alors toute la boutique. Sous 40 articles, il ne touche plus à rien.
--  · shop_catalog : HOPLAHAV n'envoie plus ses articles indisponibles (comme les autres supermarchés).
create table if not exists public.photos_connues (code text primary key, vu_le timestamptz not null default now());
alter table public.photos_connues enable row level security;
revoke all on public.photos_connues from anon, authenticated;
create or replace function public.photos_connues_maj() returns integer language sql security definer set search_path to 'public' as $f$
  with x as (insert into photos_connues (code)
    select distinct (regexp_match(p.photo_url, '^https://img\.rami-levy\.co\.il/product/(\d+)/small\.jpg$'))[1]
      from shop_products p where p.available and p.photo_url ~ '^https://img\.rami-levy\.co\.il/product/\d+/small\.jpg$'
    on conflict (code) do nothing returning 1)
  select count(*)::int from x;
$f$;
revoke all on function public.photos_connues_maj() from public, anon, authenticated;
create or replace function public.photo_by_barcode(p_bc text) returns text language sql stable security definer set search_path to 'public' as $f$
  select coalesce(
    (select v.img from victory_all v where v.bc = p_bc and v.img is not null and ext_photo_ok(v.img) limit 1),
    (select p.photo_url from shop_products p join shops s on s.id = p.shop_id
      where s.code = 'HOPCARREFOUR' and p.photo_url like '%/gs1-products/1540/medium/' || p_bc || '-%' and ext_photo_ok(p.photo_url) limit 1),
    (select 'https://img.rami-levy.co.il/product/' || k.code || '/small.jpg' from photos_connues k where k.code = p_bc))
  where p_bc ~ '^\d{8,14}$';
$f$;
-- shop_catalog : 'HOPLAHAV' ajouté à la liste « chain » ; panzer_import : retour « too_few » si n < 40, avant de masquer quoi que ce soit.
-- Tâche : cron 'hop-photos-connues' (20:05 UTC, avant les imports du soir) = select public.photos_connues_maj();
-- Premier remplissage : livraison/data/photos-connues.json.
