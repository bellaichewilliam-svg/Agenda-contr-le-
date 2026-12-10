-- (10/12, accord du patron) Contrôle du prix dans la base : quel que soit l'écran (client, commerce, patron),
-- une course dans Netanya entre la ville et un quartier à part (zones industrielles, Agamim, Neot Shaked, Ir Yamim,
-- Kiryat HaSharon) ne peut pas partir sous 30 ₪. Si l'écran a oublié le quartier, la base ajoute ce qui manque
-- (prix ville → prix quartier) et prévient le patron. Contours = config.js (pricing.areas.list), à garder identiques.
create table if not exists public.price_areas (id text primary key, fr text, poly jsonb not null, updated_at timestamptz default now());
alter table public.price_areas enable row level security;
insert into public.price_areas (id, fr, poly) values
('ezor-hadash', 'zone industrielle nouvelle (Poleg)', '[[32.2871,34.85984],[32.2898,34.86043],[32.29326,34.86179],[32.29299,34.86693],[32.29128,34.86751],[32.28665,34.8673],[32.28314,34.86661],[32.27362,34.86364],[32.27191,34.85986],[32.27274,34.85722],[32.27398,34.85541]]'::jsonb),
('ezor-yashan', 'zone industrielle ancienne', '[[32.32271,34.88286],[32.31838,34.88238],[32.31103,34.87611],[32.31192,34.87299],[32.31245,34.87274],[32.31325,34.87312],[32.31357,34.87244],[32.31416,34.87232],[32.31385,34.8708],[32.31473,34.87065],[32.31607,34.86869],[32.318,34.8689],[32.31987,34.87014],[32.32447,34.87065],[32.32364,34.8745],[32.32303,34.88262]]'::jsonb),
('agamim', 'Agamim', '[[32.28767,34.84679],[32.28769,34.84878],[32.28777,34.85491],[32.288,34.85526],[32.28755,34.8572],[32.28805,34.85782],[32.28832,34.85811],[32.28853,34.85851],[32.28862,34.85903],[32.28882,34.85943],[32.28903,34.85964],[32.28933,34.85982],[32.29063,34.86023],[32.29094,34.8588],[32.29153,34.85871],[32.29198,34.85869],[32.29255,34.85842],[32.29316,34.8581],[32.29403,34.85758],[32.29478,34.85701],[32.29401,34.85594],[32.29411,34.85422],[32.29321,34.85366],[32.29321,34.85234],[32.29327,34.84857],[32.29209,34.84899],[32.29052,34.84954],[32.28988,34.84948],[32.2884,34.84898],[32.28841,34.84684]]'::jsonb),
('neot-shaked', 'Neot Shaked', '[[32.29328,34.8392],[32.29302,34.84071],[32.29322,34.84115],[32.29311,34.84195],[32.2934,34.84202],[32.29337,34.84873],[32.29309,34.84881],[32.29309,34.85263],[32.29835,34.85366],[32.29983,34.84874],[32.30056,34.84555],[32.30093,34.84411],[32.30131,34.84331],[32.30183,34.84257],[32.29915,34.84093],[32.2941,34.83928]]'::jsonb),
('ir-yamim', 'Ir Yamim', '[[32.28,34.83683],[32.27965,34.83686],[32.27903,34.83709],[32.27666,34.83859],[32.27524,34.83972],[32.27481,34.84045],[32.27431,34.84056],[32.27402,34.84123],[32.27537,34.8444],[32.27816,34.84972],[32.28374,34.84523],[32.2828,34.84277]]'::jsonb),
('kiryat-hasharon', 'Kiryat HaSharon', '[[32.31112,34.87618],[32.30354,34.87413],[32.30273,34.88054],[32.30227,34.88248],[32.30187,34.88263],[32.29873,34.87987],[32.29836,34.87892],[32.29537,34.87823],[32.29425,34.86885],[32.31055,34.86942],[32.31081,34.87204],[32.31192,34.87207],[32.31214,34.87241]]'::jsonb)
on conflict (id) do update set fr = excluded.fr, poly = excluded.poly, updated_at = now();

create or replace function public.price_area_of(p_lat double precision, p_lon double precision)
 returns text language plpgsql stable security definer set search_path to public
as $f$
declare a record; n int; i int; j int; yi float8; xi float8; yj float8; xj float8; c boolean;
begin
  if p_lat is null or p_lon is null then return null; end if;
  for a in select id, poly from price_areas order by id loop
    n := jsonb_array_length(a.poly); c := false; j := n - 1;
    for i in 0 .. n - 1 loop
      yi := (a.poly->i->>0)::float8; xi := (a.poly->i->>1)::float8;
      yj := (a.poly->j->>0)::float8; xj := (a.poly->j->>1)::float8;
      if ((yi > p_lat) <> (yj > p_lat)) and (p_lon < (xj - xi) * (p_lat - yi) / (yj - yi) + xi) then c := not c; end if;
      j := i;
    end loop;
    if c then return a.id; end if;
  end loop;
  return null;
end $f$;

create or replace function public.orders_price_floor()
 returns trigger language plpgsql security definer set search_path to public
as $f$
declare zf text; zt text; floor_p numeric := 30; city_p numeric := 25; before numeric;
begin
  if new.from_city is distinct from 'netanya' or new.to_city is distinct from 'netanya'
     or new.payment_method = 'carnet' or coalesce(new.price, 0) <= 0 or new.price >= floor_p then return new; end if;
  zf := price_area_of(new.pickup_lat, new.pickup_lon);
  zt := price_area_of(new.dropoff_lat, new.dropoff_lon);
  if new.pickup_lat is null or new.dropoff_lat is null or zf is not distinct from zt then return new; end if;
  before := new.price;
  new.price := new.price + (floor_p - city_p);
  begin
    perform public.boss_push('💰 Prix corrigé', 'Course ' || coalesce(new.ref, '') || ' : ' || before || ' → ' || new.price
      || ' ₪ (quartier à part : ' || coalesce((select fr from price_areas where id = coalesce(zf, zt)), coalesce(zf, zt)) || ').', 'hop-prix');
  exception when others then null;
  end;
  return new;
end $f$;

create or replace trigger orders_zzzzz_price_floor before insert on public.orders for each row execute function public.orders_price_floor();
