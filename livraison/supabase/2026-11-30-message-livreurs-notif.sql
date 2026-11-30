-- (patron, 30/11 : « s'il n'ouvre pas l'application, il ne pourra jamais les voir ») « Prévenir vos livreurs » :
-- chaque message envoyé devient aussi une notification sur le téléphone du livreur (appli fermée comprise),
-- à un livreur choisi ou à tous les livreurs actifs. En ouvrant la notification, l'appli livreur affiche le message en grand.
create or replace function public.messages_push_couriers() returns trigger
language plpgsql security definer set search_path = public as $$
declare c record;
begin
  for c in select id from couriers
            where role = 'coursier' and status = 'actif' and (new.to_courier is null or id = new.to_courier) loop
    begin
      perform public.push_call(jsonb_build_object('courier_id', c.id, 'tag', 'msg-' || new.id::text,
        'title', case when new.kind = 'urgent' then '🚨 HOP!' else '📣 HOP!' end, 'body', left(coalesce(new.body, ''), 160)));
    exception when others then null;   -- une notification ratée n'empêche jamais le message d'arriver dans l'appli
    end;
  end loop;
  return new;
end $$;
revoke all on function public.messages_push_couriers() from public, anon, authenticated;
create or replace trigger messages_push_couriers after insert on public.messages
  for each row execute function public.messages_push_couriers();
