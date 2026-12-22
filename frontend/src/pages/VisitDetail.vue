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
        <q-btn v-if="canWork" outline color="positive" icon="payments" label="تسجيل تحصيل" no-caps @click="openNewCollection" />
        <q-btn v-if="canWork" outline color="orange-9" icon="assignment_return" label="تسجيل مرتجع" no-caps @click="openNewReturn" />
        <q-btn v-if="canSchedule && data.visit.status === 'scheduled'" outline color="secondary" icon="edit_calendar" label="تعديل الموعد" no-caps @click="openReschedule" />
        <q-btn v-if="canCancel" flat color="negative" icon="event_busy" label="إلغاء الزيارة" no-caps @click="cancelVisit" />
        <q-btn v-if="canWork" color="positive" icon="task_alt" label="إقفال وترحيل الزيارة" no-caps :loading="busy" @click="closeVisit" />
      </div>

      <q-card flat bordered class="q-mb-md">
        <q-card-section class="text-subtitle1 text-weight-bold">الفواتير</q-card-section>
        <q-separator />

        <div v-if="visibleInvoices.length">
          <div v-for="inv in visibleInvoices" :key="inv.id" class="invoice-block">
            <div class="row items-start justify-between q-gutter-sm q-mb-sm">
              <div>
                <div class="text-weight-bold">{{ inv.invoice_no }}</div>
                <div class="text-caption text-grey-7">
                  {{ inv.payment_type === 'cash' ? 'نقدي' : 'آجل' }}
                  <span v-if="inv.payment_status"> · {{ inv.payment_status }}</span>
                </div>
              </div>
              <div class="column items-end q-gutter-xs">
                <q-badge :label="docStatus(inv.status)" />
                <div v-if="canWork && ['draft', 'active'].includes(inv.status)" class="row q-gutter-xs">
                  <q-btn
                    dense
                    outline
                    size="sm"
                    color="primary"
                    icon="edit"
                    label="تعديل"
                    no-caps
                    :to="{ name: 'invoice-edit', params: { id: inv.id }, query: { visit_id: data.visit.id } }"
                  />
                  <q-btn
                    v-if="inv.status === 'draft'"
                    dense
                    outline
                    size="sm"
                    color="negative"
                    icon="delete"
                    no-caps
                    :loading="busy"
                    @click="confirmCancelInvoice(inv)"
                  />
                </div>
              </div>
            </div>

            <div class="invoice-lines-scroll">
              <table class="visit-invoice-table">
                <thead>
                  <tr>
                    <th class="text-right">الصنف</th>
                    <th class="text-center">الكمية</th>
                    <th class="text-center">السعر</th>
                    <th class="text-center">الخصم</th>
                    <th class="text-center">الإجمالي</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="line in (inv.lines || [])" :key="line.id">
                    <td class="text-right">
                      <span class="text-weight-medium">{{ line.item_name }}</span>
                      <q-badge
                        v-if="Number(line.is_bonus) === 1"
                        color="orange-7"
                        text-color="white"
                        label="بونص"
                        class="q-mr-xs"
                      />
                    </td>
                    <td class="text-center">
                      {{ fmtQty(line.qty) }}
                      <span class="text-caption text-grey-7">{{ line.sale_unit || '' }}</span>
                    </td>
                    <td class="text-center">{{ money(line.unit_price) }}</td>
                    <td class="text-center">
                      <span v-if="Number(line.discount || 0) > 0" class="text-negative">
                        {{ money(line.discount) }}
                      </span>
                      <span v-else class="text-grey-6">—</span>
                    </td>
                    <td class="text-center text-weight-bold">{{ money(line.line_total) }}</td>
                  </tr>
                  <tr v-if="!(inv.lines || []).length">
                    <td colspan="5" class="text-center text-grey-7 q-pa-sm">لا توجد أصناف</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="invoice-total-footer">
              <span class="text-weight-bold">إجمالي الفاتورة</span>
              <span class=" text-weight-bolder total-value">{{ money(inv.grand_total) }} <span class="text-caption text-weight-medium">ج.م</span></span>
            </div>
          </div>
        </div>

        <q-card-section v-else class="text-grey-7">لا توجد فواتير مسجلة في الزيارة.</q-card-section>
      </q-card>
      <q-card flat bordered class="q-mb-md">
        <q-card-section class="text-subtitle1 text-weight-bold">المرتجعات</q-card-section>
        <q-separator />

        <div v-if="data.returns.length">
          <div v-for="ret in data.returns" :key="ret.id" class="invoice-block">
            <div class="row items-start justify-between q-gutter-sm q-mb-sm">
              <div>
                <div class="text-weight-bold">{{ ret.return_no }}</div>
                <div class="text-caption text-grey-7">
                  فاتورة: {{ ret.invoice_no }} · {{ docStatus(ret.status) }}
                </div>
              </div>
              <div class="column items-end q-gutter-xs">
                <q-btn
                  v-if="canWork && ret.status !== 'cancelled'"
                  dense
                  outline
                  size="sm"
                  color="primary"
                  icon="edit"
                  label="تعديل"
                  no-caps
                  @click="openEditReturn(ret)"
                />
              </div>
            </div>

            <div class="invoice-lines-scroll">
              <table class="visit-invoice-table">
                <thead>
                  <tr>
                    <th class="text-right">الصنف</th>
                    <th class="text-center">الكمية</th>
                    <th class="text-center">السعر</th>
                    <th class="text-center">الإجمالي</th>
                    <th class="text-center"></th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="line in (ret.lines || [])" :key="line.id">
                    <td class="text-right">
                      {{line.item_name}}
                      <!-- <span class="text-weight-medium">{{ line.item_name }}</span> -->
                    </td>
                    <td class="text-center">{{ fmtQty(line.qty) }}</td>
                    <td class="text-center">{{ money(line.unit_price) }}</td>
                    <td class="text-center text-weight-bold">{{ money(line.line_total) }}</td>
                    <td class="text-center">
                      <q-btn
                        v-if="canWork && ret.status !== 'cancelled'"
                        dense
                        size="sm"
                        color="primary"
                        icon="edit"
                        label="تعديل"
                        no-caps
                        @click="modifyReturnLine(ret.id, line.id)"
                      />
                      <q-btn
                        v-if="canWork && ret.status !== 'cancelled'"
                        dense
                        size="sm"
                        color="negative"
                        icon="delete"
                        label="حذف"
                        no-caps
                        @click="deleteReturnLine(ret.id, line.id)"
                      />
                    </td>
                  </tr>
                  <tr v-if="!(ret.lines || []).length">
                    <td colspan="5" class="text-center text-grey-7 q-pa-sm">لا توجد أصناف</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div class="invoice-total-footer">
              <span class="text-weight-bold">إجمالي المرتجع</span>
              <span class="num text-weight-bolder total-value">{{ money(ret.grand_total) }} <span class="text-caption text-weight-medium">ج.م</span></span>
            </div>
          </div>
        </div>

        <q-card-section v-else class="text-grey-7">لا توجد مرتجعات مسجلة.</q-card-section>
      </q-card>
      <q-card flat bordered><q-card-section class="text-subtitle1 text-weight-bold">التحصيلات</q-card-section><q-separator />
        <q-list v-if="data.receipts.length" separator>
          <q-item v-for="r in data.receipts" :key="r.id">
            <q-item-section>
              <q-item-label>{{ r.receipt_no }}</q-item-label>
              <q-item-label caption>{{ docStatus(r.status) }} · موزع: {{ money(r.allocated_amount) }}</q-item-label>
            </q-item-section>
            <q-item-section side>
              <span class="num">{{ money(r.amount) }} ج.م</span>
              <q-btn
                v-if="canWork && r.status !== 'cancelled'"
                dense
                outline
                size="sm"
                color="primary"
                icon="edit"
                label="تعديل"
                no-caps
                class="q-mt-xs"
                @click="openEditCollection(r)"
              />
            </q-item-section>
          </q-item>
        </q-list><q-card-section v-else class="text-grey-7">لا توجد تحصيلات مسجلة.</q-card-section>
      </q-card>
    </template>

    <q-dialog v-model="collectionDialog" persistent><q-card style="width:540px;max-width:95vw"><q-card-section class="text-h6">{{ editingCollectionId ? 'تعديل تحصيل' : 'تسجيل تحصيل' }}</q-card-section><q-card-section class="q-gutter-md">
      <q-select v-model="receipt.invoiceIds" :options="openInvoiceOptions" emit-value map-options multiple use-chips label="تخصيص على الفواتير" outlined />
      <q-input v-model="receipt.amount" type="number" min="0.01" step="0.01" label="المبلغ الإجمالي" outlined />
      <div v-for="invoiceId in receipt.invoiceIds" :key="invoiceId" class="row items-center q-gutter-sm">
        <div class="col">{{ invoiceLabel(invoiceId) }}</div>
        <q-input v-model="receipt.allocations[invoiceId]" class="col-5" type="number" min="0" step="0.01" label="التخصيص" outlined dense />
      </div>
      <q-input v-model="receipt.notes" label="ملاحظات" outlined maxlength="255" />
      <q-banner v-if="dialogError" dense class="bg-red-1 text-negative">{{ dialogError }}</q-banner>
    </q-card-section><q-card-actions align="left"><q-btn flat label="رجوع" v-close-popup/><q-btn color="primary" label="حفظ التحصيل" :loading="busy" @click="saveCollection" /></q-card-actions></q-card></q-dialog>

    <q-dialog v-model="returnDialog" persistent><q-card style="width:540px;max-width:95vw"><q-card-section class="text-h6">{{ editingReturnId ? 'تعديل مرتجع' : 'تسجيل مرتجع' }}</q-card-section><q-card-section class="q-gutter-md">
      <q-select v-model="returnForm.invoiceId" :options="returnInvoiceOptions" emit-value map-options label="الفاتورة الأصلية" outlined :disable="Boolean(editingReturnId)" @update:model-value="returnForm.lineId = null" />
      <q-select v-model="returnForm.lineId" :options="returnLineOptions" emit-value map-options label="الصنف" outlined />
      <q-input v-model="returnForm.qty" type="number" min="0.01" step="0.01" label="الكمية المرتجعة" outlined />
      <q-input v-model="returnForm.notes" label="ملاحظات" outlined maxlength="255" />
      <q-banner v-if="dialogError" dense class="bg-red-1 text-negative">{{ dialogError }}</q-banner>
    </q-card-section><q-card-actions align="left"><q-btn flat label="رجوع" v-close-popup/><q-btn color="orange-9" label="حفظ المرتجع" :loading="busy" @click="saveReturn" /></q-card-actions></q-card></q-dialog>

    <q-dialog v-model="modifyReturnDialog" persistent><q-card style="width:540px;max-width:95vw"><q-card-section class="text-h6">تعديل سطر المرتجع</q-card-section><q-card-section class="q-gutter-md">
      <q-input v-model="modifyReturnForm.newQty" type="number" min="0.01" step="0.01" label="الكمية الجديدة" outlined dense />
      <q-input v-model="modifyReturnForm.notes" label="ملاحظات" outlined maxlength="255" />
      <q-banner v-if="dialogError" dense class="bg-red-1 text-negative">{{ dialogError }}</q-banner>
    </q-card-section><q-card-actions align="left">
      <q-btn flat label="إلغاء" v-close-popup />
      <q-btn color="primary" label="حفظ التعديل" :loading="busyReturnModify" @click="saveModifyReturnLine" />
    </q-card-actions></q-card></q-dialog>

    <q-dialog v-model="rescheduleDialog" persistent><q-card style="width:500px;max-width:95vw"><q-card-section class="text-h6">تعديل موعد الزيارة</q-card-section><q-card-section><q-input v-model="newScheduledFor" type="datetime-local" label="الموعد الجديد" outlined /><q-banner v-if="dialogError" dense class="bg-red-1 text-negative q-mt-md">{{ dialogError }}</q-banner></q-card-section><q-card-actions align="left"><q-btn flat label="رجوع" v-close-popup/><q-btn color="primary" label="حفظ" :loading="busy" @click="saveReschedule" /></q-card-actions></q-card></q-dialog>

    <!-- 1.12.3/2.2: Dialog تعديل سطر الفاتورة -->
    <q-dialog v-model="modifyLineDialog" persistent><q-card style="width:540px;max-width:95vw"><q-card-section class="text-h6">تعديل سطر الفاتورة</q-card-section><q-card-section class="q-gutter-md">
      <q-input v-model="modifyLineForm.itemName" label="الصنف" readonly outlined dense />
      <q-input v-model="modifyLineForm.qty" type="number" min="0.01" step="0.01" label="الكمية" outlined dense />
      <q-input v-model="modifyLineForm.discount" type="number" min="0" step="0.01" label="الخصم" outlined dense />
      <q-banner v-if="dialogError" dense class="bg-red-1 text-negative">{{ dialogError }}</q-banner>
    </q-card-section><q-card-actions align="left"><q-btn flat label="إلغاء" v-close-popup/><q-btn color="primary" label="حفظ التعديل" :loading="busy" @click="saveModifyLine" /></q-card-actions></q-card></q-dialog>

    <!-- 1.12.3/2.2: Dialog إلغاء سطر الفاتورة -->
    <q-dialog v-model="cancelLineDialog" persistent><q-card style="width:540px;max-width:95vw"><q-card-section class="text-h6">إلغاء سطر الفاتورة</q-card-section><q-card-section class="q-gutter-md">
      <q-input v-model="cancelLineForm.itemName" label="الصنف" readonly outlined dense />
      <q-input v-model="cancelLineForm.reason" type="textarea" label="سبب الإلغاء" outlined dense maxlength="255" />
      <q-banner v-if="dialogError" dense class="bg-red-1 text-negative">{{ dialogError }}</q-banner>
    </q-card-section><q-card-actions align="left"><q-btn flat label="إلغاء" v-close-popup/><q-btn color="negative" label="تأكيد الإلغاء" :loading="busy" @click="saveCancelLine" /></q-card-actions></q-card></q-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuasar } from 'quasar';
