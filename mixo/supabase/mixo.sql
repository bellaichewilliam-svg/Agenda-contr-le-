-- Mixo : base des utilisateurs pour l'espace patron.
-- Tout est rangé dans le schéma « mixo » (séparé du reste). Seul le serveur Mixo peut écrire
-- et lire, grâce à un mot de passe serveur gardé dans mixo.config (et dans Vercel : MIXO_DB_SECRET).
-- Uniquement des « create … if not exists » / « create or replace » : rien n'est effacé.

create schema if not exists mixo;

create table if not exists mixo.users (
  cid text primary key,              -- identifiant de la chaîne YouTube
  name text,
  avatar text,
  lang text,
  device text,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  visits int not null default 1,
  plays int not null default 0
);

create table if not exists mixo.plays (
  id bigserial primary key,
  cid text not null,
  vid text,
  title text,
  artist text,
  at timestamptz not null default now()
);
create index if not exists plays_at on mixo.plays (at);
create index if not exists plays_cid on mixo.plays (cid);

create table if not exists mixo.visits (
  cid text not null,
  day date not null default current_date,
  primary key (cid, day)
);

create table if not exists mixo.config (k text primary key, v text not null);

alter table mixo.users enable row level security;
alter table mixo.plays enable row level security;
alter table mixo.visits enable row level security;
alter table mixo.config enable row level security;

create or replace function mixo._ok(p_secret text) returns boolean
language sql security definer set search_path = mixo as
$$ select exists (select 1 from mixo.config where k = 'secret' and v = p_secret) $$;

create or replace function public.mixo_visit(p_secret text, p_cid text, p_name text, p_avatar text, p_lang text, p_device text)
returns void language plpgsql security definer set search_path = mixo as $$
begin
  if not mixo._ok(p_secret) then raise exception 'forbidden'; end if;
  insert into mixo.users (cid, name, avatar, lang, device) values (p_cid, p_name, p_avatar, p_lang, p_device)
  on conflict (cid) do update set name = excluded.name, avatar = excluded.avatar, lang = excluded.lang,
    device = excluded.device, last_seen = now(), visits = mixo.users.visits + 1;
  insert into mixo.visits (cid, day) values (p_cid, current_date) on conflict do nothing;
end $$;

create or replace function public.mixo_play(p_secret text, p_cid text, p_vid text, p_title text, p_artist text)
returns void language plpgsql security definer set search_path = mixo as $$
begin
  if not mixo._ok(p_secret) then raise exception 'forbidden'; end if;
  insert into mixo.plays (cid, vid, title, artist) values (p_cid, p_vid, p_title, p_artist);
  update mixo.users set plays = plays + 1, last_seen = now() where cid = p_cid;
  insert into mixo.visits (cid, day) values (p_cid, current_date) on conflict do nothing;
end $$;

create or replace function public.mixo_admin(p_secret text)
returns json language plpgsql security definer set search_path = mixo as $$
declare r json;
begin
  if not mixo._ok(p_secret) then raise exception 'forbidden'; end if;
  select json_build_object(
    'total', (select count(*) from mixo.users),
    'new_today', (select count(*) from mixo.users where first_seen >= current_date),
    'new7', (select count(*) from mixo.users where first_seen >= now() - interval '7 days'),
    'active_today', (select count(*) from mixo.visits where day = current_date),
    'plays_today', (select count(*) from mixo.plays where at >= current_date),
    'per_day', (select coalesce(json_agg(x order by x.d), '[]') from (
        select g::date as d, (select count(*) from mixo.visits v where v.day = g::date) as active
        from generate_series(current_date - 13, current_date, interval '1 day') g) x),
    'top_artists', (select coalesce(json_agg(x), '[]') from (
        select artist, count(*) n from mixo.plays where at >= now() - interval '7 days' and coalesce(artist,'') <> ''
        group by artist order by n desc limit 10) x),
    'top_titles', (select coalesce(json_agg(x), '[]') from (
        select title, artist, vid, count(*) n from mixo.plays where at >= now() - interval '7 days'
        group by title, artist, vid order by n desc limit 10) x),
    'users', (select coalesce(json_agg(x order by x.last_seen desc), '[]') from (
        select cid, name, avatar, lang, first_seen, last_seen, visits, plays from mixo.users) x)
  ) into r;
  return r;
end $$;

