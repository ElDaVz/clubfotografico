# Specification Index

Read the [contributor guide](../AGENTS.md) and [architecture](../architecture.md) before implementation.

## Workflow

1. Identify the requirement and its stable ID below.
2. Resolve relevant open decisions with the club before implementing dependent behavior.
3. Update the specification, implement its approved behavior, and add meaningful validation in the same focused change.
4. Include requirement IDs and validation evidence in the PR. Keep implementation and specs aligned as behavior changes.

Confirmed requirements reflect the founder's decisions. Proposed technical defaults are labeled. Open decisions are not approved behavior and must not be silently implemented. Material changes to confirmed policy require explicit agreement and specification updates.

## Specifications

| Document | Requirement prefix | Coverage |
| --- | --- | --- |
| [Membership](membership.md) | MEM | Divisions and season movement |
| [Competitions](competitions.md) | EVT | Monthly schedule, themes, submissions |
| [Judging](judging.md) | JDG | Scores, rounds, advancement, placements, ties |
| [Standings](standings.md) | PTS | Participation, awards, totals, filters |
| [Annual awards](awards.md) | AWD | Monthly and annual eligibility |
| [Media](media.md) | MED | JPEG storage, processing, retention |
| [Publishing and UI](publishing.md) | PUB | Public pages, admin and judge experiences |
| [Delivery](delivery.md) | DEV | Git, tests, CI, production release |

## Implementation order

Foundation documentation and documentation CI come first. Next resolve identity/access, judging operations, image fidelity, and UI decisions, then scaffold the application with real build, lint, type, and test checks. Implement membership and event entry before judging; implement standings and annual awards against the approved judging contract. Enable public publication only after result finalization is defined.

## Open decision ownership

The club owns competition policy, privacy/publication rights, and result correction rules. Technical choices may be made within the accepted architecture, but hosting and its operating budget remain deferred. UI direction must be discussed before building the visual experience.
