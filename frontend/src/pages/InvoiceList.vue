<template>
  <div>
    <div class="row items-center justify-between q-mb-md q-gutter-sm">
      <div>
        <div class="text-h5 text-weight-bold">{{ activeTab === 'invoices' ? 'فواتيري' : 'مديونية العملاء' }}</div>
        <div v-if="activeTab === 'invoices'" class="text-caption text-grey-7">
          فواتيرك ليوم <span class="num text-weight-bold">{{ activeDate }}</span>
        </div>
        <div v-else class="text-caption text-grey-7">الأرصدة المستحقة من دفتر الأستاذ</div>
      </div>

      <q-btn
        v-if="activeTab === 'invoices' && auth.canCreateInvoice"
        color="primary"
        icon="add_location_alt"
        no-caps
        class="text-weight-bold"
        label="ابدأ زيارة"
        :to="{ name: 'visits', query: { new: '1' } }"
      />
    </div>

    <q-tabs v-model="activeTab" dense align="right" active-color="primary" indicator-color="primary" class="q-mb-md">
      <q-tab name="invoices" icon="receipt_long" label="الفواتير" />
      <q-tab name="debts" icon="account_balance_wallet" label="المديونية" />
    </q-tabs>

    <template v-if="activeTab === 'invoices'">
      <q-card flat bordered class="q-mb-md">
        <q-card-section>
          <div class="row q-col-gutter-md items-end">
            <div class="col-6 col-md-3">
              <q-input v-model="selectedDate" type="date" label="تاريخ الفواتير" outlined dense stack-label />
            </div>
            <div class="col-6 col-md-4">
              <q-input v-model="customerSearch" label="اسم العميل" outlined dense clearable @keyup.enter="loadInvoices" />
            </div>
            <div class="col-12 col-md-auto">
              <q-btn color="primary" icon="search" label="بحث" no-caps :loading="loading" @click="loadInvoices" />
            </div>
          </div>
        </q-card-section>
      </q-card>

      <q-banner v-if="errorMessage" rounded class="bg-red-1 text-negative q-mb-md">
        <template #avatar><q-icon name="error" color="negative" /></template>
        {{ errorMessage }}
      </q-banner>
      <q-banner v-if="pendingQueue.length" rounded class="bg-amber-1 text-dark q-mb-md">
        <template #avatar><q-icon name="cloud_upload" color="warning" /></template>
        يوجد {{ pendingQueue.length }} فاتورة محلية: {{ pendingQueueLabel }}
        <q-btn flat dense color="primary" label="مزامنة الآن" no-caps class="q-mr-sm" @click="syncPending" />
      </q-banner>

      <q-card flat bordered>
        <div v-if="loading" class="q-pa-xl text-center"><q-spinner color="primary" size="36px" /></div>
        <div v-else-if="rows.length === 0" class="q-pa-xl text-center table-empty">لا توجد فواتير مطابقة للبحث</div>
        <q-markup-table v-else flat dense>
          <thead>
            <tr>
              <th class="text-right">رقم الفاتورة</th>
              <th class="text-right">العميل</th>
              <th>الدفع</th>
              <th>قبل الخصم</th>
              <th>الخصم</th>
              <th>الصافي</th>
              <th>الحالة</th>
              <th>إيصال</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in rows" :key="row.id">
              <td class="text-right num text-weight-bold">{{ row.invoice_no }}</td>
              <td class="text-right">{{ row.customer_name }}</td>
              <td class="text-center">
                <q-badge :color="row.payment_type === 'cash' ? 'positive' : 'warning'"
                  :text-color="row.payment_type === 'cash' ? 'white' : 'dark'"
                  :label="row.payment_type === 'cash' ? 'كاش' : 'آجل'" />
              </td>
              <td class="text-center num">{{ fmtMoney(row.subtotal) }}</td>
              <td class="text-center num">{{ fmtMoney(row.discount_total) }}</td>
              <td class="text-center num text-weight-bold text-primary">{{ fmtMoney(row.grand_total) }}</td>
              <td class="text-center">
                <q-badge :color="statusMeta(row.status).color" :label="statusMeta(row.status).label" />
              </td>
              <td class="text-center">
                <q-btn flat dense round icon="receipt_long" color="primary" aria-label="عرض الإيصال"
                  :to="{ name: 'invoice-receipt', params: { id: row.id } }" />
              </td>
            </tr>
          </tbody>
        </q-markup-table>
      </q-card>
    </template>

    <template v-else>
      <q-banner v-if="debtError" rounded class="bg-red-1 text-negative q-mb-md">{{ debtError }}</q-banner>
      <q-card flat bordered class="q-mb-md">
        <q-card-section class="row items-center justify-between q-gutter-md">
          <div>
            <div class="text-caption text-grey-7">إجمالي المديونية المستحقة</div>
            <div class="text-h5 text-weight-bold text-primary num">{{ fmtMoney(totalDebt) }} ج.م</div>
          </div>
          <q-input v-model="debtSearch" outlined dense clearable label="بحث باسم العميل" class="col-12 col-sm-5"
            @keyup.enter="searchDebts" />
          <q-btn color="primary" outline icon="search" label="بحث" no-caps :loading="debtLoading" @click="searchDebts" />
        </q-card-section>
      </q-card>
      <q-card flat bordered>
        <div v-if="debtLoading" class="q-pa-xl text-center"><q-spinner color="primary" size="36px" /></div>
        <div v-else-if="debts.length === 0" class="q-pa-xl text-center table-empty">لا توجد مديونيات مستحقة لعملائك</div>
        <q-list v-else separator>
          <q-item v-for="customer in debts" :key="customer.id" class="q-py-md">
            <q-item-section avatar><q-avatar color="blue-1" text-color="primary" icon="person" /></q-item-section>
            <q-item-section>
              <q-item-label class="text-weight-bold">{{ customer.name }}</q-item-label>
              <q-item-label v-if="customer.phone" caption>{{ customer.phone }}</q-item-label>
            </q-item-section>
            <q-item-section side>
              <div class="text-weight-bold text-negative num">{{ fmtMoney(customer.balance) }} ج.م</div>
            </q-item-section>
          </q-item>
        </q-list>
        <q-card-actions v-if="debtTotal > debtPageSize" align="between">
          <q-btn flat icon="chevron_right" label="السابق" no-caps :disable="debtPage <= 1 || debtLoading" @click="changeDebtPage(-1)" />
          <span class="text-caption">صفحة {{ debtPage }} من {{ debtPageCount }}</span>
          <q-btn flat icon-right="chevron_left" label="التالي" no-caps :disable="debtPage >= debtPageCount || debtLoading" @click="changeDebtPage(1)" />
        </q-card-actions>
      </q-card>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import http, { apiError } from '@/api/http';
