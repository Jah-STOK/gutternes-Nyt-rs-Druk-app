-- Prøver rettigheder og grænser fra migration 013 på den LOKALE kopi. Alt rulles tilbage.
--   psql -h /tmp -p 5499 -U postgres -v ON_ERROR_STOP=1 -q -f overdragelse/test/lokal/graenser.sql
begin;
insert into public.custom_cards (deck, type, text) values (public.deck_key('rigtigt-kodeord'), 'hvem', 'Test?');
set local role anon;
select set_config('request.headers', '{"cf-connecting-ip":"203.0.113.7"}', true) \g /dev/null
do $$
declare t text; n int;
begin
  foreach t in array array['truncate public.players', 'delete from public.rooms', 'select * from public.custom_cards', 'select * from public.rate_limits',
    'select * from public.test_reports', 'select public.rate_hit(''deck'')', 'select public.deck_key(''x'')'] loop
    begin execute t; raise exception 'FEJL: tilladt: %', t; exception when insufficient_privilege then null; end;
  end loop;
  for i in 1..100 loop select count(*) into n from public.list_cards('forkert-kode-' || i); if n <> 0 then raise exception 'FEJL: kort vist'; end if; end loop;
  begin perform public.list_cards('rigtigt-kodeord'); raise exception 'FEJL: ingen grænse for gæt'; exception when raise_exception then if sqlerrm not like 'For mange%' then raise; end if; end;
  perform set_config('request.headers', '{"cf-connecting-ip":"203.0.113.8"}', true);
  select count(*) into n from public.list_cards('rigtigt-kodeord'); if n <> 1 then raise exception 'FEJL: rigtigt kodeord virker ikke'; end if;
  for i in 1..200 loop insert into public.rooms (code, host_id) values ('T' || lpad(i::text, 4, '0'), gen_random_uuid()); end loop;
  begin insert into public.rooms (code, host_id) values ('T9999', gen_random_uuid()); raise exception 'FEJL: ingen grænse for rum'; exception when raise_exception then if sqlerrm not like 'For mange%' then raise; end if; end;
  raise notice 'ALT OK';
end $$;
rollback;
