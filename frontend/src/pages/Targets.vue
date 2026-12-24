<template>
  <div>
    <div class="row items-center justify-between q-mb-md">
      <div>
        <div class="text-h5 text-weight-bold">????? ???????</div>
        <div class="text-caption text-grey-7">???? ??????? ??????? ???????? ???????</div>
      </div>
      <q-btn flat round icon="refresh" aria-label="?????" :loading="loading" @click="load" />
    </div>

    <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md">{{ error }}</q-banner>

    <q-card flat bordered class="q-mb-md">
      <q-card-section>
        <div class="row q-col-gutter-md items-end">
          <div class="col-12 col-md-3">
            <q-input v-model="month" type="month" label="?????" outlined dense stack-label @update:model-value="load" />
          </div>
          <div class="col-12 col-md-3">
            <q-btn color="primary" label="????? ???????" no-caps @click="openTargetDialog" />
          </div>
        </div>
      </q-card-section>
    </q-card>

    <q-card flat bordered>
      <q-card-section class="row items-center justify-between">
        <div class="text-subtitle1 text-weight-bold">????? ??????? ({{ month }})</div>
        <q-btn flat round icon="refresh" aria-label="?????" :loading="loading" @click="load" />
      </q-card-section>

      <q-table flat dense separator="horizontal" row-key="id" :rows="rows" :columns="columns" :loading="loading" no-data-label="?? ???? ???????" loading-label="???? ???????...">
        <template #body-cell-target_value="props"><q-td :props="props"><span class="num">{{ money(props.value) }}</span></q-td></template>
        <template #body-cell-achieved="props"><q-td :props="props"><span class="num">{{ money(props.value) }}</span></q-td></template>
        <template #body-cell-percentage="props"><q-td :props="props"><span class="num" :class="props.value >= 100 ? 'text-positive' : 'text-negative'">{{ money(props.value) }}%</span></q-td></template>
      </q-table>
    </q-card>

    <!-- ??????? ??????? ??????? -->
    <q-dialog v-model="targetDialog" persistent>
      <q-card style="width: 540px; max-width: 95vw">
        <q-card-section class="text-h6">{{ editingTarget ? '????? ???????' : '????? ???????' }}</q-card-section>
        <q-card-section class="q-gutter-md">
          <q-select v-model="targetForm.rep_id" :options="repOptions" option-value="id" option-label="label" emit-value map-options label="??????? *" outlined dense :rules="[val => !!val || '????? ?????']" />
          <q-input v-model="targetForm.month" type="month" label="????? *" outlined dense stack-label :rules="[val => !!val || '????? ?????']" />
          <q-select v-model="targetForm.type" :options="typeOptions" option-value="value" option-label="label" emit-value map-options label="??? ??????? *" outlined dense :rules="[val => !!val || '????? ?????']" />
          <q-select v-model="targetForm.item_id" :options="itemOptions" option-value="value" option-label="label" emit-value map-options label="????? (???? ?????? ?? ??? '?????')" outlined dense clearable options-dense />
          <q-input v-model="targetForm.value" type="number" min="0.01" step="0.01" label="?????? ??????? *" outlined dense :rules="[val => !!val && Number(val) > 0 || '????? ????? ??? 0']" />
        </q-card-section>
        <q-card-actions align="right">
          <q-btn flat label="????" v-close-popup />
          <q-btn color="primary" label="???" :loading="saving" @click="saveTarget" />
        </q-card-actions>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup>
import { onMounted, ref, computed } from 'vue';
import { useQuasar } from 'quasar';
import { useAuthStore } from '@/stores/auth';
import http, { apiError } from '@/api/http';

const $q = useQuasar();
const auth = useAuthStore();

const month = ref(new Date().toISOString().slice(0, 7));
const rows = ref([]);
const loading = ref(false);
const error = ref('');
const targetDialog = ref(false);
const editingTarget = ref(false);
const saving = ref(false);
const targetForm = ref({
  rep_id: null,
  month: '',
  type: 'value',
  item_id: null,
  value: '',
});
const repOptions = ref([]);
const itemOptions = ref([]);
const typeOptions = [
  { label: '?????', value: 'value' },
  { label: '??????', value: 'quantity' },
];

const columns = [
  { name: 'rep_name', label: '???????', field: 'rep_name', align: 'right' },
  { name: 'target_month', label: '?????', field: 'target_month', align: 'left', format: v => v.slice(0, 7) },
  { name: 'type', label: '???', field: 'type', align: 'left', format: v => v === 'value' ? '?????' : '??????' },
  { name: 'item_name', label: '?????', field: 'item_name', align: 'right' },
  { name: 'target_value', label: '??????', field: 'target_value', align: 'left', format: money },
  { name: 'achieved', label: '???????', field: 'achieved', align: 'left', format: money },
  { name: 'percentage', label: '????? %', field: 'percentage', align: 'left' },
];

function money(value) {
  return new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value || 0));
}

async function load() {
  loading.value = true;
  error.value = '';
  try {
    const [targets, reps, items] = await Promise.all([
      http.get('/targets', { params: { month: month.value } }),
      http.get('/reps', { params: { active: true } }),
      http.get('/items/active'),
    ]);
    rows.value = targets.data.rows || [];
    repOptions.value = (reps.data.reps || []).map(r => ({ id: r.id, label: r.name }));
    itemOptions.value = [{ id: null, label: '— ??? ????? —' }, ...(items.data.items || []).map(i => ({ id: i.id, label: i.name }))];
  } catch (e) {
    error.value = apiError(e, '???? ????? ???????');
  } finally {
    loading.value = false;
  }
}

function openTargetDialog(target = null) {
  editingTarget.value = !!target;
  targetForm.value = target ? {
    rep_id: target.rep_id,
    month: target.target_month.slice(0, 7),
    type: target.type,
    item_id: target.item_id,
    value: String(target.target_value),
  } : {
    rep_id: null,
    month: month.value,
    type: 'value',
    item_id: null,
    value: '',
  };
  targetDialog.value = true;
}

async function saveTarget() {
  if (targetForm.value.type === 'quantity' && !targetForm.value.item_id) {
    $q.notify({ type: 'negative', message: '????? ???????? ?????? ?????' });
    return;
  }
  saving.value = true;
  try {
    await http.post('/targets', targetForm.value);
    $q.notify({ type: 'positive', message: '?? ??????? ?????? ??????' });
    targetDialog.value = false;
    await load();
  } catch (e) {
    $q.notify({ type: 'negative', message: apiError(e, '???? ????? ???????') });
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  if (auth.canViewFollowup) load();
});
</script>