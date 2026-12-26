<template>
  <div>
    <div class="row items-center justify-between q-mb-md">
      <div>
        <div class="text-h5 text-weight-bold">خطوط التوزيع</div>
        <div class="text-caption text-grey-7">توزيع العملاء على أيام الأسبوع لكل خط سير ضمن نطاق صلاحيتك</div>
      </div>
      <div class="row q-gutter-sm items-center">
        <q-btn flat round icon="refresh" aria-label="تحديث" :loading="loading" @click="load" />
        <q-btn v-if="canManage" color="primary" icon="add" label="إضافة خط توزيع" no-caps @click="openDialog()" />
      </div>
    </div>

    <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md">{{ error }}</q-banner>

    <q-card flat bordered class="q-mb-md">
      <q-card-section class="row items-end q-col-gutter-md">
        <div class="col-12 col-md-5">
          <q-select
            v-model="selectedRouteId"
            :options="routeOptions"
            option-value="id"
            option-label="name"
            emit-value
            map-options
            label="خط السير"
            outlined
            dense
            clearable
            options-dense
            @update:model-value="load"
          />
        </div>
      </q-card-section>
    </q-card>

    <q-card flat bordered>
      <q-table
        flat
        dense
        separator="horizontal"
        row-key="id"
        :rows="rows"
        :columns="columns"
        :loading="loading"
        no-data-label="لا توجد خطوط توزيع لهذا الخط"
        loading-label="جاري التحميل..."
      >
        <template #body-cell-weekday="props">
          <q-td :props="props">{{ dayName(props.row.weekday) }}</q-td>
        </template>
        <template #body-cell-actions="props">
          <q-td :props="props">
            <q-btn v-if="canManage" flat dense round icon="edit" size="sm" color="primary" aria-label="تعديل" @click="openDialog(props.row)" />
          </q-td>
        </template>
      </q-table>
    </q-card>

    <q-dialog v-model="dialog" persistent>
      <q-card style="width: 560px; max-width: 95vw">
        <q-card-section class="text-h6">{{ editing ? 'تعديل خط التوزيع' : 'إضافة خط توزيع' }}</q-card-section>
        <q-card-section class="q-gutter-md">
          <q-select
            v-model="form.route_id"
            :options="routeOptions"
            option-value="id"
            option-label="name"
            emit-value
            map-options
            label="خط السير *"
            outlined
            dense
            options-dense
            @update:model-value="onDialogRouteChange"
          />
          <div class="row q-col-gutter-md">
            <div class="col-12 col-sm-6">
              <q-input v-model="form.name" label="اسم خط التوزيع *" outlined dense />
            </div>
            <div class="col-12 col-sm-6">
              <q-select
                v-model="form.weekday"
                :options="weekdayOptions"
                option-value="value"
                option-label="label"
                emit-value
                map-options
                label="يوم الأسبوع *"
                outlined
                dense
                options-dense
              />
            </div>
          </div>
          <q-select
            v-model="form.customer_ids"
            :options="customerOptions"
            option-value="id"
            option-label="name"
            emit-value
            map-options
            multiple
            use-chips
            clearable
            :loading="loadingCustomers"
            label="العملاء"
            outlined
            dense
            options-dense
          />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="إلغاء" v-close-popup />
          <q-btn color="primary" label="حفظ" :loading="saving" @click="save" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { Notify } from 'quasar';
import { useAuthStore } from '@/stores/auth';
import http, { apiError } from '@/api/http';

const auth = useAuthStore();
const routes = ref([]);
const rows = ref([]);
const dayNames = ref([]);
const canManage = ref(false);
const selectedRouteId = ref(null);
const loading = ref(false);
const error = ref('');

const dialog = ref(false);
const editing = ref(null);
const saving = ref(false);
const loadingCustomers = ref(false);
const customerOptions = ref([]);
const form = ref({ route_id: null, name: '', weekday: 0, customer_ids: [] });