revoke all on function mixo._ok(text) from public;
grant execute on function public.mixo_visit(text, text, text, text, text, text) to anon;
grant execute on function public.mixo_play(text, text, text, text, text) to anon;
grant execute on function public.mixo_admin(text) to anon;
-- Le mot de passe serveur est ajouté à part (jamais écrit dans ce fichier) :
-- insert into mixo.config (k, v) values ('secret', '<MIXO_DB_SECRET>') on conflict (k) do nothing;

-- Goûts et réglages de chaque utilisateur (pour les retrouver sur tous ses appareils)
create table if not exists mixo.taste (
  cid text primary key,
  data jsonb not null default '{}'::jsonb,
  updated timestamptz not null default now()
);
alter table mixo.taste enable row level security;
-- fonctions public.mixo_taste_get(p_secret, p_cid) et public.mixo_taste_set(p_secret, p_cid, p_data) :
-- même principe que mixo_visit (mot de passe serveur vérifié, taille limitée à 200 Ko).

-- Compteur de la limite YouTube (10 000 points par jour pour tout Mixo, remise à zéro à minuit heure du Pacifique)
create table if not exists mixo.quota_day (
  day date primary key,
  units integer not null default 0,
  searches integer not null default 0
);
alter table mixo.quota_day enable row level security;
create or replace function public.mixo_quota_add(p_secret text, p_units integer, p_searches integer)
returns void language plpgsql security definer set search_path = mixo as $$
begin
  if not mixo._ok(p_secret) then raise exception 'forbidden'; end if;
  insert into mixo.quota_day (day, units, searches)
  values ((now() at time zone 'America/Los_Angeles')::date, greatest(0, least(p_units, 5000)), greatest(0, least(p_searches, 50)))
  on conflict (day) do update set units = mixo.quota_day.units + excluded.units, searches = mixo.quota_day.searches + excluded.searches;
end $$;
create or replace function public.mixo_quota_get(p_secret text)
returns json language plpgsql security definer set search_path = mixo as $$
declare r json;
begin
  if not mixo._ok(p_secret) then raise exception 'forbidden'; end if;
  select json_build_object(
    'today', (now() at time zone 'America/Los_Angeles')::date,
    'units', coalesce((select units from mixo.quota_day where day = (now() at time zone 'America/Los_Angeles')::date), 0),
    'searches', coalesce((select searches from mixo.quota_day where day = (now() at time zone 'America/Los_Angeles')::date), 0),
    'days', coalesce((select json_agg(json_build_object('d', day, 'units', units, 'searches', searches) order by day)
                      from mixo.quota_day where day > (now() at time zone 'America/Los_Angeles')::date - 7), '[]'::json)
  ) into r;
  return r;
end $$;
grant execute on function public.mixo_quota_add(text, integer, integer) to anon;
grant execute on function public.mixo_quota_get(text) to anon;

-- Accès de chaque utilisateur, réglé par le patron : 'ok' (normal), 'nosearch' (écoute seulement), 'off' (désactivé)
-- + points YouTube consommés par personne et par jour. Fonctions : mixo_quota_add2, mixo_mode, mixo_mode_set, mixo_user_extra
-- (même principe : mot de passe serveur vérifié par mixo._ok ; voir la migration « mixo_user_modes »).
alter table mixo.users add column if not exists mode text not null default 'ok';
create table if not exists mixo.quota_user (day date not null, cid text not null, units integer not null default 0, searches integer not null default 0, primary key (day, cid));
alter table mixo.quota_user enable row level security;

-- Mémoire partagée (nouveautés par style, calculées une fois par jour pour tout le monde)
create table if not exists mixo.cache (k text primary key, data jsonb not null default '{}'::jsonb, ts timestamptz not null default now());
alter table mixo.cache enable row level security;
-- fonctions public.mixo_cache_get(p_secret, p_k) et public.mixo_cache_set(p_secret, p_k, p_data) : voir la migration « mixo_shared_cache ».

-- Partage entre utilisateurs dans l'appli : amis, envois (titre / liste / réaction), boîte « Reçus »
-- users.visible (se laisser trouver par son nom), tables mixo.friends et mixo.msgs,
-- fonctions mixo_user_search, mixo_friends, mixo_friend_add, mixo_msg_send, mixo_inbox, mixo_unread, mixo_msg_read,
-- mixo_visible_set, mixo_visible_get : voir la migration « mixo_social ».
alter table mixo.users add column if not exists visible boolean not null default true;
create table if not exists mixo.friends (cid text not null, fcid text not null, created timestamptz not null default now(), primary key (cid, fcid));
create table if not exists mixo.msgs (id bigserial primary key, from_cid text not null, to_cid text not null, kind text not null, item jsonb not null default '{}'::jsonb, word text not null default '', created timestamptz not null default now(), read_at timestamptz);

