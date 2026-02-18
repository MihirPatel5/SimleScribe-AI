import type { Workplace } from '../api/workplace';
import { workplaceApi } from '../api/workplace';
import { create } from 'zustand';

interface WorkplaceState {
  activeWorkplace: Workplace | null;
  workplaces: Workplace[];
  isLoading: boolean;
  isVerified: boolean;
  fetchWorkplaces: () => Promise<void>;
  setActiveWorkplace: (workplace: Workplace | null) => void;
  setVerified: (status: boolean) => void;
}

export const useWorkplaceStore = create<WorkplaceState>((set) => ({
  activeWorkplace: null,
  workplaces: [],
  isLoading: false,
  isVerified: false,

  fetchWorkplaces: async () => {
    set({ isLoading: true });
    try {
      const response = await workplaceApi.getWorkplaces();
      set({ workplaces: response.data, isLoading: false });
    } catch (error) {
      set({ isLoading: false });
    }
  },

  setActiveWorkplace: (workplace) => set({ activeWorkplace: workplace, isVerified: false }),
  setVerified: (status) => set({ isVerified: status }),
}));
