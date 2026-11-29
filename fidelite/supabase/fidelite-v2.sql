-- Carte fidélité v2 (28/11/2026, demande du patron : parcours client « de A à Z » façon page de commerce) :
-- photo de couverture, phrase d'accroche, menu, Wi-Fi, réseaux, boîte à idées anonyme (avec photo), mini-jeu.
-- Migration non destructive : add column if not exists / create or replace / create table if not exists.

alter table public.fid_shops add column if not exists cover text;            -- photo de couverture (data:image/jpeg;base64), servie par fid_cover
alter table public.fid_shops add column if not exists tagline text;
alter table public.fid_shops add column if not exists tagline_he text;
alter table public.fid_shops add column if not exists wifi_ssid text;
alter table public.fid_shops add column if not exists wifi_pass text;
alter table public.fid_shops add column if not exists menu jsonb;            -- [{cat, cat_he, items:[{n, n_he, p, d}]}], servi par fid_menu
alter table public.fid_shops add column if not exists youtube text;
alter table public.fid_shops add column if not exists tiktok text;
alter table public.fid_shops add column if not exists facebook text;
alter table public.fid_shops add column if not exists feedback_on boolean not null default true;
alter table public.fid_shops add column if not exists game_on boolean not null default true;

create table if not exists public.fid_feedback (
  id bigserial primary key,
  shop_id uuid not null references public.fid_shops(id),
  card_id uuid references public.fid_cards(id),
  body text not null, photo text, lang text,
  seen boolean not null default false,
  at timestamptz not null default now()
);
create index if not exists fid_feedback_shop on public.fid_feedback(shop_id, at desc);
alter table public.fid_feedback enable row level security;

-- Ce que le client voit du commerce (jamais le jeton, ni le téléphone du patron) : + couverture, accroche, Wi-Fi, menu (présence), réseaux
create or replace function public.fid_shop_json(s public.fid_shops) returns jsonb language sql stable as $$
  select jsonb_build_object('code', s.code, 'name', s.name, 'name_he', s.name_he, 'logo', s.logo is not null, 'logo_v', extract(epoch from s.updated_at)::bigint,
    'theme', s.theme, 'color', s.color, 'stamps_needed', s.stamps_needed, 'reward', s.reward, 'reward_he', s.reward_he,
    'welcome_stamps', s.welcome_stamps, 'referral_stamps', s.referral_stamps, 'birthday_gift', s.birthday_gift, 'birthday_gift_he', s.birthday_gift_he,
    'review_url', s.review_url, 'phone', s.phone, 'whatsapp', s.whatsapp, 'instagram', s.instagram, 'website', s.website, 'address', s.address,
    'has_location', s.lat is not null, 'active', s.active,
    'cover', s.cover is not null, 'tagline', s.tagline, 'tagline_he', s.tagline_he, 'wifi_ssid', s.wifi_ssid, 'wifi_pass', s.wifi_pass,
    'has_menu', coalesce(jsonb_array_length(s.menu), 0) > 0, 'youtube', s.youtube, 'tiktok', s.tiktok, 'facebook', s.facebook,
    'feedback_on', s.feedback_on, 'game_on', s.game_on)
$$;

create or replace function public.fid_cover(p_code text) returns text language sql stable security definer set search_path to 'public' as $$
  select cover from fid_shops where code = upper(trim(p_code)) and active
$$;
create or replace function public.fid_menu(p_code text) returns jsonb language sql stable security definer set search_path to 'public' as $$
  select coalesce(menu, '[]'::jsonb) from fid_shops where code = upper(trim(p_code)) and active
$$;