-- Profils d'amis : suivre un utilisateur (mixo.ufollow, champ active : « ne plus suivre » ne supprime rien),
-- ses listes publiées (mixo.profiles.lists, copies des titres dans mixo.cache « pl:MX… »), réglage share.
-- Fonctions mixo_profile_set, mixo_share_set, mixo_follow_set, mixo_profile_get, mixo_following, mixo_friend_lists :
-- voir les migrations « mixo_profiles_follow » et « mixo_follow_flag ».
create table if not exists mixo.ufollow (cid text not null, fcid text not null, created timestamptz not null default now(), active boolean not null default true, primary key (cid, fcid));
create table if not exists mixo.profiles (cid text primary key, lists jsonb not null default '[]'::jsonb, share boolean not null default true, updated timestamptz not null default now());

-- Avis et idées des utilisateurs (vus dans l'espace patron) : fonctions mixo_feedback_add / _list / _done (migration « mixo_feedback »)
create table if not exists mixo.feedback (id bigserial primary key, cid text not null, kind text not null default 'idea', text text not null, created timestamptz not null default now(), done boolean not null default false);

-- Suivre une liste d'ami (mixo.list_follow, champ active) + messages « added » quand il y ajoute des titres ;
-- abonnements visibles (followingN) ; personnes recommandées. Fonctions mixo_list_follow_set, mixo_list_follows,
-- mixo_list_followers, mixo_list_added, mixo_recommended, mixo_profile_get : migration « mixo_list_follow_reco ».
create table if not exists mixo.list_follow (cid text not null, list_id text not null, owner text not null default '', active boolean not null default true, created timestamptz not null default now(), primary key (cid, list_id));

-- ===== Purge 30 jours (déjà en place dans la base, tâche planifiée mixo-purge-30j, 03:15 UTC) =====
-- Mixo : purge quotidienne des données YouTube de plus de 30 jours (règles YouTube API Services, Developer Policies III.E.4).
-- Les données venues de l'API YouTube ne sont pas gardées plus de 30 jours sans être rafraîchies :
-- ce qui n'a pas été remis à jour depuis 30 jours est effacé chaque nuit (03:15 UTC).
-- Ne touche pas : mixo.feedback (texte écrit par l'utilisateur), mixo.quota_day / quota_user (compteurs),
-- mixo.friends / ufollow / list_follow (liens entre utilisateurs Mixo), mixo.config.

create or replace function mixo.purge_30d()
returns json language plpgsql security definer set search_path = mixo as $$
declare lim timestamptz := now() - interval '30 days';
        n_plays int; n_msgs int; n_cache int; n_taste int; n_prof int; n_users int;
begin
  -- titres écoutés (id vidéo, titre, artiste)
  delete from mixo.plays where at < lim;                       get diagnostics n_plays = row_count;
  -- titres / listes envoyés entre amis
  delete from mixo.msgs where created < lim;                   get diagnostics n_msgs = row_count;
  -- cache partagé : nouveautés (new:), métadonnées (m:), copies de listes publiées (pl:)
  delete from mixo.cache where ts < lim;                       get diagnostics n_cache = row_count;
  -- réglages synchronisés (historique, recherches, pochettes…) d'un utilisateur inactif depuis 30 jours
  delete from mixo.taste where updated < lim;                  get diagnostics n_taste = row_count;
  -- listes publiées non rafraîchies depuis 30 jours
  update mixo.profiles set lists = '[]'::jsonb where updated < lim and lists <> '[]'::jsonb;
  get diagnostics n_prof = row_count;
  -- nom et photo de chaîne d'un utilisateur absent depuis 30 jours (remis à jour à sa prochaine connexion)
  update mixo.users set name = null, avatar = null where last_seen < lim and (name is not null or avatar is not null);
  get diagnostics n_users = row_count;
  return json_build_object('plays', n_plays, 'msgs', n_msgs, 'cache', n_cache, 'taste', n_taste, 'profiles', n_prof, 'users', n_users);
end $$;
revoke all on function mixo.purge_30d() from public, anon, authenticated;

select cron.unschedule(jobid) from cron.job where jobname = 'mixo-purge-30j';
select cron.schedule('mixo-purge-30j', '15 3 * * *', $$select mixo.purge_30d()$$);
