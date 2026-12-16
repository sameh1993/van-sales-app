const http = require('http');

const user = {
  id: 12,
  name: 'أحمد محمود السيد',
  role: 'rep',
  repId: 5,
  permissions: [
    'invoice.create', 'customer_debt.view', 'visit.create', 'visit.schedule',
    'treasury.view', 'rep_stocktake.submit', 'cash_transfer.request', 'forecast.propose',
  ],
  visitScheduleScopes: [],
};

const summary = {
  warehouseId: 7,
  treasuryId: 3,
  stockItemCount: 14,
  stockItems: [
    { id: 1, name: 'زيت عافية 1 لتر', unit: 'زجاجة', qty: '120.0000', unitPrice: '42.5000' },
    { id: 2, name: 'أرز مصري فاخر 1 كجم', unit: 'كيس', qty: '85.0000', unitPrice: '28.0000' },
    { id: 3, name: 'سكر ناعم 1 كجم', unit: 'كيس', qty: '64.0000', unitPrice: '19.7500' },
    { id: 4, name: 'شاي العروسة 100 فتلة', unit: 'علبة', qty: '40.0000', unitPrice: '35.0000' },
    { id: 5, name: 'مكرونة إيطالية 400 جم', unit: 'كيس', qty: '36.0000', unitPrice: '12.0000' },
    { id: 6, name: 'صلصة طماطم 320 جم', unit: 'علبة', qty: '30.0000', unitPrice: '9.5000' },
    { id: 7, name: 'لبن جهينة 1 لتر', unit: 'كرتونة', qty: '24.0000', unitPrice: '32.0000' },
    { id: 8, name: 'دقيق فاخر 1 كجم', unit: 'كيس', qty: '18.0000', unitPrice: '16.2500' },
  ],
  treasuryBalance: '12450.7500',
  treasuryCashBalance: '12450.7500',
  todayNetSales: '6840.5000',
  todayInvoiceCount: 7,
  target: {
    rows: [{ target_type: 'value', target_value: '50000', achieved: '31250', percentage: '62.50' }],
    totals: { value: { target: '50000.0000', achieved: '31250.0000', percentage: '62.50' }, quantity: { target: '0', achieved: '0', percentage: '0.00' } },
  },
};

const reply = (res, body) => {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
};

http.createServer((req, res) => {
  if (req.url.startsWith('/api/me')) return reply(res, { user });
  if (req.url.startsWith('/api/home')) return reply(res, { summary });
  if (req.url.startsWith('/api/csrf')) return reply(res, { csrfToken: 'mock' });
  return reply(res, { ok: true });
}).listen(3001, () => console.log('mock api on 3001'));
