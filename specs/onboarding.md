# First Application Milestone: Member Onboarding

Status: approved implementation contract. Runtime validation status belongs in the [repository README](../README.md). See [identity](identity.md), [membership](membership.md), and [architecture](../architecture.md).

## Requirements

- **ONB-01:** Build Spanish login, activation, recovery, private account, and administrator roster screens. Use functional black, amber/orange, and gray styling with the club name as text until production logo assets are available. Public pages, photo uploads, events, judging, scoring, and public profiles are outside this milestone.
- **ONB-02:** Members choose their username during activation: 3–32 ASCII letters, digits, periods, underscores, or hyphens; uniqueness is case-insensitive. Names and stable member identities remain separate. Passwords accept 15–128 characters without composition rules and use asynchronous scrypt hashing with a random salt.
- **ONB-03:** Activation invitations last seven days; recovery invitations last one hour. Store token hashes, bind tokens to their intended target and purpose, and consume them only on a successful form submission. Reissuing revokes previous unconsumed invitations for the same purpose and target. Opening a link does not consume it.
- **ONB-04:** Before issuing recovery, administrators confirm identity through an established WhatsApp conversation or in person and record the verification method. Sharing is manual; no WhatsApp integration or email delivery is required. Administrators use username/password login without MFA. Bootstrap the first administrator interactively, without default credentials.
- **ONB-05:** Sessions have a maximum lifetime of 24 hours. Check current account status, membership eligibility, and credential version on protected server operations. Recovery invalidates older sessions. Enforce server authorization, mutation origin checks, shared database throttling, and secret-free audit records. Clearing the local session cookie signs out that browser.
- **ONB-06:** Administrators create new members in C, correct names, deactivate/reactivate membership, issue invitations, and manually change divisions under MEM-08. Preserve records rather than hard-delete. Deactivation invalidates member access and must not resurrect old sessions on reactivation.
- **ONB-07:** Initial roster import accepts UTF-8 CSV with exactly `nombre,division` headers and `Master`, `A`, `B`, or `C` divisions. Preview validation before explicit confirmation, then revalidate and atomically import. Reject ambiguous duplicate names within the import or matching existing roster records; do not merge automatically. Enforce active capacities Master 3, A 8, B 10. Existing divisions enter through initial roster import; ordinary new-member creation uses C. No example club records are production seeds.
- **ONB-08:** Use Next.js App Router, strict TypeScript, npm, PostgreSQL/Drizzle migrations, NextAuth.js v4 Credentials, ESLint, Prettier, Vitest, and Playwright. Pin exact versions and commit a genuinely generated npm lockfile. Do not fabricate a lockfile if dependency resolution is unavailable. Keep authentication and membership services separate from delivery code.
- **ONB-09:** CI runs documentation, formatting, lint, types, unit tests, isolated PostgreSQL migration/integration tests, production build, and Chromium workflow tests, with an aggregate required check. Do not substitute mocks or skipped tests for unavailable integration infrastructure. Hosting and deployment remain deferred.

## Acceptance

Test complete onboarding and recovery, expired/reissued/replayed tokens, concurrent redemption, case-insensitive username collisions, invalid credentials, logout/expiry, session revocation, direct unauthorized requests, member/admin separation, deactivated membership, roster capacities, atomic CSV import, and audit attribution. Use synthetic data only. Run browser tests against the production build.

## Operational defaults

Throttle login per username (10 attempts per 15 minutes) and source (300 per 15 minutes); throttle token redemption per source (100 per 15 minutes). Hash throttle keys and expire old buckets. A trusted reverse proxy may supply the source address only when explicitly configured; without one, the source bucket is shared. Use fresh random tokens and keep invitation/reset secrets out of logs and audit metadata. Administrative recovery of the first administrator remains an operator procedure using the interactive bootstrap/recovery command.
