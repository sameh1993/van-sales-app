<template>
  <div>
    <div class="row items-center justify-between q-mb-md q-gutter-sm">
      <div>
        <div class="text-h5 text-weight-bold">خزنتي</div>
        <div class="text-caption text-grey-7">رصيد النقدية وحركات الخزنة</div>
      </div>
      <q-btn flat round icon="refresh" :loading="loading" aria-label="تحديث" @click="load" />
    </div>

    <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md">
      <template #avatar><q-icon name="error" /></template>
      {{ error }}
    </q-banner>

    <div v-if="loading && !data" class="q-pa-xl text-center"><q-spinner color="primary" size="42px" /></div>

    <template v-else-if="data">
      <q-card flat bordered class="treasury-card q-mb-md">
        <q-card-section class="row items-center justify-between q-gutter-md">
          <div>
            <div class="text-caption text-grey-7">الرصيد الحالي</div>
            <div class="text-h5 text-weight-bold num text-primary">
              {{ money(data.treasury.balance) }} <small>ج.م</small>
            </div>
            <div class="text-caption text-grey-7 q-mt-xs">
              {{ data.treasury.name }} · <span class="num">{{ data.treasury.code }}</span>
            </div>
          </div>
          <q-avatar color="teal-1" text-color="primary" icon="account_balance_wallet" size="52px" />
        </q-card-section>

        <template v-if="balanceGap">
          <q-separator />
          <q-card-section class="row items-start q-gutter-sm bg-amber-1">
            <q-icon name="info" color="amber-9" class="q-mt-xs" />
            <div class="col">
              <div class="text-caption text-dark">
                الرصيد المحاسبي من القيود المرحّلة:
                <span class="text-weight-bold num">{{ money(data.ledgerBalance) }} ج.م</span>
                — يوجد فرق عن رصيد الحركة النقدية. راجع التسوية اليومية أو المحاسب.
              </div>
            </div>
            <q-btn
              v-if="auth.canAccessSettlements"
              flat
              dense
              no-caps
              color="primary"
              label="تسوية اليوم"
              :to="{ name: 'settlements' }"
            />
          </q-card-section>
        </template>
      </q-card>

      <q-card flat bordered class="q-mb-md">
        <q-card-section class="row items-center justify-between">
          <div class="text-subtitle1 text-weight-bold">حركات الخزنة</div>
          <div class="text-caption text-grey-7">{{ data.transactions.length }} حركة</div>
        </q-card-section>
        <q-separator />
        <div v-if="!data.transactions.length" class="q-pa-lg text-center text-grey-7">
          لا توجد حركات على الخزنة بعد.
        </div>
        <q-list v-else separator>
          <q-item v-for="tx in data.transactions" :key="tx.id">
            <q-item-section avatar>
              <q-avatar size="36px" :color="directionOf(tx) === 'in' ? 'green-1' : 'red-1'"
                :text-color="directionOf(tx) === 'in' ? 'positive' : 'negative'"
                :icon="directionOf(tx) === 'in' ? 'south_west' : 'north_east'" />
            </q-item-section>
            <q-item-section>
              <q-item-label class="text-weight-bold">{{ typeLabel(tx.transaction_type) }}</q-item-label>
              <q-item-label caption>
                <span class="num">{{ dateLabel(tx.transaction_date) }}</span>
                <template v-if="tx.description"> · {{ tx.description }}</template>
              </q-item-label>
              <!-- إظهار رقم الفاتورة والمديونية عند التحصيل -->
              <q-item-label v-if="tx.transaction_type === 'collection' && tx.invoice_no" caption class="text-primary text-weight-bold">
                فاتورة: {{ tx.invoice_no }}
              </q-item-label>
              <q-item-label v-if="tx.transaction_type === 'collection' && tx.customer_name" caption>
                العميل: {{ tx.customer_name }}
              </q-item-label>
              <q-item-label v-if="tx.transaction_type === 'collection' && tx.customer_balance" caption class="text-grey-7">
                مديونية العميل: {{ money(tx.customer_balance) }} ج.م
              </q-item-label>
            </q-item-section>
            <q-item-section side>
              <div class="text-weight-bold num"
                :class="directionOf(tx) === 'in' ? 'text-positive' : 'text-negative'">
                {{ directionOf(tx) === 'in' ? '+' : '−' }}{{ money(tx.amount) }}
              </div>
              <div class="text-caption text-grey-7">{{ directionOf(tx) === 'in' ? 'وارد' : 'صادر' }}</div>
            </q-item-section>
          </q-item>
        </q-list>
      </q-card>

      <q-card v-if="data.closings.length" flat bordered>
        <q-card-section class="row items-center justify-between">
          <div class="text-subtitle1 text-weight-bold">الإقفالات اليومية</div>
          <div class="text-caption text-grey-7">{{ data.closings.length }} إقفال</div>
        </q-card-section>
        <q-separator />
        <q-list separator>
          <q-item v-for="closing in data.closings" :key="closing.id">
            <q-item-section>
              <q-item-label class="text-weight-bold num">{{ dateLabel(closing.closing_date) }}</q-item-label>
              <q-item-label caption>
                افتتاحي {{ money(closing.opening_balance) }} · محصّل {{ money(closing.total_collected) }} ·
                مدفوع {{ money(closing.total_paid_out) }}
              </q-item-label>
            </q-item-section>
            <q-item-section side>
              <div class="text-weight-bold num">{{ money(closing.closing_balance) }} ج.م</div>
              <div class="text-caption text-grey-7">ختامي</div>
            </q-item-section>
          </q-item>
        </q-list>
      </q-card>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useAuthStore } from '@/stores/auth';
import http, { apiError } from '@/api/http';

const auth = useAuthStore();
const data = ref(null);
const loading = ref(false);
const error = ref('');

const TYPE_LABELS = {
  opening: 'رصيد افتتاحي',
  sale_cash: 'بيع نقدي',
  sale_return_cash: 'رد مرتجع نقدي',
  collection: 'تحصيل من عميل',
  remittance: 'توريد للخزنة الرئيسية',
  expense: 'مصروف',
  settlement_variance: 'فرق جرد نقدي',
  adjustment: 'تسوية',
};

const balanceGap = computed(() => {
  if (!data.value) return false;
  const operational = String(data.value.treasury.balance ?? '0');
  const ledger = String(data.value.ledgerBalance ?? '0');
  // تنبيه عرض فقط: فرق أكبر من نصف قرش بين رصيد الحركة والرصيد المحاسبي
  return Math.abs(Number(operational) - Number(ledger)) >= 0.005;
});

function money(value) {
  return new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    .format(Number(value || 0));
}

function dateLabel(value) {
  if (!value) return '';
  return String(value).slice(0, 10);
}

function typeLabel(type) {
  return TYPE_LABELS[type] || type || 'حركة';
}

function directionOf(tx) {
  if (!data.value) return 'in';
  return Number(tx.to_treasury_id) === Number(data.value.treasury.id) ? 'in' : 'out';
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const { data: payload } = await http.get('/treasury');
    data.value = payload;
  } catch (e) {
    error.value = apiError(e, 'تعذر تحميل بيانات الخزنة');
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
.treasury-card {
  border-radius: 14px;
}
</style>
