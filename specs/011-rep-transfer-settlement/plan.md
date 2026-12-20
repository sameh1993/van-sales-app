# Implementation Plan: Rep Transfer by Code + Notifications (011)

**Branch**: `011-rep-transfer-settlement` | **Date**: 2026-12-20 | **Spec**: specs/011-rep-transfer-settlement/spec.md

**Input**: Feature specification from `/specs/[###-feature-name]/spec.md`

**Note**: This template is filled in by the `$speckit-plan` command; its definition describes the execution workflow.

## Summary

[Extract from feature spec: primary requirement + technical approach from research]

## Technical Context

**Language/Version**: Node.js 18+, Express 4, MySQL/MariaDB via `mysql2` (existing stack)  
**Storage**: MySQL ? DECIMAL(18,4) for monetary/qty fields; no FLOAT/DOUBLE  
**Testing**: `npm test` (architecture guard) + manual route verification on alternate port; no new test framework without approval  
**Target Platform**: Back-office SSR (EJS + Bootstrap 5 RTL) and /or Vue/Quasar sales tier only where a rep-facing screen is required by scope; both share same models/services rules  
**Constraints**: SQL in models only; services zero raw SQL; transactions for multi-table writes; RBAC permission codes (existing); Arabic RTL; no new deps/files without approval.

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

- PASS I (MVC/SQL in models, services no SQL)
- PASS II (two-tier split respected; no duplicate business logic)
- PASS III (permission checks, no hardcoded roles, audit log on state changes)
- PASS VII (verify on alternate port/test DB)
- PASS VIII (Arabic RTL/mobile verification required for any new/modified screen)
- PASS Accounting rules relevant to transfers: no revenue/COGS on rep transfer; stock movement atomic in one transaction; immutable posted records; idempotency where retries possible.

## Project Structure

Use existing project structure only (no new top-level folders): `models/`, `services/`, `routes/`, `routes/api/`, `controllers/`, `views/`, `frontend/src/` (only if rep-facing Vue screen needed), `database/migrations/`, `scripts/`.

## Complexity Tracking

> **Fill ONLY if Constitution Check has violations that must be justified**

| Violation | Why Needed | Simpler Alternative Rejected Because |
|-----------|------------|-------------------------------------|
| [e.g., 4th project] | [current need] | [why 3 projects insufficient] |
| [e.g., Repository pattern] | [specific problem] | [why direct DB access insufficient] |
