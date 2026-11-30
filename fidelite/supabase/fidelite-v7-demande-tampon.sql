-- Carte fidélité v7 (30/11/2026) : « Demander mon tampon » avec validation du commerçant (demande du patron).
-- Le client scanne le QR du comptoir -> demande ; le commerçant voit « Demandes en attente » et accepte / refuse.
-- Anti-triche : une demande en attente à la fois, max N tampons acceptés par jour (réglable), 6 demandes / jour max,
-- une demande sans réponse expire au bout de 10 minutes. Option à activer par le commerçant (self_stamp).
alter table public.fid_shops add column if not exists self_stamp boolean not null default false;
alter table public.fid_shops add column if not exists self_stamp_daily int not null default 1;

create table if not exists public.fid_stamp_requests (
  id bigserial primary key,
  shop_id uuid not null references public.fid_shops(id),
  card_id uuid not null references public.fid_cards(id),
  status text not null default 'pending',   -- pending | ok | refused | expired
  created_at timestamptz not null default now(), decided_at timestamptz
);
create index if not exists fid_stamp_requests_shop on public.fid_stamp_requests(shop_id, status, created_at desc);
create index if not exists fid_stamp_requests_card on public.fid_stamp_requests(card_id, created_at desc);
alter table public.fid_stamp_requests enable row level security;

create or replace function public.fid_shop_json(s fid_shops) returns jsonb language sql stable as $$
  select jsonb_build_object('code', s.code, 'name', s.name, 'name_he', s.name_he, 'logo', s.logo is not null, 'logo_v', extract(epoch from s.updated_at)::bigint,
    'theme', s.theme, 'color', s.color, 'stamps_needed', s.stamps_needed, 'reward', s.reward, 'reward_he', s.reward_he,
    'welcome_stamps', s.welcome_stamps, 'referral_stamps', s.referral_stamps, 'birthday_gift', s.birthday_gift, 'birthday_gift_he', s.birthday_gift_he,
    'review_url', s.review_url, 'phone', s.phone, 'whatsapp', s.whatsapp, 'instagram', s.instagram, 'website', s.website, 'address', s.address,
    'has_location', s.lat is not null, 'active', s.active,
    'cover', s.cover is not null, 'tagline', s.tagline, 'tagline_he', s.tagline_he, 'wifi_ssid', s.wifi_ssid, 'wifi_pass', s.wifi_pass,
    'has_menu', coalesce(jsonb_array_length(s.menu), 0) > 0, 'youtube', s.youtube, 'tiktok', s.tiktok, 'facebook', s.facebook,
    'feedback_on', s.feedback_on, 'game_on', s.game_on, 'booking_kind', case when fid_has_agenda(s) then s.booking_kind else 'none' end,
    'self_stamp', s.self_stamp, 'self_stamp_daily', s.self_stamp_daily)
$$;

-- les demandes restées sans réponse 10 minutes passent « expirées »
create or replace function public.fid_req_expire(p_shop uuid) returns void language sql security definer set search_path to 'public' as $$
  update fid_stamp_requests set status = 'expired', decided_at = now()
  where shop_id = p_shop and status = 'pending' and created_at < now() - interval '10 minutes'
$$;

