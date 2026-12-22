'use client';

import { create } from 'zustand';

export type NetworkType = 'testnet' | 'mainnet' | 'unknown';

export interface WalletState {
  publicKey: string | null;
  network: NetworkType;
  revision: number;
  xlmBalance: string | null;
  isConnecting: boolean;
  isFreighterInstalled: boolean;
  networkMismatch: boolean;
  error: string | null;

  setPublicKey: (key: string | null, network?: NetworkType) => void;
  setNetwork: (network: NetworkType) => void;
  setXlmBalance: (balance: string | null, revision?: number) => void;
  setIsConnecting: (val: boolean) => void;
  setIsFreighterInstalled: (val: boolean) => void;
  setNetworkMismatch: (val: boolean) => void;
  setError: (err: string | null) => void;
  disconnect: () => void;
}

const expectedNetwork = process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? 'testnet';

// A remembered address is not an authorized session. Keep identity in memory.
export const useWalletStore = create<WalletState>((set, get) => ({
  publicKey: null,
  network: 'unknown',
  revision: 0,
  xlmBalance: null,
  isConnecting: false,
  isFreighterInstalled: false,
  networkMismatch: false,
  error: null,

  setPublicKey: (publicKey, network = publicKey ? get().network : 'unknown') =>
    set((state) => {
      if (publicKey === state.publicKey && network === state.network) return state;
      return {
        publicKey,
        network,
        revision: state.revision + 1,
        xlmBalance: null,
        error: null,
        networkMismatch: !!publicKey && network !== expectedNetwork,
      };
    }),
  setNetwork: (network) => get().setPublicKey(get().publicKey, network),
  setXlmBalance: (xlmBalance, revision = get().revision) =>
    set((state) => state.publicKey && state.revision === revision ? { xlmBalance } : state),
  setIsConnecting: (isConnecting) => set({ isConnecting }),
  setIsFreighterInstalled: (isFreighterInstalled) => set({ isFreighterInstalled }),
  setNetworkMismatch: (networkMismatch) => set({ networkMismatch }),
  setError: (error) => set({ error }),
  disconnect: () => get().setPublicKey(null),
}));
