'use client';

import { stellarConfig } from '@/lib/stellarConfig';
import React, { useState } from 'react';
import { SWRConfig } from 'swr';
import { useWalletStore } from '@/lib/walletStore';
import { usePortfolio } from '@/lib/usePortfolio';
import { Header } from '@/components/Header';
import { BalanceCard } from '@/components/BalanceCard';
import { EarningsCard } from '@/components/EarningsCard';
import { LazyPortfolioChart } from '@/components/LazyPortfolioChart';
import { TransactionHistory } from '@/components/TransactionHistory';
import { ActionModal } from '@/components/ActionModal';
import { StrategyComparison } from '@/components/StrategyComparison';

export default function DashboardViewPage() {
  const { publicKey, network, networkMismatch, revision } = useWalletStore();
  return (
    <div className="min-h-screen bg-[#080b11] text-slate-100 flex flex-col justify-between">
      <Header />
      {publicKey && network !== 'unknown' && !networkMismatch ? (
        <SWRConfig key={revision} value={{ provider: () => new Map() }}>
          <Portfolio publicKey={publicKey} network={network} />
        </SWRConfig>
      ) : (
        <main id="main-content" role="status" className="p-8">
          {publicKey ? 'Waiting for the configured wallet network.' : 'Connect your wallet to view your portfolio.'}
        </main>
      )}
    </div>
  );
}

function Portfolio({ publicKey, network }: { publicKey: string; network: string }) {
  const { data, hasData, isLoading, error, history, refresh } = usePortfolio(publicKey, network);
  const { vaultState, earnings, chartData, transactions } = data;
  const [modalType, setModalType] = useState<'deposit' | 'withdraw'>('deposit');
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);

  if (error && !hasData) return <main role="alert">Unable to load this portfolio.</main>;
  if (isLoading && !hasData) return <main role="status">Loading portfolio…</main>;

  return (
    <>
      <main id="main-content" className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 flex-1">
        {error && hasData && (
          <p role="status" className="flex flex-wrap items-center gap-2 text-sm text-amber-400">
            Showing the last saved portfolio snapshot from{' '}
            <time dateTime={new Date(data.updatedAt).toISOString()}>
              {new Date(data.updatedAt).toLocaleString()}
            </time>
            <button type="button" onClick={() => { void refresh(); }} className="underline">
              Retry
            </button>
          </p>
        )}
        <header className="space-y-2">
          <h1 className="text-3xl font-extrabold tracking-tight text-white">Dashboard</h1>
          <p className="text-slate-400">Preview with sample USDC balances and activity. Amounts are illustrative.</p>
        </header>

        <section aria-labelledby="portfolio-summary-heading" className="space-y-4">
          <h2 id="portfolio-summary-heading" className="sr-only">Portfolio Summary</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <BalanceCard
              balance={vaultState.balance}
              usdEquivalent={vaultState.balance}
              exchangeRate={vaultState.exchangeRate}
              isConnected={!!publicKey}
              onOpenDeposit={() => {
                setModalType('deposit');
                setIsModalOpen(true);
              }}
              onOpenWithdraw={() => {
                setModalType('withdraw');
                setIsModalOpen(true);
              }}
            />
            <EarningsCard earnings={earnings} isConnected={Boolean(publicKey)} />
          </div>
        </section>

        <section aria-labelledby="chart-heading" className="space-y-4">
          <h2 id="chart-heading" className="text-xl font-bold text-white">Portfolio Performance</h2>
          <LazyPortfolioChart
            data={publicKey ? chartData : []}
            defaultApy={vaultState.apy}
            network={stellarConfig.label}
            isConnected={Boolean(publicKey)}
          />
        </section>

        <StrategyComparison currentStrategy={publicKey ? vaultState.strategy : undefined} />

        <section aria-labelledby="history-heading" className="space-y-4">
          <h2 id="history-heading" className="text-xl font-bold text-white">Recent Transactions</h2>
          <TransactionHistory
            transactions={transactions}
            hasMore={history.status === 'more' || history.status === 'loading' || history.status === 'error'}
            onLoadMore={history.loadMore}
          />
        </section>
      </main>

      <footer className="border-t border-slate-800/60 py-6 text-center text-xs text-slate-500">
        <p>&copy; {new Date().getFullYear()} NeuroWealth Protocol. WCAG 2.1 AA Compliant.</p>
      </footer>

      {isModalOpen && (
        <ActionModal
          isOpen={isModalOpen}
          type={modalType}
          onClose={() => setIsModalOpen(false)}
          userPublicKey={publicKey}
          balance={vaultState.balance}
          exchangeRate={vaultState.exchangeRate}
        />
      )}
    </>
  );
}
