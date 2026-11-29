-- Carte fidélité v3 (29/11/2026, demande du patron) : prise de rendez-vous en ligne (comme un agenda de salon) et réservation de table,
-- depuis la carte du client, pour toutes les enseignes. Formule « Agenda » à 149 ₪ / mois.
-- Migration non destructive : add column if not exists / create table if not exists / create or replace.

alter table public.fid_shops add column if not exists booking_kind text not null default 'none';   -- none | rdv | table
alter table public.fid_shops add column if not exists booking_hours jsonb;                          -- {"0":[["09:00","19:00"]], …} 0 = dimanche … 6 = samedi
alter table public.fid_shops add column if not exists booking_step int not null default 15;          -- pas des créneaux (min)
alter table public.fid_shops add column if not exists booking_days int not null default 21;          -- jusqu'à combien de jours à l'avance
alter table public.fid_shops add column if not exists booking_staff jsonb;                           -- ["Avi", "Dana"] (vide = un seul agenda)
alter table public.fid_shops add column if not exists booking_note text;
alter table public.fid_shops add column if not exists booking_note_he text;
alter table public.fid_shops add column if not exists table_capacity int not null default 6;         -- tables par créneau (restaurant)
alter table public.fid_shops add column if not exists table_minutes int not null default 90;         -- durée d'une table
alter table public.fid_shops add column if not exists table_max int not null default 8;              -- personnes max par réservation

create table if not exists public.fid_services (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.fid_shops(id),
  name text not null, name_he text, minutes int not null default 30 check (minutes between 5 and 480), price text,
  sort int not null default 0, active boolean not null default true, created_at timestamptz not null default now()
);
create index if not exists fid_services_shop on public.fid_services(shop_id, sort);
alter table public.fid_services enable row level security;

create table if not exists public.fid_bookings (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.fid_shops(id),
  card_id uuid references public.fid_cards(id),
  service_id uuid references public.fid_services(id),
  staff text, start_at timestamptz not null, end_at timestamptz not null, party int not null default 1,
  name text, phone text, note text, lang text default 'fr',
  status text not null default 'ok',          -- ok | cancelled | done | noshow
  source text not null default 'client',      -- client | pro
  reminded_at timestamptz, created_at timestamptz not null default now()
);
create index if not exists fid_bookings_shop on public.fid_bookings(shop_id, start_at);
create index if not exists fid_bookings_card on public.fid_bookings(card_id, start_at);
alter table public.fid_bookings enable row level security;

-- Le client voit si l'enseigne prend des rendez-vous / des tables
create or replace function public.fid_shop_json(s public.fid_shops) returns jsonb language sql stable as $$
  select jsonb_build_object('code', s.code, 'name', s.name, 'name_he', s.name_he, 'logo', s.logo is not null, 'logo_v', extract(epoch from s.updated_at)::bigint,
    'theme', s.theme, 'color', s.color, 'stamps_needed', s.stamps_needed, 'reward', s.reward, 'reward_he', s.reward_he,
    'welcome_stamps', s.welcome_stamps, 'referral_stamps', s.referral_stamps, 'birthday_gift', s.birthday_gift, 'birthday_gift_he', s.birthday_gift_he,
    'review_url', s.review_url, 'phone', s.phone, 'whatsapp', s.whatsapp, 'instagram', s.instagram, 'website', s.website, 'address', s.address,
    'has_location', s.lat is not null, 'active', s.active,
    'cover', s.cover is not null, 'tagline', s.tagline, 'tagline_he', s.tagline_he, 'wifi_ssid', s.wifi_ssid, 'wifi_pass', s.wifi_pass,
    'has_menu', coalesce(jsonb_array_length(s.menu), 0) > 0, 'youtube', s.youtube, 'tiktok', s.tiktok, 'facebook', s.facebook,
    'feedback_on', s.feedback_on, 'game_on', s.game_on, 'booking_kind', s.booking_kind)
$$;

-- Heure locale (Israël)
create or replace function public.fid_local(t timestamptz) returns timestamp language sql immutable as $$ select t at time zone 'Asia/Jerusalem' $$;