-- Client : demander un tampon
create or replace function public.fid_request_stamp(p_card uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare c fid_cards; s fid_shops; r fid_stamp_requests; day0 timestamptz := (date_trunc('day', now() at time zone 'Asia/Jerusalem') at time zone 'Asia/Jerusalem');
begin
  select * into c from fid_cards where token = p_card;
  if not found then raise exception 'unknown_card'; end if;
  select * into s from fid_shops where id = c.shop_id;
  if not s.self_stamp then raise exception 'self_off'; end if;
  perform fid_req_expire(s.id);
  select * into r from fid_stamp_requests where card_id = c.id and status = 'pending' order by id desc limit 1;
  if found then return jsonb_build_object('id', r.id, 'status', r.status); end if;
  if (select count(*) from fid_stamp_requests where card_id = c.id and status = 'ok' and decided_at >= day0) >= greatest(1, s.self_stamp_daily) then raise exception 'self_daily'; end if;
  if (select count(*) from fid_stamp_requests where card_id = c.id and created_at >= day0) >= 6 then raise exception 'self_daily'; end if;
  insert into fid_stamp_requests (shop_id, card_id) values (s.id, c.id) returning * into r;
  return jsonb_build_object('id', r.id, 'status', r.status);
end $$;

-- Client : où en est ma demande ?
create or replace function public.fid_request_status(p_card uuid, p_id bigint) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare c fid_cards; r fid_stamp_requests;
begin
  select * into c from fid_cards where token = p_card;
  if not found then raise exception 'unknown_card'; end if;
  perform fid_req_expire(c.shop_id);
  select * into r from fid_stamp_requests where id = p_id and card_id = c.id;
  if not found then raise exception 'unknown_request'; end if;
  return jsonb_build_object('id', r.id, 'status', r.status, 'card', fid_card_json(c));
end $$;

-- Client : annuler sa demande
create or replace function public.fid_request_cancel(p_card uuid, p_id bigint) returns void
language sql security definer set search_path to 'public' as $$
  update fid_stamp_requests r set status = 'expired', decided_at = now()
  from fid_cards c where c.token = p_card and r.card_id = c.id and r.id = p_id and r.status = 'pending'
$$;

-- Commerçant : demandes en attente
create or replace function public.fid_pro_requests(p_token uuid) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare s fid_shops;
begin
  select * into s from fid_shops where token = p_token;
  if not found then raise exception 'unknown_shop'; end if;
  perform fid_req_expire(s.id);
  return coalesce((select jsonb_agg(jsonb_build_object('id', r.id, 'at', r.created_at, 'token', c.token, 'name', c.name, 'phone', c.phone,
      'stamps', c.stamps, 'rewards_ready', c.rewards_ready) order by r.id)
    from fid_stamp_requests r join fid_cards c on c.id = r.card_id where r.shop_id = s.id and r.status = 'pending'), '[]'::jsonb);
end $$;

-- Commerçant : accepter (ajoute le tampon) ou refuser
create or replace function public.fid_pro_request_decide(p_token uuid, p_id bigint, p_ok boolean) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare s fid_shops; r fid_stamp_requests; c fid_cards; before_rw int;
begin
  select * into s from fid_shops where token = p_token;
  if not found then raise exception 'unknown_shop'; end if;
  perform fid_req_expire(s.id);
  select * into r from fid_stamp_requests where id = p_id and shop_id = s.id for update;
  if not found then raise exception 'unknown_request'; end if;
  if r.status <> 'pending' then raise exception 'request_done'; end if;
  update fid_stamp_requests set status = case when p_ok then 'ok' else 'refused' end, decided_at = now() where id = r.id;
  select * into c from fid_cards where id = r.card_id;
  if not p_ok then return fid_card_json(c) || jsonb_build_object('phone', c.phone, 'won', false, 'refused', true); end if;
  before_rw := c.rewards_ready;
  c := fid_add(c.id, 1, 'stamp');
  return fid_card_json(c) || jsonb_build_object('phone', c.phone, 'won', c.rewards_ready > before_rw);
end $$;

-- Commerçant : activer / régler l'option
create or replace function public.fid_pro_self_stamp(p_token uuid, p_on boolean, p_daily int default 1) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare s fid_shops;
begin
  update fid_shops set self_stamp = coalesce(p_on, false), self_stamp_daily = least(5, greatest(1, coalesce(p_daily, 1))), updated_at = now()
  where token = p_token returning * into s;
  if not found then raise exception 'unknown_shop'; end if;
  return jsonb_build_object('self_stamp', s.self_stamp, 'self_stamp_daily', s.self_stamp_daily);
end $$;

-- v7c : commerces exemples (demo) : si personne ne valide dans les 8 s, la demande est acceptée toute seule (démonstration)
create or replace function public.fid_request_status(p_card uuid, p_id bigint) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare c fid_cards; r fid_stamp_requests; s fid_shops;
begin
  select * into c from fid_cards where token = p_card;
  if not found then raise exception 'unknown_card'; end if;
  select * into s from fid_shops where id = c.shop_id;
  perform fid_req_expire(c.shop_id);
  select * into r from fid_stamp_requests where id = p_id and card_id = c.id;
  if not found then raise exception 'unknown_request'; end if;
  if s.demo and r.status = 'pending' and r.created_at < now() - interval '8 seconds' then
    update fid_stamp_requests set status = 'ok', decided_at = now() where id = r.id returning * into r;
    c := fid_add(c.id, 1, 'stamp');
  end if;
  return jsonb_build_object('id', r.id, 'status', r.status, 'card', fid_card_json(c));
end $$;
