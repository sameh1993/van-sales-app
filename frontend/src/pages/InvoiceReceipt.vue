<template>
  <div class="q-pa-md">
    <div class="row items-center justify-between q-mb-md">
      <div>
        <q-btn
          flat
          dense
          icon="arrow_back"
          label="العودة للفواتير"
          no-caps
          :to="{ name: 'invoices' }"
        />
        <div class="text-h6 text-weight-bold">إيصال الفاتورة</div>
      </div>
      <div class="text-caption text-grey-7">
        {{ invoiceDate }} — حالة المزامنة: <strong>{{ statusLabel }}</strong>
      </div>
    </div>

    <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md">
      <template #avatar><q-icon name="error" color="negative" /></template>
      {{ error }}
    </q-banner>

    <q-card flat bordered class="q-mb-md">
      <q-card-section>
        <div class="row items-center justify-between">
          <div>
            <div class="text-subtitle1 text-weight-bold">{{ customerName }}</div>
            <div class="text-caption text-grey-7">
              <span v-if="invoice?.invoice_no">رقم الفاتورة: <b class="num">{{ invoice.invoice_no }}</b> · </span>
              العميل رقم {{ customerId }} · نوع الدفع: {{ paymentTypeLabel }}
            </div>
          </div>
          <div class="text-right">
            <div class="text-h6 text-weight-bold num">{{ grandTotal }} ج.م</div>
            <div class="text-caption text-grey-7">الإجمالي المستحق</div>
          </div>
        </div>
      </q-card-section>

      <q-separator />

      <q-card-section class="q-pa-none">
        <table class="full-width receipt-table">
          <thead>
            <tr>
              <th class="text-right">الصنف</th>
              <th class="text-center">الكمية</th>
              <th class="text-center">السعر</th>
              <th class="text-center">المجموع</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="(line, idx) in lines" :key="idx">
              <td class="text-right">{{ line.name }}{{ line.is_bonus ? ' (مجاني)' : '' }}</td>
              <td class="text-center">{{ line.qty }}</td>
              <td class="text-center">{{ line.unit_price }}</td>
              <td class="text-center text-weight-bold">{{ line.line_total }}</td>
            </tr>
          </tbody>
        </table>
      </q-card-section>

      <q-card-section class="bg-grey-1">
        <div class="row q-col-gutter-sm text-body2">
          <div class="col-6 col-md-3">الإجمالي قبل الخصم:</div>
          <div class="col-6 col-md-3 text-center num">{{ subtotal }}</div>
          <div class="col-6 col-md-3">الخصم:</div>
          <div class="col-6 col-md-3 text-center num text-negative">{{ discountTotal }}</div>
          <div class="col-6 col-md-3">الضريبة:</div>
          <div class="col-6 col-md-3 text-center num">{{ taxTotal }}</div>
          <div class="col-6 col-md-3">الصافي المستحق:</div>
          <div class="col-6 col-md-3 text-center num text-weight-bold text-primary">{{ grandTotal }}</div>
        </div>
      </q-card-section>
    </q-card>

    <q-banner
      v-if="status === 'pending'"
      rounded
      class="bg-amber-1 text-dark q-mt-md"
    >
      <template #avatar><q-icon name="hourglass_empty" color="warning" /></template>
      الفاتورة محفوظة محليًا — ستتم مزامنتها عند عودة الشبكة.
    </q-banner>

    <q-banner
      v-if="status === 'needs_review'"
      rounded
      class="bg-orange-1 text-dark q-mt-md"
    >
      <template #avatar><q-icon name="error_outline" color="warning" /></template>
      الفاتورة تحتاج مراجعة يدوية قبل الاعتماد.
    </q-banner>

    <q-banner
      v-if="status === 'failed'"
      rounded
      class="bg-red-1 text-negative q-mt-md"
    >
      <template #avatar><q-icon name="error" color="negative" /></template>
      فشل مزامنة الفاتورة. يمكن إعادة المحاولة من قائمة الفواتير.
    </q-banner>

    <div class="q-mt-md">
      <q-btn
        v-if="status === 'failed'"
        color="primary"
        label="إعادة محاولة المزامنة"
        no-caps
        @click="retrySync"
      />
      <q-btn
        flat
        color="dark"
        label="طباعة على الشاشة"
        no-caps
        @click="printReceipt"
      />
    </div>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import http, { apiError } from '@/api/http';
