# Architecture

Status: onboarding, event management, private uploads, division judging, Foto del mes and private league tables implemented; annual gala awards and results publication remain planned. See the [specification index](specs/README.md) and [contributor guide](AGENTS.md).

## Technical decisions

- TypeScript in strict mode, React, and Next.js App Router for the public site, member area, mobile judging, and administration.
- PostgreSQL for relational data, transactions, constraints, and audit records; Drizzle for typed access and versioned SQL migrations.
- S3-compatible object storage for JPEG files and derivatives, initially Cloudflare R2 Standard. Store object keys and metadata in PostgreSQL, not image binaries or expiring signed URLs.
- Sharp for controlled image processing. Preserve submissions separately from public derivatives; judging derivatives follow the approved full-resolution sRGB treatment in MED-12.
- One modular application initially. The [onboarding milestone](specs/onboarding.md) selects NextAuth.js v4 Credentials, Vitest, and Playwright for the first slice. Hosting and deployment infrastructure remain undecided.

Keep supported package versions and the Node runtime pinned. Maintain the committed package lockfile; do not depend on floating latest versions.

## Module boundaries

| Module | Owns |
| --- | --- |
| Authentication | Credentials, activation invitations, sessions, account recovery |
| Membership | Members, roles, division assignments, season changes |
| Competitions | Seasons, monthly events, themes, entries, deadlines |
| Judging | Judge access, sessions, rounds, votes, advancement, tie rounds |
| Standings | Participation and award ledger, rankings, filters |
| Awards | Foto del mes, Master Shot, foto del año eligibility |
| Media | Upload lifecycle, metadata, private files, public derivatives |
| Publishing | Approved public results, landing page content, contact flow |

The source root is `src/`: `app/` handles routes and delivery, `modules/` contains implemented authentication, membership, competition, media, judging, monthly award and standings services, and `shared/` holds database/audit infrastructure. Competition services own monthly drafts, announcement, schedules, and division themes; private submissions are implemented under EVT-19 through EVT-22; guided judging follows JDG-16 through JDG-21. Annual awards and results publication are planned rather than scaffolded. Route groups `(public)`, `(account)`, and `(admin)` separate public, member/account, and administrator layouts without changing account or API URLs. The `/home` and `/galeria` pages are currently static and independent of PostgreSQL, showing an explicitly credited archival highlight and empty result sections until the publication backend exists. Modules expose explicit application services; one module must not mutate another module's tables directly.

The first-slice credential adapter uses NextAuth.js v4 Credentials with encrypted JWT cookies. Protected operations reload account and membership status and compare credential versions, rather than trusting role claims in a cookie. PostgreSQL transactions serialize identity/roster writes using a transaction-scoped advisory lock, keeping invitation redemption, deactivation, and capacity checks consistent. Password hashing happens before acquiring that lock. This simple write boundary can be narrowed later if measured demand justifies it.

Event mutations lock the event row, revalidate administrator eligibility under the identity transaction boundary, and compare the reviewed revision. Database time is read after lock acquisition for announcement/rescheduling cutoff checks. Public member event responses explicitly omit administrative audit reasons.

## Identity and membership

Use private username/password accounts with one-time activation invitations manually shared through WhatsApp, as defined in [identity and account access](specs/identity.md). Email is not mandatory; recovery is administrator-assisted. Permanent member access codes are superseded. A shared monthly event link routes members into their authenticated submission flow; it does not authenticate them.

Keep the stable roster member identity separate from credentials and optional future public profiles. Members may be registered before activating accounts. Changing login details must not reassign submissions or rewrite results. Authentication establishes the actor; membership and competition services establish eligibility and ownership. Administrators may submit on a member's behalf, recording both identities and enforcing the same limits and cutoff.

Initially populate the roster from an approved spreadsheet import, then maintain it through administration in PostgreSQL. The supplied CSV, Numbers workbook, and JSON backup are examples for understanding, not authoritative migration data. Do not import them as production history or fixtures by default. Public profile features are deferred.

## Data and consistency

Judging scores and league points are separate records. Store votes by judge, photo, and round with uniqueness constraints. New rounds create new vote sets; never erase earlier votes to reset scores. Record rule versions and explicit administrator decisions so results are reproducible.

Use database transactions and concurrency control for round closure, advancement, award posting, and publication. Reject stale or duplicate operations; retrying publication or point posting must not duplicate results. Enforce permissions and lifecycle state on the server.

Persist current state and an append-only audit history of consequential actions, including corrections. Full event sourcing is not required. Preserve historical division assignments. Use explicit event dates in `America/Guatemala` and timezone-aware stored timestamps.

## Media and public access

Authorize bounded uploads and validate the actual decoded image. Keep submissions private; grant scoped access to authorized judges and members. Publish only approved derivatives. Uploading and processing failures must not create eligible broken entries. See [media](specs/media.md) and [publishing](specs/publishing.md).

## Delivery

