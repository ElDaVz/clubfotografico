# Membership and Divisions

Status: confirmed core rules and roster management; exceptions pending. See the [index](README.md), [identity and account access](identity.md), [standings](standings.md), and [architecture](../architecture.md).

## Confirmed requirements

- **MEM-01:** Four divisions exist: Master (3 members), A (8), B (10), and C (remaining members, no fixed capacity). New members enter C.
- **MEM-02:** Seasonal movement is Master: one relegated to A; A: one promoted to Master and two relegated to B; B: two promoted to A and two relegated to C; C: two promoted to B.
- **MEM-03:** After the annual season, calculate suggested movement from final league standings. Administrators review and explicitly apply assignments; movement is not an unattended year-end job.
- **MEM-04:** Administrators may adjust the proposed assignments. Record the actor, time, reason, and previous/new assignment. Do not rewrite the division attached to completed competitions.
- **MEM-05:** Initially populate the roster from the club's approved spreadsheet, then let administrators maintain membership in PostgreSQL. The spreadsheet is an import source, not a second live database. Adding or deactivating members updates current eligibility without deleting competition history.
- **MEM-06:** The supplied CSV, Numbers workbook, and JSON backup are examples for understanding the workflow, not authoritative migration sources. Any production roster import requires an approved source and reconciliation; do not seed real history from these examples.
- **MEM-07:** Private accounts and activation follow IDN. Roster identities persist before account activation and after access is deactivated. Public member profiles remain deferred.

## Acceptance scenarios

- A new member belongs to C.
- A fully populated season's ordinary movement preserves the capacities 3, 8, and 10.
- Applying next season's assignments leaves previous season standings unchanged.
- Repeating an already-applied season transition does not duplicate membership assignments.
- An imported member can activate an account later without duplicating their roster record or changing their historical results.
- Administrator roster changes affect current eligibility while preserving completed competition records.

## Open decisions

- Spreadsheet import format, duplicate reconciliation, and the authoritative production roster source.
- Administrator role permissions and the operational recovery decisions listed in IDN; administrator-managed approval and username/password login are confirmed.
- Vacancies, withdrawals, inactive members, eligibility minimums, and whether an administrator may exceed a capacity.
- Tied season standings at promotion/relegation boundaries and the policy for manual exceptions.
- Whether membership may change divisions mid-season in exceptional circumstances and how such changes affect league totals.
