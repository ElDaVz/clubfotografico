# League Points and Tables

Status: administrative and active-member private standings and Foto del mes bonus implemented; annual awards and public publication remain separate milestones. See the [index](README.md), [judging](judging.md), and [awards](awards.md).

## Confirmed requirements

- **PTS-01:** Each participating photo earns its photographer one participation point, up to four per league jornada. Participation is determined by the accepted photo snapshot at judging start, including automatic single-photo winners; failed, rejected and previously withdrawn uploads do not qualify.
- **PTS-02:** Award league points per photo, not per member: first 20, second 15, third 10, fourth 5, fifth 3. Master awards only first through third (20, 15, 10); divisions A through C award first through fifth. Historical postings and archives retain prior recorded places.
- **PTS-03:** A member may occupy several awarded places. Four participating photos placing first through fourth earn `4 + 20 + 15 + 10 + 5 = 54` points.
- **PTS-04:** Winning foto del mes adds five points to the photographer's season league total in their division, in addition to participation and placement points. The preceding example becomes 59 if its first-place photo also wins foto del mes.
- **PTS-05:** Provide `/tablas` with general standings and filters for division, photographic category, jornada, and season. Keep color/B&W categories distinct from league divisions in data and labels.
- **PTS-06:** Preserve auditable point entries and corrections. Repeating an award posting must not duplicate points. Standings must reconcile to the ledger and historical division assignments.

- **PTS-07:** Each of the eleven league jornadas of a season contributes participation/placement points and applicable monthly/annual qualification. Independent encounters retain their own results without league points or qualification. There is no replaceable official selection. Creating a draft or announcing it does not post points; automatic posting follows PTS-08.

## Private standings milestone

- **PTS-15:** The club's league in this system starts with season 2027, jornada 1, shown as January 2027. Its judging posts the first points. [Imported months](publishing.md#imported-months) from before are display only and never count toward standings or annual awards.
- **PTS-08:** Finalizing league jornada judging after the divisions and applicable Foto del mes deliberation atomically posts one participation movement per admitted photo, its placement bonus and a five-point `monthly` movement for the recorded monthly winner. Persist rule version, source judging revision, photo/owner, historical division/category and nominal period. Database uniqueness and transaction serialization prevent duplicate automatic points; a posting failure rolls back judging finalization. Preserve immutable source snapshots and an append-only movement ledger.
- **PTS-09:** Administrative tables, detail, ledger and exports at `/admin/tablas` and its APIs require administrator access. Filter one season and optionally jornada, division and B&W/color. The general table sums historical divisions per member. Include actual participants even if now inactive, without accounts or adjusted to zero; exclude nonparticipants. Photo detail and all aggregates reconcile to the same filtered movements. The separate `/tablas` member consultation is private and follows the active-member access rules below; no public release is implied.
- **PTS-10:** Rank by total points, then Foto del mes victories, then counts of first, second, third, fourth and fifth division places. Use only photos matching the filters. Remaining ties share competition rank (1,2,2,4); names/IDs organize display only. Adjustment movements do not change sporting places or tiebreak counts.
- **PTS-11:** An administrator may add/subtract integer points only against an already posted photo, with a nonblank reason up to 500 characters, reviewed photo revision and client operation UUID. Never allow the photo balance below zero. Confirm the effect before sending. Persist actor, time and reason; never edit/delete votes, places or prior movements. Undo creates one linked opposite movement, with its own reason and revision check. Exact retries return the same accepted operation; reused operation IDs with different inputs conflict. Concurrent requests cannot double-discount or bypass the floor.
- **PTS-12:** Existing finished official events require per-event preview and explicit incorporation at the reviewed judging revision. Installation/migration never imports history. Validate retained source identities/categories and preserve previous judging records; malformed history is rejected rather than guessed. A repeated incorporation returns the existing posting without duplicate audit or points.
- **PTS-13:** Show participation, place bonus, monthly bonus, adjustments and total, plus the sporting tiebreak counts. A recorded monthly movement counts as a sporting monthly victory independently of manual point adjustments. Events with division winners but no recorded monthly bonus remain marked pending, including legacy and incomplete-field events. Resolution is event-wide even when the winning photo falls outside the current division/category filters; points and sporting wins themselves follow the photo filters. No-winner events have no monthly bonus to resolve.
- **PTS-14:** Export UTF-8 CSV for the filtered ranking and filtered detailed ledger, administrator-only. Preserve totals/ranks and safely encode spreadsheet cells. Corrections/reasons remain private. See [delivery verification](delivery.md).

## Acceptance scenarios

- Four non-placing participating photos earn four points.
- One participating winning photo earns 21 points, or 26 with foto del mes.
- A member's separately awarded photos all contribute to their total.
- Category and month filters include only point entries attributable to matching photos/events.
- Rebuilding standings from approved ledger records produces the same totals.

## Open decisions

- Disqualification/reopening/result correction and republication policy beyond point-only audited adjustments.
- Annual award points. Ties at season movement cutoffs are resolved by an administrator under [MEM-09](membership.md).
- Public release remains a future [publication milestone](publishing.md); private active-member access is defined below.

