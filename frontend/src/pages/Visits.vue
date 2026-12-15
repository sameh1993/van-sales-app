<template>
  <div>
    <div class="row items-center justify-between q-mb-md q-gutter-sm">
      <div><div class="text-h5 text-weight-bold">الزيارات</div><div class="text-caption text-grey-7">المواعيد والزيارات المنفذة للمندوبين حسب صلاحيتك.</div></div>
      <div class="row q-gutter-sm">
        <q-btn v-if="auth.canCreateInvoice && allowsUnscheduled" color="primary" icon="add_location_alt" label="زيارة غير مجدولة" no-caps @click="openUnscheduled" />
        <q-btn v-if="auth.canManageTeamVisitsInApp && allowsScheduled" color="secondary" icon="event" label="جدولة زيارة" no-caps @click="openSchedule" />
        <q-btn flat round icon="refresh" :loading="loading" aria-label="تحديث" @click="load" />
      </div>
    </div>

    <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md">{{ error }}</q-banner>
    <div v-if="loading" class="q-pa-xl text-center"><q-spinner color="primary" size="40px" /></div>
    <div v-else-if="!rows.length" class="column flex-center q-pa-xl text-center">
      <q-icon name="event_available" size="52px" color="grey-6"/><div class="text-h6 q-mt-md">لا توجد زيارات</div>
      <div class="text-caption text-grey-7">ستظهر هنا مواعيد الفريق والزيارات المسجلة.</div>
    </div>
    <div v-else class="column q-gutter-sm">
      <q-card v-for="visit in rows" :key="visit.id" flat bordered>
        <q-item clickable :to="{ name: 'visit-detail', params: { id: visit.id } }">
          <q-item-section avatar><q-avatar :color="visit.status === 'scheduled' ? 'amber-2' : visit.status === 'open' ? 'teal-1' : 'grey-3'" text-color="dark"><q-icon :name="visit.visit_type === 'scheduled' ? 'event' : 'location_on'" /></q-avatar></q-item-section>
          <q-item-section>
            <q-item-label class="text-weight-bold">{{ visit.customer_name }} <q-badge v-if="visit.is_urgent" color="orange-9" class="q-mr-xs" label="عاجلة" /></q-item-label>
            <q-item-label caption>{{ visit.visit_no }} · {{ visit.rep_name }} · {{ dateLabel(visit) }}</q-item-label>
          </q-item-section>
          <q-item-section side><q-badge :color="statusColor(visit.status)" :label="statusLabel(visit.status)" /></q-item-section>
          <q-item-section side><q-icon name="chevron_left" /></q-item-section>
        </q-item>
      </q-card>
    </div>

    <q-dialog v-model="scheduleDialog" persistent>
      <q-card style="width: 520px; max-width: 95vw">
        <q-card-section class="text-h6">جدولة زيارة</q-card-section>
        <q-card-section class="q-gutter-md">
          <q-select v-model="schedule.rep_id" :options="repOptions" emit-value map-options label="المندوب" outlined />
          <q-select v-model="schedule.customer_id" :options="customerOptions" emit-value map-options use-input input-debounce="0" label="العميل" outlined @filter="filterCustomers" />
          <q-input v-model="schedule.scheduled_for" type="datetime-local" label="موعد الزيارة" outlined />
          <q-input v-model="schedule.notes" type="textarea" autogrow label="ملاحظات" outlined maxlength="255" />
          <q-banner v-if="dialogError" dense rounded class="bg-red-1 text-negative">{{ dialogError }}</q-banner>
        </q-card-section>
        <q-card-actions align="left"><q-btn flat label="إلغاء" v-close-popup/><q-btn color="primary" label="حفظ الموعد" :loading="saving" :disable="!schedule.rep_id || !schedule.customer_id || !schedule.scheduled_for" @click="saveSchedule" /></q-card-actions>
      </q-card>
    </q-dialog>

    <q-dialog v-model="unscheduledDialog" persistent>
      <q-card style="width: 520px; max-width: 95vw">
        <q-card-section class="text-h6">تسجيل زيارة غير مجدولة</q-card-section>
        <q-card-section class="q-gutter-md">
          <q-select v-model="unscheduledCustomer" :options="customerOptions" emit-value map-options use-input input-debounce="0" label="العميل" outlined @filter="filterCustomers" />
          <q-input v-model="unscheduledNotes" type="textarea" autogrow label="ملاحظات" outlined maxlength="255" />
          <q-banner v-if="selectedCustomerRequiresLocation" dense rounded class="bg-blue-1 text-dark">
            <template #avatar><q-icon name="my_location" color="primary" /></template>
            يتطلب فتح الزيارة التواجد في نطاق {{ options.geofence?.radiusM || 30 }} متر من موقع العميل.
          </q-banner>
          <q-banner v-if="dialogError" dense rounded class="bg-red-1 text-negative">{{ dialogError }}</q-banner>
        </q-card-section>
        <q-card-actions align="left"><q-btn flat label="إلغاء" v-close-popup/><q-btn color="primary" label="بدء الزيارة" :loading="saving" :disable="!unscheduledCustomer" @click="createUnscheduled" /></q-card-actions>
      </q-card>
    </q-dialog>
  </div>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useQuasar } from 'quasar';
