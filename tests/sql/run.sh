#!/usr/bin/env bash
# Führt alle Migrationen + Datenbank-Tests gegen eine leere Postgres-Datenbank aus.
# Nutzung: PGHOST=… PGPORT=… PGUSER=postgres ./tests/sql/run.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
DB=stempel_test_$$
psql -q -c "create database $DB" postgres
trap 'psql -q -c "drop database if exists $DB" postgres' EXIT
run() { psql -q -v ON_ERROR_STOP=1 -d "$DB" "$@"; }
run -f tests/sql/bootstrap.sql
for f in supabase/migrations/0*.sql; do
  case "$f" in *storage*) continue ;; esac   # Storage gibt es nur in Supabase
  run -f "$f"
done
run -f tests/sql/features.test.sql
