#!/bin/sh
# Restores a copy into a NEW database, leaving the current one untouched:
# ./restore.sh <new_database> [backups/copy.dump]
set -eu
cd "$(dirname "$0")"
umask 077
target=${1:?Indica el nombre de la base nueva}
case $target in *[!a-z0-9_]* | clubfotografico)
  echo "Usa un nombre nuevo con minúsculas, números o guion bajo." >&2
  exit 1
  ;;
esac
copy=$(mktemp)
trap 'rm -f "$copy"' EXIT
compose() { docker compose --env-file production.env "$@"; }
compose run --rm -T --no-deps worker node --import tsx scripts/backup.ts read ${2:+"$2"} >"$copy"
compose exec -T postgres createdb -U club "$target"
compose exec -T postgres pg_restore -U club -d "$target" --exit-on-error <"$copy"
echo "Copia restaurada en la base $target."
