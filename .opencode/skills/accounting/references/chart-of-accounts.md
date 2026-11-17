# Chart of Accounts

Default chart for an Egyptian food-distribution / van-sales business. Adjust codes and names to the company's actual chart, but keep the same structure and rules.

## Rules

- Codes are hierarchical: `1` assets, `2` liabilities, `3` equity, `4` revenue, `5` expenses.
- Parent accounts are **not postable**. Only leaf accounts receive journal lines.
- Do not rename or reuse an account code after it has posted entries.
- Deactivate an account instead of deleting it.
- Keep separate accounts for cash, bank, receivables, payables, inventory, VAT input, and VAT output.

## 1. Assets

| Code | Arabic | English | Normal balance |
|---|---|---|---|
| 1 | الأصول | Assets | Debit |
| 11 | الأصول المتداولة | Current assets | Debit |
| 1101 | النقدية - الخزنة الرئيسية | Cash on hand - main treasury | Debit |
| 1102 | النقدية بالبنك | Cash at bank | Debit |
| 1103 | العملاء (مدينون) | Accounts receivable - customers | Debit |
| 1104 | المخزون - المخزن الرئيسي | Inventory - main warehouse | Debit |
| 1105 | المخزون - مخازن المناديب | Inventory - rep warehouses | Debit |
| 1106 | ضريبة القيمة المضافة - مدخلات | VAT input (recoverable) | Debit |
| 1107 | مصروفات مدفوعة مقدمًا | Prepaid expenses | Debit |
| 1108 | دفعات مقدمة للموردين | Advances to suppliers | Debit |
| 1109 | النقدية - خزائن المناديب | Cash - rep treasuries | Debit |
| 12 | الأصول غير المتداولة | Non-current assets | Debit |
| 1201 | سيارات ووسائل نقل | Vehicles | Debit |
| 1202 | أجهزة ومعدات | Equipment and furniture | Debit |
| 1203 | مجمع إهلاك السيارات | Accumulated depreciation - vehicles | Credit |
| 1204 | مجمع إهلاك المعدات | Accumulated depreciation - equipment | Credit |

## 2. Liabilities

| Code | Arabic | English | Normal balance |
|---|---|---|---|
| 2 | الالتزامات | Liabilities | Credit |
| 21 | الالتزامات المتداولة | Current liabilities | Credit |
| 2101 | الموردون (دائنون) | Accounts payable - suppliers | Credit |
| 2102 | ضريبة القيمة المضافة - مخرجات | VAT output (payable) | Credit |
| 2103 | مصروفات مستحقة | Accrued expenses | Credit |
| 2104 | دفعات مقدمة من العملاء | Customer advances | Credit |
| 2105 | مستحقات المناديب (عمولات/مصروفات) | Due to reps (commissions/expenses) | Credit |
| 2106 | رواتب مستحقة | Salaries payable | Credit |
| 22 | الالتزامات غير المتداولة | Non-current liabilities | Credit |
| 2201 | قروض طويلة الأجل | Long-term loans | Credit |

## 3. Equity

| Code | Arabic | English | Normal balance |
|---|---|---|---|
| 3 | حقوق الملكية | Equity | Credit |
| 3101 | رأس المال | Capital | Credit |
| 3102 | الأرباح المحتجزة | Retained earnings | Credit |
| 3103 | أرباح العام الحالي | Current year profit | Credit |
| 3104 | مسحوبات المالك | Owner drawings | Debit |

## 4. Revenue

| Code | Arabic | English | Normal balance |
|---|---|---|---|
| 4 | الإيرادات | Revenue | Credit |
| 4101 | إيرادات المبيعات | Sales revenue | Credit |
| 4102 | مردودات المبيعات | Sales returns | Debit |
| 4110 | خصومات المبيعات | Sales discounts | Debit |
| 4103 | خصومات المبيعات | Sales discounts | Debit |
| 4104 | إيرادات أخرى | Other income | Credit |

## 5. Expenses

| Code | Arabic | English | Normal balance |
|---|---|---|---|
| 5 | المصروفات | Expenses | Debit |
| 5101 | تكلفة المبيعات | Cost of goods sold | Debit |
| 5102 | المشتريات | Purchases (periodic only) | Debit |
| 5103 | مردودات المشتريات | Purchase returns | Credit |
| 5104 | خصومات المشتريات | Purchase discounts | Credit |
| 5105 | الرواتب والأجور | Salaries and wages | Debit |
| 5106 | الإيجارات | Rent | Debit |
| 5107 | الكهرباء والمياه | Utilities | Debit |
| 5108 | النقل والتوزيع | Transportation and distribution | Debit |
| 5109 | الإهلاك | Depreciation expense | Debit |
| 5110 | فروق ونقص المخزون | Inventory loss and damage | Debit |
| 5111 | ديون معدومة | Bad debt expense | Debit |
| 5112 | مصاريف بنكية | Bank charges | Debit |
| 5113 | أتعاب مهنية | Professional fees | Debit |
| 5114 | مصروفات أخرى | Other expenses | Debit |

## Van-sales mapping

| System concept | Account |
|---|---|
| Main warehouse stock | 1104 Inventory - main warehouse |
| Rep warehouse stock | 1105 Inventory - rep warehouses |
| Customer balances | 1103 Accounts receivable |
| Supplier balances | 2101 Accounts payable |
| Sales invoices | 4101 Sales revenue |
| Promotion / invoice discounts | 4110 Sales discounts |
| Invoice cost | 5101 Cost of goods sold |
| Main treasury cash | 1101 Cash on hand - main treasury |
| Rep treasury cash | 1109 Cash - rep treasuries |
| Bank transfers | 1102 Cash at bank |
| Rep cash remittance | 1101 against 1109 (internal cash transfer) |
| VAT on sales | 2102 VAT output |
| VAT on purchases | 1106 VAT input |
| Stock shortage/damage | 5110 Inventory loss and damage |
| Rep commissions/expenses payable | 2105 Due to reps |

Warehouse and treasury subledgers:

- Each warehouse has a stock subledger; `1104 + 1105` is the aggregate control.
- Each treasury has a cash subledger; `1101 + 1109` is the aggregate control.
- A rep warehouse balance must equal its `warehouse_current_stock` valuation.
- A rep treasury balance must equal its `treasuries.balance` and `treasury_transactions` history.

## Mapping checklist

- Every source document must map to at least two leaf accounts.
- A customer/supplier subledger balance must equal the related control account.
- Inventory control (1104 + 1105) must equal the stock valuation report.
- VAT input/output control must equal the tax report.
- Cash and bank control must equal the cash/bank books.
