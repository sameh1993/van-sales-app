<template>
  <q-badge :color="color" :label="label" class="q-px-sm q-py-xs" rounded />
</template>

<script setup>
import { computed } from 'vue';

const props = defineProps({
  status: { type: String, default: '' },
});

const STATUS = {
  proposed: { label: 'بانتظار الاعتماد', color: 'warning' },
  approved: { label: 'معتمد', color: 'info' },
  converted: { label: 'تحول لإذن صرف', color: 'positive' },
  rejected: { label: 'مرفوض', color: 'negative' },
};

const meta = computed(() => STATUS[props.status] || { label: props.status || '—', color: 'grey' });
const label = computed(() => meta.value.label);
const color = computed(() => meta.value.color);
</script>
