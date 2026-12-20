<template>
  <div class="q-pb-xl">
    <div class="row items-center justify-between q-mb-md q-gutter-sm">
      <div>
        <q-btn
          flat
          dense
          icon="arrow_forward"
          :label="(state.visit_id || route.query.visit_id) ? 'العودة للزيارة' : 'فواتير اليوم'"
          no-caps
          :to="(state.visit_id || route.query.visit_id) ? { name: 'visit-detail', params: { id: state.visit_id || route.query.visit_id } } : { name: 'invoices' }"
        />
        <div class="text-h5 text-weight-bold q-mt-xs">{{ isEditMode ? 'تعديل فاتورة بيع' : 'فاتورة بيع جديدة' }}</div>
        <div class="text-caption text-grey-7">
          السعر والعرض والخصم تُحسب تلقائياً على السيرفر من شريحة العميل.
        </div>
      </div>
    </div>

    <div v-if="loading" class="q-pa-xl text-center">
      <q-spinner color="primary" size="42px" />
    </div>

    <template v-else>
      <q-banner v-if="loadError" rounded class="bg-red-1 text-negative q-mb-md">
        <template #avatar><q-icon name="error" color="negative" /></template>
        {{ loadError }}
      </q-banner>

      <!-- بيانات العميل ونوع الدفع -->
      <q-card flat bordered class="q-mb-md">
        <q-card-section>
          <div class="row q-col-gutter-md">
            <div class="col-12 col-md-6">
              <q-select
                v-model="state.customer_id"
                :options="customerOptions"
                option-value="id"
                option-label="label"
                emit-value
                map-options
                use-input
                fill-input
                hide-selected
                input-debounce="0"
                label="العميل *"
                outlined
                dense
                :disable="isEditMode"
                :error="v$.customer_id.$error"
                :error-message="v$.customer_id.$errors[0]?.$message"
                @filter="filterCustomers"
                @update:model-value="onCustomerChange"
              />
            </div>

            <div class="col-12 col-md-6">
              <q-select
                v-model="state.visit_id"
                :options="visitOptions"
                option-value="id"
                option-label="label"
                emit-value
                map-options
                label="الزيارة المفتوحة *"
                outlined
                dense
                :disable="isEditMode"
                :error="v$.visit_id.$error"
                :error-message="v$.visit_id.$errors[0]?.$message"
                @update:model-value="schedulePreview"
              />
            </div>
          </div>

          <div class="row items-center justify-between q-mt-md q-col-gutter-sm">
            <div class="col-12 col-md-6">
              <q-btn-toggle
                v-model="state.payment_type"
                spread
                no-caps
                unelevated
                toggle-color="primary"
                color="grey-2"
                text-color="dark"
                :options="[
                  { label: 'كاش', value: 'cash', icon: 'payments' },
                  { label: 'آجل', value: 'credit', icon: 'receipt' },
                ]"
                @update:model-value="schedulePreview"
              />
            </div>

            <div class="col-12 col-md-6 text-caption text-grey-8">
              شريحة السعر:
              <q-badge color="teal-1" text-color="primary" class="text-weight-bold q-mr-xs">
                {{ priceListName }}
              </q-badge>
              <template v-if="selectedCustomer && state.payment_type === 'credit'">
                <span class="q-mr-sm">
                  الرصيد: <span class="num text-weight-bold">{{ fmtMoney(selectedCustomer.balance) }}</span>
                </span>
                <span v-if="selectedCustomer.credit_limit !== null" class="q-mr-sm">
                  · الحد: <span class="num text-weight-bold">{{ fmtMoney(selectedCustomer.credit_limit) }}</span>
                </span>
              </template>
            </div>
          </div>
        </q-card-section>
      </q-card>

      <q-banner v-if="!visitOptions.length" dense rounded class="bg-amber-1 text-dark q-mb-md">
        <template #avatar><q-icon name="info" /></template>
        لا توجد زيارة مفتوحة لهذا العميل — الزيارة هي مدخل الفاتورة.
        <q-btn
          flat
          dense
          no-caps
          color="primary"
          label="ابدأ زيارة"
          :to="{ name: 'visits', query: { new: '1' } }"
        />
      </q-banner>

      <!-- أصناف مخزن المندوب -->
      <q-card flat bordered class="q-mb-md">
        <q-card-section class="row items-center justify-between q-col-gutter-sm">
          <div class="col-12 col-md-5 text-subtitle1 text-weight-bold">
            <q-icon name="inventory_2" class="q-ml-xs" />
            أصناف مخزنك
            <span class="text-caption text-grey-7">({{ custody.length }})</span>
          </div>
          <div class="col-12 col-md-5">
            <q-input v-model="search" label="بحث في الأصناف" outlined dense clearable>
              <template #prepend><q-icon name="search" /></template>
            </q-input>
            <q-select
              v-model="selectedCategoryId"
              :options="categoryOptions"
              option-value="id"
              option-label="name"
              fill-input
              use-input
              map-options
              emit-value
              dense
              outlined
              label="فئة الصنف"
              @filter="filterCategories"
            />
          </div>
        </q-card-section>

        <q-separator />

        <div v-if="custody.length === 0" class="q-pa-lg text-center text-grey-7">
          لا توجد بضاعة في مخزنك حالياً — راجع إذن الصرف أولاً
        </div>

        <div>
          <table class="invoice-table invoice-items-table">
            <colgroup>
              <col style="width: 40%" />
              <col style="width: 16%" />
              <col style="width: 24%" />
              <col style="width: 20%" />
            </colgroup>
            <thead>
              <tr>
                <th class="text-right">الصنف</th>
                <th class="text-center">المتاح</th>
                <th class="text-center">سعر البيع</th>
                <th class="text-center">الكمية</th>
              </tr>
            </thead>
            <tbody>
              <tr
                v-for="item in custody.value"
                :key="item.item_id"
                :class="{ 'bg-teal-1': Number(qty[item.item_id]) > 0 }"
              >
                <td class="text-right">
                  <div class="item-name">{{ item.name }}</div>
                  <div class="text-caption text-grey-7">
                    {{ item.unit }}
                    <template v-if="saleUnitLabel(item) !== item.unit">
                      · البيع: {{ saleUnitLabel(item) }} ({{ fmtQty(unitsPerSale(item)) }} {{ item.unit }})
                    </template>
                  </div>
                </td>
                <td class="text-center">
                  <span class="num text-weight-bold">{{ fmtQty(availableSaleQty(item)) }}</span>
                  <div class="text-caption text-grey-7">{{ saleUnitLabel(item) }}</div>
                </td>
                <td class="text-center sale-price-cell">
                  <span class="num price-value">{{ fmtMoney(displayUnitPrice(item)) }}</span>
                  <div class="text-caption text-grey-7">ج.م / {{ saleUnitLabel(item) }}</div>
                </td>
                <td class="text-center">
                  <q-input
                    v-model.number="qty[item.item_id]"
                    type="number"
                    dense
                    outlined
                    min="0"
                    :max="availableSaleQty(item)"
                    step="1"
                    input-class="num text-center"
                    hide-bottom-space
                    :disable="availableSaleQty(item) < 1"
                    class="qty-input"
                    @update:model-value="onQtyChange(item)"
                  />
                  <div v-if="availableSaleQty(item) < 1" class="text-caption text-negative">
                    الرصيد أقل من وحدة بيع كاملة
                  </div>
                </td>
              </tr>
              <tr v-if="custody.value.length === 0">
                <td colspan="4" class="text-center text-grey-7 q-pa-md">
                  لا توجد أصناف مطابقة للبحث
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </q-card>

      <!-- معاينة السيرفر (السطور، العرض، الخصم، الإجمالي) -->
      <q-card v-if="preview || previewLoading || previewError" flat bordered class="q-mb-md">
        <q-card-section class="row items-center justify-between">
          <div class="text-subtitle1 text-weight-bold">
            <q-icon name="calculate" class="q-ml-xs" /> معاينة الفاتورة (من السيرفر)
          </div>
          <q-spinner v-if="previewLoading" color="primary" size="20px" />
        </q-card-section>

        <q-separator />

        <q-card-section v-if="previewError">
          <q-banner rounded class="bg-red-1 text-negative">
            <template #avatar><q-icon name="warning" color="negative" /></template>
            {{ previewError }}
          </q-banner>
        </q-card-section>

        <q-card-section v-else-if="preview">
          <q-banner v-if="preview.promotion" rounded class="bg-amber-1 text-dark q-mb-md">
            <template #avatar><q-icon name="local_offer" color="secondary" /></template>
            تم تطبيق عرض: <strong>{{ preview.promotion.description }}</strong>
          </q-banner>

          <table class="full-width invoice-table q-mb-md">
            <thead>
              <tr>
                <th class="text-right">الصنف</th>
                <th>الكمية</th>
                <th>السعر</th>
                <th>الخصم</th>
                <th>الصافي</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(line, idx) in preview.lines" :key="`${line.item_id}-${line.is_bonus}-${idx}`">
                <td class="text-right">
                  {{ line.name }}
                  <q-badge v-if="line.is_bonus" color="secondary" text-color="dark" label="بونص مجاني" class="q-mr-xs" />
                </td>
                <td class="num">{{ fmtQty(line.qty) }}</td>
                <td class="num">{{ fmtMoney(line.unit_price) }}</td>
                <td class="num">{{ fmtMoney(line.discount) }}</td>
                <td class="num text-weight-bold">{{ fmtMoney(line.line_total) }}</td>
              </tr>
            </tbody>
          </table>

          <div class="row q-col-gutter-sm text-body2">
            <div class="col-6 col-md-3">
              الإجمالي قبل الخصم: <span class="num text-weight-bold">{{ fmtMoney(preview.subtotal) }}</span>
            </div>
            <div class="col-6 col-md-3">
              الخصم: <span class="num text-weight-bold text-negative">{{ fmtMoney(preview.discount_total) }}</span>
            </div>
            <div class="col-6 col-md-3">
              الضريبة: <span class="num text-weight-bold">{{ fmtMoney(preview.tax_total) }}</span>
            </div>
            <div class="col-6 col-md-3">
              الصافي المستحق: <span class="num text-weight-bold text-primary">{{ fmtMoney(preview.grand_total) }}</span>
            </div>
          </div>
        </q-card-section>
      </q-card>

      <div v-if="formError" class="text-negative text-weight-bold q-mb-md">{{ formError }}</div>

      <!-- شريط الإجمالي الكهرماني الثابت -->
      <div class="sticky-invoice-bar q-pa-md row items-center justify-between">
        <div>
          <div class="text-caption" style="opacity: 0.85">الصافي المستحق (من السيرفر)</div>
          <div class="text-h5 text-weight-bolder num">
            {{ preview ? fmtMoney(preview.grand_total) : '0.00' }} <span class="text-body2">ج.م</span>
          </div>
        </div>

        <div class="row q-gutter-sm">
          <q-btn
            flat
            color="dark"
            label="إلغاء"
            no-caps
            :to="(state.visit_id || route.query.visit_id) ? { name: 'visit-detail', params: { id: state.visit_id || route.query.visit_id } } : { name: 'invoices' }"
          />
          <q-btn
            color="primary"
            icon="check"
            :label="isEditMode ? 'حفظ التعديلات' : 'حفظ الفاتورة'"
            no-caps
            unelevated
            size="md"
            class="text-weight-bold q-px-lg"
            :loading="saving"
            :disable="!canSubmit"
            @click="submit"
          />
        </div>
      </div>
    </template>
  </div>
