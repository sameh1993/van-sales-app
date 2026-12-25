<template>
  <div>
    <div class="row items-center justify-between q-mb-md q-gutter-sm">
      <div>
        <q-btn flat dense icon="arrow_forward" label="رجوع" no-caps @click="goBack" />
        <div class="text-h5 text-weight-bold q-mt-xs">
          {{ isEdit ? `تعديل فوركاست #${id}` : isRep ? 'عمل فوركاست الجولة' : 'عمل فوركاست لمندوب' }}
        </div>
        <div class="text-caption text-grey-7">
          الكمية المتوقعة بتتضاف على الفاقد المترحّل من الفوركاست السابق، والفاقد بيتحسب بعد الصرف الفعلي.
        </div>
      </div>
    </div>

    <div v-if="loading" class="q-pa-xl text-center">
      <q-spinner color="primary" size="42px" />
    </div>

    <template v-else>
      <q-card flat bordered class="q-mb-md">
        <q-card-section>
          <div class="row q-col-gutter-md">
            <div v-if="!isRep" class="col-12 col-md-4">
              <q-select
                v-model="state.rep_id"
                :options="repOptions"
                option-value="id"
                option-label="label"
                emit-value
                map-options
                label="المندوب *"
                outlined
                dense
                :disable="isEdit"
                :error="v$.rep_id.$error"
                :error-message="v$.rep_id.$errors[0]?.$message"
                @update:model-value="onRepChange"
              />
            </div>

            <div class="col-6 col-md-3">
              <q-input
                v-model="state.forecast_date"
                type="date"
                label="تاريخ الجولة *"
                outlined
                dense
                stack-label
                :disable="isEdit"
                :error="v$.forecast_date.$error"
                :error-message="v$.forecast_date.$errors[0]?.$message"
              />
            </div>

            <div class="col-6 col-md-5">
              <q-input v-model="search" label="بحث بالصنف أو الكود" outlined dense clearable>
                <template #prepend><q-icon name="search" /></template>
              </q-input>
            </div>
          </div>

          <div v-if="!isEdit && existingForecast" class="q-mt-md">
            <q-banner rounded class="bg-orange-1 text-dark">
              <template #avatar><q-icon name="warning" color="warning" /></template>
              في فوركاست بالفعل للمندوب بتاريخ
              <span class="num text-weight-bold">{{ state.forecast_date }}</span>
              <router-link
                class="text-primary text-weight-bold q-mr-sm"
                :to="{ name: 'forecast-detail', params: { id: existingForecast.id } }"
              >
                (#{{ existingForecast.id }})
              </router-link>
            </q-banner>
          </div>
        </q-card-section>
      </q-card>

      <q-card flat bordered>
        <q-card-section class="row items-center justify-between">
          <div class="text-subtitle1 text-weight-bold">
            <q-icon name="list_alt" class="q-ml-xs" /> الأصناف
            <span class="text-caption text-grey-7">({{ visibleRows.length }} من {{ rows.length }})</span>
          </div>
          <div class="text-caption text-grey-7">
            أصناف مختارة: <span class="num text-weight-bold">{{ selectedCount }}</span>
          </div>
        </q-card-section>

        <q-separator />

        <div class="forecast-items-scroll">
          <table class="q-table q-table--dense full-width">
            <thead class="sticky-head">
              <tr>
                <th class="text-right">الصنف</th>
                <th style="width: 110px">المترحّل</th>
                <th style="width: 170px">الكمية المتوقعة</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in visibleRows" :key="row.id" :class="{ 'row-selected': Number(qty[row.id]) > 0 || row.carried > 0 }">
                <td class="text-right">
                  <div class="text-weight-bold">
                    {{ row.name }}
                    <q-badge v-if="row.is_active === false" color="grey-5" text-color="dark" label="موقوف" class="q-mr-xs" />
                  </div>
                  <div class="text-caption text-grey-7 num">{{ row.sku }}</div>
                </td>
                <td>
                  <q-badge v-if="row.carried > 0" color="amber" text-color="dark" class="num">
                    {{ fmt(row.carried) }}
                  </q-badge>
                  <span v-else class="text-grey-6">—</span>
                </td>
                <td>
                  <q-input
                    v-model.number="qty[row.id]"
                    type="number"
                    dense
                    outlined
                    min="0"
                    step="0.01"
                    input-class="num"
                    hide-bottom-space
                  />
                </td>
              </tr>

              <tr v-if="visibleRows.length === 0">
                <td colspan="3" class="text-center text-grey-7 q-pa-lg">
                  مفيش أصناف مطابقة للبحث
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <q-separator />

        <q-card-section class="row items-center justify-between">
          <div class="text-caption text-grey-7">
            إجمالي الطلب (المتوقع + المترحّل):
            <span class="num text-weight-bold text-primary">{{ fmt(totalRequested) }}</span>
          </div>

          <div class="row q-gutter-sm">
            <q-btn flat label="إلغاء" no-caps @click="goBack" />
            <q-btn
              color="primary"
              :label="isEdit ? 'حفظ التعديل' : 'إرسال للمراجعة'"
              icon="send"
              no-caps
              :loading="saving"
              :disable="selectedCount === 0"
              @click="submit"
            />
          </div>
        </q-card-section>
      </q-card>

      <div v-if="formError" class="text-negative text-caption q-mt-sm">{{ formError }}</div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useQuasar } from 'quasar';
import { useRouter } from 'vue-router';
import useVuelidate from '@vuelidate/core';
import { helpers, required } from '@vuelidate/validators';
import http, { apiError } from '@/api/http';
import { useAuthStore } from '@/stores/auth';

const props = defineProps({ id: { type: [String, Number], default: null } });

const $q = useQuasar();
const router = useRouter();
const auth = useAuthStore();