-- Tout ce qu'il faut pour réserver (prestations, équipe, horaires, réglages)
create or replace function public.fid_booking_info(p_code text) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare s fid_shops;
begin
  select * into s from fid_shops where code = upper(trim(p_code)) and active;
  if not found or s.booking_kind = 'none' then return null; end if;
  return jsonb_build_object('kind', s.booking_kind, 'hours', coalesce(s.booking_hours, '{}'::jsonb), 'step', s.booking_step, 'days', s.booking_days,
    'staff', coalesce(s.booking_staff, '[]'::jsonb), 'note', s.booking_note, 'note_he', s.booking_note_he, 'table_max', s.table_max, 'table_minutes', s.table_minutes,
    'today', (now() at time zone 'Asia/Jerusalem')::date,
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'name_he', v.name_he, 'minutes', v.minutes, 'price', v.price) order by v.sort, v.created_at)
      from fid_services v where v.shop_id = s.id and v.active), '[]'::jsonb));
end $$;

-- Créneaux libres d'un jour (heures locales « HH:MI »)
create or replace function public.fid_slots(p_code text, p_day date, p_service uuid default null, p_staff text default null, p_party int default 2) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare s fid_shops; mins int; wd text := extract(dow from p_day)::int::text; rng jsonb; a time; b time; t time; res text[] := '{}'; st text;
  staffs text[]; ok boolean; n int; start_ts timestamptz; end_ts timestamptz; nowl timestamp := now() at time zone 'Asia/Jerusalem';
begin
  select * into s from fid_shops where code = upper(trim(p_code)) and active;
  if not found or s.booking_kind = 'none' then return '[]'::jsonb; end if;
  if p_day < nowl::date or p_day > nowl::date + s.booking_days then return '[]'::jsonb; end if;
  if s.booking_kind = 'table' then mins := s.table_minutes;
  else select minutes into mins from fid_services where id = p_service and shop_id = s.id and active; if mins is null then return '[]'::jsonb; end if; end if;
  staffs := case when s.booking_kind = 'rdv' and jsonb_array_length(coalesce(s.booking_staff, '[]'::jsonb)) > 0
    then (case when coalesce(p_staff, '') = '' then array(select jsonb_array_elements_text(s.booking_staff)) else array[p_staff] end) else array[null::text] end;
  for rng in select * from jsonb_array_elements(coalesce(s.booking_hours -> wd, '[]'::jsonb)) loop
    a := (rng->>0)::time; b := (rng->>1)::time; t := a;
    while t + make_interval(mins => mins) <= b and t >= a loop
      if p_day + t > nowl + interval '20 minutes' then
        start_ts := (p_day + t) at time zone 'Asia/Jerusalem'; end_ts := start_ts + make_interval(mins => mins); ok := false;
        if s.booking_kind = 'table' then
          select count(*) into n from fid_bookings where shop_id = s.id and status = 'ok' and start_at < end_ts and end_at > start_ts;
          ok := n < s.table_capacity;
        else
          foreach st in array staffs loop
            if not exists (select 1 from fid_bookings where shop_id = s.id and status = 'ok' and start_at < end_ts and end_at > start_ts
                           and (st is null or staff is null or staff = st)) then ok := true; exit; end if;
          end loop;
        end if;
        if ok then res := res || to_char(t, 'HH24:MI'); end if;
      end if;
      t := t + make_interval(mins => s.booking_step);
      exit when t < a;   -- passage de minuit
    end loop;
  end loop;
  return to_jsonb(res);
end $$;

-- Réserver (le client a sa carte : prénom et téléphone viennent de la carte)
create or replace function public.fid_book(p_code text, p_card uuid, p_day date, p_time text, p_service uuid default null, p_staff text default null, p_party int default 2,
  p_note text default null, p_name text default null, p_phone text default null, p_lang text default 'fr') returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare s fid_shops; c fid_cards; mins int; start_ts timestamptz; end_ts timestamptz; st text; staffs text[]; chosen text; n int; bk fid_bookings; ph text; nm text;
