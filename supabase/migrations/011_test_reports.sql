-- Problem reports from the test table (test.html). Phones and visitors can only send, never read:
-- RLS is on without policies, and the only way in is submit_test_report.
create table if not exists public.test_reports (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind text not null check (length(kind) <= 40),
  message text not null check (length(message) <= 1000),
  detail jsonb not null default '{}'::jsonb,
  status text not null default 'ny'
);
alter table public.test_reports enable row level security;
revoke all on public.test_reports from anon, authenticated;

create or replace function public.submit_test_report(p_kind text, p_message text, p_detail jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if octet_length(coalesce(p_detail, '{}'::jsonb)::text) > 40000 then raise exception 'report too big'; end if;
  delete from public.test_reports where created_at < now() - interval '30 days';
  if (select count(*) from public.test_reports) >= 500 then raise exception 'too many reports'; end if;
  insert into public.test_reports (kind, message, detail)
  values (left(coalesce(nullif(p_kind, ''), 'ukendt'), 40), left(coalesce(p_message, ''), 1000), coalesce(p_detail, '{}'::jsonb));
  return true;
end $$;
revoke all on function public.submit_test_report(text, text, jsonb) from public;
grant execute on function public.submit_test_report(text, text, jsonb) to anon;
