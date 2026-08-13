# Security Model — HostPanel

## Authentication

- **Password hashing**: Argon2id with 64MB memory cost, 3 iterations, 4 parallelism
- **Sessions**: Random 96-byte hex session ID stored in an HTTP-only, SameSite=Lax cookie
- **CSRF**: Double-submit cookie pattern — CSRF token in a readable cookie, must be echoed in `X-CSRF-Token` header on all mutating requests
- **Session TTL**: 7 days, with cleanup of expired sessions
- **Rate limiting**: 200 requests/minute per IP on all endpoints

## Path Traversal Prevention

All file operations go through `safePath()`:

```typescript
function safePath(serverRoot: string, userInput: string): string {
  // 1. Reject null bytes
  // 2. Reject absolute paths
  // 3. Resolve to absolute path relative to server root
  // 4. Verify resolved path starts with server root
  // 5. Resolve symlinks (realpathSync) and re-verify
  return safePath;
}
```

**Attacks blocked:**
- `../../etc/passwd`
- `/etc/passwd`
- `path\0byte`
- Symlink → `/etc/passwd`
- Double-encoded traversal (`%2e%2e/`)

## Authorization

Every API endpoint:
1. Verifies session exists and is not expired
2. Verifies user is active
3. For server operations: verifies user owns the server OR is ADMIN
4. For admin operations: verifies user has ADMIN role
5. **Never trusts role/ownership from frontend request body**

## Process Isolation (No Docker)

Since Docker is not used:

- Child processes share the host network namespace
- Child processes share the host filesystem (path jailing is software-only)
- Child processes run as the same OS user as the panel

**Signal safety:**
- Processes are tracked by internal UUID, not just PID
- Signals are only sent to processes in our internal registry
- PID mismatch check before signaling (mitigates PID reuse attacks)

## Secrets

- Passwords: Argon2id hashed, never logged
- Session secret: from `SESSION_SECRET` env var, never in source code
- Environment variables marked as "secret" are masked in the UI
- No production secrets in `.env.example`

## Input Validation

All request bodies validated with Zod schemas:
- `LoginSchema`
- `CreateUserSchema` / `UpdateUserSchema`
- `CreateServerSchema` / `UpdateServerSchema`
- `FilePathSchema`
- `InstallPackageSchema` (package name regex prevents injection)

## Package Installation Safety

```typescript
// SAFE — shell: false, no user string interpolation
spawn("npm", ["install", validatedPackageName], { shell: false })
spawn("python3", ["-m", "pip", "install", validatedPackageName], { shell: false })
```

Package names validated against regex before use.

## Known Limitations

| Threat | Mitigation | Gap |
|--------|-----------|-----|
| Path traversal | safePath() + realpathSync | Race conditions on very fast symlink creation |
| Process escaping | n/a — no Docker | Hosted processes can reach host filesystem |
| Resource exhaustion | Memory/CPU shown informational | Not enforced without writable cgroups |
| Privilege escalation | Panel runs as non-root (recommended) | Admin can run arbitrary executables |

## Security Headers (Helmet)

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: SAMEORIGIN`
- `Strict-Transport-Security` (production)
- `Content-Security-Policy`
- `X-XSS-Protection`
