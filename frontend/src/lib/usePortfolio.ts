'use client';

import { useEffect, useState } from 'react';
import useSWR from 'swr';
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

/**
 * Fetcher used by SWR. The key is `['portfolio', publicKey]`.
 * Returns null when publicKey is absent so SWR suspends silently.
 */
async function fetchPortfolio(
  _key: string,
  _network: string,
  publicKey: string
): Promise<Omit<PortfolioData, 'transactions'>> {
  const [vaultState, earnings, chartData] = await Promise.all([
    fetchVaultState(publicKey),
    getEarningsSummary(publicKey),
    getPortfolioValueHistory(publicKey),
  ]);
  return { vaultState, earnings, chartData };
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
  const { data, error, isLoading, mutate } = useSWR<Omit<PortfolioData, 'transactions'>>(
    publicKey ? ['portfolio', network, publicKey] : null,
    ([_key, activeNetwork, pk]: [string, string, string]) => fetchPortfolio(_key, activeNetwork, pk),
    {
      refreshInterval: REFRESH_INTERVAL_MS,
      revalidateOnFocus: true,
      dedupingInterval: 5_000,
      // Never carry an old account/network's portfolio into the new cache key.
      keepPreviousData: false,
    }
  );

  const history = useTransactionHistory(publicKey, network);
  return {
    history,
    data: { ...(data ?? EMPTY_DATA), transactions: history.rows },
    isLoading,
    error: error as Error | undefined,
    refresh: () => mutate(),
  };
}

type Cursor = Pick<TransactionRecord, 'timestamp' | 'id'>;

function newestFirst(a: Cursor, b: Cursor) {
  return Date.parse(b.timestamp) - Date.parse(a.timestamp) || b.id.localeCompare(a.id);
}

// The frontend adapter returns a complete fixture array. Keep keyset selection
// here until the authenticated agent history endpoint supports cursors.
async function readPage(wallet: string, cursor: Cursor | null) {
  const records = await getRecentTransactions(wallet);
  const unique = new Map(records.map(row => [row.id, row]));
  const remaining = [...unique.values()]
    .filter(row => !cursor || newestFirst(row, cursor) > 0)
    .sort(newestFirst);
  const rows = remaining.slice(0, 2);
  return { rows, next: remaining.length > rows.length ? rows[rows.length - 1] : null };
}

interface HistoryState {
  scope: string;
  rows: TransactionRecord[];
  cursor: Cursor | null;
  status: 'loading' | 'error' | 'more' | 'end';
}

function initialHistory(scope: string): HistoryState {
  return { scope, rows: [], cursor: null, status: scope ? 'loading' : 'end' };
}

export function useTransactionHistory(wallet: string | null, network: string) {
  const scope = wallet ? JSON.stringify([network, wallet]) : '';
  const [state, setState] = useState(() => initialHistory(scope));
  const { rows, cursor, status } = state.scope === scope ? state : initialHistory(scope);

  useEffect(() => {
    if (scope !== state.scope) {
      setState(initialHistory(scope));
      return;
    }
    if (!wallet || status !== 'loading') return;
    let active = true;
    void readPage(wallet, cursor).then(page => {
      if (!active) return;
      setState(previous => {
        const merged = new Map(previous.rows.map(row => [row.id, row]));
        for (const row of page.rows) merged.set(row.id, row);
        return { scope, rows: [...merged.values()], cursor: page.next, status: page.next ? 'more' : 'end' };
      });
    }).catch(() => {
      if (active) setState(previous => ({ ...previous, status: 'error' }));
    });
    return () => { active = false; };
  }, [scope, state.scope, wallet, cursor, status]);

  function loadMore() {
    setState(previous => previous.status === 'more' || previous.status === 'error'
      ? { ...previous, status: 'loading' } : previous);
  }

  return { rows, status, loadMore };
}