Use the [delivery specification](specs/delivery.md). Hosting must support candidate health checks, controlled promotion, and application rollback before production release. Provider selection and operational procedures remain pending; no availability guarantee is claimed.

The administrator overview at `/admin` composes authorized membership/event reads and an allowlisted audit activity projection. Membership owns roster filters/counts; competitions owns event filters/upcoming selection. There are no new mutation APIs or schema migrations for this presentation milestone. See [PUB-27 through PUB-31](specs/publishing.md).

Draft deletion uses the same authorized identity transaction and event-row lock as announcement/editing. Delete division rows and the unannounced event atomically while preserving independent audit history; no schema migration or event-cancellation lifecycle is introduced. Initial event creation establishes a schedule baseline without a change reason. See [EVT-16 through EVT-18](specs/competitions.md).

## Private upload processing

Competitions owns entry slots, revision checks, division snapshots and eligibility. Media exposes file allocation, bounded transfer and processing services backed by private S3 storage and a durable PostgreSQL queue. A separate single-image worker fully decodes originals, creates private previews and retries cleanup. Storage keys are generated internally. Local SeaweedFS runs through a separate Compose file; production R2 remains deferred. See [media requirements](specs/media.md#private-submission-milestone).

Manual division corrections use Membership's authorized identity transaction and reviewed previous division. Preserve event-entry snapshots and record a separate audited division-change action under [MEM-08](specs/membership.md); points are not recalculated.

Event titles use an additive nullable column for legacy compatibility. New event creation/draft edits require a custom title; independently audited renaming is revision checked, including after announcement or closure, under [EVT-23 and EVT-24](specs/competitions.md#event-titles).

## Guided judging milestone

Judging owns invited identities, event-scoped credentials, rounds, immutable votes/comments and placement decisions under [JDG-16 through JDG-21](specs/judging.md). Authentication issues a separately scoped judge session; projection uses an independent revocable read-only capability. Event-row judging locks serialize votes, reveal, advancement and stage decisions. Competitions supplies accepted entry snapshots; Media supplies sanitized full-resolution judging derivatives. Publishing must authorize future author comment access against its real publication record.

Judge sessions are selected by an explicit assignment route/request context and verified against an assignment-specific encrypted HttpOnly cookie under [JDG-22](specs/judging.md). Shared browser cookies must not select a last-login identity implicitly. Projection opening manages the existing scoped capability internally under JDG-23. No schema migration or vote rewrite is needed.

The judging workspace revision follows [JDG-25 through JDG-27](specs/judging.md): titles/codes live only in administrative snapshots, projection receives a narrow closed-round result page, and its image capability follows the latest round/page. Persist administrator-controlled projection pagination with event revision checks. Never expose the administrator history DTO to projection or judges. The server computes `revealedTotal` only for a revealed current photo; otherwise it is null. Projection always receives an empty `bubbles` array and renders only that total, including no stale total during connection errors. Stored votes and authorized judge/admin score visibility remain unchanged.

The judge client groups image and ballot under one event/assignment/round/entry identity. The shared private image component optionally reports successful browser loading or failure; only the matching workspace can enable an unsent ballot. Polling preserves same-context drafts and image state, while new contexts discard prior readiness. Confirmed votes remain visible independently of image readiness. Invalid image bytes produce a reloadable error. This adds no server acknowledgment, schema change or projection progression gate; permissions and vote consistency remain server enforced. See [judge interaction rules](specs/judging.md).

Judging transport bounds serialized state reads to ten seconds and event/vote writes to fifteen seconds, including response bodies. Read failures preserve workspace data and resume polling after two seconds. Judge drafts remain intact but cannot be changed or sent while disconnected. Scoped write cancellation follows event/workspace lifetime; abandoned responses do not refresh another context. Success and uncertain write failures await a post-write read before controls resume; failure leaves them blocked until polling recovers. Aborting the browser request does not roll back a server transaction, so recovery uses authoritative snapshots, immutable vote acknowledgment and existing administrator revisions, with no automatic write replay. Private image downloads, login and judge catalog writes retain their existing behavior. See [recovery rules](specs/judging.md#client-synchronization-after-administrative-changes).

## Event identity and presentation

League identity is a season year plus jornada number 1–11, independent of the encounter’s Guatemala date, under [competitions](specs/competitions.md). A draft reserves its slot; the existing partial unique index and identity transaction serialize competing creations. Existing SQL `year`, `month`, and `official` columns remain storage compatibility names for season, jornada, and league membership. Services expose `kind`, `seasonYear` and `jornada`; historical aliases remain readable and old year/month service inputs retain compatibility. Independent encounters have no canonical season/jornada; their old storage period is historical calendar context only. Editing cannot change membership or a league identity; reprogramming changes only the schedule. There is no official substitution API. Migration `0010_league_jornadas` changes only constraints/comments to permit independent December encounters, without rewriting sporting or ledger records. Standings presents season/jornada and accepts old year/month query aliases. Public information retains its narrow DTO; judging state is restricted to authenticated event views. Banners reuse the Media queue under [media](specs/media.md). Future annual gala preparation is documented in [awards](specs/awards.md).

## Private league ledger

Standings owns posted photo facts, source posting markers and immutable point movements under [PTS-08–14](specs/standings.md). Judging exposes a read-only result source; Competitions exposes entry ownership/category facts. Judging finalization calls Standings within its existing transaction, without Standings modifying judging tables. Legacy incorporation is reviewed explicitly. All point writes retain the identity transaction lock and reviewed revisions. Ranking operates independently of storage and UI; publishing and annual awards remain future consumers. The administrative classification defaults to Master; General is explicit (`division=all`), while the API default remains General. Division tabs and automatic jornada/category filters use optimistic client navigation with URL replacement and preserved scroll. Season edits debounce for 400 ms and ignore incomplete years. The confirmed filter key resets result pagination and ledger selection only when the scope changes, preserving adjustment dialogs on same-scope refresh. The table displays all scoring and tiebreak facts directly, with sticky position/member columns and contained horizontal scrolling. General additionally exposes the contributing historical divisions from filtered ledger photos, ordered Master/A/B/C; current roster assignments do not replace these snapshots. No ledger or ranking calculations change.

Administrative standings inspection opens a single modal side drawer from the selected member name, using the confirmed filter snapshot for ranking and photo reads. Competitions resolves current private preview file references for posted entries; the existing submission-media route independently authorizes every image request. The JSON photo detail adds a nullable `previewUrl`; CSV contracts and persisted league snapshots are unchanged. Previews are lazy and unavailable media preserves all point information. Photo/member compositions reconcile participation, placement, monthly and signed adjustments; net-total bars never treat negative adjustments as positive segments. Drawer refresh preserves same-filter adjustment context, aborts obsolete member reads and retains existing revision/idempotency checks. See [point inspection](specs/standings.md#administrative-point-inspection).

## Monthly deliberation

Awards owns the one-to-four-candidate snapshot, presentation focus/inspection and definitive Foto del mes decision under [AWD-06](specs/awards.md). It does not create judging rounds or votes or add a membership division. Judging authorizes each operation, locks the existing judging event and checks its revision, then delegates award mutations to Awards. All four divisions must finish in an active league jornada. Empty divisions are omitted; participating divisions require one valid first place each. One candidate still needs explicit confirmation; a wholly empty event has no monthly award. Migration `0011_monthly_partial_fields` expands only the candidate constraint and default rule version; existing history stays intact. The same panel and projection continue until final event completion. Narrow judge/projection responses omit administrative titles/codes and decision attribution; media access includes only candidates during deliberation and only the winner afterward. Finalization posts the existing five-point bonus with the rest of the ledger atomically. Migration `0009_monthly_awards` preserves existing results and does not reopen finished history.

## Local review fixtures

The single everyday [demo command](README.md#local-demo), `npm run demo`, provisions a loopback-only restricted database and marked bucket, seeds three jornadas of the current season (completed, active Foto del mes deliberation, and empty open convocatoria), builds the same application into `.next-demo/`, and serves it with `next start` and its worker on port 3000. It never uses Fast Refresh or runtime compilation. Data is disposable: Ctrl+C stops owned children before removing verified demo resources; the next run also recovers leftovers and restores all sample people, credentials and events. Provisioning/fixture mutation stays in a development-mode child, isolated from the operator connection and production-mode application processes. A busy port or ownership mismatch fails before resetting another environment. `.env` and normal startup/migrations never seed data. The public origin honors validated `NEXTAUTH_URL` (HTTPS tunnel or HTTP loopback), separately from loopback database/storage destinations. The interactive launcher requires local port 3000; preparation and maintenance also accept the isolated verifier’s loopback port 3100. Credentials and generated samples stay ignored under `.demo/`. `npm run dev` retains live updates in `.next/`; tests retain their own build, port and disposable data. The public home uses a supplied archival photograph without publishing private results; public gallery publication and activity previews remain future deliveries. The public hero is text-only, with a two-line word-mask title and client-only pupil enhancement; a single visibility-aware frame loop handles eye motion and bounded opposing line travel on scroll. The title remains readable without JavaScript, and the separate credited photo/aperture remains below it. The home mosaic cover links to the real `/galeria` route; production gallery views share an explicit empty state without reading private media. Development and the explicitly flagged stable demo instead use thirteen supplied JPEG fixtures outside `public/`, served by an allowlisted fixture route; simulated metadata is presented in a shared client-side photo viewer, reused for each division’s featured sample photo with its technical ficha. The full gallery preserves input order in wrapping proportional rows, filters locally by division and passes the filtered snapshot to the viewer's navigation and thumbnail strip; the home cover retains its masonry layout. A presentation mode in that same dialog uses the filtered snapshot with a cancellable five-second timer, visible playback controls and visibility/reduced-motion pausing, without browser fullscreen. No database/publication changes are involved. The closing local contact form only validates email/telephone in memory; real contact reception and private management remain pending, and ordinary production exposes no form. No static gallery preview server is maintained.
