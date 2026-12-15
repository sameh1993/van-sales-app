<!--
Sync Impact Report
- Version change: 3.0.0 → 4.0.0 (MAJOR: authorization becomes permission-based RBAC with
  server-enforced scope; the fixed role enum is no longer a valid governance model)
- Modified principles:
  - II: sales tier extends to the supervisor; offline PWA (settings toggle) and ESC/POS
    thermal printing are in the first release; client-side business rules remain forbidden
  - III: every protected operation checks a permission code, not a role name; data scope
    (all/team/own) is enforced inside model queries; role/permission changes are audited
  - I, IV, V, VI, VII: unchanged
- Added sections: none
- Removed sections: none
- New compliance debt (violations to resolve; never waivers):
  - TODO(RBAC): users.role ENUM + requireRole(...) are still used. New code must check
    permission codes; existing checks migrate in a dedicated phase before supervisor,
    targets, or receipts-against-invoices work begins.
  - TODO(VISIT_POSTING): invoices and returns currently post at save, while the approved
    design posts at visit close (PROJECT_CONTEXT 1.9). Convert in one dedicated, fully
    tested change; do not mix it with feature work.
  - TODO(OFFLINE_PRICING): offline invoices must not bypass server pricing or price-list
    snapshots; the verification rule must be approved before offline mode is enabled.
- Owner approval: the owner approved merging the attached context file's decisions
  (sections 1.7–1.11) into the project documentation on 2026-12-08.
-->

# Van Sales App Constitution

## Core Principles

### I. MVC Layering & Single Source of Truth (NON-NEGOTIABLE)

The application MUST follow MVC with these responsibilities:

- **Models** own all database access and entity data rules. Every SQL statement lives in
  `models/`. Routes, controllers, middleware, validators, and views MUST contain zero SQL.
- **Routes** declare HTTP method, path, middleware chain, and controller reference only.
- **Controllers** are plain functions, `async` whenever they await I/O, exported as
  `exports.functionName = ...`, each with a `@desc` / `@route` / `@access` comment, and each
  ending in `res.render`, `res.redirect`, or `res.json`.
- **Middleware** handles authentication, authorization, sessions, and error handling.
- **Validators** are plain functions under `scripts/validators/`.

Multi-table writes MUST use `pool.getConnection()` with explicit `beginTransaction` /
`commit` / `rollback` and `finally conn.release()`. Queries MUST be parameterized.

OOP (classes) is permitted **only** in the Models layer; all other layers use plain functions.

Services and Repositories are NOT part of this architecture. No service or repository file may
be created, suggested, or used as a destination for business logic, and no multi-step workflow
may be moved into one. Multi-step transactional work belongs in the Models layer. The existing
`services/` folder is compliance debt scheduled for migration into `models/`; it MUST NOT
receive new logic.

The JSON API (`routes/api/`) is a route layer like any other: it validates input, checks
authentication and permission, calls `models/`, and returns JSON. It MUST NOT contain SQL, and it
MUST NOT introduce a service layer to connect itself to the models.

**Rationale:** one place for data access makes accounting rules auditable and prevents
SQL/transaction logic from leaking into HTTP handlers or views.

### II. Two-Tier UI: SSR Back-Office + Vue/Quasar Sales App (NON-NEGOTIABLE)

The interface is split by domain. This split is an owner decision, not a preference:

- **Back-office tier — SSR.** Finance, accounting, warehouses, stock, purchasing, treasuries,
  administration, and reporting screens MUST be EJS pages rendered by Express, styled with
  Bootstrap 5 RTL. These are desktop/office screens.
- **Sales tier — Vue 3 + Quasar.** Sales and field-operations screens used by the rep (and the
  sales supervisor managing them) MUST be built in the `frontend/` application: Vue 3, Quasar,
  Vue Router, Pinia, Axios, Vuelidate. It is built by Vite into `public/app/` and served at
  `/app` as a mobile-first screen, and it talks to the server only through JSON endpoints under
  `/api`.

Rules for the split:

- Each screen lives in exactly one tier. The same screen MUST NOT be implemented twice in both
  tiers; sharing server rules is required, duplicating UI is forbidden.
- Where a function is used by both a field user and a back-office user, the SSR screen remains
  authoritative for the office workflow and the Vue screen is additive; they MUST share the same
  models and business rules — never a duplicated copy of the logic.
