<template>
  <div>
    <div class="row items-center justify-between q-mb-md">
      <div><div class="text-h5 text-weight-bold">أهلاً {{ auth.user?.name }}</div><div class="text-caption text-grey-7">ملخص عملك اليومي</div></div>
      <q-btn flat round icon="refresh" :loading="loading" aria-label="تحديث" @click="load" />
    </div>
    <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md">{{ error }}</q-banner>
    <div v-if="loading && !summary" class="q-pa-xl text-center"><q-spinner color="primary" size="42px" /></div>
    <template v-else-if="summary">
      <div class="row q-col-gutter-md q-mb-md">
        <div class="col-12 col-sm-6"><q-card flat bordered class="summary-card"><q-card-section><div class="text-caption text-grey-7">رصيد الخزنة</div><div class="text-h5 text-weight-bold num">{{ money(summary.treasuryCashBalance ?? summary.treasuryBalance) }} <small>ج.م</small></div></q-card-section><q-card-actions><q-btn flat color="primary" no-caps icon="account_balance_wallet" label="تفاصيل الخزنة" :to="{ name: 'treasury' }" /></q-card-actions></q-card></div>
        <div class="col-12 col-sm-6"><q-card flat bordered class="summary-card"><q-card-section><div class="text-caption text-grey-7">صافي مبيعات اليوم</div><div class="text-h5 text-weight-bold num">{{ money(summary.todayNetSales) }} <small>ج.م</small></div></q-card-section><q-card-actions><q-btn flat color="primary" no-caps icon="receipt_long" label="فواتير اليوم" :to="{ name: 'invoices' }" /></q-card-actions></q-card></div>
      </div>
      <q-card flat bordered class="q-mb-md" v-if="summary.target && summary.target.rows.length">
        <q-card-section class="row items-center justify-between">
          <div><div class="text-subtitle1 text-weight-bold">التارجيت الشهري</div><div class="text-caption text-grey-7">المحقق الصافي بعد المرتجعات</div></div>
          <div class="text-h5 text-weight-bold text-primary num">{{ pct(summary.target.totals.value.percentage) }}%</div>
        </q-card-section>
        <q-linear-progress :value="Math.min(Number(summary.target.totals.value.percentage || 0) / 100, 1)" color="secondary" track-color="grey-3" />
      </q-card>
      <q-card flat bordered class="q-mb-md"><q-card-section class="row items-center justify-between"><div><div class="text-subtitle1 text-weight-bold">مخزون العربية</div><div class="text-caption text-grey-7">{{ summary.stockItemCount }} صنف متاح</div></div><q-icon name="inventory_2" size="28px" color="primary" /></q-card-section><q-separator />
        <q-list v-if="summary.stockItems.length" separator><q-item v-for="(item,index) in summary.stockItems" :key="index"><q-item-section>{{ item.name }}</q-item-section><q-item-section side class="num">{{ item.qty }} {{ item.unit }}</q-item-section></q-item></q-list><q-card-section v-else class="text-grey-7">لا يوجد رصيد مخزون حالي.</q-card-section>
      </q-card>
      <div class="row q-col-gutter-md">
        <div class="col-12 col-sm-6"><q-card flat bordered><q-card-section class="row items-center q-gutter-md"><q-avatar color="amber-2" text-color="dark" icon="receipt_long"/><div><div class="text-caption text-grey-7">فواتير اليوم المرحلة</div><div class="text-h6 text-weight-bold">{{ summary.todayInvoiceCount }} فاتورة</div></div></q-card-section><q-card-actions><q-btn flat color="primary" no-caps label="عرض الفواتير" :to="{ name: 'invoices' }"/><q-btn flat color="primary" no-caps label="ابدأ زيارة" :to="{ name: 'visits', query: { new: '1' } }"/></q-card-actions></q-card></div>
        <div class="col-12 col-sm-6"><q-card flat bordered><q-card-section class="row items-center q-gutter-md"><q-avatar color="teal-1" text-color="primary" icon="event_note"/><div><div class="text-caption text-grey-7">الزيارات</div><div class="text-h6 text-weight-bold">تابع مواعيدك وتعاملات العملاء</div></div></q-card-section><q-card-actions><q-btn flat color="primary" no-caps label="قائمة الزيارات" :to="{ name: 'visits' }"/></q-card-actions></q-card></div>
      </div>
      <div class="row q-col-gutter-md q-mt-md">
        <div class="col-12 col-sm-6">
          <q-card flat bordered>
            <q-card-section class="row items-center q-gutter-md">
              <q-avatar color="teal-1" text-color="primary" icon="fact_check" />
              <div><div class="text-caption text-grey-7">إقفال اليوم</div><div class="text-subtitle1 text-weight-bold">جرد العربية ومطابقة الخزنة</div></div>
            </q-card-section>
            <q-card-actions>
              <q-btn flat color="primary" no-caps label="تسوية اليوم" :to="{ name: 'settlements' }" />
            </q-card-actions>
          </q-card>
        </div>
        <div class="col-12 col-sm-6">
          <q-card flat bordered>
            <q-card-section class="row items-center q-gutter-md">
              <q-avatar color="amber-2" text-color="dark" icon="savings" />
              <div><div class="text-caption text-grey-7">عهدة نقدية</div><div class="text-subtitle1 text-weight-bold">توريد إلى الخزنة الرئيسية</div></div>
            </q-card-section>
            <q-card-actions>
              <q-btn flat color="primary" no-caps label="طلب توريد نقدية" :to="{ name: 'cash-remittances' }" />
            </q-card-actions>
          </q-card>
        </div>
      </div>
      <div v-if="auth.canViewCustomerDebts" class="row justify-end q-mt-sm"><q-btn flat color="primary" no-caps icon="request_quote" label="متابعة مديونية العملاء" :to="{ name: 'customer-debts' }" /></div>
    </template>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import { useAuthStore } from '@/stores/auth';
import http, { apiError } from '@/api/http';

const auth = useAuthStore(); const summary = ref(null); const loading = ref(false); const error = ref('');
function money(value) { return new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value || 0)); }
function pct(value) { return Number(value || 0).toFixed(2); }
async function load() { loading.value = true; error.value = ''; try { const { data } = await http.get('/home'); summary.value = data.summary; } catch (e) { error.value = apiError(e, 'تعذر تحميل ملخص اليوم'); } finally { loading.value = false; } }
onMounted(load);
</script>

<style scoped>
.summary-card { border-radius: 14px; }
</style>
