# Publishing, Administration, and UI

Status: confirmed capabilities; visual design and access details pending. See the [index](README.md), [awards](awards.md), and [architecture](../architecture.md).

## Confirmed requirements

- **PUB-01:** `/home` presents a dynamic landing page with the published foto del mes banner, the top three photos in each division, club information, and a contact flow where prospective members supply an email address.
- **PUB-02:** `/tablas` presents the standings and filters in PTS-05. Public content changes when administrators explicitly publish approved results.
- **PUB-03:** Members upload entries for eligible events. Invited judges enter through a unique code and use a phone-friendly interface showing the current division, photos, their own scores, and judging progress.
- **PUB-04:** Administrators create and control events, start rounds/division judging, inspect data and progress, correct data through auditable workflows, export information, and publish winners with an explicit action.
- **PUB-05:** Stopping judging presents a clear warning and requires two explicit confirmation actions. Final interaction and distinction from pause remain open in JDG.
- **PUB-06:** Publishing must use a consistent finalized result set. Private submissions, unpublished scores, and contact emails must not leak into public responses or image URLs.

## Proposed UI direction for discussion

Build responsive web experiences rather than native applications initially. Prioritize photos on public pages and clear, large controls on the judging screen. Keep division, theme, round, and submission status visible. Support keyboard navigation, readable contrast, and explicit loading/saving/error feedback. These principles do not approve a particular visual design.

## Acceptance scenarios

- Unpublished changes do not alter the public winners gallery.
- A failed publication leaves the previous coherent public result set available.
- Judges cannot score the wrong division or a closed round through a stale screen or forged request.
- Contact details are visible only to authorized administrators.

## Open decisions

- Spanish-first versus bilingual UI, brand assets, typography, palette, page composition, and representative mockups.
- Root URL behavior, historical galleries, public names, photo credits, consent, and copyright notices.
- Member/admin authentication and recovery; code format, expiry, and judge identity binding. A shared code alone must not conflate three judges' votes.
- Optional judge comments and who may see them; anonymous judging and removal of photographer-identifying metadata.
- Export format/content, contact delivery or inbox, spam controls, retention, and error handling. No contact message delivery is implemented or authorized by this specification work.
