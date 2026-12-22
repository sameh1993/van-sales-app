<template>
  <div>
    <div class="row items-center justify-between q-mb-md q-gutter-sm">
      <div>
        <div class="text-h5 text-weight-bold">الفوركاست</div>
        <div class="text-caption text-grey-7">{{ periodLabel }}</div>
      </div>

      <q-btn
        v-if="auth.canCreateForecast"
        color="primary"
        icon="add"
        no-caps
        class="text-weight-bold"
        :label="auth.isRep ? 'عمل فوركاست جديد' : 'عمل فوركاست لمندوب'"
        :to="{ name: 'forecast-new' }"
      />
    </div>

    <!-- إحصائيات الفترة المفلترة -->
    <div class="row q-col-gutter-md q-mb-md">
      <div class="col-12 col-md-4">
        <StatCard
          label="إجمالي الفاقد (المترحّل + المعلّق)"
          icon="trending_up"
          highlight
          :value="fmt(stats.lost_qty)"
        >
          <div class="text-caption q-mt-xs" style="color: rgba(255, 255, 255, 0.8)">
            مُرحّل لدفعة جديدة
            <span class="num text-weight-bold">{{ fmt(carriedToNext) }}</span>
            · لسه ما اترحّلش
            <span class="num text-weight-bold">{{ fmt(stats.pending_carry_qty) }}</span>
          </div>
        </StatCard>
      </div>

      <div class="col-6 col-md-2">
        <StatCard
          label="إجمالي الفوركاست"
          icon="timeline"
          :value="fmt(stats.total)"
        >
          <div class="text-caption text-grey-7 q-mt-xs">{{ fmt(stats.reps) }} مندوب</div>
        </StatCard>
      </div>

      <div class="col-6 col-md-2">
        <StatCard label="بانتظار الاعتماد" icon="hourglass_top" :value="fmt(stats.proposed)" />
      </div>

      <div class="col-6 col-md-2">
        <StatCard
          label="معتمد / تحول لإذن صرف"
          icon="task_alt"
          :value="fmt(decidedCount)"
        />
      </div>

      <div class="col-6 col-md-2">
        <StatCard label="مرفوض" icon="block" :value="fmt(stats.rejected)" />
      </div>
    </div>

    <div class="row q-col-gutter-md q-mb-md">
      <div class="col-6 col-md-3">
        <StatCard
          label="إجمالي الكميات المقترحة"
          icon="inventory_2"
          :value="fmt(stats.requested_qty)"
        >
          <div class="text-caption text-grey-7 q-mt-xs">
            المقترح <span class="num">{{ fmt(stats.proposed_qty) }}</span>
          </div>
        </StatCard>
      </div>

      <div class="col-6 col-md-3">
        <StatCard
          label="إجمالي الكميات المعتمدة"
          icon="done_all"
          :value="fmt(stats.approved_qty)"
        />
      </div>

      <div class="col-6 col-md-3">
        <StatCard
          label="نسبة الاعتماد من (المقترح + المترحّل)"
          icon="percent"
          :value="`${fmtPct(stats.approval_rate)}%`"
        />
      </div>

      <div class="col-6 col-md-3">
        <StatCard
          label="الفاقد المعلّق (لسه ما اترحّلش)"
          icon="pending_actions"
          :value="fmt(stats.pending_carry_qty)"
        />
      </div>
    </div>

    <!-- فلتر الفترة + المندوب + الحالة -->
    <q-card flat bordered class="q-mb-md">
      <q-card-section>
        <div class="row q-col-gutter-md items-end">
          <div class="col-6 col-md-2">
            <q-input v-model="filters.from" type="date" label="من تاريخ" outlined dense stack-label />
          </div>
          <div class="col-6 col-md-2">
            <q-input v-model="filters.to" type="date" label="إلى تاريخ" outlined dense stack-label />
          </div>

          <div v-if="!auth.isRep" class="col-12 col-md-3">
            <q-select
              v-model="filters.rep_id"
              :options="repOptions"
              option-value="id"
              option-label="label"
              emit-value
              map-options
              label="المندوب"
              outlined
              dense
              clearable
              options-dense
            />
          </div>

          <div class="col-6 col-md-2">
            <q-select
              v-model="filters.status"
              :options="statusOptions"
              option-value="value"
              option-label="label"
              emit-value
              map-options
              label="الحالة"
              outlined
              dense
              clearable
              options-dense
            />
          </div>

          <div class="col-12 col-md-auto row q-gutter-sm">
            <q-btn color="primary" icon="filter_alt" label="عرض" no-caps :loading="loading" @click="load" />
            <q-btn flat color="primary" label="تفريغ" no-caps @click="resetFilters" />
          </div>
        </div>
      </q-card-section>
    </q-card>

    <!-- النتائج -->
    <q-card flat bordered>
      <q-card-section class="row items-center justify-between">
        <div class="text-subtitle1 text-weight-bold">
          <q-icon name="list" class="q-ml-xs" />
          فوركاست الفترة
          <span class="text-grey-7 text-caption">({{ rows.length }} نتيجة)</span>
        </div>
        <q-btn flat dense round icon="refresh" aria-label="تحديث" :loading="loading" @click="load" />
      </q-card-section>

      <q-table
        :rows="tableRows"
        :columns="columns"
        row-key="id"
        :loading="loading"
        :pagination="{ rowsPerPage: 25 }"
        :rows-per-page-options="[10, 25, 50, 0]"
        flat
        dense
        separator="horizontal"
        no-data-label="لا يوجد فوركاست في الفترة المحددة"
        loading-label="جاري التحميل..."
        class="text-center"
      >
        <template #body-cell-id="props">
          <q-td :props="props">
            <span class="num text-weight-bold">#{{ props.row.id }}</span>
          </q-td>
        </template>

        <template #body-cell-forecast_date="props">
          <q-td :props="props"><span class="num">{{ props.row.forecast_date }}</span></q-td>
        </template>

        <template #body-cell-status="props">
          <q-td :props="props"><StatusChip :status="props.row.status" /></q-td>
        </template>

        <template #body-cell-voucher="props">
                    {{ props.row.converted_issue_voucher_id ? props.row.converted_issue_voucher_id : " -- " }}
          <!-- <q-td :props="props">
  
            <a
              v-if="props.row.converted_issue_voucher_id"
              class="text-primary num"
              :href="`/issue-vouchers/${props.row.converted_issue_voucher_id}`"
            >
              #{{ props.row.converted_issue_voucher_id }}
            </a>
            <span v-else class="text-grey-6">—</span>
          </q-td> -->
        </template>

        <template #body-cell-actions="props">
          <q-td :props="props">
            <div class="row q-gutter-xs no-wrap">
              <q-btn
                size="sm"
                outline
                color="primary"
                no-caps
                label="عرض"
                :to="{ name: 'forecast-detail', params: { id: props.row.id } }"
              />
              <q-btn
                v-if="props.row.canEdit"
                size="sm"
                color="primary"
                no-caps
                label="تعديل"
                :to="{ name: 'forecast-edit', params: { id: props.row.id } }"
              />
            </div>
          </q-td>
        </template>
      </q-table>
    </q-card>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useQuasar } from 'quasar';
