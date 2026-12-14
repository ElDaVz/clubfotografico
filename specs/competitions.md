# League Jornadas and Encounters

Status: season/jornada management and private submissions implemented; judging rules are maintained separately. See the [index](README.md), [judging](judging.md), and [media](media.md).

## Confirmed requirements

- **EVT-01:** Each league season has eleven jornadas. Calendar dates, including December or the following year, do not determine or change season/jornada identity. The annual gala is separate from those eleven jornadas.
- **EVT-02:** Each division has a stipulated jornada theme. B&W and color regularly alternate, but alternation is not a mandatory hard-coded rule. Administrators configure each event's division theme and photographic category.
- **EVT-03:** Each member may submit at most four JPEG photos for their division's jornada.
- **EVT-04:** Administrators create events and control which division is currently being judged. Rounds are explicitly started by administrators, not inferred from photo counts or a schedule.
- **EVT-05:** The configured event start date and time is the hard submission cutoff, interpreted in `America/Guatemala`. Submission changes are permitted only strictly before that instant, not at or after it. Closure does not depend on an administrator starting judging or an upload page refreshing.
- **EVT-06:** Before the cutoff, members may add, replace, or withdraw their photos while keeping at most four active entries. Enforce ownership, division eligibility, limits, and the cutoff on the server. Administrators uploading on a member's behalf follow the same limit and cutoff, with attribution under [IDN](identity.md).
- **EVT-07:** The complete file must reach storage before the cutoff. Starting a transfer or receiving upload authorization earlier does not reserve late acceptance. Verify completion using trusted server/storage evidence, not a client-provided clock or success message.
- **EVT-08:** Validation and processing may finish after the cutoff for a file fully received beforehand. The entry cannot enter judging unless validation succeeds; asynchronous processing does not authorize a late upload or replacement.

- **EVT-09:** Permit one league encounter per season/jornada (1–11), including drafts. Require an explicit encounter date and Guatemala time; retain the league identity when rescheduled. Independent encounters do not reserve a jornada.
- **EVT-10:** Administrators prepare private drafts with four division configurations (Master, A, B, C). Draft themes/categories may be incomplete. Announcement requires every theme and B&W/color category plus a future start time. Only authenticated active accounts may read announced events; unauthorized draft detail requests return not found.
- **EVT-11:** After announcement, lock themes and categories. Season, jornada and league membership remain fixed from creation. Administrators may reschedule strictly before the existing cutoff, to a future instant, with a required audit reason. Never reopen a cutoff that has passed. Drafts remain editable, including expired drafts that have never been announced. Initial creation establishes the schedule baseline and never requires a change reason. Later changes to a saved draft schedule require a reason under EVT-17.
- **EVT-12:** Record announcement time as the submission opening instant for the upload workflow. Upload controls are defined in EVT-19 through EVT-22. Derive Convocatoria cerrada at or after the deadline for announced events; this does not mean judging or results are finalized. Drafts remain Borrador regardless of their date.
- **EVT-13:** Provide private `/eventos` list/detail screens and protected `/admin/eventos` list/create/detail management. Members see all four announced division themes, the current schedule, Guatemala deadline, and an applicable rescheduling notice. Reasons and administrator audit details remain private. Public landing-page content is unaffected by announcement.
- **EVT-14:** Apply server-side authorization, bounded same-origin JSON mutations, database uniqueness, transactional audit records, and event revision checks. Reject stale updates with a conflict instead of overwriting another administrator's work. Concurrent announcement/configuration changes must not alter announced themes or duplicate announcement audit records.
- **EVT-15:** Keep event management in a Competitions module with an additive migration. Draft deletion is defined in EVT-18. Cancellation of announced events, judging controls, public publication, and automatic notifications remain excluded. Use the existing light account styling and include navigation from the member account.