const isRep = computed(() => auth.isRep);
const isEdit = computed(() => Boolean(props.id));

const loading = ref(true);
const saving = ref(false);
const formError = ref('');
const search = ref('');
const catalog = ref([]);
const carried = ref({});
const reps = ref([]);
const qty = reactive({});
const existingForecast = ref(null);

function today() {
  const now = new Date();
  return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

const state = reactive({ forecast_date: today(), rep_id: null });

const rules = computed(() => ({
  forecast_date: {
    required: helpers.withMessage('تاريخ الجولة مطلوب', required),
  },
  rep_id: isRep.value
    ? {}
    : { required: helpers.withMessage('اختر المندوب', required) },
}));

const v$ = useVuelidate(rules, state);

const fmt = (value) => Number(value || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

const repOptions = computed(() =>
  reps.value.map((rep) => ({ id: rep.id, label: rep.name + (rep.is_active ? '' : ' (موقوف)') })),
);

const rows = computed(() =>
  catalog.value.map((item) => ({
    ...item,
    carried: Number(carried.value[item.id] || 0),
  })),
);

const visibleRows = computed(() => {
  const term = search.value.trim();
  if (!term) return rows.value;
  return rows.value.filter(
    (item) => item.name.includes(term) || String(item.sku).toLowerCase().includes(term.toLowerCase()),
  );
});

const selectedRows = computed(() =>
  rows.value.filter((row) => Number(qty[row.id]) > 0 || row.carried > 0),
);

const selectedCount = computed(() => selectedRows.value.length);

const totalRequested = computed(() =>
  selectedRows.value.reduce((sum, row) => sum + Number(qty[row.id] || 0) + row.carried, 0),
);

async function loadMeta(repId = null) {
  const params = repId ? { rep_id: repId } : {};
  const { data } = await http.get('/forecasts/meta', { params });

  reps.value = data.reps;
  carried.value = data.carried || {};

  if (isRep.value) {
    state.rep_id = data.repId;
  } else if (!state.rep_id) {
    state.rep_id = data.repId;
  }

  const existingIds = new Set(catalog.value.map((item) => item.id));
  data.items.forEach((item) => {
    if (!existingIds.has(item.id)) catalog.value.push(item);
  });
}

async function load() {
  loading.value = true;
  try {
    if (isEdit.value) {
      const { data } = await http.get(`/forecasts/${props.id}`);

      if (!data.canEdit) {
        $q.notify({ type: 'negative', message: 'لا يمكن تعديل هذا الفوركاست' });
        return router.replace({ name: 'forecast-detail', params: { id: props.id } });
      }

      existingForecast.value = data.forecast;
      state.forecast_date = data.forecast.forecast_date;
      state.rep_id = data.forecast.rep_id;

      // الأصناف الحالية أولًا (بالمترحّل بتاعها)، وبعدين كتالوج الأصناف النشطة
      catalog.value = data.items.map((item) => ({
        id: item.item_id,
        name: item.name,
        sku: item.sku,
        is_active: true,
      }));
      data.items.forEach((item) => {
        qty[item.item_id] = Number(item.proposed_qty || 0);
      });

      await loadMeta(data.forecast.rep_id);
      return undefined;
    }

    await loadMeta(null);
    return undefined;
  } catch (error) {
    $q.notify({ type: 'negative', message: apiError(error, 'تعذر تحميل بيانات الفوركاست') });
    return router.replace({ name: 'forecasts' });
  } finally {
    loading.value = false;
  }
}

async function onRepChange(repId) {
  if (!repId || isEdit.value) return;
  try {
    // الفاقد المترحّل بيتغير مع المندوب — بنعيد حساب الكميات المترحّلة
    Object.keys(qty).forEach((key) => delete qty[key]);
    await loadMeta(repId);
  } catch (error) {
    $q.notify({ type: 'negative', message: apiError(error, 'تعذر تحميل فاقد المندوب') });
  }
}

async function submit() {
  formError.value = '';

  const valid = await v$.value.$validate();
  if (!valid) {
    formError.value = 'راجع الحقول المطلوبة';
    return;
  }

  if (selectedCount.value === 0) {
    formError.value = 'لازم تدخل كمية متوقعة لصنف واحد على الأقل';
    return;
  }

  const payload = {
    forecast_date: state.forecast_date,
    rep_id: state.rep_id,
    item_id: selectedRows.value.map((row) => row.id),
    proposed_qty: selectedRows.value.map((row) => Number(qty[row.id] || 0)),
  };

  saving.value = true;
  try {
    if (isEdit.value) {
      await http.put(`/forecasts/${props.id}`, payload);
      $q.notify({ type: 'positive', message: 'تم تحديث الفوركاست' });
      router.push({ name: 'forecast-detail', params: { id: props.id } });
    } else {
      const { data } = await http.post('/forecasts', payload);
      $q.notify({ type: 'positive', message: data.message });
      router.push({ name: 'forecast-detail', params: { id: data.id } });
    }
  } catch (error) {
    formError.value = apiError(error, 'تعذر حفظ الفوركاست');
    $q.notify({ type: 'negative', message: formError.value, timeout: 6000 });
  } finally {
    saving.value = false;
  }
}

function goBack() {
  if (isEdit.value) {
    router.push({ name: 'forecast-detail', params: { id: props.id } });
  } else {
    router.push({ name: 'forecasts' });
  }
}

onMounted(load);
</script>

<style scoped>
.forecast-items-scroll {
  max-height: 55vh;
  overflow-y: auto;
}

.forecast-items-scroll .sticky-head th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: #f7f5f1;
  font-size: 0.78rem;
  color: #6b7b7c;
}

.row-selected {
  background: #e4efef;
}
</style>