import http, { apiError } from '@/api/http';
import { useAuthStore } from '@/stores/auth';
import StatCard from '@/components/StatCard.vue';
import StatusChip from '@/components/StatusChip.vue';

const $q = useQuasar();
const auth = useAuthStore();

const loading = ref(true);
const rows = ref([]);
const reps = ref([]);
const stats = ref({
  total: 0,
  proposed: 0,
  approved: 0,
  converted: 0,
  rejected: 0,
  reps: 0,
  proposed_qty: 0,
  approved_qty: 0,
  carried_qty: 0,
  requested_qty: 0,
  approval_rate: 0,
  lost_qty: 0,
  pending_carry_qty: 0,
});

const filters = reactive({ from: '', to: '', status: null, rep_id: null });

const statusOptions = [
  { value: 'proposed', label: 'بانتظار الاعتماد' },
  { value: 'approved', label: 'معتمد' },
  { value: 'converted', label: 'تحول لإذن صرف' },
  { value: 'rejected', label: 'مرفوض' },
];

const repOptions = computed(() =>
  reps.value.map((rep) => ({
    id: rep.id,
    label: rep.name + (rep.is_active ? '' : ' (موقوف)'),
  })),
);

const EDIT_ROLES = ['rep', 'admin', 'warehouse_manager', 'sales_manager'];

