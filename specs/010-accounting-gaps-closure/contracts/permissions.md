# Contracts: Permissions (RBAC)

كل الأكواد تُضاف idempotently عبر migration (INSERT IGNORE/ON DUPLICATE) وتُربط للأدوار عبر شاشة الأدوار/بيانات seed إدارية. لا فحص role name.

## New permission codes

| Code | Description | Used by |
|---|---|---|
| `opening_balance.manage` | إنشاء/اعتماد الأرصدة الافتتاحية | opening balances |
| `cash_receipt.view` | عرض سندات القبض/الإيرادات الأخرى | cash receipts |
| `cash_receipt.create` | إنشاء/إلغاء سند قبض | cash receipts |
| `cash_expense.view` | عرض سندات الصرف/المصروفات | expenses |
| `cash_expense.create` | إنشاء/إلغاء سند صرف/مصروف | expenses |
| `supplier_payment.view` | عرض طلبات/سداد الموردين | supplier payments |
| `supplier_payment.request` | إنشاء طلب سداد مورد | supplier payments |
| `supplier_payment.approve` | اعتماد/رفض طلب سداد (مع حد مبلغ) | supplier payments |
| `supplier_payment.execute` | تنفيذ سداد مورد معتمد | supplier payments |
| `treasury_transfer.view` | عرض تحويلات الخزائن | treasury transfers |
| `treasury_transfer.request` | إنشاء طلب تحويل | treasury transfers |
| `treasury_transfer.confirm` | تأكيد/رفض تحويل وارد | treasury transfers |
| `treasury.close` | إقفال يومي/اعتماد إقفال خزنة | treasury closings |
| `manual_journal.view` | عرض القيود اليدوية | manual journals |
| `manual_journal.create` | إنشاء/عكس قيد يدوي | manual journals |
| `accounts.manage` | إدارة دليل الحسابات | accounts |
| `period.view` | عرض الفترات المحاسبية | periods |
| `period.close` | إقفال فترة | periods |
| `period.reopen` | إعادة فتح فترة مقفلة | periods |
| `customer.statement.view` | كشف حساب عميل | reports/statements |
| `supplier.statement.view` | كشف حساب مورد | reports/statements |
| `rep.statement.view` | كشف حساب مندوب/عهدة | reports/statements |
| `aging.view` | تقرير أعمار ديون العملاء | reports |

## Scope rules
- `customer.statement.view` / `aging.view`: scope `all|team|own` يقيّد العملاء حسب `customers.default_rep_id`/rep scope (نفس نمط sales/customer scopes).
- `rep.statement.view`: scope `all|team|own` على reps.
- `treasury.close` / `treasury_transfer.*`: scope على treasuries المسموح بها (owner rep treasury أو main حسب الدور).
- عمليات الاعتماد/التنفيذ الحساسة تُسجّل في `audit_log`.

## Enforcement points
- Route middleware: `can('...')`.
- Controller: verifies ownership/scope and business preconditions.
- Model query: applies rep/customer/treasury scope filters when scope != all.
