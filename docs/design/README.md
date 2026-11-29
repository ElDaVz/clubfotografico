# Administrator and Landing Design Review

These responsive, standalone previews implement the design-review deliverable in [PUB-24 through PUB-26](../../specs/publishing.md), using the confirmed [judging rules](../../specs/judging.md). They do not change application routes, authenticate users, connect to PostgreSQL, or implement competition operations.

## Review the previews

From the repository root, run `python3 -m http.server 8080 --bind 127.0.0.1`, then open:

- [Administrator overview](admin.html): cream workspace, dark navigation, pending actions, event summary, metrics, standings structure, and round explanations.
- [Public landing](landing.html): full-width banner with complete composition, blurred backdrop, Ganadores del mes, alternating gallery rows, and separate club/contact sections. Use its horizontal/vertical links to inspect both formats.

Review at 1280px and 375px widths. Sidebar navigation becomes a horizontally scrollable navigation strip on phones; cards stack and wide tables scroll within their own region. Keyboard focus remains visible. The previews use bundled fonts and make no external requests. Filters are labeled design representations; they are not working application controls. Links navigate only within these review artifacts.

## References and assets

User-supplied references: `Admin · Resumen general-html.zip`, `Landing A · Crema, ganadora al centro-html.zip`, and `Logo · versiones para fondo claro.png`, originally in `/home/daniel/Downloads/`. The previews translate their direction into standalone HTML/CSS without importing React preview runtimes or external fonts.

The original logo sheet is preserved byte-for-byte in `assets/logo-versions.png`. An SVG viewport displays its left logo variant without modifying or redrawing it. Interim application use through the same viewport is now approved under PUB-31; replace it with a clean standalone export when available. The dark admin sidebar retains a text identity because the supplied marks are intended for light backgrounds.

The two composition SVGs are deliberately schematic layout guides authored for this review, not photographs or real winners. All metrics and credits are placeholders, explicitly identified as such. Production must retain honest empty states until real publication data exists. No sample records are seeded. Animations and detailed member/event/judging/correction screens remain future work.

## Implementation boundary

The overview and landing baseline has been reviewed and approved under PUB-27 through PUB-31. Deliver members and event-calendar changes first against existing services; implement uploads, judging, standings, and publication as separate functional features. Preserve permissions, audit trails, current tests, and existing account/API URLs. Never transplant the mockup's fixed “round N of N,” sample percentages, mentions, or fake counts into production.
