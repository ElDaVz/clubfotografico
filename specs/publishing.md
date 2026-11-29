# Publishing, Administration, and UI

Status: capabilities, Spanish interface, initial visual baseline, and monthly gallery behavior confirmed; administrator UX redesign required. Visual design may evolve through the discovery and review process below. Remaining access operations and publication permissions are pending. See the [index](README.md), [awards](awards.md), and [architecture](../architecture.md).

## Confirmed requirements

- **PUB-01:** `/home` presents a dynamic landing page with the published foto del mes banner, the top three photos in each division, a gallery of all accepted entries for the latest published month, a separate Sobre nosotros section, and a contact flow where prospective members supply an email address.
- **PUB-02:** `/tablas` presents the standings and filters in PTS-05. Public content changes when administrators explicitly publish approved results.
- **PUB-03:** Members upload entries for eligible events. Invited judges enter through a unique code and use a phone-friendly interface showing the current division, photos, their own scores, and judging progress.
- **PUB-04:** Administrators create and control events, start rounds/division judging, inspect data and progress, correct data through auditable workflows, export information, and publish winners with an explicit action.
- **PUB-05:** Stopping judging presents a clear warning and requires two explicit confirmation actions. Final interaction and distinction from pause remain open in JDG.
- **PUB-06:** Publishing must use a consistent finalized result set. Private submissions, unpublished scores, and contact emails must not leak into public responses or image URLs.
- **PUB-07:** Members use the private accounts defined in [identity and account access](identity.md). The shared monthly link leads into their authenticated entry flow. Administrators maintain the roster and may upload on a member's behalf. Public member profiles are deferred; winner credits and names in standings remain separate.
- **PUB-08:** Show the event's start date/time in Guatemala time as the hard submission deadline, plus upload progress and completion status. Permit member edits only before the cutoff defined in EVT. A stale screen must report rejected late operations rather than imply acceptance.
- **PUB-09:** Present anonymous entries to judges under JDG-10. Save scores individually, confirm acknowledged saves, and allow audited revisions while the round is open under JDG-11 and JDG-12. Closed-round requests must fail clearly without changing results.
- **PUB-10:** The first release uses Spanish across public, member, judge, and administrator screens. A bilingual release is not currently in scope.
- **PUB-11:** Follow the current curated-gallery reference and palette below until revised through PUB-21 through PUB-23, using the club's existing logo. Production-quality logo assets remain pending. Do not invent additional cultural symbols.
- **PUB-12:** The monthly gallery includes every accepted entry from the latest published monthly competition, including non-winning photos. Show title, photographer credit, division, photographic category (B&W/color), and competition month. Show awards only where applicable; never expose private scores or judge information. Label Master/A/B/C as divisiones, distinct from photographic categories.
- **PUB-13:** Keep entries private throughout submissions and judging. An administrator's explicit results-publication action publishes the monthly gallery and winner sections from the same coherent finalized result set. Public media access follows [MED-03](media.md). Publication failure leaves the previous published content available.
- **PUB-14:** Use alternating image/text rows for the monthly gallery, following the reference's Sobre nosotros layout: image left/details right, then details left/image right. On phones, stack each image above its details. Preserve the full photo composition rather than cropping it to fill a row. Keep the actual Sobre nosotros section separate.
- **PUB-15:** Keep the previous published month visible until a newer month is published; do not select an unpublished event merely because the calendar month changes. Before the first publication, show an honest empty state without sample winners or entries.
- **PUB-16:** Remove the reference's Participar en octubre button and equivalent month-specific participation buttons. Preserve the Foto del Mes banner, top three winners per division, club information, and contact section.
- **PUB-17:** Redirect `/` to the public `/home` page. Public navigation links only to implemented pages and sections; administration remains reachable through the protected account flow. Preserve existing account and API URLs.
- **PUB-18:** Apply the approved light palette and typography to login, activation, recovery, Mi cuenta, and member administration as well as the public page. Preserve account behavior, permissions, labels, validation, and status feedback. Provide responsive forms, tables, and long invitation links.
- **PUB-19:** The public UI milestone implements the public shell and honest empty states before any photo-publication backend exists. No sample results, dormant gallery services, or fake submissions are needed. Implement actual alternating photo rows with real publication data in a later milestone. Keep Sobre nosotros factual; show a contact-channel-pending message until a real destination and handling are defined, without a nonfunctional submission form.
- **PUB-20:** Bundle Cormorant Garamond, Outfit, and Fira Code locally with license notices; no runtime font or Tailwind CDN requests. Use text club identity until production logo assets are approved. Keep search-engine indexing disabled until launch readiness is decided. No database or API changes are part of this visual milestone.

- **PUB-21:** The current administrator dashboard is provisional and requires a UX redesign. Introduce richer, purposeful color and improve navigation, information hierarchy, primary actions, and status feedback. Exact colors, layouts, and components remain to be agreed; this requirement does not approve a specific redesign.
- **PUB-22:** All UI designs may evolve, including public pages, account screens, the current palette, typography, and supplied mockup. Prior visual approval establishes a baseline, not a permanent restriction. Record agreed revisions in the specifications before implementing them.
- **PUB-23:** The agent leads detailed discovery before redesign implementation. Ask the club about administrator tasks and priorities, navigation, information density, colors, components, desktop/mobile usage, interaction feedback, and accessibility. Resolve material design questions, present revised mockups for review, and record the club's agreed decisions before coding the redesign.