- The Vue tier MUST NOT reach the database, read EJS sessions directly, or contain business
  rules. All rules stay in `models/` and all persistence behind the JSON API.
- No other frontend framework (React, Angular, Svelte) and no second CSS framework inside a tier.
  Bootstrap MUST NOT be loaded by the `/app` page, and Quasar MUST NOT be loaded by EJS pages.
- New sales screens are added to `frontend/`; new finance/warehouse screens are added to
  `views/`. Moving a screen between tiers requires an approved amendment.
- Default assignment: **sales tier** = الفوركاست، فاتورة البيع، الزيارات، التسوية اليومية،
  توريد النقدية، مرتجعات العملاء. **Back-office tier** = المستخدمون، المخازن، الأصناف، الموردون،
  العملاء، الخزائن، التسعير، التحويلات، أذون الصرف والاستلام، التقارير. When a screen is
  ambiguous, the domain rule above decides.

Additional rules for the SSR tier:

- Business logic stays out of views; only the locals a view needs are passed.
- `<%= %>` (escaped) is the default; `<%- %>` is allowed only for trusted, sanitized content.
- Shared UI is built from reusable components: EJS partial in `views/components/`, CSS in
  `public/css/components/`, JS in `public/js/components/`, same name, loaded only on pages that
  use them, with prefixed selectors and `data-*` hooks. Do not duplicate markup across views.
- No inline `<style>` or `<script>` blocks inside views or components; HTML, CSS, and JS stay in
  separate files.
- Arabic labels and RTL layout are mandatory and MUST stay consistent with existing screens.

Additional rules for the Vue/Quasar tier:

- `frontend/src/pages/` holds routed screens, `frontend/src/components/` holds reusable
  components, `frontend/src/layouts/` holds shells, `frontend/src/css/` holds shared styles.
  Do not duplicate a component; extract it.
- All server access goes through one Axios instance with the session cookie
  (`withCredentials`), and a 401 always returns the user to `/login`. Business/validation
  messages are Arabic like the EJS screens.
- Money and quantities are rendered, never recomputed, on the client; totals come from the
  server. `DECIMAL` values are treated as strings and converted only for display.
- `public/app/` is generated build output and MUST NOT be committed. Run the build after any
  change to `frontend/`.
- Offline mode is optional and controlled by the `offline_mode_enabled` setting. When enabled,
  writes queue locally with a `client_uuid` idempotency key; settlement and cash transfer stay
  blocked until the queue syncs. Offline mode MUST NOT bypass server pricing, stock, or credit
  rules after sync.
- Thermal receipts use ESC/POS over Web Bluetooth; Arabic receipts render as raster. Where the
  API is unavailable (for example iOS), the app MUST degrade to an on-screen/PDF receipt and
  MUST NOT block the sale.

**Rationale:** back-office screens are safer and cheaper as server-rendered pages, while the
rep works from a phone in the street and needs an installable, offline-friendly, touch-first
screen. Splitting by domain keeps each tier simple and keeps every business rule on the server
in both cases.

### III. Security by Default

- Passwords MUST be hashed (bcrypt); plaintext passwords MUST never be stored or logged.
- Sessions MUST be regenerated on login and destroyed on logout; cookies MUST be httpOnly with
  an appropriate `sameSite`; `secure` is required over HTTPS; MemoryStore MUST NOT be used in
  production.
- Authentication and authorization are separate concerns. Every protected operation MUST check
  a **permission code** (for example `forecast.approve`), never a hard-coded role name, and never
  only the session. JSON endpoints return 401/403, not redirects.
- Permissions come from roles only: a user's effective permissions are the union of the
  permissions of the roles assigned to them. Per-user extra permissions are forbidden.
- Every role assignment carries a scope: `all`, `team` (the user's reps), or `own` (the user's
  own records). Scope MUST be enforced inside the model query in addition to the permission
  check, never by hiding UI controls.
- Changes to roles, permissions, assignments, and scopes MUST be recorded in an audit log.
- All input (body, params, query) MUST be validated and sanitized; queries parameterized;
  output escaped against XSS; CSRF protection applied where state-changing requests are exposed.
- Secrets MUST come from environment variables and must never be committed. Production
  responses MUST NOT expose stack traces or internal implementation details.
