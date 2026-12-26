'use client';

import { getExplorerUrl } from '@/lib/explorer';
import { useVaultActivity } from '@/lib/vaultActivity';

export function VaultActivity() {
  const entry = useVaultActivity((state) => state.entries[0]);
  const dismiss = useVaultActivity((state) => state.dismiss);
  if (!entry) return null;

  const explorer = entry.hash ? getExplorerUrl(entry.hash, entry.network) : undefined;
  const color = entry.stage === 'failed' ? 'text-red-200'
    : entry.stage === 'confirmed' ? 'text-emerald-200' : 'text-sky-200';

  return (
    <aside className="fixed bottom-4 right-4 z-[80] w-[min(28rem,calc(100vw-2rem))] rounded-xl border border-slate-600 bg-slate-950/95 p-4 shadow-2xl" aria-live="polite">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={`text-sm font-semibold ${color}`}>
            {entry.operation} · {entry.stage === 'pending' ? 'In progress' : entry.stage}
          </p>
          <p className="mt-1 text-xs text-slate-300">{entry.message}</p>
          <p className="mt-1 truncate text-xs text-slate-500">{entry.amount} USDC · {entry.wallet}</p>
          {explorer && <a href={explorer} target="_blank" rel="noreferrer" className="mt-2 inline-block text-xs text-emerald-300 underline">View transaction</a>}
        </div>
        <button type="button" onClick={() => dismiss(entry.id)} className="rounded px-2 py-1 text-xs text-slate-300 hover:bg-slate-800" aria-label="Dismiss transaction status">
          Dismiss
        </button>
      </div>
    </aside>
  );
}
