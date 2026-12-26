import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { quasar, transformAssetUrls } from '@quasar/vite-plugin';

// في وضع التطوير فقط: نمرر طلبات API/الـ manifest/الأيقونات لسيرفر التطبيق المستقل (app-server.js)
const appServerTarget = process.env.APP_SERVER_URL || 'http://127.0.0.1:3001';

/**
 * تطبيق المبيعات (Vue 3 + Quasar) أصبح مستقلاً تماماً عن الباك أوفيس:
 * - يُخدم من جذر أصله الخاص (بورت/دومين التطبيق) — بدون بادئة /app.
 * - يبني إلى public/app/ ويخدمه app-server.js.
 */
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: process.env.VITE_APP_BASE || '/',
  plugins: [
    vue({ template: { transformAssetUrls } }),
    quasar(),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    outDir: fileURLToPath(new URL('../public/app', import.meta.url)),
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    strictPort: true,
    proxy: Object.fromEntries(
      ['/api', '/icons', '/manifest.json'].map((routePath) => [routePath, appServerTarget])
    ),
  },
});
