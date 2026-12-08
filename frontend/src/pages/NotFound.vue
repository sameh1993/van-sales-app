<template>
  <div class="text-center q-pa-xl">
    <q-icon name="search_off" size="56px" color="grey-6" />
    <div class="text-h6 q-mt-md">الصفحة غير موجودة</div>
    <div class="text-caption text-grey-7 q-mt-xs">الرابط اللي فتحته مش موجود في التطبيق.</div>
    <q-btn class="q-mt-lg" color="primary" label="رجوع للفوركاست" :to="{ name: 'forecasts' }" />
  </div>
</template>