</template>

<script setup>
import { computed, onMounted, reactive, ref } from 'vue';
import { useQuasar } from 'quasar';
import { useRoute, useRouter } from 'vue-router';
import useVuelidate from '@vuelidate/core';
import { helpers, required } from '@vuelidate/validators';
import http, { apiError, uuid } from '@/api/http';
import { cacheInvoiceMeta, enqueueInvoice, syncQueue } from '@/api/offlineStore';

const $q = useQuasar();
const router = useRouter();
const route = useRoute();
const isEditMode = computed(() => route.meta.mode === 'edit' && Boolean(route.params.id));
const clientUuid = ref(uuid());
const offlineEnabled = ref(false);

const loading = ref(true);
const loadError = ref('');
const saving = ref(false);
const formError = ref('');

const custody = ref([]);
const customers = ref([]);
const filteredCustomers = ref([]);
const priceLists = ref([]);
const prices = ref({});
const defaultPriceListId = ref(null);
const openVisits = ref([]);
const search = ref('');
const qty = reactive({});

const selectedCategoryId = ref(null);

const preview = ref(null);
const previewLoading = ref(false);
const previewError = ref('');
let previewTimer = null;
let previewSeq = 0;

const state = reactive({
  customer_id: null,
  payment_type: 'cash',
  visit_id: null,
});

