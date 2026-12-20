create table public.answers (
  room_code text references public.rooms(code) on delete cascade,
  round int not null,
  player_id uuid not null,
  value text not null check (length(value) <= 200),
  primary key (room_code, round, player_id)
);
alter table public.answers enable row level security;
create policy answers_all on public.answers for all to anon using (true) with check (true);
alter publication supabase_realtime add table public.answers;