## Approved visual reference

This section records the current baseline and may be revised under PUB-22.

The supplied `galer_a_del_club_edici_n_curada.html` (originally in `/home/daniel/Downloads/`) is the approved aesthetic reference, subject to PUB-12 through PUB-16. It defines visual direction, not production content or application behavior. Its four first-place cards do not replace PUB-01's requirement to show three winners per division.

| Role | Color |
| --- | --- |
| Main surface | White `#FFFFFF` |
| Secondary surface | Warm gray `#F7F6F3` |
| Primary text | Charcoal `#18181B` |
| Accent | Amber `#F59E0B` |
| Dark accent | Dark amber `#92400E` |

Retain serif headings, clean body typography, generous spacing, subtle borders, and prominent photography. The reference uses Cormorant Garamond headings, Outfit body text, and Fira Code metadata. Maintain readable contrast when applying the palette, visible keyboard focus, and responsive navigation.

Sample names, photos, dates, and club descriptions are illustrative; obtain approval before using them as production content. The external HTML is not a runtime dependency. The public UI milestone implements PUB-17 through PUB-20; photo-publication capabilities remain planned.

## Administrator UX redesign and design process

The existing administrator dashboard is a functional starting point; its present design is not the final experience. The next design session starts with agent-led questions under PUB-23, then reviewed mockups and documented decisions. Discover the club's actual administrative workflow before choosing new dashboard structures or visual treatments. Richer color should clarify actions and states while preserving readable contrast, keyboard access, and usable layouts on desktop and phones.

This follow-up records direction only. No dashboard redesign or design questionnaire is part of this documentation change; discovery resumes in the next design session.

## Remaining UI direction for discussion

Propose responsive web experiences rather than native applications initially. Prioritize clear, large controls on the judging screen. Keep division, theme, round, and submission status visible. Support keyboard navigation and explicit loading/saving/error feedback. The existing account screens adopt the approved styling under PUB-18; new member-upload, judge, and event-administration layouts remain to be discussed.

## Acceptance scenarios

- Unpublished changes do not alter the public winners gallery.
- A failed publication leaves the previous coherent public result set available.
- Judges cannot score the wrong division or a closed round through a stale screen or forged request.
- Contact details are visible only to authorized administrators.
- A member returning to an open upload page after the event start cannot add, replace, or withdraw entries; an unfinished transfer is not shown as an accepted submission.
- A judge can revise their own score while the round is open and sees server-confirmed save status; a closed-round edit produces an error and leaves the recorded score intact.
- Initial-release interface copy is Spanish throughout public and private flows; public layouts follow the approved curated-gallery reference and palette.
- Before publication, anonymous visitors cannot fetch monthly entries or their media, including non-winning entries. Publishing exposes every accepted entry in the month's gallery and updates winner sections from the same finalized result set.
- Gallery rows alternate image/text placement on desktop and stack image before details on phones. Portrait and landscape compositions remain fully visible.
- Each entry has accurate title, photographer credit, division, photographic category, month, and applicable awards, without private scores or judge details.
- The gallery and the separate Sobre nosotros section both appear. The Foto del Mes banner, top three winners in each division, and contact section remain present; no Participar en octubre or equivalent month-specific participation button appears.
- An unpublished new month leaves the previous published month visible. Before any publication, the page displays an empty state instead of illustrative results.
- Anonymous visitors opening `/` reach `/home` without a database dependency. Existing protected account and administrator routes retain their authorization behavior.
- At desktop and phone widths, navigation is usable by keyboard, forms and long links remain within the viewport, and the public page makes no external font or CDN requests.
- Before contact handling exists, the contact section clearly indicates its pending availability and does not pretend to accept email addresses.

- Before a redesign is implemented, material discovery questions have been resolved with the club, revised mockups have been reviewed, and the agreed visual/interaction decisions are recorded in the specs.
- Revised designs demonstrate clearer administrator navigation, primary actions, information hierarchy, and status feedback, with purposeful color and accessible desktop/mobile layouts.

## Open decisions

- Administrator dashboard redesign details, including its color system, navigation, information density, components, and task flows. Production-quality logo assets and new member-upload, judge, and event-administration layouts remain open. The current public visual reference, palette, and alternating gallery layout remain the baseline until agreed revisions are documented.
- Browsing older monthly galleries, credit-name policy, consent/publication permissions, and copyright notices. Photographer credits and all accepted monthly entries are confirmed display requirements; publication permissions must be resolved before enabling publication.
- Remaining member/admin access operations are tracked in IDN. Judge-code format, expiry, and individual identity binding remain open; a shared code alone must not conflate three judges' votes.
- Optional judge comments and who may see them. Judge-facing anonymity is confirmed in JDG; treatment of identifying marks embedded in image pixels remains open.
- Export format/content, contact delivery or inbox, spam controls, retention, and error handling. No contact message delivery is implemented or authorized by this specification work.
