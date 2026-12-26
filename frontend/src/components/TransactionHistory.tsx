'use client';

import React, { useState, useMemo, useEffect, useRef, useLayoutEffect, useId } from 'react';
import { ArrowDownLeft, ArrowUpRight, RefreshCw, ExternalLink, Download, Filter, ChevronDown } from 'lucide-react';
import { TransactionRecord } from '@/lib/database';
import { groupTransactionsByDay } from '@/lib/transactionDays';
import { getExplorerUrl } from '@/lib/explorer';
import { useWalletStore } from '@/lib/walletStore';

interface TransactionHistoryProps {
  transactions: TransactionRecord[];
  hasMore?: boolean;
  onLoadMore?: () => void;
}

const ROWS_PER_PAGE = 20;

type SortField = 'timestamp' | 'amount';
type SortDirection = 'asc' | 'desc';
type FilterType = 'all' | 'deposit' | 'withdrawal' | 'rebalance';
const ACTIVITY_COLUMNS = ['Type', 'Amount', 'Asset', 'Tx Hash', 'Date / Time', 'Status'] as const;
const FILTER_CLASS = 'bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus-visible:ring-2 focus-visible:ring-emerald-500';
const DAY_MS = 86_400_000;

function transactionAsset(tx: TransactionRecord): string {
  return tx.asset || 'USDC';
}

type EarningsPeriod = 'daily' | 'weekly' | 'monthly' | 'yearly' | 'all';

function filterTransactions(
  transactions: TransactionRecord[],
  type: FilterType,
  asset: string,
  fromDate: string,
  toDate: string,
): TransactionRecord[] {
  const start = fromDate ? Date.parse(fromDate) : -Infinity;
  const end = toDate ? Date.parse(toDate) + DAY_MS : Infinity;

  return transactions.filter(tx => {
    if (type !== 'all' && tx.type !== type && !(type === 'withdrawal' && tx.type === 'withdraw')) return false;
    if (asset && transactionAsset(tx) !== asset) return false;
    if (!fromDate && !toDate) return true;
    const timestamp = Date.parse(tx.timestamp);
    return timestamp >= start && timestamp < end;
  });
}

function sortTransactions(transactions: TransactionRecord[], field: SortField, direction: SortDirection): TransactionRecord[] {
  return [...transactions].sort((a, b) => {
    let comparison = 0;
    if (field === 'timestamp') {
      comparison = new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime();
    } else {
      comparison = a.amount - b.amount;
    }
    return direction === 'asc' ? comparison : -comparison;
  });
}

function calculateEarnings(transactions: TransactionRecord[], period: EarningsPeriod): number {
  const now = new Date();
  let cutoff: Date;

  switch (period) {
    case 'daily':
      cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
      break;
    case 'weekly':
      cutoff = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      break;
    case 'monthly':
      cutoff = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
      break;
    case 'yearly':
      cutoff = new Date(now.getTime() - 365 * 24 * 60 * 60 * 1000);
      break;
    case 'all':
    default:
      return transactions
        .filter(tx => tx.type === 'rebalance' || tx.type === 'withdrawal')
        .reduce((sum, tx) => sum + tx.amount, 0);
  }

  return transactions
    .filter(tx => {
      const txDate = new Date(tx.timestamp);
      return txDate >= cutoff && (tx.type === 'rebalance' || tx.type === 'withdrawal');
    })
    .reduce((sum, tx) => sum + tx.amount, 0);
}

