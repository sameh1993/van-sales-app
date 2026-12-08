import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

import AppLayout from '@/layouts/AppLayout.vue';
import ForecastList from '@/pages/ForecastList.vue';
import ForecastDetail from '@/pages/ForecastDetail.vue';
import ForecastForm from '@/pages/ForecastForm.vue';
import NotFound from '@/pages/NotFound.vue';

const router = createRouter({
  history: createWebHistory('/app'),
  routes: [
    {
      path: '/',
      component: AppLayout,
      children: [
        { path: '', redirect: { name: 'forecasts' } },
        { path: 'forecasts', name: 'forecasts', component: ForecastList },
        { path: 'forecasts/new', name: 'forecast-new', component: ForecastForm, meta: { mode: 'new' } },
        { path: 'forecasts/:id', name: 'forecast-detail', component: ForecastDetail, props: true },
        { path: 'forecasts/:id/edit', name: 'forecast-edit', component: ForecastForm, props: true, meta: { mode: 'edit' } },
        { path: ':pathMatch(.*)*', name: 'not-found', component: NotFound },
      ],
    },
  ],
});

router.beforeEach(async (to) => {
  const auth = useAuthStore();
  if (!auth.loaded) {
    try {
      await auth.load();
    } catch (error) {
      // 401 بيتم تحويله لصفحة الدخول من interceptor الـ http
      return false;
    }
  }

  if (to.meta.mode === 'new' && !auth.canCreateForecast) {
    return { name: 'forecasts' };
  }

  return true;
});

router.afterEach((to) => {
  const title = to.name === 'forecast-detail' ? 'تفاصيل الفوركاست' : 'الفوركاست';
  document.title = `${title} — نظام المناديب`;
});

export default router;
