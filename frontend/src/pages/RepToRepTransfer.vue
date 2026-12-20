<template>
  <div>
    <div class="row items-center justify-between q-mb-md q-gutter-sm">
      <div>
        <div class="text-h5 text-weight-bold">التحويل بين المناديب</div>
        <div class="text-caption text-grey-7">نقل أصناف من مخزن عربتك إلى مندوب آخر بكود سري</div>
      </div>
      <q-btn flat round icon="refresh" :loading="loading" aria-label="تحديث" @click="load" />
    </div>

    <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md">
      <template #avatar><q-icon name="error" color="negative" /></template>
      {{ error }}
    </q-banner>

    <q-card flat bordered class="q-mb-md">
      <q-tabs v-model="tab" align="justify" indicator-color="primary" active-color="primary">
        <q-tab name="new" icon="add" label="إنشاء تحويل" />
        <q-tab name="list" icon="list_alt" label="التحويلات" :badge="transfers.length || 0" />
      </q-tabs>
      <q-separator />

      <q-tab-panels v-model="tab" animated>
        <!-- إنشاء تحويل جديد -->
        <q-tab-panel name="new">
          <div v-if="!myRepId" class="q-pa-lg text-center text-grey-7">
            لا يمكن إنشاء تحويل من حساب غير مرتبط بمندوب.
          </div>
          <template v-else>
            <div class="row q-col-gutter-md">
              <div class="col-12 col-md-6">
                <q-select
                  v-model="toRepId"
                  outlined
                  dense
                  emit-value
                  map-options
                  label="المندوب المستلم"
                  :options="receiverOptions"
                  option-label="name"
                  option-value="id"
                  :loading="loading"
                >
                  <template #no-option><q-item><q-item-section class="text-grey">لا يوجد مناديب متاحون</q-item-section></q-item></template>
                </q-select>
              </div>
              <div class="col-12 col-md-6">
                <q-input v-model="notes" outlined dense label="ملاحظات (اختياري)" type="textarea" rows="1" />
              </div>
            </div>

            <div class="text-subtitle2 text-weight-bold q-mt-md q-mb-sm">أصناف مخزون العربية</div>
            <div v-if="!stockItems.length" class="q-pa-md text-center text-grey-7">لا يوجد رصيد مخزون حالي.</div>
            <q-list v-else separator bordered class="rounded-borders">
              <q-item v-for="item in stockItems" :key="item.item_id" class="q-py-sm">
                <q-item-section>
                  <q-item-label class="text-weight-bold">{{ item.name }}</q-item-label>
                  <q-item-label caption>SKU: {{ item.sku }} · المتاح: <span class="num">{{ fmtQty(item.qty) }}</span></q-item-label>
                </q-item-section>
                <q-item-section side style="width: 130px">
                  <q-input
                    v-model.number="selected[item.item_id]"
                    outlined
                    dense
                    type="number"
                    min="0"
                    :max="item.qty"
                    label="الكمية"
                    :rules="[v => !v || (Number(v) > 0 && Number(v) <= Number(item.qty)) || `الحد الأقصى ${item.qty}`]"
                  />
                </q-item-section>
              </q-item>
            </q-list>

            <div class="row items-center justify-between q-mt-md q-gutter-sm">
              <div class="text-caption text-grey-7">إجمالي الأصناف المختارة: <b class="num">{{ selectedCount }}</b></div>
              <q-btn
                unelevated
                color="primary"
                no-caps
                icon="send"
                label="إنشاء التحويل"
                :loading="saving"
                :disable="!toRepId || !selectedCount"
                @click="createTransfer"
              />
            </div>
          </template>
        </q-tab-panel>

        <!-- قائمة التحويلات -->
        <q-tab-panel name="list">
          <div v-if="!transfers.length" class="q-pa-lg text-center text-grey-7">لا توجد تحويلات بعد.</div>
          <q-list v-else separator>
            <q-item
              v-for="t in transfers"
              :key="t.id"
              clickable
              v-ripple
              :class="{ 'transfer-success': t.status === 'confirmed' }"
              @click="openTransfer(t.id)"
            >
              <q-item-section avatar>
                <q-icon :name="t.status === 'confirmed' ? 'check_circle' : 'swap_horiz'" :color="statusColor(t.status)" />
              </q-item-section>
              <q-item-section>
                <q-item-label class="text-weight-bold">
                  {{ t.transfer_no }}
                  <q-icon v-if="t.status === 'confirmed'" name="verified" color="positive" size="16px" class="q-ml-xs" />
                </q-item-label>
                <q-item-label caption>{{ t.from_rep_name }} ← {{ t.to_rep_name }}</q-item-label>
              </q-item-section>
              <q-item-section side>
                <q-badge :color="statusColor(t.status)">{{ statusLabel(t.status) }}</q-badge>
                <q-item-label caption class="q-mt-xs">{{ fmtDate(t.created_at) }}</q-item-label>
              </q-item-section>
            </q-item>
          </q-list>
        </q-tab-panel>
      </q-tab-panels>
    </q-card>

    <!-- تفاصيل التحويل -->
    <q-dialog v-model="showDetail" @hide="detail = null">
      <q-card style="min-width: 340px; max-width: 520px">
        <q-card-section class="row items-center justify-between">
          <div class="text-h6">{{ detail?.transfer?.transfer_no }}</div>
          <q-badge v-if="detail" :color="statusColor(detail.transfer.status)">
            {{ statusLabel(detail.transfer.status) }}
          </q-badge>
        </q-card-section>
        <q-separator />
        <q-banner v-if="detail?.transfer?.status === 'confirmed'" rounded class="bg-green-1 text-positive q-ma-md q-mb-none">
          <template #avatar><q-icon name="check_circle" color="positive" size="28px" /></template>
          <div class="text-weight-bold">تم الإتمام بنجاح</div>
          <div class="text-caption">تم نقل الأصناف إلى مخزن المندوب المستلم</div>
        </q-banner>
        <q-banner v-if="detail?.transfer?.status === 'locked'" rounded class="bg-orange-1 text-orange-9 q-ma-md q-mb-none">
          <template #avatar><q-icon name="lock" color="orange-9" size="28px" /></template>
          <div class="text-weight-bold">الإدخال مقفل مؤقتاً</div>
          <div class="text-caption">
            بعد 5 محاولات خاطئة — يمكن المحاولة خلال <b class="num">{{ lockMinutes }}</b> دقيقة، ولن يُلغى التحويل
          </div>
        </q-banner>
        <q-card-section>
          <div class="q-mb-sm">
            <div class="text-caption text-grey-7">من / إلى</div>
            <div>{{ detail?.transfer?.from_rep_name }} ← {{ detail?.transfer?.to_rep_name }}</div>
          </div>
          <div v-if="detail?.showSecretCode" class="bg-amber-1 text-dark q-pa-sm rounded-borders q-mb-md">
            الكود السري: <b class="num">{{ detail.transfer.secret_code_plain }}</b> — أرسله للمندوب المستلم
          </div>

          <div class="text-subtitle2 text-weight-bold q-mb-sm">الأصناف</div>
          <q-list dense separator bordered class="rounded-borders">
            <q-item v-for="it in detail?.transfer?.items || []" :key="it.id">
              <q-item-section>{{ it.item_name }}</q-item-section>
              <q-item-section side><span class="num">{{ fmtQty(it.qty) }}</span></q-item-section>
            </q-item>
          </q-list>

          <template v-if="detail?.canConfirm">
            <q-input v-model="secretCodeInput" outlined dense maxlength="6" label="الكود السري (6 أرقام)" class="q-mt-md" />
          </template>
          <template v-if="detail?.canReject">
            <q-input v-model="rejectReason" outlined dense label="سبب الإلغاء" class="q-mt-md" />
          </template>
        </q-card-section>
        <q-card-actions align="left" class="q-pa-md">
          <q-btn v-if="detail?.canConfirm" unelevated color="positive" no-caps label="تأكيد الاستلام" :loading="saving" @click="confirmTransfer" />
          <q-btn v-if="detail?.canReject" unelevated color="negative" no-caps label="إلغاء التحويل" :loading="saving" @click="rejectTransfer" />
          <q-btn flat no-caps color="grey-7" label="إغلاق" v-close-popup />
        </q-card-actions>
      </q-card>
    </q-dialog>

    <!-- عرض الكود مرة واحدة بعد الإنشاء -->
    <q-dialog v-model="showSecret">
      <q-card style="min-width: 320px">
        <q-card-section class="text-center">
          <q-icon name="check_circle" color="positive" size="48px" />
          <div class="text-h6 q-mt-sm">تم إنشاء التحويل</div>
          <div class="text-caption text-grey-7">أرسل هذا الكود للمندوب المستلم لتأكيد الاستلام</div>
          <div class="text-h4 text-weight-bold num q-mt-md">{{ secretCode }}</div>
        </q-card-section>
        <q-card-actions align="center" class="q-pb-md">
          <q-btn unelevated color="primary" no-caps label="تم" v-close-popup />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { Notify } from 'quasar';
