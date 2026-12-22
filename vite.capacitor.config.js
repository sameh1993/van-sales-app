import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { quasar, transformAssetUrls } from '@quasar/vite-plugin';

/**
 * بناء تطبيق الموبايل لـ Capacitor (إنتاج APK).
 * الناتج يرحل إلى public/app بنفس المجلد لكنه بـ base relativa './'
 * حتى تتحمل الأصول من WebView في الأندرويد بدون مسارات مطلقة.
 */
export default defineConfig({
  root: fileURLToPath(new URL('./frontend', import.meta.url)),
  base: './',
  plugins: [
    vue({ template: { transformAssetUrls } }),
    quasar(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./frontend/src', import.meta.url)),
    },
  },
  build: {
    outDir: fileURLToPath(new URL('public/app', import.meta.url)),
    emptyOutDir: true,
  },
  server: {
    port: 5000,
    strictPort: true,
  },
});
