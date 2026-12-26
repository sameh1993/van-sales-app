import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { Dialog, Loading, Notify, Quasar } from 'quasar';

import '@quasar/extras/material-icons/material-icons.css';
import 'quasar/src/css/index.sass';
import './css/app.scss';

import App from './App.vue';
import router from './router';

// تسجيل Service Worker على بادئة التطبيق (/ محلياً، /app/ على Vercel)
const APP_BASE = import.meta.env.VITE_APP_BASE || '/';
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register(`${APP_BASE}sw.js`, { scope: APP_BASE })
    .then((registration) => {
      console.log('SW registered:', registration.scope);
    })
    .catch((error) => {
      console.error('SW registration failed:', error);
    });
}

const app = createApp(App);

app.use(createPinia());
app.use(router);
app.use(Quasar, {
  plugins: { Dialog, Loading, Notify },
  config: {
    notify: { position: 'top', timeout: 3500, actions: [{ icon: 'close', color: 'white' }] },
  },
});

app.mount('#q-app');
