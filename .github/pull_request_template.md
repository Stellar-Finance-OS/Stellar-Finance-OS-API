<!-- One issue per PR. Read CONTRIBUTING.md and AGENTS.md before opening. -->

## Linked issue

Closes #

## Summary

<!-- What does this change and why? Mention any trade-offs or follow-ups. -->

## Commands run

<!-- Paste the commands you ran and the tail of their output. -->

```text
$ pnpm check
...
```

## Screenshots

<!-- Only for changes visible to a user, e.g. Swagger UI / OpenAPI output. Delete otherwise. -->

## Checklist

- [ ] Linked issue above (`Closes #…`)
- [ ] `pnpm check` passes locally
- [ ] Tests added or updated for the change
- [ ] New org-scoped routes are covered in `apps/api/test/cross-org.test.ts`
- [ ] Every new or changed route has Zod input and output schemas
- [ ] Every query on business data filters by `organizationId`
- [ ] No floats on amounts (strings / `Decimal` only)
- [ ] No secret keys, seed phrases, tokens or `.env` files anywhere in the diff
- [ ] `packages/matching` (and `packages/trust`) remain pure — no Prisma, no network
- [ ] Indexer writes stay idempotent
- [ ] No mainnet configuration changes
- [ ] Docs updated if behaviour changed
