'use client';

import { useState } from 'react';

/**
 * Wraps a Stellar address in an element with an explicit left-to-right
 * (LTR) text-direction override so that bidirectional text algorithms in
 * right-to-left UI locales cannot reorder or mirror any characters of the
 * identifier.  Unicode control characters used:
 *   U+202A LEFT-TO-RIGHT EMBEDDING  — opens the LTR scope
 *   U+202C POP DIRECTIONAL FORMATTING — closes it
 *
 * The <bdi> element additionally isolates the address from the surrounding
 * paragraph direction so punctuation adjacent to it is not affected.
 *
 * The `data-address` attribute carries the raw identifier (no control
 * characters) so automated tests can retrieve the undecorated value.
 */
export function formatWalletAddress(address: string, abbreviate = false): string {
  if (!abbreviate || address.length <= 12) return address;
  return `${address.slice(0, 6)}…${address.slice(-6)}`;
}

function IsolatedAddress({ address, abbreviate = false }: { address: string; abbreviate?: boolean }) {
  // LTR embedding markers keep the character order intact in every locale.
  const ltrEmbedStart = '\u202A';
  const ltrEmbedEnd = '\u202C';
  return (
    <bdi
      dir="ltr"
      style={{ unicodeBidi: 'isolate-override' }}
      data-address={address}
    >
      {ltrEmbedStart}
      {formatWalletAddress(address, abbreviate)}
      {ltrEmbedEnd}
    </bdi>
  );
}

export function AccountAddress({
  address,
  abbreviate = false,
}: {
  address: string;
  abbreviate?: boolean;
}) {
  const [status, setStatus] = useState<'idle' | 'copying' | 'copied' | 'failed'>('idle');

  async function copyAddress() {
    setStatus('copying');
    try {
      // Write the raw identifier — not the display string with any direction
      // control characters — so paste targets always receive a clean value.
      await navigator.clipboard.writeText(address);
      setStatus('copied');
    } catch {
      setStatus('failed');
    }
  }

  return (
    <div>
      <p className="select-all break-all font-mono text-slate-400">
        <IsolatedAddress address={address} abbreviate={abbreviate} />
      </p>
      <button
        type="button"
        disabled={status === 'copying'}
        onClick={copyAddress}
        className="mt-2 min-h-[32px] rounded px-2 text-emerald-400 underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
      >
        {status === 'failed' ? 'Retry copying address' : status === 'copying' ? 'Copying…' : 'Copy address'}
      </button>
      <p role="status" className="mt-1">
        {status === 'copied' && 'Address copied.'}
        {status === 'failed' &&
          'Could not copy the address. Retry or select the full address above to copy it manually.'}
      </p>
    </div>
  );
}
