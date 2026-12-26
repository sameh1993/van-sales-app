import { defineStore } from 'pinia';
import http, { resetCsrfToken, setCsrfToken } from '@/api/http';

export const useAuthStore = defineStore('auth', {
  state: () => ({ user: null, loaded: false }),
  getters: {
    role: (state) => (state.user ? state.user.role : null),
    isRep: (state) => !!state.user && !!state.user.repId,
    isSupervisor: (state) => !!state.user && !state.user.repId && (state.user.visitScheduleScopes || []).includes('team'),
    canCreateForecast: (state) => !!state.user && (state.user.permissions || []).includes('forecast.propose'),
    canCreateInvoice: (state) => !!state.user && !!state.user.repId && (state.user.permissions || []).includes('invoice.create'),
    canAssignUrgentVisit: (state) => !!state.user && (state.user.permissions || []).includes('urgent_visit.assign'),
    canViewUrgentVisits: (state) => !!state.user && !!state.user.repId && (state.user.permissions || []).includes('visit.create'),
    canViewCustomerDebts: (state) => !!state.user && !!state.user.repId && (state.user.permissions || []).includes('customer_debt.view'),
    canViewTreasury: (state) => !!state.user && (state.user.permissions || []).includes('treasury.view'),
    canScheduleVisits: (state) => !!state.user && (state.user.permissions || []).includes('visit.schedule'),
    canAccessVisits: (state) => !!state.user && (!!state.user.repId || ((state.user.permissions || []).includes('visit.schedule') && (state.user.visitScheduleScopes || []).includes('team'))),
    canManageTeamVisitsInApp: (state) => !!state.user && !state.user.repId && (state.user.permissions || []).includes('visit.schedule') && (state.user.visitScheduleScopes || []).includes('team'),
    canSubmitSettlement: (state) => !!state.user && (
      (state.user.permissions || []).includes('rep_stocktake.review')
      || (state.user.permissions || []).includes('cash_transfer.confirm')
    ),
    canCloseDay: (state) => !!state.user && !!state.user.repId && (state.user.permissions || []).includes('day_close.create'),
    canAccessSettlements: (state) => !!state.user && (
      (!!state.user.repId && (state.user.permissions || []).includes('day_close.create'))
      || (state.user.permissions || []).includes('rep_stocktake.review')
      || (state.user.permissions || []).includes('cash_transfer.confirm')
    ),
    canRequestRemittance: (state) => !!state.user && !!state.user.repId && (state.user.permissions || []).includes('cash_transfer.request'),
    canConfirmRemittance: (state) => !!state.user && (state.user.permissions || []).includes('cash_transfer.confirm'),
    canAccessRemittances: (state) => !!state.user && ((!!state.user.repId && (state.user.permissions || []).includes('cash_transfer.request')) || (state.user.permissions || []).includes('cash_transfer.confirm')),
    canViewFollowup: (state) => !!state.user && (state.user.permissions || []).includes('rep_daily_followup.view'),
    canViewRoutes: (state) => !!state.user && (
      (state.user.permissions || []).includes('visit.schedule')
      || (state.user.permissions || []).includes('collection.review')
    ),
    canManageRoutes: (state) => !!state.user && (state.user.permissions || []).includes('visit.schedule'),
    // الصلاحيات الحقيقية كما يرسلها السيرفر (الوصف العربي والنطاق من جدول RBAC)
    permissionGrants: (state) => (state.user && Array.isArray(state.user.permissionGrants))
      ? state.user.permissionGrants
      : (state.user?.permissions || []).map((code) => ({
        code,
        description: code,
        module: '',
        scopes: [],
        approvalLimit: null,
      })),
  },
  actions: {
    async load(force = false) {
      if (this.loaded && !force) return this.user;
      const { data } = await http.get('/me');
      this.user = data.user;
      this.loaded = true;
      return this.user;
    },
    async login(username, password) {
      const { data } = await http.post('/auth/login', { username, password });
      setCsrfToken(data.csrfToken);
      this.user = data.user;
      this.loaded = true;
      return this.user;
    },
    async logout() {
      await http.post('/logout');
      resetCsrfToken();
      this.user = null;
      this.loaded = false;
    },
  },
});
