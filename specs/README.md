# Club Rules and Project Reference

Read the [contributor guide](../AGENTS.md) and [architecture](../architecture.md) before implementation.

This directory preserves club rules, decisions and pending capabilities. The project uses small incremental deliveries, not specification-driven development. The [guided learning agreement](delivery.md#guided-learning-collaboration) applies to any agent: the agent implements and explains; the user participates in decisions and review, with optional coding.

## Workflow

1. Choose one small, useful outcome; agree on acceptance criteria and exclusions. Existing requirement IDs are references, not a prerequisite for a task.
2. Resolve ambiguous club rules before implementing dependent behavior.
3. The agent implements and validates the change, updating affected documentation in the same delivery. No specification-first phase or required user coding exercise is involved.
4. Explain the diff and validation; the user reviews and creates the commit in Neovim/LazyGit before the next task starts. See [DEV-24 through DEV-26](delivery.md#incremental-deliveries).

Confirmed requirements reflect the founder's decisions. Proposed technical defaults are labeled. Open decisions are not approved behavior and must not be silently implemented. Material changes to confirmed policy require explicit agreement and specification updates.

## Reference documents

| Document | Requirement prefix | Coverage |
| --- | --- | --- |
| [Member onboarding milestone](onboarding.md) | ONB | First application slice, technical and operational defaults |
| [Identity and account access](identity.md) | IDN | Private accounts, activation, recovery, access boundaries |
| [Membership](membership.md) | MEM | Divisions, audited manual assignments and season movement |
| [Competitions](competitions.md) | EVT | Custom titles, photo carousel, creation modal, audited draft deletion, announcement, rescheduling, themes, private submissions |
| [Judging](judging.md) | JDG | Invited judges, synchronized projection, definitive votes/comments, rounds, placements and ties |
| [Standings](standings.md) | PTS | Participation, awards, totals, filters |
| [Annual awards](awards.md) | AWD | Monthly and annual eligibility |
| [Media](media.md) | MED | JPEG storage, processing, retention |
| [Publishing and UI](publishing.md) | PUB | Evolving visual baseline, administrator UX redesign/discovery, monthly gallery, public and judge experiences |
| [Delivery](delivery.md) | DEV | Git, tests, CI, production release |

## Implementation order

Accounts, membership, events, private uploads, division judging, private Foto del mes deliberation and private standings are implemented. Deliver subsequent capabilities in small, reviewable steps against these existing boundaries. Monthly awards precede their official publication and annual qualification; the roadmap below does not authorize implementing an entire milestone at once.

## Open decision ownership

The club owns competition policy, privacy/publication rights, and result correction rules. Technical choices may be made within the accepted architecture, but hosting and its operating budget remain deferred. Spanish and the curated-gallery HTML reference are approved. The [publishing specification](publishing.md#approved-visual-reference) records the palette, typography, and alternating monthly-entry layout. All accepted entries become public only with administrator publication; Sobre nosotros remains separate. A standalone club logo is supplied; further UI refinements remain open; participation permission follows external club terms. The public UI milestone redirects `/` to `/home` and applies the approved light styling to the existing account screens.

The administrator dashboard is provisional and requires richer color and better UX. All UI designs may change. Each redesign task addresses only the affected workflow: resolve relevant design questions, review mockups when needed and update decisions alongside delivery under [PUB-21 through PUB-23](publishing.md#administrator-ux-redesign-and-design-process). Designing the entire experience upfront is not required.

The current [club identity and overview](publishing.md#club-identity-and-administrator-overview) uses Montserrat/Open Sans, orange/graphite/silver and light neutral surfaces, superseding the earlier cream and Poppins/Inter baseline below. Other route structures remain subject to individual review. Earlier visual iterations use the supplied cream/orange mockups with a full-width, uncropped winning-photo banner, decorative blur, and Ganadores del mes. See the [responsive review previews](../docs/design/README.md). Judging now uses 1–5 scores, median advancement, and staged fifth-to-first placements under [JDG](judging.md); simple half-elimination and discretionary advancement counts are superseded.

The reviewed overview and landing are approved for working implementation under [PUB-27 through PUB-31](publishing.md): `/admin`, cream branding, existing member/event flows, combined filters, real metrics, and safe recent activity. Private uploads follow EVT-19 through EVT-22 and MED-08 through MED-11. Guided division judging follows JDG-16 through JDG-27 and MED-12, including independent browser-tab sessions, administrative photo identity, focused workspaces and control-free paginated projection. Standings, champion awards and publication remain separate features. Clara Minimal with local Poppins/Inter supersedes earlier palettes and fonts under PUB-33; see the [judging interface review](../docs/design/judging/README.md).

The implemented private standings milestone is the [league ledger and tables, PTS-08–14](standings.md), now including the [deliberated Foto del mes](awards.md) bonus. Public monthly publication and the administrator full-gallery ZIP export are implemented; annual gala awards and seasonal movement remain future deliveries. Master Shot awards one combined first place; Foto del año awards one first place each for B&W and color. Their special gala experience requires separate design/review, not a copy of the monthly selection screen.
