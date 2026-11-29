# Publishing, Administration, and UI

Status: capabilities, initial language, and brand direction confirmed; detailed visual design and access operations pending. See the [index](README.md), [awards](awards.md), and [architecture](../architecture.md).

## Confirmed requirements

- **PUB-01:** `/home` presents a dynamic landing page with the published foto del mes banner, the top three photos in each division, club information, and a contact flow where prospective members supply an email address.
- **PUB-02:** `/tablas` presents the standings and filters in PTS-05. Public content changes when administrators explicitly publish approved results.
- **PUB-03:** Members upload entries for eligible events. Invited judges enter through a unique code and use a phone-friendly interface showing the current division, photos, their own scores, and judging progress.
- **PUB-04:** Administrators create and control events, start rounds/division judging, inspect data and progress, correct data through auditable workflows, export information, and publish winners with an explicit action.
- **PUB-05:** Stopping judging presents a clear warning and requires two explicit confirmation actions. Final interaction and distinction from pause remain open in JDG.
- **PUB-06:** Publishing must use a consistent finalized result set. Private submissions, unpublished scores, and contact emails must not leak into public responses or image URLs.
- **PUB-07:** Members use the private accounts defined in [identity and account access](identity.md). The shared monthly link leads into their authenticated entry flow. Administrators maintain the roster and may upload on a member's behalf. Public member profiles are deferred; winner credits and names in standings remain separate.
- **PUB-08:** Show the event's start date/time in Guatemala time as the hard submission deadline, plus upload progress and completion status. Permit member edits only before the cutoff defined in EVT. A stale screen must report rejected late operations rather than imply acceptance.
- **PUB-09:** Present anonymous entries to judges under JDG-10. Save scores individually, confirm acknowledged saves, and allow audited revisions while the round is open under JDG-11 and JDG-12. Closed-round requests must fail clearly without changing results.
- **PUB-10:** The first release uses Spanish across public, member, judge, and administrator screens. A bilingual release is not currently in scope.
- **PUB-11:** Use the club's existing logo and a bold cultural visual direction based on its black, amber/orange, and light-gray palette. The supplied logo screenshot is a reference; production logo assets, exact color values, typography, layouts, and mockups still need approval. Do not invent additional cultural symbols or claim a finished design system.

## Remaining UI direction for discussion

Propose responsive web experiences rather than native applications initially. Prioritize photos on public pages and clear, large controls on the judging screen. Keep division, theme, round, and submission status visible. Support keyboard navigation, readable contrast, and explicit loading/saving/error feedback. The Spanish language and logo-based brand direction are approved; these proposed layout and interaction principles do not constitute approved mockups.

## Acceptance scenarios

- Unpublished changes do not alter the public winners gallery.
- A failed publication leaves the previous coherent public result set available.
- Judges cannot score the wrong division or a closed round through a stale screen or forged request.
- Contact details are visible only to authorized administrators.
- A member returning to an open upload page after the event start cannot add, replace, or withdraw entries; an unfinished transfer is not shown as an accepted submission.
- A judge can revise their own score while the round is open and sees server-confirmed save status; a closed-round edit produces an error and leaves the recorded score intact.
- Initial-release interface copy is Spanish throughout public and private flows; mockups use the existing club logo and its agreed palette direction for review.

## Open decisions

- Production-quality logo assets, exact palette values, typography, page composition, responsive layouts, and representative mockups. Spanish and the logo-based black, amber/orange, and light-gray direction are confirmed.
- Root URL behavior, historical galleries, public names, photo credits, consent, and copyright notices.
- Remaining member/admin access operations are tracked in IDN. Judge-code format, expiry, and individual identity binding remain open; a shared code alone must not conflate three judges' votes.
- Optional judge comments and who may see them. Judge-facing anonymity is confirmed in JDG; treatment of identifying marks embedded in image pixels remains open.
- Export format/content, contact delivery or inbox, spam controls, retention, and error handling. No contact message delivery is implemented or authorized by this specification work.