import { useAuthStore } from '@/stores/auth';
import http, { apiError, uuid } from '@/api/http';
import { getCurrentPosition } from '@/api/geolocation';

const props = defineProps({ id: { type: String, required: true } });
const route = useRoute(); const router = useRouter(); const $q = useQuasar(); const auth = useAuthStore();
const data = ref(null); const loading = ref(true); const busy = ref(false); const error = ref(''); const actionError = ref(''); const dialogError = ref('');
const collectionDialog = ref(false); const returnDialog = ref(false); const rescheduleDialog = ref(false);
const editingCollectionId = ref(null); const editingReturnId = ref(null);
const modifyLineDialog = ref(false); const cancelLineDialog = ref(false);
const receipt = ref({ invoiceIds: [], allocations: {}, amount: '', notes: '', clientUuid: uuid() });
const returnForm = ref({ invoiceId: null, lineId: null, qty: '', notes: '', clientUuid: uuid() });
const modifyReturnForm = ref({ returnId: null, lineId: null, itemId: null, newQty: '' });
const newScheduledFor = ref('');
const modifyLineForm = ref({ invoiceId: null, lineId: null, itemName: '', qty: '', discount: '' });
const cancelLineForm = ref({ invoiceId: null, lineId: null, itemName: '', reason: '' });
const id = computed(() => Number(props.id || route.params.id));
const visibleInvoices = computed(() =>
  (data.value?.invoices || []).filter((inv) => inv.status !== 'cancelled'),
);
const canSchedule = computed(() => auth.canManageTeamVisitsInApp);
const canWork = computed(() => auth.canCreateInvoice && data.value?.visit.status === 'open');
const canModifyLine = computed(() => canWork.value && data.value?.visit.status === 'open');
const canStart = computed(() => auth.canCreateInvoice && data.value?.visit.status === 'scheduled');
const canCancel = computed(() => (auth.canScheduleVisits || auth.canCreateInvoice) && ['scheduled','open'].includes(data.value?.visit.status) && !data.value?.invoices.some((x) => x.status !== 'cancelled') && !data.value?.returns.some((x) => x.status !== 'cancelled') && !data.value?.receipts?.length);
const statusLabel = computed(() => ({ scheduled: 'مجدولة', open: 'جارية', completed: 'مكتملة', cancelled: 'ملغاة' })[data.value?.visit.status] || '');
const statusColor = computed(() => ({ scheduled: 'orange-8', open: 'teal', completed: 'positive', cancelled: 'grey-7' })[data.value?.visit.status] || 'grey');
const dateLabel = computed(() => { const v = data.value?.visit; return String(v?.scheduled_for || v?.visit_date || '').replace('T',' ').slice(0,16); });
const openInvoiceOptions = computed(() => {
  const map = new Map();
  for (const x of (data.value?.openInvoices || [])) {
    map.set(Number(x.id), { label: `${x.invoice_no} · متبقي ${money(x.remaining_amount)} ج.م`, value: x.id });
  }
  if (editingCollectionId.value) {
    const rec = (data.value?.receipts || []).find((r) => Number(r.id) === Number(editingCollectionId.value));
    for (const a of (rec?.allocations || [])) {
      if (!map.has(Number(a.invoice_id))) {
        map.set(Number(a.invoice_id), { label: a.invoice_no, value: a.invoice_id });
      }
    }
  }
  return [...map.values()];
});
const returnInvoiceOptions = computed(() => {
  const map = new Map();
  for (const x of (data.value?.returnableLines || [])) {
    if (Number(x.remaining_qty) > 0) map.set(Number(x.invoice_id), { label: x.invoice_no, value: x.invoice_id });
  }
  if (editingReturnId.value) {
    const ret = (data.value?.returns || []).find((r) => Number(r.id) === Number(editingReturnId.value));
    if (ret && !map.has(Number(ret.invoice_id))) {
      map.set(Number(ret.invoice_id), { label: ret.invoice_no, value: ret.invoice_id });
    }
  }
  return [...map.values()];
});
const returnLineOptions = computed(() => {
  const map = new Map();
  for (const x of (data.value?.returnableLines || [])) {
    if (Number(x.invoice_id) === Number(returnForm.value.invoiceId) && Number(x.remaining_qty) > 0) {
      map.set(Number(x.invoice_item_id), { label: `${x.name} · متاح ${x.remaining_qty} ${x.sale_unit}`, value: x.invoice_item_id });
    }
  }
  if (editingReturnId.value) {
    const ret = (data.value?.returns || []).find((r) => Number(r.id) === Number(editingReturnId.value));
    for (const l of (ret?.lines || [])) {
      if (!map.has(Number(l.invoice_item_id))) {
        map.set(Number(l.invoice_item_id), { label: `${l.item_name} · الكمية الحالية ${l.qty}`, value: l.invoice_item_id });
      }
    }
  }
  return [...map.values()];
});
function money(v) { return new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(v || 0)); }
function fmtQty(v) {
  const n = Number(v || 0);
  return Number.isFinite(n) ? n.toLocaleString('en-US', { maximumFractionDigits: 2 }) : '0';
}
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
function openNewCollection() {
  editingCollectionId.value = null;
  dialogError.value = '';
  receipt.value = { invoiceIds: [], allocations: {}, amount: '', notes: '', clientUuid: uuid() };
  collectionDialog.value = true;
}
function openEditCollection(r) {
  editingCollectionId.value = Number(r.id);
  dialogError.value = '';
  const allocs = {};
  const invIds = [];
  for (const a of (r.allocations || [])) {
    invIds.push(Number(a.invoice_id));
    allocs[Number(a.invoice_id)] = String(a.amount);
  }
  receipt.value = { invoiceIds: invIds, allocations: allocs, amount: String(r.amount), notes: r.notes || '', clientUuid: uuid() };
  collectionDialog.value = true;
}
function openNewReturn() {
  editingReturnId.value = null;
  dialogError.value = '';
  returnForm.value = { invoiceId: null, lineId: null, qty: '', notes: '', clientUuid: uuid() };
  returnDialog.value = true;
}
function openEditReturn(ret) {
  editingReturnId.value = Number(ret.id);
  dialogError.value = '';
  const firstLine = (ret.lines || [])[0] || {};
  returnForm.value = {
    invoiceId: Number(ret.invoice_id),
    lineId: firstLine.invoice_item_id ? Number(firstLine.invoice_item_id) : null,
    qty: firstLine.qty ? String(firstLine.qty) : '',
    notes: ret.notes || '',
    clientUuid: uuid(),
  };
  returnDialog.value = true;
}

