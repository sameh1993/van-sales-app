<template>
  <q-layout view="hHh Lpr lFf">
    <q-header elevated class="bg-primary">
      <q-toolbar>
        <q-btn flat dense round icon="menu" aria-label="القائمة" @click="drawer = !drawer" />
        <q-toolbar-title class="text-weight-bold">
          <q-icon name="local_shipping" class="q-ml-sm" />
          نظام المناديب
        </q-toolbar-title>

        <q-btn flat dense round icon="home" :to="{ name: auth.isRep ? 'home' : 'forecasts' }" aria-label="القائمة الرئيسية" />

        <q-btn-dropdown flat no-caps>
          <template #label>
            <q-avatar size="30px" color="amber" text-color="dark" class="q-ml-sm">
              {{ initials }}
            </q-avatar>
            <div class="q-mr-sm text-right gt-xs">
              <div class="text-caption text-weight-bold" style="line-height: 1.1">{{ user?.name }}</div>
              <div class="text-caption" style="line-height: 1.1; opacity: 0.75">{{ roleLabel }}</div>
            </div>
          </template>

          <q-list dense style="min-width: 190px">
            <q-item>
              <q-item-section>
                <q-item-label class="text-weight-bold">{{ user?.name }}</q-item-label>
                <q-item-label caption>{{ roleLabel }}</q-item-label>
              </q-item-section>
            </q-item>
            <q-separator />
            <q-item clickable tag="a" href="/dashboard">
              <q-item-section avatar><q-icon name="dashboard" /></q-item-section>
              <q-item-section>الواجهة الكلاسيكية</q-item-section>
            </q-item>
            <q-item clickable @click="logout">
              <q-item-section avatar><q-icon name="logout" /></q-item-section>
              <q-item-section>خروج</q-item-section>
            </q-item>
          </q-list>
        </q-btn-dropdown>
      </q-toolbar>
    </q-header>

    <q-drawer v-model="drawer" side="right" bordered :width="230" class="bg-grey-10">
      <div class="q-pa-md text-white">
        <div class="text-h6 text-weight-bold">القائمة</div>
        <div class="text-caption" style="opacity: 0.7">{{ roleLabel }}</div>
      </div>

      <q-list dark padding>
        <q-item v-if="auth.isRep" clickable :to="{ name: 'home' }" exact active-class="bg-primary text-white">
          <q-item-section avatar><q-icon name="home" /></q-item-section>
          <q-item-section>الرئيسية</q-item-section>
        </q-item>
        <q-item clickable :to="{ name: 'forecasts' }" exact active-class="bg-primary text-white">
          <q-item-section avatar><q-icon name="trending_up" /></q-item-section>
          <q-item-section>الفوركاست</q-item-section>
        </q-item>

        <q-item v-if="auth.canAssignUrgentVisit" clickable tag="a" href="/urgent-visits">
          <q-item-section avatar><q-icon name="bolt" /></q-item-section>
          <q-item-section>تكليف زيارة عاجلة</q-item-section>
        </q-item>

        <template v-if="auth.canAccessVisits">
          <q-item clickable :to="{ name: 'visits' }" active-class="bg-primary text-white">
            <q-item-section avatar><q-icon name="event_note" /></q-item-section>
            <q-item-section>الزيارات</q-item-section>
          </q-item>
        </template>

        <template v-if="auth.canCreateInvoice">
          <q-item clickable :to="{ name: 'urgent-visits' }" active-class="bg-primary text-white">
            <q-item-section avatar><q-icon name="bolt" /></q-item-section>
            <q-item-section>الزيارات العاجلة</q-item-section>
          </q-item>

          <q-item clickable :to="{ name: 'invoice-new' }" active-class="bg-primary text-white">
            <q-item-section avatar><q-icon name="point_of_sale" /></q-item-section>
            <q-item-section>فاتورة بيع</q-item-section>
          </q-item>

          <q-item clickable :to="{ name: 'invoices' }" exact active-class="bg-primary text-white">
            <q-item-section avatar><q-icon name="receipt_long" /></q-item-section>
            <q-item-section>فواتير اليوم</q-item-section>
          </q-item>
        </template>

        <q-separator dark class="q-my-sm" />

        <q-item clickable tag="a" href="/dashboard">
          <q-item-section avatar><q-icon name="open_in_new" /></q-item-section>
          <q-item-section>النسخة الكلاسيكية</q-item-section>
        </q-item>

        <q-item v-if="auth.canViewCustomerDebts" clickable :to="{ name: 'customer-debts' }" exact active-class="bg-primary text-white">
          <q-item-section avatar><q-icon name="request_quote" /></q-item-section>
          <q-item-section>مديونية العملاء</q-item-section>
        </q-item>
      </q-list>
    </q-drawer>

    <q-page-container>
      <q-page class="q-pa-md">
        <div class="app-page">
          <router-view />
        </div>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup>
import { computed, ref } from 'vue';
import { storeToRefs } from 'pinia';
import { Notify } from 'quasar';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const { user } = storeToRefs(auth);
const drawer = ref(false);

const ROLE_LABELS = {
  admin: 'مدير النظام',
  warehouse_manager: 'مدير المخزن',
  warehouse_keeper: 'أمين المخزن',
  sales_manager: 'مشرف المبيعات',
  accountant: 'محاسب',
  finance_manager: 'مدير مالي',
  rep: 'مندوب',
};

const roleLabel = computed(() => ROLE_LABELS[auth.role] || auth.role || '');
const initials = computed(() => (user.value?.name ? user.value.name.substring(0, 2) : '؟'));

async function logout() {
  try {
    await auth.logout();
    window.location.assign('/login');
  } catch (error) {
    Notify.create({
      type: 'negative',
      message: error.response?.data?.error || 'تعذر تسجيل الخروج، حاول مرة أخرى',
    });
  }
}
</script>
