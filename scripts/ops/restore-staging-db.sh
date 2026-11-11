#!/bin/sh
# Intentionally hard-coded to FRAMEWISE STAGING DB only. Called after app stop.
set -eu
name="${1:?pass archive filename}"
case "$name" in
  framewise-stage-[0-9]*.dump) ;;
  *) echo "Refusing non-staging archive" >&2; exit 1 ;;
esac
pg_restore --list "/backups/$name" >/dev/null
psql -d postgres -v ON_ERROR_STOP=1 -c 'DROP DATABASE IF EXISTS framewise_stage WITH (FORCE)'
psql -d postgres -v ON_ERROR_STOP=1 -c 'CREATE DATABASE framewise_stage OWNER framewise_stage'
pg_restore -d framewise_stage --no-owner --no-acl --exit-on-error "/backups/$name"
