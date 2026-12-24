import { fileURLToPath, URL } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import { quasar, transformAssetUrls } from '@quasar/vite-plugin';

const expressTarget = process.env.APP_SERVER_URL || 'http://127.0.0.1:3000';

/**
 * مسارات EJS التي يخدمها Express، وملفات PWA الثابتة (manifest / service worker / icons).
 * أي مسار جديد في server.js يجب إضافته هنا، وإلا عرض Vite رسالة
 * "The server is configured with a public base URL of /app/" بدل الصفحة.
 */
const expressPaths = [
  '/api', '/css', '/login', '/logout', '/dashboard',
  '/warehouses', '/items', '/customers', '/suppliers', '/users', '/roles',
  '/forecasts', '/issue-vouchers', '/transfers', '/rep-transfers',
  '/receipt-vouchers', '/return-vouchers', '/invoices', '/visits',
  '/urgent-visits', '/targets', '/settings', '/invoice-returns',
  '/settlements', '/cash-remittances', '/treasuries', '/price-lists',
  '/promotions', '/reports', '/team-followup', '/routes', '/distribution-routes',
  // ملفات PWA الموجودة في public/ ويخدمها Express على الجذر
  '/manifest.json', '/sw.js', '/icons',
];

// const expressPaths = [
//   '/login', '/logout', "/home"
// ];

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
    // كل شاشات EJS تُمرَّر إلى Express، بينما يبقى /app والملفات الداخلية لـ Vite.
    proxy: Object.fromEntries(expressPaths.map((routePath) => [routePath, expressTarget])),
  },
});
