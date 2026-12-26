export interface VaultErrorPresentation {
  title: string;
  message: string;
  action: string;
  /** True only when repeating the same operation is safe. */
  retryable: boolean;
  kind: 'wallet' | 'network' | 'contract' | 'rpc' | 'sdk' | 'unknown';
  requestId?: string;
}

const CONTRACT_MESSAGES: Record<string, string> = {
  NoAssetsToWithdraw: 'There are no assets available to withdraw. Refresh your vault balance.',
  NoSharesToWithdraw: 'This wallet has no vault shares to withdraw. Check the connected account.',
  InsufficientUnlockedShares: 'Reduce the withdrawal to your unlocked shares or wait for them to unlock.',
  HoldingPeriodNotElapsed: 'Wait until the holding period ends before withdrawing.',
  MinOutNotMet: 'The expected payout changed. Refresh the preview and review the new minimum.',
  InvalidAmountError: 'The amount is outside the allowed range.',
  DepositCapExceededError: 'This deposit would exceed your deposit limit.',
  TvlCapExceededError: 'The vault has reached its deposit capacity.',
  AmountTooSmall: 'The amount is below the vault minimum.',
  AmountTooLarge: 'The amount is above the vault limit.',
  UserDepositCapExceeded: 'This deposit would exceed your deposit limit.',
  TvlCapExceeded: 'The vault has reached its deposit capacity.',
  InsufficientBalance: 'Your wallet does not have enough USDC for this amount.',
  InsufficientShares: 'Your available vault shares do not cover this withdrawal.',
  InsufficientLiquidity: 'The vault cannot currently provide this withdrawal amount.',
  ContractPaused: 'The vault is paused, so this action is temporarily unavailable.',
  RateLimitExceeded: 'Too many requests were made. Wait before submitting another action.',
};

// VaultError discriminants from contracts/vault/src/lib.rs.
const VAULT_CODES: Record<number, string> = {
  7: 'InsufficientLiquidity', 8: 'InsufficientShares', 9: 'NoAssetsToWithdraw',
  11: 'InsufficientShares', 12: 'NoSharesToWithdraw', 13: 'InsufficientLiquidity',
  33: 'InsufficientBalance', 35: 'ContractPaused', 37: 'InvalidAmountError',
  38: 'AmountTooSmall', 39: 'AmountTooLarge', 40: 'UserDepositCapExceeded',
  41: 'TvlCapExceeded', 42: 'MinOutNotMet', 73: 'InsufficientUnlockedShares',
  75: 'HoldingPeriodNotElapsed',
};

function requestReference(id: unknown): string {
  if (typeof id === 'string' &&
      /^(?:req[-_][a-z0-9_-]{1,40}|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i.test(id)) {
    return id;
  }
  return globalThis.crypto?.randomUUID?.() ?? `local-${Date.now()}`;
}

export function getVaultErrorPresentation(error: unknown): VaultErrorPresentation {
  const fields = error && typeof error === 'object' ? error as Record<string, unknown> : {};
  // Only classify known fields. Never copy exception text or XDR into the result.
  const raw = [error, fields.name, fields.message, fields.code, fields.error]
    .filter((field): field is string => typeof field === 'string').join(' ');
  const code = raw.match(/Error\(Contract,\s*#(\d+)\)/i);
  const name = code ? VAULT_CODES[Number(code[1])] : undefined;
  const value = (name ?? raw).toLowerCase();

  if (fields.code === 4001 || /transaction was rejected or freighter signing failed|user rejected|user declined|request rejected|signing was rejected|user canceled|user cancelled/.test(value)) {
    return {
      kind: 'wallet',
      title: 'Signing was not completed',
      message: 'Your wallet did not approve this transaction. No retry was submitted.',
      action: 'Review the amount and network, then start a new transaction if you still want to continue.',
      retryable: false,
    };
  }

  if (/wrong network|network mismatch|unsupported network|chain.?id mismatch/.test(value)) {
    return {
      kind: 'network',
      title: 'Switch to the selected network',
      message: 'Your wallet is connected to a different Stellar network than this vault.',
      action: 'Switch networks in your wallet, reconnect, and review the transaction again.',
      retryable: false,
    };
  }

  if (/contractpaused|\bpaused\b/.test(value)) {
    return {
      kind: 'contract',
      title: 'Vault paused',
      message: CONTRACT_MESSAGES.ContractPaused,
      action: 'Wait until the vault reopens before starting a new transaction.',
      retryable: false,
    };
  }

  if (/insufficient.*(balance|fund)|not enough.*(balance|usdc)|underfunded/.test(value)) {
    return {
      kind: 'sdk',
      title: 'Available balance is too low',
      message: 'Your available USDC or XLM does not cover this action and its network fee.',
      action: 'Check both balances and enter an amount within your available USDC.',
      retryable: false,
    };
  }

  if (/belowminimumdeposit|amounttoosmall|minimum.*amount|amount.*below.*minimum/.test(value)) {
    return {
      kind: 'contract',
      title: 'Amount is below the minimum',
      message: 'Enter an amount at or above the minimum shown beside the amount field.',
      action: 'Increase the amount and review the updated transaction preview.',
      retryable: false,
    };
  }

  if (/maximumdepositexceeded|exceedsuserdepositcap|exceedstvlcap|amounttoolarge|maximum.*amount|depositcapexceeded|tvlcapexceeded|amount.*above.*limit/.test(value)) {
    return {
      kind: 'contract',
      title: 'Amount is above the current limit',
      message: 'The amount exceeds the per-transaction, personal, or vault limit.',
      action: 'Enter an amount within the limit shown in the form, then review the preview again.',
      retryable: false,
    };
  }

  if (/simulation.*(expired|stale)|expired.*simulation|stale simulation/.test(value)) {
    return {
      kind: 'sdk',
      title: 'Transaction preview expired',
      message: 'Network state changed after this transaction was simulated.',
      action: 'Refresh the balance and create a new preview before signing.',
      retryable: true,
    };
  }

  for (const [code, message] of Object.entries(CONTRACT_MESSAGES)) {
    if (value.replace(/\s/g, '').includes(code.toLowerCase())) {
      return {
        kind: 'contract',
        title: 'Transaction could not be completed',
        message,
        action: 'Review the updated balance and vault status before creating a new transaction.',
        retryable: false,
      };
    }
  }

  if (/rpc|failed to fetch|networkerror|network error|econn|http 429|http 5\d\d|service unavailable|timed out/.test(value)) {
    return {
      kind: 'rpc',
      title: 'Stellar network is temporarily unavailable',
      message: 'The app could not get a reliable response from the selected Stellar network.',
      action: 'Refresh balances and the transaction preview. Retry only if the wallet has not signed or submitted this transaction; otherwise check its status first.',
      retryable: false,
    };
  }

  return {
    kind: 'unknown',
    requestId: requestReference(fields.requestId),
    title: 'Transaction could not be completed',
    message: 'The app could not safely complete this action.',
    action: 'Check the transaction status and contact support with the reference details before trying again.',
    retryable: false,
  };
}

export function translateVaultError(error: unknown): string {
  const { message, action, requestId } = getVaultErrorPresentation(error);
  return `${message} ${action}${requestId ? ` Reference: ${requestId}` : ''}`;
}
