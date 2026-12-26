import { create } from 'zustand';

export type VaultActivityStage = 'pending' | 'confirmed' | 'failed';

export interface VaultActivityEntry {
  id: string;
  wallet: string;
  operation: string;
  amount: number;
  network: string;
  stage: VaultActivityStage;
  message: string;
  hash?: string;
  updatedAt: number;
}

interface VaultActivityState {
  entries: VaultActivityEntry[];
  begin: (entry: Omit<VaultActivityEntry, 'id' | 'stage' | 'updatedAt'>) => string;
  update: (id: string, patch: Partial<Pick<VaultActivityEntry, 'stage' | 'message' | 'hash'>>) => void;
  dismiss: (id: string) => void;
}

export const useVaultActivity = create<VaultActivityState>((set) => ({
  entries: [],
  begin: (entry) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    set((state) => ({
      entries: [{ ...entry, id, stage: 'pending', updatedAt: Date.now() }, ...state.entries].slice(0, 8),
    }));
    return id;
  },
  update: (id, patch) => set((state) => ({
    entries: state.entries.map((entry) => entry.id === id
      ? { ...entry, ...patch, updatedAt: Date.now() }
      : entry),
  })),
  dismiss: (id) => set((state) => ({ entries: state.entries.filter((entry) => entry.id !== id) })),
}));
