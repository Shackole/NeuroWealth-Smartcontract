'use client';

import useSWR from 'swr';
import { useWalletStore } from './walletStore';
import { fetchVaultState, VaultState } from './stellar';
import {
  getEarningsSummary,
  getPortfolioValueHistory,
  getRecentTransactions,
  EarningsSummary,
  ChartDataPoint,
  TransactionRecord,
} from './database';

/** Full shape returned by usePortfolio */
export interface PortfolioData {
  vaultState: VaultState;
  earnings: EarningsSummary;
  chartData: ChartDataPoint[];
  transactions: TransactionRecord[];
}

const REFRESH_INTERVAL_MS = 30_000; // 30 seconds

async function fetchPortfolio(publicKey: string): Promise<PortfolioData> {
  const [vaultState, earnings, chartData, transactions] = await Promise.all([
    fetchVaultState(publicKey),
    getEarningsSummary(publicKey),
    getPortfolioValueHistory(publicKey),
    getRecentTransactions(publicKey),
  ]);
  return { vaultState, earnings, chartData, transactions };
}

const EMPTY_DATA: PortfolioData = {
  vaultState: { balance: 0, strategy: 'Balanced', exchangeRate: 1.042, apy: 8.4 },
  earnings: { today: 0, week: 0, month: 0 },
  chartData: [],
  transactions: [],
};

/**
 * usePortfolio — SWR-powered portfolio data hook.
 *
 * - Auto-refreshes every 30 seconds while the tab is visible.
 * - Revalidates on window focus.
 * - Exposes `isLoading`, `error`, and a `refresh` function.
 */
export function usePortfolio(publicKey: string | null, network = 'unknown') {
  // Reconnecting to the same address must not reuse an earlier in-flight request.
  const revision = useWalletStore((state) => state.revision);
  const { data, error, isLoading, mutate } = useSWR<PortfolioData>(
    publicKey && network !== 'unknown' ? ['portfolio', network, publicKey, revision] : null,
    () => fetchPortfolio(publicKey!),
    {
      refreshInterval: REFRESH_INTERVAL_MS,
      revalidateOnFocus: true,
      dedupingInterval: 5_000,
      // Never carry an old account/network's portfolio into the new cache key.
      keepPreviousData: false,
    }
  );

  return {
    data: data ?? EMPTY_DATA,
    isLoading,
    error: error as Error | undefined,
    refresh: () => mutate(),
  };
}
