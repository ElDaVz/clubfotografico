# Publishing, Administration, and UI

Status: capabilities, Spanish interface, initial visual baseline, and monthly gallery behavior confirmed; administrator UX redesign required. Visual design may evolve through the discovery and review process below. Remaining access operations and publication permissions are pending. See the [index](README.md), [awards](awards.md), and [architecture](../architecture.md).

## Confirmed requirements

- **PUB-01:** `/home` presents a dynamic landing page with the published foto del mes banner, the top three photos in each division, a gallery of all accepted entries for the latest published month, a separate Sobre nosotros section, and a contact flow where prospective members supply an email address.
- **PUB-02:** `/tablas` presents the standings and filters in PTS-05. Public content changes when administrators explicitly publish approved results.
- **PUB-03:** Members upload entries for eligible events. Invited judges enter through a unique code and use a phone-friendly interface showing the current division, photos, their own scores, and judging progress.
- **PUB-04:** Administrators create and control events, start rounds/division judging, inspect data and progress, correct data through auditable workflows, export information, and publish winners with an explicit action.
- **PUB-05:** Superseded by JDG-17: guided rounds have no stop control or timer; administrators start each round manually.
- **PUB-06:** Publishing must use a consistent finalized result set. Private submissions, unpublished scores, and contact emails must not leak into public responses or image URLs.
- **PUB-07:** Members use the private accounts defined in [identity and account access](identity.md). The shared monthly link leads into their authenticated entry flow. Administrators maintain the roster and may upload on a member's behalf. Public member profiles are deferred; winner credits and names in standings remain separate.
- **PUB-08:** Show the event's start date/time in Guatemala time as the hard submission deadline, plus upload progress and completion status. Permit member edits only before the cutoff defined in EVT. A stale screen must report rejected late operations rather than imply acceptance.
- **PUB-09:** Present anonymous entries to judges under JDG-10. Save scores individually, confirm acknowledged saves, and make confirmed votes and comments immutable under JDG-11, JDG-12 and JDG-19. Closed-round requests must fail clearly without changing results.
- **PUB-10:** The first release uses Spanish across public, member, judge, and administrator screens. A bilingual release is not currently in scope.
- **PUB-11:** Follow the current curated-gallery reference and palette below until revised through PUB-21 through PUB-23, using the club's existing logo. The supplied light-background logo sheet is available for design review; a clean standalone production export remains pending. Do not invent additional cultural symbols.
- **PUB-12:** The monthly gallery includes every accepted entry from the latest published monthly competition, including non-winning photos. Show title, photographer credit, division, photographic category (B&W/color), and competition month. Show awards only where applicable; never expose private scores or judge information. Label Master/A/B/C as divisiones, distinct from photographic categories.
- **PUB-13:** Keep entries private throughout submissions and judging. An administrator's explicit results-publication action publishes the monthly gallery and winner sections from the same coherent finalized result set. Public media access follows [MED-03](media.md). Publication failure leaves the previous published content available.
- **PUB-14:** Use alternating image/text rows for the monthly gallery, following the reference's Sobre nosotros layout: image left/details right, then details left/image right. On phones, stack each image above its details. Preserve the full photo composition rather than cropping it to fill a row. Keep the actual Sobre nosotros section separate.
- **PUB-15:** Keep the previous published month visible until a newer month is published; do not select an unpublished event merely because the calendar month changes. Before the first publication, show an honest empty state without sample winners or entries.
- **PUB-16:** Remove the reference's Participar en octubre button and equivalent month-specific participation buttons. Preserve the Foto del Mes banner, top three winners per division, club information, and contact section.
- **PUB-17:** Redirect `/` to the public `/home` page. Public navigation links only to implemented pages and sections; administration remains reachable through the protected account flow. Preserve existing account and API URLs.
- **PUB-18:** Apply the current light palette and typography to login, activation, recovery, Mi cuenta, and member administration as well as the public page. Preserve account behavior, permissions, labels, validation, and status feedback. Provide responsive forms, tables, and long invitation links.
- **PUB-19:** The public UI milestone implements the public shell and honest empty states before any photo-publication backend exists. No sample results, dormant gallery services, or fake submissions are needed. Implement actual alternating photo rows with real publication data in a later milestone. Keep Sobre nosotros factual; show a contact-channel-pending message until a real destination and handling are defined, without a nonfunctional submission form.
- **PUB-20:** Bundle Cormorant Garamond, Outfit, and Fira Code locally with license notices; no runtime font or Tailwind CDN requests. The original visual milestone used text club identity; the redesign previews use the supplied logo under PUB-26. Keep search-engine indexing disabled until launch readiness is decided. No database or API changes are part of this visual milestone.

