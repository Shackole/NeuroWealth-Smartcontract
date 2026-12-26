'use client';

import { stellarConfig } from '@/lib/stellarConfig';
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

const EXPECTED_NETWORK: NetworkType = stellarConfig.network;

export const useWalletStore = create<WalletState>()(
  persist(
    (set) => ({
      publicKey: null,
      // This is the network used to build and sign transactions in this app.
      network: EXPECTED_NETWORK,
      xlmBalance: null,
      isConnecting: false,
      isFreighterInstalled: false,
      networkMismatch: false,
      error: null,

      setPublicKey: (key) => set({ publicKey: key, network: key ? EXPECTED_NETWORK : 'unknown' }),
      setNetwork: (network) =>
        set({
          network,
          networkMismatch: network !== 'unknown' && network !== EXPECTED_NETWORK,
        }),
      setXlmBalance: (balance) => set({ xlmBalance: balance }),
      setIsConnecting: (val) => set({ isConnecting: val }),
      setIsFreighterInstalled: (val) => set({ isFreighterInstalled: val }),
      setNetworkMismatch: (val) => set({ networkMismatch: val }),
      setError: (err) => set({ error: err }),

      disconnect: () =>
        set({
          publicKey: null,
          xlmBalance: null,
          network: 'unknown',
          networkMismatch: false,
          error: null,
        }),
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
