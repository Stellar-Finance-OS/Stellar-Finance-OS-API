# Architecture decision records

An ADR records one significant decision: the context, what we decided, and what it costs us. They
are short, numbered and never rewritten — if a decision changes, add a new ADR that supersedes the
old one and update the old one's status.

| #                                          | Decision                                                  | Status   |
| ------------------------------------------ | --------------------------------------------------------- | -------- |
| [0001](./0001-non-custodial-signing.md)    | Non-custodial: build unsigned XDR, verify signed XDR      | Accepted |
| [0002](./0002-invoice-payment-references.md) | Muxed address per invoice, with a memo fallback         | Accepted |
| [0003](./0003-opaque-session-tokens.md)    | Opaque bearer session tokens, stored only as SHA-256      | Accepted |
| [0004](./0004-payment-source-abstraction.md) | `PaymentSource` interface between Stellar and the indexer | Accepted |

## Writing a new ADR

1. Copy [`template.md`](./template.md) to `NNNN-short-title.md` using the next free number.
2. Fill it in. Keep it to one page; link to code and README sections rather than repeating them.
3. Add a row to the table above and open a PR with the `docs:` commit type.
