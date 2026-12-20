<template>
  <div>
    <div class="row items-center justify-between q-mb-md q-gutter-sm">
      <div>
        <div class="text-h5 text-weight-bold">إقفال اليوم</div>
        <div class="text-caption text-grey-7">
          <template v-if="auth.canSubmitSettlement">جرد مخزن العربية ومطابقة الخزنة لإقفال اليوم</template>
          <template v-else>متابعة إقفالات المناديب</template>
          <span v-if="meta?.warehouse_name">· {{ meta.warehouse_name }}</span>
        </div>
      </div>
      <q-btn flat round icon="refresh" :loading="loading" aria-label="تحديث" @click="load" />
    </div>

    <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md">
      <template #avatar><q-icon name="error" color="negative" /></template>
      {{ error }}
    </q-banner>

    <q-banner v-if="todayClosed" rounded class="bg-green-1 text-positive q-mb-md">
      <template #avatar><q-icon name="check_circle" color="positive" size="28px" /></template>
      <div class="text-weight-bold">تم إقفال اليوم بنجاح</div>
      <div class="text-caption">
        تم تسوية المخزن والخزنة — الكميات والتوريد النقدي <span class="text-negative">مش قابل للتعديل</span>
      </div>
    </q-banner>

    <div v-if="loading && !meta && !history.length" class="q-pa-xl text-center">
      <q-spinner color="primary" size="40px" />
    </div>

    <template v-else>
      <template v-if="meta">
        <div class="row q-col-gutter-md q-mb-md">
          <div class="col-6 col-md-3">
            <q-card flat bordered><q-card-section>
              <div class="text-caption text-grey-7">الرصيد الافتتاحي</div>
              <div class="text-h6 text-weight-bold num">{{ fmtMoney(cash.openingBalance) }}</div>
            </q-card-section></q-card>
          </div>
          <div class="col-6 col-md-3">
            <q-card flat bordered><q-card-section>
              <div class="text-caption text-grey-7">المحصّل اليوم</div>
              <div class="text-h6 text-weight-bold num text-positive">{{ fmtMoney(cash.collectedToday) }}</div>
            </q-card-section></q-card>
          </div>
          <div class="col-6 col-md-3">
            <q-card flat bordered><q-card-section>
              <div class="text-caption text-grey-7">المورّد اليوم</div>
              <div class="text-h6 text-weight-bold num text-warning">{{ fmtMoney(cash.remittedToday) }}</div>
            </q-card-section></q-card>
          </div>
          <div class="col-6 col-md-3">
            <q-card flat bordered><q-card-section>
              <div class="text-caption text-grey-7">الرصيد الختامي (النظام)</div>
              <div class="text-h6 text-weight-bold num text-primary">{{ fmtMoney(cash.closingBalance) }}</div>
            </q-card-section></q-card>
          </div>
        </div>

        <q-card flat bordered class="q-mb-md">
          <q-card-section class="row items-center justify-between">
            <div>
              <div class="text-subtitle1 text-weight-bold">مخزون العربية</div>
              <div class="text-caption text-grey-7">{{ items.length }} صنف · أدخل الكمية الفعلية بعد الجرد</div>
            </div>
            <q-btn flat color="primary" no-caps icon="restart_alt" label="إرجاع للكميات المتوقعة" @click="resetItems" />
          </q-card-section>
          <q-separator />
          <div v-if="items.length === 0" class="q-pa-lg text-center text-grey-7">لا يوجد رصيد مخزون حالي.</div>
          <q-list v-else separator>
            <q-item v-for="item in items" :key="item.item_id" class="q-py-md">
              <q-item-section>
                <q-item-label class="text-weight-bold">{{ item.name }}</q-item-label>
                <q-item-label caption>
                  المتوقع: <span class="num">{{ fmtQty(item.expected_qty) }}</span>
                </q-item-label>
              </q-item-section>
              <q-item-section side style="min-width: 128px">
                <q-input
                  v-model="item.actual"
                  type="number"
                  inputmode="decimal"
                  min="0"
                  step="0.01"
                  dense
                  outlined
                  label="الفعلي"
                  class="num"
                  :disabled="todayClosed"
                  :style="{ opacity: todayClosed ? 0.5 : 1 }"
                />
              </q-item-section>
              <q-item-section side style="min-width: 76px" class="items-center">
                <q-badge :color="varianceColor(item)" class="num">
                  {{ fmtQty(varianceOf(item)) }}
                </q-badge>
              </q-item-section>
            </q-item>
          </q-list>
        </q-card>

        <q-card flat bordered class="q-mb-md">
          <q-card-section>
            <div class="text-subtitle1 text-weight-bold q-mb-sm">مطابقة الخزنة</div>
            <div class="row q-col-gutter-md items-end">
              <div class="col-12 col-sm-4">
                <q-input
                  v-model="actualCash"
                  type="number"
                  inputmode="decimal"
                  min="0"
                  step="0.01"
                  outlined
                  dense
                  label="النقدية الفعلية"
                  class="num"
                  :disabled="todayClosed"
                  :style="{ opacity: todayClosed ? 0.5 : 1 }"
                />
              </div>
              <div class="col-12 col-sm-8">
                <div class="text-caption text-grey-7">فرق الخزنة</div>
                <div class="text-h6 text-weight-bold num" :class="cashVarianceClass">{{ fmtMoney(cashVariance) }} ج.م</div>
              </div>
            </div>
            <q-input
              v-model="notes"
              outlined
              dense
              class="q-mt-md"
              label="سبب الفرق (مطلوب عند وجود أي فرق في البضاعة أو النقدية)"
              maxlength="255"
              counter
            />
          </q-card-section>
          <q-card-actions class="q-px-md q-pb-md" align="left">
            <q-btn
              color="primary"
              icon="task_alt"
              label="إقفال اليوم"
              no-caps
              class="text-weight-bold"
              :loading="saving"
              :disable="!canSubmit"
              @click="submit"
            />
            <span v-if="hasVariance && !notes.trim()" class="text-caption text-negative q-ml-md">
              اكتب سبب الفرق قبل الحفظ
            </span>
          </q-card-actions>
        </q-card>
      </template>

      <q-card flat bordered>
        <q-card-section class="row items-center justify-between">
          <div class="text-subtitle1 text-weight-bold">آخر الإقفالات</div>
          <q-btn flat color="primary" no-caps icon="list" label="تحديث" :loading="loading" @click="load" />
        </q-card-section>
        <q-separator />
        <div v-if="history.length === 0" class="q-pa-lg text-center text-grey-7">لا توجد تسويات مسجلة بعد.</div>
        <q-markup-table v-else flat dense>
          <thead>
            <tr>
              <th class="text-right">التاريخ</th>
              <th v-if="!auth.canSubmitSettlement" class="text-right">المندوب</th>
              <th v-if="!auth.canSubmitSettlement" class="text-right">المخزن</th>
              <th>رصيد النظام</th>
              <th>النقدية الفعلية</th>
              <th>الفرق</th>
              <th>الحالة</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in history" :key="row.id">
              <td class="text-right num">{{ row.settlement_date }}</td>
              <td v-if="!auth.canSubmitSettlement" class="text-right">{{ row.rep_name }}</td>
              <td v-if="!auth.canSubmitSettlement" class="text-right">{{ row.warehouse_name || '—' }}</td>
              <td class="text-center num">{{ fmtMoney(row.system_cash) }}</td>
              <td class="text-center num">{{ fmtMoney(row.counted_cash) }}</td>
              <td class="text-center num" :class="varianceClassOf(row.cash_variance)">
                {{ fmtMoney(row.cash_variance) }}
              </td>
              <td class="text-center">
                <q-badge :color="row.status === 'closed' ? 'teal' : 'orange'" :label="row.status === 'closed' ? 'مقفولة' : row.status" />
              </td>
            </tr>
          </tbody>
        </q-markup-table>
      </q-card>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { Notify } from 'quasar';
