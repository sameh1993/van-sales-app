<template>
  <div>
    <q-btn flat dense icon="arrow_forward" label="كل الزيارات" no-caps :to="{ name: 'visits' }" />
    <div v-if="loading" class="q-pa-xl text-center"><q-spinner color="primary" size="40px" /></div>
    <q-banner v-else-if="error" rounded class="bg-red-1 text-negative q-my-md">{{ error }}</q-banner>
    <template v-else-if="data">
      <div class="row items-center justify-between q-mt-sm q-mb-md q-gutter-sm">
        <div>
          <div class="text-h5 text-weight-bold">{{ data.visit.customer_name }} <q-badge v-if="data.visit.is_urgent" color="orange-9" label="عاجلة" /></div>
          <div class="text-caption text-grey-7">
            {{ data.visit.visit_no }} · {{ data.visit.rep_name }} · {{ dateLabel }}
            <template v-if="data.visit.checkin_distance_m !== null && data.visit.checkin_distance_m !== undefined">
              · المسافة عند البدء <span class="num">{{ Math.round(Number(data.visit.checkin_distance_m)) }} م</span>
            </template>
          </div>
        </div>
        <q-badge :color="statusColor" :label="statusLabel" />
      </div>
      <q-banner v-if="canStart && data.location?.required" rounded class="bg-blue-1 text-dark q-mb-md">
        <template #avatar><q-icon name="my_location" color="primary" /></template>
        يتطلب بدء هذه الزيارة التواجد في نطاق {{ data.location.radiusM }} متر من موقع العميل.
      </q-banner>
      <q-banner v-if="actionError" rounded class="bg-red-1 text-negative q-mb-md">{{ actionError }}</q-banner>
      <q-banner v-if="data.visit.notes" rounded class="bg-blue-1 q-mb-md">{{ data.visit.notes }}</q-banner>
      <div class="row q-gutter-sm q-mb-md">
        <q-btn v-if="canStart" color="primary" icon="play_arrow" label="بدء الزيارة" no-caps :loading="busy" @click="startVisit" />
        <q-btn v-if="canWork" color="primary" icon="point_of_sale" label="فاتورة بيع" no-caps :to="{ name: 'invoice-new', query: { visit_id: data.visit.id, customer_id: data.visit.customer_id } }" />
        <q-btn v-if="canWork" outline color="positive" icon="payments" label="تسجيل تحصيل" no-caps @click="collectionDialog = true" />
        <q-btn v-if="canWork" outline color="orange-9" icon="assignment_return" label="تسجيل مرتجع" no-caps @click="returnDialog = true" />
        <q-btn v-if="canSchedule && data.visit.status === 'scheduled'" outline color="secondary" icon="edit_calendar" label="تعديل الموعد" no-caps @click="openReschedule" />
        <q-btn v-if="canCancel" flat color="negative" icon="event_busy" label="إلغاء الزيارة" no-caps @click="cancelVisit" />
        <q-btn v-if="canWork" color="positive" icon="task_alt" label="إقفال وترحيل الزيارة" no-caps :loading="busy" @click="closeVisit" />
      </div>

      <q-card flat bordered class="q-mb-md"><q-card-section class="text-subtitle1 text-weight-bold">الفواتير</q-card-section><q-separator />
        <q-list v-if="data.invoices.length" separator><q-item v-for="inv in data.invoices" :key="inv.id"><q-item-section><q-item-label>{{ inv.invoice_no }}</q-item-label><q-item-label caption>{{ inv.payment_type === 'cash' ? 'كاش' : 'آجل' }} · {{ inv.payment_status || inv.status }}</q-item-label></q-item-section><q-item-section side>{{ money(inv.grand_total) }} ج.م</q-item-section><q-item-section side><q-badge :label="docStatus(inv.status)" /></q-item-section></q-item></q-list><q-card-section v-else class="text-grey-7">لا توجد فواتير مسجلة في الزيارة.</q-card-section>
      </q-card>
      <q-card flat bordered class="q-mb-md"><q-card-section class="text-subtitle1 text-weight-bold">المرتجعات</q-card-section><q-separator />
        <q-list v-if="data.returns.length" separator><q-item v-for="ret in data.returns" :key="ret.id"><q-item-section><q-item-label>{{ ret.return_no }} · {{ ret.invoice_no }}</q-item-label><q-item-label caption>{{ docStatus(ret.status) }}</q-item-label></q-item-section><q-item-section side>{{ money(ret.grand_total) }} ج.م</q-item-section></q-item></q-list><q-card-section v-else class="text-grey-7">لا توجد مرتجعات مسجلة.</q-card-section>
      </q-card>
      <q-card flat bordered><q-card-section class="text-subtitle1 text-weight-bold">التحصيلات</q-card-section><q-separator />
        <q-list v-if="data.receipts.length" separator><q-item v-for="r in data.receipts" :key="r.id"><q-item-section><q-item-label>{{ r.receipt_no }}</q-item-label><q-item-label caption>{{ docStatus(r.status) }} · موزع: {{ money(r.allocated_amount) }}</q-item-label></q-item-section><q-item-section side>{{ money(r.amount) }} ج.م</q-item-section></q-item></q-list><q-card-section v-else class="text-grey-7">لا توجد تحصيلات مسجلة.</q-card-section>
      </q-card>
    </template>

    <q-dialog v-model="collectionDialog" persistent><q-card style="width:540px;max-width:95vw"><q-card-section class="text-h6">تسجيل تحصيل</q-card-section><q-card-section class="q-gutter-md">
      <q-select v-model="receipt.invoiceIds" :options="openInvoiceOptions" emit-value map-options multiple use-chips label="تخصيص على الفواتير" outlined />
      <q-input v-model="receipt.amount" type="number" min="0.01" step="0.01" label="المبلغ الإجمالي" outlined />
      <div v-for="invoiceId in receipt.invoiceIds" :key="invoiceId" class="row items-center q-gutter-sm">
        <div class="col">{{ invoiceLabel(invoiceId) }}</div>
        <q-input v-model="receipt.allocations[invoiceId]" class="col-5" type="number" min="0" step="0.01" label="التخصيص" outlined dense />
      </div>
      <q-input v-model="receipt.notes" label="ملاحظات" outlined maxlength="255" />
      <q-banner v-if="dialogError" dense class="bg-red-1 text-negative">{{ dialogError }}</q-banner>
    </q-card-section><q-card-actions align="left"><q-btn flat label="رجوع" v-close-popup/><q-btn color="primary" label="حفظ التحصيل" :loading="busy" @click="saveCollection" /></q-card-actions></q-card></q-dialog>

    <q-dialog v-model="returnDialog" persistent><q-card style="width:540px;max-width:95vw"><q-card-section class="text-h6">تسجيل مرتجع</q-card-section><q-card-section class="q-gutter-md">
      <q-select v-model="returnForm.invoiceId" :options="returnInvoiceOptions" emit-value map-options label="الفاتورة الأصلية" outlined @update:model-value="returnForm.lineId = null" />
      <q-select v-model="returnForm.lineId" :options="returnLineOptions" emit-value map-options label="الصنف" outlined />
      <q-input v-model="returnForm.qty" type="number" min="0.01" step="0.01" label="الكمية المرتجعة" outlined />
      <q-input v-model="returnForm.notes" label="ملاحظات" outlined maxlength="255" />
      <q-banner v-if="dialogError" dense class="bg-red-1 text-negative">{{ dialogError }}</q-banner>
    </q-card-section><q-card-actions align="left"><q-btn flat label="رجوع" v-close-popup/><q-btn color="orange-9" label="حفظ المرتجع" :loading="busy" @click="saveReturn" /></q-card-actions></q-card></q-dialog>

    <q-dialog v-model="rescheduleDialog" persistent><q-card style="width:500px;max-width:95vw"><q-card-section class="text-h6">تعديل موعد الزيارة</q-card-section><q-card-section><q-input v-model="newScheduledFor" type="datetime-local" label="الموعد الجديد" outlined /><q-banner v-if="dialogError" dense class="bg-red-1 text-negative q-mt-md">{{ dialogError }}</q-banner></q-card-section><q-card-actions align="left"><q-btn flat label="رجوع" v-close-popup/><q-btn color="primary" label="حفظ" :loading="busy" @click="saveReschedule" /></q-card-actions></q-card></q-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuasar } from 'quasar';