async function modifyReturnLine(returnId, lineId) {
  const line = (ret.lines || []).find((l) => Number(l.id) === Number(lineId));
  if (!line) return $q.notify({ type: 'negative', message: 'السطر غير موجود' });
  dialogError.value = '';
  modifyReturnForm.value = {
    returnId: returnId,
    lineId: Number(lineId),
    itemId: Number(line.item_id),
    newQty: String(Number(line.qty) || 0),
  };
  modifyReturnDialog.value = true;
}

async function deleteReturnLine(returnId, lineId) {
  const confirmed = await $q.dialog({
    title: 'حذف سطر المرتجع',
    message: 'هل متأكد من حذف هذا السطر؟',
    cancel: { label: 'رجوع', flat: true },
    ok: { label: 'حذف', color: 'negative' },
    persistent: true,
  }).onOk(async () => {
    busy.value = true;
    dialogError.value = '';
    try {
      await http.post(`/visits/${id.value}/returns/${returnId}/line/${lineId}/delete`, {});
      await load();
      $q.notify({ type: 'positive', message: 'تم حذف السطر بنجاح' });
    } catch (e) {
      dialogError.value = apiError(e, 'تعذر حذف السطر');
    } finally {
      busy.value = false;
    }
  });
  if (confirmed) confirmed.onOk();
}
async function saveCollection() {
  if (!receipt.value.invoiceIds.length) return (dialogError.value = 'اختر فاتورة واحدة على الأقل');
  const allocations = receipt.value.invoiceIds.map((invoiceId) => ({ invoice_id: invoiceId, amount: receipt.value.allocations[invoiceId] || '0' }));
  if (editingCollectionId.value) {
    busy.value = true; dialogError.value = '';
    try {
      await http.put(`/visits/${id.value}/collections/${editingCollectionId.value}`, {
        amount: receipt.value.amount, notes: receipt.value.notes, allocations,
      });
      await load();
      collectionDialog.value = false;
      editingCollectionId.value = null;
      $q.notify({ type: 'positive', message: 'تم تعديل التحصيل بنجاح' });
    } catch (e) { dialogError.value = apiError(e, 'تعذر تعديل التحصيل'); }
    finally { busy.value = false; }
    return;
  }
  if (await mutate('collections', { customer_id: data.value.visit.customer_id, amount: receipt.value.amount, notes: receipt.value.notes, allocations, client_uuid: receipt.value.clientUuid })) receipt.value = { invoiceIds: [], allocations: {}, amount: '', notes: '', clientUuid: uuid() };
}
async function saveReturn() {
  if (!returnForm.value.invoiceId || !returnForm.value.lineId) return (dialogError.value = 'اختر الفاتورة والصنف');
  if (editingReturnId.value) {
    busy.value = true; dialogError.value = '';
    try {
      await http.put(`/visits/${id.value}/returns/${editingReturnId.value}`, {
        items: [{ invoice_item_id: returnForm.value.lineId, qty: returnForm.value.qty }],
        notes: returnForm.value.notes,
      });
      await load();
      returnDialog.value = false;
      editingReturnId.value = null;
      $q.notify({ type: 'positive', message: 'تم تعديل المرتجع بنجاح' });
    } catch (e) { dialogError.value = apiError(e, 'تعذر تعديل المرتجع'); }
    finally { busy.value = false; }
    return;
  }
  if (await mutate('returns', { invoice_id: returnForm.value.invoiceId, items: [{ invoice_item_id: returnForm.value.lineId, qty: returnForm.value.qty }], notes: returnForm.value.notes, client_uuid: returnForm.value.clientUuid })) returnForm.value = { invoiceId: null, lineId: null, qty: '', notes: '', clientUuid: uuid() };
}
function openReschedule() { dialogError.value = ''; newScheduledFor.value = String(data.value?.visit?.scheduled_for || '').replace(' ', 'T').slice(0, 16); rescheduleDialog.value = true; }
async function saveReschedule() { busy.value = true; dialogError.value = ''; try { await http.put(`/visits/${id.value}/schedule`, { scheduled_for: newScheduledFor.value }); rescheduleDialog.value = false; await load(); } catch (e) { dialogError.value = apiError(e, 'تعذر تعديل الموعد'); } finally { busy.value = false; } }

