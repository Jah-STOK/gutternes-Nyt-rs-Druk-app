-- 1) Kortstokkens kodeord gemmes ikke længere i klartekst: kun en (saltet) SHA-256 ligger i databasen.
--    Klienten sender stadig kodeordet; funktionerne hasher det, så eksisterende kortstokke virker uændret.
create or replace function public.deck_key(p_deck text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest('gutternes-nytaar:' || p_deck, 'sha256'), 'hex');
$$;
revoke all on function public.deck_key(text) from public, anon, authenticated;

-- Eksisterende kort: klartekst → hash (en hash er altid 64 hex-tegn, så den hashes ikke to gange).
update public.custom_cards set deck = public.deck_key(deck) where deck !~ '^[0-9a-f]{64}$';

create or replace function public.list_cards(p_deck text)
returns setof public.custom_cards
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(length(p_deck), 0) < 10 then raise exception 'deck password too short'; end if;
  return query select id, ''::text as deck, type, text, created_at
    from public.custom_cards where deck = public.deck_key(p_deck) order by created_at;
end $$;

create or replace function public.add_card(p_deck text, p_type text, p_text text)
returns public.custom_cards
language plpgsql security definer set search_path = public as $$
declare r public.custom_cards; k text := public.deck_key(p_deck);
begin
  if coalesce(length(p_deck), 0) < 10 then raise exception 'deck password too short'; end if;
  if (select count(*) from public.custom_cards where deck = k) >= 300 then
    raise exception 'too many cards';
  end if;
  insert into public.custom_cards (deck, type, text) values (k, p_type, p_text) returning * into r;
  r.deck := '';
  return r;
end $$;

create or replace function public.delete_card(p_deck text, p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(length(p_deck), 0) < 10 then raise exception 'deck password too short'; end if;
  delete from public.custom_cards where id = p_id and deck = public.deck_key(p_deck);
end $$;

-- 2) Værtsrollen kan ikke længere overtages med en direkte update: kun via claim_host,
--    og kun når den gamle vært er væk (ingen række, lukket, eller ikke set i 25 s), og kun én ad gangen.
create or replace function public.rooms_host_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.host_id is distinct from old.host_id and current_user in ('anon', 'authenticated') then
    raise exception 'host can only change via claim_host';
  end if;
  return new;
end $$;
drop trigger if exists rooms_host_guard on public.rooms;
create trigger rooms_host_guard before update on public.rooms
  for each row execute function public.rooms_host_guard();

create or replace function public.claim_host(p_code text, p_player uuid, p_old_host uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not exists (select 1 from public.players where room_code = p_code and id = p_player) then return false; end if;
  update public.rooms r set host_id = p_player
   where r.code = p_code and r.host_id = p_old_host and p_old_host <> p_player
     and not exists (
       select 1 from public.players h
        where h.room_code = p_code and h.id = p_old_host
          and h.closing_at is null and h.last_seen > now() - interval '25 seconds');
  get diagnostics n = row_count;
  return n = 1;
end $$;
grant execute on function public.claim_host(text, uuid, uuid) to anon;
