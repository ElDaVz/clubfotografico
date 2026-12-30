#!/bin/sh
# Copies the database to private storage. Run daily from this folder's server.
set -eu
cd "$(dirname "$0")"
umask 077
copy=$(mktemp)
trap 'rm -f "$copy"' EXIT
compose() { docker compose --env-file production.env "$@"; }
# A complete local file first, so an interrupted copy is never uploaded.
compose exec -T postgres pg_dump -U club -d clubfotografico -Fc >"$copy"
compose run --rm -T --no-deps worker node --import tsx scripts/backup.ts save <"$copy"
