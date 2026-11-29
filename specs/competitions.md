# Monthly Competitions

Status: core rules and submission cutoff confirmed; scheduling exceptions pending. See the [index](README.md), [judging](judging.md), and [media](media.md).

## Confirmed requirements

- **EVT-01:** The regular monthly competition occurs on the last Tuesday of the month. January through November produce monthly winners; December hosts the annual gala.
- **EVT-02:** Each division has a stipulated monthly theme. B&W and color regularly alternate, but alternation is not a mandatory hard-coded rule. Administrators configure each event's division theme and photographic category.
- **EVT-03:** Each member may submit at most four JPEG photos for their division's monthly competition.
- **EVT-04:** Administrators create events and control which division is currently being judged. Rounds are explicitly started by administrators, not inferred from photo counts or a schedule.
- **EVT-05:** The configured event start date and time is the hard submission cutoff, interpreted in `America/Guatemala`. Submission changes are permitted only strictly before that instant, not at or after it. Closure does not depend on an administrator starting judging or an upload page refreshing.
- **EVT-06:** Before the cutoff, members may add, replace, or withdraw their photos while keeping at most four active entries. Enforce ownership, division eligibility, limits, and the cutoff on the server. Administrators uploading on a member's behalf follow the same limit and cutoff, with attribution under [IDN](identity.md).
- **EVT-07:** The complete file must reach storage before the cutoff. Starting a transfer or receiving upload authorization earlier does not reserve late acceptance. Verify completion using trusted server/storage evidence, not a client-provided clock or success message.
- **EVT-08:** Validation and processing may finish after the cutoff for a file fully received beforehand. The entry cannot enter judging unless validation succeeds; asynchronous processing does not authorize a late upload or replacement.

## Acceptance scenarios

- The calendar calculation finds the actual last Tuesday, including months with five Tuesdays.
- The fifth active submission for the same member and monthly division competition is rejected, including concurrent upload attempts.
- A member cannot submit into a different division through a forged request.
- Themes can differ between divisions in the same month.
- For an event starting at 18:00 Guatemala time, a valid file fully received at 17:59:59 is timely; one completed at 18:00:00 is late. Store and compare actual timestamps rather than rounded display times.
- An upload started before 18:00 but completed afterward is rejected as a competition submission, including when the member's page remains open or the upload authorization is still valid.
- A member may replace or withdraw an entry before 18:00, but the same mutation is rejected at or after 18:00 even if judging has not begun.
- A timely file whose validation finishes after 18:00 remains excluded from judging until validation succeeds; a validation failure never becomes eligible merely because transfer was timely.
- An administrator's on-behalf upload cannot bypass the cutoff or create a fifth active entry.

## Open decisions

- Whether December also has any regular division competition and whether administrators may reschedule event dates.
- Submission opening times, failed-validation remediation, and any exceptional late-entry or event-rescheduling policy. No late-entry bypass is approved; the standard cutoff, member edits, and in-progress transfer rules are confirmed above.
- Whether multiple division judging sessions may run concurrently.
- Rules for too few entries or no entries; do not fabricate missing award places.
- Entry naming, duplicate-photo detection, reuse across months, and ownership declarations.
