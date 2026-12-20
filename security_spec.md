# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. Every document under `/users/{userId}/...` belongs exclusively to `{userId}` and must contain `ownerId == request.auth.uid`.
2. Unauthenticated or unverified-email callers (`request.auth.token.email_verified != true`) cannot read or write any user document, setting, account metadata, or log.
3. PII (`email`) is strictly isolated in `/users/{userId}/private/info` and is readable/writable only by the owning user or verified admin.
4. No OAuth tokens, refresh tokens, API keys, or secrets are stored in Firestore.
5. All `retentionDays` values are strictly bounded integers between `1` and `365`.
6. Document IDs must match `^[a-zA-Z0-9_-]+$` and be at most 128 characters.
7. All `createdAt` / `updatedAt` fields must equal `request.time` on creation/update; `createdAt` and `ownerId` are immutable on update.
8. Audit logs (`publishLogs`, `automationRuns`) are append-only for regular users (immutable once created; only admin can delete/correct).

## 2. Adversarial "Dirty Dozen" Payloads (All Must Fail with `PERMISSION_DENIED`)
1. Unauthenticated read of `/users/u1/settings/mediaRetention`.
2. Authenticated user with `email_verified: false` attempting to create `/users/u1`.
3. Cross-tenant write: user `u2` writing to `/users/u1/settings/mediaRetention` with `ownerId: "u1"`.
4. Identity spoofing: user `u1` creating `/users/u1/socialAccounts/acc1` with `ownerId: "u2"`.
5. Shadow field injection: user `u1` creating `/users/u1` with extra field `role: "admin"`.
6. PII blanket read: user `u2` calling `get` on `/users/u1/private/info`.
7. Out-of-range retention: user `u1` setting `retentionDays: 9999` or `retentionDays: 0`.
8. Value poisoning: user `u1` setting `accountLabel` to a 5,000-character string.
9. ID poisoning: creating `/users/u1/socialAccounts/bad$id/extra` or a 200-char ID.
10. Timestamp forgery: creating `/users/u1/publishLogs/log1` with a past client timestamp instead of `request.time`.
11. Mutating immutable field: updating `/users/u1` to change `ownerId` or `createdAt`.
12. Unscoped list scraping: user `u2` attempting `list` on `/users/u1/publishLogs`.