- **EVT-16:** `/admin/eventos` shows the selected season with eleven jornada slots. Each free slot opens Preparar jornada; an occupied slot links to its existing encounter. A separate action creates an independent encounter. Open a rounded, centered, responsive modal containing the existing creation fields. Closing/reopening during the same page visit retains unsaved values; navigation or refresh clears them. Support close, Escape, backdrop dismissal, contained keyboard focus, focus restoration, and internal scrolling. Block dismissal and repeated submission while saving; keep errors and input after failure. The dashboard link `/admin/eventos#crear-evento` opens the next free jornada of the selected/current season when one is available; a fully occupied season has no new-jornada action. Successful creation navigates to the new draft detail; editing/announcement remain there.
- **EVT-17:** New events never require or display Motivo del cambio de horario, regardless of the initial celebration date. Record the actual initial schedule as the baseline with `scheduleChanged=false`. For a saved draft, show and require the reason only when the submitted date/time differs from its saved schedule. Theme/category-only edits need no reason. Announced-event rescheduling retains the existing mandatory reason and deadline rules.
- **EVT-18:** Administrators may permanently delete only unannounced drafts, after a confirmation naming the event season/jornada or independent identity and explaining permanence. Opening/cancelling confirmation performs no mutation. The existing same-origin administrator JSON API accepts `action=delete`, ID, and reviewed revision. Revalidate administrator eligibility, lock the event, reject stale revisions and announced events, record `event.deleted` with historical period/start/revision, remove its four division configurations, and delete the event in one transaction. Preserve prior audit history. Its league jornada becomes available again. Concurrent announcement/deletion may produce only one successful action; announced and closed events remain protected. After success return to the list with confirmation; errors remain visible on the detail page. No schema migration is required.

## Private submissions milestone

- **EVT-19:** Announced event details provide four photo slots per member, presented through the compact modal carousel under EVT-25. Each requires a trimmed title of 1–120 characters. A collapsed Datos técnicos (Opcional) section accepts manual ISO, aperture, shutter speed, focal length, camera, and lens, each at most 100 characters; no EXIF autofill. Show division, theme, category, deadline, progress, processing status, and errors.
- **EVT-20:** Pending transfers reserve a slot. Replacement keeps the accepted image until validation succeeds. Reject concurrent/stale edits using entry revisions. Withdraw requires confirmation and immediately revokes file access. Metadata changes obey the same cutoff. Snapshot the member's division on first reservation for this event; subsequent entries use that event snapshot, preserving historical eligibility when the roster changes.
- **EVT-21:** Administrators inspect entries by member/division/status and submit for active roster members, including unactivated accounts, under identical limits/cutoffs. Audit the actor and owner separately. Preserve a validated internal event return destination through login. Processing may finish after cutoff only for storage-confirmed timely transfers. Validation failures free new slots, keep any accepted replacement target, and show recoverable feedback; retrying with a new file requires an open cutoff.
- **EVT-22:** Add authorized reservation, binary transfer, status, metadata, withdrawal, preview and original endpoints. Competitions owns entries; Media owns files and jobs. Use additive migrations and a separate worker. Public publication, judging and point posting remain outside this milestone.

## Event titles

- **EVT-23:** Administrators provide a required custom title (trimmed, 1–120 characters) when creating or editing a draft. Do not generate a new title from the month. Use the title as the main event name in calendars, details, dashboard links and deletion review; retain season/jornada (or independent identity) as secondary information. Legacy events without a title remain readable as Evento sin título, and administrators can set their title. Announcement requires a title.
- **EVT-24:** Administrators may rename announced or closed events through a separate form with a reviewed event revision. Serialize and authorize the mutation with existing event locks; increment revision and audit previous/new title and actor. Renaming never changes schedules, submission cutoff, themes, entries or results and never reopens an event. Blank, oversized, stale and unauthorized updates fail atomically. Add a nullable title column for compatibility with the preceding application; new writes through the service require a title.

## Compact photo management

- **EVT-25:** Replace inline photo forms with a Ver mis fotografías button (Administrar fotografías for the selected administrator roster member), a concise slot/processing summary, and a bounded modal carousel. Show one of four slots at a time, with previous/next controls, direct slot buttons and a current-position announcement. Keep unsaved fields while switching slots or closing/reopening during the same visit. Display the uncropped photo prominently on the left and the existing title, JPEG selection and optional manual technical fields on the right; stack them on phones with scrolling inside the modal. Preview locally selected files before upload, clearly distinguishing them from accepted entries; revoke temporary object URLs when replaced or unmounted. Retain upload progress, processing/errors, original download, safe replacement and confirmed withdrawal. Support keyboard focus containment, Escape/backdrop close and focus restoration; block dismissal/navigation/repeated mutations during transfer or save. This redesign does not change upload eligibility or storage rules.

## Technical defaults

