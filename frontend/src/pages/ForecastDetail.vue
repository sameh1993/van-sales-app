<template>
  <div v-if="loading" class="q-pa-xl text-center">
    <q-spinner color="primary" size="42px" />
    <div class="text-caption text-grey-7 q-mt-sm">جاري تحميل الفوركاست...</div>
  </div>

  <div v-else-if="!detail" class="text-center q-pa-xl">
    <q-icon name="search_off" size="48px" color="grey-6" />
    <div class="text-h6 q-mt-sm">الفوركاست غير موجود</div>
    <q-btn class="q-mt-md" color="primary" label="رجوع للقائمة" :to="{ name: 'forecasts' }" no-caps />
  </div>

  <div v-else>
    <div class="row items-center justify-between q-mb-md q-gutter-sm">
      <div>
        <q-btn flat dense icon="arrow_forward" label="الفوركاست" no-caps :to="{ name: 'forecasts' }" />
        <div class="text-h5 text-weight-bold q-mt-xs"> فوركاست #{{ forecast.id }}</div>
        <div class="text-caption text-grey-7">
          {{ forecast.rep_name }} · {{ forecast.warehouse_name }} ·
          <span class="num">{{ forecast.forecast_date }}</span>
        </div>
      </div>

      <div class="row q-gutter-sm items-center">
        <StatusChip :status="forecast.status" />
        <q-btn
          v-if="detail.canEdit"
          outline
          color="primary"
          icon="edit"
          no-caps
          label="تعديل"
          :to="{ name: 'forecast-edit', params: { id: forecast.id } }"
        />
        <q-btn
          v-if="forecast.converted_issue_voucher_id && forecast.voucher_status === 'converted' && canConfirmVoucher"
          color="positive"
          icon="input"
          no-caps
          label="تأكيد الاستلام"
          :loading="accepting"
          @click="confirmVoucher"
        />
        <q-btn
          v-if="forecast.converted_issue_voucher_id && forecast.voucher_status === 'converted' && canCancelVoucher"
          color="negative"
          icon="block"
          no-caps
          label="إلغاء الإذن"
          :loading="rejecting"
          @click="cancelVoucher"
        />
      </div>3
    </div>
    
    <q-banner v-if="forecast.carried_to_forecast_id" rounded class="bg-amber-1 text-dark q-mb-md">
      <template #avatar><q-icon name="north_east" color="warning" /></template>
      فاقد هذا الفوركاست اتورّث في فوركاست أحدث.
      <a class="text-primary text-weight-bold" :href="`/app/forecasts/${forecast.carried_to_forecast_id}`">
        فوركاست #{{ forecast.carried_to_forecast_id }}
      </a>
    </q-banner>

    <q-banner
      v-if="forecast.converted_issue_voucher_id && forecast.voucher_status === 'draft'"
      rounded
      class="bg-blue-1 text-dark q-mb-md"
    >
      <template #avatar><q-icon name="receipt_long" color="info" /></template>
      إذن الصرف #{{ forecast.converted_issue_voucher_id }} لسه مسودة — الفاقد بيتحسب بعد صرف الإذن الفعلي.
    </q-banner>

    <!-- كروت ملخص -->
    <div class="row q-col-gutter-md q-mb-md">
      <div class="col-6 col-md-3">
        <StatCard label="إجمالي الطلب (المقترح + المترحّل)" icon="inventory_2" :value="fmt(totals.requested)" />
      </div>
      <div class="col-6 col-md-3">
        <StatCard label="المعتمد" icon="done_all" :value="fmt(totals.approved)" />
      </div>
      <div class="col-6 col-md-3">
        <StatCard label="المصروف فعليًا" icon="local_shipping" :value="fmt(totals.issued)" />
      </div>
      <div class="col-6 col-md-3">
        <StatCard
          label="الفاقد"
          icon="trending_up"
          :value="totals.lost === null ? '—' : fmt(totals.lost)"
          :highlight="totals.lost !== null && Number(totals.lost) > 0"
        >
          <div v-if="totals.lost === null" class="text-caption text-grey-7 q-mt-xs">بيتحسب بعد اعتماد/رفض الفوركاست</div>
        </StatCard>
      </div>
    </div>

    <!-- الأصناف -->
    <q-card flat bordered>
      <q-card-section class="row items-center justify-between">
        <div class="text-subtitle1 text-weight-bold">
          <q-icon name="list_alt" class="q-ml-xs" /> أصناف الفوركاست
          <span class="text-caption text-grey-7">({{ itemRows.length }})</span>
        </div>
        <a
          v-if="forecast.converted_issue_voucher_id"
          class="text-primary text-caption"
          :href="`/issue-vouchers/${forecast.converted_issue_voucher_id}`"
        >
          فتح إذن الصرف #{{ forecast.converted_issue_voucher_id }}
        </a>
      </q-card-section>

      <q-table
        :rows="itemRows"
        :columns="itemColumns"
        row-key="item_id"
        dense
        flat
        separator="horizontal"
        :pagination="{ rowsPerPage: 0 }"
        hide-bottom
        no-data-label="لا توجد أصناف"
      >
        <template #body-cell-name="props">
          <q-td :props="props">
            <div class="text-weight-bold">{{ props.row.name }}</div>
            <div class="text-caption text-grey-7 num">{{ props.row.sku }}</div>
          </q-td>
        </template>

        <template #body-cell-lost_qty="props">
          <q-td :props="props">
            <span v-if="props.row.lost_qty === null" class="text-grey-6">—</span>
            <span v-else class="num text-weight-bold" :class="Number(props.row.lost_qty) ? 'text-negative' : 'text-grey-7'">
              {{ fmt(props.row.lost_qty) }}
            </span>
          </q-td>
        </template>

        <template #body-cell-available="props">
          <q-td :props="props">
            <span v-if="detail.canApprove" class="num">{{ fmt(props.row.available) }}</span>
            <span v-else class="text-grey-6">—</span>
          </q-td>
        </template>
      </q-table>
    </q-card>

    <!-- الاعتماد -->
    <q-card v-if="detail.canApprove" flat bordered class="q-mt-md">
      <q-card-section>
        <div class="text-subtitle1 text-weight-bold">
          <q-icon name="verified" class="q-ml-xs" /> اعتماد كمية الصرف
        </div>
        <div class="text-caption text-grey-7 q-mt-xs">
          الكمية المنصرفة بتتحدد من الرصيد المتاح في المخزن الرئيسي، ومينفعش تزيد عنه.
          الفاقد = (المقترح + المترحّل) − المصروف.
        </div>

        <div class="row q-gutter-sm q-mt-md">
          <q-btn color="primary" icon="done_all" label="اعتماد الفوركاست" no-caps @click="openApprove" />
          <q-btn outline color="negative" icon="block" label="رفض الفوركاست" no-caps :loading="rejecting" @click="reject" />
        </div>
      </q-card-section>
    </q-card>

    <!-- مربع الاعتماد -->
    <q-dialog v-model="approveOpen" persistent>
      <q-card style="width: 960px; max-width: 95vw">
        <q-card-section class="row items-center justify-between">
          <div class="text-h6">اعتماد فوركاست #{{ forecast.id }} — {{ forecast.rep_name }}</div>
          <q-btn flat round dense icon="close" @click="approveOpen = false" />
        </q-card-section>

        <q-separator />

        <q-card-section class="q-pa-none">
          <div class="table-responsive">
            <table class="q-table q-table--dense full-width">
              <thead>
                <tr>
                  <th class="text-right">الصنف</th>
                  <th>إجمالي الطلب</th>
                  <th>المتاح بالمخزن</th>
                  <th style="width: 150px">الكمية المنصرفة</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in itemRows" :key="row.item_id">
                  <td class="text-right">
                    <div class="text-weight-bold">{{ row.name }}</div>
                    <div class="text-caption text-grey-7 num">{{ row.sku }}</div>
                  </td>
                  <td class="num">{{ fmt(row.requested_qty) }}</td>
                  <td class="num">{{ fmt(row.available) }}</td>
                  <td>
                    <q-input
                      v-model.number="approveQty[row.item_id]"
                      type="number"
                      dense
                      outlined
                      min="0"
                      :max="row.available"
                      step="0.01"
                      input-class="num"
                    />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </q-card-section>

        <q-separator />

        <q-card-section>
          <div v-if="approveError" class="text-negative text-caption q-mb-sm">{{ approveError }}</div>
          <div v-else class="row justify-end q-gutter-sm">
            <q-btn flat label="إلغاء" no-caps @click="approveOpen = false" />
            <q-btn
              color="primary"
              label="تأكيد اذن الصرف"
              no-caps
              :loading="approving"
              :disable="!!approveError"
              @click="approve"
            />
          </div>
        </q-card-section>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useQuasar } from 'quasar';
