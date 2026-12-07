# Documentation index

Start with the [project README](../README.md) — it is the source of truth for the design.

## For contributors

| Document | What it covers |
| --- | --- |
| [CONTRIBUTING.md](../CONTRIBUTING.md) | Setup, first 30 minutes, branches, commits, PR checklist |
| [AGENTS.md](../AGENTS.md) | Non-negotiable rules for AI agents — and humans |
| [BACKLOG.md](../BACKLOG.md) | Open, scoped issues with tasks and acceptance criteria |
| [ISSUES.md](../ISSUES.md) | Record of finished issues |
| [CODE_OF_CONDUCT.md](../CODE_OF_CONDUCT.md) | Contributor Covenant 2.1 |

## Design and decisions

| Document | What it covers |
| --- | --- |
| [Architecture decision records](./adr/README.md) | Why the system is shaped the way it is |
| [Trust Ladder badge rules](./trust-badges.md) | How onboarding steps and reputation badges are earned |

## Security

| Document | What it covers |
| --- | --- |
| [SECURITY.md](../SECURITY.md) | How to report a vulnerability privately |
| [Security notes](./security-notes.md) | Where each control is implemented and tested; review checklist |

## Apps and packages

| Path | Notes |
| --- | --- |
| [apps/api](../apps/api/README.md) | HTTP API, RBAC matrix |
| [apps/indexer](../apps/indexer/README.md) | Stellar payment streaming and backfill |
| [apps/worker](../apps/worker/README.md) | Background jobs |
| [packages/config](../packages/config/README.md) | Env validation, network and assets, mainnet guard |
| [packages/db](../packages/db/README.md) | Prisma schema, migrations, seed |
| [packages/matching](../packages/matching/README.md) | Pure payment-matching engine |
| [packages/shared](../packages/shared/README.md) | Zod schemas, enums, errors, money utils |
| [packages/stellar](../packages/stellar/README.md) | Muxed addresses, memos, Horizon, tx build and verify |
