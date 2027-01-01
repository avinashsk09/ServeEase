# ServeEase — Production Architecture & Operations

## 1. Current Production Stack
- **Runtime:** Node.js `22.x` LTS, Express 4, EJS server-rendered views
- **Database:** MongoDB Atlas replica set (`online_service_booking`), cached Mongoose pool across serverless invocations
- **Hosting:** Vercel Serverless Functions (`https://online-service-booking-system.vercel.app/`)
- **Security Controls Implemented in Repo:**
  - Memory-hard `crypto.scrypt` password hashing (`N=16384, r=8, p=1`, 64-byte key, per-user random salt, `timingSafeEqual`) with automatic zero-downtime upgrade from legacy `bcryptjs` hashes on login
  - Synchronizer CSRF token middleware with `crypto.timingSafeEqual`
  - Helmet CSP & security headers, `httpOnly` + `sameSite: 'lax'` + `secure` session cookies
  - Sliding-window rate limiting (`authLimiter`, `writeLimiter`, `globalLimiter`) with `X-RateLimit-*` and `Retry-After`
  - Server-side RBAC (`admin`, `customer`, `provider`) enforced inside every route/controller and DB query
  - Idempotency check blocking duplicate active bookings on the same customer/service/date/timeSlot
  - Gitleaks secret-scanning configuration (`.gitleaks.toml`)

## 2. SLOs & Error Budgets
| Metric | Target (SLO) | Error Budget (30d) | Measurement |
| --- | --- | --- | --- |
| Availability | `99.9%` | `43.2 min` downtime | `/health` uptime probes |
| Read latency (p95) | `< 800 ms` | `< 5%` slow requests | `X-Response-Time` & `slo_slow_request` JSON logs |
| Error rate (5xx) | `< 0.5%` | `< 0.5%` of total requests | `http_5xx` structured JSON logs |

## 3. Disaster Recovery (RTO & RPO)
- **RTO (Recovery Time Objective):** `< 30 minutes` (redeploy last known-good Vercel deployment via `vercel rollback` + restore Atlas cluster snapshot if DB corrupted)
- **RPO (Recovery Point Objective):** `< 24 hours` on Atlas free/shared tier (or `< 1 minute` when MongoDB Atlas Continuous Cloud Backup / Point-in-Time Recovery is enabled)
- **Zero-Downtime Releases & Rollback:**
  - Vercel deploys every release to an immutable preview/production URL, performs health validation, and atomically switches DNS aliases only after `READY`.
  - Instant rollback: `vercel rollback <deployment-url-or-id>`.

## 4. Environment Variables (`.env`)
- `MONGODB_URI` — MongoDB Atlas connection string (least-privilege DB user scoped strictly to `online_service_booking`)
- `SESSION_SECRET` — Strong random 64-character secret (rotate periodically)
- `NODE_ENV` — `production` on Vercel, `development` locally
- `FORCE_SECURE_COOKIE` — `true` on HTTPS production
- `SLO_SLOW_MS` — Optional slow-request warning threshold in ms (default: `800`)

## 5. External Infrastructure Roadmap (Beyond Hobby Serverless)
Items that require provisioned external services (intentionally not mocked in code):
- **Distributed Rate Limiting & Redlock:** Swap in-memory `rateLimit.js` store with Upstash Redis / Redis sorted sets & Redlock.
- **Real-Time Multi-Server WebSockets:** Deploy a dedicated Socket.io service with Redis pub/sub adapter (or Pusher/Ably) replacing pull-based `/notifications/unread-count`.
- **WebAuthn / Passkeys (FIDO2):** Add `@simplewebauthn/server` & `@simplewebauthn/browser` with credential storage on `User`.
- **Isolated Uploads & Malware Scanning:** Direct presigned uploads to S3/R2 + ClamAV/Lambda scan pipeline.
- **Envelope Encryption & KMS Key Rotation:** AWS KMS / GCP KMS versioned DEKs for sensitive PII fields.
- **Database Sharding:** Partition `Booking` and `Notification` collections on `{ provider: 1, scheduledDate: 1 }` / `{ recipient: 1, createdAt: 1 }` when exceeding single replica-set capacity.
- **Container Signing:** Cosign / Sigstore in GitHub Actions if migrating from Vercel Serverless to containerized Kubernetes/ECS.