begin
  select * into s from fid_shops where code = upper(trim(p_code)) and active;
  if not found or s.booking_kind = 'none' then raise exception 'no_booking'; end if;
  select * into c from fid_cards where token = p_card and shop_id = s.id;
  ph := coalesce(c.phone, fid_phone(p_phone)); nm := coalesce(c.name, left(nullif(trim(coalesce(p_name, '')), ''), 30));
  if ph is null or ph !~ '^0(5\d{8}|7\d{8}|[2-489]\d{7})$' then raise exception 'bad_phone'; end if;
  if nm is null then raise exception 'bad_name'; end if;
  if not (fid_slots(p_code, p_day, p_service, p_staff, p_party) ? p_time) then raise exception 'slot_taken'; end if;
  select count(*) into n from fid_bookings where shop_id = s.id and phone = ph and status = 'ok' and start_at > now();
  if n >= 3 then raise exception 'too_many'; end if;
  if s.booking_kind = 'table' then mins := s.table_minutes; p_party := greatest(1, least(s.table_max, coalesce(p_party, 2)));
  else select minutes into mins from fid_services where id = p_service and shop_id = s.id; p_party := 1; end if;
  start_ts := (p_day + p_time::time) at time zone 'Asia/Jerusalem'; end_ts := start_ts + make_interval(mins => mins);
  if s.booking_kind = 'rdv' and jsonb_array_length(coalesce(s.booking_staff, '[]'::jsonb)) > 0 then
    staffs := case when coalesce(p_staff, '') = '' then array(select jsonb_array_elements_text(s.booking_staff)) else array[p_staff] end;
    foreach st in array staffs loop
      if not exists (select 1 from fid_bookings where shop_id = s.id and status = 'ok' and start_at < end_ts and end_at > start_ts and (staff is null or staff = st)) then chosen := st; exit; end if;
    end loop;
    if chosen is null then raise exception 'slot_taken'; end if;
  end if;
  insert into fid_bookings(shop_id, card_id, service_id, staff, start_at, end_at, party, name, phone, note, lang)
    values (s.id, c.id, case when s.booking_kind = 'rdv' then p_service end, chosen, start_ts, end_ts, p_party, nm, ph, left(nullif(trim(coalesce(p_note, '')), ''), 200),
            case when p_lang = 'he' then 'he' else 'fr' end) returning * into bk;
  if c.id is not null then insert into fid_events(card_id, shop_id, kind) values (c.id, s.id, 'booking'); end if;
  return jsonb_build_object('id', bk.id, 'start', to_char(bk.start_at at time zone 'Asia/Jerusalem', 'YYYY-MM-DD"T"HH24:MI'), 'end', to_char(bk.end_at at time zone 'Asia/Jerusalem', 'YYYY-MM-DD"T"HH24:MI'), 'staff', bk.staff);
end $$;

-- Mes rendez-vous (à venir) et annulation
create or replace function public.fid_my_bookings(p_card uuid) returns jsonb
language sql stable security definer set search_path to 'public' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', b.id, 'start', to_char(b.start_at at time zone 'Asia/Jerusalem', 'YYYY-MM-DD"T"HH24:MI'),
    'end', to_char(b.end_at at time zone 'Asia/Jerusalem', 'YYYY-MM-DD"T"HH24:MI'), 'service', v.name, 'service_he', v.name_he, 'staff', b.staff, 'party', b.party) order by b.start_at), '[]'::jsonb)
  from fid_bookings b join fid_cards c on c.id = b.card_id left join fid_services v on v.id = b.service_id
  where c.token = p_card and b.status = 'ok' and b.start_at > now() - interval '1 hour'
$$;
create or replace function public.fid_cancel_booking(p_card uuid, p_id uuid) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  update fid_bookings b set status = 'cancelled' from fid_cards c where c.id = b.card_id and c.token = p_card and b.id = p_id and b.status = 'ok' and b.start_at > now();
  get diagnostics n = row_count; return n > 0;
end $$;

-- ===== Commerçant =====
create or replace function public.fid_pro_booking_get(p_token uuid, p_day date default null, p_days int default 1) returns jsonb
language plpgsql stable security definer set search_path to 'public' as $$
declare s fid_shops; d date := coalesce(p_day, (now() at time zone 'Asia/Jerusalem')::date);
begin
  select * into s from fid_shops where token = p_token;
  if not found then raise exception 'unknown_shop'; end if;
  return jsonb_build_object('kind', s.booking_kind, 'hours', coalesce(s.booking_hours, '{}'::jsonb), 'step', s.booking_step, 'days', s.booking_days,
    'staff', coalesce(s.booking_staff, '[]'::jsonb), 'note', s.booking_note, 'note_he', s.booking_note_he, 'table_capacity', s.table_capacity,
    'table_minutes', s.table_minutes, 'table_max', s.table_max, 'today', (now() at time zone 'Asia/Jerusalem')::date,
    'services', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'name', v.name, 'name_he', v.name_he, 'minutes', v.minutes, 'price', v.price) order by v.sort, v.created_at)
      from fid_services v where v.shop_id = s.id and v.active), '[]'::jsonb),
    'bookings', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'start', to_char(b.start_at at time zone 'Asia/Jerusalem', 'YYYY-MM-DD"T"HH24:MI'),
        'end', to_char(b.end_at at time zone 'Asia/Jerusalem', 'YYYY-MM-DD"T"HH24:MI'), 'name', b.name, 'phone', b.phone, 'note', b.note, 'staff', b.staff, 'party', b.party,
        'status', b.status, 'source', b.source, 'service', v.name, 'card', c.token) order by b.start_at)
      from fid_bookings b left join fid_services v on v.id = b.service_id left join fid_cards c on c.id = b.card_id
      where b.shop_id = s.id and (b.start_at at time zone 'Asia/Jerusalem')::date between d and d + greatest(0, least(31, p_days - 1))), '[]'::jsonb),
    'upcoming', (select count(*) from fid_bookings where shop_id = s.id and status = 'ok' and start_at > now()));