// 1.12.3/2.2: فتح Dialog تعديل سطر الفاتورة
function openModifyLineDialog(invoiceId, line) {
  modifyLineForm.value = {
    invoiceId: invoiceId,
    lineId: line.id,
    itemName: line.item_name,
    qty: String(line.qty),
    discount: String(line.discount || '0'),
  };
  modifyLineDialog.value = true;
}

// 1.12.3/2.2: حفظ تعديل سطر الفاتورة
async function saveModifyLine() {
  busy.value = true; dialogError.value = '';
  try {
    const payload = {};
    if (modifyLineForm.value.qty !== '') payload.qty = modifyLineForm.value.qty;
    if (modifyLineForm.value.discount !== '') payload.discount = modifyLineForm.value.discount;
    await http.post(`/visits/${id.value}/invoice-lines/${modifyLineForm.value.lineId}/modify`, {
      invoice_id: modifyLineForm.value.invoiceId,
      ...payload,
    });
    modifyLineDialog.value = false;
    await load();
    $q.notify({ type: 'positive', message: 'تم تعديل سطر الفاتورة' });
  } catch (e) {
    dialogError.value = apiError(e, 'تعذر تعديل سطر الفاتورة');
  } finally {
    busy.value = false;
  }
}

// 1.12.3/2.2: فتح Dialog إلغاء سطر الفاتورة
function openCancelLineDialog(invoiceId, line) {
  cancelLineForm.value = {
    invoiceId: invoiceId,
    lineId: line.id,
    itemName: line.item_name,
    reason: '',
  };
  cancelLineDialog.value = true;
}

