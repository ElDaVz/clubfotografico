# Membership and Divisions

Status: roster management and audited manual division changes implemented; points retain historical divisions under PTS-09. Season closing with reviewed movement implemented. See the [index](README.md), [identity and account access](identity.md), [standings](standings.md), and [architecture](../architecture.md).

## Confirmed requirements

- **MEM-01:** Four divisions exist: Master (3 members), A (8), B (10), and C (remaining members, no fixed capacity). New members enter C.
- **MEM-02:** Seasonal movement is Master: one relegated to A; A: one promoted to Master and two relegated to B; B: two promoted to A and two relegated to C; C: two promoted to B.
- **MEM-03:** After the annual season, calculate suggested movement from final league standings. Administrators review and explicitly apply assignments; movement is not an unattended year-end job.
- **MEM-04:** Administrators may adjust the proposed assignments. Record the actor, time, reason, and previous/new assignment. Do not rewrite the division attached to completed competitions.
- **MEM-05:** Initially populate the roster from the club's approved spreadsheet, then let administrators maintain membership in PostgreSQL. The spreadsheet is an import source, not a second live database. Adding or deactivating members updates current eligibility without deleting competition history.
- **MEM-06:** The supplied CSV, Numbers workbook, and JSON backup are examples for understanding the workflow, not authoritative migration sources. Any production roster import requires an approved source and reconciliation; do not seed real history from these examples.
- **MEM-07:** Private accounts and activation follow IDN. Roster identities persist before account activation and after access is deactivated. Public member profiles remain deferred.

- **MEM-08:** Administrators may manually change a roster member's current division through `/admin/socios`, including exceptional mid-season corrections. Use a separate division-change form with the reviewed previous division, a valid destination and a required nonblank reason of at most 500 characters. Check authorization under the existing identity transaction, reject stale division assignments, and enforce active capacities Master 3, A 8, B 10. Inactive members do not consume capacity; reactivation remains capacity checked. Members cannot change their own division. Record actor, time, owner, old/new division and reason in append-only audit history. Existing event-entry division snapshots, results and points are unchanged; future first reservations use the updated roster division. The UI explains this distinction. Season movement is applied separately under MEM-09.
- **MEM-09:** `/admin/temporadas/[year]/cierre` closes a season once its eleven league jornadas and its annual jornada are finalized and every finished jornada has its league points. It proposes MEM-02 from each division's final table and shows the resulting promotions and relegations before confirmation.
  - Only active members take part: when an inactive member would have moved, the next active one takes the place. Members without league participation are not proposed for promotion.
  - A tie that persists after the [table tiebreakers](standings.md) and crosses a cutoff has no proposed result. The administrator chooses who moves before confirming.
  - Any member's proposal may be adjusted within active capacities 3, 8 and 10. An adjustment, unlike resolving a tie, requires a reason of at most 500 characters.
  - Confirmation rejects a stale review, applies all assignments in one transaction, stores the reviewed snapshot and audits each change. A season closes once and cannot be reopened; earlier seasons cannot be closed after a later one. Later corrections use MEM-08.

## Roster presentation

The administrator roster combines independent division, membership and account filters in one horizontal row. On narrow screens that row scrolls horizontally without widening the page. Filtering remains local and preserves combined criteria and the overview's pending-account link. See the [visual identity](publishing.md#club-identity-and-administrator-overview).

## Acceptance scenarios

- A new member belongs to C.
- A fully populated season's ordinary movement preserves the capacities 3, 8, and 10.
- Applying next season's assignments leaves previous season standings unchanged.
- Repeating an already-applied season transition does not duplicate membership assignments.
- An imported member can activate an account later without duplicating their roster record or changing their historical results.
- Administrator roster changes affect current eligibility while preserving completed competition records.

- MEM-09 validation covers blocked seasons, boundary ties, inactive members, capacity, stale and concurrent confirmations, required reasons, unchanged standings, and desktop/phone administration.
- MEM-08 validation covers active capacity limits and concurrent requests, stale/invalid/unauthorized changes, inactive-member assignments/reactivation, audit attribution, immediate account division reads, unchanged event snapshots, and desktop/phone administration.

## Open decisions

- The authoritative production roster source and reconciliation of real ambiguous identities; initial CSV format and rejection rules are defined in [ONB](onboarding.md).
- Future administrator role granularity beyond the initial member/admin distinction in ONB.
- Eligibility minimums for promotion beyond having participated.
- Exceptional mid-season changes retain points in the division where each photo participated under [PTS-09](standings.md); they do not recalculate history.