const rules = {
  customer_id: {
    required: helpers.withMessage('اختر العميل أولاً', required),
  },
  // الزيارة وحدة العمل: لا تُحفظ فاتورة بدون زيارة مفتوحة (PROJECT_CONTEXT 1.9)
  visit_id: {
    required: helpers.withMessage('افتح زيارة واخترها أولاً', required),
  },
};

const v$ = useVuelidate(rules, state);

const fmtMoney = (value) => {
  const num = Number(value || 0);
  return Number.isFinite(num)
    ? num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : '0.00';
};

const fmtQty = (value) => {
  const num = Number(value || 0);
  return Number.isFinite(num)
    ? num.toLocaleString('en-US', { maximumFractionDigits: 2 })
    : '0';
};

const selectedCustomer = computed(() =>
  customers.value.find((c) => c.id === state.customer_id) || null,
);

const activePriceListId = computed(() => {
  if (selectedCustomer.value && selectedCustomer.value.price_list_id) {
    return selectedCustomer.value.price_list_id;
  }
  return defaultPriceListId.value;
});

const priceListName = computed(() => {
  const list = priceLists.value.find((p) => p.id === activePriceListId.value);
  return list ? list.name : 'السعر الافتراضي';
});

function priceDetail(item) {
  const listPrices = activePriceListId.value ? prices.value[activePriceListId.value] : null;
  const detail = listPrices ? listPrices[item.item_id] : null;
  if (detail && typeof detail === 'object') {
    return {
      price: detail.price,
      saleUnit: detail.saleUnit || item.unit,
      unitsPerSale: Number(detail.unitsPerSale) || 1,
    };
  }
  if (detail !== undefined && detail !== null) {
    return { price: detail, saleUnit: item.unit, unitsPerSale: 1 };
  }
  // نفس fallback السيرفر: سعر الصنف ووحدته الأساسية
  return { price: item.sale_price, saleUnit: item.unit, unitsPerSale: 1 };
}