- **PUB-21:** The current administrator dashboard is provisional and requires a UX redesign. Introduce richer, purposeful color and improve navigation, information hierarchy, primary actions, and status feedback. Exact colors, layouts, and components remain to be agreed; this requirement does not approve a specific redesign.
- **PUB-22:** All UI designs may evolve, including public pages, account screens, the current palette, typography, and supplied mockup. Prior visual approval establishes a baseline, not a permanent restriction. Agree on material revisions for the affected task and update documentation alongside the implemented change.
- **PUB-23:** The agent leads discovery for the specific workflow being changed. Discuss relevant tasks, priorities, navigation, information density, colors, components, device usage, feedback or accessibility as needed for that task. Explain meaningful alternatives and resolve material design questions with the club; review mockups when they help assess the change. Deliver one small, useful improvement and record agreed decisions alongside it. A complete redesign or specification-first phase is not required.

- **PUB-24:** Evolve the administrator experience through individual reviewable improvements. Use a club-wide Resumen general with pending actions and the current event first, followed by membership/event totals, standings, round summaries, and recent activity. Target navigation comprises Resumen general, Socios, Eventos, Tablas y puntos, and Resultados; expose only implemented destinations. Support year, month, division, and photographic-category filters where relevant. Members, events, private uploads, division judging, private Foto del mes and private standings are implemented; annual awards and results publication remain pending. Review previews may label planned capabilities, but production must not show fake statistics or nonfunctional actions.
- **PUB-25:** Adopt the supplied Admin · Resumen general and Landing A · Crema, ganadora al centro HTML mockups as the new design references. Use cream surfaces, a dark administrator sidebar, orange accents, and distinct readable status colors. Prioritize laptop administration and support phones with stacked cards, usable navigation, and bounded table scrolling. Display current round number and stage, never a predetermined total number of rounds. Summaries distinguish median cutoff, advancing photos, tied placement groups, and independent round scores under [JDG](judging.md).
- **PUB-26:** The landing page's first view prioritizes the Foto del Mes in a full-width banner. Preserve the complete winning composition with contain sizing; fill surrounding space with a blurred decorative duplicate and softly fade its lower edge. Keep blur away from readable captions, hide decorative copies from assistive technology, and defer animations. Rename Cuadro de honor to **Ganadores del mes** in headings and navigation while retaining three winners per division. Use the supplied logo's left variant (dark lettering, orange brackets) on cream. Preserve the source sheet without redrawing the mark; clean standalone production artwork remains pending. With no published photo, retain an honest empty state rather than a stock winner.

- **PUB-27:** The revised previews establish the implementation baseline for `/admin`, member/event administration, and the cream public landing. Administrator navigation includes Resumen general, Socios, Eventos, Jueces and Tabla de liga. Keep overview copy actionable; no roadmap cards, capability inventories or developer reminders. Optional scoring detail and CSV choices use dialogs with labelled action icons. Preserve real metrics and permission boundaries.
- **PUB-28:** `/admin` is administrator-only and dynamically reads existing membership, event, and audit services. Show total/active/inactive members, active members without activated accounts, all recorded events, and actionable draft links. Highlight the nearest upcoming announced event by actual start time; otherwise show an explicit empty state. Display dates in Guatemala time. Recent activity exposes only translated allowlisted action labels and timestamps, never raw audit metadata, tokens, invitation links, or private reasons. No database migration or new mutation API is required.
- **PUB-29:** Preserve existing URLs, authentication, mutations, and server-enforced permissions throughout the redesign. Member filters combine name/username search, division, active/inactive membership, and account activation; event filters combine nominal year and event status. Filters change only the visible list and show a clear no-match state. Registration, audited recovery, CSV preview/confirmation, event announcement review, schedule reasons, cutoff checks, and stale revisions retain their behavior. Do not add a photographic-category filter where records have no single category.
- **PUB-30:** The first working cream landing has a full-width empty Foto del Mes banner until publication exists; real photo sizing and decorative duplicate blur are deferred with the publication feature. Rename heading/navigation to Ganadores del mes, using `ganadores-del-mes` while preserving `cuadro-honor` as an anchor alias. Keep division and gallery empty states, separate club information, and honest contact availability. No sample winners, composition guides, speculative media components, or animations are shipped in the application.
- **PUB-31:** Use the supplied logo sheet's left variant on light surfaces through a viewport over the unchanged locally served source sheet, with an accessible club/home label and reserved dimensions. This interim use is approved until clean artwork arrives. Retain text identity on the dark administrator sidebar. No external fonts or image requests are introduced.

