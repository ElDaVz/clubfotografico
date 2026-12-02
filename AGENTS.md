# Repository Guidelines

## Incremental Development

Use incremental development, not specification-driven development. Read the [architecture](architecture.md) and relevant [club rules](specs/README.md). Agree on one small, useful outcome, acceptance criteria, and exclusions. Implement and validate it, then wait for user review before the next task. Update affected documentation alongside the change; no specification-first phase or new requirement ID is required. Consult ambiguous club policy. Every Markdown document must link to another repository Markdown document.

## Guided Collaboration

Keep UI copy task-focused: no development reminders, feature inventories or roadmap announcements. Use concise documentation for enduring rules and decisions; use dialogs for optional detail, labelled icons for actions, and retain necessary safety warnings.

Any agent working here implements and validates by default. The user learns through explanations, decisions and review; writing code and exercises are optional. Before a task, briefly explain the problem, affected layers, meaningful alternatives and recommendation. At delivery, walk through relevant code/data flow, checks, operation and limitations. Start concise and deepen explanations on request; do not lecture line by line or require quizzes to continue. Build technical judgment alongside a commercial product. Keep learning experiments separate from integrated changes and preserve security, data and test standards. Follow the [collaboration agreement](specs/delivery.md#guided-learning-collaboration), independently of agent vendor or chat history.

## Project Structure & Module Organization

`src/app/` contains Next.js routes, `src/components/` UI, `src/modules/` domain services, and `src/shared/` infrastructure. `tests/` separates unit, integration, and browser tests. `public/` contains assets, `drizzle/` migrations, `specs/` club rules, and `.github/workflows/` CI. Keep domain rules independent of UI and storage vendors.

## Build, Test, and Development Commands

- `npm run dev`: run locally; `npm run build`: validate a production build.
- `npm run lint`, `npm run typecheck`, `npm run format:check`: static checks.
- `npm test`: unit tests; `npm run test:integration` and `npm run test:e2e`: configured isolated integration/browser tests.
- `python3 scripts/check_docs.py` and `python3 -m unittest discover -s scripts/tests -v`: documentation checks.
- `git diff --check`: whitespace checks. See [setup and isolated verification](README.md) before database-backed tests.

## Coding Style & Naming Conventions

Use strict TypeScript, two-space indentation, PascalCase components, camelCase functions, Prettier, and ESLint. Use four-space indentation for Python. Remove proven unused code and obsolete tests in focused tasks; check references and framework entrypoints first. Preserve migrations and compatibility paths unless their removal is separately justified.

## Testing Guidelines

Tests must verify current behavior and meaningful failures. Run affected checks during development and the full application suite before integration. Documentation-only tasks use documentation checks. Never weaken or skip failures to obtain green CI. Never test against development or production data. See [delivery](specs/delivery.md).

## Commit & Pull Request Guidelines

Use scoped Conventional Commits, such as `fix(judging): preserve confirmed votes`, with one completed task per commit. Use short-lived branches unless the user requests the current branch. The user reviews and controls staging, commits, and pushes through Neovim/LazyGit; do not perform them unless explicitly delegated. Explain the diff and checks. PRs describe behavior, validation, migrations, UI screenshots and existing requirement IDs when useful. Preserve unrelated local changes.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
