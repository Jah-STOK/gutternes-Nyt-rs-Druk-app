create table public.rooms (
  code text primary key,
  host_id uuid not null,
  state jsonb not null default '{}',
  created_at timestamptz default now()
);

create table public.players (
  id uuid primary key,
  room_code text references public.rooms(code) on delete cascade,
  name text not null,
  joined_at timestamptz default now(),
  unique (room_code, name)
);

create table public.votes (
  room_code text references public.rooms(code) on delete cascade,
  round int,
  voter_id uuid,
  target_id uuid,
  primary key (room_code, round, voter_id)
);

create table public.custom_cards (
  id uuid primary key default gen_random_uuid(),
  deck text not null,
  type text not null check (type in ('mest','udfordring','aldrig','regel')),
  text text not null,
  created_at timestamptz default now()
);

alter table public.rooms enable row level security;
alter table public.players enable row level security;
alter table public.votes enable row level security;
alter table public.custom_cards enable row level security;

create policy rooms_all on public.rooms for all to anon using (true) with check (true);
create policy players_all on public.players for all to anon using (true) with check (true);
create policy votes_all on public.votes for all to anon using (true) with check (true);
-- custom_cards: deliberately no anon policies; access only via RPCs below.

create function public.list_cards(p_deck text)
returns setof public.custom_cards
language plpgsql security definer set search_path = public as $$
begin
  if length(p_deck) < 6 then raise exception 'deck password too short'; end if;
  return query select * from public.custom_cards where deck = p_deck order by created_at;
end $$;

create function public.add_card(p_deck text, p_type text, p_text text)
returns public.custom_cards
language plpgsql security definer set search_path = public as $$
declare r public.custom_cards;
begin
  if length(p_deck) < 6 then raise exception 'deck password too short'; end if;
  insert into public.custom_cards (deck, type, text) values (p_deck, p_type, p_text) returning * into r;
  return r;
end $$;

create function public.delete_card(p_deck text, p_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if length(p_deck) < 6 then raise exception 'deck password too short'; end if;
  delete from public.custom_cards where id = p_id and deck = p_deck;
end $$;

revoke all on function public.list_cards(text), public.add_card(text, text, text), public.delete_card(text, uuid) from public;
grant execute on function public.list_cards(text), public.add_card(text, text, text), public.delete_card(text, uuid) to anon;

alter publication supabase_realtime add table public.rooms, public.players, public.votes;
