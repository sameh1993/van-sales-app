import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { quasar, transformAssetUrls } from '@quasar/vite-plugin';

/**
 * بناء تطبيق /app (Vue 3 + Quasar) داخل نفس سيرفر Express.
 * الناتج بيروح لـ public/app، والسيرفر بيخدمه على /app.
 */
export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  base: '/app/',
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
    proxy: {
      // سيرفر Express اللي بيخدم الـ API — غيّره بـ APP_SERVER_URL لو على بورت تاني
      '/api': process.env.APP_SERVER_URL || 'http://127.0.0.1:3000',
      '/login': process.env.APP_SERVER_URL || 'http://127.0.0.1:3000',
      '/logout': process.env.APP_SERVER_URL || 'http://127.0.0.1:3000',
      '/dashboard': process.env.APP_SERVER_URL || 'http://127.0.0.1:3000',
      '/urgent-visits': process.env.APP_SERVER_URL || 'http://127.0.0.1:3000',
    },
  },
});
