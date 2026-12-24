# Implementation Plan: offline-pwa-invoice

**Branch**: `master` | **Date**: 2026-12-23 | **Spec**: [specs/014-offline-pwa-invoice/spec.md](specs/014-offline-pwa-invoice/spec.md)

**Input**: Feature specification from `/specs/014-offline-pwa-invoice/spec.md`

**Note**: هذا الملف تم تصحيحه ليتطابق مع الكود الفعلي في المستودع (انظر ملاحظات التصحيح أدناه).

## Summary

تحويل تطبيق المندوب (/app) إلى PWA قابل للتثبيت على أندرويد مع إمكانية تسجيل الفواتير في وضع الأوفلاين ومزامنتها تلقائيًا عند عودة الشبكة. يشمل الحل: Service Worker مكتوب يدويًا للتخزين المؤقت للملفات، IndexedDB للتخزين المحلي للبيانات وطابور المزامنة، وWeb App Manifest للتثبيت على شاشة الأندرويد. التسعير والتحقق النهائي يتم على السيرفر فقط (HTTPS مطلوب في الإنتاج)، والجلسة عبر cookie الحالية دون JWT.

## Technical Context

**Language/Version**: Node.js 18+ (backend), Vue 3 + Quasar 2 (frontend)

**Primary Dependencies**: 
- Backend: Express 4, mysql2, bcryptjs, express-session, connect-flash
- Frontend: Vue 3, Quasar 2, Vue Router, Pinia, Axios, Vuelidate
- Build: Vite (outputs to `public/app/`, served at `/app`)

**Storage**: MySQL/MariaDB (backend), IndexedDB (frontend offline storage)

**Testing**: npm test (architecture guard: `scripts/check-architecture.js`), no test framework added

**Target Platform**: Android (Chrome) for PWA install, desktop browsers for back-office

**Project Type**: Web application (Two-tier: SSR back-office + Vue/Quasar sales app)

**Performance Goals**: 
- App loads offline in < 3 seconds (cached assets)
- Sync queue processes 100+ pending invoices in < 10 seconds
- IndexedDB read/write < 100ms per operation

**Constraints**: 
- HTTPS required in production (PWA requirement)
- No new PWA library (vite-plugin-pwa) without approval; Service Worker hand-written
- Existing session cookie auth (no JWT)
- Server-side pricing/validation only (no client trust)
- Idempotent migrations via `database/schema.sql` + `database/seed.sql`
- `settings` table is EAV (setting_key, setting_value, effective_from) — `offline_mode_enabled` is a row value ('0'/'1'), NOT a boolean column
- `invoices.client_uuid CHAR(36) NULL UNIQUE` already exists
- Arabic RTL mandatory for all screens/messages

**Scale/Scope**: 
- ~50 reps, each with 100-500 customers, 50-200 items
- Sync queue: up to 500 pending operations per rep
- Local data: ~500 customers, 200 items, 50 promotions per rep

## Constitution Check

| Principle | Status | Notes |
|-----------|--------|-------|
| I. MVC Layering & Single Source of Truth | ✅ PASS | All SQL in `models/`; `services/` SQL-free; API routes call controllers/services/models |
| II. Two-Tier UI (SSR + Vue/Quasar) | ✅ PASS | Frontend changes only in `frontend/` (served at `/app`); no Bootstrap in `/app`, no Quasar in EJS |
| III. Security by Default | ✅ PASS | HTTPS required; session cookie auth; permission codes not roles; scope enforcement in models |
| IV. Server-Side Validation | ✅ PASS | Validators in `scripts/validators/`; server authoritative; client validation convenience only |
| V. File & Dependency Discipline | ✅ PASS | No vite-plugin-pwa without approval; hand-written SW; files created only with approval |
| VI. Performance Baselines | ✅ PASS | No N+1 queries; IndexedDB for offline; parallel sync where possible |
| VII. Verification Before Completion | ✅ PASS | `npm test` + `npm run app:build` + alternate port testing required |
| VIII. RTL-First Mobile UI | ✅ PASS | All new screens Arabic RTL, mobile-friendly |

