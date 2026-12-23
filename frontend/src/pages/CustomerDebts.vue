<template>
  <div>
    <div class="row items-center justify-between q-mb-md q-gutter-sm"><div><div class="text-h5 text-weight-bold">مديونية العملاء</div><div class="text-caption text-grey-7">الأرصدة من الأستاذ المساعد للقيود المرحلة.</div></div><q-btn flat round icon="refresh" :loading="loading" aria-label="تحديث" @click="load" /></div>
    <q-card flat bordered class="q-mb-md"><q-card-section class="row q-col-gutter-md items-center"><div class="col-12 col-sm-7"><q-input v-model="search" outlined dense clearable label="ابحث باسم العميل" @keyup.enter="searchDebts" @clear="clearSearch"><template #append><q-icon name="search" /></template></q-input></div><div class="col-12 col-sm-5 text-sm-left"><span class="text-caption text-grey-7">إجمالي المديونية:</span> <strong class="num">{{ money(totalBalance) }} ج.م</strong></div></q-card-section></q-card>
    <q-banner v-if="error" rounded class="bg-red-1 text-negative q-mb-md">{{ error }}</q-banner>
    <div v-if="loading" class="q-pa-xl text-center"><q-spinner color="primary" size="40px" /></div>
    <q-card v-else flat bordered><q-list v-if="rows.length" separator><q-item v-for="row in rows" :key="row.id"><q-item-section avatar><q-avatar color="red-1" text-color="negative" icon="person" /></q-item-section><q-item-section><q-item-label class="text-weight-bold">{{ row.name }}</q-item-label><q-item-label v-if="row.phone" caption>{{ row.phone }}</q-item-label></q-item-section><q-item-section side class="text-weight-bold num">{{ money(row.balance) }} ج.م</q-item-section></q-item></q-list><q-card-section v-else class="text-center text-grey-7">لا توجد مديونيات مطابقة.</q-card-section>
      <q-separator v-if="total > pageSize"/><q-card-actions v-if="total > pageSize" align="between"><q-btn flat icon="chevron_right" label="السابق" no-caps :disable="page <= 1" @click="changePage(page-1)"/><div class="text-caption">صفحة {{ page }} من {{ Math.ceil(total/pageSize) }}</div><q-btn flat icon-right="chevron_left" label="التالي" no-caps :disable="page >= Math.ceil(total/pageSize)" @click="changePage(page+1)"/></q-card-actions>
    </q-card>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import http, { apiError } from '@/api/http';

const rows = ref([]); const search = ref(''); const page = ref(1); const pageSize = 50; const total = ref(0); const totalBalance = ref('0.0000'); const loading = ref(false); const error = ref('');
function money(value) { return new Intl.NumberFormat('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Number(value || 0)); }
async function load() { loading.value = true; error.value = ''; try { const { data } = await http.get('/customer-debts', { params: { page: page.value, pageSize, search: search.value } }); rows.value = data.rows || []; total.value = Number(data.total || 0); totalBalance.value = String(data.totalBalance || '0.0000'); } catch (e) { error.value = apiError(e, 'تعذر تحميل مديونية العملاء'); } finally { loading.value = false; } }
async function changePage(value) { page.value = value; await load(); }
async function searchDebts() { page.value = 1; await load(); }
async function clearSearch() { page.value = 1; await load(); }
onMounted(load);
</script>
