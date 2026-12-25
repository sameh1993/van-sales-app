import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { Dialog, Loading, Notify, Quasar } from 'quasar';

import '@quasar/extras/material-icons/material-icons.css';
import 'quasar/src/css/index.sass';
import './css/app.scss';

import App from './App.vue';
import router from './router';

// تسجيل Service Worker لتطبيق المبيعات على نطاق الجذر (السيرفر المستقل للتطبيق)
if ('serviceWorker' in navigator && import.meta.env.PROD) {
  navigator.serviceWorker.register('/sw.js', { scope: '/' })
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
