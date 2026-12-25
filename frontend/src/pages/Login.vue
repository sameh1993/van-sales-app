<template>
  <q-layout view="lHh Lpr lFf" dir="rtl">
    <q-page-container>
      <q-page class="login-page">
        <q-card class="login-card q-pa-lg shadow-8">
      <div class="text-center q-mb-lg">
        <q-avatar size="72px" color="primary" text-color="white" icon="local_shipping" class="q-mb-sm" />
        <div class="text-h5 text-weight-bold">نظام المناديب</div>
        <div class="text-caption text-grey-7">تطبيق المبيعات الميداني</div>
      </div>

      <q-form @submit.prevent="submit" class="q-gutter-md">
        <q-input
          v-model="username"
          outlined
          dense
          label="اسم المستخدم"
          autocomplete="username"
          :disable="loading"
          autofocus
        >
          <template #prepend><q-icon name="person" /></template>
        </q-input>

        <q-input
          v-model="password"
          outlined
          dense
          type="password"
          label="كلمة المرور"
          autocomplete="current-password"
          :disable="loading"
        >
          <template #prepend><q-icon name="lock" /></template>
        </q-input>

        <div v-if="errorMsg" class="bg-red-1 text-negative q-pa-sm rounded-borders text-caption">
          {{ errorMsg }}
        </div>

        <q-btn
          type="submit"
          color="primary"
          class="full-width text-weight-bold"
          size="md"
          no-caps
          :loading="loading"
          label="دخول"
        />
      </q-form>
        </q-card>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup>
import { ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

const auth = useAuthStore();
const router = useRouter();
const route = useRoute();

const username = ref('');
const password = ref('');
const loading = ref(false);
const errorMsg = ref('');

async function submit() {
  errorMsg.value = '';
  if (!username.value.trim() || !password.value) {
    errorMsg.value = 'أدخل اسم المستخدم وكلمة المرور';
    return;
  }
  loading.value = true;
  try {
    await auth.login(username.value.trim(), password.value);
    const redirect = typeof route.query.redirect === 'string'
      && route.query.redirect.startsWith('/')
      && !route.query.redirect.startsWith('//')
      && route.query.redirect !== '/login'
      ? route.query.redirect
      : null;
    await router.replace(redirect || (auth.isRep ? { name: 'home' } : { name: 'forecasts' }));
  } catch (error) {
    errorMsg.value = error.response?.data?.error || 'تعذر تسجيل الدخول، حاول مرة أخرى';
  } finally {
    loading.value = false;
  }
}
</script>

<style scoped>
.login-page {
  min-height: 100vh;
  display: flex;
  align-items: center;
  justify-content: center;
  background: linear-gradient(160deg, #0f5257 0%, #0a3a3e 100%);
  padding: 16px;
}
.login-card {
  width: 100%;
  max-width: 380px;
  border-radius: 16px;
}
</style>
