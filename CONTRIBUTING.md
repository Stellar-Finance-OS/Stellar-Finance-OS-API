# Contributing to finance-os-api

Thanks for helping build Stellar Finance OS. This guide gets you from clone to merged PR.

By taking part you agree to follow our [Code of Conduct](./CODE_OF_CONDUCT.md). Found a security
problem? **Don't open an issue** — follow [`SECURITY.md`](./SECURITY.md).

## Stellar Wave

This repo takes part in the **Stellar Wave** program on [Drips](https://www.drips.network). Issues
labelled **`Stellar Wave`** are open to outside contributors during each Wave. Comment on the issue
to claim it before you start, so two people don't build the same thing.

## First 30 minutes

1. **Read** [`README.md`](./README.md) (at least §1–§4, §10 and §15) and [`AGENTS.md`](./AGENTS.md).
   The AGENTS.md rules apply to humans too:
   - never store, log or accept a Stellar secret key (`S...`);
   - never use floats (`parseFloat`, `Number()`) on amounts — use strings / `Decimal`;
   - every query on business data filters by `organizationId`;
   - `packages/matching` and `packages/trust` stay pure (no Prisma, no network);
   - every route has a Zod schema for input and output;
   - indexer writes are idempotent (upsert on `txHash + operationIndex`);
   - testnet only.
2. **Set up** the project (prerequisites: Node.js 24, pnpm via Corepack, Docker):

   ```bash
   corepack enable
   pnpm install
   cp .env.example .env
   docker compose up -d
   pnpm db:migrate && pnpm db:seed
   ```

3. **Check** that everything passes before you change anything:

   ```bash
   pnpm check
   ```

   If it fails on a clean checkout, open an issue (or ask on your claimed issue) instead of fixing
   unrelated breakage inside your PR.

4. **Pick one issue** from [`BACKLOG.md`](./BACKLOG.md) or a GitHub issue labelled
   `good first issue` / `Stellar Wave`. Each one lists the files involved, tasks and acceptance
   criteria.

## Running and testing

| Command                               | What it does                                         |
| ------------------------------------- | ---------------------------------------------------- |
| `pnpm dev`                            | Run api, indexer and worker with Turborepo           |
| `pnpm --filter @finance-os/api dev`   | Run one app                                          |
| `pnpm check`                          | Conflict markers, Markdown links, format, lint, typecheck, test (same as CI) |
| `pnpm test`                           | Tests only                                           |
| `pnpm format`                         | Fix formatting with Prettier                         |
| `pnpm db:reset`                       | Drop, re-migrate and re-seed the local database      |

- **Unit tests** live next to the code as `*.test.ts`.
- **Integration tests** (`apps/api/test`, `packages/db/test`) start a throwaway Postgres with
  Testcontainers, so **Docker must be running**.
- **New org-scoped route?** Add it to `apps/api/test/cross-org.test.ts` — a caller from another org
  must get `404`.
- **Changed a route?** The OpenAPI document is generated from its Zod schemas; the frontend builds
  its client from `/openapi.json`, so treat schema changes as API changes.

## Branches

Branch from `main` and name the branch after the issue:

| Prefix                      | Use for                                |
| --------------------------- | -------------------------------------- |
| `feat/<issue>-short-name`   | New behaviour                          |
| `fix/<issue>-short-name`    | Bug fixes                              |
| `docs/<issue>-short-name`   | Documentation only                     |
| `test/<issue>-short-name`   | Tests only                             |
| `chore/<issue>-short-name`  | Tooling, CI, dependencies              |

Example: `feat/42-invoice-send-route`.

## Commits

We use [Conventional Commits](https://www.conventionalcommits.org). A `commit-msg` hook (Husky +
commitlint) checks the format when you commit.

```
<type>(<optional scope>): <summary in the imperative>

feat(api): add invoice send route
fix(matching): flag payments in the wrong asset issuer
docs: explain muxed-address fallback
test(api): cover cross-org access to vendors
```

Types: `feat`, `fix`, `docs`, `test`, `refactor`, `perf`, `build`, `ci`, `chore`, `style`,
`revert`. Common scopes: `api`, `indexer`, `worker`, `db`, `stellar`, `matching`, `trust`, `shared`,
`config`.

Keep commits small and focused — one logical change each. Don't rewrite history on a branch that
someone else has reviewed.

## Pull requests

- **One issue per PR.** Link it with `Closes #<number>`.
- Include tests for the behaviour you add or fix.
- Fill in the PR template.
- CI must be green before a maintainer merges.

### PR checklist

- [ ] Linked issue (`Closes #…`)
- [ ] `pnpm check` passes locally (paste the summary in the PR)
- [ ] Tests added or updated for the change
- [ ] New org-scoped routes added to `apps/api/test/cross-org.test.ts`
- [ ] Every new route has Zod input and output schemas
- [ ] No floats on amounts; no secret keys anywhere (code, tests, fixtures, logs)
- [ ] No mainnet configuration changes
- [ ] Docs (README / package README) updated if behaviour changed

## Using AI assistants

AI-assisted contributions are welcome. You are responsible for every line you submit. Point your
assistant at [`AGENTS.md`](./AGENTS.md) and use the prompt template in
[README §16](./README.md#prompt-template-for-ai-assisted-tasks).

## License

By contributing you agree that your contributions are licensed under the
[Apache License 2.0](./LICENSE).