// 1.12.3/2.2: تأكيد إلغاء سطر الفاتورة
async function saveCancelLine() {
  busy.value = true; dialogError.value = '';
  try {
    await http.post(`/visits/${id.value}/invoice-lines/${cancelLineForm.value.lineId}/cancel`, {
      invoice_id: cancelLineForm.value.invoiceId,
      reason: cancelLineForm.value.reason,
    });
    cancelLineDialog.value = false;
    await load();
    $q.notify({ type: 'positive', message: 'تم إلغاء سطر الفاتورة' });
  } catch (e) {
    dialogError.value = apiError(e, 'تعذر إلغاء سطر الفاتورة');
  } finally {
    busy.value = false;
  }
}

function confirmCancelInvoice(inv) {
  $q.dialog({
    title: 'حذف الفاتورة',
    message: `هل تريد حذف (إلغاء) الفاتورة ${inv.invoice_no}؟`,
    prompt: {
      model: '',
      type: 'text',
      label: 'سبب الحذف (اختياري)',
      maxlength: 255,
    },
    cancel: { label: 'رجوع', flat: true },
    ok: { label: 'تأكيد الحذف', color: 'negative' },
    persistent: true,
  }).onOk(async (reason) => {
    busy.value = true;
    actionError.value = '';
    try {
      await http.post(`/invoices/${inv.id}/cancel`, {
        reason: String(reason || '').trim() || 'حذف الفاتورة من الزيارة',
      });
      await load();
      $q.notify({ type: 'positive', message: `تم حذف الفاتورة ${inv.invoice_no}` });
    } catch (e) {
      actionError.value = apiError(e, 'تعذر حذف الفاتورة');
    } finally {
      busy.value = false;
    }
  });
}

