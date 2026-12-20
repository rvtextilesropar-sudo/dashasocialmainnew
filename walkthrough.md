# Security Summary

Dashamarg Content Factory has been audited and hardened across authentication, session management, request origin validation, file access confinement, database backups, and credential storage:

1. **In-Memory Access Tokens & HttpOnly Cookie Sessions**:
   - Eliminated browser `localStorage` storage of JWT access and refresh tokens (`src/services/api.ts`, `src/contexts/AuthContext.tsx`).
   - Short-lived access tokens remain strictly in client JavaScript memory, while `/api/v1/auth/login`, `/api/v1/auth/bootstrap-admin`, and `/api/v1/auth/refresh` issue `HttpOnly` session cookies (`dashamarg_access` and `dashamarg_refresh`) scoped with `SameSite=None; Secure; Partitioned` under HTTPS or `SameSite=Lax` on local HTTP.
   - Removed `?token=` query-parameter authentication from media/export download URLs (`buildMediaUrl()` now uses cookie-authenticated same-origin paths).

2. **Ephemeral Fallback Secrets (No Disk Key Persistence)**:
   - Removed legacy disk-written `.jwt_access_secret` and `.jwt_refresh_secret` files (`src/server/config.ts`).
   - `JWT_SECRET` and `JWT_REFRESH_SECRET` are loaded from environment variables; when unset in development, process-scoped ephemeral cryptographic secrets are held strictly in memory.

3. **CSRF Origin Guard & Explicit CORS Allowlist**:
   - Cookie-authenticated state-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) must either include the custom `X-Requested-With: DashamargStudio` header or match the request `Origin` against the server `Host` (`csrfOriginGuard` in `src/server/core/security.ts`).
   - Wildcard `Access-Control-Allow-Origin: *` with credentials is disallowed (`server.ts` enforces `ALLOWED_ORIGINS`).

4. **Strict File System Confinement & Upload Validation**:
   - Export archives (`/api/v1/exports/:fileName/download`), video downloads (`/api/v1/videos/:jobId/download`), media streaming (`/api/v1/media/:id/stream`), and audio uploads (`/api/v1/voice/upload`) validate paths with `resolveConfinedPath()` so resolved targets stay inside their designated subdirectories (`storage/exports`, `storage/generated`, `storage/audio`, `storage`).
   - Uploaded audio files are validated with `ffprobe` + full `ffmpeg` decode and re-encoded into normalized WAV assets before persistence.

5. **Role-Based Access Control, Rate Limiting & Session Revocation**:
   - Sensitive configuration (`/settings/:key`), user management (`/users`, `/users/:id/reset-password`, `/users/:id/revoke-sessions`, `/users/:id/status`), audit logs (`/audit-logs`), phrase deletion (`DELETE /phrases/:id`), and database backups (`/system/backups`, `POST /system/backup`) require the `admin` role via `requireAdmin`.
   - Login attempts are throttled per IP + email (`checkLoginRateLimit`, returning `429` after 10 failures within 15 minutes).
   - Refresh tokens are stored as SHA-256 hashes, rotated on every refresh, and immediately invalidated on reuse, logout, password change, user deactivation, or admin session revocation.

---

## PoC Verification

All checks below can be executed locally against the running server (`http://localhost:3000`) or via `npm test` (specifically `tests/api_security.test.ts`):

1. **Unauthenticated Access & Token Leakage Check**:
   - Request `GET /api/v1/content` without cookies or `Authorization` header -> returns `401 Unauthorized`.
   - Request `GET /api/v1/exports/nonexistent.zip/download?token=invalid` without auth cookies/headers -> returns `401 Unauthorized` (query tokens are ignored).
   - Inspect `src/services/api.ts` and browser `localStorage` after sign-in -> `localStorage` contains zero JWT or refresh token entries.

2. **CSRF Cross-Origin Mutation Rejection**:
   - Authenticate via `POST /api/v1/auth/login` and capture `Set-Cookie` headers (`dashamarg_access`, `dashamarg_refresh`).
   - Replay a `POST /api/v1/phrases` request carrying only the browser cookies with a mismatched `Origin: https://evil.example` and no `X-Requested-With: DashamargStudio` header -> returns `403 Cross-site request rejected by CSRF origin guard.`

3. **RBAC & Refresh Token Rotation / Reuse Rejection**:
   - Provision an `editor` user via admin `POST /api/v1/users`.
   - Attempt `PATCH /api/v1/settings/astronomy` or `POST /api/v1/system/backup` as the `editor` -> returns `403 Administrator privileges required for this action.`
   - Call `POST /api/v1/auth/refresh` using a refresh token `R1` -> receives rotated token `R2`; replaying `R1` a second time returns `401 Refresh token is invalid, expired, or revoked.`

4. **Login Brute-Force Rate Limiting**:
   - Submit 10 invalid password attempts to `POST /api/v1/auth/login` for the same email -> attempt 11 returns `429 Too many login attempts`.

5. **Path Traversal Confinement**:
   - Invoke `resolveConfinedPath('/tmp/storage/exports', '/tmp/storage/exports/../../etc/passwd')` -> returns `null`.
   - Request `GET /api/v1/exports/..%2F..%2Fpackage.json/download` -> normalized via `path.basename` and `resolveConfinedPath`, returning `404 Export archive not found.`
