#!/bin/bash
# Local copy of the game's database for tests: Postgres 16 with the real migrations, and a small stand-in for Supabase.
# Run once per machine from the repo root. Everything it makes lies in /tmp. See README.md.
set -e
HERE=$(cd "$(dirname "$0")" && pwd); REPO=$(cd "$HERE/../../.." && pwd); B=/usr/lib/postgresql/16/bin
mkdir -p /tmp/rig; mkdir /tmp/pgdata; chown postgres /tmp/pgdata
su postgres -c "$B/initdb -D /tmp/pgdata -A trust >/dev/null; $B/pg_ctl -D /tmp/pgdata -o '-p 5499 -k /tmp -c fsync=off' -l /tmp/pgdata/log -w start"
P="psql -h /tmp -p 5499 -U postgres -v ON_ERROR_STOP=1 -q"
$P -c "create role anon" -c "create role authenticated" -c "create schema extensions" -c "create extension pgcrypto schema extensions" -c "create publication supabase_realtime" -c "grant usage on schema public, extensions to anon" -c "alter default privileges in schema public grant all on tables to anon"
for f in "$REPO"/supabase/migrations/*.sql; do $P -f "$f"; done
$P -f "$HERE/log.sql"
for t in rooms players votes answers ready; do $P -c "create trigger rig after insert or update or delete on public.$t for each row execute function rig.f()"; done
openssl req -x509 -newkey rsa:2048 -nodes -keyout /tmp/rig/key.pem -out /tmp/rig/cert.pem -days 30 -subj /CN=rig 2>/dev/null
npm install --prefix /tmp/rig --silent pg ws
echo "Klar. Start serveren: NODE_PATH=/tmp/rig/node_modules node $HERE/server.cjs"
