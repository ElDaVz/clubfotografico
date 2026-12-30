# Production server

One small Linux server runs the site, photo worker, PostgreSQL and Caddy (HTTPS) from `compose.yml`. Photographs and database copies live in a private Cloudflare R2 bucket. The [delivery specification](../specs/delivery.md) defines the release rules.

## Memory

The services fit a 2 GB server with 2 GB of swap as a safety margin. A rehearsal measured peaks of 216 MB (site), 99 MB (PostgreSQL) and 33 MB (Caddy); the worker needs about 1080 MB for a rotated 100-megapixel photograph.

## Start

1. Copy this folder to the server and `production.env.example` to `production.env`; run `chmod 600 production.env` and fill it in there. Never commit it.
2. Run `docker compose --env-file production.env up -d`. Migrations finish before the site starts.
3. Create the administrator interactively: `docker compose --env-file production.env run --rm app node --import tsx scripts/bootstrap-admin.ts`.
4. Check `https://<domain>/api/health`: it returns `{"status":"ok"}`.

## Load a month judged outside the system

Follow the [imported month rules](../specs/publishing.md#imported-months). Keep the folder outside the repository, which is public:

- `fotos/`: the JPEG photographs.
- `lista.csv`: one row per photograph, from [the template](../templates/galeria.csv). Leave `autor` empty when unknown, write `sí` in `titulo_provisional` for proposed titles, and mark one `foto_del_mes`.
- `mes.json`: `{"titulo":"…","temporada":2026,"jornada":10,"divisiones":{"Master":{"tema":"…","categoria":"color"}}}`, with every division used and `color` or `bn`.

Review and publish locally first: `node --env-file=.env --import tsx scripts/import-month.ts <folder>` only reviews; add `--publish --admin <username>` to publish, and `--approved-titles` once the club approves the proposed titles.

On the server, copy the folder to `mes/` beside `compose.yml`, make it readable (`chmod -R a+rX mes`), and run the same options:

`docker compose --env-file production.env run --rm -v ./mes:/mes:ro worker node --import tsx scripts/import-month.ts /mes`

Remove `mes/` from the server afterwards. To correct a credit, change the list and publish the complete folder again.

## Update and return to an earlier version

Every `main` commit that passes all checks publishes an image tagged with its full commit SHA. On the server:

1. Run `./backup.sh`.
2. Set `APP_IMAGE=ghcr.io/eldavz/clubfotografico:<commit>` in `production.env`.
3. Run `docker compose --env-file production.env pull`, then `docker compose --env-file production.env up -d`, and check `/api/health`.

When a release changes `compose.yml`, `Caddyfile` or the scripts in this folder, copy them to the server before step 3. A new `Caddyfile` also needs `docker compose --env-file production.env restart proxy`.

To return, set the previous commit and repeat step 3. Migrations are not undone, so they must stay compatible with the preceding version. Avoid updates during judging.

## Database copies

- `./backup.sh` stores a copy under `backups/` in the bucket and removes those older than 30 days. Schedule it daily.
- `docker compose --env-file production.env run --rm worker node --import tsx scripts/backup.ts list` lists them.
- `./restore.sh <new_database> [copy]` restores the latest or named copy into a new database and never overwrites the current one.

Copies do not include photographs, which are already outside the server under the [retention rules](../specs/media.md).