- **PUB-32:** Apply [EVT-16 through EVT-18](competitions.md) to administrator events: a Crear evento trigger, cream rounded modal with scrollable fields and accessible focus handling, conditionally visible saved-schedule reason, and a clearly separated destructive Eliminar borrador action on draft details. Its confirmation names the event and offers Cancelar and Eliminar definitivamente. Preserve all other calendar filters, announcement review, permissions, audit privacy, and existing event URLs.

## Approved visual reference

The new cream references below supersede the original palette for the redesign. Existing production screens retain their styling until the reviewed redesign is implemented.

The supplied `galer_a_del_club_edici_n_curada.html` (originally in `/home/daniel/Downloads/`) was the original aesthetic reference, now supplemented and superseded visually by the new previews under PUB-24 through PUB-26, subject to PUB-12 through PUB-16. It defines visual direction, not production content or application behavior. Its four first-place cards do not replace PUB-01's requirement to show three winners per division.

| Role | Color |
| --- | --- |
| Main surface | Cream `#FAF5EA` |
| Card surface | Ivory `#FFFDF7` |
| Primary text / sidebar | Warm charcoal `#1C1917` / `#14110F` |
| Accent | Orange `#F28C1E` |
| Text and link accent | Dark orange `#92400E` |

Retain serif headings, clean body typography, generous spacing, subtle borders, and prominent photography. The reference uses Cormorant Garamond headings, Outfit body text, and Fira Code metadata. Maintain readable contrast when applying the palette, visible keyboard focus, and responsive navigation.

Sample names, photos, dates, and club descriptions are illustrative; obtain approval before using them as production content. The external HTML is not a runtime dependency. The public UI milestone implements PUB-17 through PUB-20; photo-publication capabilities remain planned.

## Administrator UX redesign and design process

