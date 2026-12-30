# Development, Tests, and Delivery

Status: incremental delivery workflow accepted; application checks implemented, hosting pending. See the [repository README](../README.md), [index](README.md), [contributor guide](../AGENTS.md), and [architecture](../architecture.md).

## Git workflow

- **DEV-01:** Use `https://github.com/ElDaVz/clubfotografico.git` as the intended origin. Each commit completes one task with a scoped Conventional Commit message.
- **DEV-02:** Use short-lived branches such as `feat/round-scoring` and focused pull requests unless the user explicitly requests work on the current branch. Initial foundation work on `main` is complete. Rebase merge to preserve atomic commits; repository protection requires separate verification.
- **DEV-03:** PRs include changed behavior, validation, migration implications, and screenshots for UI changes. Link existing requirement IDs when useful; a new ID or specification is not a prerequisite for each task. Require resolved conversations and passing checks on the up-to-date branch; block force pushes and deletion of `main`. Repository settings must be configured and verified separately; a workflow file alone does not protect a branch.

## Test quality and code health

- **DEV-04:** Tests reflect current approved behavior and actual production code. Update affected tests with every behavior change, remove obsolete tests, and cover meaningful outcomes and failure modes. Never weaken assertions, skip failures, or retain obsolete snapshots merely to get green checks.
- **DEV-05:** Remove dead code, unused imports/dependencies, abandoned feature flags, and commented-out implementations. Do not create speculative modules or tests that simply repeat implementation details. No arbitrary coverage percentage is approved; prioritize domain and integration risk.
- **DEV-06:** Application checks cover implemented behavior: independent round scoring, variable finalists, elimination placements, ties, complete-vote closure, concurrent/duplicate requests, additive photo points, authorization and uploads. Add annual eligibility and publication coverage when those behaviors are implemented. Use unit tests for domain rules, isolated PostgreSQL integration tests for persistence/transactions, and browser smoke tests for critical workflows. Run affected checks during development and the full application suite before integration; documentation-only tasks use documentation checks.

## CI rollout

- **DEV-07:** Documentation CI runs on pull requests and pushes to `main`: validate required Markdown, local links/anchors, and validator regression tests. Its documentation job installs no third-party runtime dependencies; application verification is separate.
- **DEV-08:** Application CI uses locked npm installation, Prettier, ESLint, TypeScript checking, Vitest unit/PostgreSQL integration tests, production build, and Playwright Chromium workflow tests. A genuinely resolved and committed lockfile is required; failed dependency installation must block CI rather than fall back to floating resolution or a placeholder job.
- **DEV-09:** Documentation-only changes may use documentation checks. Once application gates exist, ensure the required aggregate check always runs and cannot skip affected application validation. Never run tests against production data.
- **DEV-10:** Keep workflow tokens read-only unless a job specifically needs more; pin external actions to full commit SHAs, set timeouts, and cancel superseded PR checks. Production deployments must be serialized separately and not cancelled mid-promotion by a newer run.

## Disposable human demo