-- Réglages v2 : seules les clés envoyées sont modifiées (l'ancien formulaire ne les efface pas)
create or replace function public.fid_pro_save_v2(p_token uuid, p jsonb) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare s fid_shops; cv text := p->>'cover'; h text;
  clean text := '^@|^https?://(www\.)?(instagram|tiktok|facebook|youtube)\.com/|/$';
begin
  select * into s from fid_shops where token = p_token;
  if not found then return false; end if;
  if cv is not null and cv <> '' and cv !~ '^data:image/(jpeg|png|webp);base64,' then raise exception 'bad_cover'; end if;
  if length(coalesce(cv, '')) > 320000 then raise exception 'cover_big'; end if;
  if p ? 'menu' and (jsonb_typeof(p->'menu') <> 'array' or length((p->'menu')::text) > 60000) then raise exception 'bad_menu'; end if;
  update fid_shops set
    cover = case when p ? 'cover' then nullif(cv, '') else cover end,
    tagline = case when p ? 'tagline' then left(nullif(trim(p->>'tagline'), ''), 70) else tagline end,
    tagline_he = case when p ? 'tagline_he' then left(nullif(trim(p->>'tagline_he'), ''), 70) else tagline_he end,
    wifi_ssid = case when p ? 'wifi_ssid' then left(nullif(trim(p->>'wifi_ssid'), ''), 40) else wifi_ssid end,
    wifi_pass = case when p ? 'wifi_pass' then left(nullif(p->>'wifi_pass', ''), 63) else wifi_pass end,
    menu = case when p ? 'menu' then nullif(p->'menu', '[]'::jsonb) else menu end,
    youtube = case when p ? 'youtube' then left(nullif(regexp_replace(trim(coalesce(p->>'youtube', '')), clean, '', 'g'), ''), 60) else youtube end,
    tiktok = case when p ? 'tiktok' then left(nullif(regexp_replace(trim(coalesce(p->>'tiktok', '')), clean, '', 'g'), ''), 40) else tiktok end,
    facebook = case when p ? 'facebook' then left(nullif(regexp_replace(trim(coalesce(p->>'facebook', '')), clean, '', 'g'), ''), 60) else facebook end,
    feedback_on = coalesce((p->>'feedback_on')::boolean, feedback_on),
    game_on = coalesce((p->>'game_on')::boolean, game_on)
  where id = s.id;
  return true;
end $$;

-- Boîte à idées : anonyme pour le commerçant (on ne lui montre jamais qui a écrit), au plus 3 messages par carte et par jour
create or replace function public.fid_feedback_send(p_code text, p_body text, p_photo text default null, p_card uuid default null, p_lang text default 'fr') returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare s fid_shops; cid uuid; b text := left(nullif(trim(coalesce(p_body, '')), ''), 1000); n int;
begin
  select * into s from fid_shops where code = upper(trim(p_code)) and active;
  if not found or not s.feedback_on then raise exception 'unknown_shop'; end if;
  if b is null or length(b) < 3 then raise exception 'too_short'; end if;
  if p_photo is not null and p_photo <> '' and (p_photo !~ '^data:image/(jpeg|png|webp);base64,' or length(p_photo) > 300000) then raise exception 'bad_photo'; end if;
  select id into cid from fid_cards where token = p_card and shop_id = s.id;
  if cid is not null then
    select count(*) into n from fid_feedback where card_id = cid and at > now() - interval '1 day';
    if n >= 3 then raise exception 'too_many'; end if;
  end if;
  select count(*) into n from fid_feedback where shop_id = s.id and at > now() - interval '1 hour';
  if n >= 60 then raise exception 'too_many'; end if;
  insert into fid_feedback(shop_id, card_id, body, photo, lang) values (s.id, cid, b, nullif(p_photo, ''), case when p_lang = 'he' then 'he' else 'fr' end);
  return true;
end $$;

create or replace function public.fid_pro_feedback(p_token uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare s fid_shops; r jsonb;
begin
  select * into s from fid_shops where token = p_token;
  if not found then raise exception 'unknown_shop'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'body', f.body, 'photo', f.photo is not null, 'at', f.at, 'seen', f.seen, 'lang', f.lang) order by f.at desc), '[]'::jsonb)
    into r from (select * from fid_feedback where shop_id = s.id order by at desc limit 100) f;
  update fid_feedback set seen = true where shop_id = s.id and not seen;
  return r;
end $$;

create or replace function public.fid_pro_feedback_photo(p_token uuid, p_id bigint) returns text
language sql stable security definer set search_path to 'public' as $$
  select f.photo from fid_feedback f join fid_shops s on s.id = f.shop_id where s.token = p_token and f.id = p_id
$$;

-- Le commerçant voit les nouveaux messages et ses réglages v2
create or replace function public.fid_pro_extra(p_token uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select jsonb_build_object('menu', coalesce(s.menu, '[]'::jsonb), 'unseen', (select count(*) from fid_feedback f where f.shop_id = s.id and not f.seen))
  from fid_shops s where s.token = p_token
$$;

grant execute on function public.fid_cover(text), public.fid_menu(text), public.fid_pro_save_v2(uuid, jsonb),
  public.fid_feedback_send(text, text, text, uuid, text), public.fid_pro_feedback(uuid), public.fid_pro_feedback_photo(uuid, bigint), public.fid_pro_extra(uuid) to anon, authenticated;
