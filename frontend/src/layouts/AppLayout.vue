<template>
  <q-layout view="hHh Lpr lFf">
    <q-header elevated class="bg-primary">
      <q-toolbar>
        <q-btn flat dense round icon="menu" aria-label="القائمة" @click="drawer = !drawer" />
        <q-toolbar-title class="text-weight-bold">
          <q-icon name="local_shipping" class="q-ml-sm" />
          نظام المناديب
        </q-toolbar-title>

        <q-btn flat dense round icon="home" to="/forecasts" aria-label="القائمة الرئيسية" />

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
        <q-item clickable :to="{ name: 'forecasts' }" exact active-class="bg-primary text-white">
          <q-item-section avatar><q-icon name="trending_up" /></q-item-section>
          <q-item-section>الفوركاست</q-item-section>
        </q-item>

        <q-separator dark class="q-my-sm" />

        <q-item clickable tag="a" href="/dashboard">
          <q-item-section avatar><q-icon name="open_in_new" /></q-item-section>
          <q-item-section>النسخة الكلاسيكية</q-item-section>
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
  rep: 'مندوب',
};

const roleLabel = computed(() => ROLE_LABELS[auth.role] || auth.role || '');
const initials = computed(() => (user.value?.name ? user.value.name.substring(0, 2) : '؟'));

function logout() {
  const form = document.createElement('form');
  form.method = 'POST';
  form.action = '/logout';
  document.body.appendChild(form);
  form.submit();
}
</script>