function displayUnitPrice(item) {
  return priceDetail(item).price;
}

function saleUnitLabel(item) {
  return priceDetail(item).saleUnit;
}

function unitsPerSale(item) {
  return priceDetail(item).unitsPerSale;
}

/** المتاح بوحدات البيع (كرتونة/كيس...) وليس بوحدات المخزن الأساسية */
function availableSaleQty(item) {
  const factor = unitsPerSale(item);
  if (!(factor > 0)) return 0;
  return Math.floor(Number(item.qty || 0) / factor);
}

function onQtyChange(item) {
  const max = availableSaleQty(item);
  const current = Number(qty[item.item_id]);
  if (!Number.isFinite(current) || current <= 0) {
    qty[item.item_id] = 0;
  } else {
    qty[item.item_id] = Math.min(Math.floor(current), max);
  }
  schedulePreview();
}

/** لما العميل/شريحة السعر تتغير، الكميات القديمة قد تتخطى المتاح بالوحدة الجديدة */
function clampQuantities() {
  for (const item of custody.value) {
    const max = availableSaleQty(item);
    if (Number(qty[item.item_id]) > max) qty[item.item_id] = max;
  }
}

const customerOptions = computed(() =>
  filteredCustomers.value.map((c) => ({ id: c.id, label: c.name })),
);

function filterCustomers(val, update) {
  update(() => {
    const term = val.trim();
    if (!term) {
      filteredCustomers.value = customers.value;
    } else {
      filteredCustomers.value = customers.value.filter((c) => c.name.includes(term));
    }
  });
}

const visitOptions = computed(() =>
  openVisits.value
    .filter((v) => !state.customer_id || v.customer_id === state.customer_id)
    .map((v) => ({
      id: v.id,
      label: `${v.visit_no} — ${v.customer_name} (${v.visit_date})`,
    })),
);

const visibleCustody = computed(() => custody.value);

const selectedItems = computed(() =>
  custody.value
    .filter((item) => Number(qty[item.item_id]) > 0)
    .map((item) => ({
      item_id: item.item_id,
      qty: Number(qty[item.item_id]),
      category_id: item.category_id || null,
    })),
);

