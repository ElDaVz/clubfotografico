# Architecture

Status: accepted technical direction; implementation pending. See the [specification index](specs/README.md) and [contributor guide](AGENTS.md).

## Technical decisions

- TypeScript in strict mode, React, and Next.js App Router for the public site, member area, mobile judging, and administration.
- PostgreSQL for relational data, transactions, constraints, and audit records; Drizzle for typed access and versioned SQL migrations.
- S3-compatible object storage for JPEG files and derivatives, initially Cloudflare R2 Standard. Store object keys and metadata in PostgreSQL, not image binaries or expiring signed URLs.
- Sharp for controlled image processing. Preserve submissions separately from public derivatives; judging resolution and color handling require approval before implementation.
- One modular application initially. Hosting, authentication library/provider, application test tooling, and deployment infrastructure remain undecided.

Pin supported package versions and the Node runtime when scaffolding. Commit the package lockfile; do not depend on floating latest versions.

## Module boundaries

| Module | Owns |
| --- | --- |
| Membership | Members, roles, division assignments, season changes |
| Competitions | Seasons, monthly events, themes, entries, deadlines |
| Judging | Judge access, sessions, rounds, votes, advancement, tie rounds |
| Standings | Participation and award ledger, rankings, filters |
| Awards | Foto del mes, Master Shot, foto del año eligibility |
| Media | Upload lifecycle, metadata, private files, public derivatives |
| Publishing | Approved public results, landing page content, contact flow |

The proposed source root is `src/`: `app/` handles routes and delivery, `modules/` contains modules, and `shared/` holds genuinely shared infrastructure. This layout is planned, not existing code. Modules expose explicit application services; one module must not mutate another module's tables directly.

## Data and consistency

Judging scores and league points are separate records. Store votes by judge, photo, and round with uniqueness constraints. New rounds create new vote sets; never erase earlier votes to reset scores. Record rule versions and explicit administrator decisions so results are reproducible.

Use database transactions and concurrency control for round closure, advancement, award posting, and publication. Reject stale or duplicate operations; retrying publication or point posting must not duplicate results. Enforce permissions and lifecycle state on the server.

Persist current state and an append-only audit history of consequential actions, including corrections. Full event sourcing is not required. Preserve historical division assignments. Use explicit event dates in `America/Guatemala` and timezone-aware stored timestamps.

## Media and public access

Authorize bounded uploads and validate the actual decoded image. Keep submissions private; grant scoped access to authorized judges and members. Publish only approved derivatives. Uploading and processing failures must not create eligible broken entries. See [media](specs/media.md) and [publishing](specs/publishing.md).

## Delivery

Use the [delivery specification](specs/delivery.md). Hosting must support candidate health checks, controlled promotion, and application rollback before production release. Provider selection and operational procedures remain pending; no availability guarantee is claimed.
