import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { Dialog, Loading, Notify, Quasar } from 'quasar';

import '@quasar/extras/material-icons/material-icons.css';
import 'quasar/src/css/index.sass';
import './css/app.scss';

import App from './App.vue';
import router from './router';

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