import http, { apiError } from '@/api/http';
import StatCard from '@/components/StatCard.vue';
import StatusChip from '@/components/StatusChip.vue';

const props = defineProps({ id: { type: [String, Number], required: true } });

const $q = useQuasar();

const loading = ref(true);
const detail = ref(null);
const approveOpen = ref(false);
const approving = ref(false);
const rejecting = ref(false);
const accepting = ref(false);
const approveQty = reactive({});

const forecast = computed(() => (detail.value ? detail.value.forecast : null));
const items = computed(() => (detail.value ? detail.value.items : []));
const canConfirmVoucher = computed(() => Boolean(detail.value?.canConfirmVoucher));
const canCancelVoucher = computed(() => Boolean(detail.value?.canCancelVoucher));
const issuedQty = computed(() => (detail.value ? detail.value.issuedQty : {}));
const stockAvailable = computed(() => (detail.value ? detail.value.stockAvailable : {}));

const isFinal = computed(
  () => !!forecast.value && ['converted', 'rejected'].includes(forecast.value.status),
);

const fmt = (value) => Number(value || 0).toLocaleString('en-US', { maximumFractionDigits: 2 });

const itemRows = computed(() =>
  items.value.map((item) => {
    const issued = Number(issuedQty.value[item.item_id] || 0);
    const requested = Number(item.proposed_qty) + Number(item.carried_qty);
    return {
      ...item,
      requested_qty: requested,
      issued_qty: issued,
      available: Number(stockAvailable.value[item.item_id] || 0),
      lost_qty: isFinal.value ? Math.max(requested - issued, 0) : null,
    };
  }),
);