import { useAuthStore } from '@/stores/auth';
import { listQueue, syncQueue } from '@/api/offlineStore';

const auth = useAuthStore();
const activeTab = ref('invoices');

function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

const selectedDate = ref(today());
const activeDate = ref(selectedDate.value);
const rows = ref([]);
const loading = ref(true);
const errorMessage = ref('');
const customerSearch = ref('');
const debts = ref([]);
const debtSearch = ref('');
const debtLoading = ref(false);
const debtError = ref('');
const debtPage = ref(1);
const debtPageSize = 50;
const debtTotal = ref(0);
const totalDebt = ref('0.0000');
const debtPageCount = computed(() => Math.max(1, Math.ceil(debtTotal.value / debtPageSize)));
const pendingQueue = ref([]);
const pendingQueueLabel = computed(() => {
  const review = pendingQueue.value.filter((item) => item.status === 'review' || item.status === 'needs_review').length;
  const failed = pendingQueue.value.filter((item) => item.status === 'failed').length;
  const pending = pendingQueue.value.filter((item) => item.status === 'pending').length;
  const parts = [];
  if (pending) parts.push(`${pending} في الانتظار`);
  if (failed) parts.push(`${failed} فشلت`);
  if (review) parts.push(`${review} تحتاج مراجعة`);
  return parts.length ? parts.join(' ، ') : 'في انتظار المزامنة';
});

const STATUS_META = {
  draft: { label: 'مسودة', color: 'orange' },
  active: { label: 'مرحّلة', color: 'teal' },
  cancelled: { label: 'ملغاة', color: 'grey' },
  pending: { label: 'في الانتظار', color: 'amber' },
  synced: { label: 'متزامنة', color: 'positive' },
  failed: { label: 'فشلت', color: 'negative' },
  needs_review: { label: 'تحتاج مراجعة', color: 'warning' },
  review: { label: 'تحتاج مراجعة', color: 'warning' },
};

function statusMeta(status) {
  return STATUS_META[status] || { label: status || 'غير معروف', color: 'grey' };
}

function fmtMoney(value) {
  const raw = String(value ?? '0').trim();
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return '0.00';
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [whole, fraction = ''] = unsigned.split('.');
  let minor = BigInt(whole) * 100n + BigInt((fraction + '00').slice(0, 2));
  if (Number(fraction[2] || '0') >= 5) minor += 1n;
  const majorText = (minor / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${negative && minor > 0n ? '-' : ''}${majorText}.${String(minor % 100n).padStart(2, '0')}`;
}

async function loadInvoices() {
  loading.value = true;
  errorMessage.value = '';
  try {
    const params = {
      ...(selectedDate.value ? { date: selectedDate.value } : {}),
      ...(customerSearch.value?.trim() ? { customer: customerSearch.value.trim() } : {}),
    };
    const { data } = await http.get('/invoices', { params });
    activeDate.value = data.date || selectedDate.value;
    rows.value = data.rows || [];
  } catch (err) {
    rows.value = [];
    errorMessage.value = apiError(err, 'تعذر تحميل قائمة الفواتير');
  } finally {
    loading.value = false;
  }
}

async function loadDebts() {
  debtLoading.value = true;
  debtError.value = '';
  try {
    const { data } = await http.get('/customer-debts', {
      params: { page: debtPage.value, pageSize: debtPageSize, search: debtSearch.value.trim() },
    });
    debts.value = data.rows || [];
    debtTotal.value = Number(data.total || 0);
    totalDebt.value = data.totalBalance || '0.0000';
  } catch (err) {
    debts.value = [];
    debtError.value = apiError(err, 'تعذر تحميل مديونية العملاء');
  } finally {
    debtLoading.value = false;
  }
}

function searchDebts() {
  debtPage.value = 1;
  loadDebts();
}

function changeDebtPage(delta) {
  debtPage.value += delta;
  loadDebts();
}

async function syncPending() {
  await syncQueue(http);
  pendingQueue.value = (await listQueue()).filter((item) => item.status !== 'synced');
}

async function retryItem(item) {
  await syncQueue(http);
  pendingQueue.value = (await listQueue()).filter((i) => i.status !== 'synced');
}

watch(activeTab, (tab) => {
  if (tab === 'debts') loadDebts();
});

onMounted(() => {
  loadInvoices();
  listQueue().then((items) => { pendingQueue.value = items.filter((item) => item.status !== 'synced'); }).catch(() => {});
});
</script>