import http, { apiError, uuid } from '@/api/http';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const myRepId = computed(() => Number(auth.user?.repId || 0));

const tab = ref('new');
const transfers = ref([]);
const reps = ref([]);
const stockItems = ref([]);
const toRepId = ref(null);
const notes = ref('');
const selected = ref({});
const loading = ref(false);
const saving = ref(false);
const error = ref('');

const showDetail = ref(false);
const detail = ref(null);
const secretCodeInput = ref('');
const rejectReason = ref('');

const showSecret = ref(false);
const secretCode = ref('');

const receiverOptions = computed(() => reps.value.filter((r) => Number(r.id) !== myRepId.value));

const selectedRows = computed(() =>
  stockItems.value
    .filter((it) => Number(selected.value[it.item_id]) > 0)
    .map((it) => ({ itemId: Number(it.item_id), qty: Number(selected.value[it.item_id]) }))
);
const selectedCount = computed(() => selectedRows.value.length);

const lockMinutes = computed(() => {
  const until = detail.value?.transfer?.code_locked_until;
  if (!until) return 10;
  return Math.max(1, Math.ceil((new Date(until).getTime() - Date.now()) / 60000));
});

const STATUS = {
  pending: ['في الانتظار', 'warning'],
  confirmed: ['تم الإتمام بنجاح', 'positive'],
  rejected: ['مرفوض', 'negative'],
  locked: ['مقفل مؤقتًا', 'dark'],
  expired: ['منتهي', 'grey'],
};

