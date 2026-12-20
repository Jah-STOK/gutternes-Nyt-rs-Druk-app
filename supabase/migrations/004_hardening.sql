-- Hærdning efter sikkerhedsgennemgang (M1–M3). Proportionalt til et festspil.

-- M2: ingen kan slette rum via API'et; gamle rum ryddes op ved oprettelse af nye.
drop policy if exists rooms_all on public.rooms;
create policy rooms_select on public.rooms for select to anon using (true);
create policy rooms_insert on public.rooms for insert to anon with check (true);
create policy rooms_update on public.rooms for update to anon using (true) with check (true);

create or replace function public.cleanup_old_rooms() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.rooms where created_at < now() - interval '3 days';
  return new;
end $$;
drop trigger if exists rooms_cleanup on public.rooms;
create trigger rooms_cleanup after insert on public.rooms
  for each statement execute function public.cleanup_old_rooms();

-- M3: størrelsesgrænser på serveren.
alter table public.rooms add constraint rooms_code_len check (length(code) between 4 and 6);
alter table public.rooms add constraint rooms_state_size check (pg_column_size(state) < 262144);
alter table public.players add constraint players_name_len check (length(name) between 1 and 24);
alter table public.custom_cards add constraint custom_cards_text_len check (length(text) between 1 and 300);
alter table public.custom_cards add constraint custom_cards_deck_len check (length(deck) between 10 and 100);

create or replace function public.enforce_player_cap() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.players where room_code = new.room_code and id <> new.id) >= 20 then
    raise exception 'Rummet er fuldt (max 20)';
  end if;
  return new;
end $$;
drop trigger if exists players_cap on public.players;
create trigger players_cap before insert on public.players
  for each row execute function public.enforce_player_cap();

-- M1: kodeord mindst 10 tegn på serveren, null-sikkert, og max 300 kort pr. kortstok.
create or replace function public.list_cards(p_deck text)
returns setof public.custom_cards
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(length(p_deck), 0) < 10 then raise exception 'deck password too short'; end if;
  return query select * from public.custom_cards where deck = p_deck order by created_at;
end $$;

create or replace function public.add_card(p_deck text, p_type text, p_text text)
returns public.custom_cards
language plpgsql security definer set search_path = public as $$
declare r public.custom_cards;
begin
  if coalesce(length(p_deck), 0) < 10 then raise exception 'deck password too short'; end if;
  if (select count(*) from public.custom_cards where deck = p_deck) >= 300 then
    raise exception 'too many cards';
  end if;
  insert into public.custom_cards (deck, type, text) values (p_deck, p_type, p_text) returning * into r;
  return r;
end $$;

create or replace function public.delete_card(p_deck text, p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(length(p_deck), 0) < 10 then raise exception 'deck password too short'; end if;
  delete from public.custom_cards where id = p_id and deck = p_deck;
end $$;
