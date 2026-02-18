import { create } from 'zustand';
import { getTenantInfo, type TenantInfo } from '../utils/tenant';

interface TenantState {
  tenantInfo: TenantInfo;
  updateTenantInfo: () => void;
}

export const useTenantStore = create<TenantState>((set) => ({
  tenantInfo: getTenantInfo(),

  updateTenantInfo: () => {
    set({ tenantInfo: getTenantInfo() });
  },
}));