- Login and sensitive endpoints SHOULD be rate-limited when rate limiting is introduced.

**Rationale:** the system moves money, stock, and customer data; a missing authorization check
is a business incident, not only a bug.

### IV. Server-Side Validation on Every Form (NON-NEGOTIABLE)

- Every form that submits data MUST have an `express-validator` layer in `scripts/validators/`,
  one file per entity/form group, exporting rule arrays as `exports.ruleName = [ ... ]` with
  clear Arabic messages.
- Rules MUST run before the controller and before any model call.
- One shared error handler MUST read `validationResult(req)` and, on failure, re-render the same
  view with status 422/400, an `errors` object (first message per field), and `old` values.
  Passwords and secrets MUST be excluded from `old`.
- JSON API endpoints MUST use the same validator rules. For them the shared handler returns the
  same first-message-per-field information as `{ error, errors }` with 400/422, so the Vue
  screen can display it beside the field, instead of rendering a view.
- Frontend validation (Vuelidate on `/app`, HTML constraints on EJS) is convenience only; the
  server layer is always authoritative.
- `express-validator` is not yet installed in this project; adding it requires owner approval
  and a migration of existing forms, controllers, and API endpoints.

**Rationale:** client checks can be bypassed; only server-side validation protects the ledger
and the stock balances.

### V. File & Dependency Discipline

- No new file may be created without explicit owner permission. Before creating one, its name,
  path, and purpose MUST be stated and approved.
- Prefer editing an existing file over creating a new one. Do not split an existing file without
  approval.
- No helper, wrapper, config, documentation, test, sample, script, or backup file may be added
  unless requested. Temporary/scratch files MUST NOT be left inside the project.
- No dependency may be installed or upgraded without approval. `package.json` MUST be inspected
  first, npm and `package-lock.json` preserved, and upgrades require a stated reason.
- Existing technologies, files, and variable names MUST be preserved unless there is a clear,
  approved reason to change them.

**Rationale:** this project is a long-lived accounting system; unrequested files and packages
become untested surface area.

### VI. Performance & Data-Access Baselines

These apply by default, without premature optimization:

- No N+1 queries: fetch related rows with one `JOIN` or one `WHERE id IN (?)`. Never query inside
  a loop. Select only needed columns; `SELECT *` is prohibited.
- Pagination is mandatory on every list (`LIMIT/OFFSET` with a maximum page size); large tables
  use keyset pagination. Use `COUNT(*)` for totals.
- Independent queries run in parallel with `Promise.all`; keep transactions short and only where
  atomicity is required.
- Index foreign keys and columns used in `WHERE`, `JOIN`, `ORDER BY`, and search filters; check
  with `EXPLAIN` before adding more.
- Configure and release the connection pool correctly. Production uses a persistent session
  store with `resave: false` and `saveUninitialized: false`, storing identifiers only.
- Cache rarely changed data with a TTL and invalidate it on change; never cache
  permission-sensitive data without keying by user/role.
- Assets: compression and long-lived caching with hashed names in production, `defer` scripts,
  lazy images, component CSS/JS only on pages that use them, `NODE_ENV=production` in production.
- No blocking synchronous I/O in request handlers; stream large exports; enforce body-size and
  query-result limits; close the server and pool gracefully on `SIGTERM`/`SIGINT`.

**Rationale:** cheap, standard practices prevent the slow queries and exhausted pools that
usually appear only after real data volume grows.

### VII. Verification Before Completion

- Relevant checks MUST be executed before work is declared done; tests MUST NOT be claimed as
  passed unless they actually ran.
- The project's existing check command is `npm test` (architecture guard). A testing framework
  MUST NOT be added without approval.
- UI changes MUST be verified on the affected routes on an alternate port, with no 500s in the
  server output. For the sales tier, rebuild with `npm run app:build` and verify the screen at
  `/app` as an authenticated user; a change that only works in the Vite dev server is not done.
- Changes MUST NOT break the other tier: an `/app` change must not alter EJS pages and an EJS
  change must not break the JSON API the app depends on.
- The owner's running server and the production database MUST NOT be used for testing; use a
  separate port and a test database.
- Accounting, inventory, sales, purchasing, and reporting changes MUST additionally satisfy the
  accounting rules in `AGENTS.md` and the accounting skill.
