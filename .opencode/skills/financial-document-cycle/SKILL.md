---
name: financial-document-cycle
description: Explain, map, and review accounting document lifecycles and their effects on the trial balance, income statement, balance sheet, and cash flow for this van-sales project. Use when users ask how a transaction moves through documents or how it affects financial reports; use Accounting System Rules for detailed posting implementation.
---

# Financial Document Cycle

Help users understand the business event first, then trace its evidence and financial effect. Explain in clear Arabic when the user writes in Arabic; preserve English table and field names where useful.

## Project facts and boundaries

- Read `PROJECT_CONTEXT.md` first when the question depends on current project behavior. Section 1.5 is authoritative for rep warehouses and treasuries; section 1.11 is authoritative for dynamic roles and scopes. Newer sections override conflicting historical descriptions.
- This project currently has operational documents, stock ledgers, customer balances, and treasury movements. The double-entry accounting module and posted `journal_entries` / `journal_lines` are not yet implemented. Never describe operational records or balance columns as a completed general ledger.
- For accounting implementation, also follow `.opencode/skills/accounting/SKILL.md` and read only the relevant references it names. That skill governs posting invariants; this skill focuses on tracing and explaining the business/document cycle.
- Do not infer that a missing document or accounting posting exists. Mark it as planned, absent, or requiring confirmation based on the code and project context.

## Workflow

1. Identify the business event, the actor, the source document, and whether it is draft, approved, issued, posted, cancelled, or reversed. Use the project's actual status names where known.
2. Trace the document chain: predecessor → approval/fulfillment → stock or treasury movement → customer/supplier subledger effect → resulting report or reconciliation.
3. Separate operational evidence from accounting recognition. For each event, state what changes immediately, what does not change, and what must wait for a later event.
4. When explaining statement impact, map to account categories and debit/credit direction only when supported by the accounting references. Keep revenue, contra-revenue, VAT input/output, inventory, COGS, receivables, payables, and cash distinct.
5. Explain how the event appears in the reports and what control totals should reconcile. Financial statements must derive from posted journal lines once the accounting module exists; operational reports may use their operational ledgers.
6. Identify missing decisions only when they materially change the document flow, authorization, ownership, or financial result. Ask a concise question; otherwise state a reasonable assumption.

## Core explanation rules

- A document records authorization or evidence; it is not automatically a journal entry.
- Distinguish request, approval, fulfillment, receipt/confirmation, and posting. Do not treat a draft or pending document as a completed cash, stock, or ledger movement.
- Internal transfers change location or custodian, not company-wide inventory or revenue. A transfer from the main warehouse to a rep warehouse is not a sale. Cash held in a rep treasury remains company cash; remittance to the main treasury is an internal transfer.
- A sale, return, collection, supplier payment, or expense may affect different statements and subledgers. Trace each independently; do not equate invoice totals, customer balances, or treasury balances with profit.
- Explain the statements by purpose: trial balance checks ledger equality; income statement measures performance over a period; balance sheet shows position on a date; cash flow explains movement in cash. Mention the relevant reconciliation before concluding.
- Never recommend a suspense, plug, or balancing line to hide a mismatch. Find the missing, duplicated, misclassified, or incorrectly valued event.

## References

- For project-specific document stages and event tracing, read [references/document-cycle.md](references/document-cycle.md).
- For formulas, report bases, and close reconciliations, read [references/financial-statements.md](references/financial-statements.md).
- For exact journal treatment, read `.opencode/skills/accounting/references/journal-entry-rules.md` and the other relevant accounting references.
