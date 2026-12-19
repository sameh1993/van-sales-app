# Implementation Plan: [FEATURE]

**Branch**: `[###-feature-name]` | **Date**: 2026-12-19 | **Spec**: [link]

**Input**: Feature specification from `/specs/[###-feature-name]/spec.md`

**Note**: This template is filled in by the `$speckit-plan` command; its definition describes the execution workflow.

## Summary

[Extract from feature spec: primary requirement + technical approach from research]

## Technical Context

<!--
  ACTION REQUIRED: Replace the content in this section with the technical details
  for the project. The structure here is presented in advisory capacity to guide
  the iteration process.
-->

**Language/Version**: Node.js 18+, Express 4, MySQL/MariaDB via `mysql2`

**Primary Dependencies**: @quasar/extras, @vuelidate/core, @vuelidate/validators, axios, bcryptjs, connect-flash, dotenv, express, express-async-handler, express-session, express-validator, method-override, mysql2, pinia, quasar, vue, vue-router

**Storage**: MySQL (van_sales_system database) — DECIMAL(18,4) for all monetary fields, no FLOAT/DOUBLE

**Testing**: npm test (architecture guard via scripts/check-architecture.js); no new test framework without approval

**Target Platform**: Back-office SSR (EJS + Bootstrap 5 RTL served at /), Sales tier Vue/Quasar built to public/app/ and served at /app

**Project Type**: Web application — two-tier (SSR back-office + Vue/Quasar sales app). MVC structure: routes/, routes/api/, controllers/, services/, models/, views/, middleware/, config/

**Performance Goals**: Support 50 concurrent transfer operations without errors; query response < 200ms for transfer/status lookups

**Constraints**:
- DECIMAL(18,4) for all monetary fields (no FLOAT/DOUBLE)
- All SQL in models/ only; services/ zero raw SQL (enforced by check-architecture.js)
- Arabic RTL UI in both tiers; Bootstrap no /app, Quasar no EJS
- One transaction per posting (source doc + journal entry + journal lines + stock movement commit/rollback together)
- Posted entries immutable — correct with reversing entry, never UPDATE/DELETE
- No hard-delete financial documents; use cancel/reverse status
- Block negative stock by default; require explicit adjustment with reason + approval
- Check accounting period before posting — closed period rejects new entries
- VAT input/output in separate accounts; never netted in one line
- Rep warehouse is still company inventory — no revenue/COGS on transfer
- Price lists resolved from customers.price_list_id → item_prices, never trust unit_price from request
- Sales discounts as contra-revenue (4110), never expense; VAT on net after discount
- Promotion bonus = zero-price line (is_bonus=1), reduces stock, posts COGS, never creates revenue/VAT
- Price lists/promotions don't change inventory cost — cost from purchase cost method, not selling price
- Idempotency protection for automatic postings so retries don't duplicate entries
- Check `ur.is_active` / `rp.is_active` — recently fixed in authorizationModel.js (columns didn't exist)

**Scale/Scope**: Typical deployment: 1-5 warehouse masters, 5-50 reps, ~1000-5000 active transfers/month. Arabic RTL UI mandatory in both tiers.

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

**Gates**:
- ✅ MVC Layering: All SQL in models/, services/ zero raw SQL, routes → services → models pattern
- ✅ Two-Tier UI: New screens for transfers/settlements will be back-office (EJS + Bootstrap RTL); sales tier uses Vue/Quasar only for rep-facing screens
- ✅ Security: RBAC with permission codes (not hardcoded role names); scope enforcement in model queries
- ✅ Arabic RTL: All new screens must be Arabic RTL verified per Principle VIII
- ✅ File Dependency: No new dependencies without approval; existing stack preserved
- ✅ Accounting Rules: Double-entry (debit=credit), DECIMAL(18,4), transaction-bound posting, immutable entries with reversing entries, leaf accounts only, period check, VAT separate, no revenue on rep transfer
- ✅ No violations detected — all gates pass

## Phase 0: Research Complete ✅

**Output**: research.md with all research tasks documented and decisions recorded (see research.md)

## Phase 1: Design & Contracts ✅

**Prerequisites:** research.md complete

**Output**:
- `data-model.md` — 5 entities with fields, relationships, validation rules, and indexations
- `contracts/api-contract.md` — 9 API endpoints with request/response schemas, permissions, and error handling
- `quickstart.md` — 7 validation scenarios end-to-end, prerequisites, and post-validation checklist

## Constitution Check

*GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*

[Gates determined based on constitution file]

## Project Structure

### Documentation (this feature)

```text
specs/[###-feature]/
├── plan.md              # This file ($speckit-plan command output)
├── research.md          # Phase 0 output ($speckit-plan command)
├── data-model.md        # Phase 1 output ($speckit-plan command)
├── quickstart.md        # Phase 1 output ($speckit-plan command)
├── contracts/           # Phase 1 output ($speckit-plan command)
└── tasks.md             # Phase 2 output ($speckit-tasks command - NOT created by $speckit-plan)
```

### Source Code (repository root)
<!--
  ACTION REQUIRED: Replace the placeholder tree below with the concrete layout
  for this feature. Delete unused options and expand the chosen structure with
  real paths (e.g., apps/admin, packages/something). The delivered plan must
  not include Option labels.
-->

```text
# [REMOVE IF UNUSED] Option 1: Single project (DEFAULT)
src/
├── models/
├── services/
├── cli/
└── lib/

tests/
├── contract/
├── integration/
└── unit/

# [REMOVE IF UNUSED] Option 2: Web application (when "frontend" + "backend" detected)
backend/
├── src/
│   ├── models/
│   ├── services/
│   └── api/
└── tests/

frontend/
├── src/
│   ├── components/
│   ├── pages/
│   └── services/
└── tests/

# [REMOVE IF UNUSED] Option 3: Mobile + API (when "iOS/Android" detected)
api/
└── [same as backend above]

ios/ or android/
└── [platform-specific structure: feature modules, UI flows, platform tests]
```

**Structure Decision**: [Document the selected structure and reference the real
directories captured above]

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| [e.g., 4th project] | [current need] | [why 3 projects insufficient] |
| [e.g., Repository pattern] | [specific problem] | [why direct DB access insufficient] |
