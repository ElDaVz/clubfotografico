# League Points and Tables

Status: private standings and Foto del mes bonus implemented; annual awards and public publication remain separate milestones. See the [index](README.md), [judging](judging.md), and [awards](awards.md).

## Confirmed requirements

- **PTS-01:** Each participating photo earns its photographer one participation point, up to four per regular monthly competition. Participation is determined by the accepted photo snapshot at judging start, including automatic single-photo winners; failed, rejected and previously withdrawn uploads do not qualify.
- **PTS-02:** Award league points per photo, not per member: first 20, second 15, third 10, fourth 5, fifth 3.
- **PTS-03:** A member may occupy several awarded places. Four participating photos placing first through fourth earn `4 + 20 + 15 + 10 + 5 = 54` points.
- **PTS-04:** Winning foto del mes adds five points to the photographer's season league total in their division, in addition to participation and placement points. The preceding example becomes 59 if its first-place photo also wins foto del mes.
- **PTS-05:** Provide `/tablas` with general standings and filters for division, photographic category, month, and year. Keep color/B&W categories distinct from league divisions in data and labels.
- **PTS-06:** Preserve auditable point entries and corrections. Repeating an award posting must not duplicate points. Standings must reconcile to the ledger and historical division assignments.

- **PTS-07:** Only the event selected as official for its nominal month under [EVT-26](competitions.md) contributes league participation/placement points and official monthly/annual qualification. Other events retain independent results without league points or qualification. Selection alone does not post points or publish results; automatic posting follows PTS-08.

## Private standings milestone

- **PTS-08:** Finalizing official event judging after the divisions and applicable Foto del mes deliberation atomically posts one participation movement per admitted photo, its placement bonus and a five-point `monthly` movement for the recorded monthly winner. Persist rule version, source judging revision, photo/owner, historical division/category and nominal period. Database uniqueness and transaction serialization prevent duplicate automatic points; a posting failure rolls back judging finalization. Preserve immutable source snapshots and an append-only movement ledger.
- **PTS-09:** Only administrators may read unpublicized tables, detail, ledger and exports at `/admin/tablas` and private APIs. Filter one nominal year and optionally month, division and B&W/color. The general table sums historical divisions per member. Include actual participants even if now inactive, without accounts or adjusted to zero; exclude nonparticipants. Photo detail and all aggregates reconcile to the same filtered movements. Public `/tablas` remains a publication milestone, with no premature exposure.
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
- Annual award points and seasonal movement tiebreaks beyond the approved table ranking.
- Public release and author/member visibility follow the future [publication milestone](publishing.md).
