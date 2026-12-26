<template>
  <div>
    <div class="row items-center justify-between q-mb-md">
      <div>
        <div class="text-h5 text-weight-bold">صلاحياتي</div>
        <div class="text-caption text-grey-7">الصلاحيات الممنوحة لحسابك والنطاق المطبّق لكل صلاحية</div>
      </div>
      <q-btn flat round icon="refresh" aria-label="تحديث" :loading="loading" @click="reload" />
    </div>

    <q-card flat bordered class="q-mb-md">
      <q-card-section class="row items-center q-col-gutter-md">
        <div class="col-12 col-sm-4">
          <div class="text-caption text-grey-7">المستخدم</div>
          <div class="text-weight-bold">{{ auth.user?.name || '—' }}</div>
        </div>
        <div class="col-6 col-sm-4">
          <div class="text-caption text-grey-7">الدور</div>
          <div class="text-weight-bold">{{ roleLabel }}</div>
        </div>
        <div class="col-6 col-sm-4">
          <div class="text-caption text-grey-7">عدد الصلاحيات</div>
          <div class="text-weight-bold">{{ grants.length }}</div>
        </div>
      </q-card-section>
      <q-separator />
      <q-card-section class="q-gutter-sm">
        <span class="text-caption text-grey-7">ملخص النطاقات:</span>
        <q-chip v-for="entry in scopeSummary" :key="entry.scope" dense size="sm" :color="scopeColor(entry.scope)" text-color="white">
          {{ scopeLabel(entry.scope) }} ({{ entry.count }})
        </q-chip>
      </q-card-section>
    </q-card>

    <q-card flat bordered>
      <q-card-section class="row items-center justify-between">
        <div class="text-subtitle1 text-weight-bold">قائمة الصلاحيات</div>
        <q-input v-model="search" dense outlined clearable placeholder="بحث بالاسم أو الكود" style="min-width: 220px">
          <template #prepend><q-icon name="search" /></template>
        </q-input>
      </q-card-section>
      <q-separator />
      <q-list separator>
        <q-item v-for="grant in filteredGrants" :key="grant.code">
          <q-item-section avatar top>
            <q-icon name="verified_user" color="primary" />
          </q-item-section>
          <q-item-section>
            <q-item-label class="text-weight-bold">{{ grant.description }}</q-item-label>
            <q-item-label caption>{{ grant.code }}</q-item-label>
          </q-item-section>
          <q-item-section side top>
            <div class="row q-gutter-xs justify-end">
              <q-chip v-for="scope in grant.scopes" :key="scope" dense size="sm" :color="scopeColor(scope)" text-color="white">
                {{ scopeLabel(scope) }}
              </q-chip>
              <q-chip v-if="!grant.scopes?.length" dense size="sm" color="grey-6" text-color="white">غير محدد</q-chip>
            </div>
          </q-item-section>
        </q-item>
        <q-item v-if="!filteredGrants.length">
          <q-item-section class="text-center text-grey-7 q-py-lg">لا توجد صلاحيات مطابقة</q-item-section>
        </q-item>
      </q-list>
    </q-card>
  </div>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const loading = ref(false);
const search = ref('');

const ROLE_LABELS = {
  admin: 'مدير النظام',
  sales_manager: 'مشرف المبيعات',
  warehouse_manager: 'مدير المخزن',
  warehouse_keeper: 'أمين المخزن',
  accountant: 'محاسب',
  finance_manager: 'مدير مالي',
  rep: 'مندوب',
};

const SCOPE_LABELS = { all: 'الكل', team: 'الفريق', own: 'الخاص' };
const SCOPE_COLORS = { all: 'primary', team: 'teal-7', own: 'grey-7' };

const roleLabel = computed(() => ROLE_LABELS[auth.role] || auth.role || '—');
const grants = computed(() => auth.permissionGrants || []);
const filteredGrants = computed(() => {
  const term = String(search.value || '').trim().toLowerCase();
  if (!term) return grants.value;
  return grants.value.filter((g) => `${g.description} ${g.code} ${g.module || ''}`.toLowerCase().includes(term));
});
const scopeSummary = computed(() => {
  const counts = {};
  grants.value.forEach((grant) => {
    (grant.scopes || []).forEach((scope) => { counts[scope] = (counts[scope] || 0) + 1; });
  });
  return Object.entries(counts).map(([scope, count]) => ({ scope, count }));
});

function scopeLabel(scope) { return SCOPE_LABELS[scope] || scope; }
function scopeColor(scope) { return SCOPE_COLORS[scope] || 'grey-7'; }

async function reload() {
  loading.value = true;
  try { await auth.load(true); }
  finally { loading.value = false; }
}

onMounted(reload);
</script>
