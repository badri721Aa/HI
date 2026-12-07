#!/usr/bin/env bash
# One-command backend test for supabase/migrations/002_chess.sql.
#
#   bash scripts/chess-tests/run.sh
#
# Creates a throwaway local PostgreSQL cluster (with the real pg_cron if it is
# installed), loads the Supabase stub, applies the chess migration TWICE
# (idempotency), runs test.sql and tears everything down. Never touches any
# remote database. Exit code 0 = all tests passed.
#
# Needs: PostgreSQL server binaries (apt-get install -y postgresql) and,
# ideally, pg_cron (apt-get install -y postgresql-<major>-cron).
set -euo pipefail

HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
MIGRATION="$ROOT/supabase/migrations/002_chess.sql"

PGBIN="${PGBIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}"
if [ -z "$PGBIN" ] || [ ! -x "$PGBIN/initdb" ]; then
  echo "PostgreSQL server binaries not found (set PGBIN or apt-get install -y postgresql)" >&2
  exit 2
fi
PGMAJOR="$("$PGBIN/pg_ctl" --version | sed -E 's/[^0-9]*([0-9]+).*/\1/')"
PKGLIB="$("$PGBIN/pg_config" --pkglibdir 2>/dev/null || echo "/usr/lib/postgresql/$PGMAJOR/lib")"

PORT="${PORT:-55432}"
DB=chess_test
WORK="$(mktemp -d /tmp/chess-pg.XXXXXX)"
DATA="$WORK/data"
SOCK="$WORK/sock"
LOG="$WORK/server.log"
mkdir -p "$SOCK"

# The server refuses to run as root: run the cluster as the postgres user.
as_pg() {
  if [ "$(id -u)" = "0" ]; then runuser -u postgres -- "$@"; else "$@"; fi
}
if [ "$(id -u)" = "0" ]; then chown -R postgres "$WORK"; fi

cleanup() {
  as_pg "$PGBIN/pg_ctl" -D "$DATA" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$WORK"
}
trap cleanup EXIT

CRON_OPTS=""
CRON_STUB=""
if [ -f "$PKGLIB/pg_cron.so" ]; then
  CRON_OPTS="-c shared_preload_libraries=pg_cron -c cron.database_name=$DB -c cron.use_background_workers=on -c max_worker_processes=16"
  echo "• pg_cron: real extension ($PKGLIB/pg_cron.so)"
else
  CRON_STUB=1
  echo "• pg_cron: not installed, using the stub from supabase-stub.sql"
fi

as_pg "$PGBIN/initdb" -D "$DATA" -U postgres -A trust --no-sync >/dev/null
as_pg "$PGBIN/pg_ctl" -D "$DATA" -l "$LOG" -w -o "-p $PORT -k $SOCK -c listen_addresses='' -c fsync=off -c timezone=UTC $CRON_OPTS" start >/dev/null
echo "• cluster up on $SOCK:$PORT ($("$PGBIN/postgres" --version))"

PSQL=("$PGBIN/psql" -X -q -h "$SOCK" -p "$PORT" -U postgres -v ON_ERROR_STOP=1)
"${PSQL[@]}" -d postgres -c "CREATE DATABASE $DB" >/dev/null

if [ -n "$CRON_STUB" ]; then
  "${PSQL[@]}" -d "$DB" -v cron_stub=1 -f "$HERE/supabase-stub.sql" >/dev/null
  STRIPPED="$WORK/002_chess.nocron.sql"
  grep -v -i '^CREATE EXTENSION IF NOT EXISTS pg_cron' "$MIGRATION" > "$STRIPPED"
  MIGRATION="$STRIPPED"
else
  "${PSQL[@]}" -d "$DB" -f "$HERE/supabase-stub.sql" >/dev/null
fi
echo "• supabase stub loaded"

"${PSQL[@]}" -d "$DB" -f "$MIGRATION" >/dev/null
echo "• migration applied (1st run)"
"${PSQL[@]}" -d "$DB" -f "$MIGRATION" >/dev/null
echo "• migration applied (2nd run — idempotent)"

set +e
"${PSQL[@]}" -d "$DB" -v cron_real="$([ -z "$CRON_STUB" ] && echo 1 || echo 0)" -f "$HERE/test.sql"
STATUS=$?
set -e
if [ $STATUS -ne 0 ]; then
  echo "✗ test.sql aborted with an unexpected SQL error (exit $STATUS)" >&2
  exit 1
fi

FAILED="$("${PSQL[@]}" -d "$DB" -At -c "SELECT count(*) FROM t.results WHERE NOT pass")"
TOTAL="$("${PSQL[@]}" -d "$DB" -At -c "SELECT count(*) FROM t.results")"
if [ "$FAILED" != "0" ]; then
  echo "✗ $FAILED of $TOTAL checks failed" >&2
  exit 1
fi
echo "✓ all $TOTAL checks passed"
