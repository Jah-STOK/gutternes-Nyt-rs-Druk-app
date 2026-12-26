-- Strammer 013 op: gæt tælles altid, kun én ny række ad gangen, og runder og tidspunkter kontrolleres af databasen.
-- Kørt sammen med 013 den 26. december 2026.
create or replace function public.list_cards(p_deck text) returns setof public.custom_cards
language plpgsql security definer set search_path = public as $$
declare k text := public.deck_key(p_deck);
begin
  if coalesce(nullif(current_setting('request.method', true), ''), 'POST') <> 'POST'
     or coalesce(nullif(current_setting('request.headers', true), '')::jsonb->>'accept', '') ilike '%pgrst.object%' then
    raise exception 'not allowed';
  end if;
  if coalesce(length(p_deck), 0) < 10 then raise exception 'deck password too short'; end if;
  if public.rate_count('deck') >= 100 then raise exception 'For mange forsøg – vent 10 minutter'; end if;
  if not exists (select 1 from public.custom_cards where deck = k) then perform public.rate_hit('deck'); return; end if;
  return query select id, ''::text as deck, type, text, created_at from public.custom_cards where deck = k order by created_at;
end $$;
do $$ declare t text; begin
  foreach t in array array['rooms','players','votes','answers','ready'] loop
    execute format('drop trigger if exists one_row_insert on public.%I', t);
    execute format('create trigger one_row_insert after insert on public.%I referencing new table as touched for each statement execute function public.one_row_guard()', t);
  end loop;
end $$;
alter table public.votes drop constraint if exists votes_round;
alter table public.votes add constraint votes_round check (round between 0 and 5000) not valid;
alter table public.answers drop constraint if exists answers_round;
alter table public.answers add constraint answers_round check (round between 0 and 5000) not valid;
alter table public.ready drop constraint if exists ready_round;
alter table public.ready add constraint ready_round check (round between 0 and 5000) not valid;
alter table public.players drop constraint if exists players_room;
alter table public.players add constraint players_room check (room_code is not null) not valid;
create or replace function public.server_times() returns trigger language plpgsql set search_path = public as $$
begin new.created_at := now(); new.updated_at := now(); return new; end $$;
drop trigger if exists server_times on public.rooms;
create trigger server_times before insert on public.rooms for each row execute function public.server_times();
revoke all on function public.server_times() from public, anon, authenticated;
notify pgrst, 'reload schema';
