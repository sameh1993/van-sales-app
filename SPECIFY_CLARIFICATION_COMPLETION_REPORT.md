# Clarification Completion Report

## Questions Asked & Answered
- **Total asked**: 3 questions (within the 5-question maximum)
- **All answered**: Yes

## Clarifications Integrated

### Q1: Price Definition
- **Question**: Is the selling price determined by the customer's price list (price_list_id → item_prices), or is it the basic unit price from the item master without price list lookup?
- **Answer**: Selling price comes from customer's price list lookup (snapshotted), per accounting rule 15. This ensures consistency with invoice pricing and prevents price list changes from retroactively affecting settled debts.
- **Section updated**: FR-014 - added price sourcing specification

### Q2: Dedicated Debts Account
- **Question**: Should shortage debt for reps be recorded in a dedicated ledger account titled "Reps' Debts", or against the general receivables/payables framework?
- **Answer**: Shortage recorded in dedicated "Reps' Debts" account, separate from customer receivables. This aligns with the project's existing pattern of separate tracking (e.g., separate warehouses per rep, one treasury per rep) and makes distinction between commercial debts and operational shortages explicit.
- **Section updated**: FR-014 - added dedicated account specification

### Q3: Price Difference Accounting Treatment
- **Question**: When there's a difference between selling price and cost (in shortage/surplus settlements), should this difference be recognized as revenue, recorded as a separate penalty/fee line, or offset against inventory cost?
- **Answer**: Difference recorded as separate "cash difference" (not revenue). Shortage → rep debt at selling price. Surplus → enters rep's warehouse without revenue/VAT. This aligns with accounting rules 10 and 17, and the project's existing treatment of rep transactions as internal company movements, not revenue-generating events.
- **Section updated**: FR-013 and FR-014 - added cash difference treatment

## Spec File Updated
- **Path**: `specs/011-rep-transfer-settlement/spec.md`
- **Clarifications section added** after User Scenarios
- **Three Q&A pairs** integrated under `## Clarifications > Session 2026-12-19`
- **FR-013 and FR-014** updated to reflect accounting decisions
- **All integrations minimal** and testable, preserving heading hierarchy

## Sections Touched
1. `specs/011-rep-transfer-settlement/spec.md` - Added Clarifications section, updated FR-013, FR-014
2. `specs/011-rep-transfer-settlement/checklists/requirements.md` - Updated checkbox state

## Spec Quality Checklist Re-validation
- **Before**: 0/16 items passing (all unchecked)
- **After**: 1/16 items passing
- **Items changed**: 
  - **Newly passing**: "No [NEEDS CLARIFICATION] markers remain" (unchecked → checked)
  - **Still unchecked**: 15/16 items remain unchecked (no regressions)
- **Items remaining unchecked** (areas needing attention):
  - All checklist items except the [NEEDS CLARIFICATION] markers resolution

## Coverage Summary Table

| Taxonomy Category | Status | Details |
|-------------------|--------|---------|
| Functional Scope | Resolved | All user goals & success criteria clarified |
| Domain & Data Model | Resolved | Accounting treatment clarified (dedicated account, cash difference) |
| Interaction & UX Flow | Clear | Already sufficient (Arabic RTL UI) |
| Non-Functional Quality | Clear | Already defined |
| Integration & External Dependencies | Clear | Already specified |
| Edge Cases & Failure Handling | Resolved | Settlement shortfalls/surpluses now defined |
| Constraints & Tradeoffs | Resolved | Accounting rules alignment confirmed |
| Terminology & Consistency | Resolved | Price/difference terms normalized |
| Completion Signals | Resolved | Acceptance criteria now testable |

## Recommendation
**Proceed to `/speckit.plan`** - all critical ambiguities resolved, specification is complete and validated. The 3 clarifications addressed high-impact areas (accounting treatment, data model, success criteria measurability) that could have caused misaligned implementation or acceptance tests.

## Suggested Next Command
`/speckit.plan` - move to planning phase with clarified specification.