import { listQueue } from '@/api/offlineStore';

const route = useRoute();
const router = useRouter();

const invoice = ref(null);
const lines = ref([]);
const status = ref('pending');
const error = ref('');

const customerName = computed(() => invoice.value?.customer_name || '—');
const customerId = computed(() => invoice.value?.customer_id || '—');
const paymentTypeLabel = computed(() => (invoice.value?.payment_type === 'cash' ? 'كاش' : 'آجل'));
const invoiceDate = computed(() => invoice.value?.invoice_date || new Date().toISOString().slice(0, 10));
const subtotal = computed(() => invoice.value?.subtotal || '0.00');
const discountTotal = computed(() => invoice.value?.discount_total || '0.00');
const taxTotal = computed(() => invoice.value?.tax_total || '0.00');
const grandTotal = computed(() => invoice.value?.grand_total || '0.00');

const statusLabel = computed(() => {
  const labels = {
    pending: 'في الانتظار',
    synced: 'متزامنة',
    failed: 'فشلت',
    needs_review: 'تحتاج مراجعة'
  };
  return labels[status.value] || status.value;
});

async function loadInvoice() {
  error.value = '';
  try {
    const { data } = await http.get(`/invoices/${route.params.id}/receipt`);
    invoice.value = data.invoice;
    lines.value = (data.invoice.items || []).map((line) => ({
      name: line.name,
      qty: line.qty,
      unit_price: line.unit_price,
      line_total: line.line_total,
      is_bonus: line.is_bonus,
    }));
    status.value = 'synced';
  } catch (err) {
    // إذا لم توجد على السيرفر، ابحث في الطابور المحلي
    try {
      const queue = await listQueue();
      const local = queue.find((item) => item.client_uuid === route.params.id);
      if (local) {
        invoice.value = {
          customer_name: local.payload.customer_name || '—',
          customer_id: local.payload.customer_id,
          payment_type: local.payload.payment_type,
          items: local.payload.items || [],
          subtotal: local.payload.subtotal || '0.00',
          discount_total: local.payload.discount_total || '0.00',
          tax_total: local.payload.tax_total || '0.00',
          grand_total: local.payload.grand_total || '0.00'
        };
        lines.value = (local.payload.items || []).map((it) => ({
          name: it.name || 'صنف',
          qty: it.qty,
          unit_price: it.unit_price || '0.00',
          line_total: it.line_total || '0.00',
          is_bonus: it.is_bonus || 0
        }));
        status.value = local.status || 'pending';
      } else {
        error.value = apiError(err, 'تعذر تحميل بيانات الإيصال');
      }
    } catch (e) {
      error.value = 'تعذر تحميل بيانات الإيصال';
    }
  }
}

function printReceipt() {
  window.print();
}

async function retrySync() {
  try {
    await router.push({ name: 'invoices' });
  } catch (e) {
    error.value = 'تعذر إعادة المحاولة';
  }
}

onMounted(() => {
  loadInvoice();
});
</script>

<style scoped>
.receipt-table {
  width: 100%;
  border-collapse: collapse;
}
.receipt-table th,
.receipt-table td {
  padding: 8px 10px;
  border-bottom: 1px solid #eef1f1;
  font-size: 13.5px;
}
.receipt-table th {
  background: #eef4f3;
  color: #2f5c58;
  font-weight: 700;
  text-align: right;
}
</style>
