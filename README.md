# Shared Expense Tracker

A simple bookkeeping app for everyday expenses, alone or together with a partner or friends. No sign-up by default, it works offline and keeps data on your device, and shared ledgers sync once you are online.

## Develop

Use Node from `.nvmrc`, pnpm from `package.json`, and Python 3 for the requirement trace.

```bash
pnpm install
bash scripts/check.sh            # lint, format check, typecheck, tests, requirement trace
pnpm test:traced                  # only requirement-citing acceptance tests, with branch coverage
pnpm test:mobile                  # every test except the API's and the phone's tests against the API, without Docker
pnpm --filter mobile start        # Expo development server
docker compose -f apps/api/compose.yaml up -d --wait  # the PostgreSQL the API's tests need
pnpm --filter api dev             # the API on Node
pnpm --filter api dev:workers     # the API on Wrangler's local Workers runtime
pnpm --filter api migrate         # run the API's migrations on DATABASE_URL
pnpm --filter api check:hyperdrive staging  # the check against the real Hyperdrive; needs a Cloudflare login
```

The workspace contains the mobile toolchain, the API, and the shared domain module.
Product routes arrive with their capability specs.

Jest discovers `*.test.ts`, `*.test.tsx`, and `*.test.js` under each workspace's
`src/` and `tests/`. Acceptance tests live in the directories listed in `AGENTS.md`;
other tests cite no requirement IDs. Tooling tests live in `tests/tooling/`.
JUnit reports go to `reports/junit/`. Run `pnpm test -- <test-path>` for focused
tests without coverage. `bash scripts/check.sh` runs tests with `--coverage`, and
`pnpm test:traced` collects coverage for acceptance tests. Both enforce the level-2
money coverage threshold in `jest.config.cjs` and write branch counts to
`reports/coverage/coverage-summary.json` and LCOV.

The API's tests connect to a real PostgreSQL, through the Node entry file. With `useApi()`
from `apps/api/tests/support/api.ts`, each test gets a new database with the real
migrations and a server of its own, so sessions sharing the container never meet. When
PostgreSQL cannot be reached, the tests fail and say how to start it.

The `deploy` workflow deploys the API to staging after each merge to `main` that changes
it, and to production when the owner starts it. Each deploy runs the migrations before it
uploads the API's two Workers, the one next to the database first (ADR-0019, ADR-0064).

The API registers a phone only when it has the key of the keyed hash that stands for an IP
(ADR-0022). Locally, start `pnpm --filter api dev` or `dev:workers` with
`IP_HASH_KEY=<any text>`. In each environment the Worker the phones reach has it as a
secret, which the owner sets once with `wrangler secret put IP_HASH_KEY --env <environment>`;
a deploy fails while that Worker has none.

The API creates a new group only while it has a usage configuration and its database is
below the refusal threshold of it (ADR-0065). `pnpm --filter api dev` and `dev:workers`
run under local development's, at the top level of `apps/api/wrangler.database.jsonc`. In
each environment the Worker next to the database opens the issue that tells the owner of
a passed threshold with the secret `GITHUB_ISSUES_TOKEN`, which the owner sets once with
`wrangler secret put GITHUB_ISSUES_TOKEN --env <environment> -c wrangler.database.jsonc`;
a deploy fails while that Worker has none.

Domain source is typechecked using only ES2022 types. Its tests are checked separately
with Jest and Node types, so test tooling cannot enable Node APIs in domain code.

Lint also checks the platform boundary in ADR-0002: `.ios`, `.android`, `.native`, and
`.web` files, `Platform` imports, and `process.env.EXPO_OS` checks stay in mobile
`src/ui/`, and UI cannot import capability code, including
through the `@/` alias. Outside UI, use named React Native imports so namespace,
default, and dynamic imports cannot hide access to `Platform`.

Lint also checks the runtime boundary in ADR-0007: outside `apps/api/src/node.ts`,
`apps/api/src/workers.ts` and `apps/api/src/workers-front.ts`, and the room each imports,
API code uses only the globals and libraries listed in
`eslint.config.mjs`, and is typechecked without Node's types. All of `apps/api` imports
from the domain module only `@shared-expense/domain/api`, never bookkeeping rules.

## Where things are

| What | Where |
|---|---|
| What the system does | `docs/specs/` |
| How the parts fit together | `docs/architecture.md` |
| Why it is built this way | `docs/adr/` |
| Where it is going | `docs/roadmap.md` |
| Plan for each phase | `docs/proposals/` |
| Plans, progress, discussion | GitHub Issues and the Project board |
| Rules for AI agents | `AGENTS.md` |
| Step-by-step procedures for AI agents | `skills/` |
