<template>
  <div>
    <div class="row items-center justify-between q-mb-md">
      <div>
        <div class="text-h5 text-weight-bold">خطوط السير</div>
        <div class="text-caption text-grey-7">خطوط السير المرتبطة بالمندوبين ومخازنهم وخزائنهم ضمن نطاق صلاحيتك</div>
      </div>
      <div class="row q-gutter-sm">
        <q-btn flat round icon="refresh" aria-label="تحديث" :loading="loading" @click="load" />
        <q-btn v-if="auth.canManageRoutes" color="primary" icon="add" label="إضافة خط سير" no-caps @click="openDialog()" />
      </div>
    </div>

    <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md">{{ error }}</q-banner>

    <q-card flat bordered>
      <q-table
        flat
        dense
        separator="horizontal"
        row-key="id"
        :rows="routes"
        :columns="columns"
        :loading="loading"
        no-data-label="لا توجد خطوط سير ضمن نطاقك"
        loading-label="جاري التحميل..."
      >
        <template #body-cell-rep_name="props">
          <q-td :props="props">{{ props.value || 'غير مسند' }}</q-td>
        </template>
        <template #body-cell-actions="props">
          <q-td :props="props">
            <q-btn v-if="auth.canManageRoutes" flat dense round icon="edit" size="sm" color="primary" aria-label="تعديل" @click="openDialog(props.row)" />
          </q-td>
        </template>
      </q-table>
    </q-card>

    <q-dialog v-model="dialog" persistent>
      <q-card style="width: 480px; max-width: 95vw">
        <q-card-section class="text-h6">{{ editing ? 'تعديل خط السير' : 'إضافة خط سير' }}</q-card-section>
        <q-card-section class="q-gutter-md">
          <q-input v-model="form.name" label="اسم خط السير *" outlined dense :rules="[(v) => !!v?.trim() || 'الاسم مطلوب']" />
          <q-input
            v-model="form.code"
            label="الكود (يُولَّد تلقائيًا عند تركه فارغًا)"
            outlined
            dense
            :readonly="codeLocked"
            hint="الكود = كود المخزن والخزنة، ولا يمكن تغييره بعد وجود حركات"
          />
          <q-select
            v-model="form.rep_id"
            :options="repOptions"
            option-value="id"
            option-label="label"
            emit-value
            map-options
            clearable
            label="المندوب"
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
import { onMounted, ref } from 'vue';
import { Notify } from 'quasar';
import { useAuthStore } from '@/stores/auth';
import http, { apiError } from '@/api/http';

const auth = useAuthStore();
const routes = ref([]);
const reps = ref([]);
const loading = ref(false);
const saving = ref(false);
const error = ref('');
const dialog = ref(false);
const editing = ref(null);
const codeLocked = ref(false);
const form = ref({ name: '', code: '', rep_id: null });

const columns = [
  { name: 'code', label: 'الكود', field: 'code', align: 'right', sortable: true },
  { name: 'name', label: 'اسم الخط', field: 'name', align: 'right', sortable: true },
  { name: 'rep_name', label: 'المندوب', field: 'rep_name', align: 'right', sortable: true },
  { name: 'customer_count', label: 'عدد العملاء', field: 'customer_count', align: 'right' },
  { name: 'warehouse_code', label: 'كود المخزن', field: 'warehouse_code', align: 'right' },
  { name: 'treasury_code', label: 'كود الخزنة', field: 'treasury_code', align: 'right' },
  { name: 'actions', label: '', field: 'actions', align: 'right' },
];

const repOptions = ref([]);

function fillRepOptions() {
  repOptions.value = reps.value.map((r) => ({ id: r.id, label: r.name }));
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const [routesRes, repsRes] = await Promise.all([
      http.get('/routes'),
      auth.canManageRoutes ? http.get('/routes/reps').catch(() => ({ data: { reps: [] } })) : Promise.resolve({ data: { reps: [] } }),
    ]);
    routes.value = routesRes.data.routes || [];
    reps.value = repsRes.data.reps || [];
    fillRepOptions();
  } catch (err) {
    error.value = apiError(err, 'تعذر تحميل خطوط السير');
  } finally {
    loading.value = false;
  }
}

function openDialog(item = null) {
  editing.value = item;
  codeLocked.value = !!(item && (item.warehouse_code || item.treasury_code));
  form.value = {
    name: item ? item.name : '',
    code: item ? item.code : '',
    rep_id: item ? (item.rep_id || null) : null,
  };
  dialog.value = true;
}

async function save() {
  if (!String(form.value.name || '').trim()) {
    Notify.create({ type: 'warning', message: 'اسم خط السير مطلوب' });
    return;
  }
  saving.value = true;
  try {
    const payload = {
      name: form.value.name,
      code: codeLocked.value && editing.value ? editing.value.code : (form.value.code || ''),
      rep_id: form.value.rep_id || null,
    };
    if (editing.value) {
      await http.put(`/routes/${editing.value.id}`, payload);
    } else {
      await http.post('/routes', payload);
    }
    dialog.value = false;
    Notify.create({ type: 'positive', message: editing.value ? 'تم تحديث خط السير' : 'تم إنشاء خط السير' });
    await load();
  } catch (err) {
    Notify.create({ type: 'negative', message: apiError(err, 'تعذر حفظ خط السير') });
  } finally {
    saving.value = false;
  }
}

onMounted(load);
</script>