## Project Structure

### Documentation (this feature)

```text
specs/014-offline-pwa-invoice/
├── plan.md              # This file
├── research.md          # Phase 0 output
├── data-model.md        # Phase 1 output
├── quickstart.md        # Phase 1 output
├── contracts/           # Phase 1 output
└── tasks.md             # Phase 2 output
```

### Source Code (repository root)

```text
backend/ (Express root)
├── config/
├── controllers/
├── middleware/
├── models/
├── routes/
│   └── api/
│       ├── app.js          # public GET /offline/config, /me, /invoices, /visits, /day-close, /cash-remittances...
│       ├── invoices.js     # existing GET/POST/PUT invoice API (accepts client_uuid)
│       ├── visits.js       # collections, returns (accept client_uuid, idempotent replay)
│       ├── dayCloses.js
│       └── cashRemittances.js
├── scripts/
│   └── validators/
├── services/
├── views/
└── public/
    └── app/              # Vite build output (served at /app)
    ├── sw.js               # hand-written Service Worker (exists, basic)
    └── manifest.json       # Web App Manifest (new, requires approval)

frontend/                 # Vue 3 + Quasar source
├── src/
│   ├── pages/            # Routed screens (InvoiceList, InvoiceForm, Settlement, CashRemittance...)
│   ├── components/       # Reusable components
│   ├── layouts/          # Shell layouts
│   ├── api/              # Axios instance + offlineStore.js (IndexedDB)
│   │   ├── http.js
│   │   └── offlineStore.js # existing IndexedDB van-sales-offline DB
│   ├── stores/           # Pinia stores (auth)
│   ├── css/
│   ├── router/           # Vue Router (history: createWebHistory('/app'))
│   └── assets/
├── public/               # Vite static assets
│   ├── index.html
│   └── sw.js               # built copy of service worker
└── vite.config.js        # base: '/app/', outDir: ../public/app

database/
├── schema.sql            # EAV settings, invoices.client_uuid UNIQUE
└── seed.sql              # seeds offline_mode_enabled='0'
```

**Structure Decision**: Existing two-tier structure used. Frontend changes in `frontend/src/` built to `public/app/` via `npm run app:build`. Backend changes in existing `models/`, `controllers/`, `routes/api/`, `scripts/validators/`. No new `services/` with SQL, no new `repositories/` layer.

## Complexity Tracking

> No Constitution violations — all gates pass. No tracking table needed.

---

## Phase 0: Research Tasks (to generate `research.md`)

| Task ID | Research Question | Output |
|---------|-------------------|--------|
| R-001 | Service Worker手写 best practices: caching strategy, update mechanism, offline-first | SW design document |
| R-002 | IndexedDB in Vue/Quasar best practices: storage structure, transactions, version upgrade | Local storage design |
| R-003 | Web App Manifest configuration: icon sizes, display mode, shortcuts, localization | Manifest design |
| R-004 | Background sync API design: polling vs push, retry strategy, conflict resolution | Sync protocol design |
| R-005 | Idempotency key (client_uuid) generation and deduplication in distributed scenarios | Idempotency scheme |
| R-006 | Existing settings table extension: offline_mode_enabled via EAV row (no ALTER COLUMN), permission control | Configuration design |
| R-007 | Existing invoices.client_uuid UNIQUE constraint usage and conflict handling | DB constraint validation |

---

## Phase 1: Design Artifacts (to generate)

### `data-model.md`
Entities: 
- **OfflineInvoice** (محلي): client_uuid, invoice_data, status, created_at, synced_at, retry_count, error_message
- **SyncQueue** (IndexedDB, mo SQL server): client_uuid, operation_type (invoice/return/collection), payload, status, priority, created_at, retries, error_message
- **LocalData** (IndexedDB): customers, items, categories, price_lists, item_prices, promotions, stock_balance, outstanding_invoices, app_meta
- Settings: `offline_mode_enabled` as EAV row in `settings` table (`setting_key='offline_mode_enabled'`, value '0'/'1')

