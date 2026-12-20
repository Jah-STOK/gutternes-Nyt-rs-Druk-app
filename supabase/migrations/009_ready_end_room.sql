-- 009: "Klar ✓" (alle skal trykke videre) + afslut spillet = rummet slettes.

-- 1) ready: én række pr. (rum, runde, spiller). Rydder sig selv ved rummets sletning.
create table if not exists public.ready (
  room_code text not null references public.rooms(code) on delete cascade,
  round int not null,
  player_id uuid not null,
  primary key (room_code, round, player_id)
);
alter table public.ready enable row level security;
drop policy if exists ready_all on public.ready;
create policy ready_all on public.ready for all to anon using (true) with check (true);
alter publication supabase_realtime add table public.ready;

-- FK'erne players/votes/answers har allerede "on delete cascade" (001/002); gentaget her så det er eksplicit.
-- (ingen ændring nødvendig)

-- 2) updated_at: sidste aktivitet i rummet (hver tilstandsskrivning), bruges til oprydning.
alter table public.rooms add column if not exists updated_at timestamptz not null default now();
create or replace function public.rooms_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists rooms_touch on public.rooms;
create trigger rooms_touch before update on public.rooms
  for each row execute function public.rooms_touch();

-- Rum uden aktivitet i 12 timer slettes (var 3 dage), når et nyt rum oprettes.
create or replace function public.cleanup_old_rooms() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from public.rooms where updated_at < now() - interval '12 hours';
  return new;
end $$;

-- 3) Værten afslutter spillet: slet rummet (og via cascade spillere, stemmer, svar, klar).
--    Kun værten (rooms.host_id) og kun når staten allerede står på 'ended'.
create or replace function public.end_room(p_code text, p_player uuid) returns boolean
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from public.rooms
   where code = p_code and host_id = p_player and state->>'phase' = 'ended';
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.end_room(text, uuid) from public;
grant execute on function public.end_room(text, uuid) to anon;

-- 4) prune_players: når ingen spillere er tilbage, slettes rummet også (efter 1 min, så et nyt rum ikke forsvinder).
create or replace function public.prune_players(p_code text) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from public.players
   where room_code = p_code
     and (last_seen < now() - interval '10 minutes' or closing_at < now() - interval '20 seconds');
  get diagnostics n = row_count;
  if not exists (select 1 from public.players where room_code = p_code) then
    delete from public.rooms where code = p_code and created_at < now() - interval '1 minute';
  end if;
  return n;
end $$;
grant execute on function public.prune_players(text) to anon;