const fmt = (value) =>
  Number(value || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });
const fmtPct = (value) =>
  Number(value || 0).toLocaleString('en-US', { maximumFractionDigits: 1 });

const decidedCount = computed(() => Number(stats.value.approved) + Number(stats.value.converted));
const carriedToNext = computed(() =>
  Math.max(Number(stats.value.lost_qty) - Number(stats.value.pending_carry_qty), 0),
);

const periodLabel = computed(() => {
  const parts = [];
  parts.push(filters.from ? `من ${filters.from}` : 'من البداية');
  parts.push(filters.to ? `إلى ${filters.to}` : 'حتى اليوم');
  if (filters.status) {
    parts.push(statusOptions.find((option) => option.value === filters.status)?.label || '');
  }
  if (filters.rep_id) parts.push('مندوب محدد');
  return parts.join(' · ');
});

const tableRows = computed(() =>
  rows.value.map((row) => ({
    ...row,
    unapproved_qty: row.status === 'proposed' ? null : Math.max(row.proposed_qty - row.approved_qty, 0),
    canEdit: row.status === 'proposed' && EDIT_ROLES.includes(auth.role) && (auth.role !== 'rep' || row.rep_id === auth.user.repId),
  })),
);

const columns = [
  { name: 'id', label: '#', field: 'id', align: 'left', sortable: true },
  { name: 'rep_name', label: 'المندوب', field: 'rep_name', align: 'left', sortable: true },
  { name: 'forecast_date', label: 'تاريخ الجولة', field: 'forecast_date', align: 'left', sortable: true },
  { name: 'items_count', label: 'الأصناف', field: 'items_count', align: 'left' },
  { name: 'proposed_qty', label: 'المقترح', field: 'proposed_qty', align: 'left', format: fmt },
  { name: 'approved_qty', label: 'المعتمد', field: 'approved_qty', align: 'left', format: (v) => (Number(v) ? fmt(v) : '—') },
  { name: 'carried_qty', label: 'المترحّل', field: 'carried_qty', align: 'left', format: (v) => (Number(v) ? fmt(v) : '—') },
  { name: 'unapproved_qty', label: 'غير معتمد', field: 'unapproved_qty', align: 'left', format: (v) => (v === null ? '—' : fmt(v)) },
  { name: 'status', label: 'الحالة', field: 'status', align: 'left' },
  { name: 'voucher', label: 'إذن الصرف', field: 'converted_issue_voucher_id', align: 'left' },
  { name: 'actions', label: '', align: 'left' },
];

async function load() {
  loading.value = true;
  try {
    const params = {};
    if (filters.from) params.from = filters.from;
    if (filters.to) params.to = filters.to;
    if (filters.status) params.status = filters.status;
    if (filters.rep_id) params.rep_id = filters.rep_id;

    const { data } = await http.get('/forecasts', { params });
    rows.value = data.rows;
    stats.value = data.stats;
    reps.value = data.reps;
  } catch (error) {
    $q.notify({ type: 'negative', message: apiError(error, 'تعذر تحميل الفوركاست') });
  } finally {
    loading.value = false;
  }
}

function resetFilters() {
  filters.from = '';
  filters.to = '';
  filters.status = null;
  filters.rep_id = null;
  load();
}

onMounted(load);
</script>
