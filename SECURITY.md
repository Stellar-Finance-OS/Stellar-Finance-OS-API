# Security policy

Stellar Finance OS moves money. We take reports seriously and we are grateful for them.

> **Status:** active development, **testnet only, unaudited**. Do not use this code with mainnet
> funds.

## Reporting a vulnerability

**Never open a public GitHub issue, discussion or pull request for a security problem.**

Report privately through GitHub's private vulnerability reporting:

1. Go to the repository's **Security** tab.
2. Click **Report a vulnerability**.
3. Describe the issue, how to reproduce it, and the impact you expect.

Please include:

- the affected commit or branch, and the file(s) / route(s) involved;
- step-by-step reproduction (a failing test is ideal);
- what an attacker gains (e.g. cross-org data access, approval bypass, funds at risk).

Please **do not** include real secret keys, seed phrases or credentials in a report — use testnet
keys generated for the purpose.

## What happens next

- We aim to acknowledge a report within **3 business days** and to share an initial assessment
  within **10 business days**.
- We will keep you updated while we fix it, and agree on a disclosure date with you.
- With your permission, we credit you in the release notes and the published advisory.

## Supported versions

Only the `main` branch is supported. There are no released versions yet.

## Scope

In scope — anything in this repository, in particular:

- **Custody:** any path by which the backend could receive, store, log or use a Stellar secret key.
- **Approval bypass:** submitting a transaction that differs from the approved payment request, or
  reaching `approved` without meeting the approval policy.
- **Tenant isolation:** reading or changing another organization's data, or probing which
  organization ids exist.
- **Authentication and RBAC:** session handling, privilege escalation, removing the last owner.
- **Payment matching and indexing:** forcing a wrong invoice match, double-counting a payment, or
  making the indexer skip or duplicate transactions.
- **Trust Ladder:** earning a badge without the underlying verified activity, or a private trust
  profile becoming visible.
- **Network safety:** starting against mainnet without `ALLOW_MAINNET=true`.

Out of scope:

- vulnerabilities in third-party dependencies with no demonstrated impact on this project (report
  those upstream; Dependabot tracks updates here);
- denial of service by volumetric traffic;
- findings that require a compromised developer machine or a malicious maintainer.

## Design notes

The security model is described in [README §11](./README.md#11-security-model) and the rules every
change must follow are in [`AGENTS.md`](./AGENTS.md).
