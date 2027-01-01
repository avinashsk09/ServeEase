# ServeEase — Online Service Booking and Management System

A full-stack **Web Development Major Project** built with **Node.js**, **Express.js**, **EJS**, **MongoDB (Mongoose)**, and **pure Vanilla CSS** connecting customers, service providers, and administrators on one role-secured platform.

## All 8 Core Modules

1. **User Authentication & Role Management**: Customer & Provider registration, login, `bcryptjs` password hashing, MongoDB-backed sessions (`connect-mongo`), session regeneration, CSRF protection, Helmet CSP, and strict RBAC (`admin`, `customer`, `provider`).
2. **Customer Management**: Profile management, browse/search services, view current & past bookings, and cancel eligible bookings.
3. **Service Provider Management**: Registration with admin approval workflow, business profile management, full Service CRUD, pricing & availability toggle, and incoming booking queue.
4. **Service & Category Management**: 6 core categories (*Plumbing, Electrical, AC Repair, Cleaning, Painting, Computer Repair*), Admin Category CRUD (safe delete guard), and public search/filter/sort catalog.
5. **Booking Management**: Select service, date, time slot, address & notes; full 6-state lifecycle (`Pending`, `Accepted`, `Rejected`, `In Progress`, `Completed`, `Cancelled`) with server-enforced transitions & status history timeline.
6. **Admin Dashboard**: KPI summary (customers, providers, pending approvals, categories, services, bookings, revenue), provider approve/reject workflow, user enable/disable, category CRUD, and platform-wide booking monitor.
7. **Reviews & Ratings**: Verified 1–5 star ratings and feedback allowed strictly once per completed booking, automatically recalculating Service and Provider rating averages.
8. **Invoice & Booking History**: Printable GST-itemized invoice (`/bookings/:id/invoice`) powered by an immutable booking snapshot and `@media print` CSS, plus filterable booking history.

## Quick Start

```bash
npm install
cp .env.example .env
docker compose up -d     # optional: starts MongoDB 7 locally
npm run seed             # seeds demo Admin, Customers, Providers, Categories, Services, Bookings & Reviews
npm run dev              # starts on http://localhost:3001 (or: npm start)
```

## Demo Login Credentials (Password: `Password123!`)
- **Admin**: `admin@serveease.com`
- **Customer**: `ananya@example.com`
- **Provider (Approved)**: `rajesh.pro@serveease.com`
- **Provider (Pending Approval)**: `karan.pending@serveease.com`