- The final summary MUST list the modified files and the important decisions.

**Rationale:** verification is the only evidence that a change preserves the existing behavior
the business depends on.

## Technology Stack & Constraints

- **Runtime:** Node.js 18+, Express 4, MySQL/MariaDB via `mysql2`.
- **Server rendering (back-office):** EJS, Bootstrap 5 RTL, `bcryptjs`, `express-session`,
  `connect-flash`, `method-override`.
- **Sales app (field):** Vue 3, Quasar 2 (RTL), Vue Router, Pinia, Axios, Vuelidate, built with
  Vite (`npm run app:build`) into `public/app/` and served at `/app`. Quasar is used through the
  Vite plugin, not the Quasar CLI, so Express keeps ownership of routing. A service worker (PWA)
  and Web Bluetooth printing are optional capabilities of this tier, not additional frameworks.
- **Authorization:** permission-based RBAC — `permissions`, `roles`, `role_permissions`,
  `user_roles` (with `scope`), and `audit_log`. The current `users.role` ENUM is transitional and
  MUST NOT gain new checks.
- **Folders:** `config/`, `models/`, `controllers/`, `routes/`, `routes/api/`, `middleware/`,
  `views/`, `frontend/`, `public/`, `scripts/validators/`. Existing extra folders are preserved.
- **No other frontend technology:** no React, Angular, Svelte, a second CSS framework, an ORM, or
  TypeScript. Vue/Quasar is approved only for the sales tier, and Bootstrap only for the SSR tier.
- One primary database per project. The Arabic RTL interface is mandatory in both tiers.
- Both tiers authenticate with the same `express-session` cookie; the API returns 401/403 JSON
  instead of redirects, and the SPA redirects to `/login` on 401.

## Development Workflow & Quality Gates

1. Inspect the project structure, `package.json`, database approach, existing modules, and
   conventions before modifying anything.
2. Understand the requested change; ask before creating files or installing dependencies.
3. Preserve existing technologies and working functionality; avoid unrelated refactoring,
   renames, or library replacements.
4. Implement with server-side validation, authorization checks, and centralized error handling.
5. Verify with `npm test` and the affected routes on an alternate port/test database. For
   `frontend/` changes, also run `npm run app:build` and check the screen at `/app`.
6. Summarize the modified files and decisions in the owner's language (Arabic when the owner
   writes in Arabic).

## Governance

- This constitution supersedes `AGENTS.md` and any other project documentation where they
  conflict. `AGENTS.md` remains the operational guide for accounting rules and is incorporated
  here by reference; `PROJECT_CONTEXT.md` remains the design reference. Where `AGENTS.md`
  directs accounting postings into a service layer, Principle I overrides it: postings belong
  in Models. Where `AGENTS.md` forbids Vue without explicit approval, that approval is granted
  for the sales tier by Principle II and is limited to it.
- **Amendments:** a change requires a stated rationale, owner approval, a version bump, and an
  updated Sync Impact Report at the top of this file. Amendments are recorded only in
  `.specify/memory/constitution.md`.
- **Versioning:** MAJOR for backward-incompatible governance changes or principle removal;
  MINOR for a new principle or materially expanded guidance; PATCH for clarifications and
  non-semantic refinements.
- **Compliance review:** every change is checked against these principles. A violation MUST be
  fixed or explicitly waived by the owner with the justification recorded; silence is not a
  waiver.
- **Compliance debt:** the existing `services/` layer (Principle I) violates this constitution.
  It is tracked for migration into `models/`, is never a waiver, and MUST NOT receive new work
  while it exists.
- **Architecture decision:** the two-tier split in Principle II is an owner decision recorded
  here. It is the reference for every new screen; changing the split, or moving a screen to the
  other tier, requires an approved amendment.
- **Authorization model:** RBAC in Principle III and `PROJECT_CONTEXT.md` 1.11 is the reference.
  `requireRole(...)` and other fixed-role checks are transitional debt; new authorization checks
  use permission codes and scopes.
- **Deviations:** any deviation requires an explicit owner-approved amendment. Otherwise a
  violation MUST be fixed or removed; silence is not a waiver.

**Version**: 4.0.0 | **Ratified**: 2026-12-08 | **Last Amended**: 2026-12-08
