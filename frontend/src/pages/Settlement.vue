<template>
  <div>
    <!-- المندوب: ملخص وإقفال فقط (لا جرد ولا تعديل أرصدة) -->
    <template v-if="auth.isRep">
      <div class="row items-center justify-between q-mb-md q-gutter-sm">
        <div>
          <div class="text-h5 text-weight-bold">إقفال اليوم</div>
          <div class="text-caption text-grey-7">ملخص حركات اليوم وتثبيتها — التسوية تتم عند المخزن والحسابات</div>
        </div>
        <q-btn flat round icon="refresh" :loading="dayCloseLoading" aria-label="تحديث" @click="loadDayClose" />
        <!-- زر القفل: إخفاء النهاردة (يبقى مفعّل لو النهاردة مش مقفول) -->
        <q-btn
          color="positive"
          flat
          round
          icon="lock_open"
          label="إقفال اليوم"
          @click="closeDay"
          v-if="!dayClose?.locked && dayClose"
        />
        <!-- زر "اليوم مقفل" (يبقى مفعّل لو النهاردة مقفول) -->
        <q-btn
          color="negative"
          flat
          round
          icon="lock"
          label="اليوم مقفل"
          disabled
          v-else-if="dayClose?.locked"
        />
      </div>

      <q-banner v-if="dayCloseError" rounded class="bg-red-1 text-negative q-mb-md">
        <template #avatar><q-icon name="error" color="negative" /></template>
        {{ dayCloseError }}
      </q-banner>

      <q-banner v-if="dayClose?.locked" rounded class="bg-green-1 text-positive q-mb-md">
        <template #avatar><q-icon name="lock" color="positive" /></template>
        <div class="text-weight-bold">تم إقفال هذا اليوم</div>
        <div class="text-caption">لا يمكن إنشاء أو تعديل زيارات أو فواتير أو مرتجعات أو تحصيلات خاصة بهذا اليوم.</div>
      </q-banner>

      <div v-if="dayCloseLoading && !dayClose" class="q-pa-xl text-center">
        <q-spinner color="primary" size="40px" />
      </div>

      <template v-else-if="dayClose">
        <div class="row q-col-gutter-md q-mb-md">
          <div class="col-6 col-md-3">
            <q-card flat bordered><q-card-section>
              <div class="text-caption text-grey-7">الزيارات</div>
              <div class="text-h6 text-weight-bold num">{{ dayClose.activities_summary.visits_count }}</div>
            </q-card-section></q-card>
          </div>
          <div class="col-6 col-md-3">
            <q-card flat bordered><q-card-section>
              <div class="text-caption text-grey-7">الفواتير</div>
              <div class="text-h6 text-weight-bold num">{{ dayClose.activities_summary.invoices_count }}</div>
              <div class="text-caption text-grey-7 num">
                كاش {{ fmtMoney(dayClose.activities_summary.invoices_cash) }} · آجل {{ fmtMoney(dayClose.activities_summary.invoices_credit) }}
              </div>
            </q-card-section></q-card>
          </div>
          <div class="col-6 col-md-3">
            <q-card flat bordered><q-card-section>
              <div class="text-caption text-grey-7">المرتجعات</div>
              <div class="text-h6 text-weight-bold num">{{ dayClose.activities_summary.returns_count }}</div>
              <div class="text-caption text-grey-7 num">{{ fmtMoney(dayClose.activities_summary.returns) }} ج.م</div>
            </q-card-section></q-card>
          </div>
          <div class="col-6 col-md-3">
            <q-card flat bordered><q-card-section>
              <div class="text-caption text-grey-7">التحصيلات</div>
              <div class="text-h6 text-weight-bold num">{{ dayClose.activities_summary.collections_count }}</div>
              <div class="text-caption text-grey-7 num">{{ fmtMoney(dayClose.activities_summary.collections) }} ج.م</div>
            </q-card-section></q-card>
          </div>
        </div>

        <div class="row q-col-gutter-md q-mb-md">
          <div class="col-12 col-md-6">
            <q-card flat bordered><q-card-section>
              <div class="text-caption text-grey-7">الكاش المفروض في الخزنة</div>
              <div class="text-h6 text-weight-bold num text-primary">{{ fmtMoney(dayClose.activities_summary.cash_due) }} ج.م</div>
            </q-card-section></q-card>
          </div>
          <div class="col-12 col-md-6">
            <q-card flat bordered><q-card-section>
              <div class="text-caption text-grey-7">البضاعة المفروض تفضل معك</div>
              <div class="text-h6 text-weight-bold num text-teal">{{ fmtQty(dayClose.activities_summary.goods_due) }}</div>
              <div class="text-caption text-grey-7">{{ dayClose.activities_summary.goods_items }} صنف</div>
            </q-card-section></q-card>
          </div>
        </div>

        <q-card flat bordered>
          <q-card-section class="row items-center justify-between q-gutter-sm">
            <div>
              <div class="text-subtitle1 text-weight-bold">{{ dayClose.date }}</div>
              <div class="text-caption text-grey-7">
                <template v-if="dayClose.locked">أُقفل بواسطة المستخدم #{{ dayClose.locked_by }} في {{ formatDateTime(dayClose.locked_at) }}</template>
                <template v-else>لم يُقفل هذا اليوم بعد.</template>
              </div>
            </div>
            <q-btn
              color="primary"
              icon="lock"
              label="إقفال اليوم"
              no-caps
              class="text-weight-bold"
              :loading="closeSaving"
              :disable="dayClose.locked"
              @click="closeDay"
            />
          </q-card-section>
        </q-card>
      </template>
    </template>

    <!-- أمين المخزن / المحاسب: تسوية فعلية للبضاعة والخزنة -->
    <template v-else>
      <div class="row items-center justify-between q-mb-md q-gutter-sm">
        <div>
          <div class="text-h5 text-weight-bold">تسوية المندوب</div>
          <div class="text-caption text-grey-7">
            <template v-if="canWrite">جرد مخزن العربية ومطابقة الخزنة</template>
            <template v-else>متابعة تسويات المناديب</template>
            <span v-if="meta?.warehouse_name">· {{ meta.warehouse_name }}</span>
          </div>
        </div>
        <q-btn flat round icon="refresh" :loading="loading" aria-label="تحديث" @click="load" />
      </div>

      <q-card v-if="reps.length > 1" flat bordered class="q-mb-md">
        <q-card-section class="row items-center q-gutter-sm">
          <div class="text-caption text-grey-7">المندوب المطلوب جرده</div>
          <q-select
            v-model="selectedRepId"
            :options="reps"
            option-label="name"
            option-value="rep_id"
            emit-value
            map-options
            outlined
            dense
            clearable
            style="min-width: 240px"
            @update:model-value="load"
          />
        </q-card-section>
      </q-card>

      <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md">
        <template #avatar><q-icon name="error" color="negative" /></template>
        {{ error }}
      </q-banner>

      <q-banner v-if="todayClosed" rounded class="bg-green-1 text-positive q-mb-md">
        <template #avatar><q-icon name="check_circle" color="positive" size="28px" /></template>
        <div class="text-weight-bold">تم تسجيل تسوية اليوم</div>
        <div class="text-caption">الكميات والتوريد النقدي <span class="text-negative">مش قابل للتعديل</span></div>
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
                label="حفظ التسوية"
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
            <div class="text-subtitle1 text-weight-bold">آخر التسويات</div>
            <q-btn flat color="primary" no-caps icon="list" label="تحديث" :loading="loading" @click="load" />
          </q-card-section>
          <q-separator />
          <div v-if="history.length === 0" class="q-pa-lg text-center text-grey-7">لا توجد تسويات مسجلة بعد.</div>
          <q-markup-table v-else flat dense>
            <thead>
              <tr>
                <th class="text-right">التاريخ</th>
                <th class="text-right">المندوب</th>
                <th class="text-right">المخزن</th>
                <th>رصيد النظام</th>
                <th>النقدية الفعلية</th>
                <th>الفرق</th>
                <th>الحالة</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in history" :key="row.id">
                <td class="text-right num">{{ row.settlement_date }}</td>
                <td class="text-right">{{ row.rep_name }}</td>
                <td class="text-right">{{ row.warehouse_name || '—' }}</td>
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
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { Notify } from 'quasar';
import http, { apiError, uuid } from '@/api/http';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const dayClose = ref(null);
const dayCloseLoading = ref(false);
const closeSaving = ref(false);
const dayCloseError = ref('');

