# Security notes

Where each control in the [README §11 security model](../README.md#11-security-model) is
implemented and tested, so reviewers can check a change against it. To report a vulnerability,
follow [`SECURITY.md`](../SECURITY.md).

| Control | Implemented in | Tested in |
| --- | --- | --- |
| Reject request bodies containing a Stellar secret key | `apps/api/src/plugins/secret-guard.ts`, `packages/shared/src/schemas/secret-guard.ts` | `packages/shared/src/schemas/secret-guard.test.ts`, `apps/api/test/clients-vendors.test.ts` |
| Signed XDR must match the approved payment | `packages/stellar/src/tx/verify-payment.ts` | `packages/stellar/src/tx/verify-payment.test.ts` |
| Unsigned transactions built from DB values only | `packages/stellar/src/tx/build-payment.ts` | `packages/stellar/src/tx/build-payment.test.ts` |
| Non-members get 404 on every org route | `apps/api/src/plugins/auth.ts` | `apps/api/test/cross-org.test.ts` |
| Permission-based RBAC | `apps/api/src/rbac/` | `apps/api/src/rbac/*.test.ts`, `apps/api/test/members.test.ts` |
| An org always keeps at least one owner (rows locked) | `apps/api/src/routes/members.ts` (`SELECT … FOR UPDATE`) | `apps/api/test/members.test.ts` |
| Only SHA-256 of session tokens stored; revocable, expiring | `apps/api/src/auth/session.ts` | `apps/api/test/auth.test.ts` |
| argon2id passwords; equal work for unknown emails | `apps/api/src/auth/password.ts` | `apps/api/test/auth.test.ts` |
| Mainnet needs `STELLAR_NETWORK=mainnet` and `ALLOW_MAINNET=true` | `packages/config/src/network-guard.ts` | `packages/config/src/network-guard.test.ts` |
| Idempotent indexer writes on `(txHash, operationIndex)` | `apps/indexer/src/persist.ts` | `apps/indexer/test/indexer.test.ts` |
| Concurrent matches can't double-count a payment (invoice row locked) | `apps/worker/src/jobs/match-transaction.ts` | `apps/worker/test/jobs.test.ts` |
| Positive amounts, one match target, confidence 0..1 (DB CHECKs) | `packages/db/prisma/migrations/` | `packages/db/test/constraints.test.ts` |

## Reviewing a change

Ask these for every PR that touches the paths in [`CODEOWNERS`](../.github/CODEOWNERS):

1. **Keys:** can any new code path receive, store, log or echo something that looks like `S...`?
   Error messages must not echo the offending value.
2. **Tenancy:** does every new query on business data filter by `organizationId`, and is the new
   route in `apps/api/test/cross-org.test.ts`?
3. **Money:** are amounts strings or `Decimal` end to end? Any `parseFloat` / `Number()` on an
   amount is a bug.
4. **Approvals:** can anything reach `approved` or `submitted` without passing the policy and
   `verifySignedPayment`?
5. **Status transitions:** are they conditional updates (`updateMany` with the expected current
   status) so concurrent requests can't skip a state?
6. **Network:** does the change hard-code a network, passphrase or asset issuer instead of reading
   `packages/config`?

## Known gaps

Tracked in [BACKLOG #10](../BACKLOG.md#10-production-hardening-cors-rate-limiting-readiness-session-cleanup):
CORS, rate limiting on auth routes, readiness checks, and cleanup of expired sessions. Until they
land, don't expose the API beyond local development and testnet pilots.