onMounted(load);
</script>

<style scoped>
.invoice-block {
  padding: 14px 16px;
  border-bottom: 1px solid #eef1f1;
}
.invoice-block:last-child {
  border-bottom: none;
}
.invoice-lines-scroll {
  overflow-x: auto;
  border: 1px solid #e3ebe9;
  border-radius: 10px;
}
.visit-invoice-table {
  width: 100%;
  min-width: 560px;
  border-collapse: separate;
  border-spacing: 0;
  direction: rtl;
}
.visit-invoice-table th {
  background: #eef4f3;
  color: #2f5c58;
  font-weight: 700;
  font-size: 12.5px;
  white-space: nowrap;
  padding: 10px 10px;
  border-bottom: 2px solid #c8dbd8;
  text-align: right;
}
.visit-invoice-table th.text-center {
  text-align: center;
}
.visit-invoice-table td {
  padding: 9px 10px;
  border-bottom: 1px solid #eef1f1;
  font-size: 13px;
  vertical-align: middle;
}
.visit-invoice-table tbody tr:hover {
  background: #f6faf9;
}
.visit-invoice-table tbody tr:last-child td {
  border-bottom: 1px solid #e3ebe9;
}
.invoice-total-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  background: #f7f8f4;
  padding: 12px 14px;
  border: 1px solid #d8e6e3;
  border-top: none;
  border-radius: 0 0 10px 10px;
  font-size: 13.5px;
}
.invoice-total-footer .total-value {
  color: #1a5a55;
  font-size: 15px;
  white-space: nowrap;
}
.invoice-lines-scroll {
  overflow-x: auto;
  border: 1px solid #e3ebe9;
  border-radius: 10px 10px 0 0;
}
</style>