end $$;

create or replace function public.fid_pro_booking_status(p_token uuid, p_id uuid, p_status text) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare n int;
begin
  if p_status not in ('ok', 'cancelled', 'done', 'noshow') then raise exception 'bad_status'; end if;
  update fid_bookings b set status = p_status from fid_shops s where s.id = b.shop_id and s.token = p_token and b.id = p_id;
  get diagnostics n = row_count; return n > 0;
end $$;

-- Réglages de l'agenda + prestations (une prestation retirée est désactivée, jamais effacée)
create or replace function public.fid_pro_booking_save(p_token uuid, p jsonb) returns boolean
language plpgsql security definer set search_path to 'public' as $$
declare s fid_shops; v jsonb; i int := 0; kept uuid[] := '{}'; vid uuid;
begin
  select * into s from fid_shops where token = p_token;
  if not found then return false; end if;
  update fid_shops set
    booking_kind = case when p->>'kind' in ('none', 'rdv', 'table') then p->>'kind' else booking_kind end,
    booking_hours = case when jsonb_typeof(p->'hours') = 'object' then p->'hours' else booking_hours end,
    booking_step = greatest(5, least(120, coalesce((p->>'step')::int, booking_step))),
    booking_days = greatest(1, least(90, coalesce((p->>'days')::int, booking_days))),
    booking_staff = case when jsonb_typeof(p->'staff') = 'array' then p->'staff' else booking_staff end,
    booking_note = case when p ? 'note' then left(nullif(trim(p->>'note'), ''), 200) else booking_note end,
    booking_note_he = case when p ? 'note_he' then left(nullif(trim(p->>'note_he'), ''), 200) else booking_note_he end,
    table_capacity = greatest(1, least(200, coalesce((p->>'table_capacity')::int, table_capacity))),
    table_minutes = greatest(15, least(300, coalesce((p->>'table_minutes')::int, table_minutes))),
    table_max = greatest(1, least(50, coalesce((p->>'table_max')::int, table_max)))
  where id = s.id;
  if jsonb_typeof(p->'services') = 'array' then
    for v in select * from jsonb_array_elements(p->'services') loop
      i := i + 1;
      if nullif(trim(coalesce(v->>'name', '')), '') is null then continue; end if;
      vid := case when coalesce(v->>'id', '') ~ '^[0-9a-f-]{36}$' then (v->>'id')::uuid end;
      if vid is not null and exists (select 1 from fid_services where id = vid and shop_id = s.id) then
        update fid_services set name = left(trim(v->>'name'), 60), name_he = left(nullif(trim(coalesce(v->>'name_he', '')), ''), 60),
          minutes = greatest(5, least(480, coalesce((v->>'minutes')::int, 30))), price = left(nullif(trim(coalesce(v->>'price', '')), ''), 12), sort = i, active = true where id = vid;
      else
        insert into fid_services(shop_id, name, name_he, minutes, price, sort) values (s.id, left(trim(v->>'name'), 60), left(nullif(trim(coalesce(v->>'name_he', '')), ''), 60),
          greatest(5, least(480, coalesce((v->>'minutes')::int, 30))), left(nullif(trim(coalesce(v->>'price', '')), ''), 12), i) returning id into vid;
      end if;
      kept := kept || vid;
    end loop;
    update fid_services set active = false where shop_id = s.id and not (id = any(kept));
  end if;
  return true;
end $$;

-- Rendez-vous pris par le commerçant (téléphone, sur place)
create or replace function public.fid_pro_book(p_token uuid, p_day date, p_time text, p_name text, p_phone text default null, p_service uuid default null,
  p_staff text default null, p_party int default 2, p_note text default null) returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare s fid_shops; mins int; start_ts timestamptz; bk fid_bookings; c fid_cards; ph text := nullif(fid_phone(p_phone), '');