Nominal years use four digits from 2000 through 9999; months are 1–11. Themes accept at most 200 characters (blank is allowed only in drafts), and schedule reasons accept 1–500 nonblank characters. Inputs use minute precision in America/Guatemala; server comparisons use full timestamps without rounding. Four division rows are created with each event; categories may be unset only before announcement. An integer revision starts at one and increments for every successful edit or announcement. Mutations require the revision the administrator reviewed. Event availability and mutation cutoffs use the database clock, after obtaining the event lock.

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

- A draft is invisible to members and anonymous visitors, including direct detail requests. An admin announces a complete event; members then see all four themes without private audit reasons.
- An attempt to change a saved encounter’s league membership or season/jornada returns an identity conflict before requiring a schedule-change reason, preserving its configuration and revision.
- Duplicate league jornadas, incomplete announcement, edits to announced themes, stale revisions, unauthorized mutations, and rescheduling at/after the existing cutoff are rejected without partial changes.
- A draft may be repaired after its date has passed, but an announced event may not be reopened. At the exact deadline its member-facing status is Convocatoria cerrada.
- A date/time change is visible to members as a rescheduling notice and records old/new timestamps, reason, actor, and revision in the private audit history.

- Creation on any valid initial date succeeds without a reason and does not display a rescheduling notice. A later saved-schedule edit without a reason is rejected, while a theme-only edit succeeds.
- The creation form is hidden until the modal opens. Close/Escape/backdrop retain values, focus returns to the trigger, and a deep link opens the same accessible modal at phone and desktop widths. A pending save prevents dismissal/repeated submission; failed requests retain values and clear feedback.
- Cancelled draft deletion leaves the event untouched. Confirmed deletion removes the event/division rows, preserves creation/update/deletion audit records, and permits recreation for the same league jornada, whose slot returns to Sin preparar. Jornada cards show the current custom title as a navigable event link within the selected season.
- Members, anonymous callers, stale administrators, stale revisions, and deletion requests for announced/closed events cannot remove an event. An announcement/deletion race cannot announce a deleted event or delete an announced one.

## Open decisions

- Exceptional event handling/cancellation. No late-entry bypass is approved. Announcement-based opening, standard cutoff, and ordinary rescheduling rules are confirmed above.
- Whether multiple division judging sessions may run concurrently.
- Rules for too few entries or no entries; do not fabricate missing award places.
- Reuse across months and ownership declarations; titles and within-event exact duplicates are defined above.

## Season jornadas and independent encounters

- **EVT-26:** A season has eleven jornadas, each with at most one reserved encounter, including drafts. Prepare from the selected season/jornada; reopening an occupied slot continues the existing encounter. Saving and announcement never replace another event. League membership and identity cannot be changed by draft edits; delete an unannounced draft to release a slot. Independent encounters support the same submission/judging lifecycle but do not earn league points, expose Foto del mes, or qualify for annual awards. Remove the previous official selection/replacement workflow. Preserve historical IDs, photos, votes, placements, awards, ledger and audits; old official year/month pairs map directly to season/jornada, and old non-official events remain independent.
- **EVT-27:** Drafts support optional description (2,000 characters), location or HTTPS link (300 characters), and a JPEG banner. Announcing publishes a safe informational event card/detail and accepted banner; it does not publish submissions, placements or comments. Pending banners must finish before announcement. Changing presentation after announcement is deferred; rescheduling and title corrections retain their existing rules.
- **EVT-28:** Workshops, exhibitions and meetings remain future extensions; do not introduce unused types or screens. Standings and annual awards consume only league jornadas, rather than assuming every encounter counts. See [awards](awards.md) and [media](media.md).

EVT-26 supersedes the prior replaceable official-month selection. Historical SQL names remain compatibility aliases; user-facing creation and standings use season/jornada. Calendar months do not limit encounter dates.

## Administrator event views

The season grid presents all eleven jornadas, with preparation offered only for the first vacant slot. This is an administrative UI sequence; existing service validation still enforces unique season/jornada reservations. Season navigation retains supported year bounds and query compatibility. Independent encounters remain separately creatable. Managing an event reuses current mutation APIs and state checks in dialogs and displays private submissions as cards with the shared viewer. Banner editing after announcement, new image-fitting modes and results redesign are excluded. See [administrator presentation](publishing.md#administrator-roster-and-event-presentation).