const totals = computed(() =>
  itemRows.value.reduce(
    (sum, row) => ({
      requested: sum.requested + Number(row.requested_qty || 0),
      approved: sum.approved + Number(row.approved_qty || 0),
      issued: sum.issued + Number(row.issued_qty || 0),
      lost: sum.lost === null ? null : sum.lost + Number(row.lost_qty || 0),
    }),
    { requested: 0, approved: 0, issued: 0, lost: isFinal.value ? 0 : null },
  ),
);

const itemColumns = computed(() => {
  const columns = [
    { name: 'name', label: 'الصنف', field: 'name', align: 'left' },
    { name: 'proposed_qty', label: 'المقترح', field: 'proposed_qty', align: 'left', format: fmt },
    { name: 'carried_qty', label: 'المترحّل', field: 'carried_qty', align: 'left', format: fmt },
    { name: 'requested_qty', label: 'إجمالي الطلب', field: 'requested_qty', align: 'left', format: fmt },
    { name: 'approved_qty', label: 'المعتمد', field: 'approved_qty', align: 'left', format: (v) => (v === null ? '—' : fmt(v)) },
    { name: 'issued_qty', label: 'المصروف', field: 'issued_qty', align: 'left', format: fmt },
  ];

  if (detail.value && detail.value.canApprove) {
    columns.push({ name: 'available', label: 'المتاح بالمخزن', field: 'available', align: 'left' });
  }

  columns.push({ name: 'lost_qty', label: 'الفاقد', field: 'lost_qty', align: 'left' });
  return columns;
});