const categoryOptions = computed(() => {
  // categories from meta or default empty
  const cats = (meta.value && meta.value.categories) || [];
  return cats.map((c) => ({ id: c.id, name: c.name }));
});

function filterCategories(val, update) {
  update(() => {
    const term = val.trim();
    if (!term) {
      selectedCategoryId.value = null;
    } else {
      const cat = categories.value.find((c) => c.name.includes(term));
      if (cat) selectedCategoryId.value = cat.id;
      else selectedCategoryId.value = null;
    }
  });
}

const canSubmit = computed(
  () =>
    !saving.value &&
    !previewLoading.value &&
    Boolean(state.customer_id) &&
    Boolean(state.visit_id) &&
    selectedItems.value.length > 0 &&
    Boolean(preview.value) &&
    !previewError.value,
);

function onCustomerChange() {
  if (state.visit_id) {
    const valid = openVisits.value.some(
      (v) => v.id === state.visit_id && v.customer_id === state.customer_id,
    );
    if (!valid) state.visit_id = null;
  }
  clampQuantities();
  schedulePreview();
}

function schedulePreview() {
  if (previewTimer) clearTimeout(previewTimer);
  formError.value = '';

  if (!state.customer_id || selectedItems.value.length === 0) {
    previewSeq++;
    preview.value = null;
    previewError.value = '';
    previewLoading.value = false;
    return;
  }

  previewTimer = setTimeout(runPreview, 250);
}

async function runPreview() {
  const seq = ++previewSeq;
  previewLoading.value = true;
  previewError.value = '';

  try {
    const { data } = await http.post('/invoices/preview', {
      customer_id: state.customer_id,
      payment_type: state.payment_type,
      visit_id: state.visit_id || null,
      items: selectedItems.value,
    });
    if (seq !== previewSeq) return;
    preview.value = data;
  } catch (err) {
    if (seq !== previewSeq) return;
    preview.value = null;
    previewError.value = apiError(err, 'تعذر حساب معاينة الفاتورة');
  } finally {
    if (seq === previewSeq) previewLoading.value = false;
  }
}

async function submit() {
  formError.value = '';
  const valid = await v$.value.$validate();
  if (!valid) return;

  if (selectedItems.value.length === 0) {
    formError.value = 'أضف كمية لصنف واحد على الأقل';
    return;
  }

  saving.value = true;
  try {
    const payload = {
      customer_id: state.customer_id,
      payment_type: state.payment_type,
      visit_id: state.visit_id || null,
      items: selectedItems.value,
      client_uuid: clientUuid.value,
    };
    if (isEditMode.value) {
      if (!navigator.onLine) throw new Error('تعديل الفاتورة يتطلب اتصالاً بالشبكة');
      const { data } = await http.put(`/invoices/${route.params.id}`, payload);
      $q.notify({
        type: 'positive',
        message: `تم تعديل الفاتورة ${data.invoice.invoice_no} بنجاح`,
      });
      router.push({ name: 'visit-detail', params: { id: state.visit_id } });
      return;
    }

    if (!navigator.onLine) {
      if (!offlineEnabled.value) throw new Error('العمل دون اتصال غير مفعّل من الإدارة');
      await enqueueInvoice(payload);
      $q.notify({ type: 'warning', message: 'تم حفظ الفاتورة محليًا — ستتم مزامنتها عند عودة الشبكة' });
      router.push({ name: 'invoices' });
      return;
    }
    const { data } = await http.post('/invoices', payload);

    $q.notify({
      type: 'positive',
      message: `تم حفظ الفاتورة ${data.invoice.invoice_no} كمسودة — تُرحّل عند إقفال الزيارة`,
    });
    router.push(state.visit_id ? { name: 'visit-detail', params: { id: state.visit_id } } : { name: 'invoices' });
  } catch (err) {
    const msg = apiError(err, 'تعذر حفظ الفاتورة');
    formError.value = msg;
    $q.notify({ type: 'negative', message: msg });
  } finally {
    saving.value = false;
  }
}

