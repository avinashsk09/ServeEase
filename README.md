# ServeEase — Online Service Booking & Management System

![Node.js](https://img.shields.io/badge/Node.js-22.x_LTS-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.x-000000?logo=express&logoColor=white)
![MongoDB](https://img.shields.io/badge/MongoDB-Atlas_Mongoose_8-47A248?logo=mongodb&logoColor=white)
![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-000000?logo=vercel&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-0f766e)

A production-oriented, role-secured **Online Service Booking & Management System** connecting **Customers**, **Service Providers**, and **Administrators** with atomic slot locking, Razorpay Test Mode verification, GST invoicing, live search, real-time in-app notifications, and structured SLO telemetry.

**Live Demo:** https://online-service-booking-system.vercel.app/ · **Architecture & Ops:** [ARCHITECTURE.md](./ARCHITECTURE.md) · **Release Runbook:** [RELEASE.md](./RELEASE.md)

---

### 30-Second Demo Preview
> Generate this GIF locally with `npm run capture` and `ffmpeg` (see instructions in [`scripts/capture-readme-media.js`](./scripts/capture-readme-media.js)):
>
> `![ServeEase Demo](./docs/screenshots/demo.gif)`

---

## UI Showcase

| Customer Dashboard | Booking Calendar & Slot Lock |
| :---: | :---: |
| ![Customer Dashboard](./docs/screenshots/02-customer-dashboard.png) | ![Service Catalog & Live Search](./docs/screenshots/03-service-catalog.png) |
| **Provider Dashboard** | **Admin Console & Overview** |
| ![Provider Dashboard](./docs/screenshots/04-provider-dashboard.png) | ![Admin Dashboard](./docs/screenshots/05-admin-dashboard.png) |

*(Run `ALLOW_DEMO_SEED=true npm run seed:demo` and `npm run capture` against your local server to populate these PNGs automatically at `1440×900`.)*

---

## Core Engineering Highlights

- **Zero-Trust Auth & RBAC:** Memory-hard `crypto.scrypt` password hashing (`N=16384, r=8, p=1`, random salt, `timingSafeEqual`) with automatic upgrade from legacy `bcryptjs` hashes, MongoDB-backed sessions (`connect-mongo`), CSRF protection, Helmet CSP, sliding-window rate limiting (`X-RateLimit-*` / `Retry-After`), and strict `customer` / `provider` / `admin` role checks server-side.
- **Google OAuth 2.0 & WebAuthn Foundation:** Server-verified `GET /auth/google` + `/auth/google/callback` (state-validated, safely account-linked) and `POST /auth/passkey/challenge`.
- **Atomic Booking Slot Lock:** Partial unique compound index `uniq_active_provider_slot` on `{ provider, scheduledDate, timeSlot }` prevents concurrent double-bookings (`409 Conflict`). Live availability API (`GET /bookings/availability`) integrates with TTL-expiring `SlotHold` records.
- **Razorpay Test Mode & GST Invoices:** Server-side order creation (`POST /bookings/:id/payment/order`), HMAC-SHA256 payment & raw-body webhook verification (`POST /api/webhooks/razorpay`), and printable 18% GST invoices (`/bookings/:id/invoice`) backed by immutable booking snapshots.
- **Idempotent Notifications:** In-app `/notifications` inbox with unread badges, plus Resend Email & pluggable WhatsApp Cloud API adapters deduplicated via `NotificationDelivery` (`eventKey` unique index).
- **Analytics & Live Search:** Real MongoDB aggregation APIs (`GET /api/analytics/provider`, `GET /api/analytics/admin`) and debounced live search on `/services` (`GET /services?format=json`) using `AbortController` request cancellation.
- **Reliability & UX:** Service Worker static-asset caching (`/sw.js`), online/offline banner, unsaved-changes guard, double-submit protection, weak `ETag`/`304 Not Modified`, structured JSON SLO logs (`X-Request-Id`, `X-Response-Time`), and `.gitleaks.toml`.

---

## Architecture Summary

```text
Browser (EJS + Vanilla CSS + Service Worker + AbortController)
   │
   ▼
Express 4 (Vercel Serverless / Node 22.x LTS)
   ├── Security: Helmet CSP, CSRF, Sliding-Window Rate Limit, RBAC
   ├── Observability: Telemetry (X-Request-Id, X-Response-Time), Weak ETag
   ├── Services: Razorpay HMAC Service, Resend Email & WhatsApp Adapters
   └── Controllers: Auth/OAuth, Service Catalog, Booking Locks, Notifications, Analytics
   │
   ▼
MongoDB Atlas (Mongoose 8 — Cached Connection Pool)
   └── Indexes: uniq_active_provider_slot (partial unique), SlotHold TTL, NotificationDelivery eventKey
```

---

## Safe Opt-In Demo Mode (Local / Review Environments)

Production stays **completely free of fake/demo data by default**. To enable demo accounts strictly for local testing or recruiter previews:

```bash
# 1. Seed demo accounts (explicit opt-in required)
ALLOW_DEMO_SEED=true npm run seed:demo

# 2. (Optional) Enable 1-Click Demo Login buttons on /auth/login
DEMO_MODE=true npm run dev

# 3. Clean up ONLY demo accounts & their sample records anytime
ALLOW_DEMO_SEED=true node scripts/seed-demo.js --reset
```

| Role | Demo Email | Password | What to Test in 60s |
| :--- | :--- | :--- | :--- |
| **Customer** | `customer.demo@serveease.local` | `DemoPass123!` *(override via `DEMO_PASSWORD`)* | Browse catalog, check live slot availability, inspect GST invoice |
| **Provider** | `provider.demo@serveease.local` | `DemoPass123!` | Manage services, advance booking status, view `/api/analytics/provider` |
| **Admin** | `admin.demo@serveease.local` | `DemoPass123!` | Approve providers, manage categories, inspect `/api/analytics/admin` |

---

## Local Setup & Verification

```bash
npm install
cp .env.example .env      # configure MONGODB_URI and SESSION_SECRET
npm test                  # contract tests (6/6 checks)
npm run dev               # starts on http://localhost:3001
npm run smoke             # verifies core routes against localhost:3001
```

---

## Known Limitations & Roadmap
- Full WebAuthn FIDO2 attestation verification requires adding `@simplewebauthn/server` and `@simplewebauthn/browser` with `WEBAUTHN_ENABLED=true`.
- In-memory rate limiting runs per serverless instance; swap with Upstash Redis for globally distributed enforcement (see [ARCHITECTURE.md](./ARCHITECTURE.md)).
- External adapters (Resend, WhatsApp, Razorpay, Google OAuth) activate automatically when their keys from [.env.example](./.env.example) are configured.

## License
MIT
