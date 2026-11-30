# Repository Guidelines

## Incremental Development

Read the [architecture](architecture.md) and relevant [club rules](specs/README.md). Agree on one small, useful behavior, acceptance criteria, and exclusions before coding. Complete and validate it, then wait for the user's review before starting the next task. Update affected documentation alongside the finished change; writing specifications first is not required. Consult ambiguous club policy before implementing it. Every Markdown document must link to another repository Markdown document.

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

Use scoped Conventional Commits, such as `fix(judging): preserve confirmed votes`, with one completed task per commit. Use short-lived branches unless the user requests the current branch. The user reviews and controls staging, commits, and pushes through Neovim/LazyGit; do not perform them unless explicitly delegated. Explain the diff and checks. PRs describe behavior, relevant requirement IDs, validation, migrations, and UI screenshots. Preserve unrelated local changes.