const columns = [
  { name: 'weekday', label: 'اليوم', field: 'weekday', align: 'right', sortable: true },
  { name: 'name', label: 'اسم خط التوزيع', field: 'name', align: 'right', sortable: true },
  { name: 'route_name', label: 'خط السير', field: 'route_name', align: 'right', sortable: true },
  { name: 'rep_name', label: 'المندوب', field: 'rep_name', align: 'right' },
  { name: 'customer_count', label: 'عدد العملاء', field: 'customer_count', align: 'right' },
  { name: 'actions', label: '', field: 'actions', align: 'right' },
];

const routeOptions = computed(() => routes.value.map((r) => ({ id: r.id, name: r.name })));
const weekdayOptions = computed(() => dayNames.value.map((label, value) => ({ value, label })));

function dayName(weekday) {
  return dayNames.value[Number(weekday)] || String(weekday ?? '');
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const query = selectedRouteId.value ? `?route_id=${encodeURIComponent(selectedRouteId.value)}` : '';
    const { data } = await http.get(`/routes/distribution${query}`);
    routes.value = data.routes || [];
    rows.value = data.rows || [];
    dayNames.value = data.dayNames || [];
    canManage.value = !!data.canManage && auth.canManageRoutes;
    selectedRouteId.value = data.selectedRouteId || null;
  } catch (err) {
    error.value = apiError(err, 'تعذر تحميل خطوط التوزيع');
  } finally {
    loading.value = false;
  }
}

async function loadCustomers(routeId) {
  customerOptions.value = [];
  if (!routeId) return;
  loadingCustomers.value = true;
  try {
    const { data } = await http.get('/routes/distribution/customers', { params: { route_id: routeId } });
    customerOptions.value = data.customers || [];
  } catch (_err) {
    customerOptions.value = [];
  } finally {
    loadingCustomers.value = false;
  }
}

function onDialogRouteChange() {
  form.value.customer_ids = [];
  loadCustomers(form.value.route_id);
}

async function openDialog(item = null) {
  editing.value = item;
  form.value = {
    route_id: item ? item.route_id : (selectedRouteId.value || (routes.value[0] && routes.value[0].id) || null),
    name: item ? item.name : '',
    weekday: item ? Number(item.weekday) : 0,
    customer_ids: [],
  };
  dialog.value = true;
  if (item) {
    loadingCustomers.value = true;
    try {
      const [customersRes, selectedRes] = await Promise.all([
        http.get('/routes/distribution/customers', { params: { route_id: item.route_id } }),
        http.get(`/routes/distribution/${item.id}/customers`),
      ]);
      customerOptions.value = customersRes.data.customers || [];
      form.value.customer_ids = (selectedRes.data.customers || []).map((c) => Number(c.id));
    } catch (_err) {
      customerOptions.value = [];
    } finally {
      loadingCustomers.value = false;
    }
  } else {
    await loadCustomers(form.value.route_id);
  }
}

async function save() {
  if (!form.value.route_id || !String(form.value.name || '').trim()) {
    Notify.create({ type: 'warning', message: 'خط السير واسم خط التوزيع مطلوبان' });
    return;
  }
  saving.value = true;
  try {
    const payload = {
      route_id: form.value.route_id,
      name: form.value.name,
      weekday: form.value.weekday,
      customer_ids: form.value.customer_ids || [],
    };
    if (editing.value) {
      await http.put(`/routes/distribution/${editing.value.id}`, payload);
    } else {
      await http.post('/routes/distribution', payload);
    }
    dialog.value = false;
    Notify.create({ type: 'positive', message: editing.value ? 'تم تحديث خط التوزيع' : 'تم إنشاء خط التوزيع' });
    await load();
  } catch (err) {
    Notify.create({ type: 'negative', message: apiError(err, 'تعذر حفظ خط التوزيع') });
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>
