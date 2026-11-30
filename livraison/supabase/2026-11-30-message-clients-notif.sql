-- (patron, 30/11 : « pourquoi ces messages ne vont pas dans les notifications ? »)
-- « Message aux clients » (panneau patron, onglet Messages) : en plus de la bulle 💬 de l'appli, une notification sur le
-- téléphone de chaque client qui a accepté les notifications (suivi d'une course, ou panier au 1er article).
-- Par course (jeton ou numéro du client) sinon par appareil. Rien d'autre ne change.
create or replace function public.admin_broadcast_clients(p_body text, p_days integer)
returns integer language plpgsql security definer set search_path to 'public' as $function$
declare n int; r record; b text := left(trim(coalesce(p_body, '')), 2000); fr text; he text; txt text; ttl text; tag text := 'b-' || to_char(now(), 'YYYYMMDDHH24MISS');
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if nullif(b, '') is null then raise exception 'empty'; end if;
  insert into chat_messages (thread, author, author_name, body)
  select 'u:' || d.device_id, 'admin', 'HOP!', b
    from (select distinct device_id from orders
           where device_id ~ '^[0-9a-f-]{36}$'
             and created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 365), 1), 730))) d;
  get diagnostics n = row_count;
  -- « texte français · texte hébreu » : chaque client reçoit sa langue ; grande image HOP! + Hoppy (img/notif/hop-notif.jpg)
  if position(' · ' in b) > 0 and b ~ '[א-ת]' then
    fr := trim(split_part(b, ' · ', 1)); he := trim(substr(b, position(' · ' in b) + 3));
  else fr := b; he := b; end if;
  for r in select distinct on (o.device_id) o.id, o.device_id, o.token, o.lang, public.phone_digits(o.contact_phone) ph
             from orders o
            where o.device_id ~ '^[0-9a-f-]{36}$'
              and o.created_at > now() - make_interval(days => least(greatest(coalesce(p_days, 365), 1), 730))
            order by o.device_id, o.created_at desc loop
    txt := case when r.lang = 'he' then he else fr end;
    ttl := case when r.lang = 'he' then 'הופ! 🧡' else 'HOP! 🧡' end;
    begin
      if exists (select 1 from client_push_subs s where s.order_token = r.token or (r.ph is not null and r.ph <> '' and s.phone = r.ph)) then
        perform public.push_call(jsonb_build_object('client_order', r.id, 'event', 'notice', 'title', ttl, 'body', left(txt, 180),
          'image', 'img/notif/hop-notif.jpg', 'tag', tag));
      elsif exists (select 1 from client_push_subs s where s.device = r.device_id) then
        perform public.push_call(jsonb_build_object('cart_device', r.device_id, 'title', ttl, 'body', left(txt, 180),
          'image', 'img/notif/hop-notif.jpg', 'url', 'index.html', 'tag', tag));
      end if;
    exception when others then null;   -- une notification ratée n'empêche jamais le message d'arriver dans l'appli
    end;
  end loop;
  return n;
end;
$function$;