### `contracts/`
- `sync-api.md`: Align with existing endpoints — `GET /api/offline/config` (public), `GET /api/invoices/meta`, `POST /api/invoices` (client_uuid idempotency), `POST /api/visits/:id/collections`, `POST /api/visits/:id/returns`, plus unified sync queue logic on client (IndexedDB only). No invented `routes/api/offline.js` / `routes/api/settings.js`.
- `pwa-api.md`: `GET /manifest.json`, `GET /sw.js`, `GET /icons/*`

### `quickstart.md`
إرشادات التحقق من النهاية للنهاية: HTTPS، تثبيت PWA، تسجيل فاتورة أوفلاين، مزامنة تلقائية، عدم تكرار، حالة "تحتاج مراجعة"، إيقاف وضع الأوفلاين يمنع الحفظ.

---

## Phase 2: Implementation Tasks (for `tasks.md` - generated by `/speckit.tasks`)

High-level task groups:
1. **Backend Infrastructure**: No new server tables (IndexedDB only). Align existing `routes/api/invoices.js`, `routes/api/visits.js`, `routes/api/dayCloses.js`, `routes/api/cashRemittances.js` for offline-aware sync (client_uuid idempotency already exists).
2. **Frontend PWA Core**: manifest.json, sw.js (improve existing), IndexedDB wrapper (extend existing `frontend/src/api/offlineStore.js`), sync engine, boot registration.
3. **Frontend Screens**: Install prompt, offline indicator, invoice status list, sync trigger, receipt view.
4. **Sync Logic**: Queue processor, conflict resolution (price/stock/customer), idempotent submit, retry, edits preserving `client_uuid`.
5. **Admin Settings**: `offline_mode_enabled` toggle already exists in EJS + controller + model — verify alignment.
6. **Verification**: `npm test`, `npm run app:build`, HTTPS test on alt port, acceptance scenarios.

### Endpoint alignment (no new server routes unless approved)

| Purpose | Existing endpoint | Notes |
|---------|-------------------|-------|
| Offline toggle status | `GET /api/offline/config` (public, in `routes/api/app.js`) | Returns `{ enabled }` |
| Reference data bootstrap | `GET /api/invoices/meta` | Returns custody, customers, priceLists, prices, openVisits |
| Invoice create (online) | `POST /api/invoices` | `can('invoice.create')`, accepts `client_uuid`, server repricing |
| Invoice preview | `POST /api/invoices/preview` | Server-authoritative pricing |
| Invoice edit (online) | `PUT /api/invoices/:id` | Draft only, open visit |
| Collection create | `POST /api/visits/:id/collections` | Accepts `client_uuid`, idempotent replay |
| Return create | `POST /api/visits/:id/returns` | Accepts `client_uuid`, idempotent replay |
| Day close | `GET/POST /api/day-close/rep/:repId` | Block if local pending queue unsynced (client-side check) |
| Cash remittance | `GET/POST /api/cash-remittances` | Block if local pending queue unsynced (client-side check) |

### What is NOT created (avoid inventing)
- No `routes/api/offline.js`
- No `routes/api/settings.js`
- No `controllers/closeController.js`
- No `frontend/src/stores/offlineStore.js` (actual: `frontend/src/api/offlineStore.js`)
- No `frontend/src/services/` directory
- No `frontend/src/components/ConnectionStatus.vue` unless approved
- No `InvoiceReceipt.vue` unless approved
- No server `sync_queue` or `local_data_meta` tables (IndexedDB only)

---

## Dependencies & Execution Order

Phase 1 (Setup) → Phase 2 (Foundational, blocking) → US1–US5 → Phase 8 (Polish).

*End of plan.md — aligned with real codebase.*