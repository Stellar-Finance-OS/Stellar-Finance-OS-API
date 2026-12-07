# 0004. Put a `PaymentSource` interface between Stellar and the indexer

- **Status:** Accepted
- **Date:** 2026-12-07 (recording a decision already in force; see README §8)

## Context

The indexer needs every payment into and out of each treasury account, with memos, in ledger
order, and must resume after restarts without gaps or duplicates. Today Horizon provides this via
`/accounts/{id}/payments` plus streaming. The ecosystem is moving toward Stellar RPC, which keeps
only a limited history window and exposes data differently, and Phase 2 adds contract events as a
payment source.

## Decision

- `packages/stellar/src/payment-source.ts` defines `PaymentSource` with two operations:
  - `page(account, cursor, limit)` — one page of history after a cursor (backfill);
  - `stream(account, cursor, onPayment, onError)` — new payments after a cursor, with `onPayment`
    calls serialised in ledger order so the caller can persist its cursor after each one.
- Both return a source-independent `ObservedPayment`. `HorizonPaymentSource` normalises payments,
  path payments, claimable-balance claims and account merges into it.
- The indexer and matching engine depend only on `ObservedPayment`, never on Horizon types.
- Writes are idempotent on `(txHash, operationIndex)`, so replays after a restart are safe.

## Consequences

- The data source can change (RPC events, a third-party indexer) by adding a new implementation,
  without touching matching or the indexer's write path.
- Any new implementation must keep the ordering and cursor guarantees above; the Horizon tests are
  the reference.
- Long backfills still need a source with full history, so Horizon (or an archive indexer) remains
  necessary even if live streaming moves to RPC.

## Alternatives considered

- **Call Horizon directly from the indexer:** less code now, but every later migration would touch
  the write path and matching. Rejected.
