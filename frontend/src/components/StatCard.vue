<template>
  <q-card flat bordered class="stat-card" :class="{ 'stat-card--lost': highlight }">
    <q-card-section class="q-pa-md">
      <div class="row items-center justify-between no-wrap">
        <div class="stat-label">{{ label }}</div>
        <q-icon :name="icon" size="20px" :style="highlight ? 'color:#e8a33d' : 'color:#0f5257'" />
      </div>
      <div class="stat-value num q-mt-xs" :style="highlight ? 'color:#fff' : 'color:#0f5257'">
        {{ value }}
      </div>
      <slot />
    </q-card-section>
  </q-card>
</template>

<script setup>
defineProps({
  label: { type: String, required: true },
  value: { type: [String, Number], default: 0 },
  icon: { type: String, default: 'analytics' },
  highlight: { type: Boolean, default: false },
});
</script>
