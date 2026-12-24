<template>
  <div>
    <div class="row items-center justify-between q-mb-md q-gutter-sm">
      <div>
        <div class="text-h5 text-weight-bold">التوريد النقدي</div>
        <div class="text-caption text-grey-7">توريد كامل أو جزئي من خزنتك إلى الخزنة الرئيسية وتأكيد المحاسب</div>
      </div>
      <q-btn flat round icon="refresh" :loading="loading" aria-label="تحديث" @click="load" />
    </div>

    <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md">
      <template #avatar><q-icon name="error" color="negative" /></template>
      {{ error }}
    </q-banner>

    <div v-if="loading && !meta && !rows.length" class="q-pa-xl text-center"><q-spinner color="primary" size="40px" /></div>

    <q-card v-if="meta" flat bordered class="q-mb-md">
      <q-card-section class="row items-center justify-between q-gutter-md">
        <div>
          <div class="text-caption text-grey-7">رصيد خزنتك الحالي</div>
          <div class="text-h5 text-weight-bold num text-primary">{{ fmtMoney(meta.balance) }} ج.م</div>
        </div>
        <div class="text-caption text-grey-7 text-left">
          الخزنة الهدف<br />
          <span class="text-weight-bold text-dark">{{ meta.main_treasury_name }}</span>
        </div>
      </q-card-section>
      <q-separator />
      <q-card-section>
        <div class="row q-col-gutter-md items-end">
          <div class="col-12 col-sm-5">
            <q-input
              v-model="amount"
              type="number"
              inputmode="decimal"
              min="0.01"
              step="0.01"
              outlined
              dense
              label="المبلغ المطلوب توريده"
              class="num"
            >
              <template #append>
                <q-btn flat dense color="primary" no-caps label="كل الرصيد" @click="amount = plainMoney(meta.balance)" />
              </template>
            </q-input>
          </div>
          <div class="col-12 col-sm-7">
            <q-input v-model="notes" outlined dense label="ملاحظات (اختياري)" maxlength="255" counter />
          </div>
        </div>
        <div class="row items-center q-gutter-md q-mt-md">
          <q-btn
            color="primary"
            icon="send"
            label="تسجيل طلب التوريد"
            no-caps
            class="text-weight-bold"
            :loading="saving"
            :disable="!canSubmit"
            @click="submit"
          />
          <span class="text-caption text-grey-7">لا تتحرك النقدية إلا بعد تأكيد المحاسب.</span>
        </div>
      </q-card-section>
    </q-card>

    <q-card flat bordered>
      <q-card-section class="row items-center justify-between">
        <div class="text-subtitle1 text-weight-bold">إذون التوريد</div>
        <div class="text-caption text-grey-7">{{ pendingCount }} إذن في انتظار التأكيد</div>
      </q-card-section>
      <q-separator />
      <div v-if="rows.length === 0" class="q-pa-lg text-center text-grey-7">لا توجد إذون توريد بعد.</div>
      <q-markup-table v-else flat dense>
        <thead>
          <tr>
            <th class="text-right">الإذن</th>
            <th class="text-right">المندوب</th>
            <th>التاريخ</th>
            <th>المطلوب</th>
            <th>المستلم</th>
            <th>الفرق</th>
            <th>الحالة</th>
            <th v-if="auth.canConfirmRemittance">تأكيد المحاسب</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="row in rows" :key="row.id">
            <td class="text-right num text-weight-bold">{{ row.voucher_no }}</td>
            <td class="text-right">{{ row.rep_name }}</td>
            <td class="text-center num">{{ row.remittance_date }}</td>
            <td class="text-center num">{{ fmtMoney(row.expected_amount) }}</td>
            <td class="text-center num">{{ row.status === 'pending' ? '—' : fmtMoney(row.remitted_amount) }}</td>
            <td class="text-center num" :class="varianceClass(row)">
              {{ row.status === 'pending' ? '—' : fmtMoney(row.variance) }}
            </td>
            <td class="text-center">
              <q-badge :color="statusMeta(row.status).color" :label="statusMeta(row.status).label" />
            </td>
            <td v-if="auth.canConfirmRemittance" class="text-center">
              <div v-if="row.status === 'pending'" class="row items-center justify-center q-gutter-xs">
                <q-input
                  v-model="received[row.id]"
                  type="number"
                  inputmode="decimal"
                  min="0.01"
                  step="0.01"
                  dense
                  outlined
                  :label="`استلمت`"
                  style="max-width: 130px"
                  class="num"
                />
                <q-btn
                  dense
                  color="positive"
                  icon="check"
                  label="تأكيد"
                  no-caps
                  :loading="confirmingId === row.id"
                  :disable="Boolean(confirmingId)"
                  @click="confirm(row)"
                />
              </div>
              <span v-else class="text-caption text-grey-7">{{ row.received_name || '—' }}</span>
            </td>
          </tr>
        </tbody>
      </q-markup-table>
    </q-card>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { Notify } from 'quasar';
