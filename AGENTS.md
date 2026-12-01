# AGENTS.md

Engineering conventions for anyone, human or agent, working on this repository.

## What this is

Lastro answers questions about a fictional fund's rules using only a set of fictional, dated documents. Every answer
quotes the passage it relies on, says what the rule does not cover, and shows the period in which it is valid. When
the documents do not answer, it says so and routes the question to a person. Everything here (company, people,
documents, rules) is fictional.

## Stack

TypeScript, Astro with server rendering, Cloudflare Workers and D1. Node version in `.nvmrc`.

## Commands

| Command | What it does |
|---|---|
| `make setup` | Install dependencies, generate Worker types, apply migrations to the local database, install the test browser |
| `make dev` | Run the app locally with a local D1 database |
| `make lint` | ESLint and `astro check` |
| `make test` | Unit and integration tests, no network |
| `make e2e` | Browser tests against a local dev server |
| `make record` | Record the 30-second kit case from a browser script into `recordings/kit-case.webm` |
| `make validate-corpus` | Validate the official base and each test copy |
| `make baseline-mock` | Run the plain-chatbot baseline against a fake model, no network |
| `make baseline PROVIDERS=cerebras,gemini` | Call the listed providers for questions not yet recorded, using keys from `.dev.vars` |
| `make baseline-replay` | Rebuild `eval/reports/b1.md` from recorded answers only, no network |
| `make eval-rehearsal` | Run the planted rehearsal controls and write `eval/reports/rehearsal.md`, no network |
| `make build` | Production build |

## Layout

```
corpus/documents/    fictional documents, one file per version
corpus/adversarial/  labelled test copy used only for indirect injection tests
corpus/conflict/     labelled test copy with contradictions, used only for conflict tests
eval/kit/            the challenge starter kit as given, used only by the plain-chatbot baseline
eval/gold/           development question set and the hash of the held-out set
eval/runs/           recorded outputs of each run
eval/reports/        reports per category
migrations/          D1 schema
src/domain/          types, validity by date, document priority, dependencies (pure, no I/O)
src/answering/       answering path, prompt, checks
src/llm/             model providers and fallback
src/desk/            requests routed to a person
src/rehearsal/       what changes when a document version changes
src/evaluation/      metrics, baselines, runner
src/storage/         database interface and implementations
src/web/             Astro app: pages (routes), views, components, styles, i18n
tests/               unit, integration, e2e
```

## Conventions

- Code, identifiers, commits and pull requests in English. Conventional Commits.
- No comments in code, except for a constraint the code cannot show.
- `src/domain` is pure and tested without network.
- Validate at the boundary (user input, external APIs), not between internal functions.
- Every user-facing string lives in `src/web/i18n/pt-BR.json` and `src/web/i18n/en.json`, never in a template.
- Validity, document priority and the quoted passage are decided by code, never by the model.
- Unmeasured numbers are written as `__`, never estimated.
- Dependencies: permissive licenses only; `package.json` and `package-lock.json` change in the same commit.
- Secrets never enter the repository. Local keys go in `.dev.vars`, which is ignored. gitleaks runs in CI.
- Every live model call from a script goes through `withBudget` (`src/llm/budget.ts`), capped by `LLM_CALLS_PER_DAY`.
