<template>
  <div>
    <div class="row items-center justify-between q-mb-md q-gutter-sm">
      <div>
        <div class="text-h5 text-weight-bold">الزيارات العاجلة</div>
        <div class="text-caption text-grey-7">تكليفات مدير المبيعات أو المشرف الموجهة إليك.</div>
      </div>
      <q-btn outline color="primary" icon="refresh" label="تحديث" no-caps :loading="loading" @click="loadVisits" />
    </div>

    <q-banner v-if="error" rounded class="bg-negative text-white q-mb-md">
      {{ error }}
    </q-banner>

    <q-banner rounded class="bg-amber-2 text-dark q-mb-md">
      <template #avatar><q-icon name="bolt" color="orange-10" /></template>
      افتح الزيارة من القائمة العامة وسجّل الفاتورة أو المرتجع أو التحصيل؛ إقفالها هناك يرحّل جميع العمليات مرة واحدة.
    </q-banner>

    <div v-if="!loading && rows.length === 0" class="column flex-center q-pa-xl text-center">
      <q-icon name="task_alt" size="54px" color="positive" />
      <div class="text-h6 q-mt-md">لا توجد زيارات عاجلة مفتوحة</div>
      <div class="text-caption text-grey-7">ستظهر هنا أي زيارة جديدة يكلفك بها المدير أو المشرف.</div>
    </div>

    <div v-else class="column q-gutter-md">
      <q-card v-for="visit in rows" :key="visit.id" flat bordered>
        <q-card-section class="row items-start justify-between q-col-gutter-md">
          <div class="col">
            <div class="row items-center q-gutter-sm">
              <div class="text-h6 text-weight-bold">{{ visit.customer_name }}</div>
              <q-badge color="orange-9" label="عاجلة" />
            </div>
            <div class="text-caption text-grey-7 q-mt-xs">
              {{ visit.visit_no }} · {{ visit.visit_date }}
            </div>
            <div v-if="visit.notes" class="q-mt-md">{{ visit.notes }}</div>
          </div>
          <div class="col-12 col-sm-auto">
            <div class="column q-gutter-sm">
              <q-btn color="primary" icon="open_in_new" label="فتح الزيارة وتسجيل التعامل" no-caps :to="{ name: 'visit-detail', params: { id: visit.id } }" />
            </div>
          </div>
        </q-card-section>
      </q-card>
    </div>
  </div>
</template>

<script setup>
import { onMounted, ref } from 'vue';
import http, { apiError } from '@/api/http';

const rows = ref([]);
const loading = ref(false);
const error = ref('');

async function loadVisits() {
  loading.value = true;
  error.value = '';
  try {
    const { data } = await http.get('/urgent-visits');
    rows.value = data.rows || [];
  } catch (requestError) {
    error.value = apiError(requestError, 'تعذر تحميل الزيارات العاجلة');
  } finally {
    loading.value = false;
  }
}

onMounted(loadVisits);
</script>
