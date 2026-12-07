# 0003. Use opaque bearer session tokens, stored only as SHA-256

- **Status:** Accepted
- **Date:** 2026-12-07 (recording a decision already in force; see README §10 and §11)

## Context

The API needs to authenticate browser and API callers. Signed JWTs can't be revoked before they
expire without extra state, and a leaked signing secret lets an attacker mint tokens for any user.
Storing raw session tokens in the database means a database leak is an account takeover.

## Decision

- On register or login the API creates a random 32-byte token (`randomBytes(32)`, base64url) and
  returns it to the client once (`apps/api/src/auth/session.ts`).
- Only `sha256(token)` is stored, in `Session.tokenHash`, with `expiresAt` (30 days by default) and
  `revokedAt`.
- Each request looks the session up by hash and rejects expired or revoked sessions. Logout sets
  `revokedAt`.
- Passwords are hashed with argon2id, and login does equal work for unknown emails to avoid user
  enumeration.

## Consequences

- Sessions are revocable immediately, and a database leak does not reveal usable tokens.
- Every authenticated request costs one indexed lookup.
- `JWT_SECRET` is currently validated but unused; BACKLOG issue #10 decides whether to remove it or
  give it a purpose.
- Expired and revoked sessions accumulate until a cleanup job exists (BACKLOG #10).

## Alternatives considered

- **Stateless JWTs:** no lookup per request, but no immediate revocation and a single secret to
  protect. Rejected for now.
- **Storing raw tokens:** simpler, but a database leak becomes an account takeover. Rejected.
