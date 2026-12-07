# 0002. Give every invoice a muxed address, with a memo fallback

- **Status:** Accepted
- **Date:** 2026-12-07 (recording a decision already in force; see README §7)

## Context

A business usually receives every payment at one treasury `G...` address. Without a reference on
the payment, nobody can tell which invoice it settles except by guessing from the amount.

Stellar offers two ways to carry a reference: **muxed accounts** (an `M...` address that embeds a
64-bit id but deposits into the underlying `G...` account) and **memos**. Not every wallet or
exchange supports muxed addresses; almost all support text memos.

## Decision

1. Each invoice gets a globally unique numeric `paymentRefId` (uint64).
2. Its preferred payment address is `deriveMuxedAddress(treasuryAddress, paymentRefId)`
   (`packages/stellar/src/address/muxed.ts`).
3. The fallback is the text memo `INV<paymentRefId>` (`packages/stellar/src/memo/invoice-memo.ts`)
   used with the plain `G...` address. It derives from `paymentRefId`, not the human invoice
   number, so two invoices can never share a memo, and a uint64 always fits the 28-byte memo limit.
4. The matching engine (`packages/matching`) tries muxed id, then memo, then (Phase 2) contract
   events; anything else becomes a **suggestion** that a human must confirm.

## Consequences

- Payments with a reference match deterministically without human help.
- `muxedId` is handled as a decimal string end to end, because uint64 exceeds JavaScript's safe
  integer range.
- Muxed-address support must be tested with the wallets pilot businesses actually use; the memo
  fallback stays on every invoice until that's proven.

## Alternatives considered

- **One treasury account per invoice:** each account needs a base reserve and trustlines. Too
  costly and slow. Rejected.
- **Memo only:** works everywhere, but customers often forget memos; a muxed address carries the
  reference in the address itself. Kept as the fallback, not the primary.
- **Match on amount and sender only:** ambiguous when two invoices share an amount. Used only for
  suggestions.
