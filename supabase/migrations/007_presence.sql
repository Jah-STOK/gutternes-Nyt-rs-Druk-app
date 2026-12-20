-- Tilstedeværelse: hver telefon "banker" hvert 20. sekund mens appen er synlig.
-- Klienten regner "væk" (>60 s) og "værten væk" (>30 s) ud fra last_seen; rækker ældre end 10 min ryddes af værten.
alter table public.players add column if not exists last_seen timestamptz not null default now();
create index if not exists players_room_last_seen_idx on public.players (room_code, last_seen);

-- Hjerteslag. Kun last_seen røres; en række der allerede er ryddet genoplives ikke.
create or replace function public.touch_player(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update public.players set last_seen = now() where id = p_id;
$$;

-- Sletter spillere i rummet der ikke er set i 10 minutter. Returnerer antal slettede.
create or replace function public.prune_players(p_code text) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from public.players
   where room_code = p_code and last_seen < now() - interval '10 minutes';
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on function public.touch_player(uuid) to anon;
grant execute on function public.prune_players(text) to anon;
