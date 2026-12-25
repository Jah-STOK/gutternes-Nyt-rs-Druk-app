-- 1) Den offentlige nøgle får kun de rettigheder, spillet bruger. Rollen "authenticated" bruges slet ikke (ingen logger ind).
revoke all on public.rooms, public.players, public.votes, public.answers, public.ready, public.custom_cards, public.test_reports
  from anon, authenticated;
grant select, insert, update on public.rooms to anon;
grant select, insert, update, delete on public.players, public.votes, public.answers, public.ready to anon;

revoke all on function public.list_cards(text), public.add_card(text, text, text), public.delete_card(text, uuid),
  public.touch_player(uuid), public.mark_closing(uuid), public.prune_players(text), public.end_room(text, uuid),
  public.claim_host(text, uuid, uuid), public.submit_test_report(text, text, jsonb) from public, authenticated;
grant execute on function public.list_cards(text), public.add_card(text, text, text), public.delete_card(text, uuid),
  public.touch_player(uuid), public.mark_closing(uuid), public.prune_players(text), public.end_room(text, uuid),
  public.claim_host(text, uuid, uuid), public.submit_test_report(text, text, jsonb) to anon;

-- 2) Tæller pr. internetforbindelse og 10 minutter. Adressen gemmes kun som hash og ryddes efter en time.
--    Hele festen sidder på samme wifi, så grænserne er sat højt: de rammer kun programmer, ikke gæster.
create table if not exists public.rate_limits (
  who text not null,
  kind text not null,
  slot timestamptz not null,
  n integer not null default 1,
  primary key (who, kind, slot)
);
alter table public.rate_limits enable row level security;
revoke all on public.rate_limits from anon, authenticated;

create or replace function public.rate_who() returns text
language plpgsql stable set search_path = public, extensions as $$
declare h jsonb := nullif(current_setting('request.headers', true), '')::jsonb; ip text;
begin
  ip := coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1));
  if coalesce(ip, '') = '' then return null; end if;
  return encode(extensions.digest('gutternes-rate:' || ip, 'sha256'), 'hex');
end $$;

create or replace function public.rate_slot() returns timestamptz
language sql stable set search_path = public as $$
  select date_bin('10 minutes', now(), timestamptz '2026-01-01');
$$;

create or replace function public.rate_count(p_kind text) returns integer
language sql stable set search_path = public as $$
  select coalesce((select n from public.rate_limits where who = public.rate_who() and kind = p_kind and slot = public.rate_slot()), 0);
$$;

create or replace function public.rate_hit(p_kind text) returns integer
language plpgsql set search_path = public as $$
declare w text := public.rate_who(); r integer;
begin
  if w is null then return 0; end if;
  delete from public.rate_limits where slot < now() - interval '1 hour';
  insert into public.rate_limits as t (who, kind, slot) values (w, p_kind, public.rate_slot())
    on conflict (who, kind, slot) do update set n = t.n + 1
    returning t.n into r;
  return r;
end $$;
revoke all on function public.rate_who(), public.rate_slot(), public.rate_count(text), public.rate_hit(text)
  from public, anon, authenticated;

-- 3) Gæt på kodeord til "Vores kort": højst 100 forkerte pr. 10 minutter.
create or replace function public.list_cards(p_deck text)
returns setof public.custom_cards
language plpgsql security definer set search_path = public as $$
declare k text := public.deck_key(p_deck);
begin
  if coalesce(length(p_deck), 0) < 10 then raise exception 'deck password too short'; end if;
  if public.rate_count('deck') >= 100 then raise exception 'For mange forsøg – vent 10 minutter'; end if;
  if not exists (select 1 from public.custom_cards where deck = k) then
    perform public.rate_hit('deck');
    return;
  end if;
  return query select id, ''::text as deck, type, text, created_at
    from public.custom_cards where deck = k order by created_at;
end $$;

-- 4) Nye rum: højst 200 pr. 10 minutter. Nye egne kort: højst 300.
create or replace function public.rooms_rate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.rate_hit('room') > 200 then raise exception 'For mange nye rum – vent 10 minutter'; end if;
  return new;
end $$;
revoke all on function public.rooms_rate() from public, anon, authenticated;
drop trigger if exists rooms_rate on public.rooms;
create trigger rooms_rate before insert on public.rooms
  for each row execute function public.rooms_rate();

create or replace function public.custom_cards_rate() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.rate_hit('card') > 300 then raise exception 'For mange nye kort – vent 10 minutter'; end if;
  return new;
end $$;
revoke all on function public.custom_cards_rate() from public, anon, authenticated;
drop trigger if exists custom_cards_rate on public.custom_cards;
create trigger custom_cards_rate before insert on public.custom_cards
  for each row execute function public.custom_cards_rate();
