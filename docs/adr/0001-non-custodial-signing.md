# 0001. Keep the backend non-custodial: build unsigned, verify signed

- **Status:** Accepted
- **Date:** 2026-12-07 (recording a decision already in force; see README §9 and §11)

## Context

The backend routes business payments to vendors. If it held signing keys, a server compromise, a
leaked backup or a malicious insider could drain every treasury account it manages. Businesses
already hold their keys in wallets they trust, and wallets can sign a transaction built elsewhere.

But if the server only _builds_ a transaction and the browser signs it, the browser could sign
something else — a different destination or amount — and send that back instead, bypassing the
approval workflow.

## Decision

1. The backend never stores, receives, logs or uses a Stellar secret key. Any request body that
   contains something that looks like one is rejected with 400 before validation
   (`apps/api/src/plugins/secret-guard.ts`, using `containsSecretKey` from `packages/shared`).
2. For an approved payment request, the API builds an **unsigned** transaction from database values
   only (`buildPaymentTransaction` in `packages/stellar/src/tx/build-payment.ts`).
3. A member signs it in their own wallet and returns the signed XDR.
4. Before submitting, the API re-decodes and checks it with `verifySignedPayment`
   (`packages/stellar/src/tx/verify-payment.ts`): same hash as built, same source, destination,
   asset, amount and memo, exactly one payment operation, not a fee-bump wrapper, and a valid
   signature from an allowed signer on this network.

## Consequences

- A backend compromise cannot move funds on its own; at worst it can refuse to build or submit.
- An approval can't be bypassed by swapping the transaction between build and submit.
- Every payment needs a human with a wallet in the loop, so fully automatic payouts are out of
  scope until on-chain approvals (`approval-vault`, Phase 2) exist.
- AGENTS.md rule 1 and the secret guard must never be weakened; `CODEOWNERS` covers both.

## Alternatives considered

- **Server-held keys (custodial):** simplest UX, but makes this service a high-value target and a
  regulated custodian. Rejected.
- **Trust the client's signed XDR without re-verification:** lets a compromised browser bypass
  approvals. Rejected.
