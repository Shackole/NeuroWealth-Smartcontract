'use client';

import { useVaultProgress, vaultNetwork } from '@/lib/vaultProgress';
import { checkSubmission, explorerUrl } from '@/lib/vaultHelpers';
import { formatAddressOrHash } from '@/lib/transactionProgress';

export function VaultActivity() {
  const entries = useVaultProgress(state => state.entries);
  if (!entries.length) return null;
  return (
    <aside aria-label="Vault transactions" aria-live="polite"
      className="fixed bottom-4 right-4 z-[60] max-w-sm space-y-2 text-sm text-white">
      {entries.map(entry => {
        const url = entry.hash && explorerUrl(entry.hash);
        return (
          <div key={entry.wallet} className="rounded-xl border border-slate-600 bg-slate-900 p-4 shadow-xl">
            <p>{formatAddressOrHash(entry.wallet)} · Stellar {vaultNetwork}</p>
            <p>{entry.operation} {entry.amount !== undefined && `${entry.amount} USDC`} · {entry.stage}</p>
            {entry.ledger && <p>Ledger {entry.ledger}</p>}
            {entry.delayed && entry.hash && (
              <p>Confirmation delayed. Do not resubmit.{' '}
                <button type="button" className="underline"
                  onClick={() => void checkSubmission(entry.wallet, entry.hash!)}>Check status</button>
              </p>
            )}
            {url && <a href={url} target="_blank" rel="noopener noreferrer"
              className="text-emerald-300 underline">View on Stellar Expert</a>}
            {(entry.stage === 'confirmed' || entry.stage === 'failed') && (
              <button type="button" className="ml-3 underline"
                onClick={() => useVaultProgress.setState(state => ({
                  entries: state.entries.filter(item => item !== entry),
                }))}>Dismiss</button>
            )}
          </div>
        );
      })}
    </aside>
  );
}
