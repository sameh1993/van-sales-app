import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '@/stores/auth';

import AppLayout from '@/layouts/AppLayout.vue';
import Login from '@/pages/Login.vue';
import ForecastList from '@/pages/ForecastList.vue';
import ForecastDetail from '@/pages/ForecastDetail.vue';
import ForecastForm from '@/pages/ForecastForm.vue';
import InvoiceList from '@/pages/InvoiceList.vue';
import InvoiceForm from '@/pages/InvoiceForm.vue';
import InvoiceReceipt from '@/pages/InvoiceReceipt.vue';
import UrgentVisits from '@/pages/UrgentVisits.vue';
import Visits from '@/pages/Visits.vue';
import VisitDetail from '@/pages/VisitDetail.vue';
import Home from '@/pages/Home.vue';
import CustomerDebts from '@/pages/CustomerDebts.vue';
import Settlement from '@/pages/Settlement.vue';
import CashRemittance from '@/pages/CashRemittance.vue';
import Treasury from '@/pages/Treasury.vue';
import TeamFollowup from '@/pages/TeamFollowup.vue';
import Targets from '@/pages/Targets.vue';
import NotFound from '@/pages/NotFound.vue';
import RepToRepTransfer from '@/pages/RepToRepTransfer.vue';
import Permissions from '@/pages/Permissions.vue';
import Routes from '@/pages/Routes.vue';
import DistributionRoutes from '@/pages/DistributionRoutes.vue';

const router = createRouter({
  // محلياً الجذر /، وعلى Vercel يُضبط VITE_APP_BASE=/app/ ليتعايش مع الباك أوفيس
  history: createWebHistory(import.meta.env.VITE_APP_BASE || '/'),
  routes: [
    { path: '/login', name: 'login', component: Login, meta: { public: true } },
    {
      path: '/',
      component: AppLayout,
      children: [
        { path: '', redirect: { name: 'home' } },
        { path: 'home', name: 'home', component: Home, meta: { repOnly: true } },
        { path: 'customer-debts', name: 'customer-debts', component: CustomerDebts, meta: { repOnly: true, debtPermission: true } },
        { path: 'forecasts', name: 'forecasts', component: ForecastList },
        { path: 'forecasts/new', name: 'forecast-new', component: ForecastForm, meta: { mode: 'new' } },
        { path: 'forecasts/:id', name: 'forecast-detail', component: ForecastDetail, props: true },
        { path: 'forecasts/:id/edit', name: 'forecast-edit', component: ForecastForm, props: true, meta: { mode: 'edit' } },
        { path: 'invoices', name: 'invoices', component: InvoiceList, meta: { repOnly: true } },
        { path: 'invoices/new', name: 'invoice-new', component: InvoiceForm, meta: { repOnly: true } },
        { path: 'invoices/:id/edit', name: 'invoice-edit', component: InvoiceForm, props: true, meta: { repOnly: true, mode: 'edit' } },
        { path: 'invoices/:id/receipt', name: 'invoice-receipt', component: InvoiceReceipt, props: true, meta: { repOnly: true } },
        { path: 'settlements', name: 'settlements', component: Settlement, meta: { settlementAccess: true } },
        { path: 'cash-remittances', name: 'cash-remittances', component: CashRemittance, meta: { remittanceAccess: true } },
        { path: 'treasury', name: 'treasury', component: Treasury, meta: { repOnly: true, treasuryAccess: true } },
        { path: 'team-followup', name: 'team-followup', component: TeamFollowup, meta: { followupAccess: true } },
        { path: 'targets', name: 'targets', component: Targets, meta: { followupAccess: true } },
        { path: 'permissions', name: 'permissions', component: Permissions },
        { path: 'routes', name: 'routes', component: Routes, meta: { routeAccess: true } },
        { path: 'distribution-routes', name: 'distribution-routes', component: DistributionRoutes, meta: { routeAccess: true } },
        { path: 'visits', name: 'visits', component: Visits, meta: { visitAccess: true } },
        { path: 'visits/:id', name: 'visit-detail', component: VisitDetail, props: true, meta: { visitAccess: true } },
        { path: 'visits/urgent', name: 'urgent-visits', component: UrgentVisits, meta: { urgentAccess: true } },
    { path: 'rep-to-rep-transfer', name: 'rep-to-rep-transfer', component: RepToRepTransfer, meta: { repOnly: true } },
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
      // 401 بيتم التعامل معاه داخل التطبيق (بدون تحويل للباك أوفيس)
      if (to.meta.public) return true;
      return { name: 'login', query: to.fullPath && to.fullPath !== '/' ? { redirect: to.fullPath } : {} };
    }
  }

  if (to.meta.public) {
    if (auth.user) return { name: auth.isRep ? 'home' : 'forecasts' };
    return true;
  }
  if (!auth.user) return { name: 'login' };

  if (to.meta.mode === 'new' && !auth.canCreateForecast) {
    return { name: 'forecasts' };
  }

  if (to.meta.repOnly && !auth.canCreateInvoice) {
    return { name: 'forecasts' };
  }
  if (to.meta.urgentAccess && !auth.canViewUrgentVisits) {
    return { name: auth.isRep ? 'home' : 'forecasts' };
  }
  if (to.name === 'home' && !auth.isRep) return { name: 'forecasts' };
  if (to.meta.debtPermission && !auth.canViewCustomerDebts) return { name: 'home' };
  if (to.meta.treasuryAccess && !auth.canViewTreasury) return { name: 'home' };

  if (to.meta.visitAccess && !auth.canAccessVisits) return { name: 'forecasts' };
  if (to.meta.settlementAccess && !auth.canAccessSettlements) return { name: 'forecasts' };
  if (to.meta.remittanceAccess && !auth.canAccessRemittances) return { name: 'forecasts' };
  if (to.meta.followupAccess && !auth.canViewFollowup) return { name: 'forecasts' };
  if (to.meta.routeAccess && !auth.canViewRoutes) return { name: 'forecasts' };

  // الزيارة هي وحدة العمل (PROJECT_CONTEXT 1.9): لا تُفتح فاتورة بدون زيارة مفتوحة.
  if (to.name === 'invoice-new' && !to.query.visit_id) return { name: 'visits', query: { new: '1' } };

  return true;
});

const TITLES = {
  login: 'تسجيل الدخول',
  'forecast-detail': 'تفاصيل الفوركاست',
  invoices: 'فواتير اليوم',
  'invoice-new': 'فاتورة بيع جديدة',
  'invoice-edit': 'تعديل فاتورة بيع',
  'urgent-visits': 'الزيارات العاجلة',
  visits: 'الزيارات',
  'visit-detail': 'تفاصيل الزيارة',
  home: 'الرئيسية',
  'customer-debts': 'مديونية العملاء',
  settlements: 'إقفال اليوم',
  'cash-remittances': 'التوريد النقدي',
  treasury: 'خزنتي',
  'team-followup': 'متابعة الفريق',
  targets: 'أهداف المندوبين',
  permissions: 'صلاحياتي',
  routes: 'خطوط السير',
  'distribution-routes': 'خطوط التوزيع',
};

router.afterEach((to) => {
  const auth = useAuthStore();
  let title = TITLES[to.name] || 'الفوركاست';
  if (to.name === 'settlements') title = auth.isRep ? 'إقفال اليوم' : 'تسوية المندوب';
  document.title = `${title} — نظام المناديب`;
});

export default router;
