import { create } from 'zustand';
import { Networks } from '@stellar/stellar-sdk';

export const vaultPassphrase =
  process.env.NEXT_PUBLIC_SOROBAN_NETWORK_PASSPHRASE || Networks.TESTNET;
export const vaultNetwork = vaultPassphrase === Networks.PUBLIC ? 'mainnet'
  : vaultPassphrase === Networks.TESTNET ? 'testnet' : 'unknown';

type Stage = 'simulation' | 'signing' | 'submitted' | 'confirmed' | 'failed';

export interface VaultEntry {
  wallet: string;
  operation: string;
  amount?: number;
  stage: Stage;
  hash?: string;
  ledger?: number;
  delayed?: boolean;
}

export const useVaultProgress = create<{ entries: VaultEntry[] }>(() => ({ entries: [] }));

export function pending(wallet: string) {
  return useVaultProgress.getState().entries.some(entry =>
    entry.wallet === wallet && entry.stage !== 'confirmed' && entry.stage !== 'failed');
}

// One in-flight vault operation per signer on the configured network.
// The lock is acquired synchronously before simulation or any wallet prompt.
export function beginOperation(wallet: string, operation: string, amount?: number) {
  if (pending(wallet)) throw new Error('Wait for the pending vault transaction.');
  const entry: VaultEntry = { wallet, operation, amount, stage: 'simulation' };
  useVaultProgress.setState(({ entries }) => ({
    entries: [entry, ...entries.filter(item =>
      item.stage !== 'failed' && (item.stage !== 'confirmed' || item.wallet !== wallet))],
  }));
  return (change: Partial<VaultEntry>) => updateOperation(wallet, change);
}

export function updateOperation(wallet: string, change: Partial<VaultEntry>) {
  useVaultProgress.setState(({ entries }) => ({
    entries: entries.map(entry => entry.wallet === wallet ? { ...entry, ...change } : entry),
  }));
}
