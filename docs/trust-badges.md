# Trust Ladder badge rules

> **Status: planned — not implemented yet.** These are the published rules the badge engine
> (`packages/trust`) will implement. Thresholds are **starting values** to be tuned with pilot data
> before badges go on-chain; in code they live in config, not hard-coded. Any change to a rule or
> threshold must update this file in the same PR.

This page exists so that anyone — a client checking a business, or a business checking its own
progress — can see exactly how each badge is earned without trusting the issuer. Background and
design: [README §17](../README.md#17-trust-ladder--onboarding--payment-reputation).

## Levels

| Level | Name | Reached when |
| --- | --- | --- |
| 0 | — | New organization |
| 1 | Set up | Every onboarding step below is done |
| 2 | Active | At least one reputation badge is active |
| 3 | Trusted | Two or more reputation badges are active at level ≥ 2 |

## Onboarding checklist (Level 1)

Private and off-chain. Every step is derived from data the backend already stores; nothing is
self-reported.

| Step | Done when |
| --- | --- |
| Connect a treasury account | A `TreasuryAccount` exists (wallet ownership via SEP-53 once those routes ship) |
| Invite your team | The organization has ≥ 2 `Member`s |
| Secure your treasury | An `ApprovalPolicy` exists with ≥ 2 approvers |
| Send your first invoice | An `Invoice` has left `draft` |
| Receive your first payment | A `PaymentMatch` links a `Transaction` to an `Invoice` |
| Close your first month | An `Export` of type `reconciliation` has status `ready` |

## Reputation badges (Levels 2–3)

Computed from verified data only, over a rolling window. Badges **expire** and are recomputed daily
and after each export, so reputation has to be kept, not just earned once.

### On-Time Payer

- **Counts:** invoices issued **by other organizations on the platform** to this organization, paid
  from this organization's registered treasury accounts on or before the invoice's `dueDate`, over
  the last 12 months.
- **Measured by** the payee's indexer, so the payer can't self-report it.
- **Levels:** at least 90 % on time across

  | Level | Invoices | From distinct organizations |
  | --- | --- | --- |
  | 1 | 5 | ≥ 3 |
  | 2 | 15 | ≥ 5 |
  | 3 | 40 | ≥ 10 |

- **Known limitation:** only invoices from other businesses on the platform count, so this badge
  grows with the network. `PaymentRequest` has no due date today; a self-entered vendor-bill due
  date would be easy to game, so outgoing bills don't count.

### Verified Payee

- **Counts:** matched incoming invoice payments from **distinct sender addresses** that are not this
  organization's own treasury accounts.
- **Levels:** 5 / 20 / 50 distinct payers.

### Clean Books

- **Counts:** consecutive calendar months that have a `ready` reconciliation export covering the
  whole month, with no incoming transaction left unmatched for more than 14 days.
- **Levels:** a 3 / 6 / 12-month streak.

### Volume Tier

- **Counts:** matched inflow over the last 12 months.
- **Published only as a tier** — Bronze / Silver / Gold — never as an amount. Tier thresholds are
  set in config.

## Rules that apply to every badge

| Risk | Rule |
| --- | --- |
| Paying yourself between your own wallets | Counterparties that are this organization's own treasury accounts never count; only **distinct** counterparties count |
| Many tiny fake payments | A payment must be at least a minimum amount (config) to count |
| Brand-new organizations farming badges | The organization must be at least 30 days old |
| Stale reputation | Badges expire and are recomputed over the rolling window |
| Two colluding organizations invoicing each other | Not fully preventable. Mitigated by the distinct-organization minimums; an open problem |

## What is public, and what goes on-chain

- Trust profiles are **private by default**. Only when an organization turns its profile public can
  anyone see its name, level and active badges; a private profile returns 404, exactly like a
  missing one.
- On-chain attestations (Phase 2, `reputation-registry` contract) store only the **badge id, level,
  expiry and an evidence hash** (SHA-256 of the evidence snapshot kept server-side). Amounts,
  counterparties and invoice details never leave the server.
