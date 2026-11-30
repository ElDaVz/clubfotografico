# Development, Tests, and Delivery

Status: accepted workflow; first application gates defined, execution readiness tracked in the [repository README](../README.md); hosting pending. See the [index](README.md), [contributor guide](../AGENTS.md), and [architecture](../architecture.md).

## Git workflow

- **DEV-01:** Use `https://github.com/ElDaVz/clubfotografico.git` as the intended origin. Each commit completes one task with a scoped Conventional Commit message. There was no preexisting commit history when these conventions were agreed.
- **DEV-02:** Initial specifications, project setup, and CI may go directly onto `main`. Once the foundation passes its checks, configure protection and end this exception. Subsequent work uses short-lived branches such as `feat/round-scoring` and focused pull requests. Rebase merge to preserve atomic commits.
- **DEV-03:** PRs link requirement IDs and include changed behavior, validation, migration implications, and screenshots for UI changes. Require resolved conversations and passing checks on the up-to-date branch; block force pushes and deletion of `main`. Repository settings must be configured and verified separately; a workflow file alone does not protect a branch.

## Test quality and code health

- **DEV-04:** Tests reflect current approved behavior and actual production code. Update affected tests with every behavior change, remove obsolete tests, and cover meaningful outcomes and failure modes. Never weaken assertions, skip failures, or retain obsolete snapshots merely to get green checks.
- **DEV-05:** Remove dead code, unused imports/dependencies, abandoned feature flags, and commented-out implementations. Do not create speculative modules or tests that simply repeat implementation details. No arbitrary coverage percentage is approved; prioritize domain and integration risk.
- **DEV-06:** Application checks must cover independent round scoring, variable finalists, elimination placements, ties, complete-vote closure, concurrent/duplicate requests, additive photo points, annual eligibility, authorization, uploads, and consistent publication. Use unit tests for domain rules, isolated PostgreSQL integration tests for persistence/transactions, and browser smoke tests for critical workflows.

## CI rollout

- **DEV-07:** Current documentation CI runs on pull requests and pushes to `main`: validate required Markdown, local links/anchors, and validator regression tests. It installs no third-party runtime dependencies. It does not claim to test an unimplemented application.
- **DEV-08:** The first scaffold uses locked npm installation, Prettier, ESLint, TypeScript checking, Vitest unit/PostgreSQL integration tests, production build, and Playwright Chromium workflow tests. A genuinely resolved and committed lockfile is required; failed dependency installation must block CI rather than fall back to floating resolution or a placeholder job.
- **DEV-09:** Documentation-only changes may use documentation checks. Once application gates exist, ensure the required aggregate check always runs and cannot skip affected application validation. Never run tests against production data.
- **DEV-10:** Keep workflow tokens read-only unless a job specifically needs more; pin external actions to full commit SHAs, set timeouts, and cancel superseded PR checks. Production deployments must be serialized separately and not cancelled mid-promotion by a newer run.

## Production contract

- **DEV-11:** Hosting is deferred. Before production, wire deployment to successful checks for the exact `main` commit, build once and promote that tested artifact, verify candidate health before traffic switches, check health afterward, and retain an application rollback path. Failed candidates leave the current release serving; post-switch failures trigger a tested rollback procedure.
- **DEV-12:** Use backward-compatible database migrations so the preceding application can still run. Destructive changes require a separate migration/recovery plan. Application rollback does not imply automatic database rollback. Define and test database/media backups and restoration before launch.
- **DEV-13:** Store deployment secrets in the chosen environment, restrict production to `main`, monitor availability, and document recovery commands once hosting is chosen. CI/CD reduces change risk; it does not guarantee uninterrupted uptime.

## Acceptance and remaining setup

Verify link-check failures block CI; after scaffolding, verify intentional test/build failures block merging. Confirm protections through GitHub settings/API and exercise failed rollout/rollback in an isolated environment before launch. GitHub plan/visibility support, credentials, hosting, human-review requirements, and release operations remain to be verified. Do not claim remote enforcement until confirmed.

## CI repair acceptance

- **DEV-20:** Preserve license wording while removing trailing whitespace; documentation, whitespace and aggregate required checks remain mandatory.
- **DEV-21:** Dialog dismissal restores scrolling and trigger focus, including Escape, backdrop, programmatic close and rapid reopening; saving blocks dismissal. Native delayed close events must not affect a reopened dialog.
- **DEV-22:** Worker startup checks PostgreSQL schema and authenticated storage, even with an empty queue. Diagnostics contain only allowlisted categories/codes, never connection strings, credentials or SDK payloads. See [media requirements](media.md).

- **DEV-23:** Isolated full verification creates and removes a uniquely named `_test` database and `-test` bucket, uses a separate production build directory and browser port, and preserves running development services. `PLAYWRIGHT_BASE_URL` and `NEXT_DIST_DIR` default to the usual local values; overrides support isolated verification. See [repository setup](../README.md).
