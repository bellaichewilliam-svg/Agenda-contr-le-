-- (10/12) Récupération de nuit Victory : les numéros de demande (net.http_get) repartent de zéro de temps en temps,
-- et un numéro déjà vu faisait échouer toute la tâche (doublon sur victory_all_sync.req).
-- On réutilise la ligne : nouvelle catégorie, nouvelle heure, à importer de nouveau.
create or replace function public.victory_all_fetch(p_n integer default 20)
 returns integer language plpgsql security definer set search_path to 'public', 'net'
as $function$
declare c text; n int := 0; r bigint;
begin
  for c in select v.slug from victory_cats v
            where not exists (select 1 from victory_all_sync s where s.cat = v.slug and s.at > now() - interval '12 hours'
                                and (s.done_at is not null and s.n > 0 or s.at > now() - interval '4 minutes'))
            order by v.slug limit greatest(1, p_n) loop
    r := net.http_get(url := 'https://www.victoryonline.co.il/category/' || replace(c, ' ', '%20') || '?page=40',
      headers := jsonb_build_object('User-Agent', 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36', 'Accept-Language', 'he-IL'),
      timeout_milliseconds := 120000);
    insert into victory_all_sync (req, cat) values (r, c)
      on conflict (req) do update set cat = excluded.cat, at = now(), done_at = null, n = null;
    n := n + 1;
  end loop;
  return n;
end $function$;

create or replace function public.victory_all_fetch()
 returns integer language plpgsql security definer set search_path to 'public', 'net'
as $function$
declare c text; n int := 0; r bigint;
begin
  for c in select slug from victory_cats order by slug loop
    r := net.http_get(url := 'https://www.victoryonline.co.il/category/' || replace(c, ' ', '%20') || '?page=40',
      headers := jsonb_build_object('User-Agent', 'Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36', 'Accept-Language', 'he-IL'),
      timeout_milliseconds := 60000);
    insert into victory_all_sync (req, cat) values (r, c)
      on conflict (req) do update set cat = excluded.cat, at = now(), done_at = null, n = null;
    n := n + 1;
  end loop;
  return n;
end $function$;