import http, { apiError, uuid } from '@/api/http';
import { useAuthStore } from '@/stores/auth';
import { listQueue } from '@/api/offlineStore';

const auth = useAuthStore();
const meta = ref(null);
const rows = ref([]);
const loading = ref(false);
const error = ref('');
const amount = ref('');
const notes = ref('');
const saving = ref(false);
const confirmingId = ref(null);
const received = ref({});
let clientUuid = uuid();

const pendingCount = computed(() => rows.value.filter((row) => row.status === 'pending').length);

const STATUS_META = {
  pending: { label: 'بانتظار التأكيد', color: 'orange' },
  matched: { label: 'مطابق', color: 'teal' },
  partial: { label: 'توريد جزئي', color: 'blue' },
  shortage: { label: 'عجز', color: 'negative' },
  excess: { label: 'زيادة', color: 'purple' },
};

function statusMeta(status) {
  return STATUS_META[status] || { label: status || 'غير معروف', color: 'grey' };
}

function toUnits(value) {
  const raw = String(value ?? '0').trim();
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return 0n;
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [whole, fraction = ''] = unsigned.split('.');
  const units = BigInt(whole) * 10000n + BigInt((fraction + '0000').slice(0, 4));
  return negative ? -units : units;
}

function fmtMoney(value) {
  const units = toUnits(value);
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const major = (abs / 10000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const minor = (abs % 10000n).toString().padStart(4, '0').slice(0, 2);
  return `${negative && abs > 0n ? '-' : ''}${major}.${minor}`;
}

/** قيمة صالحة لحقل رقمي (بدون فواصل آلاف) */
function plainMoney(value) {
  const units = toUnits(value);
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const major = (abs / 10000n).toString();
  const minor = (abs % 10000n).toString().padStart(4, '0').slice(0, 2);
  return `${negative && abs > 0n ? '-' : ''}${major}.${minor}`;
}

function varianceClass(row) {
  const units = toUnits(row.variance);
  if (units < 0n) return 'text-negative';
  if (units > 0n) return 'text-positive';
  return '';
}

const canSubmit = computed(() => {
  if (!meta.value) return false;
  const requested = toUnits(amount.value);
  const balance = toUnits(meta.value.balance);
  return !saving.value && requested > 0n && requested <= balance && balance > 0n;
});

function applyMeta(data) {
  meta.value = data;
  amount.value = data && data.balance ? plainMoney(data.balance) : '';
  clientUuid = uuid();
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const requests = [http.get('/cash-remittances')];
    if (auth.canRequestRemittance) requests.push(http.get('/cash-remittances/meta'));
    const [listResponse, metaResponse] = await Promise.all(requests);
    rows.value = listResponse.data.rows || [];
    rows.value.forEach((row) => {
      if (row.status === 'pending' && received.value[row.id] === undefined) {
        received.value[row.id] = plainMoney(row.expected_amount);
      }
    });
    if (metaResponse) applyMeta(metaResponse.data);
  } catch (err) {
    error.value = apiError(err, 'تعذر تحميل بيانات التوريد');
  } finally {
    loading.value = false;
  }
}

async function submit() {
  if (!canSubmit.value) return;

  // منع التوريد النقدي إذا كانت هناك عمليات محلية غير مزامنة
  try {
    const queue = await listQueue();
    const pending = queue.filter((item) => item.status === 'pending' || item.status === 'failed' || item.status === 'needs_review');
    if (pending.length > 0) {
      error.value = `لا يمكن توريد النقدية: يوجد ${pending.length} عملية محلية غير مزامنة (في الانتظار / فشلت / تحتاج مراجعة). يرجى المزامنة أولاً.`;
      Notify.create({ type: 'negative', message: error.value });
      return;
    }
  } catch (_e) {
    // إذا فشل قراءة الطابور المحلي، نكمل الإجراء (الخادم هو المصدر النهائي)
  }

  saving.value = true;
  error.value = '';
  try {
    const { data } = await http.post('/cash-remittances', {
      amount: amount.value,
      notes: notes.value.trim(),
      client_uuid: clientUuid,
    });
    Notify.create({ type: data.duplicated ? 'info' : 'positive', message: data.message });
    notes.value = '';
    await load();
  } catch (err) {
    error.value = apiError(err, 'تعذر تسجيل طلب التوريد');
    Notify.create({ type: 'negative', message: error.value });
  } finally {
    saving.value = false;
  }
}

async function confirm(row) {
  confirmingId.value = row.id;
  error.value = '';
  try {
    const { data } = await http.post(`/cash-remittances/${row.id}/confirm`, {
      received_amount: received.value[row.id],
    });
    Notify.create({ type: 'positive', message: data.message });
    await load();
  } catch (err) {
    error.value = apiError(err, 'تعذر تأكيد استلام النقدية');
    Notify.create({ type: 'negative', message: error.value });
  } finally {
    confirmingId.value = null;
  }
}

onMounted(load);
</script>