The everyday command is `npm run demo`: prepare isolated mock data, build the application, and run it with its worker on port 3000 without development hot reload. Show three jornadas of the current season: one completed, one active with Foto del mes ready for deliberation and no selected winner, and one empty open salon with a two-hour future deadline. Label the two sets of judge codes separately and provide the deliberation projection link. Demo data, including added people and results, is discarded on shutdown and restored on the next start. A verified prior sandbox may be recovered at startup; never touch ordinary development data. Validate the selected public tunnel origin without weakening authentication or origin checks. See [operation and credentials](../README.md#local-demo).

## Production contract

- **DEV-11:** Production runs on one RackNerd VPS (2 GB) with photographs in Cloudflare R2, as described in the [server guide](../deploy/README.md). Before production, wire deployment to successful checks for the exact `main` commit, build once and promote that tested artifact, verify candidate health before traffic switches, check health afterward, and retain an application rollback path. Failed candidates leave the current release serving; post-switch failures trigger a tested rollback procedure.
- **DEV-12:** Use backward-compatible database migrations so the preceding application can still run. Destructive changes require a separate migration/recovery plan. Application rollback does not imply automatic database rollback. Define and test database/media backups and restoration before launch.
- **DEV-13:** Store deployment secrets in the chosen environment, restrict production to `main`, monitor availability, and document recovery commands once hosting is chosen. CI/CD reduces change risk; it does not guarantee uninterrupted uptime.

## Acceptance and remaining setup

Verify link-check and application test/build failures block merging. Confirm protections through GitHub settings/API and exercise failed rollout/rollback in an isolated environment before launch. GitHub plan/visibility support, credentials, hosting, human-review requirements, and release operations remain to be verified. Do not claim remote enforcement until confirmed.

## Incremental deliveries

- **DEV-24:** Use incremental development, not specification-driven development. Keep one task in progress, delivering one small, demonstrable outcome across the layers it needs. Agree on its outcome, acceptance criteria and exclusions; splitting a large delivery into several commits does not make it incremental. Update affected documentation alongside implementation. Documents under `specs/` preserve club rules, decisions and context; they are not a mandatory planning phase or authorization to build an entire milestone. Preserve existing IDs for reference without requiring new ones for each task. Consult unresolved club policy before implementation. Explain the result and wait for user review before starting the next task.
- **DEV-25:** Audit cleanup candidates with evidence. Remove proven unused code, dependencies, empty or obsolete tests and contradictory documentation in focused deliveries. Check references, framework entrypoints, dynamic loading and meaningful coverage before removal. Pending features, migrations and compatibility paths are not obsolete merely because they are old. Preserve unrelated files and existing data.
- **DEV-26:** The user controls staging, commits and pushes through Neovim/LazyGit unless explicitly delegated. The agent prepares a focused diff, reports checks and teaches review and selective staging; it must not stage, commit or push on the user's behalf by default.

## Guided learning collaboration

- **DEV-27:** This is both a learning project and a commercial product. Any agent implements and validates by default; the user participates through understanding, technical decisions and review. Writing code is optional and increases only when the user wants to try a manageable change. Do not reinterpret a request to learn as a request for the user to implement the system. This agreement applies across assistants and tools without relying on prior chat history.
- **DEV-28:** Before each task, briefly explain the actual problem, affected frontend/backend/database/storage layers, meaningful alternatives, tradeoffs and recommended approach. Invite discussion of consequential decisions without requiring the user to choose routine implementation details. During the change, identify relevant code worth exploring. At delivery, explain what changed, why it works, how data flows, how to verify and operate it, and material limitations or failure signals. Use concrete repository examples rather than isolated lectures or unexplained commands.
- **DEV-29:** Begin with short, plain explanations and define technical terms when introduced. Deepen the discussion as the user asks; avoid overwhelming explanations of every line. Use relevant questions to support reasoning, not mandatory quizzes or exercises that block progress. Optional hands-on changes should fit the user's confidence and interest. The goal is growing ability to explain, assess and maintain the system, not merely approving completed work or typing commands.

  During validation, explain the risk being checked, why the selected tests cover it, and what a passing result does and does not demonstrate. Start with focused checks and include affected callers; reserve full verification for integration or evidence of broader impact. Guide optional manual review using the relevant browser tools, while the agent remains responsible for automated validation.
- **DEV-30:** Learning does not lower commercial quality requirements. Keep exploratory experiments separate from changes intended for integration; preserve authorization, secrets, historical records, migration safety and meaningful tests. Never use development or production data as disposable exercises. Deliver one reviewable task at a time under DEV-24 and leave Git actions to the user under DEV-26.

## CI repair acceptance

- **DEV-20:** Preserve license wording while removing trailing whitespace; documentation, whitespace and aggregate required checks remain mandatory.
- **DEV-21:** Dialog dismissal restores scrolling and trigger focus, including Escape, backdrop, programmatic close and rapid reopening; saving blocks dismissal. Native delayed close events must not affect a reopened dialog.
- **DEV-22:** Worker startup checks PostgreSQL schema and authenticated storage, even with an empty queue. Diagnostics contain only allowlisted categories/codes, never connection strings, credentials or SDK payloads. See [media requirements](media.md).

- **DEV-23:** Isolated full verification creates and removes a uniquely named `_test` database and `-test` bucket, uses a separate production build directory and browser port, and preserves running development services. `PLAYWRIGHT_BASE_URL` and `NEXT_DIST_DIR` default to the usual local values; overrides support isolated verification. See [repository setup](../README.md).