import http, { apiError, uuid } from '@/api/http';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const meta = ref(null);
const history = ref([]);
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const actualCash = ref('');
const notes = ref('');
let clientUuid = uuid();

const items = computed(() => meta.value?.items || []);
const cash = computed(() => meta.value?.cash || {});
const canWrite = computed(() => Boolean(auth.canSubmitSettlement));

const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const todayClosed = computed(() => history.value.some(
  (row) => String(row.settlement_date || '').slice(0, 10) === todayKey() && row.status === 'closed',
));

/** وحدات بأربع خانات عشرية (BigInt) — بدون أي حساب عائم للمبالغ */
function toUnits(value) {
  const raw = String(value ?? '0').trim();
  if (!/^-?\d+(\.\d+)?$/.test(raw)) return 0n;
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [whole, fraction = ''] = unsigned.split('.');
  const units = BigInt(whole) * 10000n + BigInt((fraction + '0000').slice(0, 4));
  return negative ? -units : units;
}

function fmtUnits(units) {
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const major = (abs / 10000n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const minor = (abs % 10000n).toString().padStart(4, '0').slice(0, 2);
  return `${negative && abs > 0n ? '-' : ''}${major}.${minor}`;
}

function fmtMoney(value) {
  return fmtUnits(toUnits(value));
}

function fmtQty(value) {
  const units = toUnits(value);
  const negative = units < 0n;
  const abs = negative ? -units : units;
  const major = (abs / 10000n).toString();
  const minor = (abs % 10000n).toString().padStart(4, '0').slice(0, 2);
  return `${negative && abs > 0n ? '-' : ''}${major}.${minor}`;
}

function varianceOf(item) {
  return toUnits(item.actual === '' || item.actual === null ? item.expected_qty : item.actual) - toUnits(item.expected_qty);
}

function varianceColor(item) {
  const variance = varianceOf(item);
  if (variance < 0n) return 'negative';
  if (variance > 0n) return 'positive';
  return 'grey-6';
}

function varianceClassOf(value) {
  const units = toUnits(value);
  if (units < 0n) return 'text-negative';
  if (units > 0n) return 'text-positive';
  return '';
}

const cashVariance = computed(() => toUnits(actualCash.value) - toUnits(cash.value.closingBalance));

const hasVariance = computed(() => cashVariance.value !== 0n || items.value.some((item) => varianceOf(item) !== 0n));

const cashVarianceClass = computed(() => varianceClassOf(cashVariance.value));

const canSubmit = computed(() => {
  if (!canWrite.value || saving.value || !meta.value || todayClosed.value) return false;
  if (String(actualCash.value).trim() === '') return false;
  if (hasVariance.value && !notes.value.trim()) return false;
  return true;
});

function applyMeta(data) {
  meta.value = {
    ...data,
    items: (data.items || []).map((item) => ({ ...item, actual: fmtQty(item.expected_qty) })),
  };
  const closing = data.cash ? data.cash.closingBalance : '0.0000';
  actualCash.value = fmtQty(closing);
  clientUuid = uuid();
}

function resetItems() {
  meta.value.items = items.value.map((item) => ({ ...item, actual: fmtQty(item.expected_qty) }));
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const requests = [http.get('/settlements')];
    if (canWrite.value) requests.push(http.get('/settlements/meta'));
    const [listResponse, metaResponse] = await Promise.all(requests);
    history.value = listResponse.data.rows || [];
    if (metaResponse) applyMeta(metaResponse.data);
  } catch (err) {
    error.value = apiError(err, 'تعذر تحميل بيانات إقفال اليوم');
  } finally {
    loading.value = false;
  }
}

