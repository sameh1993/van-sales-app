<template>
  <div>
    <div class="row items-center justify-between q-mb-md">
      <div>
        <div class="text-h5 text-weight-bold">متابعة الفريق</div>
        <div class="text-caption text-grey-7">قيمة العربية والمبيعات والمرتجعات والتحصيل المرحّل</div>
      </div>
      <q-btn flat round icon="refresh" aria-label="تحديث" :loading="loading" @click="load" />
    </div>
    <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md">{{ error }}</q-banner>
    <q-card flat bordered>
      <q-card-section>
        <q-input v-model="date" type="date" label="التاريخ" outlined dense stack-label @update:model-value="load" />
      </q-card-section>
      <q-table flat dense separator="horizontal" row-key="rep_id" :rows="rows" :columns="columns" :loading="loading" no-data-label="لا توجد بيانات للفريق في هذا اليوم" loading-label="جاري التحميل...">
        <template #body-cell-car_value="props"><q-td :props="props"><span class="num">{{ money(props.value) }}</span> ج.م</q-td></template>
        <template #body-cell-sales_total="props"><q-td :props="props"><span class="num">{{ money(props.value) }}</span> ج.م</q-td></template>
        <template #body-cell-returns_total="props"><q-td :props="props"><span class="num">{{ money(props.value) }}</span> ج.م</q-td></template>
        <template #body-cell-collections_total="props"><q-td :props="props"><span class="num">{{ money(props.value) }}</span> ج.م</q-td></template>
      </q-table>
    </q-card>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import http, { apiError } from '@/api/http';

const date = ref(new Date().toISOString().slice(0, 10));
const rows = ref([]);
const loading = ref(false);
const error = ref('');
const columns = [
  { name: 'rep_name', label: 'المندوب', field: 'rep_name', align: 'right' },
  { name: 'warehouse_name', label: 'المخزن', field: 'warehouse_name', align: 'right' },
  { name: 'car_value', label: 'قيمة العربية', field: 'car_value', align: 'left' },
  { name: 'sales_total', label: 'المبيعات', field: 'sales_total', align: 'left' },
  { name: 'returns_total', label: 'المرتجعات', field: 'returns_total', align: 'left' },
  { name: 'collections_total', label: 'التحصيل', field: 'collections_total', align: 'left' },
];
function money(value) { return new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value || 0)); }
async function load() {
  loading.value = true; error.value = '';
  try { rows.value = (await http.get('/supervisor/followup', { params: { date: date.value } })).data.rows || []; }
  catch (e) { error.value = apiError(e, 'تعذر تحميل متابعة الفريق'); }
  finally { loading.value = false; }
}
onMounted(load);
</script>
