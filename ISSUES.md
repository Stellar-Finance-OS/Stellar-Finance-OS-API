# Done work — finance-os-api

The record of finished issues, kept for reference: what was asked, and the acceptance criteria the
merged work was held to. Open work lives in [`BACKLOG.md`](./BACKLOG.md); when an issue there is
merged, its section moves here with the same number.

Every issue inherits these acceptance criteria from [`AGENTS.md`](./AGENTS.md), which are not repeated
below:

- No code stores, logs, or accepts a Stellar secret key (`S...`). Transactions are built unsigned.
- Amounts are strings or `Decimal` end to end — no `parseFloat` / `Number()` on an amount.
- Every business query filters by `organizationId`; every new org route is added to
  `apps/api/test/cross-org.test.ts`.
- Every route has Zod input **and** output schemas, so `/openapi.json` stays accurate.
- `pnpm check` (format:check + lint + typecheck + test) passes.
- Testnet only.

| # | Title | Area | Size | Depends on |
|---|---|---|---|---|
| 1 | [Implement the pure payment-matching engine](#1-implement-the-pure-payment-matching-engine) | `packages/matching` | M | — |
| 2 | [Wire the indexer: stream payments with cursor persistence and backfill](#2-wire-the-indexer-stream-payments-with-cursor-persistence-and-backfill) | `apps/indexer` | L | — |
| 3 | [Worker: `match-transaction` and `overdue-invoices` jobs](#3-worker-match-transaction-and-overdue-invoices-jobs) | `apps/worker` | M | 1, 2 |
| 4 | [Clients and vendors CRUD routes](#4-clients-and-vendors-crud-routes) | `apps/api` | S | — |
| 5 | [Invoice lifecycle routes + public payment page](#5-invoice-lifecycle-routes--public-payment-page) | `apps/api` | L | 4 |

Labels used below: `area:*`, `type:feature` / `type:security` / `type:infra`, `priority:p0` (blocks MVP) /
`priority:p1` (needed for pilot) / `priority:p2` (important, not blocking).

---

## 1. Implement the pure payment-matching engine

**Labels:** `area:matching` `type:feature` `priority:p0` · **Build order:** task 7

### Description

Matching incoming payments to invoices is the core of the product (README §5), but
`packages/matching` currently exports only the `MatchResult` type
(`packages/matching/src/types.ts`). Nothing can mark an invoice paid until this exists.

The engine must be a **pure function** — no Prisma, no network, no clock reads (pass `now` in) — so it
can be exhaustively table-tested and reused by the worker (issue 3) and the manual-match route
(issue 8). ESLint already blocks Prisma imports in this package (AGENTS.md rule 4).

Deterministic references already exist and should be reused rather than re-implemented:

- Muxed id → `Invoice.paymentRefId` (the indexer stores `Transaction.muxedId` as a decimal string).
- Memo → `parseInvoiceMemo()` in `packages/stellar/src/memo/invoice-memo.ts` (`INV42` → `42n`).
  If importing `@finance-os/stellar` would pull the SDK into this package, move `parseInvoiceMemo` to
  `@finance-os/shared` instead — it's pure string parsing.
- Amount comparison and arithmetic → `packages/shared/src/money`.

### Tasks

- [ ] Define input types in `packages/matching/src/types.ts`:
  - `MatchableTransaction` — `{ id, direction, assetCode, assetIssuer?, amount, memo?, memoType, muxedId?, from, createdAt }`
  - `OpenInvoice` — `{ id, clientId, paymentRefId: string, assetCode, assetIssuer?, amount, amountPaid, status, dueDate }`
  - `ClientHistory` — `Record<clientId, { knownAddresses: string[] }>`
- [ ] Extend `MatchResult`:
  - `matched` gains `appliedAmount` (amount credited to the invoice), `remaining` (invoice balance after)
    and `newStatus` (`partially_paid | paid`).
  - Add an `overpaidBy` field on `matched` (or a separate `flagged` reason that still carries the invoice id)
    so overpayments are both applied **and** flagged — decide and document which.
- [ ] Implement `matchTransaction(tx, openInvoices, history, opts)` in `src/match.ts`, in priority order:
  1. `direction !== 'in'` → `unmatched`.
  2. `muxedId` present → look up invoice by `paymentRefId`; method `muxed`, confidence `1`.
  3. Memo parses via `parseInvoiceMemo` → look up by `paymentRefId`; method `memo`, confidence `1`.
  4. Reference present but no open invoice has it (voided, paid, unknown) → `flagged: unknown_reference`.
  5. Reference found but asset code/issuer differ → `flagged: wrong_asset` (never matched).
  6. No reference → `suggested` with scored candidates: same asset (required), exact remaining
     amount, sender in client's `knownAddresses`, `createdAt` within a configurable window of
     `dueDate`. Sort by score desc, cap at 5. Return `unmatched` when there are none.
- [ ] Partial payments: `amountPaid + amount < amount` → `newStatus: 'partially_paid'`.
- [ ] Exact or over payment → `newStatus: 'paid'`; over → record `overpaidBy`.
- [ ] Ignore invoices in `draft` or `void` for deterministic matches (flag as `unknown_reference`).
- [ ] Export everything from `src/index.ts`; update `packages/matching/README.md` with the algorithm.

### Acceptance criteria

- [ ] Table-driven Vitest suite in `src/match.test.ts` covers, at minimum: muxed exact, memo exact,
      memo with lowercase/whitespace, partial, second partial completing the invoice, overpayment,
      wrong asset code, wrong issuer same code, reference to a voided invoice, reference to an unknown
      id, outgoing transaction, no reference with one strong candidate, no reference with no candidates,
      and muxed id taking priority over a conflicting memo.
- [ ] Suggestions are **never** returned as `matched` (README §5 rule).
- [ ] All amount math uses `@finance-os/shared` money helpers; a grep for `Number(`/`parseFloat` in the
      package returns nothing.
- [ ] Package has no runtime dependency on `@finance-os/db` or any network library.
- [ ] README build-order task 7 marked ✅.

---

## 2. Wire the indexer: stream payments with cursor persistence and backfill

**Labels:** `area:indexer` `type:feature` `priority:p0` · **Build order:** task 8

### Description

`apps/indexer/src/main.ts` logs `indexer ready (idle)` and does nothing; `backfill.ts` parses
arguments and logs `backfill not implemented yet`. The hard parts already exist in
`packages/stellar`: `HorizonPaymentSource.stream()` serialises records and stops on the first
failure so the cursor never skips a gap, and `page()` supports backfill. This issue connects them to
the database and the job queue.

Correctness requirements: **no gaps, no duplicates**, survive restarts, and pick up treasury accounts
added through the API without a restart.

### Tasks

- [ ] Add `@finance-os/db`, `@finance-os/stellar`, `bullmq` and `ioredis` to `apps/indexer`.
- [ ] `src/persist.ts` — `persistPayment(prisma, account, payment)`:
  - Determine `direction`: `in` if `baseAccountOf(payment.to) === account.stellarAddress`, else `out`.
    (A self-payment should produce one `in` row — document the choice.)
  - In a single DB transaction: `upsert` the `Transaction` on `txHash_operationIndex` (AGENTS.md
    rule 6), copy `organizationId` / `treasuryAccountId` from the account, then set
    `TreasuryAccount.indexerCursor = payment.pagingToken` **only if** it is greater than the current one.
  - After commit, enqueue `match-transaction` with `jobId = "${txHash}:${operationIndex}"` so a
    re-delivered payment can't create a duplicate job.
- [ ] `src/supervisor.ts` — one stream per `TreasuryAccount` on the configured network:
  - Load accounts on start; poll every 30 s (configurable) to start streams for new accounts and stop
    streams for deleted ones.
  - On stream error, restart from the last persisted cursor with exponential backoff (cap 60 s) and log
    the error with the account id.
- [ ] `main.ts`: start the supervisor; on SIGTERM stop all streams, drain in-flight writes, close
      Prisma and Redis (extend `runUntilSignal`'s `onStop`).
- [ ] `backfill.ts`: loop `source.page(account, cursor)` until `nextCursor === null`, persisting every
      payment through the same `persistPayment`. Support `--from ledger:<n>` by resolving the ledger to a
      paging token. Print progress every page.
- [ ] Add `INDEXER_POLL_INTERVAL_MS` to `EnvSchema` with a default.

### Acceptance criteria

- [ ] Integration test (Testcontainers Postgres + a fake `PaymentSource`): the same payment delivered
      twice produces exactly one `Transaction` row and one queued job.
- [ ] Integration test: a failure while persisting payment N leaves the cursor at N-1; restarting
      processes N and N+1 with no gap.
- [ ] Integration test: an account created after the supervisor starts begins streaming within one
      poll interval.
- [ ] Muxed payments store `muxedId` and are classified as `in`.
- [ ] Manual check on testnet: sending a payment to a seeded treasury account creates a `Transaction`
      within a few seconds (README build-order "done when").
- [ ] `backfill` against a testnet account with >200 payments imports all of them; running it twice
      creates no duplicates.
- [ ] Indexer README documents restart semantics and the backfill command.

---

## 3. Worker: `match-transaction` and `overdue-invoices` jobs

**Labels:** `area:worker` `type:feature` `priority:p0` · **Build order:** task 9 · **Depends on:** 1, 2

### Description

`apps/worker` currently only declares queue names (`src/queues.ts`). This issue adds the BullMQ
processors that turn indexed transactions into invoice status changes, and that mark overdue
invoices. After it lands, the end-to-end flow "pay an invoice on testnet → invoice becomes `paid`"
works.

### Tasks

- [ ] Add `bullmq`, `ioredis`, `@finance-os/db`, `@finance-os/matching` to `apps/worker`.
- [ ] Move queue names and job payload types to a shared place both producers and consumers import
      (e.g. `packages/shared/src/queues.ts`) so the indexer (issue 2) and API don't import from an app.
- [ ] `match-transaction` processor (`src/jobs/match-transaction.ts`), payload `{ transactionId }`:
  - Load the transaction; skip if it already has a `PaymentMatch` (idempotent re-runs).
  - If `direction === 'out'` and `txHash` equals a `PaymentRequest.txHash` → hand off to settlement
    (issue 7) and return.
  - Load the org's open invoices on that treasury account plus client `knownAddresses`; call
    `matchTransaction` from `@finance-os/matching`.
  - On `matched`: in one DB transaction create `PaymentMatch`, increment `Invoice.amountPaid` with a
    `Decimal` increment, set `status`/`paidAt`, and add `tx.from` to the client's `knownAddresses`.
    Lock the invoice row (`SELECT … FOR UPDATE`) so two concurrent partial payments can't both read
    the old `amountPaid`.
  - On `suggested` / `flagged`: persist the outcome so the UI can list it (add a nullable
    `matchStatus` + `matchNote` on `Transaction`, or a small `MatchSuggestion` table — include the
    migration).
- [ ] `overdue-invoices` processor: repeatable job (hourly) that sets `status = 'overdue'` for invoices
      in `sent`/`partially_paid` whose `dueDate` is before today (UTC). Must be a single set-based
      `updateMany`, not a loop.
- [ ] Configure retries with exponential backoff and a dead-letter log line for exhausted jobs.
- [ ] Graceful shutdown: close workers (finishing in-flight jobs) before exiting.

### Acceptance criteria

- [ ] Integration test: a `Transaction` with a matching muxed id moves its invoice `sent → paid` and
      creates one `PaymentMatch` with method `muxed`, confidence `1`.
- [ ] Integration test: two partial payments processed concurrently leave `amountPaid` equal to their
      exact sum.
- [ ] Integration test: running the same job twice creates one `PaymentMatch`.
- [ ] Integration test: a wrong-asset payment leaves the invoice untouched and is recorded as flagged.
- [ ] Integration test: overdue job marks only past-due `sent`/`partially_paid` invoices; `paid`,
      `void`, `draft` are untouched.
- [ ] Manual testnet run: pay a seeded invoice's muxed address → invoice is `paid` (build-order 9 "done when").

---

## 4. Clients and vendors CRUD routes

**Labels:** `area:api` `type:feature` `priority:p0` · **Build order:** task 5 (part)

### Description

Clients and vendors are prerequisites for invoices and payment requests. The schema, permissions
(`clients:write`, `vendors:write`) and seed data exist, but there are no routes. Treasury accounts
(`apps/api/src/routes/treasury-accounts.ts`) are the reference implementation to copy: `findOwned`
scoped by `organizationId`, `requireOrgPermission`, DTO mappers, `errorResponses`, and FK-violation →
409 on delete.

### Tasks

- [ ] `apps/api/src/routes/clients.ts`:
  - `GET /orgs/:orgId/clients` (keyset pagination via `lib/pagination.ts`, optional `q` name search),
    `GET /:id`, `POST`, `PATCH /:id`, `DELETE /:id` (409 if invoices reference it).
  - Read requires `org:read`; writes require `clients:write`.
  - `knownAddresses` is read-only through the API (maintained by matching).
- [ ] `apps/api/src/routes/vendors.ts`: same shape with `vendors:write`.
  - `stellarAddress` accepts `G...` or `M...` (validate with `packages/stellar/src/address/validate.ts`).
  - `memoRequired: true` requires `memo` + `memoType`; validate the memo with the existing memo helpers
    (text ≤ 28 bytes, id is a uint64 string, hash is 32 bytes hex). Reject `memoRequired` with an
    `M...` address (muxed already carries the id) or document why it's allowed.
  - Reject secret keys in any field (the global secret guard already runs; add a test that proves it).
- [ ] Register both in `routes/v1.ts`; add every new route to `test/cross-org.test.ts`.

### Acceptance criteria

- [ ] Integration tests for each route covering 200/201/204, 400 (validation), 401, 403 (viewer
      writing), 404 (other org's id), 409 (delete in use).
- [ ] Cross-org test covers all ten new routes.
- [ ] `/openapi.json` shows both resources with request and response schemas (`test/openapi.test.ts`
      still passes).
- [ ] Vendor with an exchange-style memo round-trips exactly (memo type and value preserved).

---

## 5. Invoice lifecycle routes + public payment page

**Labels:** `area:api` `type:feature` `priority:p0` · **Build order:** task 5 (part) · **Depends on:** 4

### Description

Invoices are the receivable half of the product. Each invoice must get a **unique payment reference**
on creation — a muxed `M...` address derived from the treasury account + `paymentRefId`, and a memo
fallback `INV<paymentRefId>` — so that issue 1 can match payments deterministically. The schema
already has `paymentRefId` (autoincrement, globally unique), `muxedAddress`, `memo`, and
`publicToken`; `deriveMuxedAddress` and `invoiceMemo` exist in `packages/stellar`.

### Tasks

- [ ] `apps/api/src/routes/invoices.ts`:
  - `POST /orgs/:orgId/invoices` — body: `clientId`, `treasuryAccountId`, `assetCode` (must be in
    `app.stellar.assets`), `dueDate`, `notes?`, `lineItems[]` (`description`, `quantity`, `unitPrice`).
    Server computes each line `amount` and the invoice total with Decimal math; client never sends totals.
    Generate `number` as `INV-<year>-<seq>` per org (handle the race with the `(organizationId, number)`
    unique constraint and retry), and `publicToken` with `packages/shared/src/crypto/token.ts`.
  - Within one DB transaction: create the invoice, read back `paymentRefId`, then set
    `muxedAddress = deriveMuxedAddress(treasury.stellarAddress, paymentRefId)` and
    `memo = invoiceMemo(paymentRefId)`.
  - Verify `clientId` and `treasuryAccountId` belong to the same org (404 otherwise — not 400, to avoid
    leaking existence).
  - `GET` list with filters `status`, `clientId`, `overdue=true`; keyset pagination.
  - `GET /:id` including line items and matches.
  - `PATCH /:id` — only while `draft`; recompute totals when line items change.
  - `DELETE /:id` — only while `draft`.
  - `POST /:id/send` — `draft → sent`, sets `sentAt`. Enqueue `send-email` if the client has an email
    (job body only; email delivery is out of scope).
  - `POST /:id/void` — allowed from `draft | sent | overdue`; 409 if any payment is matched.
  - All status transitions use a conditional `updateMany({ where: { id, organizationId, status: { in: [...] } } })`
    so concurrent requests can't double-transition.
- [ ] `apps/api/src/routes/public-invoices.ts`: `GET /v1/public/invoices/:publicToken` (no auth)
      returning only what a payer needs — org name, invoice number, line items, amount due, asset
      (code + issuer), `muxedAddress`, `memo`, due date, status. Never return internal ids,
      `organizationId`, or client email. Return 404 for `draft` invoices.
- [ ] Shared `InvoiceStatus` transition table in `packages/shared` with unit tests.

### Acceptance criteria

- [ ] Creating an invoice returns a valid `M...` address whose decoded base is the treasury account and
      whose id is the invoice's `paymentRefId` (round-trip with `decodeMuxedAddress`).
- [ ] Totals: line items `3 × 33.3333333` produce exactly `99.9999999` (no float drift).
- [ ] Invalid transitions (`send` on `paid`, `void` with matches, `PATCH` on `sent`) return 409.
- [ ] Public endpoint returns 404 for unknown tokens and draft invoices, and its response schema
      contains no `organizationId`/`clientId`/email fields (asserted in a test).
- [ ] Cross-org tests cover every org route; an invoice can't reference another org's client or account.
- [ ] Seeded demo invoices (`pnpm db:seed`) are listable and render on the public endpoint.
