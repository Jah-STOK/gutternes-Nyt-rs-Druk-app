-- 1) Med den offentlige nøgle kan man kun ændre eller slette én række ad gangen. Appen gør aldrig andet;
--    uden spærringen kunne ét kald slette alle spillere i alle rum. Databasens egne funktioner er ikke omfattet.
create or replace function public.one_row_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if current_user in ('anon', 'authenticated') and (select count(*) from (select 1 from touched limit 2) x) > 1 then
    raise exception 'only one row at a time';
  end if;
  return null;
end $$;

do $$
declare t text;
begin
  foreach t in array array['rooms', 'players', 'votes', 'answers', 'ready'] loop
    execute format('drop trigger if exists one_row_update on public.%I', t);
    execute format('create trigger one_row_update after update on public.%I referencing old table as touched for each statement execute function public.one_row_guard()', t);
    execute format('drop trigger if exists one_row_delete on public.%I', t);
    execute format('create trigger one_row_delete after delete on public.%I referencing old table as touched for each statement execute function public.one_row_guard()', t);
  end loop;
end $$;

-- 2) Triggerfunktioner skal ikke kunne kaldes udefra (triggerne virker stadig).
revoke all on function public.one_row_guard(), public.cleanup_old_rooms(), public.enforce_player_cap(),
  public.rooms_touch(), public.rooms_host_guard() from public, anon, authenticated;
