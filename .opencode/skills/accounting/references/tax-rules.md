# Tax Rules

> Default assumptions: Egypt, EGP, standard VAT. Tax law changes and item-level exemptions vary. Verify the current rules with a local accountant before production use.

## 1. Configuration, not hardcoding

Store tax rates in the database, not in source code:

```text
tax_rates
  id, name, rate, effective_from, effective_to, account_id, is_active

item_tax_profiles
  item_id, tax_rate_id, is_exempt, exemption_reason, effective_from, effective_to
```

Why:

- Rates change.
- Some items are exempt or subject to a different treatment.
- Historical invoices must keep the rate that applied on their date.
- The same item may change treatment over time.

Never write `0.14` in a route or view. Read the applicable rate for the item and invoice date.

## 2. VAT calculation

```text
tax = net * rate
gross = net + tax

net = gross / (1 + rate)   // when the price is tax-inclusive
tax = gross - net
```

- Egypt standard VAT rate is commonly 14%, but do not apply it blindly to every item.
- Some basic food commodities and other goods/services may be exempt or outside the standard rate. Model this per item.
- Exempt does **not** mean "not reported"; it may still need to appear in the tax return as exempt sales.
- Keep `net`, `tax`, and `gross` stored separately on the invoice/line.
- Do not calculate VAT from a rounded total and then split it; calculate per line, then reconcile the invoice total.

## 3. Accounting treatment

| Event | Debit | Credit |
|---|---|---|
| Sale with VAT | AR / cash / rep treasury (gross) | Sales (net) + VAT output (tax) |
| Sales return | Sales returns (net) + VAT output (tax) | AR / cash / rep treasury (gross) |
| Purchase with VAT | Inventory (net) + VAT input (tax) | AP / cash (gross) |
| Purchase return | AP / cash (gross) | Inventory (net) + VAT input (tax) |
| VAT payment | VAT output (tax) | VAT input + bank (net payable) |

Rules:

- Never net VAT input against VAT output inside a journal line.
- Only recoverable input VAT goes to `1106 VAT input`.
- Non-recoverable VAT is added to the cost/expense.
- If input VAT exceeds output VAT, the difference is a carry-forward asset or refund receivable, not a negative liability.
- Keep a tax reconciliation report that ties the VAT return to accounts 1106 and 2102.

## 4. Tax invoice requirements

A valid Egyptian tax invoice generally needs:

- Seller name, address, and tax registration number.
- Buyer name and tax registration number (for business-to-business).
- Invoice number and date.
- Item description, quantity, unit price, net amount, tax rate, tax amount, and total.
- The tax registration number and sequence rules.
- For e-invoicing: the ETA-issued UUID, QR code, and digital signature.

Store at minimum:

```text
invoices
  tax_invoice_no, tax_uuid, tax_qr_payload, tax_submitted_at,
  tax_submission_status, tax_error_message
```

Do not invent UUIDs or QR payloads. Generate them only through the official ETA integration or a certified provider.

## 5. E-invoicing (Egypt)

Implementation checklist:

- [ ] Register the company on the Egyptian Tax Authority (ETA) e-invoicing portal.
- [ ] Obtain the required credentials and signing certificates.
- [ ] Generate the invoice payload in the ETA-required format.
- [ ] Sign the document.
- [ ] Submit it and store the ETA UUID, status, and response.
- [ ] Handle rejection, retry, and cancellation through the official APIs.
- [ ] Keep an immutable audit trail of submissions and responses.
- [ ] Do not mark an invoice as tax-valid until the submission succeeds.

The accounting entry is independent of submission status, but the tax report must distinguish accepted, pending, rejected, and cancelled documents.

## 6. Withholding tax

Withholding tax is separate from VAT. It commonly applies to:

- Services
- Rent
- Commissions
- Professional fees
- Certain supplies

Rules:

- Store the rate and legal basis per supplier/service type.
- Withhold at payment time.
- Record the withheld amount as a liability until remitted to the tax authority.
- Do not reduce the expense by the withheld amount; the expense is the gross amount.

Example for a 1,000 service with 5% withholding:

| Account | Debit | Credit |
|---|---:|---:|
| 5113 Professional fees | 1,000.00 | |
| 2107 Withholding tax payable | | 50.00 |
| 1101/1102 Cash/Bank | | 950.00 |

Add a dedicated `2107 Withholding tax payable` account if withholding applies.

## 7. Tax filing and payment

- Reconcile output VAT, input VAT, credit notes, and exempt sales before filing.
- File on the required cycle (monthly or quarterly, according to the business).
- Record the payment entry only after the return is approved.
- Keep the filed return, payment receipt, and reconciliation report.
- Do not backdate a tax adjustment into a closed period; use the current open period with a clear description.

## 8. Currency and rounding

- Tax is reported in EGP.
- Convert foreign-currency invoices using the applicable official exchange rate on the invoice date, and store the rate used.
- Round tax per the tax authority's rule; document whether rounding is per line or per invoice.
- Keep enough decimal precision to reconcile the invoice total exactly.

## 9. Review checklist

- [ ] Tax rate comes from configuration, not a literal.
- [ ] The rate matches the invoice date.
- [ ] Item exemption is modeled and evidenced.
- [ ] Net, tax, and gross are stored separately.
- [ ] VAT input and output are in separate accounts.
- [ ] Returns reverse the original tax correctly.
- [ ] Tax invoice fields are complete.
- [ ] E-invoice submission status is stored.
- [ ] Tax report reconciles to the ledger.
- [ ] Withholding tax is recorded separately when applicable.

## 10. Disclaimer

This reference is implementation guidance, not legal or tax advice. Confirm rates, exemptions, e-invoicing requirements, and filing deadlines with a licensed Egyptian accountant and the current ETA regulations.
