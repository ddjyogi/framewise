#!/bin/sh
# Container-internal binary-safe pg_dump. No stdout dumps, no credentials logged.
set -eu
name="${1:?pass archive filename}"
case "$name" in
  framewise-stage-[0-9]*.dump|framewise-production-[0-9]*.dump) ;;
  *) echo "Invalid backup name" >&2; exit 1 ;;
esac
# Prisma appends schema=public, which libpq/pg_dump does not accept.
dsn=$(printf '%s' "$DATABASE_URL" | sed -e 's/[?]schema=[^&]*&/?/' -e 's/[&]schema=[^&]*//' -e 's/[?]schema=[^&]*$//')
umask 077
pg_dump --dbname="$dsn" --format=custom --no-owner --no-acl --file="/backups/$name"
pg_restore --list "/backups/$name" >/dev/null
