'use client';

/**
 * TransactionHistoryTable
 *
 * Renders a list of transactions as an accessible disclosure table.
 *
 * Keyboard / focus contract
 * ─────────────────────────
 * • Each row's toggle button is the focus anchor for that transaction.
 *   It carries `data-tx-id={tx.id}` so the ref map can survive re-renders
 *   caused by new activity arriving in the list.
 * • When a row is *closed*, focus is returned to the same row's toggle
 *   button via the stable ref, so the user never loses their position.
 * • The toggle button uses aria-expanded / aria-controls to expose the
 *   disclosure state to assistive technology.
 * • The expanded detail panel is a <tr> with role="region" labelled by
 *   the toggle button, keeping the hash visible to screen readers.
 */

import React, { useCallback, useId, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ExternalLink,
  RefreshCw,
} from 'lucide-react';
import { TransactionRecord } from '@/lib/database';

interface TransactionHistoryTableProps {
  transactions: TransactionRecord[];
}

export const TransactionHistoryTable: React.FC<TransactionHistoryTableProps> = ({
  transactions,
}) => {
  const tableId = useId();

  // Set of tx.id values whose detail rows are currently expanded.
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  // Stable ref map: tx.id → toggle <button> element.
  // Using a Map inside a ref avoids re-renders while keeping entries alive
  // across list updates (entries for rows that scrolled away are cleaned up
  // by the callback ref when the element unmounts).
  const toggleRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const setToggleRef = useCallback(
    (id: string) => (el: HTMLButtonElement | null) => {
      if (el) {
        toggleRefs.current.set(id, el);
      } else {
        toggleRefs.current.delete(id);
      }
    },
    [],
  );

  const handleToggle = useCallback(
    (id: string) => {
      setExpanded((prev) => {
        const next = new Set(prev);
        if (next.has(id)) {
          next.delete(id);
          // Return focus to the row's toggle button after state settles.
          // Using queueMicrotask ensures the DOM has updated before we focus.
          queueMicrotask(() => {
            toggleRefs.current.get(id)?.focus();
          });
        } else {
          next.add(id);
        }
        return next;
      });
    },
    [],
  );

  const detailPanelId = (txId: string) => `${tableId}-detail-${txId}`;
  const toggleBtnId = (txId: string) => `${tableId}-toggle-${txId}`;

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse text-sm">
        <thead>
          <tr className="border-b border-slate-800 text-xs font-semibold text-slate-400 uppercase tracking-wider">
            {/* Extra narrow column for the expand toggle */}
            <th className="py-3 px-2 w-8" aria-hidden="true" />
            <th className="py-3 px-4">Type</th>
            <th className="py-3 px-4">Amount</th>
            <th className="py-3 px-4">Tx Hash</th>
            <th className="py-3 px-4">Date / Time</th>
            <th className="py-3 px-4 text-right">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/60 font-mono text-xs">
          {transactions.map((tx) => {
            const isExpanded = expanded.has(tx.id);
            return (
              <React.Fragment key={tx.id}>
                {/* ── Summary row ───────────────────────────────────────── */}
                <tr className="hover:bg-slate-900/40 transition-colors">
                  {/* Toggle button cell */}
                  <td className="py-3 px-2">
                    <button
                      id={toggleBtnId(tx.id)}
                      ref={setToggleRef(tx.id)}
                      data-tx-id={tx.id}
                      aria-expanded={isExpanded}
                      aria-controls={detailPanelId(tx.id)}
                      onClick={() => handleToggle(tx.id)}
                      className="p-1 rounded text-slate-400 hover:text-white hover:bg-slate-700 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                      aria-label={
                        isExpanded
                          ? `Collapse details for transaction ${tx.txHash}`
                          : `Expand details for transaction ${tx.txHash}`
                      }
                    >
                      <ChevronDown
                        size={14}
                        className={`transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`}
                        aria-hidden="true"
                      />
                    </button>
                  </td>

                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      {tx.type === 'deposit' && (
                        <span className="p-1.5 rounded-lg bg-emerald-500/10 text-emerald-400">
                          <ArrowDownLeft size={14} aria-hidden="true" />
                        </span>
                      )}
                      {tx.type === 'withdrawal' && (
                        <span className="p-1.5 rounded-lg bg-indigo-500/10 text-indigo-400">
                          <ArrowUpRight size={14} aria-hidden="true" />
                        </span>
                      )}
                      {tx.type === 'rebalance' && (
                        <span className="p-1.5 rounded-lg bg-amber-500/10 text-amber-400">
                          <RefreshCw size={14} aria-hidden="true" />
                        </span>
                      )}
                      <span className="capitalize font-sans font-medium text-slate-200">
                        {tx.type}
                      </span>
                    </div>
                  </td>

                  <td className="py-3 px-4 font-semibold text-white">
                    {tx.amount.toLocaleString()} USDC
                  </td>

                  <td className="py-3 px-4 text-slate-400">
                    <span className="truncate max-w-[12ch] inline-block align-bottom">
                      {tx.txHash}
                    </span>
                  </td>

                  <td className="py-3 px-4 text-slate-400">{tx.timestamp}</td>

                  <td className="py-3 px-4 text-right">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                      {tx.status}
                    </span>
                  </td>
                </tr>

                {/* ── Detail row ────────────────────────────────────────── */}
                {isExpanded && (
                  <tr
                    id={detailPanelId(tx.id)}
                    role="region"
                    aria-labelledby={toggleBtnId(tx.id)}
                  >
                    <td />
                    <td
                      colSpan={5}
                      className="pb-4 px-4 pt-1 bg-slate-900/30"
                    >
                      <div className="rounded-xl border border-slate-700/50 bg-slate-800/40 p-4 space-y-3 text-xs font-sans">
                        <h4 className="text-slate-300 font-semibold text-sm mb-1">
                          Transaction Details
                        </h4>

                        <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2">
                          <span className="text-slate-400">Hash</span>
                          <span
                            data-testid={`tx-hash-${tx.id}`}
                            className="text-white font-mono break-all"
                          >
                            {tx.txHash}
                          </span>

                          <span className="text-slate-400">Type</span>
                          <span className="text-slate-200 capitalize">{tx.type}</span>

                          <span className="text-slate-400">Amount</span>
                          <span className="text-white font-semibold">
                            {tx.amount.toLocaleString()} USDC
                          </span>

                          <span className="text-slate-400">Status</span>
                          <span className="text-emerald-400 capitalize">{tx.status}</span>

                          <span className="text-slate-400">Timestamp</span>
                          <span className="text-slate-200">{tx.timestamp}</span>
                        </div>

                        <a
                          href={`https://stellar.expert/explorer/testnet/tx/${tx.txHash}`}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 mt-2 text-emerald-400 hover:text-emerald-300 transition-colors"
                        >
                          View on Stellar Expert
                          <ExternalLink size={12} aria-hidden="true" />
                        </a>
                      </div>
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