begin
  select * into s from fid_shops where token = p_token;
  if not found then raise exception 'unknown_shop'; end if;
  if nullif(trim(coalesce(p_name, '')), '') is null then raise exception 'bad_name'; end if;
  if s.booking_kind = 'table' then mins := s.table_minutes; else select minutes into mins from fid_services where id = p_service and shop_id = s.id; mins := coalesce(mins, 30); end if;
  start_ts := (p_day + p_time::time) at time zone 'Asia/Jerusalem';
  if ph is not null then select * into c from fid_cards where shop_id = s.id and phone = ph; end if;
  insert into fid_bookings(shop_id, card_id, service_id, staff, start_at, end_at, party, name, phone, note, source)
    values (s.id, c.id, case when s.booking_kind = 'rdv' then p_service end, nullif(p_staff, ''), start_ts, start_ts + make_interval(mins => mins),
            greatest(1, coalesce(p_party, 1)), left(trim(p_name), 30), ph, left(nullif(trim(coalesce(p_note, '')), ''), 200), 'pro') returning * into bk;
  return jsonb_build_object('id', bk.id);
end $$;

-- Tâche du matin : + rappel des rendez-vous du jour (notification Wallet)
create or replace function public.fid_daily() returns jsonb
language plpgsql security definer set search_path to 'public' as $$
declare res jsonb; y int := extract(year from (now() at time zone 'Asia/Jerusalem'))::int; today date := (now() at time zone 'Asia/Jerusalem')::date;
begin
  with b as (
    update fid_cards c set birthday_year = y from fid_shops s
    where s.id = c.shop_id and s.active and c.birthday is not null and (s.birthday_gift is not null or s.birthday_gift_he is not null)
      and c.wallet_at is not null and coalesce(c.birthday_year, 0) < y
      and extract(month from c.birthday) = extract(month from today) and extract(day from c.birthday) = extract(day from today)
    returning c.token, 'birthday'::text kind, case when c.lang = 'he' then coalesce(s.birthday_gift_he, s.birthday_gift) else coalesce(s.birthday_gift, s.birthday_gift_he) end txt
  ), r as (
    update fid_cards c set last_relance_at = now() from fid_shops s
    where s.id = c.shop_id and s.active and s.relance_days > 0 and c.wallet_at is not null
      and coalesce(c.last_visit_at, c.created_at) < now() - make_interval(days => s.relance_days)
      and (c.last_relance_at is null or c.last_relance_at < now() - make_interval(days => s.relance_days))
    returning c.token, 'relance'::text kind, case when c.lang = 'he' then coalesce(s.relance_msg_he, s.relance_msg) else coalesce(s.relance_msg, s.relance_msg_he) end txt
  ), k as (
    update fid_bookings bk set reminded_at = now() from fid_cards c, fid_shops s
    where c.id = bk.card_id and s.id = bk.shop_id and s.active and bk.status = 'ok' and bk.reminded_at is null and c.wallet_at is not null
      and (bk.start_at at time zone 'Asia/Jerusalem')::date = today and bk.start_at > now()
    returning c.token, 'booking'::text kind,
      case when c.lang = 'he' then 'תזכורת: התור שלכם היום ב-' || to_char(bk.start_at at time zone 'Asia/Jerusalem', 'HH24:MI') || ' 📅'
           else 'Rappel : votre rendez-vous aujourd''hui à ' || to_char(bk.start_at at time zone 'Asia/Jerusalem', 'HH24"h"MI') || ' 📅' end txt
  ), allx as (select * from b union all select * from r union all select * from k)
  select coalesce(jsonb_agg(jsonb_build_object('token', token, 'kind', kind, 'text', txt)), '[]'::jsonb) into res from allx;
  insert into fid_events(card_id, shop_id, kind, note)
    select c.id, c.shop_id, x->>'kind', 'wallet' from jsonb_array_elements(res) x join fid_cards c on c.token = (x->>'token')::uuid;
  return res;
end $$;

grant execute on function public.fid_booking_info(text), public.fid_slots(text, date, uuid, text, int),
  public.fid_book(text, uuid, date, text, uuid, text, int, text, text, text, text), public.fid_my_bookings(uuid), public.fid_cancel_booking(uuid, uuid),
  public.fid_pro_booking_get(uuid, date, int), public.fid_pro_booking_status(uuid, uuid, text), public.fid_pro_booking_save(uuid, jsonb),
  public.fid_pro_book(uuid, date, text, text, text, uuid, text, int, text) to anon, authenticated;
