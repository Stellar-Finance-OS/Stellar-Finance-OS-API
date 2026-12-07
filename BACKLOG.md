# Backlog — open work for finance-os-api

Scoped issues that are **open for contributors**. Each names the files it touches, its tasks and
acceptance criteria, and maps to the build order in
[README §12](./README.md#12-build-order--status). Pick one whose "Depends on" list is already done,
comment on its GitHub issue to claim it, and follow [`CONTRIBUTING.md`](./CONTRIBUTING.md).

When an issue is merged, move its section to [`ISSUES.md`](./ISSUES.md), the record of done work.
Issue numbers are kept when they move so links stay stable.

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
| 6 | [Approval policies and payment-request approval workflow](#6-approval-policies-and-payment-request-approval-workflow) | `apps/api` | L | 4 |
| 7 | [Build unsigned XDR, verify signed XDR, submit, and settle payment requests](#7-build-unsigned-xdr-verify-signed-xdr-submit-and-settle-payment-requests) | `apps/api`, `apps/worker` | M | 6 |
| 8 | [Transactions API, manual matching, dashboard and treasury report](#8-transactions-api-manual-matching-dashboard-and-treasury-report) | `apps/api` | M | 1, 5 |
| 9 | [CSV reconciliation export](#9-csv-reconciliation-export) | `apps/api`, `apps/worker` | M | 3, 8 |
| 10 | [Production hardening: CORS, rate limiting, readiness, session cleanup](#10-production-hardening-cors-rate-limiting-readiness-session-cleanup) | `apps/api` | S | — |

Labels used below: `area:*`, `type:feature` / `type:security` / `type:infra`, `priority:p0` (blocks MVP) /
`priority:p1` (needed for pilot) / `priority:p2` (important, not blocking).

---

## 6. Approval policies and payment-request approval workflow

**Labels:** `area:api` `type:feature` `priority:p0` · **Build order:** task 10 (part) · **Depends on:** 4

### Description

Outgoing payments require off-chain M-of-N approval (README §7). The schema has `ApprovalPolicy`
(`threshold`, `amountAbove`, `assetCode`, approvers via `ApprovalPolicyApprover`), `PaymentRequest`
and `Approval` (unique per request+member). This issue adds the routes and — most importantly — the
**policy resolution** logic that decides how many approvals a given request needs, as a pure,
unit-tested function.

### Tasks

- [ ] Pure function `requiredApproval(request, policies) → { threshold, approverMemberIds } | null` in
      `packages/shared` (or a new `apps/api/src/approvals/policy.ts`):
  - A policy applies if `assetCode` is null or equals the request's asset, and `amountAbove` is null
    or `request.amount > amountAbove` (Decimal comparison).
  - If several apply, the **strictest** wins (highest threshold); document the tie-break.
  - If none apply, fall back to a safe default (threshold 1, any member with `payment_requests:approve`).
- [ ] `apps/api/src/routes/approval-policies.ts`: CRUD under `approval_policies:manage`. Validate
      `1 ≤ threshold ≤ approvers.length`, approvers are members of the same org and have a role that
      holds `payment_requests:approve`.
- [ ] `apps/api/src/routes/payment-requests.ts`:
  - CRUD under `payment_requests:create`; `vendorId` and `sourceTreasuryAccountId` must be same-org;
    asset must be configured on the network.
  - `POST /:id/submit-for-approval` — `draft → pending_approval`.
  - `POST /:id/approve` and `/reject` (body `{ comment? }`) under `payment_requests:approve`:
    - Caller must be an eligible approver for the resolved policy (403 otherwise).
    - **The creator cannot approve their own request** (separation of duties).
    - Insert `Approval`; a duplicate vote returns 409 (unique constraint).
    - Any reject → `rejected`. Approvals reaching threshold → `approved`.
    - Do the count-and-transition inside a transaction with the request row locked, so two
      simultaneous final approvals can't both fire side effects.
  - Editing a request after any approval exists is forbidden (409) — otherwise approved amounts could change.
- [ ] Register routes; add them to the cross-org test.

### Acceptance criteria

- [ ] Unit tests for policy resolution: no policies, asset-specific policy, `amountAbove` boundary
      (equal is **not** above), overlapping policies.
- [ ] Integration test: 2-of-3 policy — first approval keeps `pending_approval`, second moves to
      `approved`, third returns 409 (already decided).
- [ ] Integration test: creator approving own request → 403; viewer/accountant approving → 403;
      non-listed approver → 403.
- [ ] Integration test: concurrent final approvals result in exactly one transition.
- [ ] Integration test: `PATCH` after an approval → 409.

---

## 7. Build unsigned XDR, verify signed XDR, submit, and settle payment requests

**Labels:** `area:api` `area:worker` `type:feature` `type:security` `priority:p0` · **Build order:** task 10 (part) · **Depends on:** 6

### Description

Approved payment requests must become on-chain payments **without the backend ever holding a secret
key** (AGENTS.md rule 1). The building blocks exist and are tested: `buildPaymentTransaction`
(`packages/stellar/src/tx/build-payment.ts`) and `verifySignedPayment` (`verify-payment.ts`), plus
`StellarGateway.loadSequence/submit` in `apps/api/src/plugins/stellar.ts`. This issue exposes them
as routes and closes the loop when the indexer sees the payment.

The critical security property (README §7): **an approval must never be bypassable by swapping the
transaction.** The submitted XDR must be the exact transaction that was built for the approved request.

### Tasks

- [ ] Migration: add `unsignedTxHash String?` to `PaymentRequest` (the hash is what
      `verifySignedPayment`'s `expectedHash` compares against).
- [ ] `POST /orgs/:orgId/payment-requests/:id/build-tx` (`payment_requests:submit`):
  - Only from `approved`.
  - Build the `PaymentIntent` from DB values (never from the request body): source = treasury
    address, destination = vendor address, asset, amount, memo from vendor if `memoRequired`.
  - `loadSequence` via the gateway; store `unsignedXdr` + `unsignedTxHash`; return both plus the
    network passphrase.
  - Rebuilding is allowed (e.g. after the 15-minute timeout) and overwrites the stored XDR.
- [ ] `POST /orgs/:orgId/payment-requests/:id/submit` (`payment_requests:submit`), body `{ signedXdr }`:
  - Only from `approved` with a stored `unsignedTxHash`.
  - `verifySignedPayment(signedXdr, intent, { networkPassphrase, expectedHash })`; on failure return
    422 with the `errors[]` list and do **not** submit.
  - Conditionally transition `approved → submitted` **before** calling the network (so two submits
    can't both go out), store `txHash` + `submittedAt`, then `gateway.submit`.
  - On a definite Horizon rejection: `failed` with `failureReason` (decoded result codes). On timeout /
    unknown outcome: stay `submitted` — the indexer is the source of truth.
- [ ] Settlement in the worker (hook from issue 3): an outgoing `Transaction` whose `txHash` equals a
      `PaymentRequest.txHash` → create `PaymentMatch` (`paymentRequestId`, method `manual` or a new
      `tx_hash` method — decide and document), set `settled` + `settledAt`.
- [ ] Support multisig treasuries: pass `allowedSigners` loaded from Horizon account signers (can be a
      follow-up if scoped out — note it in the PR).

### Acceptance criteria

- [ ] Integration tests (with `test/fake-stellar.ts`) reject each tampering case with 422 and leave the
      status `approved`: different destination, amount, asset, memo, source, extra operation, unsigned,
      signed for another network, fee-bump wrapper, valid tx built for a *different* request.
      (README build-order 10 "done when": tampered XDR is rejected.)
- [ ] Happy path: build → sign with a test keypair in the test → submit → `submitted` with `txHash`.
- [ ] Two concurrent submits produce exactly one `gateway.submit` call.
- [ ] `build-tx` on a `pending_approval` or `rejected` request → 409.
- [ ] The request body schema for `submit` contains only `signedXdr`; no route accepts an `S...` value
      (the secret guard test covers the new routes).
- [ ] Worker test: indexed outgoing transaction settles the matching request.

---

## 8. Transactions API, manual matching, dashboard and treasury report

**Labels:** `area:api` `type:feature` `priority:p1` · **Build order:** task 11 · **Depends on:** 1, 5

### Description

Accountants need to see what landed on-chain, resolve what automatic matching couldn't, and get a
treasury overview. This issue adds the read APIs and the manual-match fallback (README §5, step 5).

### Tasks

- [ ] `GET /orgs/:orgId/transactions` with filters `direction`, `status`, `treasuryAccountId`,
      `unmatched=true`, `from`/`to` date range; keyset pagination; include match summary and any
      suggestion from issue 3.
- [ ] `GET /orgs/:orgId/transactions/:id` with matches and candidate suggestions (re-run the pure
      engine on read if suggestions aren't persisted).
- [ ] `POST /orgs/:orgId/transactions/:id/match` (`transactions:match`), body
      `{ invoiceId, amount? }`:
  - Same-org invoice; asset must match (409 otherwise); amount defaults to the unallocated remainder
    of the transaction and may not exceed it.
  - Creates a `PaymentMatch` with method `manual`, confidence `1`, `matchedByMemberId`; updates the
    invoice exactly like the worker (extract that logic into one shared function — don't duplicate it).
- [ ] `DELETE /orgs/:orgId/transactions/:id/matches/:matchId` — undo a manual match and roll back the
      invoice's `amountPaid`/status.
- [ ] `GET /orgs/:orgId/dashboard`: live balances per treasury account (`gateway.getBalances`, with a
      short in-memory cache and graceful degradation if Horizon is down), 30-day inflow/outflow totals
      per asset, count and sum of open invoices, overdue count, pending approvals count.
- [ ] `GET /orgs/:orgId/reports/treasury?from=&to=&interval=day|week|month`: inflow, outflow and net per
      asset per bucket, computed with SQL `SUM` on `Decimal` (no JS summation of floats).

### Acceptance criteria

- [ ] Dashboard and report numbers equal hand-computed totals from the seed data (build-order 11
      "done when") — asserted in an integration test.
- [ ] Manual match then undo returns the invoice to its exact previous `amountPaid` and status.
- [ ] Over-allocating a transaction across two invoices → 409.
- [ ] Viewer can read transactions/dashboard but gets 403 on match.
- [ ] Dashboard still returns 200 (balances marked unavailable) when the gateway throws.
- [ ] All amounts in responses are strings with up to 7 decimals.

---

## 9. CSV reconciliation export

**Labels:** `area:api` `area:worker` `type:feature` `priority:p1` · **Build order:** task 12 · **Depends on:** 3, 8

### Description

Businesses reconcile in QuickBooks/Xero, so the MVP deliverable is a CSV export (README §1). The
`Export` model and `generate-report` queue name exist; nothing generates files.

### Tasks

- [ ] `POST /orgs/:orgId/exports` (`exports:create`), body
      `{ format: "csv", type: "reconciliation", from, to }` → creates `Export(pending)`, enqueues
      `generate-report`, returns 202 with the export.
- [ ] `GET /orgs/:orgId/exports` (list) and `GET /:id` (status).
- [ ] `GET /orgs/:orgId/exports/:id/download` — streams the file with
      `Content-Type: text/csv; charset=utf-8` and `Content-Disposition: attachment`; 409 while pending.
- [ ] Storage abstraction `ExportStorage { put(key, stream), get(key) }` with a local-filesystem
      implementation (`EXPORT_DIR` env var); S3-compatible implementation can follow.
- [ ] Worker `generate-report` processor: stream rows from Postgres (cursor/batched, not one giant
      `findMany`) into the CSV; set `ready`, `rowCount`, `fileKey`, `completedAt`, or `failed`.
- [ ] Columns (document in the README): `Date, Direction, Counterparty, Stellar Address, Asset, Amount,
      Memo, Tx Hash, Invoice Number, Payment Request, Match Method, Status`.
- [ ] CSV safety: RFC 4180 quoting, UTF-8 BOM for Excel, and **formula-injection protection** — prefix
      cells starting with `=`, `+`, `-`, `@`, tab or CR with `'` (memos and names are user-controlled).

### Acceptance criteria

- [ ] Unit tests for the CSV encoder: commas, quotes, newlines, unicode, and each injection prefix.
- [ ] Integration test: seeded data exported for a date range has the expected row count and the
      amounts match `Transaction.amount` exactly as strings.
- [ ] Downloading another org's export id → 404.
- [ ] Generated file opens cleanly in Excel and Google Sheets (attach screenshots to the PR).
- [ ] A 100k-row export completes without loading all rows into memory (assert with a batched-reader
      unit test or measure in the PR).

---

## 10. Production hardening: CORS, rate limiting, readiness, session cleanup

**Labels:** `area:api` `type:security` `type:infra` `priority:p1`

### Description

The API is functionally solid but missing standard protections that must exist before any pilot:

- **No CORS** — `WEB_APP_URL` is configured but unused, so the browser frontend can't call the API
  (or, if CORS is added naively, any origin could).
- **No rate limiting** — `/v1/auth/login` and `/v1/auth/register` can be brute-forced; argon2id makes
  each attempt expensive for the server too, so this is also a DoS vector.
- **`/health` is liveness only** — it doesn't tell an orchestrator whether Postgres, Redis and Horizon
  are reachable.
- **Expired sessions are never deleted** and there's no way to revoke all sessions after a password
  change.
- `JWT_SECRET` is required but unused (sessions are opaque tokens) — confusing for operators.

### Tasks

- [ ] Add `@fastify/cors` allowing only `WEB_APP_URL` (support a comma-separated list), with
      `Authorization` in allowed headers.
- [ ] Add `@fastify/rate-limit` backed by Redis: strict limits on `/v1/auth/login` and `/register`
      (e.g. 10/min per IP **and** per email), a generous global default for other routes. Return 429
      with the standard error shape from `plugins/error-handler.ts` and a `Retry-After` header.
- [ ] Add `@fastify/helmet` (or equivalent headers) and set `trustProxy` from an env var so rate limits
      key on the real client IP behind a load balancer.
- [ ] `GET /ready` — checks `SELECT 1`, Redis `PING` and (non-fatally) Horizon; returns 503 with which
      dependency failed. Keep `/health` as pure liveness.
- [ ] Session cleanup: a worker repeatable job deleting sessions expired/revoked more than 7 days ago,
      plus `POST /v1/auth/logout-all` revoking every session for the user.
- [ ] Either remove `JWT_SECRET` from `EnvSchema`/`.env.example`/README, or rename it to something it
      is actually used for. Don't leave a required-but-unused secret.
- [ ] Add a multi-stage `Dockerfile` per app (or one parametrised) and a `docker-compose.prod.yml`
      example; run as non-root.

### Acceptance criteria

- [ ] Test: a preflight from `WEB_APP_URL` succeeds; from another origin it gets no
      `Access-Control-Allow-Origin`.
- [ ] Test: the 11th login attempt within a minute returns 429 with `Retry-After`; other routes are
      unaffected.
- [ ] Test: `/ready` returns 503 when the database is stopped (Testcontainers) and 200 when it's up.
- [ ] Test: `logout-all` invalidates every token for that user and none for other users.
- [ ] `/health`, `/ready` and new error responses appear in `/openapi.json`.
- [ ] `docker build` succeeds for each app in CI (add a job) and containers start against
      docker-compose services.