const approveError = computed(() => {
  if (!detail.value) return '';
  let positive = 0;

  for (const row of itemRows.value) {
    const qty = Number(approveQty[row.item_id] ?? 0);
    if (!Number.isFinite(qty) || qty < 0) return `الكمية غير صالحة للصنف "${row.name}"`;
    if (qty > row.available) return `الكمية أكبر من المتاح للصنف "${row.name}" — المتاح: ${fmt(row.available)}`;
    if (qty > 0) positive += 1;
  }

  return positive === 0 ? 'لازم تعتمد كمية موجبة لصنف واحد على الأقل' : '';
});

async function load() {
  loading.value = true;
  try {
    const { data } = await http.get(`/forecasts/${props.id}`);
    detail.value = data;
  } catch (error) {
    detail.value = null;
    $q.notify({ type: 'negative', message: apiError(error, 'تعذر تحميل الفوركاست') });
  } finally {
    loading.value = false;
  }
}

function openApprove() {
  itemRows.value.forEach((row) => {
    const suggested = Math.min(Number(row.requested_qty || 0), Number(row.available || 0));
    approveQty[row.item_id] = suggested > 0 ? suggested : 0;
  });
  approveOpen.value = true;
}

async function approve() {
  if (approveError.value) return;
  approving.value = true;

  try {
    const payload = {
      item_id: itemRows.value.map((row) => row.item_id),
      approved_qty: itemRows.value.map((row) => Number(approveQty[row.item_id] ?? 0)),
    };

    const { data } = await http.post(`/forecasts/${forecast.value.id}/approve`, payload);
    approveOpen.value = false;
    $q.notify({ type: 'positive', message: data.message });
    await load();
  } catch (error) {
    $q.notify({ type: 'negative', message: apiError(error, 'تعذر اعتماد الفوركاست'), timeout: 6000 });
  } finally {
    approving.value = false;
  }
}

function reject() {
  $q.dialog({
    title: 'رفض الفوركاست',
    message: `متأكد من رفض فوركاست #${forecast.value.id} للمندوب ${forecast.value.rep_name}؟ الرفض نهائي ومش ممكن التراجع عنه.`,
    cancel: { label: 'إلغاء', flat: true, noCaps: true },
    ok: { label: 'رفض', color: 'negative', noCaps: true },
    persistent: true,
  }).onOk(async () => {
    rejecting.value = true;
    try {
      const { data } = await http.post(`/forecasts/${forecast.value.id}/reject`);
      $q.notify({ type: 'positive', message: data.message });
      await load();
    } catch (error) {
      $q.notify({ type: 'negative', message: apiError(error, 'تعذر رفض الفوركاست') });
    } finally {
      rejecting.value = false;
    }
  });
}

async function confirmVoucher() {
  if (!forecast.value?.converted_issue_voucher_id) return;
  accepting.value = true;
  try {
    const { data } = await http.post(
      `/forecasts/${forecast.value.id}/confirm-voucher`,
      {},
    );
    $q.notify({ type: 'positive', message: data.message || 'تم تأكيد الاستلام وإضافة الأصناف لمخزنك' });
    accepting.value = false;
    await load();
  } catch (error) {
    accepting.value = false;
    $q.notify({ type: 'negative', message: apiError(error, 'تعذر تأكيد الاستلام'), timeout: 6000 });
  }
}

async function cancelVoucher() {
  if (!forecast.value?.converted_issue_voucher_id) return;
  const reason = prompt('السبب في إلغاء الإذن:');
  rejecting.value = true;
  try {
    const { data } = await http.post(
      `/forecasts/${forecast.value.id}/cancel-voucher`,
      { reason },
    );
    $q.notify({ type: 'positive', message: data.message || 'تم إلغاء الإذن وإرجاع الأصناف للمخزن الرئيسي' });
    rejecting.value = false;
    await load();
  } catch (error) {
    rejecting.value = false;
    $q.notify({ type: 'negative', message: apiError(error, 'تعذر إلغاء الإذن'), timeout: 6000 });
  }
}

onMounted(load);
</script>
