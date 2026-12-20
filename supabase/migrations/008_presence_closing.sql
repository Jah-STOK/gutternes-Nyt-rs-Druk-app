-- Reel lukning: pagehide markerer rækken som "closing" i stedet for at slette den (en reload udløser også pagehide).
-- Et hjerteslag nulstiller markeringen; prune_players sletter rækker der er lukket for >20 s siden.
alter table public.players add column if not exists closing_at timestamptz null;

-- touch_player returnerer nu serverens tid (klienten beregner ur-forskel ud fra den).
drop function if exists public.touch_player(uuid);
create function public.touch_player(p_id uuid) returns timestamptz
language plpgsql security definer set search_path = public as $$
begin
  update public.players set last_seen = now(), closing_at = null where id = p_id;
  return now();
end $$;

create or replace function public.mark_closing(p_id uuid) returns void
language sql security definer set search_path = public as $$
  update public.players set closing_at = now() where id = p_id;
$$;

create or replace function public.prune_players(p_code text) returns integer
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  delete from public.players
   where room_code = p_code
     and (last_seen < now() - interval '10 minutes' or closing_at < now() - interval '20 seconds');
  get diagnostics n = row_count;
  return n;
end $$;

grant execute on function public.touch_player(uuid) to anon;
grant execute on function public.mark_closing(uuid) to anon;
grant execute on function public.prune_players(text) to anon;