function exportToCSV(transactions: TransactionRecord[]): void {
  const rows = transactions.map(tx => [
    tx.type,
    tx.amount.toString(),
    transactionAsset(tx),
    tx.txHash ?? '',
    tx.timestamp,
    tx.status,
  ]);

  const csvContent = [ACTIVITY_COLUMNS, ...rows]
    .map(row => row.map(value => `"${value.replaceAll('"', '""')}"`).join(','))
    .join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a');
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = `neurowealth-transactions-${new Date().toISOString().split('T')[0]}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export const TransactionHistory: React.FC<TransactionHistoryProps> = ({ transactions, hasMore = false, onLoadMore }) => {
  const [display, setDisplay] = useState({ locale: 'en', timeZone: 'UTC' });
  useEffect(() => {
    const { locale, timeZone } = Intl.DateTimeFormat().resolvedOptions();
    setDisplay({ locale: document.documentElement.lang || locale, timeZone });
  }, []);

  const [typeFilter, setTypeFilter] = useState<FilterType>('all');
  const [assetFilter, setAssetFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [sortField, setSortField] = useState<SortField>('timestamp');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [earningsPeriod, setEarningsPeriod] = useState<EarningsPeriod>('all');

  const [visibleLimit, setVisibleLimit] = useState(ROWS_PER_PAGE);
  const tableId = useId();
  const firstNewRowId = useRef<string | null>(null);
  const firstNewRow = useRef<HTMLTableRowElement>(null);
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const toggleRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const assets = useMemo(() => [...new Set(transactions.map(transactionAsset))].sort(), [transactions]);
  const filteredTransactions = useMemo(
    () => filterTransactions(transactions, typeFilter, assetFilter, fromDate, toDate),
    [transactions, typeFilter, assetFilter, fromDate, toDate],
  );

  const days = useMemo(() => {
    // Keep the day sections chronological, including when rows are sorted by amount.
    const chronological = sortTransactions(filteredTransactions, 'timestamp',
      sortField === 'timestamp' ? sortDirection : 'desc');
    return groupTransactionsByDay(chronological, display.timeZone).map((day) => ({
      ...day,
      transactions: sortField === 'amount'
        ? sortTransactions(day.transactions, sortField, sortDirection)
        : day.transactions,
    }));
  }, [filteredTransactions, sortField, sortDirection, display.timeZone]);
  const dateFormatter = new Intl.DateTimeFormat(display.locale, {
    timeZone: display.timeZone,
    dateStyle: 'long',
  });
  const timeFormatter = new Intl.DateTimeFormat(display.locale, {
    timeZone: display.timeZone,
    timeStyle: 'long',
  });

  const network = useWalletStore((state) => state.network);

  const earnings = useMemo(() => {
    return calculateEarnings(transactions, earningsPeriod);
  }, [transactions, earningsPeriod]);

  const orderedRows = days.flatMap((day) => day.transactions);
  const visibleCount = Math.min(visibleLimit, orderedRows.length);
  const visibleIds = new Set(orderedRows.slice(0, visibleCount).map((tx) => tx.id));

  useLayoutEffect(() => {
    firstNewRow.current?.focus({ preventScroll: true });
    firstNewRowId.current = null;
  }, [visibleLimit]);

  function loadMore() {
    const nextRow = orderedRows[visibleCount];
    if (!nextRow) return;
    firstNewRowId.current = nextRow.id;
    setVisibleLimit(visibleCount + ROWS_PER_PAGE);
  }

  function toggleDetails(id: string) {
    const isClosing = expandedIds.has(id);
    setExpandedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    if (isClosing) queueMicrotask(() => toggleRefs.current.get(id)?.focus());
  }

  if (transactions.length === 0) {
    return (
      <div className="glass-panel rounded-2xl p-6 text-center text-slate-400 text-sm">
        No transaction history found for this account.
      </div>
    );
  }

  return (
    <div className="glass-panel rounded-2xl p-6">
      <div className="flex items-center justify-between mb-4">
        <div>
          <h3 className="text-lg font-bold text-white tracking-tight">Transaction History</h3>
          <p className="text-xs text-slate-400">On-chain Soroban vault events</p>
        </div>
        <button
          type="button"
          onClick={() => exportToCSV(orderedRows)}
          className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 bg-emerald-500/10 rounded-lg transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <Download size={14} />
          Export CSV
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-4 p-3 bg-slate-800/30 rounded-xl">
        <div className="flex items-center gap-2">
          <Filter size={14} className="text-slate-400" />
          <select
            aria-label="Transaction type"
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value as FilterType);
              setVisibleLimit(ROWS_PER_PAGE);
            }}
            className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <option value="all">All Types</option>
            <option value="deposit">Deposits</option>
            <option value="withdrawal">Withdrawals</option>
            <option value="rebalance">Rebalances</option>
          </select>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400">Sort:</span>
          <select
            aria-label="Sort transactions"
            value={`${sortField}-${sortDirection}`}
            onChange={(e) => {
              const [field, dir] = e.target.value.split('-');
              setSortField(field as SortField);
              setSortDirection(dir as SortDirection);
              setVisibleLimit(ROWS_PER_PAGE);
            }}
            className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <option value="timestamp-desc">Newest First</option>
            <option value="timestamp-asc">Oldest First</option>
            <option value="amount-desc">Highest Amount per Day</option>
            <option value="amount-asc">Lowest Amount per Day</option>
          </select>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-400">
          Asset
          <select value={assetFilter} onChange={(e) => { setAssetFilter(e.target.value); setVisibleLimit(ROWS_PER_PAGE); }} className={FILTER_CLASS}>
            <option value="">All assets</option>
            {assets.map(asset => <option key={asset} value={asset}>{asset}</option>)}
          </select>
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          From (UTC)
          <input type="date" value={fromDate} max={toDate || undefined} onChange={(e) => { setFromDate(e.target.value); setVisibleLimit(ROWS_PER_PAGE); }} className={FILTER_CLASS} />
        </label>
        <label className="flex items-center gap-2 text-xs text-slate-400">
          To (UTC)
          <input type="date" value={toDate} min={fromDate || undefined} onChange={(e) => { setToDate(e.target.value); setVisibleLimit(ROWS_PER_PAGE); }} className={FILTER_CLASS} />
        </label>

        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs text-slate-400">Earnings:</span>
          <select
            aria-label="Earnings period"
            value={earningsPeriod}
            onChange={(e) => setEarningsPeriod(e.target.value as EarningsPeriod)}
            className="bg-slate-800 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-200 focus:outline-none focus:border-emerald-500 focus-visible:ring-2 focus-visible:ring-emerald-500"
          >
            <option value="daily">24h</option>
            <option value="weekly">7d</option>
            <option value="monthly">30d</option>
            <option value="yearly">1y</option>
            <option value="all">All Time</option>
          </select>
          <span className="text-sm font-semibold text-emerald-400">
            {earnings.toLocaleString()} USDC
          </span>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table id={tableId} className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="border-b border-slate-800 text-xs font-semibold text-slate-400 uppercase tracking-wider">
              <th aria-hidden="true" className="w-8 py-3 px-2" />
              {ACTIVITY_COLUMNS.map(column => (
                <th key={column} scope="col" className={`py-3 px-4 ${column === 'Status' ? 'text-right' : ''}`}>
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          {days.filter((day) => day.transactions.some((tx) => visibleIds.has(tx.id))).map((day) => (
            <tbody key={day.key} className="divide-y divide-slate-800/60 font-mono text-xs">
              <tr>
                <th scope="rowgroup" colSpan={ACTIVITY_COLUMNS.length + 1} className="bg-slate-800/30 px-4 py-2 font-sans text-slate-200">
                  {day.instant ? dateFormatter.format(day.instant) : 'Unknown date'}
                </th>
              </tr>
              {day.transactions.filter((tx) => visibleIds.has(tx.id)).map((tx) => {
                const expanded = expandedIds.has(tx.id);
                const toggleId = `${tableId}-toggle-${tx.id}`;
                const detailId = `${tableId}-detail-${tx.id}`;
                return (
                <React.Fragment key={tx.id}>
                <tr
                  ref={tx.id === firstNewRowId.current ? firstNewRow : undefined}
                  tabIndex={-1}
                  className="hover:bg-slate-900/40 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-emerald-500"
                >
                  <td className="py-3 px-2">
                    <button
                      id={toggleId}
                      ref={(element) => {
                        if (element) toggleRefs.current.set(tx.id, element);
                        else toggleRefs.current.delete(tx.id);
                      }}
                      data-tx-id={tx.id}
                      type="button"
                      aria-expanded={expanded}
                      aria-controls={detailId}
                      aria-label={`${expanded ? 'Collapse' : 'Expand'} details for transaction ${tx.txHash || tx.id}`}
                      onClick={() => toggleDetails(tx.id)}
                      className="rounded p-1 text-slate-400 hover:bg-slate-700 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                    >
                      <ChevronDown size={14} aria-hidden="true" className={expanded ? 'rotate-180' : ''} />
                    </button>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      {tx.type === 'deposit' && (
                        <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
                          <ArrowDownLeft size={14} />
                        </span>
                      )}
                      {tx.type === 'withdrawal' && (
                        <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
                          <ArrowUpRight size={14} />
                        </span>
                      )}
                      {tx.type === 'rebalance' && (
                        <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400">
                          <RefreshCw size={14} />
                        </span>
                      )}
                      <span className="capitalize font-sans font-medium text-slate-200">{tx.type}</span>
                    </div>
                  </td>
                  <td className="py-3 px-4 font-semibold text-white">
                    {tx.amount.toLocaleString()}
                  </td>
                  <td className="py-3 px-4">{transactionAsset(tx)}</td>
                  <td className="py-3 px-4 text-slate-400">
                    <ActivityTransactionLink hash={tx.txHash} network={network} />
                  </td>
                  <td className="py-3 px-4 text-slate-400">
                    {day.instant ? (
                      <>
                        <time dateTime={tx.timestamp}>{timeFormatter.format(new Date(tx.timestamp))}</time>
                        <span className="block text-slate-500">{new Date(tx.timestamp).toISOString()} (UTC)</span>
                      </>
                    ) : tx.timestamp}
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      {tx.status}
                    </span>
                  </td>
                </tr>
                {expanded && (
                  <tr id={detailId} role="region" aria-labelledby={toggleId}>
                    <td />
                    <td colSpan={ACTIVITY_COLUMNS.length} className="bg-slate-900/30 px-4 pb-4 pt-1">
                      <div className="space-y-3 rounded-xl border border-slate-700/50 bg-slate-800/40 p-4 text-xs font-sans">
                        <h4 className="text-sm font-semibold text-slate-300">Transaction details</h4>
                        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
                          <dt className="text-slate-400">Hash</dt>
                          <dd data-testid={`tx-hash-${tx.id}`} className="break-all font-mono text-white">{tx.txHash || '—'}</dd>
                          <dt className="text-slate-400">Type</dt>
                          <dd className="capitalize text-slate-200">{tx.type}</dd>
                          <dt className="text-slate-400">Amount</dt>
                          <dd className="font-semibold text-white">{tx.amount.toLocaleString()} {transactionAsset(tx)}</dd>
                          <dt className="text-slate-400">Status</dt>
                          <dd className="capitalize text-emerald-400">{tx.status}</dd>
                          <dt className="text-slate-400">Timestamp</dt>
                          <dd className="text-slate-200">{tx.timestamp}</dd>
                        </dl>
                        <ActivityTransactionLink hash={tx.txHash} network={network} />
                      </div>
                    </td>
                  </tr>
                )}
                </React.Fragment>
              );})}
            </tbody>
          ))}
        </table>
      </div>

      <p role="status" aria-atomic="true" className="mt-3 text-xs text-slate-400">
        Showing {visibleCount} of {filteredTransactions.length} activity rows.
      </p>
      {(visibleCount < filteredTransactions.length || hasMore) && (
        <button
          type="button"
          aria-controls={tableId}
          onClick={() => {
            if (visibleCount < filteredTransactions.length) loadMore();
            else onLoadMore?.();
          }}
          className="mt-2 min-h-[44px] rounded-lg bg-emerald-500/10 px-4 text-sm font-medium text-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          {visibleCount < filteredTransactions.length ? 'Load more activity' : 'Load more transactions'}
        </button>
      )}

      {filteredTransactions.length === 0 && (
        <div className="text-center py-8 text-slate-400 text-sm">
          No transactions match the selected filter.
        </div>
      )}
    </div>
  );
};

function ActivityTransactionLink({ hash, network }: { hash?: string; network: string }) {
  const url = getExplorerUrl(hash, network);
  if (!url) return <span>{hash || '—'}</span>;

  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="flex items-center gap-1 hover:text-emerald-400 transition-colors"
    >
      <span>{hash}</span>
      <ExternalLink size={12} aria-hidden="true" />
    </a>
  );
}