onMounted(async () => {
  try {
    offlineEnabled.value = Boolean((await http.get('/offline/config')).data.enabled);
    const { data } = await http.get('/invoices/meta');
    await cacheInvoiceMeta(data);
    await syncQueue(http, (message) => $q.notify({ type: 'warning', message }));
    custody.value = data.custody || [];
    customers.value = data.customers || [];
    filteredCustomers.value = customers.value;
    priceLists.value = data.priceLists || [];
    prices.value = data.prices || {};
    defaultPriceListId.value = data.defaultPriceListId || null;
    openVisits.value = data.openVisits || [];

    if (isEditMode.value) {
      const { data: invRes } = await http.get(`/invoices/${route.params.id}`);
      const inv = invRes.invoice;
      const requestedVisit = openVisits.value.find(
        (visit) => Number(visit.id) === Number(inv.visit_id),
      );
      if (!requestedVisit) {
        $q.notify({
          type: 'warning',
          message: 'لا يمكن تعديل فاتورة لزيارة غير مفتوحة',
        });
        await router.replace(inv.visit_id ? { name: 'visit-detail', params: { id: inv.visit_id } } : { name: 'visits' });
        return;
      }
      state.visit_id = Number(inv.visit_id);
      state.customer_id = Number(inv.customer_id);
      state.payment_type = inv.payment_type;
      for (const item of inv.items || []) {
        qty[item.item_id] = Number(item.qty);
      }
      await runPreview();
      return;
    }

    // الزيارة هي مدخل الفاتورة الوحيد: نتحقق أن الزيارة المطلوبة ما زالت مفتوحة
    const requestedVisitId = Number(route.query.visit_id);
    const requestedVisit = openVisits.value.find(
      (visit) => Number(visit.id) === requestedVisitId,
    );
    if (!requestedVisit) {
      $q.notify({
        type: 'warning',
        message: 'الفاتورة تُفتح من داخل زيارة مفتوحة — ابدأ زيارة للعميل أولاً',
      });
      await router.replace({ name: 'visits', query: { new: '1' } });
      return;
    }
    state.visit_id = requestedVisitId;
    state.customer_id = Number(requestedVisit.customer_id);
  } catch (err) {
    loadError.value = apiError(err, 'تعذر تحميل بيانات شاشة الفاتورة');
  } finally {
    loading.value = false;
  }
});
</script>

<style scoped>
.invoice-items-scroll {
  max-height: 55vh;
  overflow: auto;
  border: 1px solid #e3ebe9;
  border-radius: 10px;
}

/* تنسيق موحّد لجداول الفاتورة (الأصناف + المعاينة) */
.invoice-table {
  width: 100%;
  border-collapse: separate;
  border-spacing: 0;
  direction: rtl;
}
.invoice-table thead th {
  position: sticky;
  top: 0;
  z-index: 1;
  background: #eef4f3;
  color: #2f5c58;
  font-weight: 700;
  font-size: 13px;
  text-align: right;
  white-space: nowrap;
  padding: 12px 10px;
  border-bottom: 2px solid #c8dbd8;
}
.invoice-table thead th.text-center {
  text-align: center;
}
.invoice-table tbody td {
  vertical-align: middle;
  padding: 10px;
  border-bottom: 1px solid #eef1f1;
  font-size: 13.5px;
}
.invoice-table tbody tr:hover {
  background: #f6faf9;
}
.invoice-table tbody tr.bg-teal-1 {
  background: #e6f4f1 !important;
}
.invoice-table tbody tr:last-child td {
  border-bottom: none;
}

/* عمود الصنف */
.invoice-items-table .item-name {
  font-weight: 700;
  font-size: 13.5px;
  line-height: 1.3;
}

/* إبراز سعر البيع */
.invoice-items-table .sale-price-cell .price-value {
  display: inline-block;
  font-size: 15px;
  font-weight: 800;
  color: var(--q-primary, #0d9488);
  background: #e6f4f1;
  border: 1px solid #c8dbd8;
  border-radius: 8px;
  padding: 3px 10px;
}

/* حقل الكمية */
.invoice-items-table .qty-input {
  max-width: 110px;
  margin: 0 auto;
}

.sticky-invoice-bar {
  position: sticky;
  bottom: 12px;
  z-index: 10;
  border-radius: 14px;
  background: linear-gradient(135deg, #e8a33d 0%, #d48c25 100%);
  color: #2b1e03;
  box-shadow: 0 8px 22px rgba(0, 0, 0, 0.16);
}
</style>