async function submit() {
  if (!canSubmit.value) return;
  saving.value = true;
  error.value = '';
  try {
    const { data } = await http.post('/settlements', {
      actual_cash: actualCash.value,
      notes: notes.value.trim(),
      client_uuid: clientUuid,
      items: items.value.map((item) => ({ item_id: item.item_id, actual_qty: item.actual })),
    });
    // التعامل مع حالات العودة المختلفة من الموديل
    if (data.error) {
      // caso: الزيارة ouverte - لا يمكن الإقفال
      if (data.code === 'VISIT_OPEN') {
        error.value = data.error;
        Notify.create({ type: 'negative', message: 'لا يمكن إقفال اليوم بينما هناك زيارات مفتوحة، أغلق الزيارات أولاً ثم حاول مرة أخرى' });
        return;
      }
      // otros casos duplicados أو generic
      Notify.create({ type: 'info', message: data.message || 'حدث خطأ' });
      return;
    }
    Notify.create({
      type: data.duplicated ? 'info' : 'positive',
      message: data.message || (data.duplicated ? 'تم إقفال هذا اليوم بالفعل' : 'تم إقفال اليوم بنجاح'),
    });
    notes.value = '';
    await load();
  } catch (err) {
    error.value = apiError(err, 'تعذر إقفال اليوم');
    Notify.create({ type: 'negative', message: error.value });
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  if (!auth.canAccessSettlements) {
    error.value = 'هذه الشاشة غير متاحة لك.';
    return;
  }
  load();
});
</script>
