# Repository Guidelines

## Specification-Driven Development

Read the [architecture](architecture.md) and [specification index](specs/README.md) before changing behavior. Specifications are the source of truth. Update the relevant specification before implementation, link changes to requirement IDs, and validate the documented behavior. Mark unresolved rules explicitly; do not invent club policy. Every Markdown document must link to another repository Markdown document.

## Project Structure & Module Organization

`specs/` contains product, domain, and delivery specifications. `scripts/` contains repository checks and their tests. `.github/workflows/` contains CI. Application code is not scaffolded yet; follow the proposed module boundaries in the architecture when introducing it. Keep domain rules independent of UI, database access, and storage vendors.

## Build, Test, and Development Commands

- `python3 scripts/check_docs.py`: validate documentation links and required foundation documents.
- `python3 -m unittest discover -s scripts/tests -v`: test the documentation validator.
- `git diff --check`: detect whitespace errors before committing.

There are no application build or development commands yet. Add real commands and corresponding CI checks when the application is introduced.

## Coding Style & Naming Conventions

Use strict TypeScript for the application, two-space indentation, PascalCase React components, camelCase functions, and descriptive module names. Configure formatting and linting with the application scaffold. Use four-space indentation for Python. Remove unused code, imports, dependencies, obsolete tests, and commented-out implementations; avoid speculative scaffolding.

## Testing Guidelines

Tests must remain useful for the current implementation and approved specifications. Update them with behavior changes, cover meaningful outcomes and failure cases, and remove superseded tests. Never skip or weaken failing tests to obtain green CI. See the [delivery specification](specs/delivery.md) for required application coverage.

## Commit & Pull Request Guidelines

There is no historical convention yet. Adopt scoped Conventional Commits, such as `docs(judging): define round scoring`. Each commit completes one task. Initial documentation, setup, and CI may go directly to `main`. After foundation checks pass and protection is configured, use short-lived branches and focused PRs. Include specification IDs, behavior changes, validation, migration implications, and screenshots for UI changes.
