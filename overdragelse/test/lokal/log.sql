create schema rig;
create table rig.log(id bigserial primary key, tx xid8 default pg_current_xact_id(), tbl text, op text, n jsonb, o jsonb);
create function rig.f() returns trigger language plpgsql security definer as $$ begin
 insert into rig.log(tbl,op,n,o) values (tg_table_name,tg_op,case when tg_op<>'DELETE' then to_jsonb(new) end,case when tg_op='DELETE' then to_jsonb(old) end); return null; end $$;