import { useAuthStore } from '@/stores/auth';
import http, { apiError } from '@/api/http';
import { getCurrentPosition } from '@/api/geolocation';

const props = defineProps({ id: { type: String, required: true } });
const route = useRoute(); const router = useRouter(); const $q = useQuasar(); const auth = useAuthStore();
const data = ref(null); const loading = ref(true); const busy = ref(false); const error = ref(''); const actionError = ref(''); const dialogError = ref('');
const collectionDialog = ref(false); const returnDialog = ref(false); const rescheduleDialog = ref(false);
const receipt = ref({ invoiceIds: [], allocations: {}, amount: '', notes: '', clientUuid: crypto.randomUUID() });
const returnForm = ref({ invoiceId: null, lineId: null, qty: '', notes: '', clientUuid: crypto.randomUUID() });
const newScheduledFor = ref('');
const id = computed(() => Number(props.id || route.params.id));
const canSchedule = computed(() => auth.canManageTeamVisitsInApp);
const canWork = computed(() => auth.canCreateInvoice && data.value?.visit.status === 'open');
const canStart = computed(() => auth.canCreateInvoice && data.value?.visit.status === 'scheduled');
const canCancel = computed(() => (auth.canScheduleVisits || auth.canCreateInvoice) && ['scheduled','open'].includes(data.value?.visit.status) && !data.value?.invoices.some((x) => x.status !== 'cancelled') && !data.value?.returns.some((x) => x.status !== 'cancelled') && !data.value?.receipts?.length);
const statusLabel = computed(() => ({ scheduled: 'مجدولة', open: 'جارية', completed: 'مكتملة', cancelled: 'ملغاة' })[data.value?.visit.status] || '');
const statusColor = computed(() => ({ scheduled: 'orange-8', open: 'teal', completed: 'positive', cancelled: 'grey-7' })[data.value?.visit.status] || 'grey');
const dateLabel = computed(() => { const v = data.value?.visit; return String(v?.scheduled_for || v?.visit_date || '').replace('T',' ').slice(0,16); });
const openInvoiceOptions = computed(() => (data.value?.openInvoices || []).map((x) => ({ label: `${x.invoice_no} · متبقي ${money(x.remaining_amount)} ج.م`, value: x.id })));
const returnInvoiceOptions = computed(() => [...new Map((data.value?.returnableLines || []).filter((x) => Number(x.remaining_qty) > 0).map((x) => [x.invoice_id, { label: x.invoice_no, value: x.invoice_id }])).values()]);
const returnLineOptions = computed(() => (data.value?.returnableLines || []).filter((x) => Number(x.invoice_id) === Number(returnForm.value.invoiceId) && Number(x.remaining_qty) > 0).map((x) => ({ label: `${x.name} · متاح ${x.remaining_qty} ${x.sale_unit}`, value: x.invoice_item_id })));
function money(v) { return new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v || 0)); }
function docStatus(s) { return ({ draft: 'مسودة بانتظار الإقفال', active: 'مرحّل', posted: 'مرحّل', cancelled: 'ملغي' })[s] || s; }
function invoiceLabel(invoiceId) { return openInvoiceOptions.value.find((x) => Number(x.value) === Number(invoiceId))?.label || ''; }
async function load() { loading.value = true; error.value = ''; try { const { data: result } = await http.get(`/visits/${id.value}`); data.value = result; } catch (e) { error.value = apiError(e, 'تعذر تحميل تفاصيل الزيارة'); } finally { loading.value = false; } }
async function mutate(path, payload = {}) { busy.value = true; dialogError.value = ''; try { await http.post(`/visits/${id.value}/${path}`, payload); await load(); collectionDialog.value = false; returnDialog.value = false; $q.notify({ type: 'positive', message: 'تم حفظ العملية كمسودة للزيارة' }); return true; } catch (e) { dialogError.value = apiError(e, 'تعذر تنفيذ العملية'); return false; } finally { busy.value = false; } }
async function startVisit() {
  busy.value = true; actionError.value = '';
  try {
    const payload = data.value?.location?.required ? await getCurrentPosition() : {};
    await http.post(`/visits/${id.value}/start`, payload);
    await load();
  } catch (e) {
    actionError.value = e?.response ? apiError(e, 'تعذر بدء الزيارة') : (e?.message || 'تعذر بدء الزيارة');
  } finally {
    busy.value = false;
  }
}
async function closeVisit() { $q.dialog({ title: 'إقفال الزيارة', message: 'سيتم ترحيل الفواتير والمرتجعات والتحصيلات المسجلة معًا. هل تريد المتابعة؟', cancel: true, ok: { label: 'إقفال وترحيل', color: 'positive' }, persistent: true }).onOk(async () => { busy.value = true; try { await http.post(`/visits/${id.value}/close`); await load(); $q.notify({ type: 'positive', message: 'تم إقفال الزيارة وترحيلها' }); } catch (e) { error.value = apiError(e, 'تعذر إقفال الزيارة'); } finally { busy.value = false; } }); }
async function cancelVisit() { $q.dialog({ title: 'إلغاء الزيارة', message: 'تأكيد إلغاء الزيارة؟', cancel: true, ok: { label: 'إلغاء الزيارة', color: 'negative' } }).onOk(async () => { busy.value = true; try { await http.post(`/visits/${id.value}/cancel`); await load(); } catch (e) { error.value = apiError(e, 'تعذر إلغاء الزيارة'); } finally { busy.value = false; } }); }
async function saveCollection() { if (!receipt.value.invoiceIds.length) return (dialogError.value = 'اختر فاتورة واحدة على الأقل'); const allocations = receipt.value.invoiceIds.map((invoiceId) => ({ invoice_id: invoiceId, amount: receipt.value.allocations[invoiceId] || '0' })); if (await mutate('collections', { customer_id: data.value.visit.customer_id, amount: receipt.value.amount, notes: receipt.value.notes, allocations, client_uuid: receipt.value.clientUuid })) receipt.value = { invoiceIds: [], allocations: {}, amount: '', notes: '', clientUuid: crypto.randomUUID() }; }
async function saveReturn() { if (!returnForm.value.invoiceId || !returnForm.value.lineId) return (dialogError.value = 'اختر الفاتورة والصنف'); if (await mutate('returns', { invoice_id: returnForm.value.invoiceId, items: [{ invoice_item_id: returnForm.value.lineId, qty: returnForm.value.qty }], notes: returnForm.value.notes, client_uuid: returnForm.value.clientUuid })) returnForm.value = { invoiceId: null, lineId: null, qty: '', notes: '', clientUuid: crypto.randomUUID() }; }
function openReschedule() { dialogError.value = ''; newScheduledFor.value = String(data.value?.visit?.scheduled_for || '').replace(' ', 'T').slice(0, 16); rescheduleDialog.value = true; }
async function saveReschedule() { busy.value = true; dialogError.value = ''; try { await http.put(`/visits/${id.value}/schedule`, { scheduled_for: newScheduledFor.value }); rescheduleDialog.value = false; await load(); } catch (e) { dialogError.value = apiError(e, 'تعذر تعديل الموعد'); } finally { busy.value = false; } }
onMounted(load);
</script>