function statusLabel(s) { return (STATUS[s] || [s || '—', 'grey'])[0]; }
function statusColor(s) { return (STATUS[s] || [s || '—', 'grey'])[1]; }
function fmtQty(v) { return new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 }).format(Number(v || 0)); }
function fmtDate(v) {
  if (!v) return '—';
  return new Intl.DateTimeFormat('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(v));
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const requests = [http.get('/rep-transfers'), http.get('/reps')];
    if (myRepId.value) requests.push(http.get(`/reps/${myRepId.value}/stock`));
    const [listRes, repsRes, stockRes] = await Promise.all(requests);
    transfers.value = listRes.data.transfers || [];
    reps.value = repsRes.data.reps || [];
    stockItems.value = stockRes?.data?.stock || [];
    selected.value = {};
  } catch (err) {
    error.value = apiError(err, 'تعذر تحميل بيانات التحويل');
  } finally {
    loading.value = false;
  }
}

async function createTransfer() {
  saving.value = true;
  error.value = '';
  try {
    const { data } = await http.post('/rep-transfers', {
      fromRepId: myRepId.value,
      toRepId: toRepId.value,
      items: selectedRows.value,
      notes: notes.value || null,
      clientUuid: uuid(),
    });
    secretCode.value = data.transfer?.secretCode || '';
    showSecret.value = true;
    notes.value = '';
    tab.value = 'list';
    await load();
    Notify.create({ type: 'positive', message: 'تم إنشاء التحويل وحجز الكميات' });
  } catch (err) {
    error.value = apiError(err, 'تعذر إنشاء التحويل');
    Notify.create({ type: 'negative', message: error.value });
  } finally {
    saving.value = false;
  }
}

async function openTransfer(id) {
  saving.value = true;
  error.value = '';
  try {
    const { data } = await http.get(`/rep-transfers/${id}`);
    detail.value = data;
    secretCodeInput.value = '';
    rejectReason.value = '';
    showDetail.value = true;
  } catch (err) {
    error.value = apiError(err, 'تعذر تحميل تفاصيل التحويل');
    Notify.create({ type: 'negative', message: error.value });
  } finally {
    saving.value = false;
  }
}

async function confirmTransfer() {
  if (!String(secretCodeInput.value).trim()) {
    Notify.create({ type: 'warning', message: 'أدخل الكود السري' });
    return;
  }
  saving.value = true;
  try {
    const { data } = await http.post(`/rep-transfers/${detail.value.transfer.id}/confirm`, {
      secret_code: String(secretCodeInput.value).trim(),
    });
    Notify.create({ type: 'positive', message: data.message || 'تم الإتمام بنجاح' });
    showDetail.value = false;
    await load();
  } catch (err) {
    Notify.create({ type: 'negative', message: apiError(err, 'تعذر تأكيد التحويل') });
  } finally {
    saving.value = false;
  }
}

async function rejectTransfer() {
  if (!String(rejectReason.value).trim()) {
    Notify.create({ type: 'warning', message: 'سبب الإلغاء مطلوب' });
    return;
  }
  saving.value = true;
  try {
    const { data } = await http.post(`/rep-transfers/${detail.value.transfer.id}/reject`, {
      reason: rejectReason.value,
    });
    Notify.create({ type: 'positive', message: data.message || 'تم إلغاء التحويل' });
    showDetail.value = false;
    await load();
  } catch (err) {
    Notify.create({ type: 'negative', message: apiError(err, 'تعذر إلغاء التحويل') });
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>

<style scoped>
/* التحويل المكتمل يظهر بصرياً كعملية ناجحة */
.transfer-success {
  background: #e8f5e9 !important;
  border-right: 3px solid #2e7d32;
  color: #1b5e20;
}
.transfer-success .q-item__label--caption {
  color: #2e7d32;
}
</style>
