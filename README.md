# ServeEase — Online Service Booking & Management System

A full-stack **Online Service Booking & Management System** built with **Node.js (22.x LTS)**, **Express 4**, **EJS**, **MongoDB Atlas (Mongoose 8)**, and **Vanilla CSS** connecting customers, service providers, and administrators on a role-secured platform.

**Live Demo:** https://online-service-booking-system.vercel.app/

## Core Features

1. **Authentication & Zero-Trust Security**
   - Customer & Provider registration, login, and role-based access control (`admin`, `customer`, `provider`).
   - Memory-hard **`crypto.scrypt`** password hashing (`N=16384, r=8, p=1`, random salt, `timingSafeEqual`) with transparent upgrade from legacy `bcryptjs` hashes.
   - MongoDB-backed sessions (`connect-mongo`), session regeneration, synchronizer CSRF protection, Helmet CSP, and sliding-window rate limiting (`X-RateLimit-*` & `Retry-After`).
   - Server-verified **Google OAuth 2.0** (`GET /auth/google`) & **WebAuthn Passkey** challenge endpoint (`POST /auth/passkey/challenge`) — enabled via environment variables.
2. **Booking Calendar & Atomic Slot Locking**
   - Partial unique compound index (`uniq_active_provider_slot`) on `{ provider, scheduledDate, timeSlot }` prevents concurrent double-bookings (`409 Conflict`).
   - Live availability endpoint (`GET /bookings/availability?providerId=...&date=YYYY-MM-DD`) supporting TTL-expiring `SlotHold` records.
   - 6-state lifecycle (`Pending`, `Accepted`, `Rejected`, `In Progress`, `Completed`, `Cancelled`) with server-enforced transitions and `statusHistory` audit trail.
3. **Service Catalog & Live Search (`/services`)**
   - Debounced live search and filtering (keyword, category, max price, sort) powered by `GET /services?format=json` and `AbortController` request cancellation — zero page reloads.
4. **Online Payments (Razorpay Test Mode) & GST Invoices**
   - Supports **Pay After Service** and server-side **Razorpay Test Mode** (`POST /bookings/:id/payment/order`, `POST /bookings/:id/payment/verify`).
   - Raw-body HMAC-SHA256 webhook verification (`POST /api/webhooks/razorpay`).
   - Printable 18% GST-itemized invoice (`/bookings/:id/invoice`) built from an immutable booking snapshot, including payment status, order ID, and payment ID.
5. **Real-Time In-App Notification Inbox & Event Dispatch**
   - MongoDB-backed `/notifications` inbox with unread counts and mark-as-read actions for bookings, status updates, and provider approvals.
   - Idempotent transactional **Email (Resend HTTP API)** and pluggable **WhatsApp Business Cloud API** adapters logged in `NotificationDelivery`.
6. **Provider & Admin Analytics APIs**
   - Real MongoDB aggregation pipelines at `GET /api/analytics/provider` and `GET /api/analytics/admin` for monthly revenue, completed jobs count, and top-rated services.
7. **Reviews & Ratings**
   - Verified 1–5 star ratings allowed strictly once per completed booking, recalculating Service and Provider averages automatically.
8. **Offline Mode, Telemetry & UX Polish**
   - Service Worker static-asset caching (`/sw.js`), live online/offline banner, unsaved-changes guard, double-submit protection, and WCAG 2.2 `:focus-visible` states.
   - Structured SLO telemetry (`X-Request-Id`, `X-Response-Time`, slow/5xx JSON logs), weak `ETag`/`304 Not Modified` caching, and `.gitleaks.toml` secret-scanning config.

## Quick Start

```bash
npm install
cp .env.example .env      # fill in MONGODB_URI and SESSION_SECRET
npm test                  # runs contract test suite (6/6 checks)
npm run dev               # starts on http://localhost:3001
```

## Documentation
- Architecture, SLOs, RTO/RPO Disaster Recovery, and External Infra Roadmap: [ARCHITECTURE.md](./ARCHITECTURE.md)
- Environment Variables Template: [.env.example](./.env.example)

## License
MIT
