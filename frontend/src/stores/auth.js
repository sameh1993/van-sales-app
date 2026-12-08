import { defineStore } from 'pinia';
import http from '@/api/http';

export const useAuthStore = defineStore('auth', {
  state: () => ({ user: null, loaded: false }),
  getters: {
    role: (state) => (state.user ? state.user.role : null),
    isRep: (state) => state.user && state.user.role === 'rep',
    isSupervisor: (state) =>
      !!state.user && ['admin', 'warehouse_manager', 'warehouse_keeper', 'sales_manager'].includes(state.user.role),
    canCreateForecast: (state) =>
      !!state.user && ['rep', 'admin', 'sales_manager', 'warehouse_manager'].includes(state.user.role),
  },
  actions: {
    async load(force = false) {
      if (this.loaded && !force) return this.user;
      const { data } = await http.get('/me');
      this.user = data.user;
      this.loaded = true;
      return this.user;
    },
  },
});