The administrator baseline uses a general overview, light workspaces with a dark sidebar and colorful accents, and laptop-first administration with phone support. Supplied mockups informed the cream direction in PUB-25; current palette and typography follow PUB-33. [Revised responsive previews](../docs/design/README.md) are design artifacts; the approved overview and landing baseline is recorded under PUB-27. Refine individual workflows through the incremental, guided collaboration in [DEV-24 and DEV-27 through DEV-30](delivery.md#guided-learning-collaboration). Each task resolves its material design questions without requiring a complete design upfront. The initial design-only milestone and subsequent working overview are historical context, not restrictions on future scoped behavior changes.

## Remaining UI direction for discussion

Propose responsive web experiences rather than native applications initially. Prioritize clear, large controls on the judging screen. Keep division, theme, round, and submission status visible. Support keyboard navigation and explicit loading/saving/error feedback. Refine existing account, member-upload, judge and event-administration screens one scoped task at a time against the current visual baseline.

## Acceptance scenarios

- Unpublished changes do not alter the public winners gallery.
- A failed publication leaves the previous coherent public result set available.
- Judges cannot score the wrong division or a closed round through a stale screen or forged request.
- Contact details are visible only to authorized administrators.
- A member returning to an open upload page after the event start cannot add, replace, or withdraw entries; an unfinished transfer is not shown as an accepted submission.
- A judge confirms a score and optional comment together and sees server-confirmed save status; edits after confirmation are rejected.
- Initial-release interface copy is Spanish throughout public and private flows; public layouts follow the approved curated-gallery reference and palette.
- Before publication, anonymous visitors cannot fetch monthly entries or their media, including non-winning entries. Publishing exposes every accepted entry in the month's gallery and updates winner sections from the same finalized result set.
- Gallery rows alternate image/text placement on desktop and stack image before details on phones. Portrait and landscape compositions remain fully visible.
- Each entry has accurate title, photographer credit, division, photographic category, month, and applicable awards, without private scores or judge details.
- The gallery and the separate Sobre nosotros section both appear. The Foto del Mes banner, top three winners in each division, and contact section remain present; no Participar en octubre or equivalent month-specific participation button appears.
- An unpublished new month leaves the previous published month visible. Before any publication, the page displays an empty state instead of illustrative results.
- Anonymous visitors opening `/` reach `/home` without a database dependency. Existing protected account and administrator routes retain their authorization behavior.
- At desktop and phone widths, navigation is usable by keyboard, forms and long links remain within the viewport, and the public page makes no external font or CDN requests.
- Before contact handling exists, the contact section clearly indicates its pending availability and does not pretend to accept email addresses.

- Each redesign task resolves material questions for the affected workflow with the club, reviews mockups when useful and updates visual/interaction decisions alongside the delivered change.
- Revised designs demonstrate clearer administrator navigation, primary actions, information hierarchy, and status feedback, with purposeful color and accessible desktop/mobile layouts.

- Desktop and phone previews preserve a full portrait or landscape winner, use only decorative blur, and show Ganadores del mes rather than Cuadro de honor.
- Administrator summaries distinguish median elimination, top-five selection, placement rounds, and tie rounds without inventing a fixed round count.

- Anonymous users opening `/admin` are redirected to login; members cannot read its data. Counts reflect real records, pending activation excludes inactive members, and upcoming-event selection ignores drafts and closed events.
- Combined member and event filters produce accurate matches and explicit no-match states without altering source records.
- Administrator activity renders only approved action labels and Guatemala timestamps, with no raw metadata in HTML or client props.
- At 375px and 1280px, the working sidebar, forms, logo, empty hero, and long invitation links remain accessible and within the viewport. Existing account/event workflows still pass.

## Open decisions

- Detailed layouts for member uploads, judging, points corrections, and future event control. The overview and landing previews are approved; member/event read-only filters are defined in PUB-29. A clean standalone logo export remains pending; the supplied sheet supports previews. Animations are deferred.
- Browsing older monthly galleries, credit-name policy, consent/publication permissions, and copyright notices. Photographer credits and all accepted monthly entries are confirmed display requirements; publication permissions must be resolved before enabling publication.
- Remaining member/admin access operations are tracked in IDN. Individual judge binding and event-scoped code expiry are defined in JDG-16; a shared code must not conflate votes.
- Publication rights and treatment of identifying marks embedded in image pixels remain open. Optional, definitive comments and private/anonymized visibility follow JDG-19.
- Export format/content, contact delivery or inbox, spam controls, retention, and error handling. No contact message delivery is implemented or authorized by this specification work.

## Clara Minimal and guided judging revision

- **PUB-33:** Adopt background `#FDFBF7`, stone surfaces `#D9D2C3`, text `#1A1A1A`, warm gray `#7A766E`, and orange `#E86F2A`. Orange is an accent for buttons, active links and small labels. Use locally bundled Poppins headings and Inter body, with purposeful bold/italic emphasis. This supersedes earlier palette and heading/body font choices; retain accessible contrast and licensed local assets.
- **PUB-34:** Guided judging prioritizes the full photo, minimal copy, large 1–5 controls and explicit saving/confirmed/error states. The administrator sees private progress, round summaries and a separately opened anonymous projection. Follow JDG-16 through JDG-21. Review artifacts precede UI implementation; animations beyond score reveal are deferred.

- **PUB-35:** Apply JDG-22 and JDG-23: show the current judge identity and confirmation identity, keep separate tabs independent, replace projection setup with one Abrir proyección button, and remove explicit zoom controls only from judge screens. Preserve full composition and native browser zoom.

## Results publication workflow — not implemented

- **PUB-36:** Distinguish finalized private judging from public results. The monthly administrator workflow must expose division results, Foto del mes, review and an explicit **Publicar resultados** action. Review identifies the event, monthly winner, division winners and accepted gallery entries that will become public. Show pending prerequisites and acknowledged publication success or a retryable failure. Publish the banner, winner sections and monthly gallery coherently under PUB-06 and PUB-12 through PUB-15; repeated requests must not duplicate results. Keep the previous publication visible on failure. Publication permissions remain an open prerequisite; finishing judging alone never makes photos public. Publication and annual gala competitions are pending; private monthly selection follows [AWD-06](awards.md).

## Judging workspace redesign

- **PUB-37:** Apply JDG-24 through JDG-27 with Clara Minimal, local Poppins/Inter and purposeful icons. Administration uses En vivo, Puestos, Rondas and Comentarios tabs; only the active panel renders. En vivo owns judges, division/start/advance/round decisions, projection opening and finalization. Puestos shows private thumbnails/title/code/place with a division filter. Rondas selects division/round and shows individual votes, totals and confirmed decisions. Comentarios filters division, judge and photo with twenty records per page and an accessible detail dialog. Projection has no buttons, links, zoom or fullscreen controls; image-first scenes and a right status rail replace the former page. Paginate results in administration, twelve photos per projected page. Public publication and champion competitions remain separate pending milestones.

## Public event information

- **PUB-34:** Announced competitions have public informational list/detail pages with title, date, description, location and optional processed banner. Drafts and pending/retired banner files are inaccessible anonymously. Announcement does not publish competition entries or results. See [EVT-26–28](competitions.md).

## Home introduction and archival photograph

The actual `/home` route follows the supplied “Club Fotográfico Quetzaltenango.html” reference for its first two sections: a viewport-sized “Revelando miradas.” introduction, followed by a scroll-controlled aperture revealing Foto del mes. The working application remains the only site; no standalone mockup server is maintained. `/galeria` will be a separate Next.js route in a later delivery, rather than the mockup's hash-based alternate view. Do not expose a gallery action before its destination exists.

Use the public archive photograph **Foto del mes · Agosto 2026**, credited to **Hector Urizar**, with **Tema: Flor minimalista (color)** and no title. Keep image and metadata together. Do not copy the mockup's illustrative EXIF values or simulated autofocus status. This revises the empty-hero behavior in PUB-15, PUB-19 and PUB-30 without publishing private competition records or inventing division/gallery results. The static page remains independent of PostgreSQL.

The introduction uses local Poppins/Inter, Clara Minimal, a brief text reveal and a working “Ver foto del mes” anchor. Normal-motion viewports use an approximately 270-screen-percent scroll section with a sticky stage, decorative aperture dial/blades and a side caption revealed with the photo. At full opening the entire composition is visible, without permanent zoom or enlargement beyond its native width. The archive reserves its known 720 × 540 size; once loaded, the image's natural dimensions set the frame ratio and available-height sizing, supporting horizontal, vertical and square photographs without letterboxing the focus layer. On phones, caption follows the photo. Scroll updates are coalesced with `requestAnimationFrame`, not React state updates. These scoped animations supersede earlier hero animation deferrals and the previous blurred-duplicate layout. The public header, dark mode and remaining sections are unchanged.

Without JavaScript, with reduced motion, or when a short viewport cannot contain the photo and caption, render the complete photograph and caption in normal document flow without a prolonged sticky section. Respond to viewport and motion-preference changes and clean up listeners/animation frames on unmount. Failed image loading removes the image and aperture decoration, displays “Fotografía no disponible” and keeps the correct metadata without automatic retries.

The reusable focus overlay is a decorative layer matching the rendered image bounds, independent of its author, subject or aspect ratio. At 95% aperture progress, and only after the image loads and at least half its area is visible, repeat a five-second orange search / green center-lock cycle. Size and movement scale to the frame's short side and relative coordinates; never blur, crop or modify the photograph. Keep the overlay hidden from assistive technology and transparent to pointer/touch input. Hide and reset it below the opening threshold, outside the viewport or while the document is hidden; restart on returning. Disable it without JavaScript, with reduced motion, for failed images and in static layouts. The parent updates readiness only across boolean transitions; CSS animates the reticle and `IntersectionObserver` / document visibility control playback. No autofocus status or fictional EXIF is added to the caption, and no new dependency or publication API is introduced.

Keep the unique `#sobre-nosotros` section after Foto del mes, using the approved biography: “Asociación sin fines de lucro que reúne amantes de la fotografía y realiza diversas actividades fotográficas (talleres, charlas, tours, concursos, eventos benéficos, exposiciones, etc.)”. Preserve navigation anchors and honest division/gallery/contact states.

Later deliveries will introduce concise previews with working links to complete content rather than every photo on the home page; this revises PUB-01 and PUB-14's home layout while retaining the complete-gallery requirement in PUB-12. Activity introductions and supplied exhibition, talk and recognition images remain pending. Do not invent dates, credits or specific activities from the images. Public results publication remains separately pending. See the [incremental collaboration agreement](delivery.md#guided-learning-collaboration).