const reps = ref([]);
const selectedRepId = ref(null);
const meta = ref(null);
const history = ref([]);
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const actualCash = ref('');
const notes = ref('');
let clientUuid = uuid();

const repId = computed(() => Number(auth.user?.repId || 0));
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

function formatDateTime(value) {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString('ar-EG');
}

async function loadDayClose() {
  if (!auth.isRep || !repId.value) return;
  dayCloseLoading.value = true;
  dayCloseError.value = '';
  try {
    const { data } = await http.get(`/day-close/rep/${repId.value}`);
    dayClose.value = data.day_close;
  } catch (err) {
    dayCloseError.value = apiError(err, 'تعذر تحميل ملخص اليوم');
  } finally {
    dayCloseLoading.value = false;
  }
}

async function closeDay() {
  if (!dayClose.value || dayClose.value.locked || closeSaving.value) return;
  closeSaving.value = true;
  dayCloseError.value = '';
  try {
    const { data } = await http.post(`/day-close/rep/${repId.value}/close`, {});
    dayClose.value = data.day_close;
    Notify.create({ type: 'positive', message: data.message || 'تم إقفال اليوم' });
  } catch (err) {
    dayCloseError.value = apiError(err, 'تعذر إقفال اليوم');
    Notify.create({ type: 'negative', message: dayCloseError.value });
  } finally {
    closeSaving.value = false;
  }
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

async function loadReps() {
  try {
    const { data } = await http.get('/settlements/reps');
    reps.value = data.rows || [];
    if (!selectedRepId.value && reps.value.length) selectedRepId.value = reps.value[0].rep_id;
  } catch (err) {
    error.value = apiError(err, 'تعذر تحميل المندوبين');
  }
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const suffix = selectedRepId.value ? `?rep_id=${selectedRepId.value}` : '';
    const requests = [http.get(`/settlements${suffix}`)];
    if (canWrite.value) requests.push(http.get(`/settlements/meta${suffix}`));
    const [listResponse, metaResponse] = await Promise.all(requests);
    history.value = listResponse.data.rows || [];
    if (metaResponse) applyMeta(metaResponse.data);
  } catch (err) {
    error.value = apiError(err, 'تعذر تحميل بيانات التسوية');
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
    Notify.create({
      type: data.duplicated ? 'info' : 'positive',
      message: data.message || (data.duplicated ? 'تم تسجيل تسوية هذا اليوم بالفعل' : 'تم حفظ التسوية'),
    });
    notes.value = '';
    await load();
  } catch (err) {
    error.value = apiError(err, 'تعذر حفظ التسوية');
    Notify.create({ type: 'negative', message: error.value });
  } finally {
    saving.value = false;
  }
}

onMounted(async () => {
  if (!auth.canAccessSettlements) {
    error.value = 'هذه الشاشة غير متاحة لك.';
    dayCloseError.value = error.value;
    return;
  }
  if (auth.isRep) {
    loadDayClose();
  } else {
    await loadReps();
    await load();
  }
});
</script>
