<template>
  <q-banner
    v-if="isOffline"
    dense
    rounded
    class="bg-amber-1 text-dark q-mb-md"
    role="status"
    aria-label="حالة الاتصال"
  >
    <template #avatar>
      <q-icon name="wifi_off" color="warning" />
    </template>
    <div class="text-weight-bold">غير متصل بالشبكة</div>
    <div class="text-caption">سيتم حفظ الفواتير محليًا ومزامنتها عند عودة الاتصال.</div>
  </q-banner>

  <q-banner
    v-else-if="wasOffline"
    dense
    rounded
    class="bg-positive-1 text-positive q-mb-md"
    role="status"
    aria-label="حالة الاتصال"
  >
    <template #avatar>
      <q-icon name="wifi" color="positive" />
    </template>
    <div class="text-weight-bold">الاتصال返回</div>
    <div class="text-caption">يتم مزامنة البيانات المحفوظة محليًا تلقائيًا.</div>
  </q-banner>
</template>

<script setup>
import { ref, onMounted, onUnmounted } from 'vue';

const isOffline = ref(!navigator.onLine);
const wasOffline = ref(false);

function updateStatus() {
  const offline = !navigator.onLine;
  isOffline.value = offline;
  if (offline && !wasOffline.value) {
    wasOffline.value = true;
  }
  if (!offline && wasOffline.value) {
    wasOffline.value = true; // إظهارBanner返回 لفترة قصيرة
  }
}

onMounted(() => {
  updateStatus();
  window.addEventListener('online', updateStatus);
  window.addEventListener('offline', updateStatus);
});

onUnmounted(() => {
  window.removeEventListener('online', updateStatus);
  window.removeEventListener('offline', updateStatus);
});
</script>