import { useAuthStore } from '@/stores/auth';
import http, { apiError } from '@/api/http';
import { getCurrentPosition } from '@/api/geolocation';

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();
const $q = useQuasar();
const rows = ref([]); const options = ref({ reps: [], customers: [], visitModes: 'both', geofence: { enabled: false, radiusM: 30 } });
const loading = ref(false); const saving = ref(false); const error = ref(''); const dialogError = ref('');
const scheduleDialog = ref(false); const unscheduledDialog = ref(false); const customerSearch = ref('');
const schedule = ref({ rep_id: null, customer_id: null, scheduled_for: '', notes: '', client_uuid: '' });
const unscheduledCustomer = ref(null); const unscheduledNotes = ref(''); const unscheduledUuid = ref('');
const repOptions = computed(() => options.value.reps.map((r) => ({ label: r.name, value: r.id })));
const allowsScheduled = computed(() => ['both', 'scheduled_only'].includes(options.value.visitModes));
const allowsUnscheduled = computed(() => ['both', 'unscheduled_only'].includes(options.value.visitModes));
const customerOptions = computed(() => options.value.customers.filter((c) => !customerSearch.value || c.name.includes(customerSearch.value)).map((c) => ({ label: c.name, value: c.id })));
const selectedCustomerRequiresLocation = computed(() => {
  if (!options.value.geofence?.enabled || !unscheduledCustomer.value) return false;
  return !!options.value.customers.find((c) => Number(c.id) === Number(unscheduledCustomer.value))?.has_location;
});

function filterCustomers(value, update) { update(() => { customerSearch.value = value || ''; }); }
function dateLabel(v) { const raw = v.scheduled_for || v.visit_date || ''; return raw ? String(raw).replace('T', ' ').slice(0, 16) : 'لم يبدأ'; }
function statusLabel(s) { return ({ scheduled: 'مجدولة', open: 'جارية', completed: 'مكتملة', cancelled: 'ملغاة' })[s] || s; }
function statusColor(s) { return ({ scheduled: 'orange-8', open: 'teal', completed: 'positive', cancelled: 'grey-7' })[s] || 'grey'; }

async function load() {
  loading.value = true; error.value = '';
  try {
    const [list, opts] = await Promise.all([http.get('/visits'), http.get('/visits/options')]);
    rows.value = list.data.rows || []; options.value = opts.data || options.value;
  } catch (e) { error.value = apiError(e, 'تعذر تحميل الزيارات'); }
  finally { loading.value = false; }
}
async function openSchedule() { dialogError.value = ''; schedule.value = { rep_id: null, customer_id: null, scheduled_for: '', notes: '', client_uuid: crypto.randomUUID() }; await loadOptions(); scheduleDialog.value = true; }
function openUnscheduled() { dialogError.value = ''; unscheduledCustomer.value = null; unscheduledNotes.value = ''; unscheduledUuid.value = crypto.randomUUID(); unscheduledDialog.value = true; }
async function loadOptions() { try { const { data } = await http.get('/visits/options'); options.value = data; } catch (e) { dialogError.value = apiError(e, 'تعذر تحميل بيانات الجدولة'); } }
async function saveSchedule() {
  saving.value = true; dialogError.value = '';
  try { const { data } = await http.post('/visits/schedule', schedule.value); scheduleDialog.value = false; await router.push({ name: 'visit-detail', params: { id: data.id } }); }
  catch (e) { dialogError.value = apiError(e, 'تعذر حفظ موعد الزيارة'); }
  finally { saving.value = false; }
}
async function createUnscheduled() {
  saving.value = true; dialogError.value = '';
  try {
    const payload = {
      customer_id: unscheduledCustomer.value,
      notes: unscheduledNotes.value,
      client_uuid: unscheduledUuid.value,
    };
    if (selectedCustomerRequiresLocation.value) {
      const coords = await getCurrentPosition();
      Object.assign(payload, coords);
    }
    const { data } = await http.post('/visits', payload);
    unscheduledDialog.value = false;
    await router.push({ name: 'visit-detail', params: { id: data.id } });
  } catch (e) {
    dialogError.value = e?.response ? apiError(e, 'تعذر بدء الزيارة') : (e?.message || 'تعذر بدء الزيارة');
  } finally {
    saving.value = false;
  }
}
onMounted(load);

// الوصول من زر «زيارة جديدة» يفتح نافذة تسجيل زيارة مباشرة (حتى لو كنا بالفعل في صفحة الزيارات)
watch(
  () => route.query.new,
  async (flag) => {
    if (flag !== '1' || !auth.canCreateInvoice || !allowsUnscheduled.value) return;
    await router.replace({ name: 'visits' });
    openUnscheduled();
  },
  { immediate: true },
);
</script>
