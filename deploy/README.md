# Production server

One small Linux server runs the site, photo worker, PostgreSQL and Caddy (HTTPS) from `compose.yml`. Photographs and database copies live in a private Cloudflare R2 bucket. The [delivery specification](../specs/delivery.md) defines the release rules.

## Memory

The services fit a 2 GB server with 2 GB of swap as a safety margin. A rehearsal measured peaks of 216 MB (site), 99 MB (PostgreSQL) and 33 MB (Caddy); the worker needs about 1080 MB for a rotated 100-megapixel photograph.

## Start

1. Copy this folder to the server and `production.env.example` to `production.env`; run `chmod 600 production.env` and fill it in there. Never commit it.
2. Run `docker compose --env-file production.env up -d`. Migrations finish before the site starts.
3. Create the administrator interactively: `docker compose --env-file production.env run --rm app node --import tsx scripts/bootstrap-admin.ts`.
4. Check `https://<domain>/api/health`: it returns `{"status":"ok"}`.

## Update and return to an earlier version

Every `main` commit that passes all checks publishes an image tagged with its full commit SHA. On the server:

1. Run `./backup.sh`.
2. Set `APP_IMAGE=ghcr.io/eldavz/clubfotografico:<commit>` in `production.env`.
3. Run `docker compose --env-file production.env pull`, then `docker compose --env-file production.env up -d`, and check `/api/health`.

To return, set the previous commit and repeat step 3. Migrations are not undone, so they must stay compatible with the preceding version. Avoid updates during judging.

## Database copies

- `./backup.sh` stores a copy under `backups/` in the bucket and removes those older than 30 days. Schedule it daily.
- `docker compose --env-file production.env run --rm worker node --import tsx scripts/backup.ts list` lists them.
- `./restore.sh <new_database> [copy]` restores the latest or named copy into a new database and never overwrites the current one.

Copies do not include photographs, which are already outside the server under the [retention rules](../specs/media.md).