## Season compatibility

The storage period of posted photos remains immutable: historical year/month values now identify season/jornada, not the encounter calendar date. Current filters use `seasonYear`/`jornada`; `year`/`month` remain accepted link aliases, with canonical names taking precedence. CSV detail headings use temporada/jornada. Migration changes no point values, result revisions, timestamps or sporting tiebreaks. See [competitions](competitions.md).

## Division-first classification

The administrative page opens in Master when no division is specified; explicit Master/A/B/C links are respected, and `division=all` selects General. General remains the historical cross-division total per member. The private API retains General as its default when division is absent, preserving existing clients and exports. An empty Master view remains empty rather than silently switching divisions.

Master, A, B, C and General are keyboard-operable tabs. Jornada/category/tab changes update immediately through client navigation; the season input applies a valid 2000–9999 year after 400 ms without typing, or immediately on Enter. Incomplete years send no navigation. URLs retain the selection without document reloads or scroll resets. Pending navigation is announced and rapid selections retain the latest combined filters. Existing error boundaries provide retry on route failures.

The main table displays every scoring column directly: position, member, participation, placement points, Foto del mes bonus, adjustments, total, monthly victories and first-through-fifth place counts. General also shows the historical divisions contributing to each member’s filtered total, in Master/A/B/C order; these may differ from the member’s current assignment. The first three ranks have a restrained visual emphasis, including shared ranks. Position and member remain fixed while the table scrolls horizontally inside its container on small screens; numeric columns align right and totals are highlighted. Pagination uses 25 participants and appears only when needed. Confirmed filter changes reset pagination and member-ledger selection; point adjustments refresh the same scope without resetting their active dialog. Exports and movement inspection always use the confirmed filter snapshot, even while a new selection is loading. No ranking, points, authorization, historical records or schema changes are introduced. See [delivery verification](delivery.md).

## Administrative point inspection

The administrative classification follows the supplied table reference, without preview controls or sample data. A member name opens one modal side drawer (full width on phones), already scoped to that member and the confirmed season/jornada/division/category filters. Closing restores focus and table scroll. Keyboard and Escape work; pending point mutations block dismissal and member switching. Member navigation follows the full filtered classification, independently of its table pagination. Late member responses cannot replace a newer selection.

The drawer groups photos by jornada, with private lazy-loaded previews and a fallback when media is absent. Missing images never hide point records. Both member and photo summaries show participation, placement bonus, Foto del mes, signed adjustments and net total. Detailed movement reasons and technical attribution remain in an expandable administrator-only register. Adjustments retain reviewed revisions, reason, confirmation, immutable movements and operation UUID idempotency. Same-filter refreshes update photos and classification without closing the drawer. Table bars compare net totals against the highest filtered total, without clipping negative adjustment components. CSV and history incorporation retain their existing contracts. See [architecture](../architecture.md).

## Active-member league consultation

`/tablas` and its read-only API require a currently active member account and membership, rechecked on every server read. Administrators visiting the page go to their administrative table; anonymous visitors and judge-only sessions must sign in. Revoked or inactive member sessions cannot read the table, private images or comments. `/api/tablas` rejects nonmember access. This does not publish league results.

Members see names, ranks and aggregate points for all filtered participants, including historical inactive participants; photo details and thumbnails belong only to the signed-in member. A distinct whitelisted DTO is assembled on the server before HTML/React/JSON serialization. It excludes administrative movements, reasons, attribution, operation IDs, judge identities and votes, and all other members' photos. Client owner parameters cannot select another member. Read responses use private/no-store caching. Existing private media delivery independently checks ownership.

The initial scope is the current Guatemala season and the member's current division. Season, jornada, category and division/General filters apply together to the personal summary, first-place distance, own photos and full ranking, with URL updates and no document reload. Ranking pagination uses 25 participants without changing the personal global rank. No participation is distinct from an admitted participant adjusted to zero. Equal points with a lower sporting rank show the same-points message rather than a positive deficit; first place uses a concise leader message. Shared-place narration and preview controls are omitted.

The personal composition bar normalizes participation, placement and Foto del mes points only. Signed adjustments are shown separately and the headline total is net, so discounts cannot distort or overflow the bar. A zero base renders an empty bar. The table highlights the viewer, exposes adjustments whenever any filtered participant has a nonzero adjustment, and keeps sporting tiebreak counts behind an optional toggle. Point rules are optional detail.

Own photos group by jornada from newest to oldest and show private lazy previews, retained historical category/division, actual awarded place and league points (not judging votes). Missing media never hides points. Expanding a photo shows all four point components and fetches `/api/tablas/fotos/[entryId]/comentarios` on demand. Only posted photos of finished events release comments. Nonempty comments from every participating round are grouped by number/kind, without judge identifiers, names, timestamps or individual scores; identical comments are retained. Other owners and unavailable results return an opaque 404. Failed comment reads allow a manual retry; closing the photo cancels its read. See [judging privacy](judging.md).
